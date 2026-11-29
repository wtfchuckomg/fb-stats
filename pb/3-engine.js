/* ================================================================
   Engine. A game is its setup plus an ordered list of plays; every
   score, down, spot and stat is derived by replaying that list, so
   editing or deleting any play corrects everything after it.
   Positions are yards from the possessing team's own goal line.
   ================================================================ */
const NFHS = {kickFrom:40, safetyKickFrom:20, touchback:20, tryFrom:3, oobFreeKick:25, oobKickPen:5, fgExtra:17};
const other = s => s === 'H' ? 'A' : 'H';
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const ord = n => n + (['th','st','nd','rd'][n] || 'th');
const fy = x => { const w = Math.floor(x), h = x - w >= .5; return h ? (w ? w + '½' : '½') : String(w); };

// NFHS penalty yardage. Only the four roughing fouls carry an automatic
// first down; illegal forward pass, intentional grounding and illegal touching (Chuck, 2026-10-19: 5 yards
// from the previous spot and loss of down) lose the down.
const PENALTIES = [
  ['False start',5,'O'],['Encroachment',5,'D'],['Offside',5,'D'],['Delay of game',5,'E'],
  ['Illegal formation',5,'O'],['Illegal motion',5,'O'],['Illegal shift',5,'O'],['Illegal snap',5,'O'],
  ['Illegal substitution',5,'E'],['Too many players',5,'E'],['Ineligible downfield',5,'O'],
  ['Illegal forward pass',5,'O','l'],['Intentional grounding',5,'O','l'],['Illegal touching',5,'O','l'],['Running into the kicker',5,'D'],
  ['Free-kick infraction',5,'E'],['Invalid fair catch signal',5,'D'],
  ['Holding',10,'E'],['Illegal use of hands',10,'E'],['Illegal block in the back',10,'E'],
  ['Pass interference',15,'E'],['Kick-catch interference',15,'D'],['Facemask',15,'E'],['Horse-collar',15,'D'],
  ['Personal foul',15,'E'],['Unnecessary roughness',15,'E'],['Late hit',15,'E'],['Targeting',15,'E'],
  ['Clipping',15,'E'],['Chop block',15,'E'],['Illegal block below the waist',15,'E'],['Tripping',15,'E'],
  ['Head slap',15,'E'],['Illegal participation',15,'E'],['Unsportsmanlike conduct',15,'E'],
  ['Roughing the passer',15,'D','a'],['Roughing the kicker',15,'D','a'],
  ['Roughing the holder',15,'D','a'],['Roughing the snapper',15,'D','a'],['Other',5,'E']
].map(([name,y,s,f]) => ({name, y, s, a: f === 'a', l: f === 'l'}));

const TEAM_KEYS = 'fd fdR fdP fdX rushN rushY passC passA passY passTD passInt sk skY pen penY fum fumL pnt pntY pntTB pntBlk prN prY krN krY koN koY koTB intN intY d3a d3m d4a d4m plays top'.split(' ');
// kadj / cadj: points a 6-man kick or conversion is worth beyond the 11-man count (a field goal +1, a kicked try +1, a
// run or pass try -1), so every points total that adds up fgm, xpm and two gets 6-man games right too.
const PL_KEYS = 'pc pa py ptd pint plg psk pskY ru ry rtd rlg re rey retd relg tk ast tfl sk dint dintY fr ff pbu bk fum fuml ofr fgm fga fglg xpm xpa ko koy ktb pu puy pulg pi20 ptb kr kry krtd krlg pr pry prtd prlg tds two pts kadj cadj'.split(' ');
const zeros = keys => Object.fromEntries(keys.map(k => [k, 0]));

// 11-man plays NFHS on a 100-yard field. Kansas 8-man plays an 80-yard field
// (midfield at the 40) with its own kickoff and touchback spots. Any spot can be
// changed per game in Setup.
// Kansas 6-man (Chuck, 2026-11-28): the 80-yard field, 15 yards for a first down, a field goal worth 4, a kicked try
// worth 2 and a run or pass try worth 1. Its kickoff, touchback, safety and overtime spots are 8-man's.
// fd: yards for a first down; fg, kick, conv: points for a field goal, a kicked try, a run or pass try.
const FORMATS = {
  11: {len:100, kickFrom:40, tb:20, safety:20, ot:10, fd:10, fg:3, kick:1, conv:2},
  8:  {len:80,  kickFrom:30, tb:15, safety:15, ot:10, fd:10, fg:3, kick:1, conv:2},
  6:  {len:80,  kickFrom:30, tb:15, safety:15, ot:15, fd:15, fg:4, kick:2, conv:1}   // 6-man overtime from the 15 (Chuck, 2026-11-28)
};
const menLabel = men => men === 6 ? '6-man' : men === 8 ? '8-man' : '11-man';
/* A roster line can carry the player's class: "7 Cole Brandt SR". The number and the name are what the game runs
   on, so the class is split off here — otherwise a play reads "#3 SR rush for 3 yards", the last word of the name
   being taken for a surname. It is shown wherever a player is listed by name (box score, leaders, stats). */
const CLASS_WORD = {sr:'SR', jr:'JR', so:'SO', fr:'FR', sen:'SR', senior:'SR', jun:'JR', junior:'JR', soph:'SO', sophomore:'SO', fresh:'FR', freshman:'FR', 9:'FR', 10:'SO', 11:'JR', 12:'SR'};
function splitClass(s){
  // A roster copied out of a spreadsheet keeps its columns ("Brett Lemonds⇥SR⇥WR⇥LB⇥5'9"⇥155"): the name is the
  // first, and the class the next when it is one. Rosters saved before this was read carry the columns still.
  let str = String(s || '');
  if (str.includes('\t')){ const f = str.split('\t').map(v => v.trim()); str = f[0] + (f[1] && CLASS_WORD[f[1].toLowerCase()] ? ' ' + f[1] : ''); }
  // An old "35 /50 Nathan Miller" line: the second number rode along in the name.
  const full = str.replace(/^[\/,&]?\s*\d{1,2}\s+(?=\D)/, '').trim();
  const m = full.match(/\s+([A-Za-z]{2,9}|9|1[0-2])\.?$/);
  const yr = m && CLASS_WORD[m[1].toLowerCase()];
  return yr ? {name:full.slice(0, m.index).trim(), yr} : {name:full, yr:''};
}
const playerName = s => splitClass(s).name;
// A player with one number at home and another on the road is on the roster once, as "7/82": home number first.
// Side A is the visitors, so they're looked up by the second number; everyone else by the number they wear.
function rosterGet(roster, n, side){
  if (!roster || n == null || n === '') return undefined;
  const want = String(n);
  for (const k in roster){
    if (!k.includes('/')) continue;
    const [home, away] = k.split('/');
    if ((side === 'A' ? away : home) === want) return roster[k];
  }
  return roster[want];
}
// The number a player wears in this game, from a roster key: "7/82" is 7 at home, 82 on the road.
const rosterNum = (k, side) => String(k).includes('/') ? String(k).split('/')[side === 'A' ? 1 : 0] : String(k);

function rulesOf(game){
  const s = (game && game.set) || {}, men = +s.men === 8 ? 8 : +s.men === 6 ? 6 : 11, f = FORMATS[men];
  const num = (v, d) => +v > 0 ? +v : d;
  return {men, len:f.len, kickFrom:num(s.kickFrom, f.kickFrom), tb:num(s.tb, f.tb), safety:num(s.safety, f.safety), ot:num(s.ot, f.ot),
    fd:f.fd, fg:f.fg, kick:f.kick, conv:f.conv};
}

// A line score the scorer typed in (the Line score window) in place of what the plays added up to: each quarter's
// points, or null for a quarter that was never played — an 8-man game stopped by the 45-point rule, say — which
// shows an X. The total follows the numbers typed.
function applyLines(L, st){
  const num = v => v == null || v === '' ? null : (+v || 0);
  let last = 0;
  ['A', 'H'].forEach(s => {
    const row = (L[s] || []).slice(0, 5).map(num);
    while (row.length < 5) row.push(null);
    st.lines[s] = row;
    st.score[s] = row.reduce((a, v) => a + (v || 0), 0);
    row.forEach((v, i) => { if (v != null && i + 1 > last) last = i + 1; });
  });
  st.qPlayed = last;
  st.typed = true;   // show these numbers as typed, even in a quarter the clock hasn't reached
}

// No half yards anywhere: a ½ saved in a play (typed "1.5", or worked out from a ½-yard spot before the whole-yard
// rule) rounds up to the next yard when the game is replayed.
const upYd = v => v == null || v === '' || !isFinite(+v) || Number.isInteger(+v) ? v : Math.ceil(+v);
function wholeYards(p){
  const fix = (o, ks) => { if (!o || !ks.some(k => upYd(o[k]) !== o[k])) return o; const c = {...o}; ks.forEach(k => { c[k] = upYd(c[k]); }); return c; };
  let q = fix(p, ['y', 'd', 'ry', 'sy', 'at', 'spot']);
  ['fum', 'lat', 'pen'].forEach(k => { const v = q[k] && fix(q[k], ['y', 'ry', 'foul', 'ball']); if (q[k] && v !== q[k]) q = {...q, [k]:v}; });
  return q;
}
// `from`: stats count only from that play on (the 2nd-half toggle); the game itself still replays from the start.
function replay(g, upto = g.plays.length, from = 0){
  const RU = rulesOf(g), FL = RU.len, HALF = FL / 2;
  const T = g.teams, qSec = (g.set.qtr || 12) * 60, otSpot = FL - RU.ot;
  let st = {q:1, phase:'kick', kickKind:'kickoff', poss:g.set.firstKick || 'H', kickFrom:RU.kickFrom,
    spot:0, down:1, ltg:10, score:{A:0,H:0}, lines:{A:[0,0,0,0,0],H:[0,0,0,0,0]}, to:{A:3,H:3},
    ot:null, final:false, drive:null, fresh:false, qPlayed:0, typed:false,
    // A player who changes jerseys mid-game: the new number points back at the one he started in,
    // so his stats stay on one line and his name still shows.
    worn:{A:{}, H:{}}};
  let S = {team:{A:zeros(TEAM_KEYS), H:zeros(TEAM_KEYS)}, pl:{A:{}, H:{}}};
  let scoring = [], drives = [], clk = null, tags = [], trace = [], curI = 0;   // curI: the play being replayed
  // A spot foul by the team carrying the ball, behind where the run ended, ends the run at the spot of the foul
  // (NFHS Statisticians' Manual, Penalties, Provision 1): the runner is credited to there and no farther.
  // flagNow is this play's flag while it's replayed.
  let flagNow = null, defer = null;
  const foulCut = (side, from, to) => {
    const f = flagNow;
    return f && f.side === side && f.foul > from && f.foul < to ? f.foul : to;
  };
  // With a flag marked off after the play, the down is settled once the flag is, not where the run ended: a first
  // down the run reached can still be walked back short of the line, and a 4th down replayed isn't lost on downs.
  // defer notes what the play itself did (its kind of first down, whether it reached the line, the down it was).
  const log = [];

  const ab = s => T[s].abbr || s;
  // The number a jersey change points back at, following a chain (5 -> 35 -> 12).
  const worn = (s, n) => {
    let k = String(n);
    for (let i = 0; i < 5 && st.worn[s][k] != null; i++) k = String(st.worn[s][k]);
    return k;
  };
  const nm = (s, n) => {
    if (n === '' || n == null) return ab(s);
    if (n === 'team') return 'TEAM';
    const who = playerName(rosterGet(T[s].roster, n, s)) || playerName(rosterGet(T[s].roster, worn(s, n), s)) || playerName(fillName(T[s].name, worn(s, n), s));
    // A host's second #1 comes in as "1A" to keep the two apart; it reads as the 1 on his jersey (Chuck, 2026-11-28).
    const no = String(n).replace(/^(\d{1,2})[A-Z]$/i, '$1');
    return who ? `#${no} ${who.split(' ').slice(-1)[0]}` : `#${no}`;
  };
  // Scoring plays go by full name, no number (Chuck, 2026-10-19): "#3 Lewis" becomes "Keason Lewis" wherever a
  // roster on either side has #3 with that last name. A number with no name behind it stays as it is.
  const fullNm = (s, n) => playerName(rosterGet(T[s].roster, n, s)) || playerName(rosterGet(T[s].roster, worn(s, n), s)) || playerName(fillName(T[s].name, worn(s, n), s));
  const plainNames = (s, txt) => String(txt || '').replace(/#(\w+) (\S+)/g, (m, n, last) => {
    for (const t of [s, other(s)]){ const w = fullNm(t, n); if (w && w.split(' ').slice(-1)[0] === last) return w; }
    return m;
  });
  const yl = (s, pos) => { pos = clamp(pos, 0, FL); if (pos === HALF) return String(HALF);
    return pos < HALF ? `${ab(s)} ${fy(pos)}` : `${ab(other(s))} ${fy(FL - pos)}`; };
  const yds = g => g > 0 ? `for ${fy(g)} yard${g === 1 ? '' : 's'}` : g < 0 ? `for a loss of ${fy(-g)}` : 'for no gain';
  const plural = (n, w) => `${fy(n)} ${w}${n === 1 ? '' : 's'}`;
  // A player who changed jerseys (Chuck, 2026-10-26: Flinthills' Beau Hall showed up twice) is one line: a number
  // whose name is already on a line for that side adds to that line.
  const nameAt = (s, j) => playerName(rosterGet(T[s].roster, j, s)) || playerName(fillName(T[s].name, j, s));
  const pl = (s, n) => {
    if (n === '' || n == null) return null;
    let k = n === 'team' ? 'team' : worn(s, n);
    if (k !== 'team' && !S.pl[s][k]){
      const nm = nameAt(s, k);
      const twin = nm && Object.keys(S.pl[s]).find(j => j !== 'team' && nameAt(s, j) === nm);
      if (twin) k = twin;
    }
    return S.pl[s][k] || (S.pl[s][k] = Object.assign({n:k}, zeros(PL_KEYS)));
  };
  const bump = (o, k, v = 1) => { if (o) o[k] += v; };
  const long = (o, k, v) => { if (o && v > o[k]) o[k] = v; };
  const list = a => (a || []).filter(x => x !== '' && x != null);
  // The ball's path on this play, for the field drawing: legs along the ground ('run') or in the air ('pass',
  // 'kick'), from and to in team s's frame, kept in yards from the visitors' goal. x marks a pass or kick that failed.
  const leg = (k, s, from, to, x = false) => {
    const out = k === 'run' ? 3 : 9;   // a runner stops just over the goal line; a kick carries to the posts
    const f = v => { v = clamp(v, -out, FL + out); return s === 'A' ? v : FL - v; };
    trace.push({k, s, a:f(from), b:f(to), x});
  };
  const tackleTxt = (s, a) => { a = list(a); return a.length ? ` (${a.map(n => nm(s, n)).join(', ')})` : ''; };
  function tackles(s, a, gain){
    a = list(a);
    a.forEach(n => { const p = pl(s, n); if (a.length === 1) p.tk++; else p.ast++; if (gain < 0) p.tfl += 1 / a.length; });
  }

  function sit(){
    if (st.final) return 'Final';
    if (st.phase === 'kick') return `${st.kickKind === 'free' ? 'Free kick' : 'Kickoff'} · ${ab(st.poss)} from the ${yl(st.poss, st.kickFrom)}`;
    if (st.phase === 'try') return `Try · ${ab(st.poss)} at the ${yl(st.poss, st.spot)}`;
    return `${ab(st.poss)} · ${ord(st.down)} & ${st.ltg >= FL ? 'Goal' : fy(st.ltg - st.spot)} at ${yl(st.poss, st.spot)}`;
  }

  /* ---- series, possession, drives ---- */
  function newSeries(s, spot){
    st.poss = s; st.spot = spot; st.down = 1; st.ltg = Math.min(FL, spot + RU.fd); st.phase = 'play'; st.fresh = true;
  }
  function kickoffBy(s, kind = 'kickoff'){
    st.phase = 'kick'; st.poss = s; st.kickKind = kind;
    st.kickFrom = kind === 'free' ? RU.safety : RU.kickFrom;
    // A flag put off until the kickoff ("pen r 15 on kickoff", Chuck 2026-11-06) is marked off from the kicking spot.
    if (st.koPen && st.koPen.length){
      for (const pen of st.koPen){ const y = enforce(pen); S.team[pen.side].pen++; S.team[pen.side].penY += y; }
      st.koPen = [];
    }
  }
  function driveTouch(){
    if (!st.drive || st.drive.team !== st.poss){
      closeDrive();
      st.drive = {team:st.poss, q:st.q, clk, start:st.spot, plays:0, last:st.spot, res:'', i0:curI};
    }
    st.drive.plays++;
  }
  function closeDrive(res, last){
    const d = st.drive; if (!d) return;
    if (last != null) d.last = last;
    d.res = res || d.res || '—'; d.endQ = st.q; d.endClk = clk; d.i1 = curI;
    if (d.clk != null && d.endClk != null && d.q <= 4 && d.endQ <= 4){
      d.time = Math.max(0, (d.endQ - d.q) * qSec + d.clk - d.endClk);
      S.team[d.team].top += d.time;
    }
    drives.push(d); st.drive = null;
  }
  function endGame(){ closeDrive(st.q > 4 ? 'End of OT' : 'End of game'); st.final = true; st.phase = 'final'; }

  /* ---- overtime (NFHS tiebreaker, Kansas plan: 10-yard line) ---- */
  function otSeries(s){ st.ot.cur = s; newSeries(s, otSpot); st.ltg = Math.min(FL, otSpot + RU.fd); }
  function otEnd(){
    const o = st.ot; o.done[o.cur] = true;
    if (o.done.A && o.done.H){
      if (st.score.A !== st.score.H) return endGame();
      o.n++; st.q = 4 + o.n; o.first = other(o.first); o.done = {A:false, H:false}; st.to = {A:1, H:1};
      return otSeries(o.first);
    }
    otSeries(other(o.cur));
  }

  /* ---- scoring ---- */
  function score(s, pts, how, desc){
    // Every overtime gets its own column: 1-4 are the quarters, 5 is OT, 6 is 2OT, and so on for as long as it goes.
    st.score[s] += pts;
    const qi = st.q - 1;
    ['A', 'H'].forEach(t => { while (st.lines[t].length <= qi) st.lines[t].push(0); });
    st.lines[s][qi] += pts;
    tags.push(['score', `${ab('A')} ${st.score.A} – ${ab('H')} ${st.score.H}`]);
    if (how === 'try'){
      const last = scoring[scoring.length - 1];
      if (last){ last.A = st.score.A; last.H = st.score.H; }
      return;
    }
    scoring.push({q:st.q, clk, side:s, how, desc:plainNames(s, desc), A:st.score.A, H:st.score.H, i:curI});
  }
  function amendTry(txt){ const last = scoring[scoring.length - 1]; if (last && last.how === 'TD') last.desc += ` (${plainNames(last.side, txt)})`; }
  function touchdown(s, desc, scorer){
    if (st.drive && st.drive.team === s) closeDrive('TD', FL); else closeDrive();
    if (scorer){ scorer.tds++; scorer.pts += 6; }
    score(s, 6, 'TD', desc);
    // A second overtime team that goes ahead wins without a try.
    if (st.ot && st.ot.done[other(s)] && st.score[s] > st.score[other(s)]) { st.ot.done[s] = true; endGame(); return ' TOUCHDOWN. Game over.'; }
    st.phase = 'try'; st.poss = s; st.spot = FL - NFHS.tryFrom; st.down = 1; st.ltg = FL;
    return ' TOUCHDOWN.';
  }
  function safety(defense){
    closeDrive('Safety', 0);
    score(defense, 2, 'Safety', `Safety`);
    if (st.ot) otEnd(); else kickoffBy(other(defense), 'free');
    return ' SAFETY.';
  }
  function afterTry(){ if (st.ot) otEnd(); else kickoffBy(st.poss); }

  // Offense keeps the ball and reaches `end`: touchdown, safety, first down, next down or turnover on downs.
  function progress(end, fdKind, tdDesc, scorer){
    const O = st.poss, D = other(O), t = S.team[O];
    if (end >= FL){ if (fdKind){ t.fd++; t['fd' + fdKind]++; } return touchdown(O, tdDesc, scorer); }
    if (end <= 0) return safety(D);
    if (defer){ defer.kind = fdKind; defer.reached = end >= st.ltg; st.spot = end; return ''; }
    if (end >= st.ltg){
      if (fdKind){ t.fd++; t['fd' + fdKind]++; }
      newSeries(O, end); tags.push(['fd', '1st down']); return ' First down.';
    }
    if (st.down >= 4){
      closeDrive('Downs', end); tags.push(['to', 'Downs']);
      if (st.ot) otEnd(); else newSeries(D, FL - end);
      return ' Turnover on downs.';
    }
    st.down++; st.spot = end; return '';
  }
  function conversion(end){
    const t = S.team[st.poss], made = !defer && end >= st.ltg;
    if (defer) defer.conv = st.down;
    if (st.down === 3){ t.d3a++; if (made) t.d3m++; }
    if (st.down === 4){ t.d4a++; if (made) t.d4m++; }
  }

  // Carrier side `cs` loses a fumble at `pos` (cs frame).
  function fumbleLost(cs, cn, pos, f){
    const rs = other(cs);
    // Recovered somewhere else than where it came loose: "fum rec 6 at B6".
    if (f.at) pos = clamp(f.at.side === cs ? f.at.n : FL - f.at.n, 0, FL);
    bump(pl(cs, cn), 'fum'); bump(pl(cs, cn), 'fuml'); S.team[cs].fum++; S.team[cs].fumL++;
    bump(pl(rs, f.by), 'fr'); if (f.ff) bump(pl(rs, f.ff), 'ff');
    tags.push(['to', 'Fumble']);
    let txt = ` FUMBLE${f.ff ? ` forced by ${nm(rs, f.ff)}` : ''}, recovered by ${f.by ? nm(rs, f.by) : ab(rs)} at the ${yl(cs, pos)}`;
    if (st.drive && st.drive.team === cs) closeDrive('Fumble', pos);
    if (st.ot) { otEnd(); return txt + ' (ball dead).'; }
    const ry = f.td ? pos : (+f.ry || 0), fin = FL - pos + ry;   // a return that scored: however far it was from the goal
    if (ry) leg('run', rs, FL - pos, fin);
    if (ry) txt += ry > 0 ? `, returned ${plural(ry, 'yard')}` : `, lost ${plural(-ry, 'yard')}`;
    if (fin >= FL) return txt + '.' + touchdown(rs, `${f.by ? nm(rs, f.by) : ab(rs)} fumble return`, pl(rs, f.by));
    if (fin <= 0){ newSeries(rs, RU.tb); return txt + '. Touchback.'; }
    newSeries(rs, fin); return txt + '.';
  }
  // A fumble that goes out of bounds beyond a goal line, with nobody coming up with it. Through the other team's
  // end zone it is a touchback and their ball; out over the fumbling team's own goal line it is a safety.
  function fumbleOut(cs, cn, end){
    const rs = other(cs);
    bump(pl(cs, cn), 'fum'); bump(pl(cs, cn), 'fuml'); S.team[cs].fum++; S.team[cs].fumL++;
    tags.push(['to', 'Fumble']);
    if (end <= HALF) return ` FUMBLE, out of bounds in the end zone.` + safety(rs);
    const txt = ' FUMBLE, out of bounds through the end zone.';
    if (st.drive && st.drive.team === cs) closeDrive('Fumble', FL);
    if (st.ot){ otEnd(); return txt + ' Touchback (ball dead).'; }
    newSeries(rs, RU.tb);
    return txt + ` Touchback. ${ab(rs)} ball at the ${yl(rs, RU.tb)}.`;
  }
  // Two fumbles on one play: the first recovery is only a waypoint, and the second one settles it.
  function fumbleTwice(cs, cn, pos, f){
    const f2 = f.then, h1 = f.lost ? other(cs) : cs, O = st.poss;
    const p1 = f.at ? clamp(f.at.side === cs ? f.at.n : FL - f.at.n, 0, FL) : pos;   // cs frame
    bump(pl(cs, cn), 'fum'); S.team[cs].fum++; if (f.lost){ S.team[cs].fumL++; bump(pl(cs, cn), 'fuml'); }
    bump(pl(h1, f.by), f.lost ? 'fr' : 'ofr'); if (f.ff) bump(pl(other(cs), f.ff), 'ff');
    tags.push(['to', 'Fumble']);
    if (f.lost && st.drive && st.drive.team === cs) closeDrive('Fumble', p1);
    let txt = ` ${f.lost ? 'FUMBLE' : 'Fumble'}${f.ff ? ` forced by ${nm(other(cs), f.ff)}` : ''}, recovered by ${f.by ? nm(h1, f.by) : ab(h1)} at the ${yl(cs, p1)}`;
    const from = h1 === cs ? p1 : FL - p1, ry = +f.ry || 0, end = clamp(from + ry, 0, FL);
    if (ry){ leg('run', h1, from, end); txt += `, ${ry > 0 ? 'returned ' + plural(ry, 'yard') : 'back ' + plural(-ry, 'yard')} to the ${yl(h1, end)}`; }
    txt += '.';
    if (st.ot){ otEnd(); return txt + ' (ball dead).'; }
    if (f2.ez) return txt + fumbleOut(h1, f.by, end);
    if (f2.lost) return txt + fumbleLost(h1, f.by, end, f2);
    txt += fumbleKept(h1, f.by, f2, end);
    const fin = clamp(end + (+f2.ry || 0), 0, FL);
    if (h1 === O) return txt + progress(fin, null);
    newSeries(h1, fin); return txt;
  }
  // Where a muff was fallen on, when it rolled away from where it was muffed ("muffed a50 rec 22 at b38"), in s's frame.
  const muffAt = (p, s) => clamp(p.mat.side === s ? p.mat.n : FL - p.mat.n, 1, FL - 1);
  // A muffed kick is a fumble by the man who muffed it (Chuck, 2026-11-14), and a lost one when the kicking team
  // falls on it. The receiving team's own recovery is an own-fumble recovery.
  function muffStats(R, p){
    bump(pl(R, p.by), 'fum'); S.team[R].fum++;
    if (p.mr){ if (p.ret != null) bump(pl(R, p.ret), 'ofr'); }
    else { bump(pl(R, p.by), 'fuml'); S.team[R].fumL++; }
  }
  // The offense gets its own fumble back; a teammate's advance moves the ball but isn't the carrier's yardage.
  function fumbleKept(cs, cn, f, end){
    bump(pl(cs, cn), 'fum'); S.team[cs].fum++;
    if (f.by) bump(pl(cs, f.by), 'ofr'); else if (f.self) bump(pl(cs, cn), 'ofr');   // his own side's recovery
    if (f.ff) bump(pl(other(cs), f.ff), 'ff');
    const adv = end != null ? +f.ry || 0 : 0;
    if (adv) leg('run', cs, end, clamp(end + adv, 0, FL));
    return ` Fumble${f.ff ? ` forced by ${nm(other(cs), f.ff)}` : ''}, recovered by ${f.by ? nm(cs, f.by) : f.self ? nm(cs, cn) : ab(cs)}${f.at && end != null ? ` at the ${yl(cs, end)}` : ''}${adv ? `, ${adv > 0 ? 'advanced ' + plural(adv, 'yard') : 'lost ' + plural(-adv, 'yard')} to the ${yl(cs, clamp(end + adv, 0, FL))}` : ''}.`;
  }

  /* ---- penalties ---- */
  function enforce(pen){
    const off = pen.side === st.poss;
    let y = +pen.y || 0;
    const base = st.phase === 'kick' ? 'kickFrom' : 'spot';
    // A spot foul: marched off from where the foul happened, or straight to where the ref put the ball.
    if (st.phase === 'play' && pen.ball != null){ st[base] = clamp(+pen.ball, 1, (FL - 1)); return y; }
    if (st.phase === 'play' && pen.foul != null) st[base] = clamp(+pen.foul, 1, (FL - 1));
    const room = off ? st[base] : FL - st[base];
    // Half the distance to the offender's goal, in whole yards: a foul on the 9 goes to the 4 (never onto the goal line).
    if (y > room / 2) y = room - (room >= 2 ? Math.max(1, Math.floor(room / 2)) : room);
    st[base] += off ? -y : y;
    return y;
  }
  function penalize(pen, seriesNew, pre, dead){
    // Roughing the kicker, passer, holder or snapper can only be on the defense (Chuck, 2026-10-19: "pen bs 15
    // roughing the kicker" typed with the punting team's name got no first down). Charged to the offense, it goes
    // to the defense, with the automatic first down that comes with it.
    if (pen.a && st.phase === 'play' && pen.side === st.poss) pen = Object.assign({}, pen, {side:other(st.poss)});
    // And the other way round: the loss-of-down fouls (illegal forward pass, grounding, illegal touching) are the offense's.
    if (pen.l && st.phase === 'play' && pen.side !== st.poss) pen = Object.assign({}, pen, {side:st.poss});
    const side = pen.side, offFoul = side === st.poss;
    // Where it's marched off from: the line of scrimmage, or the foul's own spot on a spot foul. Told the
    // ball spot instead, the foul is however many yards back the other way.
    const from = st.phase === 'kick' ? st.kickFrom
      : pen.foul != null ? clamp(+pen.foul, 1, (FL - 1))
      : pen.ball != null ? clamp(+pen.ball + (offFoul ? (+pen.y || 0) : -(+pen.y || 0)), 1, (FL - 1))
      : st.spot;
    // A dead-ball foul on the play that ended the last series is marked off before the new series is awarded,
    // so the chains are set afterwards and it stays 1st & 10 from wherever the ball ends up. Any other foul
    // comes after the line to gain is already set, and the line to gain never moves for a penalty.
    const wasFresh = st.phase === 'play' && st.down === 1 && st.ltg === Math.min(st.spot + RU.fd, FL);
    const full = +pen.y || 0, y = enforce(pen);
    S.team[side].pen++; S.team[side].penY += y;
    tags.push(['flag', 'Flag']);
    let txt = `PENALTY ${ab(side)} ${pen.name}${pen.n ? ` (${nm(side, pen.n)})` : ''}, ${plural(y, 'yard')}${y < full ? ' (half the distance)' : ''}`;
    if (st.phase === 'kick') return txt + `. Kick from the ${yl(st.poss, st.kickFrom)}.`;
    if (st.phase === 'try') return txt + `. Try from the ${yl(st.poss, st.spot)}.`;
    if (st.phase !== 'play') return txt + '.';
    txt += `, from the ${yl(st.poss, from)}${dead ? ' (dead ball)' : ''}`;
    if (seriesNew){ newSeries(st.poss, st.spot); return txt + '.'; }
    if (dead && wasFresh){ newSeries(st.poss, st.spot); return txt + '.'; }
    if (pre){ st.down = pre.down; st.ltg = pre.ltg; }          // the down is played over
    // Reaching the line to gain earns the down whoever was flagged: a foul marked off from a spot downfield can
    // still leave the ball past it, and the offence keeps the first down it had already run to.
    const auto = !offFoul && pen.a;
    if (auto || st.spot >= st.ltg){
      // The run's own first down if it got there and is still there after the walk-off; otherwise the flag's.
      const mine = !!(defer && defer.reached && defer.kind);
      S.team[st.poss].fd++; S.team[st.poss]['fd' + (mine ? defer.kind : 'X')]++;
      if (defer && defer.reached && defer.conv === 3) S.team[st.poss].d3m++;
      if (defer && defer.reached && defer.conv === 4) S.team[st.poss].d4m++;
      newSeries(st.poss, st.spot); tags.push(['fd', '1st down']);
      return txt + `${auto ? ', automatic first down' : ''}. First down.`;
    }
    if (offFoul && pen.l){
      txt += ', loss of down';
      if (st.down >= 4){
        closeDrive('Downs', st.spot); tags.push(['to', 'Downs']);
        if (st.ot) otEnd(); else newSeries(other(st.poss), FL - st.spot);
        return txt + '. Turnover on downs.';
      }
      st.down++;
    }
    return txt + '.';
  }

  /* ---- plays ---- */
  function run(p){
    const O = st.poss, D = other(O), t = S.team[O], r = pl(O, p.r);
    // A lateral is one play with two carriers: each is credited with the yards he made, and the carry
    // belongs to the man who started with the ball (the statisticians' rule).
    const lat = p.lat && p.lat.r != null ? {r:String(p.lat.r), y:+p.lat.y || 0} : null;
    const first = lat ? clamp(+p.y || 0, -st.spot, FL - st.spot) : foulCut(O, st.spot, st.spot + clamp(+p.y || 0, -st.spot, FL - st.spot)) - st.spot;
    const g = lat ? clamp(first + lat.y, -st.spot, FL - st.spot) : first, end = st.spot + g, td = end >= FL;
    const r2 = lat ? pl(O, lat.r) : null, gained2 = g - first;
    leg('run', O, st.spot, end);
    if (st.phase === 'try') return twoPoint(p, end >= FL, `${nm(O, lat ? lat.r : p.r)} rush`);
    driveTouch(); t.plays++;
    t.rushN++; t.rushY += g; bump(r, 'ru'); bump(r, 'ry', lat ? first : g); long(r, 'rlg', lat ? first : g);
    if (lat){ bump(r2, 'ry', gained2); long(r2, 'rlg', gained2); }
    tackles(D, p.tk, g); conversion(end);
    let txt = lat
      ? `${nm(O, p.r)} rush ${yds(first)}, lateral to ${nm(O, lat.r)} for ${fy(gained2)} more`
        + (td ? '' : ` to the ${yl(O, end)}${tackleTxt(D, p.tk)}.`)
      : td ? `${nm(O, p.r)} ${fy(g)}-yard rush` : `${nm(O, p.r)} rush ${yds(g)} to the ${yl(O, end)}${tackleTxt(D, p.tk)}.`;
    if (p.fum){
      const fr = lat ? lat.r : p.r;   // on a lateral it is the second man who puts it on the ground
      const lead = !td ? txt
        : lat ? `${nm(O, p.r)} rush ${yds(first)}, lateral to ${nm(O, lat.r)} for ${fy(gained2)} more.`
        : `${nm(O, p.r)} rush ${yds(g)}.`;
      if (p.fum.then) return lead + fumbleTwice(O, fr, end, p.fum);
      if (p.fum.ez) return lead + fumbleOut(O, fr, end);
      if (p.fum.lost) return txt + fumbleLost(O, fr, end, p.fum);
      txt += fumbleKept(O, fr, p.fum, end);
      if (+p.fum.ry) return txt + progress(clamp(end + +p.fum.ry, 0, FL), 'R');
    }
    if (td){
      const scorer = lat ? r2 : r;
      bump(scorer, 'rtd');
      return txt + '.' + progress(end, 'R', `${nm(O, lat ? lat.r : p.r)} ${fy(lat ? gained2 : g)}-yard run`, scorer);
    }
    return txt + progress(end, 'R');
  }

  function pass(p){
    const O = st.poss, D = other(O), t = S.team[O], qb = pl(O, p.qb);
    if (st.phase === 'try'){
      const g = p.res === 'c' ? +p.y || 0 : -1;
      leg('pass', O, st.spot, p.res === 'c' ? st.spot + (g || FL - st.spot + 2) : FL + 3, p.res !== 'c');
      return twoPoint(p, p.res === 'c' && st.spot + g >= FL, `${nm(O, p.qb)} pass to ${nm(O, p.to)}`);
    }
    driveTouch(); t.plays++;
    if (p.res === 's'){
      const g = -clamp(+p.sy || 0, 0, st.spot), end = st.spot + g, by = list(p.by);
      leg('run', O, st.spot, end);
      t.sk++; t.skY -= g; t.rushN++; t.rushY += g;
      bump(qb, 'psk'); bump(qb, 'pskY', -g); bump(qb, 'ru'); bump(qb, 'ry', g);
      by.forEach(n => { const d = pl(D, n); d.sk += 1 / by.length; });
      tackles(D, by, g); conversion(end);
      let txt = `${nm(O, p.qb)} sacked${by.length ? ` by ${by.map(n => nm(D, n)).join(' and ')}` : ''} ${yds(g)} to the ${yl(O, end)}.`;
      if (p.fum){ if (p.fum.then) return txt + fumbleTwice(O, p.qb, end, p.fum);
        if (p.fum.ez) return txt + fumbleOut(O, p.qb, end);
        if (p.fum.lost) return txt + fumbleLost(O, p.qb, end, p.fum); txt += fumbleKept(O, p.qb, p.fum, end); if (+p.fum.ry) return txt + progress(clamp(end + +p.fum.ry, 0, FL), null); }
      return txt + progress(end, null);
    }
    t.passA++; bump(qb, 'pa');
    if (p.res === 'i'){
      conversion(st.spot);
      leg('pass', O, st.spot, Math.min(st.spot + 10, FL + 5), true);   // an incompletion keeps no landing spot
      if (p.pbu) bump(pl(D, p.pbu), 'pbu');
      return `${nm(O, p.qb)} pass incomplete${p.to ? `, intended for ${nm(O, p.to)}` : ''}${p.pbu ? ` (broken up by ${nm(D, p.pbu)})` : ''}.` + progress(st.spot, null);
    }
    if (p.res === 'x'){
      conversion(st.spot);
      t.passInt++; bump(qb, 'pint');
      const dp = pl(D, p.ib), at = clamp(st.spot + (+p.at || 0), 0, (FL + 10)), ry0 = st.ot ? 0 : (+p.ry || 0);
      const ry = foulCut(D, FL - at, FL - at + ry0) - (FL - at);
      leg('pass', O, st.spot, at);
      bump(dp, 'dint'); bump(dp, 'dintY', ry); S.team[D].intN++; S.team[D].intY += ry;
      tags.push(['to', 'INT']);
      let txt = `${nm(O, p.qb)} pass intercepted by ${p.ib ? nm(D, p.ib) : ab(D)} at the ${at >= FL ? `${ab(D)} end zone` : yl(O, at)}`;
      closeDrive('INT', st.spot);
      if (st.ot){ otEnd(); return txt + ' (ball dead).'; }
      const fin = FL - at + ry;
      if (ry) leg('run', D, FL - at, fin);
      if (ry) txt += ry > 0 ? `, returned ${plural(ry, 'yard')}` : `, returned for a loss of ${fy(-ry)}`;
      if (fin >= FL) return txt + '.' + touchdown(D, `${p.ib ? nm(D, p.ib) : ab(D)} interception return`, dp);
      // Fumbled on the way back: to the passing team, or kept by the intercepting team.
      if (p.fum && fin > 0){
        const fs = clamp(fin, 1, FL - 1);
        txt += ry ? ` to the ${yl(D, fs)}.` : '.';   // no return before it came loose: "at the 50" already says where
        if (p.fum.ez) return txt + fumbleOut(D, p.ib, fs);
        if (p.fum.lost) return txt + fumbleLost(D, p.ib, fs, p.fum);
        const from = p.fum.at ? clamp(p.fum.at.side === D ? p.fum.at.n : FL - p.fum.at.n, 0, FL) : fs;   // where it was fallen on
        txt += fumbleKept(D, p.ib, p.fum, from);
        const f2 = clamp(from + (+p.fum.ry || 0), 0, FL);
        if (f2 >= FL) return txt + touchdown(D, `${p.fum.by ? nm(D, p.fum.by) : ab(D)} fumble return`, pl(D, p.fum.by));
        newSeries(D, Math.max(f2, 1)); return txt;
      }
      if (fin <= 0){ newSeries(D, RU.tb); return txt + '. Touchback.'; }
      newSeries(D, fin); return txt + (ry ? ` to the ${yl(D, fin)}.` : '.');
    }
    // complete
    // A hook and ladder (Chuck, 2026-11-28: "1 47 7 lateral 41 7"): a completion, then a lateral. The passer gets the
    // whole play; the receiver the catch and his yards to the pitch; the man who took the pitch the rest as receiving
    // yards, with no catch (the statisticians' rule), and the touchdown when he scores.
    const lat = p.lat && p.lat.r != null ? {r:String(p.lat.r), y:+p.lat.y || 0} : null;
    const rec = pl(O, p.to), first = lat ? clamp(+p.y || 0, -st.spot, FL - st.spot)
      : foulCut(O, st.spot, st.spot + clamp(+p.y || 0, -st.spot, FL - st.spot)) - st.spot;
    const g = lat ? clamp(first + lat.y, -st.spot, FL - st.spot) : first, end = st.spot + g, td = end >= FL;
    const r2 = lat ? pl(O, lat.r) : null, gained2 = g - first, last = lat ? lat.r : p.to;
    leg('pass', O, st.spot, lat ? st.spot + first : end);
    if (lat) leg('run', O, st.spot + first, end);
    t.passC++; t.passY += g; bump(qb, 'pc'); bump(qb, 'py', g); long(qb, 'plg', g);
    bump(rec, 're'); bump(rec, 'rey', first); long(rec, 'relg', first);
    if (lat){ bump(r2, 'rey', gained2); long(r2, 'relg', gained2); }
    tackles(D, p.tk, g); conversion(end);
    const caught = `${nm(O, p.qb)} pass complete to ${nm(O, p.to)} ${yds(first)}`, ladder = lat ? `, lateral to ${nm(O, lat.r)} for ${fy(gained2)} more` : '';
    let txt = td ? (lat ? caught + ladder : `${nm(O, p.qb)} ${fy(g)}-yard pass to ${nm(O, p.to)}`)
                 : `${caught}${ladder} to the ${yl(O, end)}${tackleTxt(D, p.tk)}.`;
    if (p.fum){ const lead = td ? `${caught}${ladder}.` : txt;   // on a hook and ladder the man who took the pitch fumbled
      if (p.fum.then) return lead + fumbleTwice(O, last, end, p.fum);
      if (p.fum.ez) return lead + fumbleOut(O, last, end);
      if (p.fum.lost) return txt + fumbleLost(O, last, end, p.fum); txt += fumbleKept(O, last, p.fum, end); if (+p.fum.ry) return txt + progress(clamp(end + +p.fum.ry, 0, FL), 'P'); }
    if (td){ const scorer = lat ? r2 : rec; t.passTD++; bump(qb, 'ptd'); bump(scorer, 'retd');
      return txt + '.' + progress(end, 'P', `${nm(O, last)} ${fy(g)}-yard pass from ${nm(O, p.qb)}${lat ? ` (lateral from ${nm(O, p.to)})` : ''}`, scorer); }
    return txt + progress(end, 'P');
  }

  // A kicked ball the receiving team R fields at `at` (R frame) and returns.
  function kickReturn(R, kind, p, at){
    const K = other(R), ret = pl(R, p.ret), ry = foulCut(R, at, at + (+p.ry || 0)) - at, fin = at + ry;
    if (ry) leg('run', R, at, fin);
    const k1 = kind === 'kr' ? 'kr' : 'pr';
    bump(ret, k1); bump(ret, k1 + 'y', ry); long(ret, k1 + 'lg', ry);
    S.team[R][k1 === 'kr' ? 'krN' : 'prN']++; S.team[R][k1 === 'kr' ? 'krY' : 'prY'] += ry;
    tackles(K, p.tk, 1);
    let txt = ry < 0 ? `, ${nm(R, p.ret)} returns for a loss of ${fy(-ry)}` : `, ${nm(R, p.ret)} returns ${plural(ry, 'yard')}`;
    if (p.fum && p.fum.ez) return {txt: `${txt} to the ${yl(R, clamp(fin, 1, FL - 1))}.` + fumbleOut(R, p.ret, clamp(fin, 0, FL)), fin};
    if (p.fum && p.fum.lost) return {txt: `${txt} to the ${yl(R, clamp(fin, 1, (FL - 1)))}.` + fumbleLost(R, p.ret, clamp(fin, 1, (FL - 1)), p.fum), fin};
    if (fin >= FL){ bump(ret, k1 + 'td'); return {txt: txt + '.' + touchdown(R, `${nm(R, p.ret)} ${fy(ry)}-yard ${kind === 'kr' ? 'kickoff' : 'punt'} return`, ret), fin}; }
    if (fin <= 0){ newSeries(R, RU.tb); return {txt: txt + ', downed in the end zone. Touchback.', fin:RU.tb}; }
    if (p.fum){
      const kept = fumbleKept(R, p.ret, p.fum, fin), end = clamp(fin + (+p.fum.ry || 0), 0, FL);
      newSeries(R, end); return {txt: `${txt} to the ${yl(R, fin)}.${kept}`, fin:end};
    }
    newSeries(R, fin); return {txt: txt + ` to the ${yl(R, fin)}${p.oob ? ', out of bounds' : tackleTxt(K, p.tk)}.`, fin};
  }

  function kickoff(p){
    const K = st.poss, R = other(K), kf = st.kickFrom, k = pl(K, p.k), tk = S.team[K];
    // A free kick out of bounds is a foul on the kicking team, and it goes in its penalty total whichever
    // way the receiving team takes the ball — 25 yards from the kicking line, or where it went out.
    const oobFoul = () => { tk.pen++; tk.penY += NFHS.oobKickPen; tags.push(['flag', 'Flag']); };
    // A kickoff typed with no distance ("ko") takes it from the spot typed next.
    const unknown = p.d == null && !['tb', 'oob', 'onside'].includes(p.res);
    let d = +p.d || 0;
    if (p.res === 'tb' && !d) d = FL - kf;
    bump(k, 'ko'); tk.koN++;
    if (!unknown && p.res !== 'oob'){ bump(k, 'koy', d); tk.koY += d; }
    const what = st.kickKind === 'free' ? 'free kick' : 'kickoff';
    let txt = unknown || (p.res === 'oob' && !p.d) ? `${nm(K, p.k)} ${what}` : `${nm(K, p.k)} ${what} ${plural(d, 'yard')}`;
    if (p.bs != null){
      if (p.res === 'oob') oobFoul();
      newSeries(R, clamp(+p.bs, 1, (FL - 1))); leg('kick', K, kf, FL - st.spot);
      return `${nm(K, p.k)} ${what}${p.res === 'oob' ? ', out of bounds (5-yard penalty)' : ''}. ${ab(R)} ball at the ${yl(R, st.spot)}.`;
    }
    if (unknown){ newSeries(R, FL - kf); return txt + '.'; }
    if (p.res === 'onside') leg('run', K, kf, kf + d);
    else if (p.res === 'tb') leg('kick', K, kf, Math.max(kf + d, FL + 5));
    else if (p.res !== 'oob' || p.d) leg('kick', K, kf, kf + d);
    const at = FL - (kf + d);
    switch (p.res){
      case 'spot': {
        const s = at <= 0 ? RU.tb : at; newSeries(R, s);
        return txt + (at <= 0 ? ', into the end zone. Touchback.' : ` to the ${yl(R, s)}.`);
      }
      case 'tb': bump(k, 'ktb'); tk.koTB++; newSeries(R, RU.tb); return txt + `, touchback. ${ab(R)} ball at the ${yl(R, RU.tb)}.`;
      // The receiving team can make them kick again, 5 yards back, instead of taking the ball 25 yards out (Chuck,
      // 2026-10-19). The kicking team still has it, and the next play is the rekick.
      case 'oob': if (p.rk){ oobFoul(); st.kickFrom = Math.max(1, kf - NFHS.oobKickPen);
          return txt + `, out of bounds (5-yard penalty). ${ab(K)} kicks again from the ${yl(K, st.kickFrom)}.`; }
      { oobFoul(); const s = FL - (kf + NFHS.oobFreeKick); newSeries(R, s);
        return txt + `, out of bounds (5-yard penalty). ${ab(R)} ball at the ${yl(R, s)}.`; }
      case 'onside': { const s = kf + d; bump(pl(K, p.ret), 'fr'); newSeries(K, s); tags.push(['to', 'Onside']);
        return txt + `, onside, recovered by ${p.ret ? nm(K, p.ret) : ab(K)} at the ${yl(K, s)}.`; }
      case 'muff': {
        muffStats(R, p);
        if (p.mr){ const s = p.mat ? muffAt(p, R) : at <= 0 ? RU.tb : at; newSeries(R, s);   // the receiving team fell on its own muff
          return txt + ` to the ${yl(R, s)}, MUFFED${p.by ? ` by ${nm(R, p.by)}` : ''}, recovered by ${p.ret != null ? nm(R, p.ret) : ab(R)} at the ${yl(R, s)}.`; }
        const s = p.mat ? muffAt(p, K) : kf + d; if (p.ret != null) bump(pl(K, p.ret), 'fr'); newSeries(K, s); tags.push(['to', 'Muff']);
        return txt + ` to the ${at <= 0 ? `${ab(R)} end zone` : yl(R, at)}, MUFFED${p.by ? ` by ${nm(R, p.by)}` : ''}, `
          + `recovered by ${p.ret != null ? nm(K, p.ret) : ab(K)} at the ${yl(K, s)}.`; }
      case 'fc': case 'down': {
        const s = at <= 0 ? RU.tb : at; newSeries(R, s);
        return txt + (at <= 0 ? ', downed in the end zone. Touchback.' : p.res === 'fc' ? `, fair catch by ${nm(R, p.ret)} at the ${yl(R, s)}.` : `, downed at the ${yl(R, s)}.`);
      }
      default: return txt + ` to the ${at <= 0 ? `${ab(R)} end zone` : yl(R, at)}` + kickReturn(R, 'kr', p, at).txt;
    }
  }

  function punt(p){
    const O = st.poss, R = other(O), t = S.team[O], k = pl(O, p.k);
    driveTouch(); t.plays++; t.pnt++; bump(k, 'pu');
    closeDrive('Punt', st.spot);
    if (p.res === 'blk'){
      t.pntBlk++; bump(pl(R, p.by), 'bk'); tags.push(['to', 'Blocked']);
      // Blocked out of the back of the end zone: a safety, and the punting team kicks off from its 20.
      if (p.saf){
        const last = drives[drives.length - 1]; if (last) last.res = 'Safety';
        return `${nm(O, p.k)} punt BLOCKED${p.by ? ` by ${nm(R, p.by)}` : ''}, out of the end zone.` + safety(R);
      }
      // The punting team fell on it: a first down if it got back to the line to gain, otherwise the ball goes over.
      if (p.own){
        const mine = clamp(st.spot - (+p.b || 0), 0, (FL - 1));
        const txt = `${nm(O, p.k)} punt BLOCKED${p.by ? ` by ${nm(R, p.by)}` : ''}, recovered by ${p.ret ? nm(O, p.ret) : ab(O)} at the ${yl(O, mine)}`;
        if (mine >= st.ltg){ S.team[O].fd++; newSeries(O, mine); tags.push(['fd', '1st down']); return txt + '. First down.'; }
        closeDrive('Downs', mine);
        if (st.ot){ otEnd(); return txt + '.'; }
        newSeries(R, FL - mine); return txt + '. Turnover on downs.';
      }
      // Recovered in the end zone by the other team (p.ez): a touchdown on the spot.
      if (p.ez){
        if (p.ret) bump(pl(R, p.ret), 'fr');
        return `${nm(O, p.k)} punt BLOCKED${p.by ? ` by ${nm(R, p.by)}` : ''}, recovered in the end zone by ${p.ret ? nm(R, p.ret) : ab(R)}.`
          + touchdown(R, `${p.ret ? nm(R, p.ret) : ab(R)} blocked punt recovery`, pl(R, p.ret));
      }
      const at = clamp(FL - (st.spot - (+p.b || 0)), 1, FL), ry = +p.ry || 0, fin = at + ry;
      if (ry) leg('run', R, at, fin);
      let txt = `${nm(O, p.k)} punt BLOCKED${p.by ? ` by ${nm(R, p.by)}` : ''}, recovered by ${p.ret ? nm(R, p.ret) : ab(R)} at the ${yl(R, at)}`;
      if (ry) txt += ry > 0 ? `, returned ${plural(ry, 'yard')}` : `, returned for a loss of ${fy(-ry)}`;
      if (fin >= FL) return txt + '.' + touchdown(R, `${p.ret ? nm(R, p.ret) : ab(R)} blocked punt return`, pl(R, p.ret));
      newSeries(R, fin); return txt + '.';
    }
    const unknown = p.d == null && p.res !== 'tb';
    let d = +p.d || 0;
    if (p.res === 'tb') d = FL - st.spot;
    if (unknown){ newSeries(R, FL - st.spot); return `${nm(O, p.k)} punt.`; }
    bump(k, 'puy', d); long(k, 'pulg', d); t.pntY += d;
    const at = FL - (st.spot + d);
    leg('kick', O, st.spot, p.res === 'tb' || at <= 0 ? Math.max(st.spot + d, FL + 5) : st.spot + d);
    let txt = `${nm(O, p.k)} punt ${d < 0 ? `for a loss of ${plural(-d, 'yard')}` : plural(d, 'yard')}`;
    if (p.res === 'tb' || at <= 0){ bump(k, 'ptb'); t.pntTB++; newSeries(R, RU.tb); return txt + `, touchback. ${ab(R)} ball at the ${yl(R, RU.tb)}.`; }
    if (p.res === 'muff') muffStats(R, p);
    if (p.res === 'muff' && p.mr){
      // The receiving team fell on its own muff: its ball where it happened, and no change of possession.
      const s = p.mat ? muffAt(p, R) : at;
      newSeries(R, s);
      return txt + ` to the ${yl(R, at)}, MUFFED${p.by ? ` by ${nm(R, p.by)}` : ''}, recovered by `
        + `${p.ret != null ? nm(R, p.ret) : ab(R)} at the ${yl(R, s)}.`;
    }
    if (p.res === 'muff'){
      // The receiving team never had it: the kicking team keeps the ball where it fell on it.
      if (p.ret != null) bump(pl(O, p.ret), 'fr');
      tags.push(['to', 'Muff']);
      const s = p.mat ? muffAt(p, O) : st.spot + d;
      newSeries(O, s);
      return txt + ` to the ${yl(R, at)}, MUFFED${p.by ? ` by ${nm(R, p.by)}` : ''}, recovered by `
        + `${p.ret != null ? nm(O, p.ret) : ab(O)} at the ${yl(O, s)}.`;
    }
    if (p.res === 'ret'){
      const r = kickReturn(R, 'pr', p, at);
      if (r.fin < 20) bump(k, 'pi20');
      return txt + ` to the ${yl(R, at)}` + r.txt;
    }
    if (at < 20) bump(k, 'pi20');
    newSeries(R, at);
    return txt + ` to the ${yl(R, at)}` + ({fc:`, fair catch by ${nm(R, p.ret)}.`, down:', downed.', oob:', out of bounds.'}[p.res] || '.');
  }

  function fieldGoal(p){
    const O = st.poss, D = other(O), t = S.team[O], k = pl(O, p.k);
    const dist = +p.d || Math.round(FL - st.spot + NFHS.fgExtra);
    driveTouch(); t.plays++; bump(k, 'fga');
    if (p.res !== 'blk') leg('kick', O, st.spot - 7, FL + 9, p.res !== 'good');   // held 7 yards back, to the posts on the end line
    if (p.res === 'good'){
      bump(k, 'fgm'); long(k, 'fglg', dist); if (k){ k.pts += RU.fg; k.kadj += RU.fg - 3; }
      closeDrive('FG', st.spot);
      score(O, RU.fg, 'FG', `${nm(O, p.k)} ${dist}-yard field goal`);
      if (st.ot) otEnd(); else kickoffBy(O);
      return `${nm(O, p.k)} ${dist}-yard field goal is GOOD.`;
    }
    if (p.res === 'blk'){
      bump(pl(D, p.by), 'bk'); tags.push(['to', 'Blocked']);
      closeDrive('Blocked FG', st.spot);
      let txt = `${nm(O, p.k)} ${dist}-yard field goal BLOCKED${p.by ? ` by ${nm(D, p.by)}` : ''}`;
      if (st.ot){ otEnd(); return txt + '.'; }
      const at = clamp(FL - (st.spot - (+p.b || 0)), 1, FL), ry = +p.ry || 0, fin = at + ry;
      if (ry) leg('run', D, at, fin);
      txt += `, recovered by ${p.ret ? nm(D, p.ret) : ab(D)} at the ${yl(D, at)}`;
      if (ry) txt += ry > 0 ? `, returned ${plural(ry, 'yard')}` : `, returned for a loss of ${fy(-ry)}`;
      if (fin >= FL) return txt + '.' + touchdown(D, `${p.ret ? nm(D, p.ret) : ab(D)} blocked field goal return`, pl(D, p.ret));
      newSeries(D, fin); return txt + '.';
    }
    closeDrive('Missed FG', st.spot);
    if (st.ot){ otEnd(); return `${nm(O, p.k)} ${dist}-yard field goal is NO GOOD.`; }
    // NFHS: a missed field goal into the end zone is a touchback — no "spot of the kick" rule.
    newSeries(D, RU.tb);
    return `${nm(O, p.k)} ${dist}-yard field goal is NO GOOD. Touchback, ${ab(D)} ball at the ${yl(D, RU.tb)}.`;
  }

  function twoPoint(p, good, what){
    const O = st.poss, scorer = pl(O, p.res === 'c' ? p.to : p.r);
    if (good){ bump(scorer, 'two'); bump(scorer, 'pts', RU.conv); bump(scorer, 'cadj', RU.conv - 2); score(O, RU.conv, 'try'); amendTry(what); }
    else amendTry(`${p.t === 'pass' ? 'pass' : 'run'} failed`);
    const txt = `${RU.conv === 2 ? 'Two-point try' : 'One-point try'}: ${what} is ${good ? 'GOOD' : 'NO GOOD'}.`;
    afterTry(); return txt;
  }
  function tryPlay(p){
    const O = st.poss;
    if (p.kind === 'kick'){
      const k = pl(O, p.k); bump(k, 'xpa');
      const good = p.res === 'good';
      if (p.res !== 'blk') leg('kick', O, st.spot - 7, FL + 9, !good);
      if (good){ bump(k, 'xpm'); bump(k, 'pts', RU.kick); bump(k, 'kadj', RU.kick - 1); score(O, RU.kick, 'try'); amendTry(`${nm(O, p.k)} kick`); }
      else amendTry(p.res === 'blk' ? 'kick blocked' : 'kick failed');
      const txt = `${nm(O, p.k)} kick is ${good ? 'GOOD' : p.res === 'blk' ? 'BLOCKED' : 'NO GOOD'}.`;
      afterTry(); return txt;
    }
    const good = p.res === 'good';
    if (p.kind === 'pass'){ leg('pass', O, st.spot, FL + 3, !good); return twoPoint({t:'pass', res:'c', to:p.to}, good, `${nm(O, p.qb)} pass to ${nm(O, p.to)}`); }
    leg('run', O, st.spot, good ? FL + 2 : FL - 1);
    return twoPoint({t:'run', r:p.r}, good, `${nm(O, p.r)} rush`);
  }

  function endPeriod(p){
    const q = st.q;
    if (q === 1 || q === 3){ st.q++; return `End of the ${ord(q)} quarter.`; }
    if (q === 2){
      closeDrive('Half'); st.q = 3; st.to = {A:3, H:3};
      kickoffBy(p.kick || other(g.set.firstKick || 'H'));
      return `End of the 1st half. ${ab(st.poss)} kicks off to open the 2nd half.`;
    }
    if (q === 4){
      if (st.score.A === st.score.H){
        closeDrive('End of regulation');
        st.q = 5; st.to = {A:1, H:1};
        st.ot = {n:1, first:p.first || 'A', cur:null, done:{A:false, H:false}};
        otSeries(st.ot.first);
        return `End of regulation, tied ${st.score.A}–${st.score.H}. Overtime: ${ab(st.ot.first)} ball first at the ${yl(st.ot.first, otSpot)}.`;
      }
      endGame(); return 'End of the 4th quarter.';
    }
    return '';
  }

  const PLAY = {run:1, pass:1, punt:1, ko:1, fg:1, try:1};
  function core(p){
    switch (p.t){
      case 'run': return run(p);
      case 'pass': return pass(p);
      case 'punt': return punt(p);
      case 'ko': return kickoff(p);
      case 'fg': return fieldGoal(p);
      case 'try': return tryPlay(p);
      case 'pen':
        if (p.pen.enf === 'off'){ tags.push(['flag', 'Flag']); return `Offsetting penalties${p.pen.name ? ` (${p.pen.name})` : ''}. Replay the down.`; }
        // Declined: it happened, it is on the log, and nothing moves — not the ball, not the totals.
        if (p.pen.enf === 'dec'){ tags.push(['flag', 'Declined']); return `Penalty ${ab(p.pen.side)} ${p.pen.name}, declined.`; }
        return penalize(p.pen, false);
      case 'to': st.to[p.side] = Math.max(0, st.to[p.side] - 1); tags.push(['info', 'Timeout']);
        return `Timeout ${T[p.side].name || ab(p.side)} (${st.to[p.side]} left).`;
      case 'jersey': {
        st.worn[p.side][String(p.to)] = String(p.from);
        tags.push(['info', 'Jersey']);
        return `${nm(p.side, p.from)} is now #${p.to}.`;
      }
      case 'note': tags.push(['info', 'Note']); return p.text || '';
      case 'set': {   // "N ball at N35 1-10": the scorer states the situation outright
        if (st.drive && st.drive.team !== p.poss) closeDrive();
        st.poss = p.poss; st.spot = clamp(+p.spot, 1, (FL - 1)); st.down = clamp(+p.down || 1, 1, 4);
        st.ltg = p.goal ? FL : Math.min(FL, st.spot + (+p.togo || RU.fd)); st.phase = 'play'; st.fresh = true;
        if (st.ot) st.ot.cur = p.poss;
        tags.push(['info', 'Spot']);
        return `${ab(p.poss)} ball, ${ord(st.down)} & ${st.ltg >= FL ? 'Goal' : fy(st.ltg - st.spot)} at the ${yl(p.poss, st.spot)}.`;
      }
      case 'endq': return endPeriod(p);
      case 'final': endGame(); return 'Game ended.';
    }
    return '';
  }
  // Describe a play on a throwaway copy, for flags that wipe it out.
  function dry(p){
    const keep = [st, S, scoring, drives, tags, trace];
    st = structuredClone(st); S = {team:{A:zeros(TEAM_KEYS), H:zeros(TEAM_KEYS)}, pl:{A:{}, H:{}}};
    scoring = []; drives = []; tags = []; trace = [];
    let t = '';
    try { t = core({...p, pen:null}); } finally { [st, S, scoring, drives, tags, trace] = keep; }
    return t;
  }
  function apply(p){
    // Muffs typed "recovered by @21" before 2026-11-14 kept the recoverer as a tackler: read him back as the recoverer.
    if (p.res === 'muff' && p.ret == null && p.tk && p.tk.length === 1 && /\brec\w*\s+(?:by\s+)?@\d/.test(p.q || '')) p = {...p, ret:p.tk[0], tk:undefined};
    // "muffed a50" saved before 2026-11-14: the 50 is where it was muffed, and the spot the punt was given is where
    // it was fallen on. The 50 was taken for a player.
    if (p.res === 'muff' && p.t === 'punt' && !p.mat && p.by === String(HALF) && new RegExp(`muff\\w*\\s+[a-z]+${HALF}\\b`).test(p.q || '') && p.d != null){
      const O = st.poss, mb = String(p.q).match(/(\d+)\s+muff/);   // "24 muffed a50": #24 muffed it
      p = {...p, by:mb && mb[1] !== p.k ? mb[1] : undefined, mat:{side:O, n:st.spot + (+p.d)}, d:HALF - st.spot};
    }
    // "24 muffed a50": a kicking-team number was once taken for the man who muffed it.
    if (p.res === 'muff' && p.by != null){ const m = String(p.q || '').match(new RegExp(`muff\\w*\\s+([a-z]+)${p.by}\\b`)), kt = st.poss;
      const pre = (s, w) => { const t = T[s] || {}; return [t.abbr, t.name].some(x => String(x || '').toLowerCase().startsWith(w)); };
      if (m && kt && pre(kt, m[1]) && !pre(other(kt), m[1])) p = {...p, by:undefined}; }
    // …and "punt 40 1 muffed" lost him altogether.
    if (p.res === 'muff' && p.by == null){ const m = String(p.q || '').match(/(\d+)\s+muff/); if (m && +m[1] !== +p.d && m[1] !== p.k) p = {...p, by:m[1]}; }
    // A foul enforced on the next kickoff (a dead-ball foul after a touchdown): the play stands as it was, and the
    // yards wait for kickoffBy. Already lined up for the kickoff, it is marked off now, like any flag before a kick.
    const kp = p.pen;
    if (kp && kp.ko && !['off', 'dec'].includes(kp.enf) && st.phase !== 'kick'){
      // Set aside before the play runs: a try (or anything else that ends in a kickoff) lines the kickoff up as it
      // finishes, and a flag added after that missed it — Buhler kicked from its own 40, not the McPherson 45, after
      // roughing the kicker on the try (Chuck, 2026-11-20).
      st.koPen = (st.koPen || []).concat({...kp, ko:false});
      const r = p.t === 'pen' ? (clk = p.clk ?? null, tags = [], trace = [], flagNow = null, defer = null, {text:''}) : apply({...p, pen:null});
      tags.push(['flag', 'Flag']);
      r.text = `${r.text ? r.text + ' ' : ''}PENALTY ${ab(kp.side)} ${kp.name}${kp.n ? ` (${nm(kp.side, kp.n)})` : ''}, ${plural(+kp.y || 0, 'yard')}, enforced on the kickoff.`;
      return r;
    }
    clk = p.clk ?? null; tags = []; trace = []; flagNow = null; defer = null;
    let pen = p.pen && PLAY[p.t] ? p.pen : null;
    if (pen && (pen.enf === 'prev' || pen.enf === 'off')){
      const wiped = dry(p);
      if (pen.enf === 'off'){ tags.push(['flag', 'Flag']); return {text:'Offsetting penalties. Replay the down.', wiped}; }
      return {text:'No play. ' + penalize(pen, false), wiped};
    }
    st.fresh = false;
    // A defensive foul on a rush (NFHS Penalties, Provisions 2 and 3). A run that gained ground: marked off from
    // where it ended, wherever the foul was. A run for no gain never happened — no rush charged, marked off from
    // the line. A run that lost ground is left as it was: games imported as gains only add up with the flag marked
    // from where the run ended (Shawnee Mission North at Free State moves a touchdown otherwise).
    if (pen && pen.enf === 'end' && p.t === 'run' && st.phase === 'play' && pen.side !== st.poss && pen.ball == null && !p.fum && !p.lat){
      const {foul, ...fromEnd} = pen, y = +p.y || 0;
      if (y === 0) return {text:'No play. ' + penalize(fromEnd, false), wiped:dry(p)};
      if (y > 0) pen = fromEnd;
    }
    flagNow = pen && pen.enf === 'end' && pen.foul != null && !p.fum && !p.lat ? pen : null;
    defer = pen && pen.enf === 'end' && !p.fum && !p.lat ? {} : null;
    const beforePoss = st.poss, beforeDown = st.down, beforeLtg = st.ltg;
    // A team that fouls on the play it scores on doesn't keep the score: holding downfield brings the touchdown
    // back. The game as it stood before the play is kept so it can be put back if that happens — cloned in one
    // piece, so the drive the state points at is still the drive in the list.
    const mayWipe = !!(pen && pen.enf === 'end');
    const before = mayWipe ? structuredClone({st, S, scoring, drives}) : null;
    const scoredFrom = scoring.length;
    let text = core(p);
    if (mayWipe){
      const made = scoring.slice(scoredFrom);
      // A try's point goes onto the touchdown's line rather than a line of its own, so the score itself is checked too.
      if ((made.length && made.some(e => e.side === pen.side)) || st.score[pen.side] > before.st.score[pen.side]){
        const wiped = text;
        ({st, S, scoring, drives} = before);
        tags = []; trace = [];
        return {text:'No play. ' + penalize(pen, false, {down:beforeDown, ltg:beforeLtg}), wiped};
      }
    }
    // An accepted flag replays the down (unless the ball changed hands, or the penalty itself gives a first down
    // or takes the down away), so the down and the line to gain go back to what they were before the play.
    if (pen && pen.enf === 'end') text += ' ' + penalize(pen, st.poss !== beforePoss, {down:beforeDown, ltg:beforeLtg});
    // A dead-ball foul happens after the play, so the play stands as it was: a first down earned on it is kept
    // (a fresh 1st & 10 from the new spot), and otherwise the down the play left is the one that's played.
    else if (pen && pen.enf === 'dead') text += ' ' + penalize(pen, st.fresh || st.poss !== beforePoss, null, true);
    else if (pen && pen.enf === 'dec'){ text += ` Penalty ${ab(pen.side)} ${pen.name}, declined.`; tags.push(['flag', 'Declined']); }
    if (st.drive && st.drive.team === st.poss && st.phase === 'play') st.drive.last = st.spot;
    return {text};
  }

  // A try is untimed: the PAT or 2-point play carries the touchdown's time (Chuck, 2026-11-05), unless the scorer
  // typed a different one (clkMan). Set on the stored play, so every reader of plays[].clk agrees.
  let tdClk = null;
  for (let i = 0; i < upto && i < g.plays.length; i++){
    if (from && i === from) S = {team:{A:zeros(TEAM_KEYS), H:zeros(TEAM_KEYS)}, pl:{A:{}, H:{}}};
    if (st.phase === 'try' && typeof tdClk === 'number' && !g.plays[i].clkMan && !['endq', 'final'].includes(g.plays[i].t)) g.plays[i].clk = tdClk;
    const wasTry = st.phase === 'try';
    let p = wholeYards(g.plays[i]);
    // A punt typed without a distance takes it from the spot typed next ("S ball at S10").
    if (p.t === 'punt' && p.d == null && p.res !== 'tb' && p.res !== 'blk' && st.phase === 'play'){
      const nx = g.plays[i + 1];
      if (nx && nx.t === 'set' && nx.poss === other(st.poss)) p = {...p, d:Math.max(0, FL - upYd(nx.spot) - st.spot + (+p.ry || 0))};
    }
    // "punt to I25" then "I ball at I35": the difference is the return.
    else if (p.t === 'punt' && p.d != null && (p.res === 'spot' || (p.res === 'ret' && p.ry == null)) && st.phase === 'play'){
      const nx = g.plays[i + 1];
      if (nx && nx.t === 'set' && nx.poss === other(st.poss)){
        const ry = upYd(nx.spot) - (FL - (st.spot + p.d));
        if (ry > 0) p = {...p, res:'ret', ry};
      }
    }
    if (p.t === 'ko' && p.d == null && !['tb', 'oob', 'onside'].includes(p.res) && st.phase === 'kick'){
      const nx = g.plays[i + 1];
      if (nx && nx.t === 'set' && nx.poss === other(st.poss)) p = {...p, d:Math.max(0, FL - st.kickFrom - nx.spot + (+p.ry || 0))};
    }
    curI = i;
    const pre = {sit: sit(), q: st.q, poss: st.poss, spot: st.spot, down: st.down, phase: st.phase};
    // The last quarter football was actually played in. A game stopped early — 8-man's 45-point rule from the half
    // on, or weather — never reaches the rest, and those quarters show an X instead of a 0. Ending the game is
    // bookkeeping, not a play: it is recorded after the half has already turned the clock to the 3rd quarter.
    if (!['final', 'note', 'to'].includes(p.t) && pre.q > st.qPlayed) st.qPlayed = pre.q;
    let r = apply(p.pen2 ? {...p, pen2:undefined} : p);
    // A second flag on the same play (pen2): marked off after the first, from wherever that one left the ball.
    if (p.pen2){
      const p2 = p.pen2; defer = null; flagNow = null;
      const t2 = p2.enf === 'dec' ? (tags.push(['flag', 'Declined']), `Penalty ${ab(p2.side)} ${p2.name}, declined.`) : penalize({...p2, foul:undefined, ball:undefined}, false, null, p2.enf === 'dead');
      r = {...r, text:`${r.text} ${t2}`};
    }
    if (st.phase === 'try' && !wasTry) tdClk = p.clk ?? null;
    log.push({i, q:pre.q, clk:p.clk, sit:pre.sit, poss:pre.poss, spot:pre.spot, down:pre.down, phase:pre.phase, trace, t:p.t, text:r.text, wiped:r.wiped, tags, src:p.q, A:st.score.A, H:st.score.H});
  }
  if (g.box) boxInto(g, st, S, scoring);   // entered from a pasted box score: no plays, just its totals
  if (g.statBox && !g.box && !from && upto >= g.plays.length) statBoxInto(g, S);   // tracked, with the player stats from a box score
  if (g.lines && upto >= g.plays.length) applyLines(g.lines, st);   // a typed line score wins over the plays
  const open = st.drive ? [{...st.drive, res:'In progress', open:true}] : [];
  // A host's own time of possession (Presto's team totals), where they kept the clock and we only have drive starts.
  if (g.topFix && !from && upto >= g.plays.length) ['A', 'H'].forEach(s => { if (+g.topFix[s] > 0) S.team[s].top = +g.topFix[s]; });
  return {st, S, log, scoring, drives:drives.concat(open), sit:sit(), yl, nm, ab, FL, RU, box:!!g.box};
}
