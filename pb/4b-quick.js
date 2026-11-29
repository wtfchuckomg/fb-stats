/* ================================================================
   Quick entry: one line of shorthand per play, e.g.
     N ball at N35 1-10 · 3-10 · 3--1 · 7-inc · 7-88-5 · 15-0-50-td
     N punt · S ball at S10 · 3-3-fumble S rec · pen S 15 pf · 15-xp
   ================================================================ */
// Every way a scorer says a kick was blocked: punts, field goals and tries.
const BLK_WORDS = ['blk', 'block', 'blocks', 'blocked'];
const PEN_CODES = {fs:'False start', enc:'Encroachment', off:'Offside', os:'Offside', offside:'Offside',
  dog:'Delay of game', delay:'Delay of game', form:'Illegal formation', formation:'Illegal formation',
  motion:'Illegal motion', mot:'Illegal motion', shift:'Illegal shift', snap:'Illegal snap',
  sub:'Illegal substitution', too:'Too many players', idp:'Ineligible downfield', ineligible:'Ineligible downfield',
  ifp:'Illegal forward pass', ig:'Intentional grounding', grounding:'Intentional grounding', rik:'Running into the kicker',
  touch:'Illegal touching', touching:'Illegal touching', itouch:'Illegal touching',
  hold:'Holding', holding:'Holding', iuh:'Illegal use of hands', hands:'Illegal use of hands',
  ibb:'Illegal block in the back', bib:'Illegal block in the back', pi:'Pass interference', dpi:'Pass interference',
  opi:'Pass interference', kci:'Kick-catch interference', fm:'Facemask', face:'Facemask', facemask:'Facemask',
  hc:'Horse-collar', horse:'Horse-collar', pf:'Personal foul', ur:'Unnecessary roughness', late:'Late hit',
  target:'Targeting', targeting:'Targeting', clip:'Clipping', clipping:'Clipping', chop:'Chop block',
  blw:'Illegal block below the waist', trip:'Tripping', tripping:'Tripping', slap:'Head slap',
  ip:'Illegal participation', uc:'Unsportsmanlike conduct', unsport:'Unsportsmanlike conduct', usc:'Unsportsmanlike conduct',
  rtp:'Roughing the passer', rtk:'Roughing the kicker', rth:'Roughing the holder', rts:'Roughing the snapper'};
const NO_WORDS = ['no', 'miss', 'missed', 'nogood', 'ng', 'wide', 'short', 'fail', 'failed'];
const TD_WORDS = ['td', 'dtd', 'deftd', 'pick6', 'touchdown'];
const FILLER = ['for', 'yds', 'yards', 'yd', 'to', 'ran', 'run', 'rush', 'pass', 'complete', 'comp', 'caught', 'gain', 'the', 'a'];

// Team letters come from the short names in Setup: NOR → N, SOU → S.
// Two-letter words a sentence uses, so never a school's first two letters ("in" is not Inman).
const TWO_TAKEN = ['an', 'as', 'at', 'be', 'by', 'do', 'go', 'he', 'if', 'in', 'is', 'it', 'me', 'my', 'no', 'of', 'on', 'or', 'ot', 'so', 'to', 'up', 'us', 'we', 'yd', 'td', 'fg', 'xp', 'ko', 'tb', 'fc', 'pi', 'pf', 'uc', 'ur', 'ig', 'fs', 'fm', 'hc', 'rn',
  'af', 'db', 'ez', 'kn', 'np', 'rt', 'sk', 'tm', 'ip', 'os', 'ng', 'ff', 'fr', 'bk', 'pr', 'kr', 'qb', 'rb', 'wr', 'te', 'lb', 'cb'];
function quickTeams(){
  const ab = s => String(g.teams[s].abbr || (s === 'A' ? 'V' : 'H')).toLowerCase();
  const a = ab('A'), h = ab('H');
  // The letter the hints show: the one typed in Setup, else the short name's first letter.
  const pick = s => (String(g.teams[s].key || '').toLowerCase().match(/[a-z]{1,2}/) || [''])[0];
  let ka = pick('A') || a[0], kh = pick('H') || h[0];
  // Two schools on the same letter (Augusta and Abilene) go by their first two: au and ab.
  if (ka === kh && !pick('A') && !pick('H') && a.length > 1 && h.length > 1 && a.slice(0, 2) !== h.slice(0, 2)
    && !TWO_TAKEN.includes(a.slice(0, 2)) && !TWO_TAKEN.includes(h.slice(0, 2))){ ka = a.slice(0, 2); kh = h.slice(0, 2); }
  if (ka === kh){ ka = pick('A') || 'v'; kh = ka === 'h' ? 'v' : 'h'; }
  const map = {};
  // Anything that names one team and not the other can be typed: "wichita collegiate" is w, c, wc or collegiate.
  const WORDS_TAKEN = ['at', 'to', 'td', 'inc', 'punt', 'fg', 'xp', 'int', 'sack', 'fum', 'pen', 'ko', 'ret', 'ball', 'rec',
    'oob', 'tb', 'fc', 'blk', 'block', 'blocks', 'blocked', 'down', 'half', 'end', 'final', 'undo', 'safety', 'saf', 'kneel', 'muff', 'lateral', 'team', 'rekick', 'rk'];
  const add = (w, side) => {
    const k = String(w || '').toLowerCase();
    if (!/^[a-z]+$/.test(k) || (k.length > 1 && WORDS_TAKEN.includes(k))) return;
    if (k in map && map[k] !== side) map[k] = null; else if (!(k in map)) map[k] = side;
  };
  ['A', 'H'].forEach(s => {
    const words = String(g.teams[s].name || '').toLowerCase().split(/[^a-z]+/i).filter(Boolean);
    const two = w => { if (w.length > 2 && !TWO_TAKEN.includes(w.slice(0, 2))) add(w.slice(0, 2), s); };
    add(ab(s), s); add(ab(s)[0], s); two(ab(s));
    words.forEach(w => { add(w, s); add(w[0], s); two(w); });
  });
  Object.keys(map).forEach(k => { if (!map[k]) delete map[k]; });
  map[ka] = 'A'; map[kh] = 'H';                       // the two the hints name always win
  if (!map.v) map.v = 'A';
  if (!map.h) map.h = 'H';
  return {map, key:{A:ka, H:kh}};
}

// Dashes separate; a dash right after a separator is a minus sign: 3-10 · 3--1 · 3-(-1) · 3 -1.
function tokenize(s){
  const out = []; let cur = '';
  const flush = () => { if (cur !== '' && cur !== '-') out.push(cur); cur = ''; };
  for (const ch of s.toLowerCase().replace(/#/g, '').replace(/&/g, ' ').replace(/\band\b/g, ' ')){
    if (/[\s,()\/]/.test(ch)){ flush(); continue; }
    if (ch === '-'){ if (cur === '') cur = '-'; else flush(); continue; }
    cur += ch;
  }
  flush(); return out;
}

/* ---------- plain English: "aug 15 runs for 15 yards tackled by indy 54 3:54" ----------
   A typed-out sentence is rewritten into the shorthand's own words before it's read, so either works,
   and both end up in the same parser. */
const PEN_PHRASES = [[/\boffsetting(?:\s+penalties|\s+fouls|\s+flags)?\b/g, ' pen offset '], [/\bpenalties\s+offset\b/g, ' pen offset '],
  [/\bfalse start\b/g, 'fs'], [/\bpass interference\b/g, 'pi'], [/\bpersonal foul\b/g, 'pf'], [/\bdelay of game\b/g, 'dog'],
  [/\bface ?mask\b/g, 'fm'], [/\broughing the passer\b/g, 'rtp'], [/\broughing the kicker\b/g, 'rtk'], [/\bunsportsmanlike(?: conduct)?\b/g, 'uc'],
  [/\boffsides?\b/g, 'off'], [/\bhorse ?collar\b/g, 'hc'], [/\b(?:illegal )?block in the back\b/g, 'ibb'], [/\billegal motion\b/g, 'motion'],
  [/\billegal formation\b/g, 'form'], [/\bintentional grounding\b/g, 'ig'], [/\billegal(?:ly)? touch(?:ing|ed)?\b/g, 'touch'], [/\bunnecessary roughness\b/g, 'ur']];
// Players by name, the way a stat crew's play-by-play writes them (Chuck, 2026-11-28: "Davon Morrison rush for 5
// yards to the DERBY20, PENALTY DERBY holding (Arieus Finley) 7 yards to the DERBY08, NO PLAY" should just go in).
// A roster name, or an initial and a last name only one player has, becomes that side's letter and number: "d 7".
function rosterWords(s){
  const {key} = quickTeams(), people = [], rx = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  ['A', 'H'].forEach(side => { const r = (g.teams[side] || {}).roster || {};
    for (const k in r){ const nm = playerName(r[k] || '').toLowerCase().replace(/[^a-z' -]/g, '').replace(/\s+/g, ' ').trim();
      if (nm.includes(' ')) people.push({side, no:rosterNum(k, side), nm, first:nm[0], last:nm.split(' ').pop()}); } });
  people.sort((a, b) => b.nm.length - a.nm.length)
    .forEach(p => { s = s.replace(new RegExp(`\\b${rx(p.nm)}\\b`, 'g'), ` ${key[p.side]} ${p.no} `); });
  people.filter(p => people.filter(q => q.last === p.last && q.first === p.first).length === 1)
    .forEach(p => { s = s.replace(new RegExp(`\\b${p.first}\\.?\\s*${rx(p.last)}\\b`, 'g'), ` ${key[p.side]} ${p.no} `); });
  return s;
}
// A stat crew's own phrasing, after the names are numbers: "penalty derby holding (d 5) 7 yards to the derby08, no
// play" is pen d 7 holding 5 np, and the tacklers they put in brackets, "(m 3; m 44)", are tacklers.
function crewWords(s){
  const tm = '([a-z]+)', pl = '([a-z]+)\\s+(\\d+)';
  return s
    .replace(/\b(?:for\s+)?(?:a\s+)?loss\s+of\s+(\d+)/g, ' -$1 ')
    // "pass incomplete to d 7": the receiver it was meant for
    .replace(new RegExp(`\\bpass\\s+incomplete\\s+(?:to|intended for)\\s+${pl}`, 'g'), (m, t, n) => ` inc ${n} `)
    // "intercepted by m 1 at the derby20, m 1 return 4 yards to the derby16": picked at the 20, run back 4
    .replace(new RegExp(`\\bintercepted\\s+by\\s+${pl}\\s+at\\s+the\\s+([a-z]+)\\s*(\\d{1,2})\\s*,?\\s*(?:[a-z]+\\s+\\d+\\s+)?returns?\\s+(?:for\\s+)?(-?\\d+)\\s*yards?(?:\\s+to\\s+the\\s+[a-z]+\\s*\\d+)?`, 'g'),
      (m, t, n, at, an, ry) => ` int ${n} ${ry} at ${at}${an} `)
    .replace(new RegExp(`\\bpenalty\\s+${tm}\\s+([a-z' ]+?)\\s*(?:\\(\\s*${pl}\\s*\\))?\\s*(\\d+)\\s*yards?(?:\\s+to\\s+the\\s+[a-z]+\\s*\\d+)?`, 'g'),
      (m, t, foul, pt, pn, y) => ` pen ${t} ${y} ${foul} ${pn || ''} `)
    .replace(new RegExp(`\\bpenalty\\s+${tm}\\s+([a-z' ]+?)\\s*(?:\\(\\s*${pl}\\s*\\))?\\s+declined\\b`, 'g'),
      (m, t, foul, pt, pn) => ` pen ${t} ${foul} ${pn || ''} dec `)
    .replace(/,?\s*\bno play\b\.?/g, ' np ')
    .replace(new RegExp(`\\(\\s*${pl}(?:\\s*[;,]\\s*${pl})?\\s*\\)`, 'g'),
      (m, t1, n1, t2, n2) => ` tackled by ${t1} ${n1}${n2 ? ` and ${t2} ${n2}` : ''} `)
    .replace(/\b(to|at|on)\s+the\s+([a-z]+)(\d{1,2})\b/g, ' $1 the $2 $3 ');
}
function plainWords(line){
  const {map} = quickTeams(), team = w => !!w && !!map[w];
  let s = ' ' + String(line).toLowerCase().replace(/#/g, '') + ' ';
  // School names, longest first, become their short names: "andover central" → "ac".
  [g.teams.A, g.teams.H].map(t => [String(t.name || '').toLowerCase().trim(), String(t.abbr || '').toLowerCase()])
    .sort((x, y) => y[0].length - x[0].length)
    .forEach(([name, ab]) => { if (name && ab && name !== ab) s = s.replace(new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g'), ` ${ab} `); });
  s = crewWords(rosterWords(s));
  PEN_PHRASES.forEach(([re, code]) => { s = s.replace(re, ` ${code} `); });
  const who = '(?:([a-z]+)\\s*)?', num = '(\\d+)';                // an optional team word ("r0" or "r 0"), then a player number
  const keep = w => w && !team(w) ? w + ' ' : '';                  // a word that wasn't a team stays
  const two = (w1, n1, w2, n2) => `${keep(w1)}@${n1}${n2 ? ` ${keep(w2)}@${n2}` : ''}`;
  s = s
    .replace(/\b(?:for )?(?:a )?first down\b/g, ' ')
    // tacklers (always the defense): "tackled by indy 54 and 20" → @54 @20
    .replace(new RegExp(`\\b(?:tackled|tackle|stopped|brought down|dropped|wrapped up|hit)\\s+by\\s+(?:the\\s+)?${who}${num}(?:\\s*(?:and|&|,|with)\\s*${who}${num})?`, 'g'),
      (m, w1, n1, w2, n2) => ` ${two(w1, n1, w2, n2)} `)
    .replace(new RegExp(`\\bsacked\\s+by\\s+${who}${num}(?:\\s*(?:and|&|,)\\s*${who}${num})?`, 'g'), (m, w1, n1, w2, n2) => ` sack ${two(w1, n1, w2, n2)} `)
    .replace(new RegExp(`\\b(?:intercepted|picked off|picked)\\s+by\\s+${who}${num}`, 'g'), (m, w, n) => ` ${keep(w)}int ${n} `)
    // "recovered by indy 31" → rec indy31 (a team-lettered number is the recoverer)
    .replace(new RegExp(`\\b(?:recovered|recovers|recovery)\\s+by\\s+${who}${num}`, 'g'), (m, w, n) => team(w) ? ` rec ${w}${n} ` : ` rec ${keep(w)}${n} `)
    // who knocked it loose (always the defense): "forced by 44", "caused by indy 44" → ff 44
    .replace(new RegExp(`\\b(?:forced|caused)(?:\\s+(?:it|the\\s+fumble))?\\s+(?:by\\s+)?(?:the\\s+)?${who}${num}`, 'g'), (m, w, n) => ` ${keep(w)}ff ${n} `)
    .replace(new RegExp(`\\breturned\\s+by\\s+${who}${num}`, 'g'), (m, w, n) => team(w) ? ` ${w}${n} return ` : ` ${keep(w)}${n} return `)
    // passes: "passes to 88", "throws a pass to aug 88", "complete to 88" → 88
    .replace(new RegExp(`\\b(?:complete[sd]?|throws?|threw|pass(?:es|ed)?|hits|finds|found|connects with)(?:\\s+(?:a|the))?(?:\\s+pass)?\\s+(?:to\\s+)?${who}${num}`, 'g'),
      (m, w, n) => ` ${keep(w)}${n} `)
    // yards: "for a loss of 3", "loses 3", "no gain", "a gain of 6"
    .replace(/\b(?:for\s+)?(?:a\s+)?loss\s+of\s+(\d+)/g, ' -$1 ')
    .replace(/\bloses\s+(\d+)/g, ' -$1 ')
    .replace(/\bno\s+gain\b/g, ' 0 ')
    .replace(/\b(?:for\s+)?(?:a\s+)?gain\s+of\s+(\d+)/g, ' $1 ')
    // a runner's verb, so "runs 12 yards for a touchdown" is never read as a pass
    .replace(/\b(?:runs?|ran|rushe[sd]|rush|carrie[sd]|carry|keeps|kept|scrambles|scrambled)\b/g, ' rn ')
    .replace(/\bspike[sd]?\b/g, ' inc ')            // a spike is an incompletion, and counts as one
    .replace(/\bpunt(?:s|ed)\b/g, ' punt ')
    .replace(/\bfield goal\b/g, ' fg ')
    .replace(/\b(?:extra point|pat)\b/g, ' xp ')
    .replace(/\bfair catch\b/g, ' fc ')
    .replace(/\btouchback\b/g, ' tb ')
    .replace(/\b(?:fumb|fumbl|fmbl)\b/g, ' fum ')    // short ways of writing fumble (Chuck, 2026-11-27: "24-17 fumb tb" went in as a plain run)
    .replace(/\bout of bounds\b/g, ' oob ')
    .replace(/\b(?:re-?kicks?|re-?kicked|kick(?:s|ed)? again)\b/g, ' rekick ')
    .replace(/\b(?:kicks off|kicked off|kick off|kickoff)\b/g, ' ko ')
    .replace(/\btime ?out\b/g, ' timeout ')
    .replace(/\b(?:scores|scored|for a score)\b/g, ' td ')
    // a yard line said out loud: "at the indy 30" → indy30
    .replace(/\b(at|on|to|from|inside|past|near)\s+(?:the\s+)?([a-z]+)\s+(\d{1,2})\b(?!:)/g, (m, p, w, n) => team(w) ? ` ${p} ${w}${n} ` : m);
  return s.replace(/\s+/g, ' ').trim();
}

function parseQuick(raw, st){
  const line = String(raw || '').trim(); if (!line) return null;
  // "team" (or "tm") stands in for a player number: kneel-downs, snaps over the punter's head.
  // A sentence's full stop after a number ("returned 5. pen …") isn't part of it.
  // "7;00" is a slip of the finger for 7:00 (Chuck, 2026-11-28).
  let toks = tokenize(plainWords(line.replace(/\b(\d{1,2});(\d{2})\b/g, '$1:$2').replace(/(\d)\.(?=\s|$)/g, '$1'))).map(t => TD_WORDS.includes(t) ? 'td' : t === 'tm' ? 'team' : t);
  const {map, key} = quickTeams();
  const T = t => map[t], L = s => key[s].toUpperCase();
  // "N8 runs for 9", "aug8-9": a line that starts with a team stuck to a number is that team's player, not a yard line.
  const lead = (toks[0] || '').match(/^([a-z]+)(\d+)$/);
  if (lead && T(lead[1])) toks.splice(0, 1, lead[1], lead[2]);
  const FL = rulesOf(g).len, HALF = FL / 2;
  // "N5", "sou35": a yard line named by team.
  const spotOf = t => { const m = String(t).match(/^([a-z]+)(\d+(?:\.5)?)$/); return m && T(m[1]) ? {side:T(m[1]), n:+m[2]} : null; };
  const isNum = t => /^-?\d+(\.\d+)?$/.test(t);
  const has = (...w) => w.some(x => toks.includes(x));
  const O = st.poss, D = other(O);
  let clk;
  // A clock time can sit anywhere on the line: "8:40 3-10", "ko-c25-3:25".
  const ci = toks.findIndex(t => /^\d{1,2}:\d{2}$/.test(t));
  if (ci >= 0){ clk = parseClock(toks[ci]); toks.splice(ci, 1); }
  const tk = [];
  // "recovered by @21": an @ right after a recovery word is the man who fell on it, not a tackler (Chuck, 2026-11-14).
  const recW = ['rec', 'recovered', 'recovers', 'recover'];
  toks = toks.map((t, i) => /^@\d+$/.test(t) && (recW.includes(toks[i - 1]) || (toks[i - 1] === 'by' && recW.includes(toks[i - 2]))) ? t.slice(1) : t);
  toks = toks.filter(t => { const m = t.match(/^(?:@|tk)(\d+)$/); if (m){ tk.push(m[1]); return false; } return true; });
  // The 50 has no side: "at 50", "to 50" and "midfield" are the 50-yard line, as a50 and c50 already are (Chuck, 2026-11-14).
  toks = toks.map((t, i) => t === 'midfield' || (t === String(HALF) && ['at', 'on', 'to'].includes(toks[i - 1])) ? key[st.poss] + HALF : t);
  const bad = msg => ({error:msg});
  const ok = p => {
    if (clk != null){ p.clk = clk; p.clkMan = true; }   // a typed time: kept even on a try
    if (tk.length && ['run', 'pass', 'punt', 'ko'].includes(p.t) && !p.tk) p.tk = tk.slice(0, 2);
    p.q = line;
    return {play:p};
  };
  if (!toks.length) return bad('Type a play, like 3-10.');
  if (has('undo')) return {undo:true};

  /* ---- whose ball, where: "N ball at N35 1-10" ---- */
  // "pen m 10 ball spot 35" is a spot foul, not a spot: the word comes after the flag, and the flag reads it.
  const flagAt = toks.findIndex(t => ['pen', 'penalty', 'flag'].includes(t));
  if (has('ball') && (flagAt < 0 || toks.indexOf('ball') < flagAt) && !has('punt') && !has('fum', 'fumble', 'fumbled', 'fumbles')){
    const bi = toks.indexOf('ball');
    const side = T(toks[bi - 1]) || T(toks[bi + 1]);
    if (!side) return bad(`Start with the team letter, like ${L('A')} ball at ${L('A')}35.`);
    const rest = toks.slice(bi + 1).filter(t => !['at', 'on', 'the', 'own'].includes(t));
    if (T(rest[0]) === side && (rest[1] || '').match(/^[a-z]/)) rest.shift();
    let spotSide, n;
    const m = (rest[0] || '').match(/^([a-z]+)(\d+(?:\.5)?)$/);
    if (m && T(m[1])){ spotSide = T(m[1]); n = +m[2]; rest.shift(); }
    else if (T(rest[0]) && isNum(rest[1] || '')){ spotSide = T(rest[0]); n = +rest[1]; rest.splice(0, 2); }
    else if ([String(HALF), 'mid', 'midfield'].includes(rest[0])){ spotSide = side; n = HALF; rest.shift(); }
    else return bad(`Say whose yard line, like ${L(side)}35 or ${L(other(side))}35.`);
    if (!(n >= 1 && n <= HALF)) return bad(`Yard lines run from 1 to ${HALF}.`);
    const spot = spotSide === side ? n : FL - n;
    const dn = rest.map(t => t.replace(/(st|nd|rd|th)$/, ''));
    let down = 1, togo = rulesOf(g).fd, goal = false;
    if (dn.length){
      down = parseInt(dn[0], 10);
      if (!(down >= 1 && down <= 4)) return bad('Down should be 1 to 4, like 3-7.');
      if (dn[1] === 'g' || dn[1] === 'goal') goal = true;
      else if (dn[1] != null){ togo = +dn[1]; if (!(togo > 0)) return bad('Distance should be yards, like 3-7.'); }
    }
    if (spot + togo >= FL) goal = true;
    return ok({t:'set', poss:side, spot, down, ...(goal ? {goal:true} : {togo})});
  }

  /* ---- clock and game control ---- */
  // Only "to N", "N timeout" and the like: a "to" inside a play ("kick to N5") isn't a timeout.
  const nonTeam = toks.filter(t => !T(t));
  if (nonTeam.length && nonTeam.every(t => ['to', 'timeout', 'tmo'].includes(t))){
    const side = toks.map(T).find(Boolean);
    if (!side) return bad(`Whose timeout? Type to ${L('A')} or to ${L('H')}.`);
    return ok({t:'to', side});
  }
  // "end" ends the quarter — but not when the line is about the end zone.
  if (has('eoq', 'endq', 'half', 'halftime', 'eoh') || (has('end') && !has('zone', 'ez'))){
    const side = toks.map(T).find(Boolean);
    return ok({t:'endq', ...(side ? {kick:side, first:side} : {})});
  }
  if (has('final')) return ok({t:'final'});
  if (st.final) return bad('The game is final. Type undo to reopen it.');

  /* ---- penalties: alone, or after a play on the same line ---- */
  let pen = null, pen2 = null;
  const pi = toks.findIndex(t => ['pen', 'penalty', 'flag'].includes(t));
  if (pi >= 0){
    let pt = toks.slice(pi + 1); toks = toks.slice(0, pi);
    // "r pen 10": the team can come just before the word too.
    if (toks.length && T(toks[toks.length - 1])) pt.unshift(toks.pop());
    // Offsetting fouls cancel, so they need neither a team nor a yardage: "pen offset" says it all. A flag on
    // each team on the same line says it too: "pen C 10 pen R 10".
    let offset = pt.some(t => ['offset', 'offsetting', 'offsets'].includes(t)), pt2 = null;
    const pi2 = pt.findIndex(t => ['pen', 'penalty', 'flag'].includes(t));
    if (pi2 >= 0){
      const s1 = pt.slice(0, pi2).map(T).find(Boolean), s2 = pt.slice(pi2 + 1).map(T).find(Boolean);
      if (s1 && s2 && s1 !== s2) offset = true;
      // The same team twice (Chuck, 2026-11-27: "we cannot do 2 penalties at once"): the first is the play's flag, the
      // second is marked off after it — "pen m 10 at m20 pen m 15 db" ends half the distance from the 10, at the 5.
      else if (!offset){ pt2 = pt.slice(pi2 + 1); if (!pt2.map(T).find(Boolean) && s1) pt2.unshift(Object.keys(map).find(k => map[k] === s1)); pt = pt.slice(0, pi2); }
    }
    const side = pt.map(T).find(Boolean);
    if (!side && !offset) return bad(`Which team? Like pen ${L('A')} 5 or pen ${L('H')} 15.`);
    if (offset){
      const both = pt.filter(t => PEN_CODES[t]).map(t => PEN_CODES[t]);
      pen = {side:side || st.poss, name:both.length ? [...new Set(both)].join(' and ') : '', y:0, enf:'off'};
      if (!toks.length) return ok({t:'pen', pen});
    }
    else {
    const readPen = (pt, side, alone) => {
      const code = pt.find(t => PEN_CODES[t]);
      const preset = code && PENALTIES.find(x => x.name === PEN_CODES[code]);
      // A spot foul: "pen m 10 ball spot 35" is where the ref put the ball, "pen m 10 foul at the 25" is where
      // it happened. A bare yard line is read as whichever side of the field is nearer the line of scrimmage.
      const near = n => Math.abs(n - st.spot) <= Math.abs((FL - n) - st.spot) ? n : FL - n;
      const spotAfter = words => {
        const at = pt.findIndex(t => words.includes(t)); if (at < 0) return null;
        const tail = pt.slice(at + 1), s = tail.map(spotOf).find(Boolean);
        if (s) return {pos:s.side === st.poss ? s.n : FL - s.n, raw:s.n, side:s.side};
        const n = tail.find(t => isNum(t) && +t >= 0 && +t <= FL);
        return n == null ? null : {pos:near(+n), raw:+n};
      };
      // "pen r 10 at r28" with neither word: a yard line named with a team is where the foul was.
      const foulAt = pt.includes('foul') ? spotAfter(['foul'])
        : !pt.some(t => ['spot', 'ballspot', 'ball'].includes(t)) && pt.includes('at') && (spotAfter(['at']) || {}).side ? spotAfter(['at']) : null;
      const ballAt = foulAt ? null : spotAfter(['spot', 'ballspot', 'ball']);
      const said = foulAt || ballAt;
      const nums = pt.filter(isNum).map(x => Math.abs(+x));
      if (said){ const k = nums.indexOf(said.raw); if (k >= 0) nums.splice(k, 1); }   // a yard line isn't a jersey
      const y = nums.length ? nums[0] : preset ? preset.y : null;
      if (y == null) return {err:'How many yards? Like pen S 15, or add a code like hold.'};
      const pen = {side, name:preset ? preset.name : 'Penalty', y, a:preset ? preset.a : false, l:preset ? preset.l : false};
      if (nums[1] != null) pen.n = String(nums[1]);
      if (foulAt) pen.foul = foulAt.pos; else if (ballAt) pen.ball = ballAt.pos;
      if (said && said.side) pen.at = {side:said.side, n:said.raw};   // re-read once we know who has the ball after the play
      if (pt.some(t => ['1st', 'auto', 'af'].includes(t))) pen.a = true;
      if (pt.includes('lod')) pen.l = true;
      if (pt.some(t => ['kickoff', 'ko'].includes(t))) pen.ko = true;   // "pen r 15 on kickoff": marked off on the next kickoff
      const declined = pt.some(t => ['dec', 'declined'].includes(t));
      if (alone){ delete pen.at; return {pen:{...pen, enf:declined ? 'dec' : 'acc'}, alone:true}; }
      pen.enf = pt.some(t => ['np', 'noplay', 'nullified', 'replay'].includes(t)) ? 'prev'
        : declined ? 'dec'
        : pt.some(t => ['db', 'dead', 'deadball', 'after'].includes(t)) ? 'dead' : 'end';
      return {pen};
    };
    const r1 = readPen(pt, side, !toks.length && !pt2);
    if (r1.err) return bad(r1.err);
    if (r1.alone) return ok({t:'pen', pen:r1.pen});
    pen = r1.pen;
    if (pt2){
      const side2 = pt2.map(T).find(Boolean) || side, r2 = readPen(pt2, side2, false);
      if (r2.err) return bad(r2.err);
      pen2 = r2.pen; delete pen2.at;
      if (pen2.enf === 'end') pen2.enf = 'dead';   // the second flag is marked off after the first
      if (!toks.length){ delete pen.at; return ok({t:'pen', pen:{...pen, enf:['dec', 'prev', 'off'].includes(pen.enf) ? pen.enf : 'acc'}, pen2}); }   // two flags, no play
    }
    }
  }
  let fumErr = null;                       // set when a fumble's "ball on" spot can't be right
  const flag = p => {
    if (fumErr) return bad(fumErr);
    // A fumble on a kick return: the returner is the carrier, and "lost" gives the ball back to the kicking team.
    if (fum && !p.fum && (p.t === 'ko' || p.t === 'punt')){
      if (p.res !== 'ret') return bad('Say the return first, then the fumble: punt 40 returned 10 fum ' + L(O) + ' rec 31.');
      p.fum = {lost:fum.lost, ...(fum.by != null ? {by:fum.by} : {}), ...(fum.self ? {self:true} : {}),
               ...(fum.at ? {at:fum.at} : {}), ...(fum.lost && fum.tdLine ? {td:true} : {}), ...(fum.ez ? {ez:true} : {}), ...(fum.ff ? {ff:fum.ff} : {}), ry:fum.ry};
    }
    if (pen){
      // The flag's yard line counts from whoever has the ball once the play is over: the receiving team after a
      // kick, the defense after a pick or a lost fumble (and back again if the returner fumbles it away).
      if (pen.at){
        const kick = p.t === 'ko' || p.t === 'punt', flips = (kick && p.res !== 'muff') || (p.t === 'pass' && p.res === 'x');
        const after = flips !== !!(p.fum && (p.fum.then ? p.fum.endLost : p.fum.lost)) ? D : O, pos = pen.at.side === after ? pen.at.n : FL - pen.at.n;
        if (pen.foul != null) pen.foul = pos; else if (pen.ball != null) pen.ball = pos;
      }
      delete pen.at; p.pen = pen;
      if (pen2) p.pen2 = pen2;
      passFlag(p, st);   // a flag on a pass takes the pass away
    }
    return ok(p);
  };
  // Drop filler words, but never a team letter: for Augusta, "a" is the team, not the article.
  // A kickoff reads its yard lines off the words "caught at the 8 … to the 20", and those words are filler
  // everywhere else, so keep a copy of the line before they go.
  /* ---- a fumble, read off the end of the line: the rest of it is the play itself ---- */
  let fum = null;
  const FUMW = ['fum', 'fumble', 'fumbled', 'fumbles'];
  const fi = toks.findIndex(t => FUMW.includes(t));
  if (fi >= 0){
    let ft = toks.slice(fi + 1); toks = toks.slice(0, fi);
    // It came loose a second time: everything after the second "fum" belongs to that one.
    const fj = ft.findIndex(t => FUMW.includes(t));
    let ft2 = null;
    if (fj >= 0){ ft2 = ft.slice(fj + 1); ft = ft.slice(0, fj); }
    // Who was carrying it: the offense, or the returner on a kick.
    const kickLine = has('punt', 'ko', 'kickoff'), carrier = kickLine ? D : O;
    // One "fum …" tail: who came up with it, where, and how far it went after.
    const readTail = (ft, carrier) => {
      // "… rec at B6": where the ball was recovered, when it isn't where it came loose (a bounce, a scramble).
      let recAt = null;
      const ai = ft.indexOf('at');
      if (ai >= 0){
        const j = ft.slice(ai + 1).findIndex(t => spotOf(t));
        if (j >= 0){ const s = spotOf(ft[ai + 1 + j]); recAt = {side:s.side, n:s.n}; ft = ft.slice(0, ai).concat(ft.slice(ai + 2 + j)); }
      }
      // "… ball on I24", or "… returned to the I24": where the next snap is; the advance is the difference.
      let endSpot = null, bi = ft.indexOf('ball');
      if (bi < 0){ const ti = ft.indexOf('to'); if (ti >= 0 && ft.slice(ti + 1).some(spotOf)) bi = ti; }
      if (bi >= 0){
        const tail = ft.slice(bi + 1);
        endSpot = tail.map(spotOf).find(Boolean) || (tail.includes(String(HALF)) ? {side:null, n:HALF} : null);
        if (!endSpot) return {err:`Say where the ball ended up, like ball on ${L(D)}24.`};
        ft = ft.slice(0, bi);
      }
      // "ff 44" or "ff44": who forced it, always a man on the other side from the carrier.
      let ff = null;
      const fk = ft.findIndex(t => t === 'ff' || /^ff\d+$/.test(t));
      if (fk >= 0){
        const own = ft[fk].slice(2), nx = ft[fk + 1], sp = nx != null && spotOf(nx);
        if (own){ ff = own; ft = ft.slice(0, fk).concat(ft.slice(fk + 1)); }
        else if (nx != null && (isNum(nx) || sp)){ ff = sp ? String(sp.n) : nx; ft = ft.slice(0, fk).concat(ft.slice(fk + 2)); }
        else return {err:'Who forced it? Put his number after ff, like ff 44.'};
      }
      // "A31" is team A's #31 recovering; a bare "A" is just the team.
      const who = ft.map(spotOf).find(Boolean), fn = ft.filter(isNum);
      // "recovered it himself": the man who dropped it fell on it, so it stays with the offense.
      const selfRec = ft.some(t => ['himself', 'herself', 'themselves', 'themself', 'itself'].includes(t))
        || (ft.includes('own') && ft.some(t => ['rec', 'recs', 'recovers', 'recovered', 'recovery'].includes(t)));
      const side = who ? who.side : ft.map(T).find(Boolean) || (selfRec ? carrier : null), lost = !side || side !== carrier;
      const by = who ? String(who.n) : fn[0], adv = who ? fn[0] : fn[1];
      const tdLine = ft.includes('td');
      // Nobody came up with it and it left the field beyond a goal line: "fum tb", or said in words,
      // "fumbles out of the end zone". Only when no one is named as recovering it.
      const ez = ft.includes('tb') || ((ft.includes('end') && ft.includes('zone')) && !who && !fn.length);
      return {lost, by, ry:+(adv || 0), td:lost && tdLine, endSpot, at:recAt, self:selfRec && by == null,
              rs:who ? who.side : ft.map(T).find(Boolean) || null, selfRec, tdLine, ...(ez ? {ez:true} : {}), ...(ff ? {ff} : {})};
    };
    fum = readTail(ft, carrier);
    if (fum.err) return bad(fum.err);
    if (ft2){
      if (kickLine || has('int', 'pick', 'picked', 'intercepted'))
        return bad('Two fumbles on one play only work on a run, a sack or a catch. Put the second one on its own line.');
      if (fum.ez) return bad('Nobody recovered the first fumble, so there was no second one. Drop one of them.');
      const h1 = fum.lost ? other(carrier) : carrier;
      const r2 = readTail(ft2, h1);
      if (r2.err) return bad(r2.err);
      fum.then = r2;
      fum.endLost = (r2.lost ? other(h1) : h1) !== carrier;
    }
    // td anywhere on a lost-fumble line is the defense's score; on a kept fumble it's the offense's.
    const last = fum.then || fum;
    if (!fum.then && toks.includes('td')){ last.tdLine = true; last.td = last.lost; }
    if (fum.then ? fum.endLost : fum.lost) toks = toks.filter(t => t !== 'td');
    else if (last.tdLine && !toks.includes('td')) toks.push('td');
  }
  const rawToks = toks.slice();
  if (toks.some(isNum)) toks = toks.filter(t => !FILLER.includes(t) || T(t));

  // "muffed by 44, recovered by 22": who dropped it, and who fell on it. Anything before the word is
  // the kick itself, so the distance is never mistaken for a jersey number.
  // A team-lettered number names the team too: "rec h10" is the home team's #10. "at v10" after the word is
  // where it was muffed and fallen on, never a player.
  const muffOf = list => {
    const i = list.findIndex(t => ['muff', 'muffed', 'muffs'].includes(t));
    if (i < 0) return null;
    const tail = [], raw = list.slice(i + 1);
    let mAt = null, rAt = null, seenRec = false;
    // A spot ahead of "rec" is where it was muffed, one after it where it was fallen on. The 50 is always a spot.
    for (let k = 0; k < raw.length; k++){
      if (['rec', 'recovered', 'recovers'].includes(raw[k])) seenRec = true;
      const half = spotOf(raw[k]) && spotOf(raw[k]).n === HALF;
      if (half || (['at', 'on', 'inside'].includes(raw[k]) && raw[k + 1] && spotOf(raw[k + 1]))){
        const sp = spotOf(half ? raw[k] : raw[++k]);
        if (seenRec) rAt = rAt || sp; else mAt = mAt || sp;
        continue;
      }
      tail.push(raw[k]);
    }
    const spot = mAt || rAt, recAt = mAt && rAt ? rAt : null;
    const who = t => { const x = spotOf(t); return x ? {n:String(x.n), side:x.side} : isNum(t) ? {n:t, side:null} : null; };
    const ri = tail.findIndex(t => ['rec', 'recovered', 'recovers'].includes(t));
    const pre = (ri >= 0 ? tail.slice(0, ri) : tail).map(who).filter(Boolean);
    // "…muff-44-22" with no word between them: the second number is whoever fell on it.
    const rec = ri >= 0 ? tail.slice(ri + 1).map(who).filter(Boolean)[0] : pre[1];
    const recSide = (rec && rec.side) || (ri >= 0 ? tail.slice(ri + 1).map(T).find(Boolean) : null) || null;
    return {i, by:pre[0] ? pre[0].n : null, bySide:pre[0] ? pre[0].side : null, ret:rec ? rec.n : null, recSide, spot, recAt,
      before:list.slice(0, i).filter(isNum), beforeToks:list.slice(0, i)};
  };

  /* ---- kickoffs ---- */
  const kickWord = toks.findIndex(t => ['ko', 'kickoff', 'kicks', 'kicked', 'onside'].includes(t) || (t === 'kick' && st.phase === 'kick'));
  if (st.phase === 'kick' && kickWord < 0){
    const R = L(other(st.poss));
    return bad(`${L(st.poss)} is kicking off. Type the kick (15-ko-tb, 15-ko-55-28-21, or just ko) or where the ball ends up: ${R} ball at ${R}25.`);
  }
  if (kickWord >= 0){
    if (st.phase === 'try') return bad('Extra point first: 15-xp (or 15-xp-no, or 3 / 7-88 for a two-point try). Then the kickoff.');
    if (st.phase !== 'kick') return bad(`No kickoff is due — ${L(O)} has the ball. If there was one, type where it ended: ${L(O)} ball at ${L(O)}25.`);
    const Rk = other(st.poss), rest = toks.slice(kickWord + 1);
    // Nobody at the game measures a kickoff: they see it caught and they see where it ends. Both yard lines
    // are the receiving team's, so "caught at the 8 and returned to the 20" needs no team on either number.
    const AT = ['at', 'to', 'on', 'inside', 'near'], CAUGHT = ['caught', 'catch', 'catches', 'fielded', 'fields'];
    const KICK = ['ko', 'kickoff', 'kicks', 'kicked', 'onside'];
    const rk0 = rawToks.findIndex(t => KICK.includes(t) || (t === 'kick' && st.phase === 'kick'));
    const rawRest = rk0 >= 0 ? rawToks.slice(rk0 + 1) : rest;
    const bare = [];
    rawRest.forEach((t, i) => {
      if (!isNum(t) || +t < 0 || +t > FL / 2) return;
      let j = i - 1; while (j >= 0 && rawRest[j] === 'the') j--;
      if (j >= 0 && AT.includes(rawRest[j])) bare.push(+t);
    });
    // "for 15" or "15 yards" is a distance, never a jersey; a number in front of "returns" is the returner.
    const YD = ['yard', 'yards', 'yd', 'yds'], RET = ['return', 'returns', 'returned', 'ret', 'brought', 'ran', 'runs'];
    const ydNums = [], retNums = [];
    rawRest.forEach((t, i) => {
      if (!isNum(t)) return;
      let j = i - 1; while (j >= 0 && ['the', 'a', 'it'].includes(rawRest[j])) j--;
      if ((j >= 0 && rawRest[j] === 'for') || YD.includes(rawRest[i + 1])) ydNums.push(+t);
      let n = i + 1; while (n < rawRest.length && ['the', 'it'].includes(rawRest[n])) n++;
      if (RET.includes(rawRest[n])) retNums.push(+t);
    });
    const muff = muffOf(rest);
    const tagged = (muff ? muff.beforeToks : rest).map(spotOf).filter(Boolean);
    if (muff && muff.spot) tagged.unshift(muff.spot);
    const spots = tagged.concat(bare.filter(n => !tagged.some(x => x.side === Rk && x.n === n)).map(n => ({side:Rk, n})));
    const caught = rawToks.some(t => CAUGHT.includes(t));
    const before = toks.slice(0, kickWord).filter(isNum);
    const left = bare.slice();                     // a number already read as a yard line isn't a player
    const after = rest.filter(t => {
      if (!isNum(t) || spotOf(t)) return false;
      const k = left.indexOf(+t); if (k >= 0){ left.splice(k, 1); return false; }
      return true;
    });
    if (muff) after.length = 0, muff.before.forEach(n => after.push(n));   // only the kick's own numbers left
    const sp = spots[0] || null, endSp = spots[1] || null;   // where it was caught, and where the return ended
    const pos = x => x.side === Rk ? FL - x.n : x.n;         // a yard line as the kicking team sees it
    const p = {t:'ko', res:'spot'};
    // With no catch spot the first number is how far it was kicked — unless it's the one returning it.
    const leadIsRet = !sp && after[0] != null && retNums.includes(+after[0]);
    if (sp) p.d = Math.max(0, pos(sp) - st.kickFrom);
    else if (after[0] != null && !leadIsRet) p.d = Math.abs(+after[0]);
    const nx = (sp || leadIsRet ? after : after.slice(1)).filter(n => !ydNums.includes(+n));
    // Yards said out loud: "for 15", "15 yards". The number already taken as the kick's own distance is not
    // the return — "kicks off 55 yards returned by 28 for 21" is a 21-yard return, not a 55-yard one.
    const ydLeft = p.d != null && !sp && !leadIsRet && ydNums.length > 1 ? ydNums.slice(1) : ydNums;
    const ryTold = ydLeft.find(n => !spots.some(x => x.n === n));
    // "1 caught the kickoff at the 8": with no number after the word, the one before it is the returner.
    const retNo = nx[0] != null ? nx[0] : (caught && before[0] != null ? before[0] : null);
    if (before[0] != null && retNo !== before[0]) p.k = before[0];
    // "ko-C25": no kick details, just where the receiving team's drive starts.
    if (sp && !endSp && !nx.length && !caught && !muff && ryTold == null && !has('tb', 'oob', 'onside', 'fc')){ delete p.d; p.bs = sp.side === Rk ? sp.n : FL - sp.n; return flag(p); }
    if (has('tb')) p.res = 'tb';
    else if (has('oob') && retNo == null && !endSp){
      // Nobody returned it and nobody's spot is given: it went out of bounds, and any yards said are how far
      // it was kicked. "15 kicks off 45 yards out of bounds" used to read as a 45-yard return.
      p.res = 'oob';
      if (p.d == null && ryTold != null) p.d = Math.abs(+ryTold);
      // "ko oob rk": the receiving team took the 5 yards and made them kick again
      if (has('rekick', 'rk')) p.rk = true;
    }
    else if (has('onside')){
      p.res = 'onside';
      // Who fell on it: "rec 44", "recovered by R44". A number on its own after an onside kick is the recoverer,
      // not the distance — nobody measures an onside kick.
      let recNo = retNo, recSide = null;
      const recI = rest.findIndex(t => ['rec', 'recs', 'recovers', 'recovered', 'recovery'].includes(t));
      if (recI >= 0){
        const tail = rest.slice(recI + 1);
        let tok = null;                                   // the first number that isn't a yard line ("at the 48")
        for (let i2 = 0; i2 < tail.length; i2++){
          if (!isNum(tail[i2]) && !spotOf(tail[i2])) continue;
          let j2 = i2 - 1; while (j2 >= 0 && tail[j2] === 'the') j2--;
          if (j2 >= 0 && AT.includes(tail[j2])) continue;
          tok = tail[i2]; break;
        }
        const st2 = tok && spotOf(tok);
        if (st2){ recSide = st2.side; recNo = String(st2.n); }
        else if (tok != null) recNo = tok;
        recSide = recSide || tail.map(T).find(Boolean) || rest.slice(0, recI).map(T).find(Boolean) || null;
      } else recSide = rest.map(T).find(Boolean) || null;
      // Nobody measures an onside kick: a lone number is the man who recovered it, not the distance.
      if (recNo == null && !sp && ryTold == null && after[0] != null && +after[0] === +(p.d || 0)){ recNo = after[0]; delete p.d; }
      if (!sp && ryTold == null && recNo != null && after[0] != null && +after[0] === +recNo) delete p.d;
      if (p.d == null) p.d = 10;
      if (recSide === Rk) p.res = 'spot';                 // the receiving team fell on it: a plain short kick
      else if (recNo != null) p.ret = String(recNo);
    }
    else if (muff){ p.res = 'muff'; if (muff.by != null && (!muff.bySide || muff.bySide === Rk)) p.by = muff.by; else if (nx.length) p.by = nx.length > 1 && +nx[0] === +p.d ? nx[1] : nx[0]; if (muff.ret != null) p.ret = muff.ret; if (muff.recSide === Rk) p.mr = true; if (muff.recAt) p.mat = muff.recAt; }
    else if (has('fc')){ p.res = 'fc'; if (retNo != null) p.ret = retNo; }
    else if (retNo != null || endSp || ryTold != null){
      p.res = 'ret';
      if (has('oob')) p.oob = true;
      if (retNo != null) p.ret = retNo;
      p.ry = endSp ? pos(sp) - pos(endSp) : ryTold != null ? ryTold : Math.abs(+(nx[1] || 0));
      // Caught at the 25 and run back to the 23 is a return for a loss of 2 (Chuck, 2026-10-23: "it's a loss").
    }
    if (p.res === 'ret' && p.d == null) return bad('Say where it was caught — ko 28 at the 8 for 12 — or how far it was kicked: 15-ko-55-28-21.');
    if (p.res === 'ret' && has('td')) p.ry = st.kickFrom + p.d;
    return flag(p);
  }

  /* ---- the try after a touchdown ---- */
  if (st.phase === 'try'){
    const nums = toks.filter(isNum), no = has(...NO_WORDS);
    if (has('fg', 'punt', 'sack', 'sacked', 'sk', 'int', 'fum', 'fumble'))
      return bad('This is the try after the touchdown: 15-xp for the kick (15-xp-no if missed), 3 for a two-point run, 7-88 for a two-point pass.');
    // A flag on the same line goes with the try (Chuck, 2026-11-06): "15-xp pen n 10" brings a good kick back.
    if (has('xp', 'pat', 'kick', '1pt')) return flag({t:'try', kind:'kick', ...(nums[0] != null ? {k:nums[0]} : {}), res:has(...BLK_WORDS) ? 'blk' : no ? 'miss' : 'good'});
    const need = FL - st.spot;
    if (has('inc')) return flag({t:'pass', qb:nums[0], res:'i', ...(nums[1] != null ? {to:nums[1]} : {})});
    if (nums.length === 1) return flag({t:'run', r:nums[0], y:no ? 0 : need});
    if (nums.length >= 2) return flag({t:'pass', qb:nums[0], to:nums[1], res:'c', y:no ? 0 : need});
    return bad('After a touchdown: 15-xp for the kick (15-xp-no if missed), 3 for a 2-point run, 7-88 for a 2-point pass.');
  }

  /* ---- punts and field goals ---- */
  if (has('punt')){
    const i = toks.indexOf('punt'), before = toks.slice(0, i);
    const kickSide = before.map(T).find(Boolean);
    if (kickSide && kickSide !== O) return bad(`The log has ${L(O)} with the ball. Set it first: ${L(kickSide)} ball at …`);
    const p = {t:'punt'};
    const kicker = before.filter(isNum)[0];
    if (kicker != null) p.k = kicker;
    const toR = s => s.side === D ? s.n : FL - s.n;              // a yard line as the receiving team sees it
    let rest = toks.slice(i + 1);
    // Read a punt the way a kickoff is read: "at the 30" is where the receiving team caught it, "for 8" is
    // the return. Nobody at the game measures the punt itself, and this way nobody has to.
    const pRaw = rawToks.slice(rawToks.indexOf('punt') + 1);
    const pAT = ['at', 'to', 'on', 'inside', 'near'], pYD = ['yard', 'yards', 'yd', 'yds'];
    const pRET = ['return', 'returns', 'returned', 'ret', 'rt', 'brought', 'ran', 'runs'];
    const bare = [], bareAt = [], ydAt = [], retNums = [];
    let ydNums = [];
    pRaw.forEach((t, n) => {
      if (!isNum(t) || +t < 0 || +t > FL / 2) return;
      let j = n - 1; while (j >= 0 && pRaw[j] === 'the') j--;
      if (j >= 0 && pAT.includes(pRaw[j]) && pRaw[n - 1] === 'the'){ bare.push(+t); bareAt.push(n); }   // "at the 30", never "to 30"
      let k = n - 1; while (k >= 0 && ['the', 'a', 'it'].includes(pRaw[k])) k--;
      if ((k >= 0 && pRaw[k] === 'for') || pYD.includes(pRaw[n + 1])) ydAt.push({v:+t, i:n});
      let m = n + 1; while (m < pRaw.length && ['the', 'it'].includes(pRaw[m])) m++;
      if (pRET.includes(pRaw[m])) retNums.push(+t);
    });
    // "40 yards" before the word "return" is the punt itself; yards said after the return word — or after where
    // it was caught ("at the 30 for 6") — are the return.
    const rIdx = pRaw.findIndex(t => pRET.includes(t)), cIdx = bareAt.length ? bareAt[0] : -1;
    ydNums = ydAt.filter(x => rIdx >= 0 ? x.i > rIdx : (cIdx >= 0 && x.i > cIdx)).map(x => x.v);
    const bareN = bare.length ? bare[0] : null;
    // "… I ball at I35": where the receiving team's drive starts.
    let start = null;
    const bi = rest.indexOf('ball');
    let saidSide = null;
    if (bi >= 0){
      const tail = rest.slice(bi + 1);
      start = tail.map(spotOf).find(Boolean) || (tail.includes(String(HALF)) ? {side:D, n:HALF} : null);
      if (!start) return bad(`Say where the drive starts, like ${L(D)} ball at ${L(D)}35.`);
      saidSide = rest.slice(0, bi).map(T).find(Boolean) || null;
      rest = rest.slice(0, bi).filter(t => !T(t));
    }
    if (has(...BLK_WORDS)){
      const after = rest.filter(isNum);
      p.res = 'blk'; if (after[0] != null) p.by = after[0]; if (after[1] != null) p.ret = after[1];
      // Players named with their team's letter (Chuck, 2026-11-27: "15 punt blocked m6 rec in end zone rec m1" —
      // blocked by Miege #6, recovered in the end zone by Miege #1): right after a block or recover word, a lettered
      // number is a player, not a yard line. "end zone" / "ez" says where it was recovered.
      const REC = ['rec', 'recovered', 'recovers', 'recover', 'recovery'], SKIP = ['by', 'in', 'the', 'end', 'zone', 'endzone', 'ez', 'it', 'and'];
      const who1 = at => { for (let j = at + 1; j < pRaw.length; j++){ const t = pRaw[j]; if (SKIP.includes(t)) continue;
        if (isNum(t)) return {n:t}; const s = spotOf(t); return s ? {n:String(s.n), side:s.side} : null; } return null; };
      const bkAt = pRaw.findIndex(t => BLK_WORDS.includes(t)), blocker = bkAt >= 0 ? who1(bkAt) : null;
      let recBy = null; pRaw.forEach((t, j) => { if (!recBy && REC.includes(t)) recBy = who1(j); });
      if (blocker && blocker.side){ p.by = blocker.n; if (recBy == null && after[0] != null) p.ret = after[0]; }
      if (recBy && recBy.side){ p.ret = recBy.n; if (recBy.side === O){ p.own = true; delete p.ret; p.ret = recBy.n; } }
      const inEz = has('ez', 'endzone') || pRaw.some((t, j) => t === 'end' && pRaw[j + 1] === 'zone');
      if (inEz && !p.own && !has('safety', 'saf', 'sfty')){ p.ez = true; return flag(p); }   // the other team fell on it in the end zone: touchdown
      if (inEz && p.own) p.saf = true;                                                    // the punting team fell on it there: safety
      // Blocked out of the back of the end zone: a safety for the other team, and nobody recovered it.
      if (has('safety', 'saf', 'sfty')){ p.saf = true; delete p.ret; return flag(p); }
      // The kicking team can fall on its own blocked punt, and "ball at …" says where it was recovered.
      const who = saidSide || rest.map(T).find(Boolean);
      if (who === O){ p.own = true; if (after[0] != null && after[1] == null){ p.ret = after[0]; delete p.by; } }
      if (start) p.b = st.spot - (start.side === O ? start.n : FL - start.n);
      if (has('td')) p.ry = st.spot;          // picked up at the line and returned the whole way
      return flag(p);
    }
    if (has('tb')){ p.res = 'tb'; return flag(p); }
    // "I2 return 10", "return-10", "return to I40": who returned it and how far.
    // A team-lettered number right before "return" is the returner, not a yard line.
    let retNo = null, retYds = null, retEnd = null;
    const ri = rest.findIndex(t => ['return', 'returned', 'returns', 'ret', 'rt'].includes(t));
    if (ri >= 0){
      // "to the I30 returned …": a yard line said with to/at/the before it is where it was caught, not a returner.
      const said = i => { const r = pRaw.indexOf(rest[i]); let j = r - 1; while (j >= 0 && pRaw[j] === 'the') j--; return r > 0 && j >= 0 && pAT.includes(pRaw[j]); };
      const prev = rest[ri - 1], ps = prev != null && !said(ri - 1) ? spotOf(prev) : null, ahead = rest.slice(ri + 1);
      const n = ahead.find(t => isNum(t) && !bare.includes(+t)), s = ahead.map(spotOf).find(Boolean);
      if (s) retEnd = s;
      else if (n != null) retYds = +n;   // a minus is a return for a loss (Chuck, 2026-10-23)
      else if (ydNums.length) retYds = ydNums[0];
      // Where the drive starts is given, so the distance comes from that: a number before "return" is a player.
      const kickNamed = start || rest.slice(0, Math.max(0, ri - 1)).some(t => isNum(t) || spotOf(t));
      if (ps && ps.side === D) retNo = String(ps.n);
      else if (prev != null && isNum(prev) && kickNamed && !bare.includes(+prev)) retNo = prev;
      rest = rest.slice(0, retNo != null ? ri - 1 : ri);
    }
    // A number in the returner's slot before the word is the man who muffed it: "punt 40 1 muffed" (Chuck, 2026-11-14).
    // With a recovery spot given, the distance is still on the line ahead of him, so it is skipped. A kicking-team
    // number after the word ("24 muffed a50") can't be the man who muffed it, so it never is.
    const muffP = muffOf(rest);
    const skip = bare.concat(ydNums, retNums.length ? [] : []);   // yard lines and return yards aren't the punt
    const after = (muffP ? muffP.before : rest.filter(isNum)).filter(t => {
      const k = skip.indexOf(+t); if (k < 0) return true; skip.splice(k, 1); return false;
    });
    const sp = muffP ? muffP.spot || muffP.beforeToks.map(spotOf).find(Boolean) : rest.map(spotOf).find(Boolean);   // "punt to I25" or a distance
    // "punt I30 I28", as a kickoff is typed: caught at the 30, returned to the 28 — a second yard line of the
    // receiving team's, with no return word, is where the return ended.
    if (!muffP && !retEnd && ri < 0){ const two = rest.map(spotOf).filter(Boolean); if (two.length === 2 && two[1].side === D && two[0].side === D) retEnd = two[1]; }
    // A punt can lose ground: one off the side of the foot that never crosses the line is minus yardage on the
    // punter (NCAA Section 6, Article 6). So a spot behind the line, or a typed "-5", keeps its sign.
    if (sp) p.d = (FL - toR(sp)) - st.spot;
    else if (bareN != null) p.d = (FL - bareN) - st.spot;                // caught at their 30
    else if (after[0] != null) p.d = +after[0] < 0 ? +after[0] : Math.abs(+after[0]);
    else if (start && retYds != null){
      // "5 punt 15 return 5 ball at SOU35": the ball was fielded retYds short of where the drive starts,
      // and the punt is however far that is from the line of scrimmage.
      const land = toR(start) - retYds, d = FL - land - st.spot;
      if (land < 0 || d < 0) return bad(`Those don’t add up: a ${retYds}-yard return ending at ${L(start.side)} ${start.n}.`);
      p.d = d;
    }
    else if (start && retYds == null && !retEnd) p.d = Math.max(0, (FL - toR(start)) - st.spot);   // no return
    const nx = sp || bareN != null ? after : after.slice(1);  // the older "19-punt-40-11-6" form
    const landR = p.d != null ? FL - (st.spot + p.d) : null;  // where the receiving team fielded it
    // "out of bounds" with a return on the line is the returner going out, not the kick: the return still counts.
    const retSaid = retNo != null || retYds != null || retEnd != null || ri >= 0;
    if (muffP){ p.res = 'muff'; if (muffP.by != null && (!muffP.bySide || muffP.bySide === D)) p.by = muffP.by; else if (nx.length) p.by = nx.length > 1 && +nx[0] === +p.d ? nx[1] : nx[0]; if (muffP.ret != null) p.ret = muffP.ret; if (muffP.recSide === D) p.mr = true; if (muffP.recAt) p.mat = muffP.recAt; }
    else if (has('fc')){ p.res = 'fc'; const r = retNo ?? nx[0]; if (r != null) p.ret = r; }
    else if (has('oob') && !retSaid) p.res = 'oob';
    else if (has('down', 'downed')) p.res = 'down';
    else {
      if (retEnd && landR != null) retYds = toR(retEnd) - landR;
      if (start && landR != null && retYds == null){ const r = toR(start) - landR; if (r > 0) retYds = r; }
      if (retYds == null && ydNums.length) retYds = ydNums[0];
      // "caught at the 30 and returned to the 38": both are the receiving team's, so the return is the gap.
      if (retYds == null && bare.length > 1) retYds = bare[1] - bare[0];
      if (retNo == null && nx[0] != null){ retNo = nx[0]; if (retYds == null && nx[1] != null) retYds = +nx[1]; }   // "19-punt-40-11--6": a loss of 6
      if (retNo != null || retYds != null || ri >= 0){ p.res = 'ret'; if (retNo != null) p.ret = retNo; if (retYds != null) p.ry = retYds; if (has('oob')) p.oob = true; }
      else p.res = 'spot';
      if (has('td') && p.d != null){ p.res = 'ret'; p.ry = st.spot + p.d; }
    }
    return flag(p);
  }
  if (has('fg')){
    const i = toks.indexOf('fg'), bi = toks.findIndex(t => BLK_WORDS.includes(t));
    const before = toks.slice(0, i).filter(isNum), after = toks.slice(i + 1, bi > i ? bi : undefined).filter(isNum);
    const p = {t:'fg', res:bi >= 0 ? 'blk' : has(...NO_WORDS) ? 'miss' : 'good'};
    if (before[0] != null) p.k = before[0];
    if (after[0] != null) p.d = Math.abs(+after[0]);
    if (bi >= 0){
      const bn = toks.slice(bi + 1).filter(isNum);
      if (bn[0] != null) p.by = bn[0];
      if (bn[1] != null) p.ret = bn[1];
      if (has('td')) p.ry = st.spot;
    }
    return flag(p);
  }

  /* ---- a jersey change: "5 is now 35", "N 5 changes to 35" ---- */
  if (has('jersey') || (has('now', 'changes', 'changed', 'switches', 'switched') && toks.filter(isNum).length >= 2)){
    const nums = toks.filter(isNum), side = toks.map(T).find(Boolean) || O;
    if (nums.length < 2) return bad('Which numbers? Like 5 is now 35.');
    return ok({t:'jersey', side, from:nums[0], to:nums[1]});
  }

  /* ---- a safety said as one: "3 tackled in the end zone", "7 sacked for a safety" ---- */
  if (has('safety', 'saf') && st.phase === 'play'){
    const nums = toks.filter(isNum);
    if (has('sack', 'sacked', 'sk')) return flag({t:'pass', qb:nums[0], res:'s', sy:st.spot, ...(nums[1] != null ? {by:nums[1]} : {})});
    return flag({t:'run', r:nums[0], y:-st.spot});
  }

  /* ---- runs and passes ---- */
  // The second fumble on a play, cut down to what the engine reads.
  const slim = f => ({lost:f.lost, ...(f.by != null ? {by:f.by} : {}), ...(f.at ? {at:f.at} : {}),
                      ...(f.td ? {td:true} : {}), ...(f.ez ? {ez:true} : {}), ry:f.ry});
  const withFum = p => {
    if (!fum) return p;
    // Where the ball came loose, in the offense's frame.
    const y = p.res === 's' ? -Math.min(p.sy, st.spot) : (+p.y || 0) + (p.lat ? +p.lat.y || 0 : 0), at = clamp(st.spot + y, 0, FL);
    let ry = fum.ry;
    // The offense fell on its own fumble somewhere else: the ball moves from where it came loose to there.
    if (fum.at && !fum.lost) ry = (fum.at.side === O ? fum.at.n : FL - fum.at.n) - at;
    if (fum.endSpot){
      const mine = fum.lost ? D : O, e = fum.endSpot;
      const endPos = e.side == null ? HALF : e.side === mine ? e.n : FL - e.n;   // in the recovering team's frame
      ry = endPos - (fum.lost ? FL - at : at);
      // Far behind the recovery is almost always the wrong team letter on the yard line.
      if (ry < -10){
        const recPos = fum.lost ? FL - at : at;
        // Team short names, not letters: "where I recovered it" reads like the pronoun.
        const nameOf = s => g.teams[s].abbr || L(s);
        const ylq = pos => pos === HALF ? String(HALF) : pos < HALF ? `${nameOf(mine)} ${fy(pos)}` : `${nameOf(other(mine))} ${fy(FL - pos)}`;
        fumErr = `That's ${fy(-ry)} yards backward from where ${nameOf(mine)} recovered it (the ${ylq(recPos)}). Check the yard line${e.side ? `: ball on ${L(other(e.side))}${e.n}?` : '.'}`;
      }
    }
    if (fum.td) ry = at;                     // the recovering team runs it back the whole way
    p.fum = {lost:fum.lost, ...(fum.by != null ? {by:fum.by} : {}), ...(fum.self ? {self:true} : {}), ...(fum.at ? {at:fum.at} : {}), ...(fum.td ? {td:true} : {}), ...(fum.ez ? {ez:true} : {}), ...(fum.ff ? {ff:fum.ff} : {}), ry, ...(fum.then ? {endLost:!!fum.endLost, then:slim(fum.then)} : {})};
    return p;
  };
  /* ---- a lateral: "8-5 lateral 11-35" is #8 for 5, then #11 for 35 more ---- */
  const li = toks.findIndex(t => ['lateral', 'laterals', 'lateraled', 'lat', 'pitch', 'pitches', 'pitched'].includes(t));
  if (li >= 0 && st.phase === 'play'){
    const a = toks.slice(0, li).filter(isNum), b = toks.slice(li + 1).filter(isNum);
    if (a.length < 2 || !b.length) return bad('A lateral takes both: 8-5 lateral 11-35 is #8 for 5, then #11 for 35 more.');
    // Three numbers before it are a completion first, a hook and ladder: "1 47 7 lateral 41 7" is #1 to #47 for 7,
    // then #41 for 7 more.
    if (a.length >= 3) return flag(withFum({t:'pass', qb:a[0], res:'c', to:a[1], y:+a[2], lat:{r:b[0], y:+(b[1] || 0)}}));
    return flag(withFum({t:'run', r:a[0], y:+a[1], lat:{r:b[0], y:+(b[1] || 0)}}));
  }

  // "aug 15 …": the runner or passer named with his team, which has to be the team with the ball.
  if (toks.length > 1 && T(toks[0]) && isNum(toks[1])){
    const s = T(toks[0]);
    if (s !== O) return bad(`The log has ${g.teams[O].abbr || L(O)} with the ball. If ${g.teams[s].abbr || L(s)} has it, set that first: ${L(s)} ball at ${L(s)}__.`);
    toks = toks.slice(1);
  }
  const runV = toks.includes('rn'); toks = toks.filter(t => t !== 'rn');   // said "runs", so it's a run
  const nums = toks.filter(t => isNum(t) || t === 'team'), td = has('td'), toGoal = FL - st.spot;
  // A kneel-down is TEAM's, never the quarterback's: "kneel" loses 1 unless told otherwise.
  if (has('kneel', 'kneels', 'kneeled', 'kn', 'victory')){
    const n = nums.find(x => x !== 'team');
    return flag(withFum({t:'run', r:'team', y:-Math.abs(n != null ? +n : 1)}));
  }
  if (has('inc', 'incomplete', 'incomp')) return flag({t:'pass', qb:nums[0], res:'i', ...(nums[1] != null ? {to:nums[1]} : {}), ...(tk[0] ? {pbu:tk[0]} : {})});
  if (has('int', 'pick', 'picked', 'intercepted')){
    // Two bare numbers after the man who picked it: yard lines or yards? Don't guess.
    if (nums.length > 3) return bad(`Name the yard lines with a team: ${nums[0]}-int-${nums[1]}-${L(D)}30-${L(D)}45 is picked at the ${L(D)} 30 and returned to the ${L(D)} 45.`);
    const p = {t:'pass', qb:nums[0], res:'x', at:0, ry:nums[2] != null ? +nums[2] : 0};   // "int 1 -2": a return for a loss (Chuck, 2026-11-28)
    if (nums[1] != null) p.ib = nums[1];
    // "2-int-2-S10": where it was picked off ("ez" = in the end zone); a second yard line is where the return ended.
    const spots = toks.map(spotOf).filter(Boolean), ez = has('ez', 'endzone');
    const posO = s => s.side === O ? s.n : FL - s.n;              // yards from the passing team's goal
    if (ez) p.at = FL - st.spot; else if (spots[0]) p.at = posO(spots[0]) - st.spot;
    const endAt = spots[ez ? 0 : 1], caught = st.spot + p.at;
    if (endAt) p.ry = caught - posO(endAt);                        // the defense runs back toward the passer's goal
    if (td && !fum) p.ry = caught;
    // A fumble on the return: "lost" now means the intercepting team lost it, back to the passing team.
    if (fum){
      const lost = fum.rs ? fum.rs !== D : !fum.selfRec, rec = lost ? O : D;
      const fin = FL - clamp(caught, 0, FL) + p.ry;                  // where it came loose, in the intercepting team's frame
      if (fin >= FL) return bad('That return already reached the end zone, so there was no fumble on it. Leave off the fum part.');
      let ry = fum.ry;
      // Recovered somewhere other than where it came loose ("rec W28 at C45"): the return runs from there.
      const recPos = fum.at ? (fum.at.side === rec ? fum.at.n : FL - fum.at.n) : (lost ? FL - fin : fin);
      if (fum.endSpot){
        const e = fum.endSpot, endPos = e.side == null ? HALF : e.side === rec ? e.n : FL - e.n;
        ry = endPos - recPos;
      }
      if (fum.tdLine) ry = FL - recPos;
      p.fum = {lost, ...(fum.by != null ? {by:fum.by} : {}), ...(fum.self || (fum.selfRec && fum.by == null) ? {self:true} : {}), ...(fum.ez ? {ez:true} : {}),
        ...(fum.at ? {at:fum.at} : {}), ...(fum.ff ? {ff:fum.ff} : {}), ry};
    }
    return flag(p);
  }
  if (has('sack', 'sacked', 'sk')){
    const by = nums.slice(2).length ? nums.slice(2) : tk.slice(0, 2);
    return flag(withFum({t:'pass', qb:nums[0], res:'s', sy:Math.abs(+(nums[1] || 0)), by}));
  }
  if (nums.length === 1 && td) return flag(withFum({t:'run', r:nums[0], y:toGoal}));
  if (nums.length === 2){
    const [a, b] = nums;
    // "15-0-td": a TD whose second number isn't the distance to the goal is a pass to that player.
    if (td && !runV && Math.abs(+b - toGoal) > 1) return flag({t:'pass', qb:a, res:'c', to:b, y:toGoal});
    return flag(withFum({t:'run', r:a, y:td ? toGoal : +b}));
  }
  if (nums.length === 3){ const [a, b, c] = nums; return flag(withFum({t:'pass', qb:a, res:'c', to:b, y:td ? toGoal : +c})); }
  if (nums.length === 1) return bad(`Add the yards: ${nums[0]}-5 is #${nums[0]} running for 5.`);
  return bad(`Didn't catch that. Try 3-10 (run), 7-88-5 (pass), 7-inc, ${L(O)} punt, or ${L(D)} ball at ${L(D)}20.`);
}

/* ---------- quick-entry pad ---------- */
function cheatHtml(a, h){
  const sa = String(g.teams.A.abbr || a).toLowerCase(), sh = String(g.teams.H.abbr || h).toLowerCase();
  const rows = [
    [`${sa} 15 runs for 15 yards tackled by ${sh} 54 3:54`, `Or just type what happened. The preview shows how it read the line before you record it.`],
    [`${sa} 7 passes to 88 for 12 yards tackled by ${sh} 20`, '#7 completes to #88 for 12, tackled by #20. Also: incomplete, sacked by … for a loss of 6, intercepted by …'],
    [`${sa} 5 runs for 3 fumbles recovered by ${sh} 31`, `Fumble, ${sh.toUpperCase()}'s #31 recovers. Also: punts 40 yards returned by ${sh} 2 for 10, field goal, extra point, fair catch, touchback.`],
    [`penalty on ${sa} false start`, 'Penalties by name: holding, false start, pass interference, personal foul, face mask, delay of game and more.'],
    [`${a}8 runs for 9 yards &nbsp;·&nbsp; ${a}8-9`, `Mix them: the team letter stuck to the number is ${g.teams.A.name}'s #8.`],
    [`${a} ball at ${a}35 1-10`, `${g.teams.A.name} ball, 1st & 10 at its own 35. Down and distance are optional (1st & 10 if left off; use 1-g for goal to go).`],
    ['3-10', '#3 runs for 10'],
    ['3--1 &nbsp;or&nbsp; 3-(-1)', '#3 runs for a loss of 1'],
    ['kneel &nbsp;·&nbsp; kneel-2', 'Kneel-down, charged to TEAM, not the quarterback: a 1-yard loss unless you give the yards'],
    ['team--20', 'A team play, like a snap over the punter’s head: TEAM rush for a loss of 20. It counts in team rushing, not against any player.'],
    ['8-5 lateral 11-35', 'A lateral: #8 for 5, then #11 for 35 more. Each keeps the yards he made; the carry is #8’s.'],
    ['1-47-7 lateral 41-7', 'A hook and ladder: #1 completes to #47 for 7, who pitches to #41 for 7 more. #1 gets all 14 passing yards.'],
    ['3 tackled in the end zone for a safety', 'A safety in words. So is 7 sacked in the end zone for a safety.'],
    ['19-punt-40-muff-44 &nbsp;·&nbsp; 15-ko-55-muff-28', 'Muffed by the receiving team and recovered by the kicking team, which keeps the ball.'],
    ['3-td', '#3 runs it in from wherever the ball is'],
    ['7-88-5', '#7 completes to #88 for 5'],
    ['15-0-50-td', '#15 to #0, 50-yard touchdown'],
    ['7-inc &nbsp;·&nbsp; 7-inc-88', 'Incomplete (intended for #88)'],
    ['7-sack-6-90', '#7 sacked for a loss of 6 by #90'],
    [`7-int-24-${h}10 &nbsp;·&nbsp; 7-int-24-${h}10-${h}40`, `#7 intercepted by #24 at the ${h} 10 / and returned to the ${h} 40. Without a yard line the pick is placed at the line of scrimmage.`],
    [`7-int-24-${h}10-12 &nbsp;·&nbsp; 7-int-24-td &nbsp;·&nbsp; 7-int-24-ez`, 'Returned 12 yards / returned for a touchdown / picked off in the end zone (a touchback if not returned)'],
    [`7-int-24-${h}10-${h}40 fum ${a} rec 22`, `Picked off, returned to the ${h} 40, then fumbled; ${a}'s #22 recovers and the ball goes back to ${a}. Add td if the recovery was run in.`],
    [`5-5-fum-rec-${h}31-1`, `#5 runs for 5 and fumbles; ${h}'s #31 recovers and advances 1. Just fum ${h} rec if you don't know who.`],
    [`5-5-fum ff 44 ${h} rec 31`, `Add ff and a number for who forced it (or say forced by 44). It always goes to the defense.`],
    [`5-5-fum-rec-${h}10 ball on ${a}24`, 'Same, with the advance worked out from where the next snap is.'],
    ['22--5 fum tb', 'Fumbled out of bounds beyond a goal line, nobody on it: a touchback through their end zone, a safety out of your own.'],
    [`10-0 fum ${h} rec td`, `Fumble, ${h} recovers and returns it for a touchdown.`],
    [`10-1 fum ${a} rec to ${a}34 fum ${h}34 rec at ${a}35`, `Two fumbles on one play: ${a.toUpperCase()} falls on the first one and carries it to its 34, then loses it to ${h.toUpperCase()}'s #34 at the 35.`],
    ['8-5 lateral 11-35 fum ' + h + ' rec 21', 'A fumble after a lateral: the man who took the pitch is the one who put it on the ground.'],
    [`1-sack-13 fum rec 6 at ${h}6 td`, `Add at ${h.toUpperCase()}6 when the ball was recovered somewhere else than where it came loose. Works on any fumble.`],
    [`punt 40 5 return 10 fum ${a} rec 22`, `A fumble on a punt or kickoff return: say the return first, then who recovered.`],
    [`${a} punt ${h} ball at ${h}25`, `Punt with no return: ${h}'s drive starts at its 25. Or just ${a} punt, then ${h} ball at ${h}25 on the next line.`],
    [`${a} punt to ${h}25-${h}2 return-10`, `Fielded at the ${h} 25, #2 returns it 10. Leave off the yards and type the drive start next (${h} ball at ${h}35); the return fills in.`],
    ['punt-11-at the 30-for 6 &nbsp;·&nbsp; 19-punt-40-11-6', 'Caught at their 30, back 6 — the punt’s own distance works itself out. Or say it the short way: #19 punts 40, #11 returns it 6. Also punt-tb, punt-fc, punt-oob, punt-blk. With a return on the line, oob means the returner ran out of bounds.'],
    ['13 punt blk 55 22 &nbsp;·&nbsp; 13 punt blk 55 ' + h + ' rec 20 ball at ' + h.toUpperCase() + '43', 'Blocked by #55 and recovered by the other team\u2019s #22 / by the kicking team\u2019s own #20, with where it was recovered. Add td if it was run in. blk, block or blocked all work.'],
    ['13 punt blk 55 safety', 'Blocked by #55 and out of the back of the end zone: a safety for the other team.'],
    [`19 punt 11 return 5 ball at ${h}35`, `Give the return and where the drive starts and the punt's distance is worked out: #19 punts, #11 returns 5, ${h} ball at its 35.`],
    ['15-fg &nbsp;·&nbsp; 15-fg-no', 'Field goal good / no good (distance fills in)'],
    ['15-xp &nbsp;·&nbsp; 15-xp-no', 'Kick after a touchdown. For 2 points: 3 (run) or 7-88 (pass), add -no if it failed'],
    [`ko-${a}25 &nbsp;·&nbsp; ko-${a}25-3:25`, `Kickoff; the drive starts at the ${a} 25 (with 3:25 left). No need to say who kicked. After a touchdown, enter the extra point first.`],
    ['15-ko-tb &nbsp;·&nbsp; 15-ko-55-28-21', 'Kickoff with details: touchback / 55 yards, #28 returns it 21. Also 15-ko-oob.'],
    ['15-ko-onside-44 &nbsp;·&nbsp; ko onside ' + h + ' rec 44', 'Onside kick recovered by the kicking team\u2019s #44. The other team\u2019s letter instead means they fell on it. Add at ' + h.toUpperCase() + '48 for where.'],
    ['ko-28-at the 8-for 12 &nbsp;·&nbsp; 28 caught the kickoff at the 8 and ran it to the 20', 'Never type how far it was kicked: say where it was caught and how far it came back. Both yard lines are the receiving team’s.'],
    [`pen ${h} 15 pf`, `15 yards on ${h}. Codes: fs off hold pi pf fm uc rtp ig dog and more. Add 1st for an automatic first down.`],
    [`pen ${a} 10 pen ${h} 10 &nbsp;·&nbsp; offsetting pen`, 'Flags on both teams: they cancel and the down is played again. Neither one counts in the totals.'],
    [`3-12 pen ${a} 10 hold np`, 'Flag wipes out the play (np = no play). Without np, the yards add on to the end of the play.'],
    [`22-12 pen ${a} 15 uc db`, 'A dead-ball foul (db) after the play: the play counts, a first down earned on it stays 1st & 10, and the yards are marked off from there.'],
    [`pen ${h} 10 ball spot 35 &nbsp;·&nbsp; pen ${h} 10 foul at the 25`, 'A spot foul, marched off from where it happened rather than the line of scrimmage. Say where the ref put the ball, or where the foul was.'],
    [`to ${a}`, `${g.teams.A.name} timeout`],
    ['28 is now 35', 'A jersey change. From there on #35 is that player: the play-by-play shows the number he is wearing, the box score keeps one line.'],
    ['eoq', 'End of the quarter (at halftime: eoq S = S kicks off)'],
    ['3-10 8:40 @54', 'Optional: a clock time anywhere on the line (it also sets the game clock), tacklers with @'],
    ['undo', 'Remove the last play']];
  return `<p class="hint" style="margin-top:6px"><b>td</b> always means a touchdown was scored. On a run or pass it's the offense's; on an interception or a fumble the other team recovered, it's the defense's. A line marked td that doesn't score is refused.</p>
    <div class="tbl-wrap"><table><tbody>${rows.map(([c, m]) => `<tr><td><code>${c}</code></td><td>${esc(m)}</td></tr>`).join('')}</tbody></table></div>`;
}
function quickHtml(){
  const {key} = quickTeams(), a = key.A.toUpperCase(), h = key.H.toUpperCase(), editing = ui.editing != null;
  const keys = [a, h, 'ball at', '-', 'inc', 'td', 'punt', 'fg', 'xp', 'int', 'sack', 'fum', 'pen', 'to'];
  const mic = canVoice() ? `<button type="button" class="qmic" id="qmic" data-qmic aria-pressed="false" aria-label="Call the play out loud">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3Z"/><path fill="currentColor" d="M18 11a1 1 0 1 0-2 0 4 4 0 0 1-8 0 1 1 0 1 0-2 0 6 6 0 0 0 5 5.92V19H9a1 1 0 1 0 0 2h6a1 1 0 1 0 0-2h-2v-2.08A6 6 0 0 0 18 11Z"/></svg></button>` : '';
  return `<div class="quick">
    <div class="qrow">
      <input id="qk" class="qk" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done"
        aria-label="Type the play" placeholder="3-10 · 7-88-5 · ${esc(String(g.teams.A.abbr || a).toLowerCase())} 15 runs for 15" value="${esc(ui.qtext || '')}">${mic}
    </div>
    <div class="qheard" id="qheard" aria-live="polite" hidden></div>
    <div class="qkeys">${keys.map(k => `<button type="button" class="qkey" data-qkey="${esc(k)}">${esc(k)}</button>`).join('')}</div>
    <div class="qprev" id="qprev" aria-live="polite"></div>
    <div class="actions"><button class="btn primary" id="qrec">${ui.ins ? 'Add play' : editing ? 'Save changes' : 'Record'}</button>
      ${editing ? '<button class="btn" data-cancel-edit>Cancel</button>' : `<button class="btn" data-undo ${g.plays.length ? '' : 'disabled'}>Undo last</button>`}</div>
    <p class="hint"><b>${a}</b> = ${esc(g.teams.A.name)} · <b>${h}</b> = ${esc(g.teams.H.name)} · Enter records the play</p>
    <details class="cheat" ${ui.cheat ? 'open' : ''}><summary>Shorthand</summary>${cheatHtml(a, h)}</details>
  </div>`;
}
// Parse a line against the situation before it, and hold "td" to its word: it must score one.
function quickResult(line){
  const idx = ui.editing ?? g.plays.length, st = ui.ctx.st;
  const r = parseQuick(line, st);
  if (!r || r.error || r.undo) return {r};
  const rr = replay({...g, plays:[...g.plays.slice(0, idx), r.play]});
  if (st.phase !== 'try' && tokenize(line).some(t => TD_WORDS.includes(t)) && !rr.scoring.slice(ui.ctx.scoring.length).some(e => e.how === 'TD')){
    const msg = st.ot ? 'In overtime the ball is dead as soon as the defense takes it, so it can’t be returned for a score.'
      : 'You marked td, but this line doesn’t score one. Check who has the ball and where, or say who scored: 7-int-24-td, 10-0 fum S rec td.';
    return {r:{error:msg}};
  }
  return {r, rr};
}
function quickPreview(){
  const el = $('#qprev'); if (!el) return;
  const {r, rr} = quickResult(ui.qtext);
  el.className = 'qprev';
  if (!r){ el.innerHTML = `<span class="eyebrow">Now</span><div class="next">${esc(ui.ctx.sit)}</div>`; return; }
  if (r.error){ el.className = 'qprev err'; el.textContent = r.error; return; }
  if (r.undo){ el.textContent = g.plays.length ? 'Removes the last play.' : 'Nothing to undo yet.'; return; }
  const last = rr.log[rr.log.length - 1];
  let tip = '';
  if (r.play.t === 'punt' && !/\bball\b/i.test(ui.qtext) && ['spot', 'ret'].includes(r.play.res) && (r.play.d == null || r.play.ry == null)){
    const R = quickTeams().key[other(ui.ctx.st.poss)].toUpperCase();
    tip = `<div class="hint">Next, type where the drive starts — ${R} ball at ${R}__ — and the ${r.play.d == null ? 'punt distance' : 'return'} fills in.</div>`;
  }
  if (r.play.t === 'ko' && r.play.d == null && r.play.res === 'spot'){
    const R = quickTeams().key[other(ui.ctx.st.poss)].toUpperCase();
    tip = `<div class="hint">Next, type where the return ended — ${R} ball at ${R}__ — and the kick fills in.</div>`;
  }
  if (r.play.t === 'set' && ui.ctx.st.phase === 'try'){
    const S = quickTeams().key[ui.ctx.st.poss].toUpperCase();
    tip = `<div class="hint">No extra point recorded for ${S}. If there was one, type it first: 15-xp or 15-xp-no.</div>`;
  }
  el.className = 'qprev ok';
  el.innerHTML = `<div>${last.wiped ? `<s>${esc(last.wiped)}</s> ` : ''}${esc(last.text)}</div><div class="next">Then: ${esc(rr.sit)}</div>${tip}`;
}
function recordQuick(){
  const {r} = quickResult(ui.qtext);
  if (!r) return;
  if (r.error){ const el = $('#qprev'); el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); return; }
  ui.qtext = ''; voiceClear();
  if (r.undo){ undo(); return focusQuick(); }
  const p = JSON.parse(JSON.stringify(r.play));
  if (ui.editing != null && ui.ins){
    if (p.clk == null) p.clk = insClock(ui.editing);
    feedEdit('ins', ui.editing, p);
    g.plays.splice(ui.editing, 0, p); ui.editing = null; ui.ins = false; ui.open = null;
    save(); refresh(); return toast('Play added');
  }
  if (ui.editing != null){
    const old = g.plays[ui.editing];
    if (p.clk == null && old.clk != null) p.clk = old.clk;
    feedEdit('edit', ui.editing, p);
    g.plays[ui.editing] = p; ui.editing = null; ui.qedit = false; ui.open = null;
    save(); refresh(); return toast('Play updated');
  }
  if (p.t === 'endq'){ endq(p.kick, p.q); return focusQuick(); }
  // A time typed on the line also resets the scoreboard clock to it.
  if (p.clk != null && R.st.q <= 4){ g.clk = {s:p.clk, run:g.clk.run, at:Date.now()}; g.clkUsed = true; }
  if (p.clk == null && R.st.q <= 4 && clockUsed(g)) p.clk = Math.ceil(clockNow());
  if (p.t === 'to' || p.t === 'final') g.clk = {s:clockNow(), run:false, at:Date.now()};
  stopClockFor(p);
  g.plays.push(p); save(); refresh(); focusQuick();
  toast(p.t === 'set' ? 'Spot set' : 'Recorded');
}
// While the mic is on he isn't typing, so don't bring the phone's keyboard back up between plays.
function focusQuick(){ if (voiceListening()) return; const q = $('#qk'); if (q) q.focus(); }
function insertKey(k){
  const inp = $('#qk'); if (!inp) return;
  let v = inp.value;
  if (k === '-') v += '-';
  else if (k === 'ball at') v = v.replace(/\s+$/, '') + (v.trim() ? ' ' : '') + 'ball at ';
  else if (/^[a-z]$/i.test(k)) v += (v && !/[\s-]$/.test(v) ? ' ' : '') + k.toUpperCase();
  else v += (v && !/[\s-]$/.test(v) ? '-' : '') + k;
  inp.value = v; ui.qtext = v; inp.focus(); inp.setSelectionRange(v.length, v.length); quickPreview();
}
