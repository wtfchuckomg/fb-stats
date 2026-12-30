/* ================================================================
   Box scores: a game entered after the fact from a pasted newspaper
   box score, with no plays. The line score, the scoring summary and the
   RUSHING / PASSING / RECEIVING lines become the game's totals; the
   replay reads them (boxInto), so the box score, team stats, leaders
   and the scoreboard work as they do for a statted game.

     Andover 7 7 8 10 — 32
     Hutchinson 0 7 0 14 — 21
     And – Will Quinn 79 run (Pete Vega kick)
     RUSHING: Andover — Vega 14-94; Quinn 14-92, TD; Team 2-(-33). Totals: 39-190. Hutchinson — …
     PASSING (cmp-att-yds-td-int): Andover — Quinn 6-8-87-1-0; …
     RECEIVING: Andover — Goentzel 2-80, TD; …

   The first team in the line score is the visitor. Players are keyed by
   name; a last name in the stat lines takes the full name the scoring
   summary gives it ("Vega" is "Pete Vega").
   ================================================================ */
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const lastName = n => String(n).trim().split(/\s+/).pop().toLowerCase();
// A school's name as the logo library knows it, so "Collegiate" and "Wichita Collegiate" read as one school.
// Remembered per name until the school list changes: the State Stats page asks 21,000 times, and walking the whole
// list each time took it three seconds to draw.
var canonMemo = {list:null, n:0, by:new Map()};
function canonSchool(n){
  const L = logoLib.list || [], M = canonMemo || (canonMemo = {list:null, n:0, by:new Map()});
  if (M.list !== L || M.n !== L.length){ M.list = L; M.n = L.length; M.by = new Map(); }
  if (M.by.has(n)) return M.by.get(n);
  const k = logoSlug(n);
  let out = k;
  for (const t of L) if (t.slug === k || logoSlug(t.name) === k || (t.aliases || []).some(a => logoSlug(a) === k)){ out = logoSlug(t.name); break; }
  M.by.set(n, out);
  return out;
}
// A whole word has to match: "Wichita North" isn't "Wichita Northwest", nor "Blue Valley North" "Blue Valley Northwest".
const sameSchool = (a, b) => { const x = logoSlug(a), y = logoSlug(b); return !!x && !!y && (x === y || x.startsWith(y + '-') || y.startsWith(x + '-') || canonSchool(a) === canonSchool(b)); };

// The clock on a scoring line. Papers put it at the end, usually after a semicolon —
// "Will Quinn 79 run (Vega kick); 3:45" — and sometimes at the front instead.
function pullTime(d){
  const s = String(d).trim();
  let m = s.match(/[;,–—-]?\s*\(?(\d{0,2}:\d{2})(?:\.\d+)?\)?\s*(?:left|remaining|to go)?\s*[.]?\s*$/);
  if (m && m[1][0] === ':') m[1] = '0' + m[1];   // ":00" is 0:00
  if (m) return {desc:s.slice(0, m.index).replace(/[;,\s–—-]+$/, '').trim(), time:m[1]};
  m = s.match(/^\(?(\d{1,2}:\d{2})\)?\s*[;,—–-]?\s*/);
  if (m) return {desc:s.slice(m[0].length).trim(), time:m[1]};
  return {desc:s, time:null};
}

// What a paper calls each column — "(tackles-solo-assists-sacks-TFL-INT)", "(punts-yards-average-I20)".
const COL_WORDS = {
  tackles:'tot', tackle:'tot', tkl:'tot', tot:'tot', total:'tot', totals:'tot',
  solo:'tk', unassisted:'tk', ua:'tk', assists:'ast', assisted:'ast', assist:'ast', ast:'ast', asst:'ast',
  sacks:'sk', sack:'sk', sk:'sk', tfl:'tfl', tfls:'tfl', 'tackles for loss':'tfl',
  int:'int', ints:'int', interception:'int', interceptions:'int', picks:'int', pick:'int',
  pbu:'pbu', pd:'pbu', bu:'pbu', ff:'ff', forced:'ff', fr:'fr', recovered:'fr', recoveries:'fr', blk:'blk', blocked:'blk',
  fum:'fum', fumbles:'fum', fumble:'fum', lost:'lost', rec:'rec',
  fg:'fg', fgm:'fg', fgs:'fg', fga:'fga', xp:'xp', xpm:'xp', pat:'xp', pats:'xp', xpa:'xpa', points:'pts', pts:'pts',
  punts:'no', punt:'no', no:'no', number:'no', num:'no', returns:'no', ret:'no', rets:'no', att:'no',
  yards:'yds', yds:'yds', yard:'yds', yd:'yds', average:'avg', avg:'avg', ave:'avg',
  long:'lng', lng:'lng', lg:'lng', i20:'i20', in20:'i20', 'inside 20':'i20', tb:'tb', touchbacks:'tb', td:'td', tds:'td'
};
// The same column name means a different stat in each section, and this is the order when a heading doesn't say.
const KIND_COLS = {
  // "Fumbles: El Dorado — Conrad 2-1": fumbles, lost, recovered (any he fell on, his side's or the other's).
  fum:  {order:['fum', 'lost', 'rec'], keys:{fum:'fum', lost:'fuml', rec:'fr', fr:'fr'}},
  def:  {order:['tot', 'tk', 'ast', 'sk', 'tfl', 'int'], keys:{tk:'tk', ast:'ast', sk:'sk', tfl:'tfl', int:'dint', pbu:'pbu', ff:'ff', fr:'fr', blk:'bk'}},
  kick: {order:['fg', 'fga', 'xp', 'pts'], keys:{fg:'fgm', fga:'fga', xp:'xpm', xpa:'xpa', lng:'fglg'}},
  punt: {order:['no', 'yds', 'avg', 'i20'], keys:{no:'pu', yds:'puy', lng:'pulg', i20:'pi20', tb:'ptb'}},
  pret: {order:['no', 'yds', 'td'], keys:{no:'pr', yds:'pry', lng:'prlg', td:'prtd'}},
  kret: {order:['no', 'yds', 'td'], keys:{no:'kr', yds:'kry', lng:'krlg', td:'krtd'}},
  int:  {order:['no', 'yds', 'td'], keys:{no:'dint', yds:'dintY'}}
};

// Points and kind for one scoring-summary line, e.g. "Will Quinn 79 run (Pete Vega kick)".
function scoreLine(d){
  const main = d.split('(')[0];
  if (/\bFG\b|field goal/i.test(main)) return {how:'FG', pts:3};
  if (/\bsafety\b/i.test(main)) return {how:'Safety', pts:2};
  // The try is in the last parentheses, or a trailing "Vega kick)" when the "(" went missing.
  const i = d.lastIndexOf('('), pat = i >= 0 ? d.slice(i + 1) : /\bkick\)?\s*$/i.test(d) ? 'kick' : '';
  // "(Smith run)", "(Jones pass from Smith)", "(Jones to Goentzel)" and "(conversion good)" are two-point tries; a kick
  // is one point however it's written ("(Vega kick)", "(kick good)").
  const failed = /fail|no good|miss|block|incomplete|no try|stopped|short|fumbl|bad snap|abort/i.test(pat);
  // "(run good)" and "(pass good)" are two points even with no name on them; a bare "(good)" is a kick.
  const extra = failed ? 0 : /kick|\bpat\b/i.test(pat) ? 1 : /conversion|two[- ]?p(?:oin)?t|\b2[- ]?p(?:oin)?t/i.test(pat) ? 2
    : /\b(run|rush|pass|catch|to)\b/i.test(pat) ? 2 : /good/i.test(pat) ? 1 : 0;
  return {how:'TD', pts:6 + extra};
}

// Passing numbers with no column heading. AP style is cmp-att-int-yds(-td), "Meeker 4-7-1-93"; others write
// cmp-att-yds-td-int, "Quinn 6-8-87-1-0". Yardage is nearly always the biggest number, which tells them apart.
// A loss can only be yards: "McIntosh 1-2-(-4)-0-0" has its -4 in the yards column, not interceptions.
function passOrder(v){
  const tail = v.slice(2), neg = tail.findIndex(x => x < 0), big = 2 + (neg >= 0 ? neg : tail.indexOf(Math.max(...tail)));
  return big === 3 ? ['cmp', 'att', 'int', 'yds', 'td'] : ['cmp', 'att', 'yds', 'td', 'int'];
}

function parseBox(txt){
  const out = {ok:false, error:'', names:[], lines:{A:[], H:[]}, total:{A:0, H:0}, scoring:[], pl:{A:{}, H:{}}, team:{A:{}, H:{}}, warn:[]};
  // A loss can be written out: "Sanderson 2-(minus 6)" is "2-(-6)".
  const raw = String(txt || '').replace(/\r/g, '').replace(/\(\s*minus\s+(\d+)\s*\)/gi, '(-$1)').replace(/-\s*minus\s+(\d+)/gi, '-(-$1)')
    .split('\n').filter(l => l.trim())
    // A table saved with semicolons between its cells ("Andover;13;8;7;3;—;31", ";And.;New.", "First downs;19;6"):
    // the same as one pasted with tabs. A stats line keeps its semicolons, which split one team's players from
    // the other's.
    .map(l => {
      // Cells after the first all numbers (or blank, or "—"), or a header row starting with a semicolon: a table row.
      const c = l.split(';');
      return c.length >= 3 && (/^\s*;/.test(l) || c.slice(1).every(x => /^\s*(?:[—–-]|-?\(?-?[\d.:]+\)?(?:\s*-\s*\(?-?[\d.]+\)?)*)?\s*$/.test(x)))
        ? c.join('\t') : l;
    });
  // One team stat for both teams on a line of its own (Chuck, 2026-10-19): "Fumbles-lost: Eisenhower 1-1, Ark City 1-0",
  // "Penalties: Andover 3-37, Newton 5-60". Read as the team stats line it means.
  const TS1 = /^\s*(fumbles?[\s-]*lost|penalties(?:[\s-]*yards)?|first downs?|(?:third|3rd)[\s-]*downs?(?:\s+(?:conv(?:ersions)?|eff(?:iciency)?))?|(?:fourth|4th)[\s-]*downs?(?:\s+(?:conv(?:ersions)?|eff(?:iciency)?))?|time of possession|punts(?:[\s-]*(?:avg\.?|average|yards))?)\s*[:—–]\s*(.+?)\s+(-?[\d(][\d().:-]*)\s*[,;]\s*(.+?)\s+(-?[\d(][\d().:-]*)\s*\.?\s*$/i;
  raw.forEach((l, i) => {
    const m = l.match(TS1); if (!m) return;
    // Not a players line ("Fumbles lost: Ellinwood - Cade Coleman 1; Carter Schartz 1"): the names are bare team
    // names, and the counted-pair stats come as pairs ("1-1", "9-63").
    if ([m[2], m[4]].some(x => /\s[—–-]\s|[—–:]/.test(x))) return;
    if (/^(fum|pen|third|3rd|fourth|4th|punt)/i.test(m[1]) && ![m[3], m[5]].every(v => /\d\s*-\s*\(?-?\d/.test(v))) return;
    // Every spelling down to the one the team stats line reads: "Third-down conversions" and "Penalties-yards" too.
    const what = /^fum/i.test(m[1]) ? 'fumbles-lost' : /^(?:third|3rd)/i.test(m[1]) ? 'third downs' : /^(?:fourth|4th)/i.test(m[1]) ? 'fourth downs'
      : /^pen/i.test(m[1]) ? 'penalties' : m[1].toLowerCase();
    raw[i] = `TEAM STATS — ${m[2]}, ${what} ${m[3]}. ${m[4]}, ${what} ${m[5]}.`;
  });
  const rows = raw.map(l => l.replace(/[ \t]+/g, ' ').trim());
  // A line pasted from a table keeps its tabs here, one cell apiece.
  const cellsOf = raw.map(l => /\t/.test(l.trim()) ? l.split('\t').map(x => x.trim()).filter(Boolean) : null);
  // "RUSHING: Andover — …", "RUSHING – Winfield: …", "RUSHING—Winfield, …", "PASSING (cmp-att-yds-td-int): …",
  // "Passing: (cmp-att-yds-td-int): Douglass – …"
  const SEC = /^(FUMBLES? RECOVER(?:Y|IES|ED)|FORCED FUMBLES?|FUMBLES? FORCED|RUSHING|PASSING|RECEIVING|KICKING|FIELD GOALS|MISSED FIELD GOALS|MISSED FGS?|FIELD GOAL ATTEMPTS|BLOCKED KICKS|INTERCEPTIONS|TACKLES|DEFENSE|DEFENSIVE|PUNTING|PUNT RETURNS|KICKOFF RETURNS|KICK RETURNS|FUMBLES|SACKS|TEAM STATS|TEAM STATISTICS)\b\s*[:—–-]?\s*(\([^)]*\))?\s*[:—–-]?\s*(.*)$/i;
  // "First Quarter", "1st Qtr", "3rd Q", "3Q", "Q3", "OT", and each overtime by number: "2OT", "OT2", "Second Overtime".
  const QTR = /^(?:(first|second|third|fourth|1st|2nd|3rd|4th)\s*(?:quarter|qtr|q)|([1-4])\s*(?:qtr|q)|q\s*([1-4])|(?:(\d)\s*(?:st|nd|rd|th)?\s*|(double|triple|second|third|fourth|fifth|sixth)\s+)?(ot|overtime)\s*(\d)?)\b/i;
  const OTN = {double:2, second:2, triple:3, third:3, fourth:4, fifth:5, sixth:6};
  const QN = {first:1, '1st':1, second:2, '2nd':2, third:3, '3rd':3, fourth:4, '4th':4};
  // Which team a label like "And", "Hutch" or "Andover" means.
  // A typo in either spelling ("Shawnee Misison West" over "Shawnee Mission West") still names the team when most
  // of its words match the one team and not the other: one letter off counts as the same word.
  const near = (a, b) => {
    if (a === b) return true;
    if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
    return Math.max(a.length, b.length) - i - j <= 1 || (a.length === b.length && i + j === a.length - 2 && a[i] === b[i + 1] && a[i + 1] === b[i]);
  };
  const wordsLike = (k, n) => { const kw = k.split('-'), nw = n.split('-'); return nw.filter(w => kw.some(x => near(x, w))).length / Math.max(nw.length, kw.length); };
  // Every name a side goes by: the line score's, the school's own and its aliases ("Ark City"; "Goddard-Eisenhower").
  const namesOf = i => {
    const n = out.names[i]; if (!n) return [];
    const k = canonSchool(n), t = (logoLib.list || []).find(x => logoSlug(x.name) === k);
    return [...new Set([n, ...(t ? [t.name, ...(t.aliases || [])] : [])])];
  };
  const sideOf = label => {
    const k = logoSlug(label); if (!k) return null;
    // A school's other name, or its initials with "HS" on the end ("GEHS", "ACHS")
    const other = ['A', 'H'].map((s, i) => namesOf(i).slice(1).some(n => { const x = logoSlug(n), ini = x.split('-').map(w => w[0]).join('');
      return x === k || canonSchool(label) === canonSchool(n) || (ini.length > 1 && (ini === k || ini + 'hs' === k)); }));
    if (other[0] !== other[1]) return other[0] ? 'A' : 'H';
    const score = ['A', 'H'].map((s, i) => { const n = logoSlug(out.names[i] || ''), ini = n.split('-').map(w => w[0]).join('');
      return !n ? 0 : n === k ? 3 : ini === k ? 2 : n.startsWith(k) || k.startsWith(n) ? 1 : 0; });
    if (score[0] || score[1]) return score[0] > score[1] ? 'A' : score[1] > score[0] ? 'H' : null;
    const like = ['A', 'H'].map((s, i) => out.names[i] ? wordsLike(k, logoSlug(out.names[i])) : 0);
    return like[0] > .6 && like[1] < .5 ? 'A' : like[1] > .6 && like[0] < .5 ? 'H' : null;
  };
  // Which team comes first in a line naming both, "Newton  Eisenhower": the words the two names don't share.
  const namePos = (text, s) => {
    const t = text.toLowerCase(), words = x => (out.names[x === 'A' ? 0 : 1] || '').toLowerCase().split(/[\s-]+/).filter(w => w.length > 2);
    const other = words(s === 'A' ? 'H' : 'A'), at = words(s).filter(w => !other.includes(w)).map(w => t.indexOf(w)).filter(i => i >= 0);
    return at.length ? Math.min(...at) : Infinity;
  };
  const firstSide = text => namePos(text, 'H') < namePos(text, 'A') ? 'H' : 'A';
  // A team stats table's row labels, in the words the team stats reader knows: "Rushing-yards" is "rushing",
  // "Comp-att-int" is "passing", "Punts-avg." is "punts".
  // A note on the columns, "Kickoffs (no.-yds-avg.)", says the numbers are a count and yards, not touchbacks.
  const tableLabel = t => {
    const cols = (t.match(/\(([^)]*)\)/) || [])[1] || '', yds = /\by(?:ar)?ds\b/i.test(cols);
    t = t.replace(/\([^)]*\)/g, ' ').replace(/[-\s]+(?:yards|yds|yd|avg|average)\b\.?/gi, '').replace(/[.:]+$/, '').replace(/\s+/g, ' ').trim();
    if (yds && /^kickoffs?$/i.test(t)) return 'kickoff yards';
    if (yds && /^punt(?:s|ing)?$/i.test(t)) return 'punt yards';
    if (/^pass(?:ing)?\s+(?:yards|yds|yd)\b/i.test(t)) return 'passing yards';   // "Passing yards 13 86"
    return /^(?:pass(?:ing)?\s+)?c(?:omp)?(?:letions)?[-\s]*a(?:tt)?(?:empts)?[-\s]*i(?:nt)?/i.test(t) || /^pass(?:es|ing)?$/i.test(t) ? 'passing'
      : /^rush(?:es|ing)?(?:\s+att(?:empts)?)?$/i.test(t) ? 'rushing' : /^(?:3rd|third) downs?/i.test(t) ? 'third downs'
      : /^(?:4th|fourth) downs?/i.test(t) ? 'fourth downs' : /^sack/i.test(t) ? 'sacks' : /^int(?:erceptions?)?\s+ret/i.test(t) ? 'interception returns'
      : /^kick(?:off)?s?\s+ret/i.test(t) ? 'kickoff returns' : /^punt\s+ret/i.test(t) ? 'punt returns' : /^fum(?:ble)?s?\s+ret/i.test(t) ? 'fumble returns'
      : /^punts?\s+no/i.test(t) ? 'punts' : /^punt(?:s|ing)?(?:\s+no)?$/i.test(t) ? 'punts' : /^time of poss/i.test(t) ? 'time of possession' : t;
  };
  const sections = [];
  let sec = null, curQ = 0, teamAbove = null;   // teamAbove: a team's name on its own line, over its stat lines
  let tbl = null;   // reading a two-column team stats table
  for (let [ri, l] of rows.entries()){
    // "Team statistics", then "Newton  Eisenhower", then a row a stat: "First downs  13  14", "Rushing-yards  41-140  33-156".
    if (tbl){
      const cells = cellsOf[ri];
      const r = cells && cells.length >= 3 ? [null, cells.slice(0, -2).join(' '), ...cells.slice(-2)]
        : l.match(/^([A-Za-z\d].*?)\s+(-?[\d(][\d().:-]*|n\/a)\s+(-?[\d(][\d().:-]*|n\/a)$/i);
      if (r && /[A-Za-z]/.test(r[1])){
        // "by Run 6 14" under "First Downs 14 22" belongs to the first downs.
        const by = r[1].match(/^(?:by\s+)?(run|rush(?:ing)?|pass(?:ing)?|penalt(?:y|ies))$/i), at = tbl.fd;
        tbl.order.forEach((s, i) => {
          if (by && at != null) sec.parts[s][at] += `, ${by[1].toLowerCase().replace(/^run$/, 'rushing').replace(/^pass$/, 'passing')} ${r[i + 2]}`;
          else { const what = tableLabel(r[1]); if (/^first downs?$/i.test(what)) tbl.fd = sec.parts[s].length; sec.parts[s].push(`${what} ${r[i + 2]}`); }
        });
        tbl.head = true; continue;
      }
      if (!tbl.head && !/\d/.test(l)){
        tbl.head = true;
        const first = cells && cells.length === 2 ? firstSide(cells[0] + ' ' + ' '.repeat(99) + cells[1]) : firstSide(l);
        tbl.order = first === 'H' ? ['H', 'A'] : ['A', 'H'];
        continue;
      }
      // Not a table after all ("Andover — First downs 14, …" under the heading): read it the usual way.
      if (!sec.parts.A.length && !sec.parts.H.length) delete sec.parts;
      tbl = null;
    }
    // "Statistic  Remington  Inman": a table of team stats with no heading over it, its columns in that order.
    const hc = cellsOf[ri];
    if (out.names.length === 2 && hc && hc.length >= 2 && !/\d/.test(l) && namePos(l, 'A') < Infinity && namePos(l, 'H') < Infinity){
      sec = {kind:'TEAM STATS', head:'', body:'', side:null, parts:{A:[], H:[]}}; sections.push(sec);
      tbl = {order:firstSide(l) === 'H' ? ['H', 'A'] : ['A', 'H'], head:true};
      continue;
    }
    const m = l.match(SEC);
    if (m){
      sec = {kind:m[1].toUpperCase(), head:m[2] || '', body:m[3], side:teamAbove}; sections.push(sec);
      // "Fumble recoveries: Newton — Brown 1", "Forced fumbles: …": a defensive line with that one column.
      if (/RECOVER|FORCED/.test(sec.kind)){ sec.head = sec.head || (/RECOVER/.test(sec.kind) ? '(fr)' : '(ff)'); sec.kind = 'DEFENSE'; }
      if (/^TEAM/.test(sec.kind) && !m[3].trim() && out.names.length === 2){ tbl = {order:['A', 'H'], head:false}; sec.parts = {A:[], H:[]}; }
      continue;
    }
    // A stat section can run onto the next line ("Hutchinson — McCuan 12-56; …").
    if (sec && /\d+\s*-\s*\(?-?\d+/.test(l)){ sec.body += ' ' + l; continue; }
    if (out.names.length < 2){
      // A quarter is a number, or an X (or a bare dash) for one that was never played — how a mercy-rule game is
      // posted: "Flinthills 44 14 X X — 58". The dash before the total is often jammed against that last column.
      // Up to twelve columns: four quarters and as many overtimes as the game went to.
      // A game still going is posted with only the quarters played and no total: "Andover 0 7" at the half
      // (Chuck, 2026-10-23). One or two numbers count only after a school the site knows, so a heading like
      // "October 16" isn't taken for a team.
      const ls = l.match(/^(.*?[A-Za-z][^\d]*?)\s+((?:(?:\d+|[Xx]|[—–-])\s*[ ]\s*){0,11}(?:\d+|[Xx]|[—–-]))\s*(?:[—–-]+\s*(\d+))?$/);
      const cells0 = ls ? ls[2].trim().split(/\s+/) : [];
      // Only the final, no quarters: "Olathe West — 52", as MaxPreps posts some games (2026-11-02). It was read as an
      // unplayed first quarter and 52 in the second.
      const finalOnly = !!ls && ls[3] == null && cells0.length === 2 && /^[—–]$/.test(cells0[0]) && /^\d+$/.test(cells0[1]);
      if (ls && (finalOnly || cells0.length >= 3 || ls[3] != null || (typeof knownSchool === 'function' && knownSchool(ls[1].replace(/[\s:,.—–-]+$/, ''))))){
        const cell = v => /^[Xx]$/.test(v) || /^[—–-]$/.test(v) ? null : Number(v);
        let q = finalOnly ? [] : cells0.map(cell), tot = finalOnly ? +cells0[1] : ls[3] != null ? +ls[3] : null;
        // "0 7 — 7": a dash just before the last number is the total, not a quarter never played.
        if (tot == null && cells0.length >= 3 && /^[—–-]$/.test(cells0[cells0.length - 2]) && q[q.length - 1] != null){ tot = q.pop(); q.pop(); }
        const add = a => a.reduce((t, v) => t + (v || 0), 0);
        if (tot == null && q.length >= 5 && q[q.length - 1] != null && q[q.length - 1] === add(q.slice(0, -1))) tot = q.pop();
        // Still being played: no total, fewer than four quarters, none marked X (an X is a quarter that won't be).
        (out.going = out.going || []).push(tot == null && q.length < 4 && !q.includes(null) ? q.length : 0);
        // Each overtime keeps its own column, however many there were: "10 10 0 7 0 6 0 6 0 — 39".
        let name = ls[1].replace(/[\s:,.—–-]+$/, '');
        // "isenhower": a school we don't have that is one slip from one we do is that one.
        if (typeof knownSchool === 'function' && !knownSchool(name)){ const near = similarSchools(name, 2); if (near.length === 1) name = near[0]; }
        const s = out.names.length ? 'H' : 'A', sum = add(q);
        out.names.push(name); out.lines[s] = q; out.total[s] = tot ?? sum;
        if (tot != null && q.length && tot !== sum) out.warn.push(`${name}’s quarters add up to ${sum}, but the total says ${tot}. Using ${tot}.`);
        sec = null; continue;
      }
    }
    // "1st Quarter" as a heading, or in front of the play itself: "1st Quarter: McPherson: Becker 2 run (Hoover kick)".
    const qh = l.match(QTR);
    if (qh){
      const rest = l.slice(qh[0].length).replace(/^\s*[:—–.-]\s*/, '').trim();
      // An overtime with no number: the first one, or the next one when it's a heading of its own under another.
      const otn = qh[6] && (+(qh[4] || qh[7]) || OTN[String(qh[5] || '').toLowerCase()]);
      curQ = qh[6] ? (otn ? 4 + otn : !rest && curQ >= 5 ? curQ + 1 : 5) : qh[2] || qh[3] ? +(qh[2] || qh[3]) : QN[qh[1].toLowerCase()]; sec = null;
      if (!rest) continue;
      l = rest;
    }
    // A team's name alone on a line: the stat lines under it are that team's ("McPherson", then "Rushing: Becker 8-81 …").
    if (out.names.length === 2 && !/\d/.test(l) && l.length <= 40){
      const own = sideOf(l.replace(/[:—–.-]+$/, '').trim());
      if (own){ teamAbove = own; sec = null; continue; }
    }
    // "10:02 RH – Nick Jones 17 run (…)": the clock in front of the team. Moved to the end, where it is usually written.
    const lead = out.names.length === 2 && l.match(/^\(?(\d{0,2}:\d{2})\)?\s+([A-Za-z].*)$/);
    if (lead) l = `${lead[2]} ${lead[1].startsWith(':') ? '0' + lead[1] : lead[1]}`;
    const sc = out.names.length === 2 && (l.match(/^([A-Za-z][A-Za-z.'& ]{0,24}?)\s*[—–:-]\s+(.+)$/)
      // "A Quinn 55-yd. run (Vega kick) 9:09", under a quarter: a team's short name, then the play
      || (curQ && /\b(run|pass|field goal|fg|return|safety|fumble|interception|recovery|kick|punt)\b/i.test(l) && l.match(/^([A-Za-z][A-Za-z.'&]{0,12})\s+([A-Z].+)$/)));
    const side = sc && sideOf(sc[1]);
    if (side){
      const t = pullTime(sc[2]);
      out.scoring.push({side, label:sc[1].trim(), desc:t.desc, time:t.time, q:curQ, ...scoreLine(t.desc)});
      sec = null; continue;
    }
    if (sec) sec.body += ' ' + l;
  }
  if (out.names.length < 2){
    out.error = 'Couldn’t find the line score: each team’s name, its quarter scores and the total, like “Andover 7 7 8 10 — 32”.';
    return out;
  }
  // Both teams' lines say the game is still going: how many quarters are in (2 is halftime).
  out.stage = out.going && out.going[0] && out.going[1] ? Math.max(out.going[0], out.going[1]) : 0;

  // Full names from the scoring summary, so "Vega" in the stat lines reads as "Pete Vega". A "first name"
  // that is some other player's last name ("from Quinn Vega kick", with a "(" missing) isn't one.
  const full = {A:{}, H:{}};
  out.scoring.forEach(e => (e.desc.match(/\b[A-Z][a-zA-Z'’.-]+(?: [A-Z][a-zA-Z'’.-]+)+/g) || []).forEach(n => {
    const m = full[e.side], k = lastName(n); (m[k] = m[k] || {})[n] = (m[k][n] || 0) + 1; }));
  ['A', 'H'].forEach(s => Object.values(full[s]).forEach(opts => Object.keys(opts).forEach(n => {
    if (full[s][n.split(' ')[0].toLowerCase()]) delete opts[n]; })));
  const display = (s, raw) => {
    const opts = full[s][lastName(raw)];
    if (raw.includes(' ') || !opts || !Object.keys(opts).length) return raw;
    return Object.entries(opts).sort((a, b) => b[1] - a[1])[0][0];
  };
  // A player by name. Full names stay apart ("Mason Rush", "Brody Rush"); a bare last name ("Vega") joins the one
  // player with that last name; and a full name takes over a bare one met earlier.
  const player = (s, raw) => {
    raw = raw.trim();
    if (/^team$/i.test(raw)) return out.pl[s].team || (out.pl[s].team = {});
    const name = display(s, raw), k = lastName(name), keys = Object.keys(out.pl[s]).filter(n => n !== 'team');
    const exact = keys.find(n => n.toLowerCase() === name.toLowerCase()), same = keys.filter(n => lastName(n) === k);
    if (exact) return out.pl[s][exact];
    if (!name.includes(' ')) return same.length === 1 ? out.pl[s][same[0]] : (out.pl[s][name] = {});
    const bare = same.find(n => !n.includes(' '));
    if (bare){ out.pl[s][name] = out.pl[s][bare]; delete out.pl[s][bare]; return out.pl[s][name]; }
    return (out.pl[s][name] = {});
  };
  // Kickers go by last name, sometimes with a stray word ("from Quinn Vega kick)"): the one player with that last name.
  const kicker = (s, raw) => {
    const k = lastName(raw), same = Object.keys(out.pl[s]).filter(n => n !== 'team' && lastName(n) === k);
    return same.length === 1 ? out.pl[s][same[0]] : player(s, raw);
  };
  const add = (o, k, v) => { o[k] = (o[k] || 0) + v; };
  // A name with no team on it: whichever side already knows him — from a stat line, or from the scoring
  // summary, where a kicker turns up as "(McFadden kick)". Only when exactly one side does.
  function whoseName(raw){
    const k = lastName(raw), re = new RegExp(`\\b${escRe(String(raw).trim())}\\b`, 'i');
    const sides = ['A', 'H'].filter(s =>
      Object.keys(out.pl[s]).some(n => lastName(n) === k)
      || out.scoring.some(e => e.side === s && re.test(e.desc)));
    return sides.length === 1 ? sides[0] : null;
  }
  // Numbers in "14-94", "3--5", "2-(-33)" or "1-(4)"; a number in parentheses is a loss.
  const nums = s => [...s.replace(/(\d)\s*-\s*-(\d+)/g, '$1-(-$2)').matchAll(/\((-?\d+)\)|(\d+)/g)].map(m => m[1] != null ? -Math.abs(+m[1]) : +m[2]);
  const tds = rest => { const m = rest.match(/(\d+)?\s*TDs?\b/i); return m ? +(m[1] || 1) : 0; };
  // A section's body, split at each team's name: "Andover — …. Hutchinson — …".
  const splitTeams = body => {
    // One-letter labels ("W", "C") mark scoring plays but are too short to split a stat line on.
    const alts = [...new Set([...namesOf(0), ...namesOf(1), ...out.scoring.map(e => e.label)])].filter(a => a && a.length > 1).sort((a, b) => b.length - a.length);
    // A heading on its own line leaves the body starting with a space, so the first team's name sits at ^\s*.
    const re = new RegExp(`(?:^\\s*|[.;:)]\\s*)(${alts.map(escRe).join('|')})\\s*(?:[—–:,]|\\s-)\\s*`, 'gi'), hits = [...body.matchAll(re)];
    // A name this list doesn't know ("Ark City," before the school list has come in, or a nickname nobody added)
    // after a sentence ends and ahead of a player's name, in a line that names the other team: that's this team.
    const known = new Set(hits.map(h => sideOf(h[1])).filter(Boolean));
    if (known.size === 1){
      const un = /[.;]\s*([A-Z][A-Za-z.'&-]*(?:\s+[A-Z][A-Za-z.'&-]*){0,3})\s*(?:[—–:,]|\s-)\s*(?=[A-Z][A-Za-z'.-]*\s+[A-Z])/g;
      for (const h of body.matchAll(un)) if (!hits.some(x => Math.abs(x.index - h.index) < 3) && !sideOf(h[1])) hits.push(Object.assign(h, {other:true}));
      hits.sort((x, y) => x.index - y.index);
    }
    const mine = [...known][0], them = mine === 'A' ? 'H' : 'A';
    return hits.map((h, i) => [h.other ? them : sideOf(h[1]), body.slice(h.index + h[0].length, i + 1 < hits.length ? hits[i + 1].index : undefined)]).filter(x => x[0]);
  };
  // No scoring summary at all: the stat lines are the only place touchdowns can come from.
  const noSummary = !out.scoring.some(e => e.how === 'TD');
  // A section with no team names in it belongs to the team named on the line above it, if there was one.
  const teamsOf = sc => {
    if (sc.parts) return ['A', 'H'].filter(s => sc.parts[s].length).map(s => [s, sc.parts[s].join('; ')]);
    const t = splitTeams(sc.body); return t.length ? t : sc.side ? [[sc.side, sc.body]] : [];
  };
  const kicked = new Set(), missed = new Set();   // kickers a section has already counted
  for (const sc of sections){
    const K = sc.kind.toUpperCase();
    const kind = /^RUSH/.test(K) ? 'rush' : /^PASS/.test(K) ? 'pass' : /^REC/.test(K) ? 'rec'
      : /^PUNT RET/.test(K) ? 'pret' : /^KICK(OFF)? RET/.test(K) ? 'kret'
      : /^MISSED|^BLOCKED KICKS|^FIELD GOAL ATTEMPTS/.test(K) ? 'miss'
      : /^FUMBLE/.test(K) ? 'fum' : /^DEF|^TACKL|^SACK/.test(K) ? 'def' : /^KICKING|^FIELD GOAL/.test(K) ? 'kick'
      : /^PUNTING/.test(K) ? 'punt' : /^INTERCEPT/.test(K) ? 'int' : /^TEAM/.test(K) ? 'team' : '';
    if (!kind){ out.warn.push(`${sc.kind[0]}${sc.kind.slice(1).toLowerCase()} lines aren’t read yet, so they’re left out.`); continue; }
    // "Mulvane — 333 total yards, 62 plays, 243 rushing, 90 passing, 17 first downs, 2-10 penalties"
    if (kind === 'team'){
      for (const [s, part] of teamsOf(sc)){
        // The full block a game book prints, one phrase to a semicolon:
        // "First downs 14, rushing 6, passing 6, penalty 2; third downs 4-11; rushing 34-141; passing 15-29-1;
        //  sacks-yards lost 3-14; punts 4-27.5; penalties 9-73; time of possession 25:03."
        const T = out.team[s], put = (k, v) => { if (v != null && !Number.isNaN(v)) T[k] = v; };
        part.split(/;/).map(x => x.trim()).filter(Boolean).forEach(chunk => {
          const n = re => { const m = chunk.match(re); return m ? m.slice(1).map(v => v == null ? null : +v) : null; };
          let m;
          if ((m = n(/first downs?\s+(\d+)/i))){
            put('fd', m[0]);
            const sub2 = (re, k) => { const x = chunk.match(re); if (x) put(k, +x[1]); };
            sub2(/rushing\s+(\d+)/i, 'fdR'); sub2(/passing\s+(\d+)/i, 'fdP'); sub2(/penalt(?:y|ies)\s+(\d+)/i, 'fdX');
            return;
          }
          if ((m = n(/(?:third|3rd)[\s-]*downs?\D+(\d+)\D+(\d+)/i))){ put('d3m', m[0]); put('d3a', m[1]); return; }
          if ((m = n(/(?:fourth|4th)[\s-]*downs?\D+(\d+)\D+(\d+)/i))){ put('d4m', m[0]); put('d4a', m[1]); return; }
          if ((m = n(/rushing\s+(\d+)\s*-\s*(-?\d+)/i))){ put('rushN', m[0]); put('rushY', m[1]); return; }
          if ((m = n(/passing\s+(\d+)\s*-\s*(\d+)\s*-\s*(\d+)/i))){ put('passC', m[0]); put('passA', m[1]); put('passInt', m[2]); return; }
          if ((m = n(/passing\s+(-?\d+)\s*$/i)) || (m = n(/passing yards\s+(-?\d+)/i))){ put('passY', m[0]); return; }
          if ((m = n(/sacks?\b[^\d]*(\d+)\s*-\s*(\d+)/i))){ put('sk', m[0]); put('skY', m[1]); return; }
          if ((m = n(/interception returns?\s+(\d+)\s*-\s*(-?\d+)/i))){ put('intN', m[0]); put('intY', m[1]); return; }
          if ((m = n(/fumbles?\s*-\s*lost\s+(\d+)\s*-\s*(\d+)/i))){ put('fum', m[0]); put('fumL', m[1]); return; }
          if ((m = n(/kickoff yards\s+(\d+)\s*-\s*(-?\d+)/i))){ put('koN', m[0]); put('koY', m[1]); return; }
          if ((m = n(/punt yards\s+(\d+)\s*-\s*(-?\d+)/i))){ put('pnt', m[0]); put('pntY', m[1]); return; }
          if ((m = n(/kickoffs?\b[^\d]*(\d+)\s*-\s*(\d+)/i)) && !/return/i.test(chunk)){ put('koN', m[0]); put('koTB', m[1]); return; }
          if ((m = n(/kickoff returns?\s+(\d+)\s*-\s*(-?\d+)/i))){ put('krN', m[0]); put('krY', m[1]); return; }
          if ((m = n(/punt returns?\s+(\d+)\s*-\s*(-?\d+)/i))){ put('prN', m[0]); put('prY', m[1]); return; }
          if ((m = chunk.match(/punts\s+(\d+)\s*-\s*([\d.]+)/i))){ put('pnt', +m[1]); put('pntY', Math.round(+m[1] * +m[2])); return; }
          if ((m = n(/penalt(?:ies|y)(?:[\s-]*(?:yards|yds))?\s+(\d+)\s*-\s*(\d+)/i))){ put('pen', m[0]); put('penY', m[1]); return; }
          if ((m = chunk.match(/time of possession\D*(\d{1,2}):(\d{2})/i))){ put('top', +m[1] * 60 + +m[2]); return; }
          if ((m = n(/(\d+)\s*(?:total\s*)?plays\b/i))) put('plays', m[0]);
        });
        const one = re => { const m = part.match(re); return m ? +m[1] : null; };
        const set = (k, v) => { if (v != null && T[k] == null) out.team[s][k] = v; };
        set('plays', one(/(\d+)\s*(?:total\s*)?plays\b/i));
        set('rushY', one(/(\d+)\s*(?:yards\s*)?rushing\b/i) ?? one(/rushing[^\d]{0,12}(\d+)/i));
        set('passY', one(/(\d+)\s*(?:yards\s*)?passing\b/i) ?? one(/passing[^\d]{0,12}(\d+)/i));
        set('fd', one(/(\d+)\s*first downs\b/i));
        const pen = part.match(/(\d+)\s*-\s*(\d+)\s*penalt/i);
        if (pen){ out.team[s].pen = +pen[1]; out.team[s].penY = +pen[2]; }
      }
      continue;
    }
    // "MISSED FIELD GOALS: Newton — Oswald 39 (blocked), 45." Each distance is an attempt and no make;
    // a blocker who is named gets the block.
    if (kind === 'miss'){
      const teamed = teamsOf(sc);
      // Often written with no team and no distance at all — "Missed field goals: McFadden".
      for (const [s0, part] of (teamed.length ? teamed : [[null, sc.body]])){
        part.split(/;\s*|,\s*(?=[A-Za-z])|\.\s+/).map(x => x.trim().replace(/\.$/, '')).filter(Boolean).forEach(item => {
          // "McFadden 39", "McFadden, 36", "McFadden – 36 (blocked)": a name, then however it is separated
          // from the distances, if there are any.
          if (/^(none|n\/?a|no(?:ne)? missed)$/i.test(item.replace(/[—–-]+/g, '').trim())) return;   // "Missed field goals — None."
          const m = item.match(/^([A-Za-z][A-Za-z.'’ -]*?)\s*[,;:–—-]?\s*(\d[\s\S]*)?$/);
          if (!m || !m[1].trim()) return;
          const who = m[1].trim(), s = s0 || whoseName(who);
          if (!s){ out.warn.push(`Couldn’t tell which team ${who} kicks for, so that missed kick was left out. Put the team in front of it.`); return; }
          const p = kicker(s, who), dist = ((m[2] || '').match(/\d+/g) || []).map(Number);
          missed.add(s + '|' + lastName(who));
          (dist.length ? dist : [0]).forEach(() => add(p, 'fga', 1));
          const by = item.match(/blocked\s+by\s+([A-Za-z][A-Za-z.'’ -]*)/i);
          if (by) add(player(s === 'A' ? 'H' : 'A', by[1]), 'bk', 1);
        });
      }
      continue;
    }
    // Columns follow the heading when it names them — "(cmp-att-yds-td-int)", "(punts-yards-average-I20)".
    const named = ((sc.head.match(/\(([^)]*)\)/) || [])[1] || '').toLowerCase().split(/[-–,]/).map(x => x.trim()).filter(Boolean);
    const order = kind === 'pass' ? named
      : KIND_COLS[kind] ? (named.map(w => COL_WORDS[w] || w).filter(w => w) .length ? named.map(w => COL_WORDS[w] || w) : KIND_COLS[kind].order)
      : null;
    const one = kind === 'fum' || (order && order.length === 1);   // a column of one number: "Brown 1, Smith 2"
    for (const [s, part] of teamsOf(sc)){
      // Players are split by semicolons, or by commas when the next thing is another player ("Chattam 16-133, Bergeson
      // 10-124"); a comma before "TD" or "3 TD" stays with its player.
      part.split(/;\s*|\.\s+(?=totals?\b)/i).flatMap(x => x.split(one ? /,\s*(?=[A-Za-z])/ : /,\s*(?=[A-Za-z][A-Za-z.'’ -]*\s\(?-?\d+\)?\s*-\s*\(?-?\d)/))
        .map(x => x.trim().replace(/\.$/, '')).filter(Boolean).forEach(item => {
        // In a one-number list a name with no number is one: "Fumble recoveries: Brown, Smith".
        if (one && kind !== 'fum' && !/\d/.test(item)) item += ' 1';
        const tot = item.match(/^totals?:?\s*(.*)$/i);
        if (tot){ const v = nums(tot[1]); if (kind === 'rush' && v.length >= 2) Object.assign(out.team[s], {rushN:v[0], rushY:v[1]}); return; }
        // A fumbles line can be one number ("Conrad 1"); every other kind has at least two ("Becker 8-81").
        const m = item.match(one ? /^(.+?)\s+(\(?-?\d+\)?(?:\s*-\s*\(?-?\d+\)?)*)(.*)$/ : /^(.+?)\s+(\(?-?\d+\)?(?:\s*-\s*\(?-?\d+\)?)+)(.*)$/);
        if (!m) return;
        const v = nums(m[2]);
        // Passing yards written after a space: "Telles 16-24-0 354" is cmp-att-int and then the yards.
        let rest = m[3];
        if (kind === 'pass'){ const y = rest.match(/^\s+(-?\d+)\b(?!\s*(?:td|tds|int|ints)\b)/i) || rest.match(/^\s*,\s*(-?\d+)\s*(?:yards|yds|yd)\b\.?/i); if (y){ v.push(+y[1]); rest = rest.slice(y[0].length); } }
        const p = player(s, m[1]), td = tds(rest);
        // Rushing and receiving: the number and the yards. With no scoring summary to take touchdowns from, a third
        // number is touchdowns — "4-101-3" is four carries or catches for 101 yards and three scores (Chuck,
        // 2026-10-08). A box with a summary reads as it always has: its touchdowns come from the summary.
        if (kind === 'rush' || kind === 'rec'){
          const RC = {att:'n', atts:'n', car:'n', carries:'n', rushes:'n', no:'n', rec:'n', recs:'n', receptions:'n', catches:'n',
            yds:'y', yards:'y', yd:'y', yard:'y', td:'td', tds:'td', lng:'lng', long:'lng', lg:'lng'};
          const cols = named.length ? named.map(w => RC[w] || w) : noSummary ? ['n', 'y', 'td'] : ['n', 'y'], f = {};
          cols.forEach((c, i) => { if (v[i] != null) f[c] = v[i]; });
          // No more touchdowns than carries or catches: "1-(1-2)" is a typo, not two scores.
          if (f.td != null && (f.td < 0 || f.td > Math.max(f.n || 0, 0))) delete f.td;
          const [n, y, t, lg] = kind === 'rush' ? ['ru', 'ry', 'rtd', 'rlg'] : ['re', 'rey', 'retd', 'relg'];
          add(p, n, f.n || 0); add(p, y, f.y || 0); add(p, t, td || f.td || 0);
          if (f.lng != null) p[lg] = Math.max(+p[lg] || 0, f.lng);
        }
        if (kind === 'pass'){
          const f = {}; (order.length ? order : passOrder(v)).forEach((k, i) => { f[k] = v[i] || 0; });
          add(p, 'pc', f.cmp || f.c || 0); add(p, 'pa', f.att || f.a || 0); add(p, 'py', f.yds || f.y || 0); add(p, 'ptd', f.td || 0); add(p, 'pint', f.int || f.i || 0);
        }
        if (KIND_COLS[kind]){
          const {keys} = KIND_COLS[kind], f = {};
          // A kicking line that says what its numbers are — "Hoover 6-7 XP", "Oswald 1-2 FG, 4-4 PAT" — is read by
          // those words; one that doesn't goes by the columns.
          const said = kind === 'kick' ? [...item.matchAll(/(\d+)\s*-\s*(\d+)\s*(xp|pat|extra points?|fg|field goals?)\b/gi)] : [];
          if (said.length) said.forEach(([, made, tried, w]) => { const fg = /^f/i.test(w); f[fg ? 'fg' : 'xp'] = +made; f[fg ? 'fga' : 'xpa'] = +tried; });
          else order.forEach((c, i) => { if (c && v[i] != null) f[c] = v[i]; });
          // "Fumbles lost: El Dorado — Conrad 1": each one he lost is one he fumbled.
          if (kind === 'fum' && /^\s*lost\b/i.test(sc.body)){ f.lost = v[0] || 0; f.fum = Math.max(f.lost, 0); delete f.rec; }
          // Tackles are printed as total-solo-assists; the book keeps solo and assists and adds them back up.
          if (kind === 'def'){
            if (f.tk == null && f.tot != null) f.tk = f.ast != null ? Math.max(0, f.tot - f.ast) : f.tot;
            if (f.ast == null && f.tot != null && f.tk != null && f.tot > f.tk) f.ast = f.tot - f.tk;
          }
          Object.entries(f).forEach(([c, n]) => { const k = keys[c]; if (k && n) add(p, k, n); });
          if (kind === 'kick') kicked.add(s + '|' + lastName(m[1]));
          // An extra point made is an extra point tried, unless the paper counted the tries itself.
          if (kind === 'kick' && f.xp && f.xpa == null) add(p, 'xpa', f.xp);
        }
      });
    }
  }
  // Stat lines that don't mark touchdowns get them from the scoring summary, written either way round: "Bergeson 48 run",
  // "Cosby 17 pass from Wilbur", "1 yd run Carter Green", "26 yd pass Kane Ast to Ryan Stiner". Whatever the stat lines
  // do mark ("Quinn 14-92, TD", or a TD column in the passing line) is left as it is.
  const YD = String.raw`\d+\s*(?:-?\s*(?:yd|yard)s?\.?)?`;
  const RUN = [new RegExp(String.raw`^(.+?)\s+${YD}\s+run\b`, 'i'), new RegExp(String.raw`^${YD}\s+run\s+(?:by\s+)?(.+)$`, 'i')];
  const PASS = [[new RegExp(String.raw`^(.+?)\s+${YD}\s+pass\s+from\s+(.+)$`, 'i'), 1, 2],        // receiver, passer
                [new RegExp(String.raw`^${YD}\s+pass\s+(?:from\s+)?(.+?)\s+to\s+(.+)$`, 'i'), 2, 1]];  // passer, receiver
  const RETS = String.raw`(?:fumble|interception|int|kickoff|kick|punt|blocked\s+(?:punt|kick|field\s+goal|fg))`;
  const RET = [new RegExp(String.raw`^(.+?)\s+${YD}\s+${RETS}\s+return\b`, 'i'), new RegExp(String.raw`^${YD}\s+${RETS}\s+return\s+(?:by\s+)?(.+)$`, 'i')];
  ['A', 'H'].forEach(s => {
    const has = k => Object.values(out.pl[s]).some(p => p[k]), noR = !has('rtd'), noRe = !has('retd'), noP = !has('ptd');
    out.scoring.filter(e => e.side === s && e.how === 'TD').map(e => e.desc.split('(')[0].trim()).forEach(d => {
      const r = RUN.map(re => d.match(re)).find(Boolean);
      if (r){ if (noR) add(player(s, r[1]), 'rtd', 1); return; }
      for (const [re, ri, qi] of PASS){
        const m = d.match(re);
        if (m){ if (noRe) add(player(s, m[ri]), 'retd', 1); if (noP) add(player(s, m[qi]), 'ptd', 1); return; }
      }
      // Return touchdowns ("Higgins 4 fumble return", "22 yd punt return Smith"); no stat line carries these.
      const t = RET.map(re => d.match(re)).find(Boolean);
      if (t) add(player(s, t[1]), 'rettd', 1);
    });
  });
  // Kickers, from the scoring summary: "Vega 29 FG", "(Pete Vega kick)". A kicking section counted those men
  // already, so they are left alone; a missed-kicks section only counted what didn't go through.
  const counted = (s, raw) => kicked.has(s + '|' + lastName(raw));
  out.scoring.forEach(e => {
    if (e.how === 'FG'){
      // "Vega 29 FG" or "29 yd FG Vega"
      const m = e.desc.match(/^(.+?)\s+(\d+)\s*(?:-?\s*(?:yd|yard)s?\.?)?\s*(?:FG|field goal)/i);
      const m2 = e.desc.match(/^(\d+)\s*(?:-?\s*(?:yd|yard)s?\.?)?\s*(?:FG|field goal)\s+(?:by\s+)?([A-Z][^(]*?)\s*(?:\(|$)/i);
      const who = m && !/^\d+$/.test(m[1]) ? [m[1], m[2]] : m2 ? [m2[2], m2[1]] : null;
      if (who && !counted(e.side, who[0])){ const p = kicker(e.side, who[0]); add(p, 'fga', 1); add(p, 'fgm', 1); p.fglg = Math.max(p.fglg || 0, +who[1]); }
    }
    if (e.how === 'TD'){
      const i = e.desc.lastIndexOf('('), km = (i >= 0 ? e.desc.slice(i + 1) : e.desc).match(/([A-Z][\w'’.-]*(?: [A-Z][\w'’.-]*)?)\s+kick\b(.*)$/);
      if (km && !counted(e.side, km[1])){ const p = kicker(e.side, km[1]); add(p, 'xpa', 1); if (!/fail|no good|miss|block/i.test(km[2])) add(p, 'xpm', 1); }
      // A good two-point try goes to whoever scored it: "(Ecot pass from Meeker)", "(Ast pass to Green)", "(Carter Green run)".
      if (e.pts === 8){
        const j = e.desc.lastIndexOf('('), t = j >= 0 ? e.desc.slice(j + 1).replace(/\)\s*$/, '').trim() : '';
        const m2 = t.match(/^(.+?)\s+pass\s+from\b/i) || t.match(/\bto\s+(.+)$/i) || t.match(/^(.+?)\s+(?:run|rush)\b/i);
        if (m2) add(player(e.side, m2[1]), 'two', 1);
      }
    }
  });
  ['A', 'H'].forEach(s => {
    const t = out.team[s], ps = Object.values(out.pl[s]), sum = k => ps.reduce((a, p) => a + (p[k] || 0), 0);
    if (t.rushN == null){ t.rushN = sum('ru'); t.rushY = sum('ry'); }
    // Fumbles and fumbles lost, from the players' lines when the team block didn't give them.
    if (t.fum == null && sum('fum')) t.fum = sum('fum');
    if (t.fumL == null && sum('fuml')) t.fumL = sum('fuml');
    // Only where the paste's own team block didn't say: a game book's totals beat adding the players up.
    [['passC', 'pc'], ['passA', 'pa'], ['passY', 'py'], ['passTD', 'ptd'], ['passInt', 'pint']]
      .forEach(([k, pk]) => { if (t[k] == null) t[k] = sum(pk); });
  });
  // Quarters for the scoring plays, when the summary has no quarter headings: each team's running score
  // against its line score, quarter by quarter.
  // Plays above the first quarter heading ("Second quarter" with no "First quarter" over the plays before it) are in
  // the quarter before that heading.
  const firstQ = out.scoring.find(e => e.q);
  if (firstQ){ const before = Math.max(1, firstQ.q - 1); for (const e of out.scoring){ if (e.q) break; e.q = before; } }
  if (!out.scoring.some(e => e.q)){
    const nq = Math.max(out.lines.A.length, out.lines.H.length), run = {A:0, H:0}, thru = (s, i) => out.lines[s].slice(0, i + 1).reduce((a, b) => a + (b || 0), 0);
    let q = 0;
    out.scoring.forEach(e => { run[e.side] += e.pts; while (q < nq - 1 && thru(e.side, q) < run[e.side]) q++; e.q = q + 1; });
  }
  // Every overtime under one "OT" heading, with a line-score column for each: split them the same way, from the
  // regulation totals on.
  const ncol = Math.max(out.lines.A.length, out.lines.H.length), ots = out.scoring.filter(e => e.q >= 5);
  if (ncol > 5 && ots.length && ots.every(e => e.q === 5)){
    const thru = (s, i) => out.lines[s].slice(0, i + 1).reduce((a, b) => a + (b || 0), 0), run = {A:thru('A', 3), H:thru('H', 3)};
    let q = 4;
    ots.forEach(e => { run[e.side] += e.pts; while (q < ncol - 1 && thru(e.side, q) < run[e.side]) q++; e.q = q + 1; });
  }
  ['A', 'H'].forEach((s, i) => {
    const pts = out.scoring.filter(e => e.side === s).reduce((a, e) => a + e.pts, 0);
    if (out.scoring.length && pts !== out.total[s]) out.warn.push(`The scoring plays add up to ${pts} for ${out.names[i]}, but the line score says ${out.total[s]}. The line score is what counts.`);
  });
  out.ok = true;
  return out;
}
// The scoreboard entry a pasted box score belongs to when it wasn't opened from one: a scheduled game or quick
// score between the same two schools, in the week of the game date (or the only such game there is).
const samePair = (p, x) => !!x.teams && ((sameSchool(p.names[0], x.teams.A.name) && sameSchool(p.names[1], x.teams.H.name))
  || (sameSchool(p.names[0], x.teams.H.name) && sameSchool(p.names[1], x.teams.A.name)));
const weekOfDate = date => /^\d{4}-\d\d-\d\d$/.test(date || '') ? weekKey(fromYmd(date).getTime()) : null;
function boxMatch(p, date){
  if (!p.ok) return null;
  const all = Object.values(qsLib()).filter(x => !x.deleted && samePair(p, x)), wk = weekOfDate(date);
  return all.find(x => gameWeek(x) === wk) || (all.length === 1 ? all[0] : null);
}
// A box score this device already has for the same two schools that week: pasting again updates it.
function boxPrior(p, date){
  if (!p.ok) return null;
  const wk = weekOfDate(date);
  return Object.values(db.games).find(y => y.box && samePair(p, y) && gameWeek(y) === wk) || null;
}
function swapBox(p){
  const sw = o => { const a = o.A; o.A = o.H; o.H = a; };
  [p.lines, p.total, p.pl, p.team].forEach(sw); p.names.reverse();
  p.scoring.forEach(e => { e.side = e.side === 'A' ? 'H' : 'A'; });
}

// A saved box score is read again from its pasted text each time it's shown, so a fix to the reader reaches games
// already saved, for everyone. The game's own team order wins over the paper's.
const boxCache = new Map();
function boxData(game){
  const b = game.box, T = game.teams;
  if (!b.src || !T) return b;
  const key = `${T.A.name}|${T.H.name}|${b.src}`;
  if (!boxCache.has(key)){
    const p = parseBox(b.src);
    if (p.ok && !sameSchool(p.names[0], T.A.name) && sameSchool(p.names[0], T.H.name) && sameSchool(p.names[1], T.A.name)) swapBox(p);
    boxCache.set(key, p.ok ? {lines:p.lines, total:p.total, scoring:p.scoring, pl:p.pl, team:p.team, stage:p.stage} : b);
  }
  return boxCache.get(key);
}
// The replay's totals for a box-score game (called from replay).
function boxInto(game, st, S, scoring){
  const b = boxData(game);
  // The paste didn't read as a box score (or hasn't been re-read yet): leave the game empty rather than throw.
  if (!b || !b.lines || !b.lines.A || !b.lines.H) return;
  ['A', 'H'].forEach(s => {
    const q = b.lines[s] || [];
    // A quarter the paste marked X (or left off) stays null, so the line score shows an X rather than a 0.
    // However many columns the paste had, they all come through — four quarters and an overtime apiece.
    const cols = Math.max(5, q.length, (b.lines[s === 'A' ? 'H' : 'A'] || []).length);
    st.lines[s] = Array.from({length:cols}, (_, i) => i < q.length ? (q[i] == null ? null : +q[i] || 0) : null);
    st.score[s] = b.total && b.total[s] != null ? +b.total[s] : st.lines[s].reduce((a, v) => a + (v || 0), 0);
    Object.assign(S.team[s], b.team[s] || {});
    S.pl[s] = {};
    // Longest gains and sacks aren't in a box score: blank, not zero.
    Object.entries(b.pl[s] || {}).forEach(([k, p]) => { S.pl[s][k] = Object.assign(zeros(PL_KEYS), {plg:'', rlg:'', relg:'', psk:''}, p, {n:boxFull(game, s, k)}); });
  });
  // A box score only lists the quarters that were played, so a mercy-shortened game shows an X for the rest —
  // whether the paste stopped short or spelled the unplayed quarters out as X.
  // Count only the columns that carry a figure: a trailing X (or a blank OT slot) must not read as overtime.
  const played = ['A', 'H'].reduce((n, s) => st.lines[s].reduce((m, v, i) => v != null && i + 1 > m ? i + 1 : m, n), 0);
  if (b.stage){
    // Posted mid-game (no total, the quarters so far): not final. The quarters to come are blank, not X, and the
    // board says Halftime or End of 1st/3rd (summary, in 13-scores.js).
    ['A', 'H'].forEach(s => { st.lines[s] = st.lines[s].map(v => v || 0); });
    Object.assign(st, {final:false, phase:'kick', q:b.stage, boxStage:b.stage, typed:false, drive:null});
  } else Object.assign(st, {final:true, phase:'final', q:played > 4 ? 5 : 4, qPlayed:Math.min(played, 5), typed:true, drive:null});
  const run = {A:0, H:0};
  (b.scoring || []).forEach(e => {
    run[e.side] += e.pts || 0;
    // The time the paste gave for that score, so a box-score game reads like a tracked one.
    const c = e.time ? parseClock(e.time) : null;
    scoring.push({q:e.q || 4, clk:c == null ? null : c, side:e.side, how:e.how, desc:boxFullDesc(game, b, e.desc), A:run.A, H:run.H, i:-1});
  });
}
// A last name in a pasted box score ("Vega") shows as the one player on that school's roster it can be ("Pete Vega"),
// the same rule the season stats use (fullNameOf). Chuck, 2026-10-19: "I thought last names would autopopulate with
// first names." The paste itself is kept as typed; only what is shown changes.
function boxFull(game, s, k){
  if (typeof fullNameOf !== 'function' || !game.teams || !game.teams[s]) return k;
  loadRosterNames();
  return fullNameOf(game.teams[s].name, k) || k;
}
function boxFullDesc(game, b, desc){
  let d = String(desc || '');
  ['A', 'H'].forEach(s => Object.keys(b.pl[s] || {}).forEach(k => {
    const f = boxFull(game, s, k);
    if (f === k || /\s/.test(k)) return;
    d = d.replace(new RegExp(`(^|[^A-Za-z'’.-])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z'’])`, 'g'), (m, pre, at, all) =>
      all.slice(Math.max(0, at - 20), at + pre.length).match(/[A-Z][a-z]+\s$/) ? m : pre + f);
  }));
  return d;
}

/* ---------- a gamecast whose player stats come from a pasted box score ----------
   The stream cut off before the end (Chuck, 2026-10-13): the plays keep the score, the drives and the play-by-play,
   and a box score pasted on top supplies every player's line and whatever team totals it prints. */
const statBoxCache = new Map();
function statBoxData(game){
  const b = game.statBox, T = game.teams;
  if (!b || !b.src || !T) return null;
  const key = `${T.A.name}|${T.H.name}|${b.src}`;
  if (!statBoxCache.has(key)){
    const p = parseBox(b.src);
    if (p.ok && !sameSchool(p.names[0], T.A.name) && sameSchool(p.names[0], T.H.name) && sameSchool(p.names[1], T.A.name)) swapBox(p);
    statBoxCache.set(key, p.ok ? p : null);
  }
  return statBoxCache.get(key);
}
function statBoxInto(game, S){
  const b = statBoxData(game); if (!b) return;
  ['A', 'H'].forEach(s => {
    S.pl[s] = {};
    Object.entries(b.pl[s] || {}).forEach(([k, p]) => { S.pl[s][k] = Object.assign(zeros(PL_KEYS), {plg:'', rlg:'', relg:'', psk:''}, p, {n:k}); });
    Object.assign(S.team[s], b.team[s] || {});
  });
}
function statBoxPreview(src){
  if (!String(src).trim()) return '<p class="hint" style="margin:0">Paste the whole box score, line score first.</p>';
  const p = parseBox(src);
  if (!p.ok) return `<p class="hint bx-warn" style="margin:0">${esc(p.error)}</p>`;
  const n = ['A', 'H'].reduce((a, s) => a + Object.keys(p.pl[s]).filter(k => k !== 'team').length, 0);
  const tracked = R && R.st ? `${esc(ab('A'))} ${R.st.score.A}, ${esc(ab('H'))} ${R.st.score.H}` : '';
  return `<div class="bx-sum"><b>${esc(p.names[0])} ${p.total.A}, ${esc(p.names[1])} ${p.total.H}</b>
    <div class="muted">${n} players with stats${tracked ? ` · the score stays as tracked: ${tracked}` : ''}</div></div>
    ${p.warn.map(w => `<p class="hint bx-warn">${esc(w)}</p>`).join('')}`;
}
function dlgStatBox(){
  const src = (g && g.statBox && g.statBox.src) || '';
  return `${dlgHead('Player stats from a box score')}<div class="dlg-bd">
    <p class="hint" style="margin:0">The play-by-play, drives and score stay as tracked. This box score replaces every player's stats, and the team totals it lists.</p>
    <div class="fld"><label class="eyebrow" for="sb-txt">Box score · line score, then RUSHING, PASSING, RECEIVING …</label>
      <textarea class="inp bx-txt" id="sb-txt" rows="12" spellcheck="false">${esc(src)}</textarea></div>
    <div class="bx-prev" id="sb-prev">${statBoxPreview(src)}</div></div>
    <div class="dlg-ft">${g && g.statBox ? '<button type="button" class="btn danger" data-statbox-clear style="margin-right:auto">Use the tracked stats</button>' : ''}<button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn primary" data-statbox-save>Save</button></div>`;
}
function saveStatBox(clear){
  if (!g) return;
  if (clear) delete g.statBox;
  else {
    const src = $('#sb-txt').value, p = parseBox(src);
    if (!p.ok) return toast(p.error || 'Couldn’t read that box score');
    g.statBox = {src};
  }
  g.updated = Date.now(); persist(); syncPush(g, 0); closeDialog(); refresh();
  toast(clear ? 'Back to the tracked player stats' : 'Player stats now come from the box score');
}

/* ---------- the paste-a-box-score window ---------- */
function boxPreview(p){
  if (!p.names.length) return '<p class="hint" style="margin:0">Paste the box score above. It needs at least the line score: each team, its quarter scores and the total.</p>';
  if (!p.ok) return `<p class="hint bx-warn" style="margin:0">${esc(p.error)}</p>`;
  const players = ['A', 'H'].reduce((a, s) => a + Object.keys(p.pl[s]).filter(k => k !== 'team').length, 0);
  // Say where it goes: over an earlier box score for the same game, over its scoreboard card, or in as a new game.
  const dateNow = ($('#bx-date') || {}).value, from = ui.boxGame ? null : ui.boxFrom ? qsLib()[ui.boxFrom] : boxMatch(p, dateNow);
  const prior = ui.boxGame ? null : boxPrior(p, (from && from.date) || dateNow);
  const where = w => `${esc(w.teams.A.name)} at ${esc(w.teams.H.name)}, ${esc(weekLabel(gameWeek(w)))}`;
  const goes = ui.boxGame || (ui.boxFrom && !prior) ? '' : `<div class="muted">${prior ? `Updates your earlier box score for ${where(prior)}.`
    : from ? `Replaces ${where(from)} on the scoreboard.` : quietNow() ? 'Saved as a new game.' : 'Goes on the scoreboard as a new game.'}</div>`;
  const when = p.stage ? (p.stage === 2 ? 'Halftime' : `End of ${ord(p.stage)}`) : 'Final';
  return `<div class="bx-sum"><b>${esc(p.names[0])} ${p.total.A}, ${esc(p.names[1])} ${p.total.H}</b> · ${when}
      <div class="muted">${p.scoring.length} scoring plays · ${players} players with stats</div>${goes}</div>
    ${p.warn.map(w => `<p class="hint bx-warn">${esc(w)}</p>`).join('')}`;
}
function dlgBox(){
  const old = ui.boxGame && db.games[ui.boxGame], from = !old && ui.boxFrom ? qsLib()[ui.boxFrom] : null, who = old || from;
  const src = old && old.box ? old.box.src || '' : '', date = who ? ymd(gameDay(who)) : scoreDefaultDate();
  return `${dlgHead(old ? 'Edit box score' : 'Paste a box score')}<div class="dlg-bd">
    ${who && who.teams ? `<p class="hint" style="margin:0"><b>${esc(who.teams.A.name)} at ${esc(who.teams.H.name)}</b>${from ? ' · from the scoreboard' : ''}</p>` : ''}
    <div class="fld"><label class="eyebrow" for="bx-txt">Box score · line score, scoring plays, then RUSHING, PASSING, RECEIVING</label>
      <textarea class="inp bx-txt" id="bx-txt" rows="12" spellcheck="false" placeholder="Andover 7 7 8 10 — 32&#10;Hutchinson 0 7 0 14 — 21&#10;And – Will Quinn 79 run (Pete Vega kick)&#10;…&#10;RUSHING: Andover — Vega 14-94; …&#10;PASSING (cmp-att-yds-td-int): Andover — Quinn 6-8-87-1-0; …&#10;RECEIVING: Andover — Goentzel 2-80, TD; …">${esc(src)}</textarea></div>
    <div class="bx-prev" id="bx-prev">${boxPreview(parseBox(src))}</div>
    <div class="fld"><label class="eyebrow" for="bx-date">Game date</label><input class="inp" type="date" id="bx-date" value="${date}"></div>${!old && quietNow() ? publicBox(!!from && from.share !== false) : ''}</div>
    <div class="dlg-ft"><button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn primary" data-box-save>Save box score</button></div>`;
}
// From the window, or handed the text by an import (a Hudl link): {txt, date, extra}.
function saveBox(given){
  const txt = given ? given.txt : $('#bx-txt').value, p = parseBox(txt);
  if (!p.ok) return toast(p.error || 'Couldn’t read that box score');
  const dv = given ? given.date || '' : $('#bx-date').value;
  // Opened from a card, that card; otherwise the scheduled game or quick score it matches, if there is one.
  const from = ui.boxGame ? null : ui.boxFrom ? qsLib()[ui.boxFrom] : boxMatch(p, dv);
  // Pasting again for the same game updates the earlier box score rather than adding a second game.
  const old = ui.boxGame ? db.games[ui.boxGame] : boxPrior(p, (from && from.date) || dv), replaced = !!old && !ui.boxGame;
  const base = (old || from || {}).teams;
  // The scoreboard's (or the game's) school names when the pasted ones are the same schools, either way round.
  let names = {A:p.names[0], H:p.names[1]};
  if (base){
    const straight = sameSchool(p.names[0], base.A.name) && sameSchool(p.names[1], base.H.name);
    const flipped = sameSchool(p.names[0], base.H.name) && sameSchool(p.names[1], base.A.name);
    if (flipped && !straight) swapBox(p);
    if (straight || flipped) names = {A:base.A.name, H:base.H.name};
  }
  const team = s => {
    const t = findTeam(names[s]) || {}, was = base && sameSchool(base[s].name, names[s]) ? base[s] : {};
    return {name:names[s], mascot:t.mascot || was.mascot || '', abbr:t.abbr || was.abbr || shortName(names[s]), color:t.color || was.color || '#4A4B4D',
      roster:(old && old.teams[s].roster) || t.roster || {}, rec:was.rec || '', hrec:was.hrec || ''};
  };
  // Opened from a game or a card, the date in the window; found on its own, that game's date.
  const typed = /^\d{4}-\d\d-\d\d$/.test(dv) ? dv : ymd(new Date());
  // A date changed by hand in the window always wins (Chuck, 2026-10-17: Augusta-Mulvane kept going back to the
  // earlier box score's Thursday though he had set Friday).
  const touched = !given && dv && dv !== ($('#bx-date') || {}).defaultValue;
  const date = ui.boxGame || ui.boxFrom || touched ? typed : (from && from.date) || (old && old.date) || typed;
  const box = {lines:p.lines, total:p.total, scoring:p.scoring.map(({side, how, pts, desc, q}) => ({side, how, pts, desc, q})), pl:p.pl, team:p.team, src:txt, ...(p.stage ? {stage:p.stage} : {})};
  // A new one goes on everyone's scoreboard, where its Box Score opens.
  const x = old || {id:'g' + Date.now().toString(36), created:Date.now(), set:{qtr:12, men:11, firstKick:'H'}, plays:[], clk:{s:0, run:false, at:0},
    share:!quietNow() || (given ? !!from && from.share !== false : markedPublic())};   // between seasons, private unless marked public
  Object.assign(x, {teams:{A:team('A'), H:team('H')}, date, box, updated:Date.now()}, given && given.extra || {});
  db.games[x.id] = x; persist(); syncPush(x, 0);
  closeDialog();
  // Show the week it went into, in case that isn't the week on screen.
  const wk = gameWeek(x); if (wk !== shownWeek()) ui.week = wk;
  // And open the game on its Box Score, so the stats are right there, unless a game is being scored right now.
  const busy = g && g.id !== x.id && !g.sample && !g.box && g.plays.length && R && !R.st.final;
  if (!busy){ g = x; resetUi(); ui.tab = 'box'; setCurrent(); refresh(); scrollTo({top:0, behavior:'smooth'}); }
  else renderScores();
  toast(`Box score ${replaced ? 'updated' : 'saved'} in ${weekLabel(wk)}: ${x.teams.A.abbr} ${p.total.A}, ${x.teams.H.abbr} ${p.total.H}${busy ? '. Tap its card to see it.' : ''}`);
  return x;
}
// Edit on a box-score game opens its box score, pasted text and all: the Edit button on the game's own page, or
// Edit in the scorer's menu (Chuck, 2026-10-19). Only on Edit — never just for opening the game.
function boxPop(){
  if (!g || !g.box || ui.viewer) return;
  ui.boxGame = g.id; ui.boxFrom = null; openDialog('box');
}

document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('button'); if (!b || ui.viewer) return;
  const d = b.dataset;
  if ('boxPop' in d) return boxPop();
  if ('qsBox' in d){ ui.boxFrom = d.qsBox || null; ui.boxGame = null; return openDialog('box'); }
  if ('boxNew' in d){ ui.boxFrom = ui.boxGame = null; return openDialog('box'); }
  if ('statboxOpen' in d) return openDialog('statbox');
  if ('statboxSave' in d) return saveStatBox(false);
  if ('statboxClear' in d) return saveStatBox(true);
  if ('boxSave' in d) return void saveBox();
});
document.addEventListener('input', e => { if (e.target.id === 'bx-txt' || e.target.id === 'bx-date') $('#bx-prev').innerHTML = boxPreview(parseBox($('#bx-txt').value)); });
document.addEventListener('input', e => { if (e.target.id === 'sb-txt') $('#sb-prev').innerHTML = statBoxPreview(e.target.value); });
