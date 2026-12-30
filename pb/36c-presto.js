/* ================================================================
   Following a host's PrestoSports live stats (Chuck, 2026-11-28: "host location is doing their own live stats.
   I'd like to just put the link in and it auto update when there is a play").

   prestolivestats.com/<season>/<event> is drawn from data.prestolivestats.com/xml/<season>/events/<event>.xml,
   Stat Crew's football XML, which other sites may read. Every play in it carries its text ("Arieus Finley rush for
   14 yards to the DERBY31 (Blue Zambo).") and the situation before it and after it ("H,1,10,H17"), so the game is
   built the way the TurboStats import builds one: the plays from the text, then the ball put wherever their crew
   says it was before each play. The admin's tracker then reads the feed again every 5 seconds and saves any
   change, so the gamecast, box score and stats follow the host's crew play by play.
   ================================================================ */
const PRESTO_RE = /prestolivestats\.com\/([a-z0-9]{8,})\/([a-z0-9]{8,})/i;
const prestoIds = s => { const m = String(s || '').match(PRESTO_RE); return m ? {season:m[1], event:m[2]} : null; };
const prestoUrl = ids => `https://data.prestolivestats.com/xml/${ids.season}/events/${ids.event}.xml`;

async function prestoFetch(ids){
  const r = await fetch(prestoUrl(ids), {cache:'no-store'});
  if (!r.ok) throw new Error(r.status === 404 ? 'Their game isn’t up yet. Try again closer to kickoff.' : `Their site answered ${r.status}.`);
  const text = await r.text();
  const xml = new DOMParser().parseFromString(text, 'text/xml');
  if (!xml.querySelector('fbgame')) throw new Error('That Presto link isn’t a football game.');
  return {xml, text};
}

/* ---------- their game as this site's game ---------- */
function prestoGame(xml, ids, edits){
  const E = {fix:{}, ins:{}, ...(edits || {})}, insDone = new Set();
  const at = (el, k) => (el && el.getAttribute(k)) || '';
  const venue = xml.querySelector('venue'), status = xml.querySelector('status');
  const teamEls = [...xml.querySelectorAll('fbgame > team')];
  const tV = teamEls.find(t => at(t, 'vh') === 'V') || teamEls[0], tH = teamEls.find(t => at(t, 'vh') === 'H') || teamEls[1];
  const id = {A:at(tV, 'id') || at(venue, 'visid'), H:at(tH, 'id') || at(venue, 'homeid')};
  const FL = +at(xml.querySelector('rules'), 'field') || 100;
  const skipped = [];

  // Their names can carry a district ("Shawnee-Mill Valley"); the site's own spelling wins when it knows the school.
  const school = full => {
    const tries = [full, ...String(full).split(/[-–]/).reverse()].map(s => s.trim()).filter(Boolean);
    for (const n of tries){
      const hit = (logoLib.list || []).find(t => canonSchool(t.name) === canonSchool(n) || (t.aliases || []).some(a => canonSchool(a) === canonSchool(n)));
      if (hit) return hit.name;
    }
    return full;
  };
  const team = (el, s) => {
    const name = school(at(el, 'name') || at(venue, s === 'A' ? 'visname' : 'homename')), t = findTeam(name);
    return {name, abbr:(t && t.abbr) || shortName(name), color:(t && t.color) || '#4A4B4D', mascot:''};
  };

  // Both rosters, by number, and every name in them for reading the play text.
  const roster = {A:{}, H:{}}, byName = new Map();
  // Players who haven't been in yet sit in <dnp vh="V"> until they are: both lists make the roster.
  const playersOf = (el, vh) => [...(el ? el.querySelectorAll('player') : []), ...[...xml.querySelectorAll('fbgame > dnp')].filter(d => at(d, 'vh') === vh).flatMap(d => [...d.querySelectorAll('player')])];
  [['A', tV, 'V'], ['H', tH, 'H']].forEach(([s, el, vh]) => playersOf(el, vh).forEach(p => {
    // "1A", "9A", "3X": a host's way of keeping two players with one number apart. The jersey says 1 (Chuck, 2026-11-28:
    // "No random letters"), so the number is the digits; where two share it, the one who has played is on the roster.
    // Two different players, so their stats stay apart: the second keeps the letter inside the game ("1A"), and
    // everything shown reads #1 (nm() in the engine) with his own name.
    const raw = at(p, 'uni'), nm = at(p, 'name').trim(), n = raw;
    if (!/^\d{1,2}[A-Z]?$/i.test(raw) || !nm || /^team$/i.test(nm)) return;
    if (/[A-Z]$/i.test(raw) && at(p, 'gp') === '0') return;   // a lettered extra who never got in: nothing to show
    roster[s][raw] = nm;
    const k = nm.toLowerCase();
    if (!byName.has(k)) byName.set(k, {side:s, n}); else if (byName.get(k) && byName.get(k).side !== s) byName.set(k, null);   // the same name on both sides: no guess
  }));
  const num = nm => { const w = byName.get(String(nm || '').trim().toLowerCase()); return w ? w.n : null; };
  const sideOfName = nm => { const w = byName.get(String(nm || '').trim().toLowerCase()); return w ? w.side : null; };
  const codeSide = c => { const u = String(c || '').trim().toUpperCase(); return u === id.A.trim().toUpperCase() ? 'A' : u === id.H.trim().toUpperCase() ? 'H' : null; };
  const nameSide = nm => { const n = canonSchool(nm); return n === canonSchool(at(tV, 'name')) || n === canonSchool(school(at(tV, 'name'))) ? 'A'
    : n === canonSchool(at(tH, 'name')) || n === canonSchool(school(at(tH, 'name'))) ? 'H' : null; };

  // "H,1,10,V44": who has it, the down, the distance (0 = goal to go), and the spot with the side it's on.
  const ctx = c => {
    const m = String(c || '').match(/^([VH]),(\d),(\d+),([VH])(\d{1,3})$/); if (!m) return null;
    const poss = m[1] === 'V' ? 'A' : 'H', spot = m[4] === m[1] ? +m[5] : FL - +m[5];
    return {poss, down:+m[2], togo:+m[3] || null, spot};
  };
  // "SHAWNEE-47", "DERBY15", "50 yardline": a spot in the text, as {side, n}.
  const rx = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const SPOT = new RegExp(`(${rx(id.A.trim())}|${rx(id.H.trim())})\\s?(\\d{1,2})|50 yardline`, 'i');   // "DERBY15" or "OP-BLUE 35"
  const spotIn = t => { const m = String(t || '').match(SPOT); if (!m) return null; return m[1] ? {side:codeSide(m[1]), n:+m[2]} : {side:null, n:FL / 2}; };
  const posIn = (sp, s) => sp ? (sp.side == null ? FL / 2 : sp.side === s ? sp.n : FL - sp.n) : null;   // yards from s's own goal
  const yardsIn = t => { const m = String(t).match(/for (no gain|loss of (\d+) yards?|(-?\d+) yards?)/i); return m ? (m[2] ? -m[2] : m[3] ? +m[3] : 0) : null; };
  const tacklers = t => { const m = String(t).match(/\(([^()]+)\)(?=[.,]|$)/); return m ? m[1].split(/;\s*/).map(num).filter(Boolean).slice(0, 2) : []; };
  const clockIn = t => { const m = String(t).match(/clock (\d{1,2}):(\d{2})/i); return m ? +m[1] * 60 + +m[2] : null; };
  const penIn = t => {
    const m = String(t).match(/PENALTY (\S+) ([a-z' -]+?)(?: \(([^)]+)\))? (\d+) yards?/i); if (!m) return null;
    const side = codeSide(m[1]), nm = m[2].trim().toLowerCase(), preset = PENALTIES.find(p => p.name.toLowerCase() === nm);
    return side ? {side, name:preset ? preset.name : nm.replace(/\b[a-z]/, c => c.toUpperCase()), y:+m[4], a:!!(preset && preset.a), l:!!(preset && preset.l),
      ...(m[3] && num(m[3]) ? {n:num(m[3])} : {}), enf:'acc'} : null;
  };
  // "fumble by X recovered by DERBY Y at SHAWNEE-37"
  const fumIn = (t, carrierSide) => {
    const m = String(t).match(/fumble by (.+?) recovered by (\S+) (.+?) at (?:the )?(\S+? ?\d{1,2}|50 yardline)/i);
    if (!/fumble by/i.test(t)) return null;
    if (!m) return {lost:false};
    const rs = codeSide(m[2]), by = num(m[3]), sp = spotIn(m[4]);
    // "Aedyn Acosta return 6 yards to the OP-BLUE 29": the run back after the recovery (5A, 2026-11-28).
    const back = String(t).slice(m.index + m[0].length).match(/^,? (.+?) return (-?\d+|loss of (\d+)) yards?/i);
    const ry = back ? (back[3] ? -back[3] : +back[2]) : 0;
    return {lost:rs ? rs !== carrierSide : false, ...(by ? {by} : {}), ...(sp && sp.side ? {at:sp} : {}), ...(ry ? {ry} : {})};
  };

  const plays = [], want = [];
  let nextClk = null, q = 0, lastTD = false;
  // pid: their play's id. A play fixed by hand (feedEdit) takes the place of what their row says, a deleted one stays
  // out, and plays added by hand go back in ahead of the row they were put in front of.
  const add = (p, w, clk, pid) => {
    if (pid && E.ins[pid] && !insDone.has(pid)){ insDone.add(pid); E.ins[pid].forEach(q => { plays.push(q); want.push(null); }); }
    const c = clk != null ? clk : nextClk; nextClk = null;
    if (pid && E.fix[pid] === 'del') return;
    const fixed = pid && E.fix[pid];
    const q = fixed ? {...fixed, ps:pid} : {...(c != null ? {...p, clk:c} : p), ...(pid ? {ps:pid} : {})};
    plays.push(q); want.push(w || null);
  };
  const qtrs = [...xml.querySelectorAll('plays > qtr')];
  qtrs.forEach(qel => {
    const qn = +at(qel, 'number') || q + 1;
    while (q && q < qn){ plays.push({t:'endq', ps:`end${q}`}); want.push(null); q++; }
    q = qn;
    qel.querySelectorAll('play').forEach(pl => {
      const pid = at(pl, 'playid') || null;
      const t = at(pl, 'text').replace(/\s+/g, ' ').trim(), type = at(pl, 'type'), c0 = ctx(at(pl, 'context')), O = c0 && c0.poss;
      const clk = at(pl, 'clock') ? clockIn('clock ' + at(pl, 'clock')) : clockIn(t);
      const toGoal = c0 ? FL - c0.spot : null, w = c0 && c0.down ? c0 : null;
      if (!type){
        const ds = t.match(/drive start at (\d{1,2}):(\d{2})/i);
        if (ds){ nextClk = +ds[1] * 60 + +ds[2]; return; }
        const to = t.match(/^Timeout (.+?),/i);
        if (to){ const s = nameSide(to[1]); if (s) add({t:'to', side:s}, null, clk, pid); return; }
        return;                                              // "ball on", "Start of", "End of": the situation lines
      }
      if (/^(Start|End) of /i.test(t)) return;               // the quarters come from their own groups
      const td = /TOUCHDOWN/.test(t), noPlay = /NO PLAY/i.test(t), pen = penIn(t);
      // A flag between a touchdown and its try belongs to the try: no spot of its own, and the try still comes.
      if (noPlay && pen){ add({t:'pen', pen}, lastTD ? null : w, clk, pid); if (!lastTD) lastTD = false; return; }
      let p = null;
      if (type === 'R' || type === 'P'){
        const first = t.match(/^(.+?) (?:rush|pass|sacked)\b/i), who = first && num(first[1]);
        if (lastTD){                                         // a two-point try
          const good = /\b(good|successful|success)\b/i.test(t) && !/fail/i.test(t);
          p = type === 'R' ? {t:'try', kind:'run', ...(who ? {r:who} : {}), res:good ? 'good' : 'no'} : {t:'try', kind:'pass', ...(who ? {qb:who} : {}), res:good ? 'good' : 'no'};
          lastTD = false; add(p, null, clk, pid); return;
        }
        const fum = fumIn(t, O);
        if (/ rush /i.test(t)){
          const y = yardsIn(t); if (y == null){ skipped.push(t); return; }
          p = {t:'run', ...(who ? {r:who} : {}), y:td && toGoal != null ? toGoal : y};
          const tk = tacklers(t); if (tk.length) p.tk = tk;
        } else if (/ sacked /i.test(t)){
          const y = yardsIn(t), safety = /safety/i.test(t);
          p = {t:'pass', ...(who ? {qb:who} : {}), res:'s', sy:safety && c0 ? c0.spot : Math.abs(y || 0)};
          const by = tacklers(t); if (by.length) p.by = by;
        } else if (/ pass intercepted /i.test(t)){
          const m = t.match(/intercepted by (.+?) at (?:the )?(\S+? ?\d{1,2}|50 yardline)/i), ib = m && num(m[1]);
          const caught = m ? posIn(spotIn(m[2]), O) : null;
          const r = t.match(/return (-?\d+|loss of (\d+)) yards?/i), ry = r ? (r[2] ? -r[2] : +r[1]) : 0;
          p = {t:'pass', ...(who ? {qb:who} : {}), res:'x', at:caught != null && c0 ? caught - c0.spot : 0, ry:td && caught != null ? caught : ry, ...(ib ? {ib} : {})};
        } else if (/ pass incomplete/i.test(t)){
          const m = t.match(/incomplete to ([^,(.]+)/i), to = m && num(m[1]);
          p = {t:'pass', ...(who ? {qb:who} : {}), ...(to ? {to} : {}), res:'i'};
        } else if (/ pass complete /i.test(t)){
          const m = t.match(/complete to (.+?) for /i), to = m && num(m[1]), y = yardsIn(t); if (y == null){ skipped.push(t); return; }
          p = {t:'pass', ...(who ? {qb:who} : {}), ...(to ? {to} : {}), res:'c', y:td && toGoal != null ? toGoal : y};
          const tk = tacklers(t); if (tk.length) p.tk = tk;
        } else { skipped.push(t); return; }
        // "…, Brittyn St. for 2 yards to the WICHITA-36": a lateral after the catch or carry.
        const lt = /\bfor (?:no gain|loss of \d+ yards?|-?\d+ yards?) to the [^,]+?, (?!fumble|PENALTY)([A-Z][^,()]+?) for (no gain|loss of (\d+) yards?|(-?\d+) yards?) to the/i.exec(t);
        if (lt && (p.t === 'run' || p.res === 'c')){ const r2 = num(lt[1]); if (r2) p.lat = {r:r2, y:lt[3] ? -lt[3] : lt[4] ? +lt[4] : 0}; }
        // A fumble is measured to where it was recovered (their stat sheet: Brendel 12 then recovered 2 yards on is 14).
        if (fum && fum.at && c0 && (p.t === 'run' || p.res === 'c') && !td){
          const rec = posIn(fum.at, O), gain = p.t === 'run' ? p.y : p.y;
          if (rec != null && rec !== c0.spot + gain + ((p.lat && p.lat.y) || 0)){ p.y = rec - c0.spot - ((p.lat && p.lat.y) || 0); delete fum.at; }
        }
        if (fum) p.fum = fum;
      } else if (type === 'K'){
        const m = t.match(/^(.+?) kickoff (\d+) yards? to the/i), k = m && num(m[1]);
        p = {t:'ko', ...(k ? {k} : {}), ...(m ? {d:+m[2]} : {})};
        const r = t.match(/, (.+?) return (-?\d+|loss of (\d+)) yards?/i);
        if (r){ const ret = num(r[1]); Object.assign(p, {res:'ret', ...(ret ? {ret} : {}), ry:r[3] ? -r[3] : +r[2]}); if (/out-of-bounds/i.test(t.slice(r.index))) p.oob = true;
          const tk = tacklers(t); if (tk.length) p.tk = tk; }
        else if (/touchback/i.test(t)) p.res = 'tb';
        else if (/fair catch/i.test(t)){ const f = t.match(/fair catch by ([^,.]+)/i), ret = f && num(f[1]); Object.assign(p, {res:'fc', ...(ret ? {ret} : {})}); }
        else p.res = 'spot';
        const fum = fumIn(t, O === 'A' ? 'H' : 'A'); if (fum) p.fum = fum;
        add(p, null, clk, pid); lastTD = false; return;          // a kickoff stands on its own
      } else if (type === 'U'){
        const m = t.match(/^(.+?) punt (\d+) yards? to the/i), k = m && num(m[1]);
        p = {t:'punt', ...(k ? {k} : {}), ...(m ? {d:+m[2]} : {})};
        const r = t.match(/, (.+?) return (-?\d+|loss of (\d+)) yards?/i);
        if (r){ const ret = num(r[1]); Object.assign(p, {res:'ret', ...(ret ? {ret} : {}), ry:r[3] ? -r[3] : +r[2]}); const tk = tacklers(t); if (tk.length) p.tk = tk; }
        else if (/touchback/i.test(t)) p.res = 'tb';
        else if (/fair catch/i.test(t)){ const f = t.match(/fair catch by ([^,.]+)/i), ret = f && num(f[1]); Object.assign(p, {res:'fc', ...(ret ? {ret} : {})}); }
        else if (/out-of-bounds/i.test(t)) p.res = 'oob';
        else p.res = 'down';
        const fum = fumIn(t, O === 'A' ? 'H' : 'A'); if (fum) p.fum = fum;
      } else if (type === 'F'){
        const m = t.match(/^(.+?) field goal attempt from (\d+) (GOOD|MISSED|BLOCKED|NO GOOD)/i), k = m && num(m[1]);
        p = {t:'fg', ...(k ? {k} : {}), ...(m ? {d:+m[2]} : {}), res:m && /good/i.test(m[3]) && !/no good/i.test(m[3]) ? 'good' : m && /block/i.test(m[3]) ? 'blk' : 'no'};
      } else if (type === 'X'){
        // "kick attempt good", and the two-point tries their crew files with them: "Cooper Herrman rush attempt good",
        // "X pass attempt to Y failed" (5A, 2026-11-28: Carroll's 2 points read as a missed kick).
        const m = t.match(/^(.+?) (kick|rush|pass) attempt(?: to (.+?))? (good|failed|blocked|no good)/i), k = m && num(m[1]);
        const res = m && /^good/i.test(m[4]) ? 'good' : m && /block/i.test(m[4]) ? 'blk' : 'no', how = m ? m[2].toLowerCase() : 'kick';
        const to = m && m[3] && num(m[3]);
        add(how === 'rush' ? {t:'try', kind:'run', ...(k ? {r:k} : {}), res:res === 'blk' ? 'no' : res}
          : how === 'pass' ? {t:'try', kind:'pass', ...(k ? {qb:k} : {}), ...(to ? {to} : {}), res:res === 'blk' ? 'no' : res}
          : {t:'try', kind:'kick', ...(k ? {k} : {}), res}, null, clk, pid);
        lastTD = false; return;
      } else if (type === 'E'){
        if (!pen){ skipped.push(t); return; }
        add({t:'pen', pen}, lastTD ? null : w, clk, pid); return;
      } else { skipped.push(t); return; }
      // A flag that didn't wipe the play out: the play counts, and the flag follows it.
      // A flag that didn't wipe the play out is marked off after it, the way their sheet counts it: the play keeps the
      // first down it earned, and the flag isn't a second one (5A: Carroll's face mask after a run that made the line).
      if (pen && !noPlay) p.pen = {...pen, enf:'dead'};
      add(p, w, clk, pid);
      lastTD = td;
    });
  });
  if (E.ins.end) E.ins.end.forEach(q2 => { plays.push(q2); want.push(null); });
  // Their crew times only the start of each drive, so a play with no time takes the next time known in its quarter
  // (0:00 once the quarter is over): drives, and time of possession, come out as their sheet has them. Marked as
  // worked out, so the play-by-play doesn't show it.
  { let nxt = null;
    for (let i = plays.length - 1; i >= 0; i--){
      const p = plays[i];
      if (p.t === 'endq' || p.t === 'final'){ nxt = 0; continue; }
      if (p.clk != null){ nxt = p.clk; continue; }
      if (nxt != null && !['set'].includes(p.t)) plays[i] = {...p, clk:nxt, clkGuess:true};
    } }   // added by hand after their last row
  if (at(status, 'complete') === 'Y'){ while (q < 4){ plays.push({t:'endq', ps:`end${q}`}); want.push(null); q++; } plays.push({t:'endq', ps:`end${q}`}); want.push(null); plays.push({t:'final', ps:'final'}); want.push(null); }

  // The ball where their crew says it was before each play (the TurboStats import's way: a few passes, each replaying
  // the game once and putting a "set" wherever the reading has drifted).
  const firstK = xml.querySelector('play[type="K"]'), fk = firstK && ctx(at(firstK, 'context'));
  const shell = {set:{qtr:+at(xml.querySelector('rules'), 'mins') || 12, men:11, firstKick:fk ? fk.poss : 'H'},
    teams:{A:{name:'A', abbr:'A', roster:{}}, H:{name:'H', abbr:'H', roster:{}}}};
  prestoSquare(shell, plays, want);

  const date = turboDate(at(venue, 'date'));
  const game = {
    id:`ps-${ids.event}`, created:Date.now(), updated:Date.now(), share:!quietNow(), from:'presto', src:prestoUrl(ids),
    feed:{presto:ids, done:at(status, 'complete') === 'Y', append:true, ...(edits ? {edits} : {})},
    teams:{A:{...team(tV, 'A'), roster:roster.A}, H:{...team(tH, 'H'), roster:roster.H}},
    set:{...shell.set, date, roster:{A:roster.A, H:roster.H}}, roster:{A:roster.A, H:roster.H},
    // The clock their crew is running (Chuck, 2026-11-28: "it's not updating the time"), not just the times on plays.
    // Their status clock can trail the times on their plays: whichever is later in the quarter wins.
    date, clk:(c => c != null ? {s:c, run:at(status, 'running') === 'T' && c > 0, at:Date.now()} : {s:shell.set.qtr * 60, run:false, at:0})(
      (() => { const sc = clockIn('clock ' + at(status, 'clock')); let pc = null;
        for (let i = plays.length - 1; i >= 0 && plays[i].t !== 'endq'; i--) if (plays[i].clk != null){ pc = plays[i].clk; break; }
        return sc == null ? pc : pc == null ? sc : Math.min(sc, pc); })()),
    clkUsed:true, plays
  };
  game.feed.clk = game.clk.s;
  const topOf = el => { const v = at(el && el.querySelector('totals misc'), 'top'), m = String(v).match(/^(\d+):(\d{2})$/); return m ? +m[1] * 60 + +m[2] : 0; };
  if (topOf(tV) || topOf(tH)) game.topFix = {A:topOf(tV), H:topOf(tH)};   // the last time their crew set, so a later check can tell when it moves
  const theirs = {A:+at(tV && tV.querySelector('linescore'), 'score') || 0, H:+at(tH && tH.querySelector('linescore'), 'score') || 0};
  return {game, skipped, theirs, want};
}

// Put the ball where their crew says it was before each play that has a "want", replaying a few times and putting a
// "set" ahead of any play where the reading has drifted. plays and want change in place.
function prestoSquare(shell, plays, want){
  for (let pass = 0; pass < 8; pass++){
    const log = replay({...shell, plays}).log, ins = [];
    log.forEach(e => {
      const wt = want[e.i]; if (!wt) return;
      if (e.phase === 'try'){ ins.push([e.i, {t:'try', kind:'kick', res:'no'}]); return; }
      if (e.phase !== 'play') return;
      if (e.poss === wt.poss && e.spot === wt.spot && e.down === wt.down) return;
      ins.push([e.i, {t:'set', poss:wt.poss, spot:wt.spot, down:wt.down, ...(wt.togo ? {togo:wt.togo} : {goal:1})}]);
    });
    if (!ins.length) break;
    ins.reverse().forEach(([i, p]) => { plays.splice(i, 0, p); want.splice(i, 0, null); });
  }
}

/* ---------- bringing one in, and keeping up with it ---------- */
async function prestoImport(link){
  const ids = prestoIds(link);
  if (!ids) throw new Error('That isn’t a prestolivestats.com game link.');
  const {xml} = await prestoFetch(ids);
  const old = db.games[`ps-${ids.event}`];   // brought in again: built over once, then new plays only
  const {game, skipped, theirs} = prestoGame(xml, ids);   // brought in again: read fresh, the way their final sheet has it
  if (old){ game.share = old.share || game.share; game.created = old.created || game.created; game.date = game.set.date = old.date || game.date; }
  db.games[game.id] = game; g = game; resetUi(); save(); refresh();
  const ours = replay(game).st.score, A = game.teams.A, H = game.teams.H;
  return `${A.name} ${ours.A} at ${H.name} ${ours.H} — following the host's Presto stats, ${game.plays.length} plays so far.`
    + (ours.A === theirs.A && ours.H === theirs.H ? ' The score matches theirs.' : ` Their stats say ${theirs.A}-${theirs.H}: check the play-by-play.`)
    + (skipped.length ? ` ${skipped.length} ${skipped.length === 1 ? 'play' : 'plays'} couldn’t be read.` : '')
    + ' New plays come in on their own, every 5 seconds, while this page is open.';
}
// Every 5 seconds, each followed game that isn't over is read again; anything new is saved, so the boards follow.
const prestoFollow = {busy:false, seen:{}};
async function prestoTick(){
  if (prestoFollow.busy || !sync.user || sync.user.uid !== ADMIN_UID) return;
  const list = Object.values(db.games || {}).filter(x => x && x.feed && x.feed.presto && (!x.feed.done || !x.feed.named));
  if (!list.length) return;
  prestoFollow.busy = true;
  try {
    for (const x of list){
      try {
        const {xml, text} = await prestoFetch(x.feed.presto);
        // He's fixing a play in this game right now: wait, or the redraw resets the box he's typing in.
        if (g && g.id === x.id && (ui.editing != null || ui.type || ui.qtext || ui.qedit)) continue;
        if (prestoFollow.seen[x.id] === text) continue;   // nothing new, not even the clock
        prestoFollow.seen[x.id] = text;
        // The one rebuild reads their feed fresh: a fix saved before this was often the reset box saving their own version.
        const {game, want} = prestoGame(xml, x.feed.presto, x.feed.append ? x.feed.edits : null);
        // Every play is final once it's in (Chuck, 2026-11-28: "the refresh only adds new plays but does not affect previous
        // entries. Only manual changes can change previous plays"): a read only adds what's new. The first read after this
        // came in builds the game once over, so every play carries their id to be known by.
        if (x.feed.append){
          const known = new Set(x.plays.map(p => p.ps).filter(Boolean)), add = [], addW = [];
          game.plays.forEach((p, k) => { if (p.ps && !known.has(p.ps)){ add.push(p); addW.push(want[k]); } });
          const sameClk2 = x.feed.clk === game.clk.s;
          const missing = prestoMissing(x, game);
          if (!add.length && !missing && sameClk2 && !!game.feed.done === !!x.feed.done) continue;
          if (add.length){
            const plays = x.plays.concat(add), w = x.plays.map(() => null).concat(addW);
            prestoSquare({set:{...x.set}, teams:{A:{name:'A', abbr:'A', roster:{}}, H:{name:'H', abbr:'H', roster:{}}}}, plays, w);
            x.plays = plays;
          }
          if (!sameClk2) x.clk = game.clk;
          // The roster only gains players: a name he fixed by hand stays as he typed it.
          ['A', 'H'].forEach(s => { x.teams[s].roster = {...game.teams[s].roster, ...(x.teams[s].roster || {})}; });
          x.roster = {A:x.teams.A.roster, H:x.teams.H.roster}; x.set.roster = x.roster; x.clkUsed = true;
          x.feed = {...x.feed, done:game.feed.done, clk:game.clk.s, named:!prestoMissing(x, game)};
          if (game.topFix) x.topFix = game.topFix;
          x.updated = Date.now(); db.games[x.id] = x; persist(); syncPush(x, 0);
          if (g && g.id === x.id) refresh();
          continue;
        }
        const sameSet = ['firstKick', 'qtr', 'men'].every(k => x.set[k] === game.set[k]);
        // Their crew sets the time only at a change of possession, a score or a timeout (Chuck, 2026-11-28): their clock
        // replaces ours only when theirs moves, so a time set or a clock run by hand in between stays.
        const sameClk = x.feed.clk === game.clk.s;
        if (sameSet && sameClk && JSON.stringify(game.plays) === JSON.stringify(x.plays) && !!game.feed.done === !!x.feed.done) continue;
        // Who kicked off first isn't in their feed until the kickoff is: a game brought in before it guessed, and the
        // plays are built for the real one (5A, 2026-11-28: Blue Valley had Carroll's ball until this was copied over).
        x.plays = game.plays; x.roster = game.roster; x.clkUsed = true;
        if (!sameClk) x.clk = game.clk;
        x.feed = {...game.feed, clk:game.clk.s, append:true};
        Object.assign(x.set, {firstKick:game.set.firstKick, qtr:game.set.qtr, men:game.set.men, roster:game.set.roster});
        ['A', 'H'].forEach(s => { x.teams[s].roster = game.teams[s].roster; });
        x.updated = Date.now(); db.games[x.id] = x; persist(); syncPush(x, 0);
        if (g && g.id === x.id) refresh();
      } catch (e) { /* their site didn't answer this time: next tick */ }
    }
  } finally { prestoFollow.busy = false; }
}
setInterval(prestoTick, 5000);   // every 5 seconds (Chuck, 2026-11-28)

// The scorer fixing a followed game (Chuck, 2026-11-28: "I need to be able to edit the play by play from the link. it
// has some errors"): the change is kept against their play's id, so the next read of their feed builds it in again
// instead of putting their version back. kind: 'edit' (i, the new play), 'del' (i), 'ins' (i, the new play, put in
// ahead of play i).
function feedEdit(kind, i, p){
  if (!g || !g.feed || !g.feed.presto) return;
  const E = g.feed.edits || (g.feed.edits = {fix:{}, ins:{}});
  const old = g.plays[i], same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const dropIns = q => { const l = E.ins[q.psIns]; if (!l) return -1; const k = l.findIndex(x => same(x, q)); if (k >= 0) l.splice(k, 1); return k; };
  if (kind === 'ins'){
    let key = 'end', before = 0;
    for (let k = i; k < g.plays.length; k++) if (g.plays[k].ps){ key = g.plays[k].ps.replace(/\/pen$/, ''); break; }
    for (let k = i - 1; k >= 0 && !g.plays[k].ps; k--) if (g.plays[k].psIns === key) before++;
    p.psIns = key; (E.ins[key] = E.ins[key] || []).splice(before, 0, p);
  } else if (kind === 'edit' && old){
    if (old.ps){ p.ps = old.ps; E.fix[old.ps] = p; }
    else if (old.psIns){ const k = dropIns(old); p.psIns = old.psIns; (E.ins[old.psIns] = E.ins[old.psIns] || []).splice(Math.max(0, k), 0, p); }
  } else if (kind === 'del' && old){
    if (old.ps) E.fix[old.ps] = 'del';
    else if (old.psIns) dropIns(old);
  }
}

// A number on a play with no name behind it on this game's roster, that their roster has: the "1A" a game brought in
// before lettered jerseys were kept had no name to show (5A, 2026-11-28).
function prestoMissing(x, game){
  return ['A', 'H'].some(side => Object.keys(game.teams[side].roster || {}).some(k => !(x.teams[side].roster || {})[k]
    && new RegExp(`"${k}"`).test(JSON.stringify(x.plays))));
}
