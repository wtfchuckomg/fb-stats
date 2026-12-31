/* ================================================================
   Which site this build is. The same parts build two sites:
   football.pressrowlive.com (kmr) and AVCTLstats.com (avctl), the
   AVCTL's own fans-only site. build.py writes the site's name in for
   __SITE__. The AVCTL site keeps no games of its own: it reads the
   same database and the same nightly files as stats/KMR, so anything
   entered there shows up here too.
   ================================================================ */
const SITE = 'kmr';
const SITE_AV = SITE === 'avctl';
/* Another state's football (football.pressrowlive.com/mo/ …; Chuck, 2026-12-30: "we eventually want all 50 states on
   there"). Every state runs this same script from one file (build.py); its page hands over ST, the state's own schools,
   classes and districts from pb/states/<st>.json. Kansas has no ST. A state's games are kept apart in the database by
   `st` on each record, by a week that starts with the state ("mo:2026-08-25"), and by the state in shared record names. */
const ST = window.ST || null;
const SITE_ST = ST ? ST.st : '';
const ST_LABEL = ST ? ST.label : 'Kansas';
const stTag = SITE_ST ? '-' + SITE_ST : '';
const stWeek = k => SITE_ST ? `${SITE_ST}:${k}` : k;
const otherSt = d => !!d && (d.st || '') !== SITE_ST;                 // a record from another state's page
const stOnly = fsM => SITE_ST ? [fsM.where('st', '==', SITE_ST)] : [];
const stRec = o => { if (!SITE_ST || o.kind === 'user') return o;
  const r = {...o, st:SITE_ST}; if (r.week) r.week = stWeek(r.week); if (r.kind === 'roster') r.kind += stTag; return r; };
/* Between seasons (Chuck, 2026-12-30: "keep any game from now until August as private unless marked public … to prevent a
   wrong game from going into the system"): a new game, pasted box score, import or typed-in score is private until
   someone marks it public, stays private when it goes final, and its rosters aren't shared. The boards, stats and records
   read public games only. Set the dates again next winter. */
const QUIET_FROM = new Date(2026, 11, 30).getTime(), QUIET_UNTIL = new Date(2027, 7, 1).getTime();
const quietNow = () => { const t = Date.now(); return t >= QUIET_FROM && t < QUIET_UNTIL; };
const quietGame = x => !!x && (x.created || 0) >= QUIET_FROM && x.created < QUIET_UNTIL;   // made between seasons
const publicBox = on => `<label style="display:flex;align-items:center;gap:8px;margin-top:10px;font:500 14px/1.3 var(--sans)"><input type="checkbox" id="s-public"${on ? ' checked' : ''}> Make this game public: on the scoreboard and in the stats and records</label>`;
const markedPublic = () => !!($('#s-public') && $('#s-public').checked);
const putDoc = (fsM, ref, o) => fsM.setDoc(ref, stRec(cleanRec(o)));
const patchDoc = (fsM, ref, o) => { o = cleanRec(o); return fsM.updateDoc(ref, o.week ? {...o, week:stWeek(o.week)} : o); };
// The nightly files (season.json, ratings, schedules, playoff history) are Kansas's: a state's page has none of them.
const dataFetch = (u, o) => ST ? Promise.resolve({ok:false, status:404, json:() => Promise.resolve(null)}) : fetch(u, o);
const stClass = c => ST.classes.find(x => x[0] === c);
const stClsTxt = n => n.replace(/^(Class|Division) /, '<span class="st-w">$1 </span>');   // a phone shows just the number
// A group is a number (District 5, Region 12) or a name of its own (Utah's 3A North, its 8-Player).
const stGrp = d => typeof d === 'number' ? `${ST.group} ${d}` : d;
const stGroup = s => stGrp(s.d);
const stGroupSlug = (c, d) => `${stClass(c)[1]} ${stGrp(d)}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
// The scorer's tools (shorthand, voice, imports, the spreadsheet) are a file of their own, named by build.py.
const TRACKER_JS = (ST ? '/' : '') + 'tracker-60d752fc04.js';
const SITE_NAME = SITE_AV ? 'Ark Valley Chisholm Trail League statistics and leaders' : 'Press Row Live';
const SITE_TITLE = SITE_AV ? 'AVCTL Stats' : 'Press Row Live';   // after the page's own name in a tab's title
// Where the nightly files (season.json, stats.json, schedules, logos, game snapshots) live: stats/KMR builds
// them, so the AVCTL site reads them from there.
const DATA = SITE_AV ? 'https://football.pressrowlive.com' : '';
// The AVCTL's pages live on their own site: stats/KMR's AVCTL links go there.
const AV_SITE = 'https://avctlstats.com/';
// The admin's devices, on the AVCTL site: a link there from the stats site carries #admin, which that browser keeps, and
// game pages then show an Edit link to the stats site's tracker. It is only a link: the tracker's sign-in decides.
let AV_ADMIN = false;
try {
  if (SITE_AV){
    if (location.hash === '#admin'){ localStorage.setItem('avctl.admin', '1'); history.replaceState(null, '', location.pathname + location.search); }
    AV_ADMIN = localStorage.getItem('avctl.admin') === '1';
  } else ['pointerdown', 'click'].forEach(ev => document.addEventListener(ev, e => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (a && a.hostname === 'avctlstats.com' && !a.hash && localStorage.getItem('pressbox.admin') === '1') a.hash = 'admin';
  }, true));
} catch (e) {}

// A state's pages are the statewide ones: an address for a Kansas-only page becomes its statewide twin, or Home.
if (ST) (function(){
  const q = new URLSearchParams(location.search), to = new URLSearchParams();
  const twin = {scores:'state', avctl:'state', stats:'statestats', avstats:'statestats'}, gone = ['bracket', 'brackets', 'matchup', 'playoffs', 'embed'];
  q.forEach((v, k) => { if (!gone.includes(k)) to.set(twin[k] || k, v); });
  const s = to.toString().replace(/=(?=&|$)/g, '');
  if (s !== location.search.slice(1).replace(/=(?=&|$)/g, '')) history.replaceState(null, '', `${location.pathname}${s ? '?' + s : ''}${location.hash}`);
})();

// The AVCTL site has the league's pages only: any other page's address becomes its league twin before a part reads
// the address, and the Game Tracker's becomes the home page (the site is for fans).
if (SITE_AV) (function(){
  const q = new URLSearchParams(location.search), keep = ['game', 'live', 'preview', 'team', 'teams', 'player', 'avctl', 'avstats', 'standings', 'season', 'tab', 'plays', 'playoffs'];
  const to = new URLSearchParams();
  const val = k => q.get(k) || '';
  if (q.has('scores') || q.has('state')) to.set('avctl', val('scores') || val('state'));
  else if (q.has('stats') || q.has('statestats')) to.set('avstats', val('stats') || val('statestats'));
  else if (q.has('league') || q.has('bracket')) to.set('standings', '');
  q.forEach((v, k) => { if (keep.includes(k) && !to.has(k)) to.set(k, v); });
  const s = to.toString().replace(/=(?=&|$)/g, '');
  if (s !== location.search.slice(1)) history.replaceState(null, '', `${location.pathname}${s ? '?' + s : ''}${location.hash}`);
})();
/* ================================================================
   Bad language (Chuck, 2026-12-30): starred out as it's typed and
   again as it's saved, so none of it reaches anyone else.
   Whole words only, so Hancock, Dickson and Scunthorpe are safe, and
   a word that can be somebody's last name is never on the list: Dick,
   Cock, Cox, Butts, Weiner, Hooker, Gay, Dyke, Coon, Prick, Hoe,
   Boner, Kuntz, Fuchs, Phuc, Bich, Cumming, Crapp, Hell, Ball.
   ================================================================ */
const BAD_END = '(?:s|es|ed|er|ers|in|ing|y)?';
const BAD_WORDS = new RegExp('^(?:' + [
  '(?:mother|mutha|mofo)*f+u+c+k+\\w*', '\\w*(?:mother|bull|clust\\w*|dumb|un)f+u+c+k+\\w*', 'f+c+k+' + BAD_END, 'f+u+k+(?:ed|er|ers|in|ing)', 'p+h+u+c+k+' + BAD_END, 'mofos?', 'stfu', 'gtfo', 'milfs?',
  '(?:bull|horse|dip|dumb|ape|bat|chicken)?s+h+i+t+(?:s|ty|tier|tiest|ted|ting|ter|ters|head|heads|hole|holes|face|bag|bags|show|show\\w*)?',
  '(?:dumb|jack|smart|fat|bad|hard|lard|kick|half|wise)?a+s+s+(?:hole|holes|wipe|wipes|hat|hats|clown|clowns|face)', '(?:dumb|jack|smart|fat|bad|lard)a+s+s+(?:es)?', 'a+s+s+(?:es)?',
  '(?:son\\w*)?b+i+t+c+h+(?:es|ed|in|ing|y|ass)?', 'b+i+a+t+c+h+(?:es)?', 'c+u+n+t+(?:s|y)?', 'twats?', 'p+u+s+s+(?:y|ies)', 'c+o+c+k+s+u+c+k\\w*', 'd+i+c+k+(?:head|heads|wad|wads|less|face|sucker|suckers)', 'cum(?:shot|shots|dump\\w*|slut\\w*)',
  'b+a+s+t+a+r+d+s?', 'w+h+o+r+e+s?', 's+l+u+t+(?:s|ty)?', 'd+o+u+c+h+e+(?:s|bag|bags)?', 'w+a+n+k+(?:er|ers|ing)', 'j+a+c+k+o+f+f', 'jerkoffs?', 'blowjobs?', 'handjobs?', 'rimjobs?', 'dildos?', 'penis(?:es)?', 'vaginas?', 't+i+t+(?:s|ties)', 'boob(?:s|ies)', 'jizz\\w*', 'porn\\w*', 'rapists?', 'raped?', 'p+i+s+s+(?:ed|es|ing|er)?', '(?:god)?d+a+m+n+(?:ed|it)?', 'goddam', 'crap(?:py)?',
  'n+i+g+g+(?:a+|a+s|a+z|e+r+|e+r+s|uh)', 'fag(?:s|got|gots|gy)?', 'k+y+k+e+s?', 'wetbacks?', 'beaners?', 'chinks?', 'trann(?:y|ies)', 'retard(?:s|ed)?', 'towelheads?', 'ragheads?'
].join('|') + ')$');
const BAD_SPACED = /(^|[^\p{L}\d])(f[\s._*-]+u[\s._*-]+c[\s._*-]+k|s[\s._*-]+h[\s._*-]+i[\s._*-]+t|c[\s._*-]+u[\s._*-]+n[\s._*-]+t|n[\s._*-]+i[\s._*-]+g[\s._*-]+g[\s._*-]+[ea][\s._*-]*r?)(?![\p{L}\d])/giu;
// f*ck, sh!t, b1tch, a$$: signs and digits read as letters only inside a word, never at its end, so "SH17" stays a yard line.
const BAD_SIGNS = {'@':'a', '$':'s', '!':'i', '|':'i', '1':'i', '0':'o', '3':'e'};
function badWord(w){
  const s = w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (BAD_WORDS.test(s)) return true;
  if (/^(?:f[*#@!]+(?:c?k)\w*|s[*#]+i?t|sh[*#]+t?|b[*#]+(?:t?ch)\w*|c[*#]+nt|n[*#]+(?:ger|ga)s?|a\$\$(?:hole)?)$/.test(s)) return true;
  if (!/[@$!|103]/.test(s) || !/[a-z].*[a-z]/.test(s)) return false;
  const t = s.replace(/^[!|]+|[!|]+$/g, '').replace(/[@$]|(?<=[a-z@$])[!|103](?=[a-z@$])/g, c => BAD_SIGNS[c]);
  return /^[a-z]+$/.test(t) && BAD_WORDS.test(t);
}
const stars = w => '*'.repeat([...w].length);
const cleanText = s => String(s).replace(BAD_SPACED, (m, a, w) => a + stars(w)).replace(/[\p{L}\d@$!|*#]+/gu, (w, i, all) => w.length > 2 && badWord(w) && !(/^ass$/i.test(w) && /^['’]t/i.test(all.slice(i + 3))) ? stars(w) : w);
// Every piece of text inside a record. The game itself travels as text in `json`, so that is opened and closed again.
function cleanDeep(v, k){
  if (typeof v === 'string'){
    if (k === 'json' && /^[{[]/.test(v)){ try { const o = JSON.parse(v), c = cleanDeep(o); return c === o ? v : JSON.stringify(c); } catch (e) { return v; } }
    return k === 'id' || k === 'owner' || k === 'logo' ? v : cleanText(v);
  }
  if (!v || typeof v !== 'object' || (!Array.isArray(v) && Object.getPrototypeOf(v) !== Object.prototype)) return v;
  let out = v;
  for (const q of Object.keys(v)){ const n = cleanDeep(v[q], q), nq = Array.isArray(v) ? q : cleanText(q);
    if (n !== v[q] || nq !== q){ if (out === v) out = Array.isArray(v) ? [...v] : {...v}; if (nq !== q) delete out[q]; out[nq] = n; } }
  return out;
}
const cleanRec = o => o.kind === 'user' ? o : cleanDeep(o);
// Typed text is cleaned the moment it's entered (Enter, a button, or leaving the box), before anything reads it.
function cleanBoxes(){
  let hit = false;
  document.querySelectorAll('input:not([type]),input[type="text"],textarea').forEach(b => { if (b.readOnly || !b.value) return; const c = cleanText(b.value); if (c !== b.value){ b.value = c; hit = true; b.dispatchEvent(new Event('input', {bubbles:true})); } });
  if (hit && typeof toast === 'function') toast('Bad language was taken out');
}
addEventListener('click', cleanBoxes, true);
addEventListener('change', cleanBoxes, true);
addEventListener('keydown', e => { if (e.key === 'Enter') cleanBoxes(); }, true);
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
/* ================================================================
   UI: scoreboard, field, and the play-entry pad.
   ================================================================ */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const STORE = 'pressbox.v1' + (SITE_ST ? '.' + SITE_ST : '');
let db = {cur:null, games:{}}, g = null, R = null;
const ui = {type:null, draft:null, editing:null, ctx:null, tab:'gamecast', pbp:null, side:'A', open:null, confirm:null, ask:null,
  mode:(() => { try { return localStorage.getItem('pressbox.mode') || 'quick'; } catch (e) { return 'quick'; } })(),
  qtext:'', qedit:false, cheat:false};

const ab = s => g.teams[s].abbr || s;
const rosterName = (s, n) => playerName(rosterGet(g.teams[s].roster, n, s)) || playerName(fillName(g.teams[s].name, n, s));
const mmss = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const perShort = q => q <= 4 ? ord(q) : `OT${q - 4 > 1 ? q - 4 : ''}`;
const perLabel = q => q <= 4 ? `${ord(q)} Qtr` : `OT${q - 4 > 1 ? ' ' + (q - 4) : ''}`;
function parseClock(v){
  v = String(v).trim(); if (!v) return null;
  if (v.includes(':')){ const [m, s] = v.split(':'); return (+m || 0) * 60 + (+s || 0); }
  const d = v.replace(/\D/g, ''); if (!d) return null;
  return d.length <= 2 ? +d * 60 : +d.slice(0, -2) * 60 + +d.slice(-2);
}
// A game that arrived without a clock (an older copy, or one part-way in from another device) reads as stopped
// at the start of a quarter rather than throwing on every tick.
function clockNow(){ if (ui.rp && R) return rpClock(); const c = (g && g.clk) || {s:((g && g.set && g.set.qtr) || 12) * 60, run:false, at:0}; return Math.min(c.run ? Math.max(0, c.s - (Date.now() - c.at) / 1000) : c.s, typedSince()); }
// The clock never reads later than the newest time typed on a play this quarter (Chuck, 2026-11-28: he typed 3:58 and
// it still said 4:04, put back by a copy that hadn't seen his time). Setting the clock by hand after that play wins.
function typedSince(){
  if (!g || !g.plays) return Infinity;
  for (let i = g.plays.length - 1; i >= (g.clkHand || 0); i--){
    const p = g.plays[i];
    if (p.t === 'endq' || p.t === 'final') return Infinity;
    if (p.clkMan && p.clk != null) return p.clk;
  }
  return Infinity;
}
// An incomplete pass, or a run or catch that went out of bounds, stops the clock.
const stopsClock = p => (p.t === 'pass' && p.res === 'i') || ((p.t === 'run' || (p.t === 'pass' && p.res === 'c')) && /\b(oob|out of bounds)\b/i.test(p.q || ''));
function stopClockFor(p){ if (g.clk.run && stopsClock(p)) g.clk = {s:clockNow(), run:false, at:Date.now()}; }
// A game scored without the clock never gets a time on its plays: only once the clock is started or set does it count
// (Chuck, 2026-10-19: "I just don't want it to say 12:00 12:00 12:00 every play").
function setClock(s, run){ g.clk = {s:Math.max(0, s), run:!!run && s > 0, at:Date.now()}; g.clkUsed = true; g.clkHand = g.plays.length; save(); }
const clockUsed = x => !!(x && (x.clkUsed || (x.plays || []).some(p => p.clk != null && !['endq', 'final'].includes(p.t) && p.clk !== (x.set && x.set.qtr || 12) * 60)));

/* ---------- game strip (scoreboard) ---------- */
function renderBoard(){
  const st = R.st, T = g.teams;
  const dots = s => Array.from({length: st.q > 4 ? 1 : 3}, (_, i) => `<i class="${i < st.to[s] ? 'on' : ''}"></i>`).join('');
  // Like ESPN's: school and mascot, the record under it, beside the score. Once it's final the loser is grayed, an
  // arrow points at the winner, and the timeouts go.
  const won = st.final && st.score.A !== st.score.H ? (st.score.A > st.score.H ? 'A' : 'H') : null;
  // The site's own name for the school ("Campus", not "Haysville Campus"), whatever the game was saved under.
  // The mascot in its own span, so a phone can drop it (Chuck, 2026-11-27: "on mobile, you can drop the mascot").
  const fullName = t => { const n = schoolName(t.name), mc = t.mascot || listMascot(t.name); return mc && !String(n).toLowerCase().endsWith(mc.toLowerCase()) ? `${esc(n)}<span class="st-masc"> ${esc(mc)}</span>` : esc(n); };
  const nameTwo = t => { const n = String(schoolName(t.name)), mc = t.mascot || listMascot(t.name) || ''; return mc && !n.toLowerCase().endsWith(mc.toLowerCase()) ? `<div class="st-sch">${esc(n)}</div><div class="st-mas">${esc(mc)}</div>` : `<div class="st-mas only">${esc(n)}</div>`; };
  const side = s => {
    const has = !st.final && st.poss === s && st.phase !== 'kick';
    return `<div class="st-side ${s === 'H' ? 'home' : 'away'}${won && won !== s ? ' lose' : ''}" style="--tc:${esc(T[s].color)}">
      <div class="st-wm" aria-hidden="true">${teamMark(s, 380)}</div><div class="st-logo">${teamMark(s, 72)}</div>
      <div class="st-id">${ui.viewer ? `<a class="tlink" href="?team=${encodeURIComponent(schoolName(T[s].name))}">${nameTwo(T[s])}</a>` : nameTwo(T[s])}<div class="st-rec">${esc(recordText(T[s], s, !st.final, gameWeek(g), st.score) || (neutralGame(g) ? '' : s === 'A' ? 'Away' : 'Home'))}</div></div>
      <div class="st-scorebox"><div class="st-score"><span>${st.score[s]}</span>${has ? '<span class="st-poss" title="Has the ball"></span>' : ''}${won === s ? '<i class="st-win" title="Won"></i>' : ''}</div>
        ${st.final ? '' : `<div class="st-tos" title="${st.to[s]} timeout${st.to[s] === 1 ? '' : 's'} left">${dots(s)}</div>`}</div></div>`;
  };
  const half = atHalf(g, st), clockOn = !st.final && st.q <= 4 && !(half && ui.viewer);
  const per = st.final ? `Final${st.q > 4 ? '/OT' : ''}` : half ? 'Halftime' : perShort(st.q);
  const go = g.clk.run
    ? '<svg viewBox="0 0 12 12"><rect x="1" y="1" width="3.6" height="10"/><rect x="7.4" y="1" width="3.6" height="10"/></svg>'
    : '<svg viewBox="0 0 12 12"><path d="M2 1l9 5-9 5z"/></svg>';
  const line1 = clockOn && (!ui.viewer || clockUsed(g))
    ? `<button class="st-clock num ${g.clk.run ? 'run' : ''}" id="clk" title="Tap to set the clock">${mmss(clockNow())}</button><span>-</span><span>${per}</span>${ui.viewer ? '' : `<button class="clk-go" id="clkgo" aria-label="${g.clk.run ? 'Stop' : 'Start'} the clock">${go}</button>`}`
    : `<span>${per}</span>`;
  let l2 = '', l3 = '';
  if (!st.final){
    if (st.phase === 'play'){ l2 = `${ord(st.down)} & ${st.ltg >= R.FL ? 'Goal' : fy(st.ltg - st.spot)}`; l3 = R.yl(st.poss, st.spot); }
    else if (st.phase === 'kick'){ l2 = st.kickKind === 'free' ? 'Free kick' : 'Kickoff'; l3 = `${ab(st.poss)} from the ${R.yl(st.poss, st.kickFrom)}`; }
    else if (st.phase === 'try'){ l2 = 'Try'; l3 = R.yl(st.poss, st.spot); }
  }
  $('#sb').innerHTML = `<div class="strip-in">${side('A')}
    <div class="st-mid"><div class="st-line1">${line1}</div>${l2 ? `<div class="st-sit">${esc(l2)}</div>` : ''}${l3 ? `<div class="st-sit">${esc(l3)}</div>` : ''}${st.final ? stripLines() : ''}</div>
    ${side('H')}</div>${driveBar()}`;
}
// A finished game's line score under Final, as ESPN has it, with every overtime period together in one OT column.
function stripLines(){
  const st = R.st, L = st.lines; if (!L) return '';
  // One column per quarter, then one for each overtime the game went to.
  const cols = lineCols(st);
  const row = s => `<tr><td>${esc(g.teams[s].abbr || g.teams[s].name)}</td>${cols.map(i => `<td>${qCell(st, s, i)}</td>`).join('')}<td>${st.score[s]}</td></tr>`;
  return `<table class="st-ls"><thead><tr><th></th>${cols.map(i => `<th>${colLabel(i)}</th>`).join('')}<th>T</th></tr></thead><tbody>${row('A')}${row('H')}</tbody></table>`;
}
// The thin bar under the strip on phones: where the ball is, the line to gain, and this drive so far.
function driveBar(){
  const st = R.st; if (st.final || st.phase !== 'play') return '';
  const FL = R.FL, s = st.poss, X = pos => (s === 'A' ? pos : FL - pos) / FL * 100, d = openDrive();
  let ticks = ''; for (let y = 10; y < FL; y += 10) ticks += `<i class="dbar-tick" style="left:${y / FL * 100}%"></i>`;
  const from = d && d.team === s ? X(d.start) : X(st.spot), to = X(st.spot), lo = Math.min(from, to), hi = Math.max(from, to);
  const ltg = st.ltg < FL ? `<i class="dbar-ltg" style="left:${X(st.ltg)}%"></i>` : '';
  const lbl = [20, FL / 2, FL - 20].map(y => `<span style="left:${y / FL * 100}%">${y <= FL / 2 ? y : FL - y}</span>`).join('');
  return `<div class="dbar"><div class="dbar-track">${ticks}${ltg}<i class="dbar-line" style="left:${lo}%;width:${hi - lo}%"></i><i class="dbar-head ${s === 'A' ? 'r' : 'l'}" style="left:${to}%"></i></div><div class="dbar-lbl">${lbl}</div></div>`;
}

/* ---------- field: the light gamecast field, end zones in team colors ---------- */
let fieldFontsHooked = false;

// The last play's path as the engine traced it, the way ESPN's gamecast shows it: passes and kicks sail,
// runs and returns stay on the ground. A score (or a good kick) flashes the end zone.
function playTrace(){
  const e = lastPlay(), legs = e && e.trace ? e.trace.filter(l => Math.abs(l.b - l.a) >= 1) : [];
  return legs.length ? {key:`${g.id}:${e.i}`, legs, flash:/TOUCHDOWN|is GOOD/.test(e.text || '')} : null;
}
// The curve's first t of its length (de Casteljau), and the ball's place, heading and size at t.
function arcAt(P, t, lift = true){
  const u = 1 - t, [x0, y0, cx, cy, x1, y1] = P, f = v => v.toFixed(1);
  const qx = x0 + (cx - x0) * t, qy = y0 + (cy - y0) * t;
  const bx = u * u * x0 + 2 * u * t * cx + t * t * x1, by = u * u * y0 + 2 * u * t * cy + t * t * y1;
  const ang = Math.atan2(2 * u * (cy - y0) + 2 * t * (y1 - cy), 2 * u * (cx - x0) + 2 * t * (x1 - cx)) * 180 / Math.PI;
  const sc = lift ? 1 + .35 * Math.sin(Math.PI * t) : 1;   // a ball in the air grows a little at the top, as if nearer
  return {d:`M${f(x0)} ${f(y0)} Q${f(qx)} ${f(qy)} ${f(bx)} ${f(by)}`, tf:`translate(${f(bx)} ${f(by)}) rotate(${f(ang)}) scale(${sc.toFixed(3)})`};
}
const PLAY_FADE = 300, PLAY_FLASH = 1000;
let anim = {key:'', t0:0, raf:0, calm:false};
// One frame of the last play: each leg drawn as far as the ball has gone, the ball on its leg, then a fade,
// and for a score two flashes of the end zone. Each new play runs once; a redraw mid-play picks up where it was.
function stepTrace(){
  anim.raf = 0;
  const box = $('#field'), legs = box ? [...box.querySelectorAll('.leg')] : [];
  if (!legs.length) return;
  const el = anim.calm ? Infinity : performance.now() - anim.t0;
  let end = 0, pos = null;
  legs.forEach(l => {
    const at = +l.dataset.start, dur = +l.dataset.dur, t = clamp((el - at) / dur, 0, 1);
    const a = arcAt(l.dataset.pts.split(',').map(Number), t, !!l.dataset.air);
    l.querySelectorAll('path').forEach(p => p.setAttribute('d', t > 0 ? a.d : ''));
    if (el >= at) pos = a;
    end = at + dur;
  });
  const ball = box.querySelector('.pl-ball'), fl = box.querySelector('.ez-flash');
  if (ball){
    if (el >= end + PLAY_FADE) ball.remove();
    else { ball.setAttribute('transform', pos.tf); ball.style.opacity = el < end ? 1 : (1 - (el - end) / PLAY_FADE).toFixed(3); }
  }
  if (fl){ const f = (el - end) / PLAY_FLASH; fl.style.opacity = f > 0 && f < 1 ? (.6 * Math.abs(Math.sin(f * Math.PI * 2))).toFixed(3) : 0; }
  if (el < end + (fl ? PLAY_FLASH : PLAY_FADE)) anim.raf = requestAnimationFrame(stepTrace);
}

function renderField(){
  const box = $('#field'); if (!box || !R) return;
  const st = R.st, T = g.teams, FL = R.FL, HALF = FL / 2;
  const W = 1200, H = 220, k = W / (FL + 20), X = y => (10 + y) * k, EZ = 10 * k;
  const top = 46, bot = 184, mid = (top + bot) / 2, LIP = 8;
  // The field tips away from you, like ESPN's (Chuck, 2026-11-01): v is how far back on the field, 0 at the near
  // sideline and 1 at the far one, and the far side is a tenth narrower. P(x, v) is a spot on it, flat x going in.
  const PX = (x, v) => W / 2 + (x - W / 2) * (1 - .1 * v), PY = v => bot - (bot - top) * v, P = (x, v) => `${PX(x, v).toFixed(1)} ${PY(v).toFixed(1)}`;
  const band = (x0, x1) => `M${P(x0, 0)} L${P(x1, 0)} L${P(x1, 1)} L${P(x0, 1)} Z`;
  const abs = (side, pos) => side === 'A' ? pos : FL - pos;   // yards from the visitors' goal (left)
  const cond = "'Roboto Condensed','Arial Narrow',sans-serif", sans = "-apple-system,system-ui,Roboto,Arial,sans-serif";
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Field position">`;
  // The field's near edge, then the field on it.
  s += `<rect x="0" y="${bot}" width="${W}" height="${LIP}" style="fill:var(--fld-line)"/>`;
  for (let i = 0; i < FL / 10; i++) s += `<path d="${band(X(i * 10), X((i + 1) * 10))}" style="fill:var(${i % 2 ? '--fld-b' : '--fld-a'})"/>`;
  for (let y = 5; y < FL; y += 5) s += `<path d="M${P(X(y), 0)} L${P(X(y), 1)}" style="stroke:var(--fld-line);stroke-width:${y === HALF ? 3 : y % 10 === 0 ? 1.6 : .8}"/>`;
  let hash = ''; for (let y = 1; y < FL; y++) if (y % 5) hash += `M${P(X(y), .04)} L${P(X(y), .08)} M${P(X(y), .92)} L${P(X(y), .96)} `;
  s += `<path d="${hash}" style="stroke:var(--fld-line);stroke-width:1.2"/>`;
  // The home team's logo painted on the 50 (Chuck, 2026-11-14), tipped back with the field: narrower at the far
  // edge. SVG can't tip an image, so it is cut into thin strips across, each squeezed to the field's width at that depth.
  // A state championship is played on a neutral field: the KSHSAA state championships mark goes there instead
  // (Chuck, 2026-11-27). One per season — add the next year's when KSHSAA puts it out.
  const STATE_50 = {2026:'art/kshsaa-state-2026.png'};
  const title = !ST && weekLabel(gameWeek(g)) === 'State Championship' && STATE_50[gameDay(g).getFullYear()];
  const mLogo = title ? `${DATA}/${title}` : (logoUrls(T.H) || [])[0];
  if (mLogo && !LOGO_GUESS.has(mLogo)){
    // Never past the 40s or the hash marks (Chuck, 2026-11-14): a long logo just comes out small. Flattened .52, his
    // pick of four.
    const FLAT = .52, sz = Math.min(20 * k, (bot - top) * .84 / FLAT), hs = sz * FLAT, y0 = mid - hs / 2, N = 28;
    let defs = '', strips = '';
    for (let i = 0; i < N; i++){
      const ya = y0 + hs * i / N, yb = y0 + hs * (i + 1) / N, f = 1 - .1 * ((bot - (ya + yb) / 2) / (bot - top));
      defs += `<clipPath id="fl50-${i}"><rect x="0" y="${(ya - .4).toFixed(2)}" width="${W}" height="${(yb - ya + .8).toFixed(2)}"/></clipPath>`;
      strips += `<g clip-path="url(#fl50-${i})"><image href="${esc(mLogo)}" x="0" y="0" width="${sz.toFixed(1)}" height="${sz.toFixed(1)}" preserveAspectRatio="xMidYMid meet" transform="translate(${(W / 2 - sz * f / 2).toFixed(2)} ${y0.toFixed(2)}) scale(${f.toFixed(4)} ${(hs / sz).toFixed(4)})"/></g>`;
    }
    s += `<defs>${defs}</defs><g style="opacity:.4">${strips}</g>`;   // faded as a whole, so the strip edges don't show
  }
  // The mascot if one is set, else the school, leaning with the end zone. Sized from an estimate here, then measured below.
  const room = bot - top - 16;
  const ez = (side, x, rot) => {
    const name = String(T[side].mascot || listMascot(T[side].name) || T[side].name || T[side].abbr).toUpperCase(), fs = Math.min(34, room / (0.56 * Math.max(1, name.length)));
    const cx = x + EZ / 2, lean = (PX(cx, 1) - PX(cx, 0)) / (top - bot);
    return `<rect x="${x}" y="${bot}" width="${EZ}" height="${LIP}" style="fill:${esc(T[side].color)}"/><rect x="${x}" y="${bot}" width="${EZ}" height="${LIP}" style="fill:#000;opacity:.25"/>`
      + `<path d="${band(x, x + EZ)}" style="fill:${esc(T[side].color)}"/>`
      + `<text class="ez-name" transform="translate(${PX(cx, .5).toFixed(1)} ${mid}) matrix(1 0 ${lean.toFixed(4)} 1 0 0) rotate(${rot})" text-anchor="middle" dominant-baseline="central" style="fill:#fff;font:800 ${fs.toFixed(1)}px ${cond};letter-spacing:1px">${esc(name)}</text>`;
  };
  s += ez('A', 0, -90) + ez('H', W - EZ, 90);
  // The goalposts, standing on the end lines.
  [0, W].forEach(x => {
    const a = [PX(x, .34), PY(.34) - 34], b = [PX(x, .66), PY(.66) - 34], m = [PX(x, .5), PY(.5) - 22];
    s += `<path d="M${PX(x, .5).toFixed(1)} ${PY(.5) + 12} V${m[1]}" style="stroke:#6C6D6F;stroke-width:6;stroke-linecap:round"/>`
      + `<path d="M${m[0].toFixed(1)} ${m[1]} L${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2} M${a[0].toFixed(1)} ${a[1] - 40} V${a[1]} L${b[0].toFixed(1)} ${b[1]} V${b[1] - 40}" style="fill:none;stroke:var(--ltg);stroke-width:4;stroke-linecap:round;stroke-linejoin:round"/>`;
  });
  const lbl = (x, t) => `<text x="${x}" y="${H - 8}" text-anchor="middle" style="fill:var(--fld-num);font:500 19px ${sans}">${esc(t)}</text>`;
  s += lbl(X(0), T.A.abbr) + lbl(X(FL), T.H.abbr);
  for (let y = 10; y < FL; y += 10) s += lbl(X(y), y <= HALF ? y : FL - y);
  const low = mid + 30, lowV = (bot - low) / (bot - top), LX = x => PX(x, lowV);   // the line the ball travels along
  // The last play's legs, one after another; stepTrace() draws each as far as the ball has gone.
  const tr = playTrace();
  let ball = '';
  if (tr){
    if (tr.key !== anim.key) anim = {key:tr.key, t0:performance.now(), raf:anim.raf};
    anim.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const y = low;
    let at = 0;
    tr.legs.forEach(l => {
      const x0 = LX(X(l.a)), x1 = LX(X(l.b)), dx = Math.abs(x1 - x0), yd = Math.abs(l.b - l.a), air = l.k !== 'run';
      const h = l.k === 'kick' ? clamp(dx * .28 + 36, 44, 104) : air ? clamp(dx * .3 + 14, 22, 74) : 0;
      const dur = l.k === 'kick' ? clamp(800 + yd * 16, 900, 1800) : air ? clamp(500 + yd * 22, 600, 1500) : clamp(350 + yd * 30, 450, 1500);
      const P = [x0, y, (x0 + x1) / 2, y - 2 * h, x1, y].map(v => v.toFixed(1));
      s += `<g class="leg" data-pts="${P}" data-start="${at}" data-dur="${dur}" data-air="${air ? 1 : ''}">`
        + `<path style="fill:none;stroke:#fff;stroke-width:7;stroke-linecap:round;opacity:.85"/>`
        + `<path style="fill:none;stroke:${l.x ? 'var(--muted)' : esc(T[l.s].color)};stroke-width:3.5;stroke-linecap:round${l.x ? ';stroke-dasharray:7 8' : ''}"/></g>`;
      at += dur;
    });
    const b = tr.legs[tr.legs.length - 1].b;
    if (tr.flash && (b >= FL || b <= 0)) s += `<path class="ez-flash" d="${band(b >= FL ? W - EZ : 0, b >= FL ? W : EZ)}" style="fill:var(--ltg);opacity:0"/>`;
    if (!anim.calm && performance.now() - anim.t0 < at + PLAY_FADE)
      ball = `<g class="pl-ball"><ellipse rx="13" ry="7.5" style="fill:#7A3E1D;stroke:#4A2410;stroke-width:1.5"/>`
        + `<path d="M-5 0H5M-3 -2.6v5.2M0 -2.6v5.2M3 -2.6v5.2" style="stroke:#fff;stroke-width:1.3;fill:none"/></g>`;
  }
  if (!st.final){
    const side = st.poss, pos = st.phase === 'kick' ? st.kickFrom : st.spot, bx = X(abs(side, pos)), dir = side === 'A' ? 1 : -1, d = openDrive();
    if (st.phase === 'play' && st.ltg < FL) s += `<path d="M${P(X(abs(side, st.ltg)), 0)} L${P(X(abs(side, st.ltg)), 1)}" style="stroke:var(--ltg);stroke-width:5"/>`;
    if (st.phase === 'play' && d && d.team === side && Math.abs(d.start - pos) > .5){
      const sx = LX(X(abs(side, d.start))), ex = LX(bx);
      s += `<line x1="${sx}" y1="${low}" x2="${ex - dir * 14}" y2="${low}" style="stroke:var(--drive);stroke-width:4"/>`;
      s += `<path d="M${ex} ${low} l${-dir * 16} -9 v18 z" style="fill:var(--drive)"/>`;
    }
    // The pin over the ball, carrying the team's mark.
    const cy = mid - 44, url = logoUrl(T[side]), pin = PX(bx, .5);
    s += `<path d="M${pin} ${cy + 44} L${pin - 13.3} ${cy + 20} A24 24 0 1 1 ${pin + 13.3} ${cy + 20} Z" style="fill:var(--card);stroke:var(--drive);stroke-width:2"/>`;
    s += url ? `<image href="${esc(url)}" x="${pin - 17}" y="${cy - 17}" width="34" height="34" preserveAspectRatio="xMidYMid meet"/>`
      : `<circle cx="${pin}" cy="${cy}" r="17" style="fill:${esc(T[side].color)}"/><text x="${pin}" y="${cy}" text-anchor="middle" dominant-baseline="central" style="fill:#fff;font:800 13px ${cond}">${esc(String(T[side].abbr).slice(0, 4))}</text>`;
  }
  box.innerHTML = s + ball + '</svg>';
  if (tr){ if (anim.raf) cancelAnimationFrame(anim.raf); stepTrace(); }
  // Shrink any end-zone name that still runs past the end zone (the 1px letter spacing doesn't scale).
  box.querySelectorAll('.ez-name').forEach(t => {
    const len = t.getComputedTextLength(), n = t.textContent.length, fs = parseFloat(t.style.fontSize);
    if (len > room) t.style.fontSize = (fs * (room - n) / (len - n)).toFixed(1) + 'px';
  });
  // Widths change once the web font arrives, so draw once more then.
  if (!fieldFontsHooked && document.fonts){ fieldFontsHooked = true; document.fonts.ready.then(() => renderField()); }
}

/* ---------- pad: drafts ---------- */
const TYPE_LABEL = {run:'Run', pass:'Pass', punt:'Punt', fg:'Field goal', ko:'Kickoff', try:'Try', pen:'Penalty', to:'Timeout', note:'Note'};
function typesFor(st){
  if (st.final) return [];
  if (st.phase === 'kick') return ['ko', 'pen', 'to', 'note'];
  if (st.phase === 'try') return ['try', 'pen', 'to', 'note'];
  return ['run', 'pass', 'punt', 'fg', 'pen', 'to', 'note'];
}
const ROLE = {rush:p => p.ru, qb:p => p.pa + p.psk, rec:p => p.re, kick:p => p.ko + p.fga + p.xpa, punt:p => p.pu,
  ret:p => p.kr + p.pr, def:p => p.tk + p.ast + p.sk + p.dint + p.pbu};
function recent(side, role){
  const f = ROLE[role]; if (!f) return [];
  return Object.values(ui.ctx.S.pl[side]).filter(p => p.n !== 'team' && f(p) > 0).sort((a, b) => f(b) - f(a)).slice(0, 5).map(p => p.n);
}
const first = (side, role) => recent(side, role)[0] || '';
function penBlank(side, enf){ return {side, name:'Holding', y:10, a:false, l:false, n:'', enf}; }
function blank(t, st){
  const O = st.poss, D = other(O);
  const fum = {lost:'lost', by:'', ff:'', ry:'', ryn:'gain', td:false, atOn:false, at:{side:'', n:''}, twice:false, then:{lost:'lost', by:'', ry:'', ryn:'gain'}};
  const base = {t, fumOn:false, fum, penOn:false, pen:penBlank(D, 'prev'), pen2On:false, pen2:penBlank(D, 'dead')};
  switch (t){
    case 'run': return {...base, r:'', y:'', yn:'gain', tk:['', ''], latOn:false, lat:{r:'', y:''}};
    case 'pass': return {...base, qb:first(O, 'qb'), res:'c', to:'', y:'', yn:'gain', tk:['', ''], pbu:'', ib:'', at:'', ry:'', by:['', ''], sy:'', latOn:false, lat:{r:'', y:''}};
    case 'punt': return {...base, k:first(O, 'punt'), d:'', res:'ret', ret:'', ry:'', ryn:'gain', tk:['', ''], by:'', b:'', mr:'', own:'', oob:false};
    case 'ko': return {...base, k:first(O, 'kick'), d:'', res:'ret', ret:'', ry:'', ryn:'gain', tk:['', ''], by:'', mr:'', oob:false, rk:false};
    case 'fg': return {...base, k:first(O, 'kick'), d:'', res:'good', by:'', b:'', ret:'', ry:''};
    case 'try': return {t, kind:'kick', res:'good', k:first(O, 'kick'), r:'', qb:first(O, 'qb'), to:''};
    case 'pen': return {t, pen:penBlank(O, 'acc'), pen2On:false, pen2:penBlank(O, 'dead')};
    case 'note': return {t, text:''};
    default: return {t};
  }
}
function toDraft(p, st){
  const d = blank(p.t, st), str = v => v == null ? '' : String(v);
  for (const k of Object.keys(p)){
    if (k === 'fum'){
      const f = p.fum, t = f.then, how = x => x.ez ? 'ez' : x.lost ? 'lost' : 'kept';
      d.fumOn = true;
      d.fum = {...d.fum, lost:how(f), by:str(f.by), ff:str(f.ff), ry:f.ry ? String(Math.abs(f.ry)) : '', ryn:f.ry < 0 ? 'loss' : 'gain', td:!!f.td, atOn:!!f.at,
        at:f.at ? {side:f.at.side, n:str(f.at.n)} : {side:'', n:''}, twice:!!t,
        then:t ? {lost:how(t), by:str(t.by), ry:t.ry ? String(Math.abs(t.ry)) : '', ryn:t.ry < 0 ? 'loss' : 'gain'} : d.fum.then};
    }
    else if (k === 'lat'){ d.latOn = true; d.lat = {r:str(p.lat.r), y:str(p.lat.y)}; }
    else if (k === 'pen'){ d.pen = {...p.pen, n:str(p.pen.n)}; if (p.t !== 'pen') d.penOn = true; }
    else if (k === 'pen2'){ d.pen2 = {...p.pen2, n:str(p.pen2.n)}; d.pen2On = true; }
    else if (k === 'y'){ d.y = p.y ? String(Math.abs(p.y)) : ''; d.yn = p.y < 0 ? 'loss' : 'gain'; }
    else if (k === 'ry' && (p.t === 'ko' || p.t === 'punt' || (p.t === 'pass' && p.res === 'x'))){ d.ry = p.ry ? String(Math.abs(p.ry)) : ''; d.ryn = p.ry < 0 ? 'loss' : 'gain'; }
    else if (k === 'tk' || k === 'by' && Array.isArray(p.by)){ const a = p[k].map(String); d[k] = [a[0] || '', a[1] || '']; }
    else if (k !== 'clk') d[k] = str(p[k]);
  }
  if (p.d === 0 && p.t !== 'fg') d.d = '';
  d.clkTxt = p.clk != null ? mmss(p.clk) : '';
  return d;
}
function cleanPen(x){ return {side:x.side, name:x.name, y:Number(x.y) || 0, a:!!x.a, l:!!x.l, n:String(x.n || '').replace(/\D/g, '') || undefined, enf:x.enf, ...(x.ko ? {ko:true} : {})}; }
function buildPlay(d){
  const n = v => v === '' || v == null ? undefined : Number(String(v).replace(/[^\d.]/g, '')) || 0;
  const j = v => String(v ?? '').replace(/\D/g, '') || undefined;
  const js = a => (a || []).map(j).filter(Boolean);
  const yy = () => (d.yn === 'loss' ? -1 : 1) * (n(d.y) || 0);
  const sn = v => Number(String(v ?? '').replace(/[^\d.-]/g, '')) || 0;   // yards that can be minus
  const rty = () => { const v = sn(d.ry); return d.ryn === 'loss' ? -Math.abs(v) : v; };   // a kick return, gain or loss
  const yes = v => v === true || v === 'true';
  const p = {t:d.t};
  switch (d.t){
    case 'run':
      Object.assign(p, {r:j(d.r), y:yy(), tk:js(d.tk)});
      if (yes(d.latOn) && d.lat && j(d.lat.r)) p.lat = {r:j(d.lat.r), y:sn(d.lat.y)};
      break;
    case 'pass':
      Object.assign(p, {qb:j(d.qb), res:d.res});
      if (d.res === 'c') Object.assign(p, {to:j(d.to), y:yy(), tk:js(d.tk)});
      if (d.res === 'c' && yes(d.latOn) && d.lat && j(d.lat.r)) p.lat = {r:j(d.lat.r), y:sn(d.lat.y)};   // a hook and ladder
      if (d.res === 'i') Object.assign(p, {to:j(d.to), pbu:j(d.pbu)});
      if (d.res === 'x') Object.assign(p, {ib:j(d.ib), at:n(d.at) || 0, ry:rty()});
      if (d.res === 's') Object.assign(p, {by:js(d.by), sy:n(d.sy) || 0});
      break;
    case 'punt':
      Object.assign(p, {k:j(d.k), d:n(d.d), res:d.res});
      if (d.res === 'ret') Object.assign(p, {ret:j(d.ret), ry:rty(), tk:js(d.tk), oob:yes(d.oob) || undefined});
      if (d.res === 'fc') p.ret = j(d.ret);
      if (d.res === 'muff') Object.assign(p, {by:j(d.by), ret:j(d.ret), mr:yes(d.mr) || undefined});
      if (d.res === 'blk') Object.assign(p, d.saf ? {by:j(d.by), saf:true}
        : yes(d.own) ? {by:j(d.by), b:n(d.b) || 0, ret:j(d.ret), own:true} : yes(d.ez) ? {by:j(d.by), ret:j(d.ret), ez:true}
        : {by:j(d.by), b:n(d.b) || 0, ret:j(d.ret), ry:n(d.ry) || 0});
      break;
    case 'ko':
      Object.assign(p, {k:j(d.k), d:n(d.d) || 0, res:d.res});
      if (d.res === 'ret') Object.assign(p, {ret:j(d.ret), ry:rty(), tk:js(d.tk), oob:yes(d.oob) || undefined});
      if (d.res === 'fc' || d.res === 'onside') p.ret = j(d.ret);
      if (d.res === 'muff') Object.assign(p, {by:j(d.by), ret:j(d.ret), mr:yes(d.mr) || undefined});
      if (d.res === 'oob' && yes(d.rk)) p.rk = true;
      break;
    case 'fg':
      Object.assign(p, {k:j(d.k), d:n(d.d), res:d.res});
      if (d.res === 'blk') Object.assign(p, {by:j(d.by), b:n(d.b) || 0, ret:j(d.ret), ry:n(d.ry) || 0});
      break;
    case 'try':
      Object.assign(p, {kind:d.kind, res:d.res});
      if (d.kind === 'kick') p.k = j(d.k);
      if (d.kind === 'run') p.r = j(d.r);
      if (d.kind === 'pass'){ p.qb = j(d.qb); p.to = j(d.to); }
      break;
    case 'pen': p.pen = cleanPen(d.pen); break;
    case 'note': p.text = d.text; break;
  }
  if (fumbleAllowed(d) && d.fumOn){
    // Lost, kept, or out of bounds beyond a goal line with nobody on it; then where, a score, a second fumble.
    const F = d.fum, one = x => x.lost === 'ez' ? {lost:true, ez:true, ry:0} : {lost:x.lost === 'lost', by:j(x.by), ry:x.ryn === 'loss' ? -Math.abs(sn(x.ry)) : sn(x.ry)};
    p.fum = {...one(F), ff:j(F.ff)};
    if (!p.fum.ez){
      if (p.fum.lost && yes(F.td)) p.fum.td = true;
      if (yes(F.atOn) && F.at && F.at.side && String(F.at.n).trim() !== '') p.fum.at = {side:F.at.side, n:n(F.at.n) || 0};
      if (yes(F.twice) && F.then){ p.fum.then = one(F.then); p.fum.endLost = p.fum.lost !== p.fum.then.lost; }
    }
  }
  if (['run', 'pass', 'punt', 'ko', 'fg', 'try'].includes(d.t) && d.penOn) p.pen = cleanPen(d.pen);
  // A second flag, marked off after the first (Chuck, 2026-11-27): the same as "pen m 10 at m20 pen m 15 db".
  if (d.pen2On && (d.penOn || d.t === 'pen') && d.pen2) p.pen2 = cleanPen(d.pen2);
  if (p.pen && p.t === 'pass' && p.pen.enf === 'end') passFlag(p, replay(g, ui.editing ?? g.plays.length).st);
  return JSON.parse(JSON.stringify(p));
}
// A flag on a pass takes the pass away (Chuck, 2026-11-06: "penalties should cancel out pass plays. Only running
// plays should still gain yards."): a completion or incompletion flagged "add to play" goes in as no play, marked
// off from the line. Done when the play is entered, so games already saved (and imported ones, whose source
// said whether the play stood) read as they always did. Not a sack (a run in the rules), an interception, a catch
// that was fumbled, or a touchdown the defense fouled on: the offense keeps that one.
function passFlag(p, st){
  const pen = p.pen;
  if (!pen || pen.enf !== 'end' || p.t !== 'pass' || !st || st.phase !== 'play' || !['c', 'i'].includes(p.res) || p.fum || p.lat) return p;
  if (p.res === 'c' && pen.side !== st.poss && st.spot + (+p.y || 0) >= rulesOf(g).len) return p;
  p.pen = {...pen, enf:'prev'};
  return p;
}
const fumbleAllowed = d => d.t === 'run' || (d.t === 'pass' && (d.res === 'c' || d.res === 's' || d.res === 'x')) || ((d.t === 'punt' || d.t === 'ko') && d.res === 'ret');
const getK = (o, path) => path.split('.').reduce((a, k) => a == null ? a : a[k], o);
function setK(o, path, v){ const ks = path.split('.'), last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; }

/* ---------- pad: field builders ---------- */
function fJ(k, label, side, role){
  const v = getK(ui.draft, k) ?? '';
  const nums = role ? recent(side, role) : [];
  return `<div class="fld"><label class="eyebrow" for="f-${k}">${label} · ${esc(ab(side))}</label>
    <input class="inp" id="f-${k}" data-k="${k}" data-side="${side}" inputmode="numeric" autocomplete="off" maxlength="2" placeholder="#" value="${esc(v)}">
    <div class="who" data-who="${k}">${esc(rosterName(side, v))}</div>
    ${nums.length ? `<div class="chips">${nums.map(n => `<button type="button" class="chip" data-chip="${k}" data-v="${n}" title="${esc(rosterName(side, n))}">#${n}</button>`).join('')}</div>` : ''}</div>`;
}
function fN(k, label, ph = ''){
  return `<div class="fld"><label class="eyebrow" for="f-${k}">${label}</label>
    <input class="inp" id="f-${k}" data-k="${k}" inputmode="numeric" autocomplete="off" placeholder="${esc(ph)}" value="${esc(getK(ui.draft, k) ?? '')}"></div>`;
}
function seg(k, opts){
  const v = getK(ui.draft, k);
  return `<div class="seg" role="group">${opts.map(([val, lab]) => `<button type="button" data-seg="${k}" data-v="${val}" aria-pressed="${String(v) === String(val)}">${esc(lab)}</button>`).join('')}</div>`;
}
const fSeg = (k, label, opts) => `<div class="fld"><span class="eyebrow">${label}</span>${seg(k, opts)}</div>`;
// Return yards with Gain or Loss beside them as on a run: caught at the 25 and brought back to the 23 is a return
// for a loss of 2, and a phone's number pad has no minus key. Kick returns, and since 2026-11-28 interception and
// fumble returns too (Chuck: "we should have negative return yards on interceptions fumbles").
function fRY(k = 'ry', label = 'Return yards'){
  return `<div class="fld"><label class="eyebrow" for="f-${k}">${label}</label><div class="yds">${seg(k + 'n', [['gain', 'Gain'], ['loss', 'Loss']])}
    <input class="inp" id="f-${k}" data-k="${k}" inputmode="numeric" autocomplete="off" placeholder="0" value="${esc(getK(ui.draft, k) ?? '')}"></div></div>`;
}
function fYds(){
  return `<div class="fld"><label class="eyebrow" for="f-y">Yards</label><div class="yds">${seg('yn', [['gain', 'Gain'], ['loss', 'Loss']])}
    <input class="inp" id="f-y" data-k="y" inputmode="numeric" autocomplete="off" placeholder="0" value="${esc(ui.draft.y)}">
    <button type="button" class="tdbtn" data-td title="Fill in the yards to the goal line">TD</button></div></div>`;
}
const tog = (k, label, cls = '') => `<button type="button" class="tog ${cls}" data-tog="${k}" aria-pressed="${!!getK(ui.draft, k)}"><span class="box"></span>${label}</button>`;
const row = (...a) => `<div class="row">${a.join('')}</div>`;

function fumbleFields(){
  const st = ui.ctx.st, d = ui.draft, F = d.fum, carrier = d.t === 'punt' || d.t === 'ko' || (d.t === 'pass' && d.res === 'x') ? other(st.poss) : st.poss;
  const how = (holder, k) => fSeg(k, k === 'fum.lost' ? 'Fumble' : 'Fumbled again', [['lost', `Lost to ${ab(other(holder))}`], ['kept', `${ab(holder)} kept it`], ['ez', 'Out of the end zone']]);
  const lost = F.lost === 'lost', recSide = lost ? other(carrier) : carrier;
  let h = how(carrier, 'fum.lost');
  if (F.lost === 'ez') return `<div class="sub">${h}<p class="hint">Out of bounds beyond a goal line with nobody on it: a touchback through their end zone, a safety out of your own.</p></div>`;
  h += row(fJ('fum.by', 'Recovered by', recSide), fJ('fum.ff', 'Forced by', other(carrier)), fRY('fum.ry', lost ? 'Return yards' : 'Advanced'));
  h += `<div class="checks">${tog('fum.atOn', 'Recovered somewhere else')}${lost ? tog('fum.td', 'Returned for a TD') : ''}${tog('fum.twice', 'Fumbled again')}</div>`;
  if (F.atOn) h += row(fSeg('fum.at.side', 'Recovered at', [['A', ab('A')], ['H', ab('H')]]), fN('fum.at.n', 'Yard line', ''));
  if (F.twice){
    const h1 = lost ? other(carrier) : carrier, T = F.then;
    h += `<div class="sub">${how(h1, 'fum.then.lost')}${T.lost === 'ez' ? ''
      : row(fJ('fum.then.by', 'Recovered by', T.lost === 'lost' ? other(h1) : h1), fRY('fum.then.ry', T.lost === 'lost' ? 'Return yards' : 'Advanced'))}</div>`;
  }
  return `<div class="sub">${h}<p class="hint">Enter the play's yards to where the ball came loose.</p></div>`;
}
const ENF_HINT = {
  prev:'The play is wiped out and its stats don’t count. Yards are marked off from the previous spot.',
  end:'A run and its stats count, then the yards are marked off from where it ended. For a foul downfield, enter the run’s yards only up to the spot of the foul. A pass is wiped out and marked off from the previous spot.',
  dec:'The play stands. The foul is noted but not charged.',
  off:'Fouls by both teams cancel and the down is replayed.',
  acc:'Marked off from the current spot. Half the distance to the goal applies automatically.',
  dead:'Marked off after the first flag, from wherever it left the ball. Half the distance applies automatically.'};
function flagFields(standalone, K = 'pen'){
  const pn = ui.draft[K];
  const enf = K === 'pen2' ? [['dead', 'After the first'], ['dec', 'Declined']]
    : standalone ? [['acc', 'Accepted'], ['off', 'Offsetting']] : [['prev', 'Replay down'], ['end', 'Add to play'], ['dec', 'Declined'], ['off', 'Offsetting']];
  return `<div class="sub ${standalone ? '' : 'flag'}">${K === 'pen2' ? '<h4 class="eyebrow">Second flag</h4>' : ''}
    ${row(fSeg(`${K}.side`, 'Against', [['A', ab('A')], ['H', ab('H')]]),
      `<div class="fld"><label class="eyebrow" for="f-${K}.name">Foul</label><select class="inp" id="f-${K}.name" data-k="${K}.name">${PENALTIES.map(x => `<option ${x.name === pn.name ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>`)}
    ${row(fN(`${K}.y`, 'Yards', '0'), fJ(`${K}.n`, 'Player', pn.side))}
    <div class="checks">${tog(`${K}.a`, 'Automatic 1st down')}${tog(`${K}.l`, 'Loss of down')}${tog(`${K}.ko`, 'On the kickoff')}</div>
    ${fSeg(`${K}.enf`, 'Enforcement', enf)}
    <p class="hint">${ENF_HINT[pn.enf] || ''}</p>${K === 'pen' && pn.enf !== 'off' ? `<div class="checks">${tog('pen2On', 'Second flag')}</div>` : ''}</div>${K === 'pen' && ui.draft.pen2On && pn.enf !== 'off' ? flagFields(standalone, 'pen2') : ''}`;
}
function extras(){
  const d = ui.draft;
  let h = '<div class="more"><div class="checks">';
  const ladder = d.t === 'run' || (d.t === 'pass' && d.res === 'c');   // a lateral after a run, or after a catch (hook and ladder)
  if (ladder) h += tog('latOn', 'Lateral');
  if (fumbleAllowed(d)) h += tog('fumOn', 'Fumble');
  h += tog('penOn', 'Flag on the play', 'flagtog') + '</div>';
  // A lateral: the first carrier keeps the yards up to the pitch, the second gets the rest. A fumble after it is his.
  if (ladder && d.latOn) h += `<div class="sub">${row(fJ('lat.r', 'Lateral to', ui.ctx.st.poss, d.t === 'pass' ? 'rec' : 'rush'), fN('lat.y', 'His yards', '0'))}</div>`;
  if (fumbleAllowed(d) && d.fumOn) h += fumbleFields();
  if (d.penOn) h += flagFields(false);
  return h + '</div>';
}

// A muffed kick: who dropped it, which team fell on it, and who. The kicking team's recovery is a turnover; the
// receiving team's own is just their ball where it happened.
function muffFields(K, Rr, hint){
  const mine = String(ui.draft.mr) === 'true';
  return row(fJ('by', 'Muffed by', Rr), fJ('ret', 'Recovered by', mine ? Rr : K))
    + fSeg('mr', 'Recovering team', [['', `${ab(K)} (kicking team)`], ['true', `${ab(Rr)} (receiving team)`]]) + `<p class="hint">${hint}</p>`;
}
function formHtml(){
  const st = ui.ctx.st, d = ui.draft, O = st.poss, D = other(O);
  switch (d.t){
    case 'run':
      return row(fJ('r', 'Ball carrier', O, 'rush')) + fYds() + row(fJ('tk.0', 'Tackle', D, 'def'), fJ('tk.1', 'Assist', D)) + extras();
    case 'pass': {
      let h = row(fJ('qb', 'Passer', O, 'qb')) + fSeg('res', 'Result', [['c', 'Complete'], ['i', 'Incomplete'], ['x', 'Intercepted'], ['s', 'Sacked']]);
      if (d.res === 'c') h += row(fJ('to', 'Receiver', O, 'rec')) + fYds() + row(fJ('tk.0', 'Tackle', D, 'def'), fJ('tk.1', 'Assist', D));
      if (d.res === 'i') h += row(fJ('to', 'Intended for', O, 'rec'), fJ('pbu', 'Broken up by', D));
      if (d.res === 'x') h += row(fJ('ib', 'Intercepted by', D, 'def'), fN('at', 'Yards past the line', '0'), fRY());
      if (d.res === 's') h += row(fJ('by.0', 'Sacked by', D, 'def'), fJ('by.1', 'Shared with', D), fN('sy', 'Yards lost', '0'));
      return h + extras();
    }
    case 'punt': {
      let h = row(fJ('k', 'Punter', O, 'punt'), d.res === 'tb' || d.res === 'blk' ? '' : fN('d', 'Punt yards', '0'));
      h += fSeg('res', 'Result', [['ret', 'Returned'], ['fc', 'Fair catch'], ['down', 'Downed'], ['oob', 'Out of bounds'], ['tb', 'Touchback'], ['muff', 'Muffed'], ['blk', 'Blocked']]);
      if (d.res === 'ret') h += row(fJ('ret', 'Returner', D, 'ret'), fRY()) + row(fJ('tk.0', 'Tackle', O, 'def'), fJ('tk.1', 'Assist', O)) + `<div class="checks">${tog('oob', 'Returner went out of bounds')}</div>`;
      if (d.res === 'fc') h += row(fJ('ret', 'Caught by', D, 'ret'));
      if (d.res === 'muff') h += muffFields(O, D, 'Punt yards to where it was muffed.');
      if (d.res === 'blk') h += row(fJ('by', 'Blocked by', D), `<div class="fld">${tog('saf', 'Out of the end zone: safety')}</div>`)
        + (d.saf ? '' : fSeg('own', 'Recovering team', [['', `${ab(D)} (blocking team)`], ['true', `${ab(O)} (punting team)`]])
          + (String(d.own) === 'true' ? row(fN('b', 'Recovered, yds behind line', '0'), fJ('ret', 'Recovered by', O))
            : (d.ez === true || d.ez === 'true' ? row(fJ('ret', 'Recovered by', D)) : row(fN('b', 'Recovered, yds behind line', '0'), fJ('ret', 'Recovered by', D), fN('ry', 'Return yards', '0')))
              + `<div class="checks">${tog('ez', 'Recovered in the end zone: touchdown')}</div>`));
      return h + extras();
    }
    case 'ko': {
      const K = st.poss, Rr = other(K);
      let h = row(fJ('k', 'Kicker', K, 'kick'), d.res === 'tb' || d.res === 'oob' ? '' : fN('d', 'Kick yards', '0'));
      h += fSeg('res', 'Result', [['ret', 'Returned'], ['tb', 'Touchback'], ['fc', 'Fair catch'], ['down', 'Downed'], ['oob', 'Out of bounds'], ['onside', 'Onside recovery'], ['muff', 'Muffed']]);
      if (d.res === 'ret') h += row(fJ('ret', 'Returner', Rr, 'ret'), fRY()) + row(fJ('tk.0', 'Tackle', K, 'def'), fJ('tk.1', 'Assist', K)) + `<div class="checks">${tog('oob', 'Returner went out of bounds')}</div>`;
      if (d.res === 'muff') h += muffFields(K, Rr, 'Kick yards to where it was muffed.');
      if (d.res === 'fc') h += row(fJ('ret', 'Caught by', Rr, 'ret'));
      if (d.res === 'onside') h += row(fJ('ret', 'Recovered by', K));
      if (d.res === 'oob') h += `<div class="checks">${tog('rk', 'Kick again, 5 yards back')}</div>`;
      h += `<p class="hint">Kick yards count from the ${esc(R.yl(K, st.kickFrom))}. Out of bounds gives ${esc(ab(Rr))} the ball 25 yards beyond the kicking line (its ${ui.ctx.FL - rulesOf(g).kickFrom - NFHS.oobFreeKick} on a normal kickoff).</p>`;
      return h + extras();
    }
    case 'fg': {
      const auto = Math.round(ui.ctx.FL - st.spot + NFHS.fgExtra);
      let h = row(fJ('k', 'Kicker', O, 'kick'), fN('d', 'Distance', String(auto)));
      h += fSeg('res', 'Result', [['good', 'Good'], ['miss', 'No good'], ['blk', 'Blocked']]);
      if (d.res === 'miss') h += `<p class="hint">Under NFHS rules a missed field goal is a touchback, so ${esc(ab(D))} takes over at its ${rulesOf(g).tb}.</p>`;
      if (d.res === 'blk') h += row(fJ('by', 'Blocked by', D), fN('b', 'Recovered, yds behind line', '0')) + row(fJ('ret', 'Recovered by', D), fN('ry', 'Return yards', '0'));
      return h + extras();
    }
    case 'try': {
      let h = fSeg('kind', 'Try', [['kick', 'Kick · 1'], ['run', 'Run · 2'], ['pass', 'Pass · 2']]);
      if (d.kind === 'kick') h += row(fJ('k', 'Kicker', O, 'kick')) + fSeg('res', 'Result', [['good', 'Good'], ['miss', 'No good'], ['blk', 'Blocked']]);
      if (d.kind === 'run') h += row(fJ('r', 'Ball carrier', O, 'rush')) + fSeg('res', 'Result', [['good', 'Good'], ['miss', 'No good']]);
      if (d.kind === 'pass') h += row(fJ('qb', 'Passer', O, 'qb'), fJ('to', 'Receiver', O, 'rec')) + fSeg('res', 'Result', [['good', 'Good'], ['miss', 'No good']]);
      h += `<div class="more"><div class="checks">${tog('penOn', 'Flag on the play', 'flagtog')}</div>${d.penOn ? flagFields(false) : ''}</div>`;
      return h + '<p class="hint">NFHS try is snapped from the 3-yard line. If the defense takes the ball, the try is over.</p>';
    }
    case 'pen': return flagFields(true);
    case 'to': return `<div class="tobtns">${['A', 'H'].map(s => `<button type="button" class="btn" data-timeout="${s}" ${st.to[s] ? '' : 'disabled'}>Timeout ${esc(ab(s))}<br><small class="num">${st.to[s]} left</small></button>`).join('')}</div>
      <p class="hint">NFHS: three timeouts per half, one per team in each overtime period. Recording a timeout stops the clock.</p>`;
    case 'note': return `<div class="fld"><label class="eyebrow" for="f-text">Note for the log</label><textarea class="inp" id="f-text" data-k="text" placeholder="Injury timeout, weather delay, measurement…">${esc(d.text)}</textarea></div>`;
  }
  return '';
}

function periodHtml(st){
  if (st.final || ui.editing != null) return '';
  const q = st.q, tie = st.score.A === st.score.H;
  let body;
  if (ui.ask === 'half') body = `<span class="eyebrow">Who kicks off to open the 2nd half?</span><div class="line">${['A', 'H'].map(s => `<button class="btn small" data-endq="${s}">${esc(ab(s))}${s === other(g.set.firstKick) ? ' (usual)' : ''}</button>`).join('')}<button class="linkbtn" data-ask="">Cancel</button></div>`;
  else if (ui.ask === 'ot') body = `<span class="eyebrow">Tied — who has the ball first in overtime?</span><div class="line">${['A', 'H'].map(s => `<button class="btn small" data-endq="${s}">${esc(ab(s))}</button>`).join('')}<button class="linkbtn" data-ask="">Cancel</button></div>`;
  else if (ui.ask === 'final') body = `<span class="eyebrow">End the game now, with the score as it stands?</span><div class="line"><button class="btn small danger" data-final>End game</button><button class="linkbtn" data-ask="">Cancel</button></div>`;
  else if (q > 4) body = `<p class="hint">Overtime ${q - 4}: each team gets a series from the ${rulesOf(g).ot}-yard line. If the defense takes the ball, it is dead and the series is over.</p><div class="line"><button class="linkbtn" data-ask="final">End game early</button></div>`;
  else body = `<div class="line"><button class="btn small" data-endq-ask>End of ${ord(q)} quarter</button><button class="linkbtn" data-ask="final">End game early</button></div>`;
  return `<div class="period">${body}</div>`;
}

// Before the first play, right where the kickoff gets recorded: the coin toss. The winner defers or receives, and
// that decides who kicks off (a winner who receives has the other team kick; one who defers kicks). The engine gives
// the other team the 2nd-half kickoff. Setup's "Opening kickoff by" stays as the plain way to set it.
const tossKicker = t => t && t.win && t.choice ? (t.choice === 'receive' ? other(t.win) : t.win) : null;
function openKickHtml(){
  if (g.plays.length || ui.editing != null || g.sample) return '';
  const t = g.set.toss || {}, k = g.set.firstKick || 'H', name = s => esc(g.teams[s].name || ab(s));
  const say = t.win && t.choice ? `${name(t.win)} ${t.choice === 'defer' ? 'deferred' : 'will receive'}: <b>${name(k)} kicks off</b>, and ${name(other(k))} kicks off the 2nd half.`
    : t.win ? `What did ${name(t.win)} choose?` : `Until the toss is in, ${name(k)} kicks off.`;
  return `<div class="openkick">
    <div class="ok-row"><span class="eyebrow">Coin toss winner</span><div class="seg">${['A', 'H'].map(s => `<button type="button" data-toss-win="${s}" aria-pressed="${t.win === s}">${name(s)}</button>`).join('')}</div></div>
    <div class="ok-row"><span class="eyebrow">Their choice</span><div class="seg">${[['defer', 'Defer'], ['receive', 'Receive']].map(([v, l]) => `<button type="button" data-toss-choice="${v}" aria-pressed="${t.choice === v}">${l}</button>`).join('')}</div></div>
    <p class="hint ok-say">${say}</p></div>`;
}

function renderPad(){
  if (ui.viewer) return;              // the live look-in is read-only
  // Entered from a box score: nothing to record, and Edit opens the box score itself (boxPop), so no pad at all.
  $('#pad').hidden = !!g.box;
  const bp = $('#boxpopbtn'); if (bp) bp.hidden = !g.box;
  if (g.box){ $('#pad').innerHTML = ''; return; }
  const ctx = ui.ctx, st = ctx.st, pad = $('#pad');
  // While editing, the play can become another kind (a pass that was really a run), and its own kind stays on
  // offer even if earlier edits changed the situation. A timeout isn't a play to turn one into.
  const was = ui.editing != null && !ui.ins && g.plays[ui.editing] ? g.plays[ui.editing].t : null;
  const types = was ? [...new Set([was, ...typesFor(st).filter(t => t !== 'to')])] : typesFor(st);
  if (!types.length){
    pad.innerHTML = `<div class="final-card"><span class="eyebrow">Final</span><b class="num">${esc(ab('A'))} ${st.score.A} · ${esc(ab('H'))} ${st.score.H}</b>
      <p class="hint">Everything is saved on this device. Export has the box score and play-by-play to copy.</p>
      <div class="line">${framed ? '' : '<button class="btn small primary" data-xlsx>Download Excel file</button>'}<button class="btn small" data-undo>Undo last to reopen</button></div></div>`;
    return;
  }
  const editing0 = ui.editing != null;
  const bar = !editing0 ? '' : `<div class="editing-bar"><span>${ui.ins ? `Adding a missed play before play ${ui.editing + 1}` : `Editing play ${ui.editing + 1}`}. Everything after it updates.</span><button class="linkbtn" data-cancel-edit>Cancel</button></div>`;
  if (editing0 && !ui.ins ? ui.qedit : ui.mode === 'quick'){
    pad.innerHTML = `${bar}
      ${openKickHtml()}<div class="pad-hd"><span class="eyebrow">${editing0 ? 'Situation before this play' : 'Next play'}</span><span class="sit">${esc(ctx.sit)}</span></div>
      ${quickHtml()}${editing0 && !ui.ins ? '' : '<button class="linkbtn" data-mode="form">Use the full form instead</button>'}${periodHtml(st)}`;
    voicePaint();                     // the pad was redrawn under a mic that is still listening
    return quickPreview();
  }
  if (!types.includes(ui.type)) ui.type = types[0];
  if (!ui.draft || ui.draft.t !== ui.type) ui.draft = blank(ui.type, st);
  const label = t => t === 'ko' && st.kickKind === 'free' ? 'Free kick' : TYPE_LABEL[t];
  const editing = ui.editing != null;
  const noRecord = ui.type === 'to';
  pad.innerHTML = `
    ${bar}
    ${openKickHtml()}
    <div class="pad-hd"><span class="eyebrow">${editing ? 'Situation before this play' : 'Next play'}</span><span class="sit">${esc(ctx.sit)}</span></div>
    <div class="types" role="group" aria-label="Play type">${types.map(t => `<button type="button" class="type" data-type="${t}" aria-pressed="${t === ui.type}">${label(t)}</button>`).join('')}</div>
    <div class="form">${formHtml()}${editing ? row(fN('clkTxt', 'Clock at the snap', '')) : ''}</div>
    ${noRecord ? '' : '<div class="preview" id="preview"></div>'}
    ${noRecord ? '' : `<div class="actions"><button class="btn primary" id="rec">${ui.ins ? 'Add play' : editing ? 'Save changes' : 'Record play'}</button>
      ${editing ? '<button class="btn" data-cancel-edit>Cancel</button>' : `<button class="btn" data-undo ${g.plays.length ? '' : 'disabled'}>Undo last</button>`}</div>`}
    ${editing && !ui.ins ? '' : '<button class="linkbtn" data-mode="quick">Back to quick entry</button>'}
    ${periodHtml(st)}`;
  updatePreview();
}

function updatePreview(){
  const el = $('#preview'); if (!el) return;
  const idx = ui.editing ?? g.plays.length;
  const r = replay({...g, plays:[...g.plays.slice(0, idx), buildPlay(ui.draft)]});
  const last = r.log[r.log.length - 1];
  el.innerHTML = last ? `<span class="eyebrow">Will read</span><div>${last.wiped ? `<s>${esc(last.wiped)}</s> ` : ''}${esc(last.text)}</div><div class="next">Then: ${esc(r.sit)}</div>` : '';
}
/* ================================================================
   Views, dialogs, storage, events.
   ================================================================ */
const qName = q => q <= 4 ? `${ord(q)} Quarter` : `Overtime ${q - 4}`;
const avg = (y, n) => n ? (y / n).toFixed(1) : '0.0';
function tagHtml(tags){
  const seen = new Set();
  return tags.filter(([c, t]) => !seen.has(c + t) && seen.add(c + t)).map(([c, t]) => `<span class="tag ${c}">${esc(t)}</span>`).join('');
}

function teamRows(){
  const S = R.S.team;
  const rows = [
    ['First downs', s => S[s].fd],
    ['Rush · pass · penalty', s => `${S[s].fdR} · ${S[s].fdP} · ${S[s].fdX}`],
    ['Total offense', s => S[s].rushY + S[s].passY],
    ['Plays · yards per play', s => { const n = S[s].rushN + S[s].passA; return `${n} · ${avg(S[s].rushY + S[s].passY, n)}`; }],
    ['Rushes–yards', s => `${S[s].rushN}–${S[s].rushY}`],
    ['Passing yards', s => S[s].passY],
    ['Comp–att–int', s => `${S[s].passC}–${S[s].passA}–${S[s].passInt}`],
    ['Sacked–yards lost', s => `${S[s].sk}–${S[s].skY}`],
    ['Punts–average', s => `${S[s].pnt}–${avg(S[s].pntY, S[s].pnt - S[s].pntBlk)}`],
    ['Punt returns–yards', s => `${S[s].prN}–${S[s].prY}`],
    ['Kick returns–yards', s => `${S[s].krN}–${S[s].krY}`],
    ['Interceptions–return yards', s => `${S[s].intN}–${S[s].intY}`],
    ['Fumbles–lost', s => `${S[s].fum}–${S[s].fumL}`],
    ['Penalties–yards', s => `${S[s].pen}–${fy(S[s].penY)}`],
    ['3rd-down conversions', s => `${S[s].d3m} of ${S[s].d3a}`],
    ['4th-down conversions', s => `${S[s].d4m} of ${S[s].d4a}`]];
  if (S.A.top || S.H.top) rows.push(['Time of possession', s => mmss(S[s].top)]);
  return rows;
}
/* ---------- text export ---------- */
function summaryText(){
  const st = R.st, T = g.teams, lp = (s, n) => String(s).padStart(n), rp = (s, n) => String(s).padEnd(n);
  let out = `${T.A.name} at ${T.H.name}${rulesOf(g).men !== 11 ? ` (${menLabel(rulesOf(g).men)})` : ''}\n${st.final ? 'FINAL' : perLabel(st.q) + (st.q <= 4 ? ' ' + mmss(clockNow()) : '')}\n\n`;
  const cols = lineCols(st);
  out += rp('', 8) + cols.map(i => lp(colLabel(i), 4)).join('') + lp('T', 5) + '\n';
  ['A', 'H'].forEach(s => out += rp(T[s].abbr, 8) + cols.map(i => lp(qCell(st, s, i), 4)).join('') + lp(st.score[s], 5) + '\n');
  out += '\nSCORING\n' + (R.scoring.map(e => `${perLabel(e.q)} ${e.clk != null ? mmss(e.clk) : ''}  ${ab(e.side)} – ${e.desc}  (${T.A.abbr} ${e.A}, ${T.H.abbr} ${e.H})`).join('\n') || 'None') + '\n';
  out += '\n' + rp('TEAM STATS', 28) + lp(T.A.abbr, 10) + lp(T.H.abbr, 10) + '\n';
  teamRows().forEach(([l, f]) => out += rp(l, 28) + lp(f('A'), 10) + lp(f('H'), 10) + '\n');
  ['A', 'H'].forEach(s => {
    const P = Object.values(R.S.pl[s]), nmx = p => p.n === 'team' ? 'TEAM' : rosterName(s, p.n) || '#' + p.n;
    const line = (label, arr) => arr.length ? `${label}: ${arr.join('; ')}\n` : '';
    out += `\n${T[s].name.toUpperCase()}\n`;
    out += line('Passing', P.filter(p => p.pa).sort((a, b) => b.py - a.py).map(p => `${nmx(p)} ${p.pc}-${p.pa}-${p.pint}, ${p.py} yds${p.ptd ? `, ${p.ptd} TD` : ''}`));
    out += line('Rushing', P.filter(p => p.ru).sort((a, b) => b.ry - a.ry).map(p => `${nmx(p)} ${p.ru}-${p.ry}${p.rtd ? `, ${p.rtd} TD` : ''}`));
    out += line('Receiving', P.filter(p => p.re).sort((a, b) => b.rey - a.rey).map(p => `${nmx(p)} ${p.re}-${p.rey}${p.retd ? `, ${p.retd} TD` : ''}`));
    out += line('Tackles', P.filter(p => p.tk + p.ast).sort((a, b) => (b.tk + b.ast) - (a.tk + a.ast)).map(p => `${nmx(p)} ${p.tk + p.ast}`));
    out += line('Interceptions', P.filter(p => p.dint).map(p => `${nmx(p)} ${p.dint}`));
  });
  out += '\nPLAY-BY-PLAY\n'; let q = null;
  R.log.forEach(e => {
    if (e.t === 'set') return;   // where the ball is, not a play
    if (e.q !== q){ out += `\n${qName(e.q).toUpperCase()}\n`; q = e.q; }
    out += `${e.clk != null ? lp(mmss(e.clk), 5) : '     '}  ${e.sit} — ${e.wiped ? `[${e.wiped}] ` : ''}${e.text}\n`;
  });
  return out;
}

/* ---------- dialogs ---------- */
const dlg = () => $('#dlg');
// Embedded viewers (an iframe) block file downloads, so only offer one on a top-level page.
const framed = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
const dlgHead = t => `<div class="dlg-hd"><h2>${t}</h2><button class="x" type="button" data-close aria-label="Close">×</button></div>`;
// Games are kept only by someone signed in (Chuck, 2026-11-27: "You cannot track games unless you're signed in"):
// signed out, nothing here makes or changes a game, so no game can live on one device alone.
const trackLocked = () => {
  if (ui.viewer || sync.user) return false;
  if (sync.state === 'signed-out') return true;
  // No sign-in service at all (no signal at a field): a device already signed in keeps tracking, and its plays go up
  // once it's back. One that never signed in can't start.
  if (sync.state === 'unavailable' || sync.state === 'error'){ try { return localStorage.getItem('pressbox.scorer') !== '1'; } catch (e) { return true; } }
  return false;
};
const LOCKED_DLG = ['new', 'setup', 'box', 'statbox', 'score', 'lines'];
function openDialog(kind){
  if (trackLocked() && LOCKED_DLG.includes(kind)){ toast('Sign in to keep stats'); kind = 'games'; }
  ui.dlg = kind; ui.confirm = null;
  dlg().innerHTML = kind === 'games' ? dlgGames() : kind === 'export' ? dlgExport() : kind === 'share' ? dlgShare() : kind === 'team' ? dlgTeam(ui.teamKey) : kind === 'score' ? dlgScore(ui.qsId) : kind === 'box' ? dlgBox() : kind === 'statbox' ? dlgStatBox() : kind === 'others' ? dlgOthers() : kind === 'lines' ? dlgLines() : kind === 'teams' ? dlgTeams() : kind === 'schools' ? dlgSchools() : dlgSetup(kind === 'new');
  if (!dlg().hasAttribute('open')) showDialog();
  if ($('#s-A-roster')){ ['A', 'H'].forEach(s => { fillSetupRoster(s); const el = $(`#s-${s}-shared`), nm = $(`#s-${s}-name`); if (el && nm) el.innerHTML = sharedHint(s, nm.value.trim()); }); fillSetupFormat(); }
}
// Phones without the pop-up window feature (iPhones before iOS 15.4, among others) get the same box, opened plainly.
function showDialog(){
  const d = dlg();
  if (typeof d.showModal === 'function'){ try { d.showModal(); return; } catch (e) { /* fall through */ } }
  d.classList.add('fallback'); d.setAttribute('open', '');
}
function closeDialog(){
  const d = dlg();
  if (d.hasAttribute('open')){ if (typeof d.close === 'function' && !d.classList.contains('fallback')) d.close(); else d.removeAttribute('open'); }
  d.classList.remove('fallback'); ui.dlg = null; ui.fromSched = null; ui.boxFrom = ui.boxGame = null;
}

// The spots come with the format; Setup only shows them, it doesn't ask.
const ruleHint = men => men === 6
  ? '6-man: 80-yard field, 15 yards for a first down. Field goal 4 points, kicked try 2, run or pass try 1. Kickoff from the 30, touchback at the 15, safety kick from the 15, overtime from the 10.'
  : men === 8
  ? '8-man: 80-yard field, midfield at the 40. Kickoff from the 30, touchback at the 15, safety kick from the 15, overtime from the 10.'
  : '11-man: 100-yard field. Kickoff from the 40, touchback at the 20, safety kick from the 20, overtime from the 10.';
function dlgSetup(isNew){
  // A new game starts 11-man, which nearly every school is; the schools typed in set it from there.
  const src = isNew ? {teams:{A:{name:'', mascot:'', abbr:'', color:'#1F4E9C', roster:{}}, H:{name:'', mascot:'', abbr:'', color:'#B0151B', roster:{}}}, set:{qtr:12, firstKick:'H', men:11}} : g;
  // Started from a scheduled game or quick score: its schools (with anything saved about them) and date.
  const from = isNew && ui.fromSched ? qsLib()[ui.fromSched] : null;
  if (from && from.teams) ['A', 'H'].forEach(s => { const t = findTeam(from.teams[s].name) || {};
    src.teams[s] = {name:from.teams[s].name, mascot:t.mascot || listMascot(from.teams[s].name), abbr:t.abbr || from.teams[s].abbr, color:t.color || from.teams[s].color, roster:t.roster || {},
      rec:from.teams[s].rec || '', hrec:from.teams[s].hrec || ''}; });
  const ru = rulesOf(src);
  const rosterTxt = s => rosterToText(src.teams[s].roster);
  const teamRow = (s, label) => `<div class="grp"><h3>${label}</h3><div class="teamset">
      <div class="fld"><label class="eyebrow" for="s-${s}-name">School</label>${schoolPicker(`s-${s}-name`, src.teams[s].name, s === 'A' ? 'Visiting school' : 'Home school')}</div>
      <div class="fld"><label class="eyebrow" for="s-${s}-mascot">Mascot</label><input class="inp" id="s-${s}-mascot" value="${esc(src.teams[s].mascot || '')}" placeholder="e.g. Bulldogs"></div>
      <div class="fld"><label class="eyebrow" for="s-${s}-abbr">Short</label><input class="inp" id="s-${s}-abbr" maxlength="5" value="${esc(src.teams[s].abbr)}" placeholder="${s === 'A' ? 'VIS' : 'HOME'}"></div>
      <div class="fld"><label class="eyebrow" for="s-${s}-key">Letter</label><input class="inp" id="s-${s}-key" maxlength="2" autocapitalize="characters" value="${esc(src.teams[s].key || '')}" placeholder="${esc(keyHint(src, s))}" title="The letter (or two) you type for this team in shorthand"></div>
      <div class="fld"><label class="eyebrow" for="s-${s}-color">Color</label><input type="color" id="s-${s}-color" value="${esc(src.teams[s].color)}"></div></div>
      <div class="fld"><label class="eyebrow" for="s-${s}-roster">Roster, optional · one player per line, number then name · home/road numbers: 7/82</label>
      <textarea class="inp" id="s-${s}-roster" rows="4" placeholder="7 Cole Brandt&#10;22 Mason Ortiz">${esc(rosterTxt(s))}</textarea><div class="hint" id="s-${s}-lib"></div>
      <div class="hint" id="s-${s}-shared">${sharedHint(s, src.teams[s].name)}</div></div></div>`;
  return `${dlgHead(isNew ? 'New game' : 'Game setup')}<div class="dlg-bd">${teamRow('A', 'Visitors')}${teamRow('H', 'Home')}
    <div class="grp"><h3>Rules</h3>
      <div class="fld"><span class="eyebrow">Game</span><div class="seg" id="s-men"${isNew ? '' : ' data-picked="1"'}>${[[11, '11-man · 100 yards'], [8, '8-man · 80 yards'], [6, '6-man · 80 yards']].map(([m, l]) => `<button type="button" data-men="${m}" aria-pressed="${ru.men === m}">${l}</button>`).join('')}</div></div>
      <div class="row">
      <div class="fld"><span class="eyebrow">Opening kickoff by</span><div class="seg" id="s-kick">${['A', 'H'].map(s => `<button type="button" data-kick="${s}" aria-pressed="${src.set.firstKick === s}">${s === 'A' ? 'Visitors' : 'Home'}</button>`).join('')}</div></div>
      <div class="fld"><label class="eyebrow" for="s-qtr">Quarter, minutes</label><input class="inp" id="s-qtr" inputmode="numeric" value="${src.set.qtr}"></div></div>
      <div class="fld"><label class="eyebrow" for="s-date">Game date · sets its week on the scoreboard</label><input class="inp" type="date" id="s-date" value="${from && from.date ? from.date : isNew ? ymd(new Date()) : ymd(gameDay(g))}"></div>
      <p class="hint" id="s-rulehint">${ruleHint(ru.men)}</p>
      ${isNew ? quietNow() ? publicBox(false) : `<label style="display:flex;align-items:center;gap:8px;margin-top:10px;font:500 14px/1.3 var(--sans)"><input type="checkbox" id="s-private"> Keep this game private: off the scoreboard, with no live link</label>` : ''}</div></div>
    <div class="dlg-ft"><button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn primary" data-save-setup="${isNew ? 1 : 0}">${isNew ? 'Start game' : 'Save'}</button></div>`;
}
function saveSetup(isNew){
  const v = id => $('#' + id).value.trim();
  const parseRoster = parseRosterText;
  if (!v('s-A-name') || !v('s-H-name')) return toast('Type both schools');
  // A school not on the list is checked against the ones that are ("Did you mean …?") before the game starts.
  if (!schoolsSettled(['s-A-name', 's-H-name'], () => saveSetup(isNew))) return;
  // The boxes are gone, so a record already on this game is kept as it was.
  const was = (s, k) => (!isNew && g && g.teams && g.teams[s] && g.teams[s][k]) || '';
  const team = (s, def) => {
    const name = v(`s-${s}-name`) || def;
    return {name, mascot:v(`s-${s}-mascot`), abbr:(v(`s-${s}-abbr`) || name.replace(/[^A-Za-z]/g, '').slice(0, 4)).toUpperCase(),
      key:(v(`s-${s}-key`).match(/[A-Za-z]/) || [''])[0].toUpperCase(), color:$(`#s-${s}-color`).value, roster:parseRoster($(`#s-${s}-roster`).value),
      rec:recValue('s', s, 'rec', was(s, 'rec')), hrec:recValue('s', s, 'hrec', was(s, 'hrec'))};
  };
  const kick = $('#s-kick [aria-pressed="true"]');
  // Only the format is saved; its kickoff, touchback, safety and overtime spots come from FORMATS.
  const menBtn = $('#s-men [aria-pressed="true"]'), men = menBtn ? +menBtn.dataset.men : 11;
  const set = {qtr:clamp(parseInt(v('s-qtr')) || 12, 1, 20), men, firstKick:kick ? kick.dataset.kick : 'H'};
  if (!isNew && g.set.toss && tossKicker(g.set.toss) === set.firstKick) set.toss = g.set.toss;   // changed by hand: the toss no longer says
  const teams = {A:team('A', 'Visitors'), H:team('H', 'Home')};
  const keptA = rememberTeam(teams.A), keptH = rememberTeam(teams.H);
  if (isNew ? !quietNow() || markedPublic() : g.share || !quietGame(g)){ shareRoster(teams.A); shareRoster(teams.H); }   // up for everyone to use, when signed in
  if (keptA || keptH) syncTeams();
  const date = /^\d{4}-\d\d-\d\d$/.test(v('s-date')) ? v('s-date') : ymd(new Date());
  // New games go live by default: on the scoreboard, with a link fans can follow (its card opens once plays come in).
  // The scorer keeps one to themselves with "Keep this game private", or Live → Make private later.
  // Between seasons it's the other way round: private unless marked public (0-site.js).
  const keepPrivate = quietNow() ? !markedPublic() : !!($('#s-private') && $('#s-private').checked);
  if (isNew){ g = {id:'g' + Date.now().toString(36), created:Date.now(), date, teams, set, plays:[], clk:{s:set.qtr * 60, run:false, at:0}, share:!keepPrivate}; resetUi(); }
  else { if (!g.plays.length && set.qtr !== g.set.qtr) g.clk = {s:set.qtr * 60, run:false, at:0}; Object.assign(g, {teams, set, date}); }
  save(); closeDialog(); refresh();
  // Signed out, a change stays on this device and the scoreboards keep the old copy: say so (Chuck, 2026-10-17:
  // Winfield-Buhler's date "won't change" — it had, on his device only).
  toast(!sync.user && !g.sample ? 'Saved on this device only. Sign in under Games to put it on the scoreboards.' : isNew ? (g.share ? 'Game started' : 'Private game started') : 'Setup saved');
}

// The quarter-by-quarter summary, typed by hand: for a game the play-by-play doesn't tell the whole story of —
// one stopped by the 45-point rule, or picked up partway through.
function dlgLines(){
  const st = R.st, T = g.teams, cell = (s, i) => { const v = st.lines[s][i]; return v == null ? '' : v; };
  const row = (s, label) => `<div class="ls-row"><div class="ls-team">${teamMark(s, 22)}<b>${esc(T[s].abbr || T[s].name)}</b><span>${esc(label)}</span></div>
    ${[0, 1, 2, 3, 4].map(i => `<div class="fld"><label class="eyebrow" for="ls-${s}-${i}">${i < 4 ? i + 1 : 'OT'}</label>
      <input class="inp" id="ls-${s}-${i}" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" value="${cell(s, i)}" placeholder="—"></div>`).join('')}</div>`;
  return `${dlgHead('Line score')}<div class="dlg-bd">
    <p class="hint">What you type here becomes the line score and the final score, in place of what the plays add up to.
      <b>Leave a quarter blank if it was never played</b> — an 8-man game stopped by the 45-point rule, say — and it shows an X.</p>
    <div class="ls-edit">${row('A', 'Visitors')}${row('H', 'Home')}</div></div>
    <div class="dlg-ft">${g.lines ? '<button type="button" class="btn danger" data-lines-clear style="margin-right:auto">Use the plays instead</button>' : ''}
      <button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn primary" data-lines-save>Save</button></div>`;
}
function saveLines(){
  const read = (s, i) => { const el = $(`#ls-${s}-${i}`), v = el ? el.value.trim() : ''; return v === '' ? null : clamp(parseInt(v, 10) || 0, 0, 199); };
  const L = {A:[0, 1, 2, 3, 4].map(i => read('A', i)), H:[0, 1, 2, 3, 4].map(i => read('H', i))};
  if (![...L.A, ...L.H].some(v => v != null)) return toast('Type at least one quarter, or cancel');
  g.lines = L; save(); closeDialog(); refresh();
  toast(`Line score saved · ${ab('A')} ${R.st.score.A}, ${ab('H')} ${R.st.score.H}`);
}
function clearLines(){ delete g.lines; save(); closeDialog(); refresh(); toast('Back to the play-by-play'); }

const savedWhere = () => `Every game is saved in this browser${sync.user ? ' and to your Google account' : ''}. Export makes a backup you can keep anywhere.`;
// Each game's replay, kept until the game changes: the Games list replays every game on the device to show its score.
const gamesMemo = new Map();
const replayOnce = x => { const k = `${x.id}:${x.updated || 0}:${(x.plays || []).length}`; let r = gamesMemo.get(k); if (!r){ r = replay(x); gamesMemo.set(k, r); } return r; };
function dlgGames(){
  // A record without teams (half-written, or part-way in from another device) is skipped rather than shown.
  const list = Object.values(db.games).filter(x => x && x.teams && x.teams.A && x.teams.H).sort((a, b) => (b.updated || 0) - (a.updated || 0));
  // The newest 50, then 100 more at a tap: each row's score is worked out from its game, and 1,150 of them at once held a
  // phone up for ten seconds at every sign-in (2026-12-30).
  const max = ui.gamesMax || 50;
  const items = list.slice(0, max).map(x => { const r = replayOnce(x);
    return `<div class="gitem"><div><b>${esc(x.teams.A.abbr)} ${r.st.score.A} at ${esc(x.teams.H.abbr)} ${r.st.score.H}</b>${x.id === g.id ? '<span class="cur-tag">Open</span>' : ''}${x.sample ? '<span class="cur-tag" style="color:var(--flag-ink)">Sample</span>' : ''}${x.foreign ? '<span class="cur-tag" style="color:var(--flag-ink)">Someone else’s</span>' : ''}
      <div class="meta">${esc(x.teams.A.name)} at ${esc(x.teams.H.name)} · ${rulesOf(x).men !== 11 ? menLabel(rulesOf(x).men) + ' · ' : ''}${gameDay(x).toLocaleDateString()} · ${r.st.final ? 'Final' : perLabel(r.st.q)} · ${x.box ? 'box score' : `${x.plays.length} plays`}</div></div>
      <div class="acts">${x.id !== g.id ? `<button class="btn small" data-open-game="${x.id}">Open</button>` : ''}<button class="btn small danger" data-del-game="${x.id}">${ui.confirm === 'g:' + x.id ? 'Tap again' : 'Delete'}</button></div></div>`; }).join('');
  // The buttons sit at the top, under the title, so New game is there without scrolling past every saved game.
  // Others and Schools are the admin's, and live here rather than on the tracker's bar (Chuck, 2026-10-24: the bar was
  // cluttered — "This is what we had and I want it back": Live, Games, Teams, Setup, Line score, Edit).
  const adm = !!(sync.user && sync.user.uid === ADMIN_UID);
  return `${dlgHead('Games')}<div class="dlg-ft top"><button class="btn" data-open="export">Export</button>${adm ? '<button class="btn" data-open="others">Others</button><button class="btn" data-open="schools">Schools</button>' : ''}<span style="margin-right:auto"></span><button class="btn" data-box-new>Paste a box score</button><button class="btn primary" data-open="new">New game</button></div>
    <div class="dlg-bd">${syncBlock()}${typeof turboBlock === 'function' ? turboBlock() : ''}<div class="grp"><h3>Games</h3><div class="glist">${items}</div>${list.length > max ? `<button type="button" class="btn" data-games-more>Show more (${list.length - max})</button>` : ''}</div>
    <p class="hint" id="g-saved">${savedWhere()}</p></div>`;
}
// The live look-in: a link anyone can open to watch this game, read-only.
function dlgShare(){
  // The game's own link. (Its preview page, gameLink(), only exists once the preview job has made it; the game page
  // switches its address to that when it does.)
  const link = `${location.origin}${location.pathname}?game=${encodeURIComponent(g.id)}`;
  let body;
  if (g.sample) body = '<p class="hint">The sample game can’t go live. Start a real game to go live.</p>';
  else if (sync.state === 'unavailable') body = '<p class="hint">Live games work from your own site (football.pressrowlive.com), where games sync to your Google account.</p>';
  else if (!sync.user) body = `<div class="acct"><div><b>Sign in to go live</b><p class="hint">A live game is read from your account, so sign in with Google first. Until then it stays on this device.</p></div>
    <button class="btn small primary" data-signin>Sign in with Google</button></div>`;
  else body = `<div class="acct"><div><b>${g.share ? 'Live on the scoreboard' : 'Private'}</b>
      <p class="hint">${g.share ? 'Fans can watch the score, play-by-play and stats update as you enter plays, from the scoreboard or this link. They can’t change anything.'
        : 'Only you can see this game. Go live to put it on the scoreboard, with a link fans can follow.'}</p></div>
      <button class="btn small ${g.share ? '' : 'primary'}" data-share="${g.share ? 'off' : 'on'}">${g.share ? 'Make private' : 'Go live'}</button></div>
    ${g.share ? `<div class="fld"><label class="eyebrow" for="x-link">Link to share</label><input class="inp" id="x-link" readonly value="${esc(link)}" style="font:500 15px/1.2 Barlow,sans-serif"></div>
      <div class="line"><button class="btn small" data-copy="x-link">Copy link</button><a class="btn small" href="${esc(link)}" target="_blank" rel="noopener">Open the viewer</a></div>
      <p class="hint">Viewers see any roster names you’ve entered. Making it private takes it off the scoreboard and stops the link right away.</p>` : ''}`;
  return `${dlgHead('Live or private')}<div class="dlg-bd">${body}</div>`;
}
function dlgExport(){
  return `${dlgHead('Export')}<div class="dlg-bd">
    <div class="grp"><h3>Excel workbook</h3><p class="hint">Line score, team stats, every player stat group, drives and the full play-by-play, one sheet each.</p>
      <div class="line">${framed ? '<span class="hint">Excel downloads work on your own site.</span>' : '<button class="btn small primary" data-xlsx>Download Excel file</button>'}</div></div>
    <div class="grp"><h3>Box score and play-by-play</h3><textarea class="inp num" id="x-txt" rows="8" readonly style="font:13px/1.35 ui-monospace,Menlo,Consolas,monospace">${esc(summaryText())}</textarea>
      <div class="line"><button class="btn small" data-copy="x-txt">Copy text</button><button class="btn small" data-print>Print</button></div></div>
    <div class="grp"><h3>Back up this game</h3><p class="hint">A backup restores the game on any device through Import below.</p>
      <div class="line">${framed ? '' : '<button class="btn small" data-download>Download backup</button>'}<button class="btn small" data-copy="x-json">Copy backup text</button></div>
      <textarea class="inp" id="x-json" rows="3" readonly hidden>${esc(JSON.stringify(g))}</textarea></div>
    <div class="grp"><h3>Import a game</h3><p class="hint">A Press Box backup, or a newspaper box score (line score, scoring plays, then RUSHING, PASSING, RECEIVING).</p>
      <textarea class="inp" id="x-imp" rows="3" placeholder="Paste a backup or a box score here"></textarea>
      <div class="line"><button class="btn small" data-import>Import pasted text</button><label class="btn small">Choose file<input type="file" id="x-file" accept=".json,application/json" hidden></label></div></div></div>`;
}
function copyFrom(id){
  const el = $('#' + id), text = el.value;
  const fallback = () => { el.hidden = false; el.focus(); el.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) {} toast(ok ? 'Copied' : 'Text selected — copy it from the box'); };
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast('Copied'), fallback); else fallback();
}
function download(){
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(g, null, 1)], {type:'application/json'}));
  a.download = `${g.teams.A.abbr}-at-${g.teams.H.abbr}-${new Date(g.created).toISOString().slice(0, 10)}.json`.toLowerCase();
  document.body.appendChild(a); a.click(); a.remove();
  toast('Backup saved');
}
function importText(txt){
  let x; try { x = JSON.parse(txt); } catch (e) {
    // Not a backup: a newspaper box score pasted here goes to the box-score window, ready to save.
    if (parseBox(txt).ok){ ui.boxFrom = ui.boxGame = null; openDialog('box'); $('#bx-txt').value = txt; $('#bx-prev').innerHTML = boxPreview(parseBox(txt)); return; }
    toast('That isn’t a backup or a box score. A box score needs its line score, like “Andover 7 7 8 10 — 32”.'); return;
  }
  if (!x || !x.teams || !Array.isArray(x.plays)){ toast('That backup is missing its teams or plays'); return; }
  x.id = 'g' + Date.now().toString(36); x.clk = x.clk || {s:(x.set?.qtr || 12) * 60, run:false, at:0}; x.set = x.set || {qtr:12, ot:10, firstKick:'H'};
  g = x; resetUi(); save(); closeDialog(); refresh(); toast('Game imported');
}
// Print draws the box-score sheet (11b-print.js) into its own box, the only thing shown while printing.
// It's cleared after the print dialog closes; a phone's print sheet doesn't block, so that waits for afterprint.
function printAll(){
  closeDialog();
  let el = document.getElementById('printsheet');
  if (!el){ el = document.createElement('div'); el.id = 'printsheet'; document.body.appendChild(el); }
  el.innerHTML = printSheet(); document.body.classList.add('printing');
  window.addEventListener('afterprint', () => { document.body.classList.remove('printing'); el.innerHTML = ''; }, {once:true});
  window.print();
}

/* ---------- storage ---------- */
// Everything downstream assumes a game has two teams, a list of plays and a clock. One record saved half-written —
// or arrived part-way from another device — used to take the whole page down on the way in, so they're dropped or
// patched up here, where games enter memory, instead of guarding every place that reads one.
function soundGame(x){
  if (!x || typeof x !== 'object' || !x.teams || !x.teams.A || !x.teams.H) return null;
  if (!Array.isArray(x.plays)) x.plays = [];
  if (!x.set || typeof x.set !== 'object') x.set = {qtr:12, men:11, firstKick:'H'};
  if (!x.clk || typeof x.clk !== 'object') x.clk = {s:(x.set.qtr || 12) * 60, run:false, at:0};
  return x;
}
function load(){
  try {
    const d = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (!d || !d.games) return;
    const games = {}, dropped = [];
    Object.entries(d.games).forEach(([id, x]) => { const ok = soundGame(x); if (ok) games[id] = ok; else dropped.push(id); });
    d.games = games; db = d;
    try { storeRev = +(localStorage.getItem(STORE + '.rev') || 0); } catch (e) {}
    if (dropped.length) persist();   // don't let a bad record come back on the next load
  } catch (e) {}
}
// Several tracker tabs share one saved list. Each used to write its own copy over the whole thing, so an old tab
// could wipe a game another tab was keeping (Chuck, 2026-11-27: the 2A title game, gone from Safari). Now a tab that
// sees another tab has written since takes those games in first (the newer copy of a game wins), and a game deleted
// here stays deleted.
const goneIds = new Set();
let storeRev = 0;
function mergeStored(){
  try {
    const rev = +(localStorage.getItem(STORE + '.rev') || 0);
    if (rev === storeRev) return false;
    const d = JSON.parse(localStorage.getItem(STORE) || 'null');
    storeRev = rev;
    if (!d || !d.games) return false;
    let changed = false;
    for (const [id, x] of Object.entries(d.games)){
      if (goneIds.has(id) || !x || !x.teams) continue;
      const mine = db.games[id];
      if (!mine || (x.updated || 0) > (mine.updated || 0)){ const ok = soundGame(x); if (ok){ db.games[id] = ok; if (g && g.id === id && g !== ok) g = ok; changed = true; } }
    }
    return changed;
  } catch (e) { return false; }
}
// A browser keeps about 5 MB for a site (half that on an iPhone), and an account can hold more games than fit. Then the
// device keeps the open game, everything the account doesn't have yet, and the newest of the rest; the others are in the
// account and come back at sign-in. Until the account has answered nothing is left out, since nothing is known to be safe.
let storeSlim = false;
const STORE_ROOM = 1600000;
function slimStore(){
  if (!sync.user || !sync.remote) return db;
  const waiting = x => !sync.remote.has(x.id) || sync.failed.has(x.id) || !!sync.timers[x.id];
  const all = Object.values(db.games).filter(Boolean), games = {}; let used = 0;
  const first = all.filter(x => x.id === db.cur || waiting(x)), kept = new Set(first);
  first.forEach(x => { games[x.id] = x; used += JSON.stringify(x).length; });
  for (const x of all.filter(y => !kept.has(y)).sort((a, b) => (b.updated || 0) - (a.updated || 0))){
    used += JSON.stringify(x).length; if (used > STORE_ROOM) break;
    games[x.id] = x;
  }
  return {...db, games};
}
function persist(){
  try {
    mergeStored();
    try { if (storeSlim) throw 0; localStorage.setItem(STORE, JSON.stringify(db)); }
    catch (e) { localStorage.setItem(STORE, JSON.stringify(slimStore())); storeSlim = true; }
    storeRev = Date.now(); localStorage.setItem(STORE + '.rev', String(storeRev));
  } catch (e) {}
}
// Another tab saved: take its games in, so this tab never writes over them.
addEventListener('storage', e => { if (e.key === STORE + '.rev' && mergeStored() && ui.dlg === 'games' && dlg().open) dlg().innerHTML = dlgGames(); });
// An edit: stamp the game, keep it here, and send it to the account when signed in.
function save(){ if (!g) return; g.updated = Date.now(); db.games[g.id] = g; db.cur = g.id; persist(); syncPush(g); }
// Opening a game isn't an edit, so it mustn't look newer than another device's copy.
function setCurrent(){ if (!g) return; db.games[g.id] = g; db.cur = g.id; persist(); }
function resetUi(){ Object.assign(ui, {type:null, draft:null, editing:null, ins:false, ctx:null, open:null, confirm:null, ask:null, qtext:'', qedit:false, start:false}); }
function refresh(){
  R = replay(g);
  // The game just went final (its last play, or End game): on to the start screen for the next one.
  if (!ui.viewer && R.st.final && ui.seen && ui.seen.id === g.id && !ui.seen.final){
    ui.start = true;
    // A private game goes on the scoreboards once it's final (Chuck, 2026-10-27), once: made private again after, it stays.
    // Not between seasons: a private game then stays private.
    if (!g.share && !g.finalLive && !g.sample && !quietNow() && !quietGame(g)){ g.share = true; g.finalLive = true; save(); }
  }
  ui.seen = {id:g.id, final:!!R.st.final};
  // A replay in progress (the Gamecast's Replay button): the whole page shows the game as of that play.
  if (ui.rp && ui.rp.id !== g.id) rpStop(false);
  if (ui.rp) R = replay(g, ui.rp.n);
  ui.ctx = ui.editing != null ? Object.assign(replay(g, ui.editing), {}) : R;
  $('#sample').hidden = !g.sample || !!ui.viewer;
  const sb = $('#sharebtn');
  if (sb){ sb.classList.toggle('live', !!g.share); sb.innerHTML = g.share ? '<i></i>Live' : 'Private'; }
  renderBoard(); renderPad(); renderView(); renderRail(); renderLive(); renderScores(); loadLogos(); renderStart(); renderForeign();
  if (!ui.viewer && typeof address === 'function') address(false);   // the tracker's address names this game
}
let toastT;
function toast(msg){ const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 1700); }

/* ---------- actions ---------- */
function record(){
  if (trackLocked()){ toast('Sign in to keep stats'); return renderStart(); }
  const p = buildPlay(ui.draft);
  if (ui.editing != null && ui.ins){
    const c = parseClock(ui.draft.clkTxt || '');
    p.clk = c != null ? c : insClock(ui.editing);
    if (c != null) p.clkMan = true;
    typeof feedEdit === 'function' && feedEdit('ins', ui.editing, p);   // a game following a host's feed keeps it (36c-presto.js)
    g.plays.splice(ui.editing, 0, p); ui.editing = null; ui.ins = false; ui.open = null; toast('Play added');
  } else if (ui.editing != null){
    const c = parseClock(ui.draft.clkTxt || ''), was = g.plays[ui.editing];
    if (c != null) p.clk = c;
    if (c != null && c !== was.clk) p.clkMan = true; else if (was.clkMan) p.clkMan = true;   // a time he changed by hand stays
    typeof feedEdit === 'function' && feedEdit('edit', ui.editing, p);
    g.plays[ui.editing] = p; ui.editing = null; ui.open = null; toast('Play updated');
  } else {
    if (R.st.q <= 4 && clockUsed(g)) p.clk = Math.ceil(clockNow());
    stopClockFor(p);
    g.plays.push(p); toast('Recorded');
  }
  if (!['run', 'pass'].includes(ui.type)) ui.type = null;
  ui.draft = null; save(); refresh();
}
function undo(){ if (!g.plays.length) return; typeof feedEdit === 'function' && feedEdit('del', g.plays.length - 1); g.plays.pop(); resetUi(); save(); refresh(); toast('Last play removed'); }
function endq(v, src){
  const q = R.st.q, p = {t:'endq', clk:0};
  if (src) p.q = src;
  if (q === 2) p.kick = v; if (q === 4) p.first = v;
  g.plays.push(p); ui.ask = null; ui.type = null; ui.draft = null;
  if (q < 4) g.clk = {s:g.set.qtr * 60, run:false, at:0}; else g.clk.run = false;
  save(); refresh(); toast(q === 4 ? 'End of regulation' : `End of the ${ord(q)} quarter`);
}
// A missed play, put in ahead of play i: typed against the situation before i, and everything after replays.
function startInsert(i){
  Object.assign(ui, {editing:i, ins:true, ctx:replay(g, i), type:null, draft:null, open:null, confirm:null, qedit:false, qtext:''});
  renderPad(); renderView(); $('#pad').scrollIntoView({behavior:'smooth', block:'nearest'});
  if (ui.mode === 'quick') focusQuick();
}
// With no time typed, a play put in later takes the clock of the play before it (the clock isn't known).
const insClock = i => { for (let k = i - 1; k >= 0; k--) if (g.plays[k].clk != null) return g.plays[k].clk; return undefined; };
// The letter Setup suggests for a team: its short name's first, or the first two when both teams share one.
function keyHint(src, s){
  const ab = t => String(src.teams[t].abbr || (t === 'A' ? 'V' : 'H')).toUpperCase(), me = ab(s), you = ab(s === 'A' ? 'H' : 'A');
  return me[0] === you[0] && me.length > 1 && you.length > 1 && me.slice(0, 2) !== you.slice(0, 2) ? me.slice(0, 2) : me[0] || '';
}
function startEdit(i){
  const p = g.plays[i]; ui.editing = i; ui.ins = false; ui.ctx = replay(g, i); ui.type = p.t; ui.open = null;
  // A play typed in shorthand is edited by retyping its line. So is any play when he's working in shorthand (Chuck,
  // 2026-11-28: "I don't want this box. i want short hand"), the line written out for him where it can be exactly.
  const quick = !!p.q || ui.mode === 'quick';
  ui.qedit = quick; ui.qtext = p.q || (quick ? playShort(p, ui.ctx.st) : ''); ui.draft = quick ? null : toDraft(p, ui.ctx.st);
  renderPad(); renderView(); $('#pad').scrollIntoView({behavior:'smooth', block:'nearest'});
  if (quick) focusQuick();
}
// A play as shorthand (Chuck, 2026-11-28: "I want the plays in the short form in the box when editing"), in the forms
// the entry box reads back as the very same play. st: the situation before it. Anything it can't say exactly is ''.
function playShort(p, st){
  const {key} = quickTeams(), FL = rulesOf(g).len;
  const tk = (p.tk || []).filter(Boolean).map(n => ` @${n}`).join(''), clk = p.clk != null ? ` ${mmss(p.clk)}` : '';
  if (p.fum || p.lat || (p.pen && p.t !== 'pen') || p.pen2) return '';
  // A jersey with a letter in it ("1A", a second #1 on a host's roster) can't be typed, and a free kick reads as a kickoff.
  if (/\d[A-Z]/i.test(JSON.stringify([p.r, p.qb, p.to, p.ib, p.k, p.ret, p.tk, p.by, p.pen && p.pen.n])) || (st && st.kickKind === 'free')) return '';
  const norm = x => String(x || '').toLowerCase().replace(/[^a-z]/g, '');
  const code = name => Object.keys(PEN_CODES).find(c => norm(PEN_CODES[c]) === norm(name));
  if (p.t === 'run' && p.r && p.r !== 'team' && p.y != null) return `${p.r}-${p.y}${tk}${clk}`;
  if (p.t === 'pass' && p.qb){
    if (p.res === 'c' && p.to && p.y != null) return `${p.qb}-${p.to}-${p.y}${tk}${clk}`;
    if (p.res === 'i') return `${p.qb}-inc${p.to ? '-' + p.to : ''}${clk}`;
    if (p.res === 's') return `${p.qb}-sack-${p.sy || 0}${(p.by || []).filter(Boolean).length ? '-' + p.by.filter(Boolean).join('-') : ''}${clk}`;
    if (p.res === 'x' && p.ib && st){
      const O = st.poss, D = O === 'A' ? 'H' : 'A', at = st.spot + (+p.at || 0);
      const yl = at <= FL / 2 ? `${key[O]}${at}` : `${key[D]}${FL - at}`;
      return `${p.qb}-int-${p.ib}-${yl}${+p.ry ? '-' + p.ry : ''}${clk}`;
    }
  }
  if (p.t === 'ko' && p.k){
    if (p.res === 'tb') return `${p.k}-ko-tb${clk}`;
    if (p.res === 'oob') return `${p.k}-ko-oob${clk}`;
    if (p.res === 'ret' && p.ret && p.d != null) return `${p.k}-ko-${p.d}-${p.ret}-${p.ry || 0}${tk}${clk}`;
  }
  if (p.t === 'punt' && p.k){
    if (p.res === 'tb') return `${p.k}-punt-tb${clk}`;
    if (p.res === 'ret' && p.ret && p.d != null) return `${p.k}-punt-${p.d}-${p.ret}-${p.ry || 0}${tk}${clk}`;
  }
  if (p.t === 'fg' && p.k && (p.res === 'good' || p.res === 'no')) return `${p.k}-fg${p.res === 'no' ? '-no' : ''}${clk}`;
  if (p.t === 'try'){
    const no = p.res === 'good' ? '' : '-no';
    if (p.kind === 'kick' && p.k) return `${p.k}-xp${no}`;
    if (p.kind === 'run' && p.r) return `${p.r}${no}`;
    if (p.kind === 'pass' && p.qb && p.to) return `${p.qb}-${p.to}${no}`;
  }
  if (p.t === 'pen' && p.pen && (p.pen.enf === 'acc' || !p.pen.enf)){
    const c = code(p.pen.name);
    return `pen ${key[p.pen.side]} ${p.pen.y}${c ? ' ' + c : ''}${p.pen.n ? ' ' + p.pen.n : ''}${p.pen.a ? ' 1st' : ''}${clk}`;
  }
  if (p.t === 'to' && p.side) return `to ${key[p.side]}`;
  return '';
}
function editClock(){
  const b = $('#clk'), inp = document.createElement('input');
  inp.className = 'st-clock num'; inp.inputMode = 'numeric'; inp.value = mmss(clockNow()); inp.setAttribute('aria-label', 'Game clock, minutes:seconds');
  b.replaceWith(inp); inp.focus(); inp.select();
  let done = false;
  const finish = keep => { if (done) return; done = true; const s = keep ? parseClock(inp.value) : null; if (s != null) setClock(Math.min(s, g.set.qtr * 60), false); renderBoard(); };
  inp.addEventListener('blur', () => finish(true));
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); });
}

// Press and hold a play to edit it straight away — the phone's long-press. A tap still opens the row with its
// Edit and Delete buttons. The click that follows a hold is swallowed, so the row doesn't open underneath the edit.
const hold = {t:0, x:0, y:0, row:null, fired:false};
document.addEventListener('pointerdown', e => {
  if (ui.viewer || (e.pointerType === 'mouse' && e.button !== 0)) return;
  const row = e.target.closest && e.target.closest('.pl[data-row]'); if (!row) return;
  clearTimeout(hold.t); hold.fired = false; hold.row = row; hold.x = e.clientX; hold.y = e.clientY;
  hold.t = setTimeout(() => {
    hold.fired = true;
    const i = +row.dataset.row, p = g && g.plays[i];
    if (navigator.vibrate) navigator.vibrate(12);
    if (p && !['endq', 'final', 'to'].includes(p.t)) startEdit(i);
    else { ui.open = i; ui.confirm = null; renderView(); }       // nothing to edit on these: show Delete instead
  }, 480);
});
const holdOff = () => { clearTimeout(hold.t); hold.row = null; };
document.addEventListener('pointermove', e => { if (hold.row && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) holdOff(); });   // a scroll, not a hold
['pointerup', 'pointercancel'].forEach(k => document.addEventListener(k, holdOff));
document.addEventListener('contextmenu', e => { if (!ui.viewer && e.target.closest && e.target.closest('.pl[data-row]')) e.preventDefault(); });
document.addEventListener('click', e => {
  if (hold.fired){ hold.fired = false; if (e.target.closest && e.target.closest('.pl[data-row]')){ e.preventDefault(); e.stopPropagation(); return; } }
  if (e.target === dlg()){ closeDialog(); return; }
  const t = e.target.closest('button'); if (!t) return;
  const d = t.dataset;
  // A drive on the play-by-play opens and folds for anyone.
  if (d.pfoldall != null){ ui.pbpFold = ui.pbpFold || {}; document.querySelectorAll('[data-pdrive]').forEach(b => { ui.pbpFold[`${g.id}:${b.dataset.pdrive}`] = d.pfoldall === '1'; }); return renderView(); }
  if (d.pdrive != null){ const k = `${g.id}:${d.pdrive}`; ui.pbpFold = ui.pbpFold || {}; ui.pbpFold[k] = t.getAttribute('aria-expanded') !== 'true'; return renderView(); }
  if (d.half){ ui.half = d.half; return renderView(); }      // anyone: the box score by half
  if (d.rp) return rpAct(d.rp);                               // anyone: the Gamecast's replay
  if (ui.viewer && !d.tab && !d.pbp && !d.pbsort) return;     // viewers can switch tabs and nothing else
  if ('xlsx' in d) return downloadXlsx();
  if (d.share){
    g.share = d.share === 'on';
    if (g.share && quietGame(g)){ shareRoster(g.teams.A); shareRoster(g.teams.H); }   // held back while it was private
    save(); refresh(); toast(g.share ? 'Live on the scoreboard' : 'Private: off the scoreboard');
    dlg().innerHTML = dlgShare();
    return toast(g.share ? 'Live link on' : 'Live link off');
  }
  if (t.id === 'clk') return editClock();
  if (t.id === 'clkgo'){ setClock(clockNow(), !g.clk.run); return renderBoard(); }
  if (t.id === 'rec') return record();
  if (t.id === 'qrec') return recordQuick();
  if (d.qkey) return insertKey(d.qkey);
  if ('qmic' in d) return voiceToggle();
  if (d.mode){
    ui.mode = d.mode; ui.draft = null; voiceStop();
    try { localStorage.setItem('pressbox.mode', d.mode); } catch (e) {}
    renderPad(); if (d.mode === 'quick') focusQuick(); return;
  }
  if (d.open) return openDialog(d.open);
  if ('close' in d) return closeDialog();
  if (d.tab){ ui.tab = d.tab; renderView(); return address(true); }        // a tab is a page: it gets its own link
  if (d.pbp){ ui.pbp = d.pbp; renderView(); return address(false); }        // a filter on the page you're on
  if (d.pbsort){ pbpSortPick = d.pbsort; try { localStorage.setItem('pressbox.pbpSort', d.pbsort); } catch (e) {} return renderView(); }
  if (d.type){
    // Editing a play into another kind keeps what the two have in common: the yards, the tacklers, a fumble or
    // flag, the clock, and the ball carrier (a pass's receiver, or its passer, becomes the runner, and back).
    const old = ui.editing != null && ui.draft && ui.draft.t !== d.type ? ui.draft : null;
    ui.type = d.type; ui.draft = null;
    if (old){
      const nu = ui.draft = blank(d.type, ui.ctx.st);
      ['y', 'yn', 'tk', 'fumOn', 'fum', 'penOn', 'pen', 'pen2On', 'pen2', 'clkTxt'].forEach(k => { if (k in old && (k in nu || k === 'clkTxt')) nu[k] = old[k]; });
      if (d.type === 'run' && old.t === 'pass') nu.r = (old.res === 'c' && old.to) || old.qb || '';
      if (d.type === 'pass' && old.t === 'run'){ nu.to = old.r || ''; nu.res = 'c'; }
    }
    return renderPad();
  }
  if (d.seg){ setK(ui.draft, d.seg, d.v); return renderPad(); }
  if (d.tog){ setK(ui.draft, d.tog, !getK(ui.draft, d.tog)); return renderPad(); }
  if (d.chip){ setK(ui.draft, d.chip, d.v); return renderPad(); }
  if ('td' in d){ ui.draft.y = String(Math.ceil(ui.ctx.FL - ui.ctx.st.spot)); ui.draft.yn = 'gain'; return renderPad(); }
  if (d.men){
    t.parentNode.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === t)));
    t.parentNode.dataset.picked = '1';          // chosen by hand: the schools don't change it back
    $('#s-rulehint').textContent = ruleHint(+d.men); return;
  }
  if ('undo' in d) return undo();
  if ('cancelEdit' in d){ ui.editing = null; ui.ins = false; ui.draft = null; ui.type = null; ui.qedit = false; ui.qtext = ''; return refresh(); }
  if (d.timeout){
    g.plays.push({t:'to', side:d.timeout, ...(R.st.q <= 4 ? {clk:Math.ceil(clockNow())} : {})});
    g.clk = {s:clockNow(), run:false, at:Date.now()}; ui.type = null; ui.draft = null;
    save(); refresh(); return toast(`Timeout ${ab(d.timeout)}`);
  }
  if ('endqAsk' in d){
    const st = R.st;
    if (st.q === 2) ui.ask = 'half'; else if (st.q === 4 && st.score.A === st.score.H) ui.ask = 'ot'; else return endq();
    return renderPad();
  }
  if (d.endq) return endq(d.endq);
  if ('ask' in d){ ui.ask = d.ask || null; return renderPad(); }
  if ('final' in d){ g.plays.push({t:'final'}); g.clk.run = false; ui.ask = null; save(); refresh(); return toast('Game ended'); }
  if (d.row){ const i = +d.row; ui.open = ui.open === i ? null : i; ui.confirm = null; return renderView(); }
  if (d.edit) return startEdit(+d.edit);
  if (d.ins) return startInsert(+d.ins);
  if (d.del){
    const i = +d.del;
    if (ui.confirm !== i){ ui.confirm = i; return renderView(); }
    typeof feedEdit === 'function' && feedEdit('del', i);
    g.plays.splice(i, 1); resetUi(); save(); refresh(); return toast('Play deleted');
  }
  if (d.side){ ui.side = d.side; return renderView(); }
  if (d.kick){ t.parentNode.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === t))); return; }
  if (d.tossWin || d.tossChoice){
    if (g.plays.length) return;
    const toss = Object.assign({}, g.set.toss, d.tossWin ? {win:d.tossWin} : {choice:d.tossChoice});
    g.set.toss = toss;
    const k = tossKicker(toss); if (k) g.set.firstKick = k;
    save(); refresh();
    return k ? toast(`${g.teams[k].name || ab(k)} kicks off`) : undefined;
  }
  if (d.saveSetup) return saveSetup(d.saveSetup === '1');
  if ('linesSave' in d) return saveLines();
  if ('linesClear' in d) return clearLines();
  if (d.openGame){ g = db.games[d.openGame]; resetUi(); setCurrent(); closeDialog(); return refresh(); }
  if ('gamesMore' in d){ ui.gamesMax = (ui.gamesMax || 50) + 100; dlg().innerHTML = dlgGames(); return; }
  if ('sync' in d) return sync.state === 'signed-out' ? signIn() : openDialog('games');
  if ('signin' in d) return signIn();
  if ('signout' in d) return signOutSync();
  if (d.delGame){
    const id = d.delGame;
    if (ui.confirm !== 'g:' + id){ ui.confirm = 'g:' + id; dlg().innerHTML = dlgGames(); return; }
    // Their game is only a copy here: closing it leaves their own record alone.
    const theirs = !!(db.games[id] && db.games[id].foreign);
    delete db.games[id]; goneIds.add(id); ui.confirm = null; if (!theirs) syncDelete(id);
    if (id === g.id){ g = Object.values(db.games)[0] || sampleGame(); resetUi(); ui.start = idleGame(g); }
    setCurrent(); refresh(); dlg().innerHTML = dlgGames(); return toast('Game deleted');
  }
  if (d.copy) return copyFrom(d.copy);
  if ('download' in d) return download();
  if ('import' in d) return importText($('#x-imp').value);
  if ('print' in d) return printAll();
});
document.addEventListener('input', e => {
  const el = e.target, k = el.dataset && el.dataset.k;
  if (el.id === 'qk'){ ui.qtext = el.value; return quickPreview(); }
  if (!k || !ui.draft) return;
  setK(ui.draft, k, el.value);
  if (k === 'pen.name' || k === 'pen2.name'){
    const x = PENALTIES.find(p => p.name === el.value), st = ui.ctx.st, P = ui.draft[k.split('.')[0]];
    if (x){ Object.assign(P, {y:x.y, a:x.a, l:x.l}); if (x.s === 'O') P.side = st.poss; if (x.s === 'D') P.side = other(st.poss); }
    return renderPad();
  }
  const who = document.querySelector(`[data-who="${k}"]`);
  if (who) who.textContent = rosterName(el.dataset.side, el.value.replace(/\D/g, ''));
  updatePreview();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'qk'){ e.preventDefault(); return recordQuick(); }
  if (e.key === 'Enter' && e.target.matches && e.target.matches('#pad input.inp')){ e.preventDefault(); record(); }
});
// Anything that owns the space bar already: a box being typed in, or a control that space activates —
// pressing it there would both work the control and move the clock.
const typingIn = el => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|A|SUMMARY|OPTION)$/.test(el.tagName));
// Space starts and stops the clock, so a scorer watching the field can hit it without looking. Only when
// they aren't typing a play: in the entry box a space is a space. Without preventDefault the page scrolls.
document.addEventListener('keydown', e => {
  if (e.key !== ' ' && e.code !== 'Space') return;
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
  if (ui.viewer || ui.dlg || typingIn(e.target)) return;
  if (!g || !g.clk || !R || !R.st || R.st.final || R.st.q > 4) return;   // no clock to move
  e.preventDefault();
  setClock(clockNow(), !g.clk.run);
  renderBoard();
});
// Shorthand keys insert text without pulling focus (and the phone keyboard) away from the entry box.
document.addEventListener('mousedown', e => { if (e.target.closest && e.target.closest('.qkey')) e.preventDefault(); });
document.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('cheat')) ui.cheat = e.target.open; }, true);
document.addEventListener('change', e => { if (e.target.id === 'x-file' && e.target.files[0]) e.target.files[0].text().then(importText); });
dlg().addEventListener('close', () => { ui.dlg = null; });
setInterval(() => {
  if (!g || !g.clk || !g.clk.run) return;
  const s = clockNow(), el = $('#clk');
  if (s <= 0 && !ui.viewer){ setClock(0, false); return renderBoard(); }
  if (el && el.tagName === 'BUTTON') el.textContent = mmss(s);
}, 250);


/* ---------- long pages draw what's on screen first ----------
   Chuck, 2026-10-16: "Shouldn't load things that are only visible?" A long list (the State scoreboard's 160 games)
   draws its first cards now and leaves a placeholder of about the right height for each later group; a group draws
   when it scrolls within a screen of view. A group once drawn stays drawn on every redraw of the same page (the
   scoreboard redraws itself every few seconds while games are live), so nothing under the reader's finger jumps. */
var lazyParts = new Map(), lazyShown = new Set(), lazyObs = null;
// items: the list; draw: one item's HTML; key: this page's own name (a new key forgets what was drawn before)
function lazyList(items, draw, key, opt){
  const o = Object.assign({first:12, per:6, est:190}, opt || {});
  let out = '';
  // Groups sit at fixed places in the list, so a group drawn once is the same group on the next redraw.
  for (let i = 0; i < items.length; i += o.per){
    const id = key + '|' + i, part = items.slice(i, i + o.per);
    if (i < o.first) lazyShown.add(id);
    if (lazyShown.has(id)){ out += part.map(draw).join(''); continue; }
    lazyParts.set(id, () => part.map(draw).join(''));
    out += `<div class="lazy" data-lazy="${esc(id)}" style="min-height:${part.length * o.est}px"></div>`;
  }
  return out;
}
// After the HTML is in the page: watch its placeholders.
function lazyWatch(root){
  if (!root) return;
  const els = root.querySelectorAll('[data-lazy]');
  if (!('IntersectionObserver' in window)){ els.forEach(lazyFill); return; }
  if (!lazyObs) lazyObs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting){ lazyObs.unobserve(e.target); lazyFill(e.target); } }), {rootMargin:'1200px 0px'});
  els.forEach(el => lazyObs.observe(el));
}
function lazyFill(el){
  const id = el.dataset.lazy, f = lazyParts.get(id);
  lazyShown.add(id); lazyParts.delete(id);
  if (f) el.outerHTML = f();
}
// A different page or week: start over.
function lazyReset(){ lazyParts.clear(); lazyShown.clear(); if (lazyObs) lazyObs.disconnect(); }

// Print (or Save as PDF) from any game's page: the line score, box score, team stats and play-by-play together
// (Chuck, 2026-10-19: "can we put the stats into a PDF form that it could be printed out?").
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-print-game]')) printAll(); });
/* ================================================================
   School logos, borrowed from the Pick 'ems library on the same
   domain (picks.kansasmediarankings.com/logos/teams.json). A school
   with no logo there gets a monogram in its own team color.
   ================================================================ */
// This site's own logos folder first (football.pressrowlive.com/logos), then the Pick 'ems library for the rest.
const LOGO_SRC = ST ? [{base:`/${SITE_ST}/logos/`, list:ST.schools.map(s => ({name:s.n, slug:s.n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''), file:s.l || '', mascot:s.m || '', aliases:s.a || [], color:(s.col || [])[0] || ''}))}] : [{base:DATA ? `${DATA}/logos/` : 'logos/', list:[]}, {base:'https://picks.kansasmediarankings.com/logos/', list:[]}];
const logoLib = {list:ST ? LOGO_SRC[0].list : null, busy:false};   // list: every school from both, for the school-name suggestions
const logoSlug = s => String(s || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
function loadLogos(){
  if (logoLib.list || logoLib.busy || typeof fetch !== 'function') return;
  logoLib.busy = true;
  // Check for a newer list every time (a changed school name or logo shows right away, not after the browser's cache).
  Promise.all(LOGO_SRC.map(src => fetch(src.base + 'teams.json', {cache:'no-cache'}).then(r => r.ok ? r.json() : []).catch(() => [])
    .then(list => { src.list = Array.isArray(list) ? list : []; })))
    .then(() => {
      logoLib.list = LOGO_SRC.flatMap(src => src.list);
      // Two names for one school only merge once the library is here, so anything already filed under the
      // other name has to be filed again — or a school's page finds none of its own games.
      schoolIdx = null;          // keyed by canonical name as well, so it is built again
      // Box scores read before the list came in couldn't tell "Ark City" is Arkansas City: read them again
      // (Chuck, 2026-10-19: every Ark City player was listed under Eisenhower).
      boxCache.clear();
      if (allGames.list) indexGames();
      if (g && R) refresh(); else { renderScoreboard(); renderCounty(); renderTeamPage(); renderStandings(); renderAvHome(); }
    });
}
/* ---------- the school list, for picking a school instead of typing one ----------
   Every school the logo library knows, so a game can't be started against a school that doesn't exist (a typo
   leaves a game with no logo, no roster and its own row in the stats). The list is fetched at runtime, so when
   it hasn't arrived — a cold load on a bad connection — fall back to the schools saved on this device plus
   whatever the game already says, rather than showing an empty list nobody can get past. */
// What this site calls a school, whatever a paste or a paper called it: "Haysville Campus" is Campus.
const schoolName = n => {
  const k = canonSchool(n), t = (logoLib.list || []).find(v => logoSlug(v.name) === k);
  return t ? t.name : n;
};
function schoolList(...keep){
  // This site's own list (logos/teams.json) as the admin keeps it — not the Pick 'Em library, which carries
  // schools that don't belong in these pickers — plus the schools this scorer added or saved as teams.
  const own = typeof schoolsAll === 'function' ? schoolsAll() : (LOGO_SRC[0].list || []).map(t => t.name).filter(Boolean);
  const extra = [...(typeof mySchoolNames === 'function' ? mySchoolNames() : []), ...(typeof savedTeams === 'function' ? savedTeams() : []).map(t => t.name)];
  const byKey = new Map();
  [...own, ...extra, ...keep.filter(Boolean)].forEach(n => { const k = canonSchool(n); if (k && !byKey.has(k)) byKey.set(k, n); });   // one row per school
  return [...byKey.values()].sort((a, b) => a.localeCompare(b));
}
// A school's short name: the admin's own (Schools window), then logos/teams.json ("ArkC" for Arkansas City).
function listAbbr(name){
  const own = typeof schoolAbbr === 'function' ? schoolAbbr(name) : '';
  if (own) return own;
  const k = logoSlug(name);
  const hit = (logoLib.list || []).find(t => t.abbr && (logoSlug(t.name) === k || t.slug === k || (t.aliases || []).some(a => logoSlug(a) === k)));
  return hit ? hit.abbr : '';
}
// A school's color, for a state whose list carries them.
function listColor(name){
  const k = canonSchool(name), hit = ST && k && (logoLib.list || []).find(t => t.color && logoSlug(t.name) === k);
  return hit ? hit.color : '';
}
// A school's mascot from logos/teams.json (.github/kp/mascots.py fills it from KPreps): "Jaguars" for Mill Valley.
function listMascot(name){
  const k = logoSlug(name);
  const hit = (logoLib.list || []).find(t => t.mascot && (logoSlug(t.name) === k || t.slug === k || (t.aliases || []).some(a => logoSlug(a) === k)));
  return hit ? hit.mascot : '';
}
// A school picker: type to find a school on the list, or add one that isn't (pb/28-schools.js does the rest).
function schoolPicker(id, value, label){
  return `<div class="sch-pick"><input class="inp sch-in" id="${esc(id)}" value="${esc(value || '')}" placeholder="${esc(label)}" aria-label="${esc(label)}"
    role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${esc(id)}-sug" autocomplete="off" autocapitalize="words" spellcheck="false">
    <div class="sch-sug" id="${esc(id)}-sug" role="listbox" hidden></div></div>`;
}

// Every place a school's logo might be, best first: the logo map (checked ahead of time across the three sites),
// then the logo lists, then, for a school neither knows, its own name in this site's logos folder. An address
// that failed to load once is skipped from then on.
const LOGO_MISS = new Set(), LOGO_GUESS = new Set();
const STATS_LOGOS = 'https://football.pressrowlive.com/logos/';
function logoUrls(team){
  if (!team) return [];
  const keys = [logoSlug(team.name), logoSlug(team.abbr)].filter(Boolean), out = [];
  if (!ST) keys.forEach(k => { if (LOGO_MAP[k]) out.push(LOGO_MAP[k]); });
  if (logoLib.list){
    const want = new Set(keys);
    LOGO_SRC.forEach(src => {
      const hit = src.list.find(t => t.file && (want.has(t.slug) || want.has(logoSlug(t.name)) || (t.aliases || []).some(a => want.has(logoSlug(a)))));
      if (hit) out.push(src.base + encodeURIComponent(hit.file));   // some file names have spaces
    });
  }
  if (!out.length && team.name && !ST){
    const guesses = [STATS_LOGOS + encodeURIComponent(String(team.name).trim()) + '.png', STATS_LOGOS + logoSlug(team.name) + '.png'];
    guesses.forEach(u => LOGO_GUESS.add(u)); out.push(...guesses);
  }
  return [...new Set(out)].filter(u => !LOGO_MISS.has(u));
}
// A logo that won't load gives way to the next place it might be, then to the monogram: never a broken image.
function logoMiss(img){
  LOGO_MISS.add(img.getAttribute('src'));
  const rest = (img.dataset.alts || '').split('|').filter(u => u && !LOGO_MISS.has(u));
  if (rest.length){ img.dataset.alts = rest.slice(1).join('|'); img.src = rest[0]; }
  else { img.nextElementSibling.hidden = false; img.remove(); }
}
const logoUrl = team => logoUrls(team)[0] || '';
// This site's own logos have a small copy in logos/sm (.github/logos_sm.py), for anything shown 56 pixels or less.
const smallLogo = u => String(u).replace(/^((?:https:\/\/(?:football\.pressrowlive|stats\.kansasmediarankings)\.com\/)?logos\/)(?!sm\/)([^/]+\.png)$/i, '$1sm/$2');
/* ---------- dark mode: team colors and logos too dark for a dark card (as on basketball) ---------- */
function colorLab(c){
  const m = /^#?([0-9a-f]{6})$/i.exec(String(c || '')); if (!m) return null;
  const n = parseInt(m[1], 16), f = u => (u /= 255) > 0.04045 ? ((u + 0.055) / 1.055) ** 2.4 : u / 12.92;
  const r = f(n >> 16 & 255), gn = f(n >> 8 & 255), b = f(n & 255), h = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const x = h((r * .4124 + gn * .3576 + b * .1805) / .95047), y = h(r * .2126 + gn * .7152 + b * .0722), z = h((r * .0193 + gn * .1192 + b * .9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const colorGap = (a, b) => { const A = colorLab(a), B = colorLab(b); return A && B ? Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) : 99; };
const lum = c => { const L = colorLab(c); return L ? L[0] : 50; };
function lift(c){
  if (!darkNow() || lum(c) >= 45) return c;
  const n = parseInt(String(c).replace('#', ''), 16), p = [n >> 16 & 255, n >> 8 & 255, n & 255]; if (Math.max(...p) - Math.min(...p) < 24) return '#8C939D';
  // the same hue at a lighter shade; deep blues lean off purple, the way they look on a dark screen
  const [r, gn, b] = p.map(v => v / 255), M = Math.max(r, gn, b), m = Math.min(r, gn, b), D = M - m; let H = 60 * (M === r ? ((gn - b) / D + 6) % 6 : M === gn ? (b - r) / D + 2 : (r - gn) / D + 4); if (H > 222 && H < 255) H = 220;
  const Sx = Math.min(.8, Math.max(.45, D / (1 - Math.abs(M + m - 1)))), hx = l => { const a = Sx * Math.min(l, 1 - l), f = n => { const k = (n + H / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };
  for (let l = .3; l < .85; l += .02) if (lum(hx(l)) >= 52) return hx(l); return c;
}
// A game's two colors on the dark card: when they come out alike, the visitors' goes light.
const liftPair = (a, h) => { const A = lift(a), H = lift(h); return {A:darkNow() && colorGap(A, H) < 25 ? '#E8EAED' : A, H}; };
const DARK_LOGOS = new Set(["Andover Central.png", "BV West.png", "Berean.png", "Bishop Miege.png", "Bishop Seabury.png", "Bishop Ward.png", "Bluestem.png", "Burlingame.png", "Campus.png", "Central Plains.png", "Chase.png", "Cheney.png", "Concordia.png", "Conway Springs.png", "Derby.png", "El Dorado.png", "Emporia.png", "Fairfield.png", "Frontenac.png", "Goodland.png", "Great Bend.png", "Halstead.png", "Harmon.png", "Haven.png", "Horton.png", "Iola.png", "JC Harmon.png", "Jackson Heights.png", "KShelmet.png", "La Crosse.png", "Lansing.png", "Lawrence Free State.png", "Logan-Rogersville-2.png", "Lyons.png", "Manhattan.png", "Marais des Cygnes Valley.png", "Marion.png", "Minneapolis.png", "Minneola.png", "Moundridge.png", "Ness City.png", "Oakley.png", "Olathe Northwest.png", "Olathe South.png", "Oskaloosa.png", "Paola.png", "Peabody-Burns.png", "Phillipsburg.png", "Piper.png", "Pittsburg.png", "Rock Hills.png", "Rural Vista.png", "Sabetha.png", "Sacred Heart.png", "Salina Central.png", "Shawnee Mission Northwest.png", "Shawnee Mission South.png", "Silver Lake.png", "Smoky Valley.png", "South Haven.png", "South Sumner County.png", "South Sumner.png", "Southeast (Wichita).png", "Southern Cloud.png", "St John's.png", "St Mary's Colgan.png", "St Paul.png", "St Thomas Aquinas.png", "St Xavier.png", "Stafford.png", "Sunrise Christian.png", "Tescott.png", "Union.png", "Victoria.png", "Wellsville.png", "Weskan.png", "Wheatland-Grinnell.png", "Wichita County.png", "Wichita East.png", "Wichita Heights.png", "Wichita Independent.png", "Wichita West.png", "a-m-consolidated.png", "abbott.png", "abernathy.png", "abilene-hawks.png", "abundant-life-christian.png", "ackerly-sands.png", "ada.png", "adams-city.png", "adams.png", "adrian.png", "alamosa.png", "all-saints-episcopal-school.png", "all-saints.png", "allen.png", "alpha-omega-academy.png", "alpine.png", "amherst.png", "anderson-shiro.png", "andress.png", "angleton.png", "anna.png", "anselmo-merna.png", "aquilla.png", "arapaho-butler.png", "arapahoe.png", "arlington-newman-international-academy.png", "aspermont.png", "atonement-academy.png", "aubrey.png", "auburn.png", "aurora-central.png", "aurora.png", "austin-waldorf.png", "austin.png", "avinger.png", "balmorhea.png", "barnsdall.png", "bartlesville.png", "basalt.png", "battle.png", "baytown-lee.png", "bear-creek.png", "beatrice.png", "bellevue-west.png", "bellville-faith-academy.png", "belton.png", "ben-bolt-palito-blano.png", "benavides.png", "bennington.png", "berryhill.png", "big-bend.png", "big-pasture.png", "big-spring.png", "bigtyme-prep-academy.png", "bishop-gorman.png", "bixby.png", "black helmet.png", "blair.png", "blanchard.png", "blue-springs.png", "blum.png", "boerne-champion.png", "boise-city.png", "boles.png", "bonham.png", "borger.png", "boswell.png", "bourbon.png", "bowlegs.png", "boyd.png", "boys-ranch.png", "brackenridge.png", "brashear.png", "brazoswood.png", "bristow.png", "bronte.png", "brooks-academy-of-science-engineering.png", "brownsboro.png", "brownsville-porter.png", "brownsville-veterans-memorial.png", "brownwood.png", "bryson.png", "buckholts.png", "buffalo.png", "bunker.png", "burges.png", "burlington.png", "burwell.png", "byng.png", "bynum.png", "caddo.png", "calallen.png", "calhoun.png", "callisburg.png", "calvin.png", "cambridge.png", "cameron-yoe.png", "cameron.png", "canadian.png", "caney-creek.png", "caney-valley.png", "canon-city.png", "canton.png", "canutillo.png", "capital-city.png", "cardinal-ritter.png", "carroll.png", "cashion.png", "catoosa.png", "cedar-park.png", "cedar-ridge.png", "cedaredge.png", "celeste.png", "center.png", "central-catholic.png", "central-heights.png", "central-springfield.png", "chambers-wheeler-central.png", "chamois.png", "charleston.png", "chavez.png", "cheraw.png", "cheyenne-mountain.png", "chickasha.png", "chico.png", "chisholm-trail-academy.png", "christian-heritage.png", "churchill.png", "cimarron.png", "cinco-ranch.png", "cisco.png", "city-view.png", "clayton.png", "clear-brook.png", "clear-falls.png", "clear-lake-christian-academy.png", "cleburne.png", "clemens.png", "cleveland.png", "clifton.png", "clopton.png", "coal-ridge.png", "cody-kilgore.png", "coleman.png", "colleyville-heritage.png", "collinsville.png", "colorado-academy.png", "colorado.png", "columbine.png", "comstock.png", "concordia-omaha.png", "conifer.png", "connally.png", "conroe.png", "cordell.png", "corpus-christi-wings-homeschool.png", "cotulla.png", "covenant-academy.png", "covenant-classical.png", "crandall.png", "crawford.png", "crest-ridge.png", "crested-butte.png", "crofton.png", "cross-plains.png", "crossroads.png", "crowder.png", "cuba.png", "cy-fair.png", "cypress-christian.png", "cypress-creek.png", "cypress-springs.png", "d-evelyn.png", "dalhart.png", "dallardsville-big-sandy.png", "dallas-lutheran.png", "danbury.png", "dawson.png", "de-beque.png", "dekalb.png", "dekaney.png", "delta.png", "deshler.png", "desoto.png", "detroit.png", "devine.png", "dexter.png", "dibble.png", "dickson.png", "dolores.png", "dora.png", "douglas-county.png", "dripping-springs.png", "dunbar.png", "dynamic-prep.png", "eads.png", "eagle-christian-academy.png", "east-bernard.png", "east-chambers.png", "eastside-early-college.png", "ector.png", "edinburg-north.png", "edinburg.png", "edmond-north.png", "edmond-santa-fe.png", "edna.png", "eisenhower.png", "el-paso-austin.png", "el-paso-del-valle.png", "el-paso-franklin.png", "el-reno.png", "elbert.png", "elk-city.png", "elkhorn.png", "elmore-city-pernell.png", "emerson.png", "episcopal.png", "erick.png", "eugene.png", "eula.png", "euless-trinity.png", "eureka.png", "everman.png", "fabens.png", "fairview.png", "falls-city.png", "fannindel.png", "farmington.png", "farwell.png", "fatima.png", "fayetteville.png", "ferris.png", "fillmore-central.png", "flagler.png", "flatonia.png", "fleming.png", "floresville.png", "follett.png", "ford.png", "forney.png", "forsyth.png", "fort-bend-hightower.png", "fort-bend-kempner.png", "fort-morgan.png", "fort-worth-country-day.png", "fort-worth-harvest-christian.png", "fort-worth-young-men-s-leadership-academy.png", "fossil-ridge.png", "fountain-valley.png", "fox-tech.png", "foyil.png", "fredericktown.png", "freer.png", "friendswood.png", "frisco-liberty.png", "frisco-panther-creek.png", "front-range-baptist.png", "ft-zumwalt-east.png", "ft-zumwalt-north.png", "ganado.png", "garrison.png", "gary.png", "gateway.png", "george-west.png", "giddings.png", "gilpin-county.png", "glencoe.png", "glenn.png", "glenwood-springs.png", "godley.png", "goliad.png", "gore.png", "grace-community.png", "grand-junction.png", "grandview.png", "granite.png", "grape-creek.png", "grayson-christian.png", "greeley-central.png", "green-mountain.png", "greenhill.png", "greenville.png", "grundy-county.png", "gruver.png", "guthrie.png", "hale-center.png", "hallsville.png", "hanna.png", "hannibal.png", "happy.png", "harmony.png", "harper.png", "harrah.png", "harrison.png", "hart.png", "hartington-newcastle.png", "hastings.png", "hawkins.png", "hawley.png", "haworth.png", "hay-springs.png", "hays.png", "hebbronville.png", "hebron.png", "hedley.png", "henrietta-midway.png", "henryetta.png", "herculaneum.png", "heritage-hall.png", "hershey.png", "hi-line.png", "hidalgo-early-college.png", "high-island.png", "hill-country-christian-school-of-austin.png", "hill-country-christian.png", "hill.png", "hobart.png", "holden.png", "holland.png", "holmes.png", "hondo.png", "horizon.png", "houston-austin.png", "houston-king.png", "houston-lamar.png", "houston-nimitz.png", "houston-northside.png", "huckabay.png", "hudson.png", "hulbert.png", "humble.png", "humboldt-table-rock-steinauer.png", "hyannis.png", "idalia.png", "indiahoma.png", "indianola.png", "iredell.png", "james-irwin.png", "jarrell.png", "jasper.png", "jay.png", "jayton.png", "jenks.png", "joaquin.png", "john-cooper.png", "john-marshall.png", "johnson-city-lbj.png", "johnson-county-central.png", "jordan.png", "joshua-christian-academy.png", "kansas.png", "keller.png", "kellyville.png", "kenesaw.png", "kennett.png", "kent-denver.png", "keota.png", "kerens.png", "keys.png", "killeen.png", "kim-branson.png", "kingdom-collegiate-academy.png", "kingwood.png", "kinta.png", "kiowa.png", "kipp-sunnyside.png", "klein-collins.png", "klein-oak.png", "klondike.png", "knob-noster.png", "kress.png", "la-pryor.png", "la-vega.png", "ladue-horton-watkins.png", "lafayette-wildwood.png", "lake-travis.png", "lamar-consolidated.png", "langham-creek.png", "lasara.png", "latta.png", "lawrence-nelson.png", "leander-founders-classical-academy.png", "leander.png", "lee-s-summit-north.png", "lee-s-summit-west.png", "leedey.png", "leflore.png", "legacy-prep-christian-academy.png", "leggett.png", "lehman.png", "leopold.png", "lesterville.png", "levelland.png", "leverett-s-chapel.png", "lewisville.png", "lexington.png", "leyton.png", "liberty-christian.png", "liberty-eylau.png", "liberty-wentzville.png", "liberty.png", "life-oak-cliff.png", "lift-for-life-academy-charter.png", "littleton.png", "lockhart.png", "logos-prep-academy.png", "lometa.png", "london.png", "lone-grove.png", "lone-star-north.png", "lone-star.png", "lone-wolf.png", "long-creek.png", "longmont.png", "loomis.png", "lourdes-central-catholic.png", "lovelady.png", "lucas-christian-academy.png", "lueders-avoca.png", "lufkin.png", "lutheran-north.png", "lutheran-st-charles.png", "lutheran.png", "lyons-decatur-northeast.png", "lyons.png", "magnolia-west.png", "malcolm.png", "malden.png", "mansfield-timberview.png", "manvel.png", "marble-falls.png", "marfa.png", "marietta.png", "mason.png", "mathis.png", "maud.png", "mcalester.png", "mcauley-catholic.png", "mccluer-north.png", "mccollum.png", "mccool-junction.png", "mckinney-boyd.png", "mckinney-christian-academy.png", "mckinney-north.png", "mcleod.png", "mcloud.png", "mcneil.png", "medicine-valley.png", "medina-valley.png", "meeker.png", "mehlville.png", "metro.png", "mexia.png", "miami.png", "midland-legacy.png", "midland.png", "midwest-city.png", "milano.png", "milburn.png", "mile-high-academy.png", "miller-career-academy.png", "miller.png", "minden.png", "mineola.png", "missouri-military-academy.png", "monroe-city.png", "monte-vista.png", "montezuma-cortez.png", "montrose.png", "mooreland.png", "moran.png", "morgan.png", "morris.png", "morton.png", "moulton.png", "mount-pleasant-chapel-hill.png", "mountain-grove.png", "mountain-view.png", "mt-vernon.png", "muenster.png", "mullen.png", "mumford.png", "navarro.png", "navasota.png", "nebraska-city.png", "neligh-oakdale.png", "new-braunfels-christian-academy.png", "new-braunfels.png", "new-diana.png", "new-home.png", "newcastle.png", "ninnekah.png", "niobrara-verdigre.png", "norborne.png", "nordheim.png", "norman.png", "north-central.png", "north-crowley.png", "north-shore.png", "northbrook.png", "northeast-nodaway.png", "northridge.png", "notre-dame-catholic.png", "nueces-canyon.png", "oak-ridge.png", "oakridge.png", "odessa.png", "okay.png", "okemah.png", "oklahoma-bible.png", "oklahoma-christian-school.png", "oklahoma-school-for-the-deaf.png", "olney.png", "omaha-central.png", "omaha-christian.png", "omaha-mercy.png", "onalaska.png", "ore-city.png", "osage.png", "owensville.png", "paetow.png", "pagosa-springs.png", "paint-creek.png", "paint-rock.png", "palisade.png", "palmview.png", "palmyra.png", "palo-duro.png", "pampa.png", "panhandle.png", "pantego-christian.png", "papillion-la-vista.png", "paradise.png", "park-hill-south.png", "parkview-christian.png", "paschal.png", "pattonville.png", "paxton.png", "pearland.png", "perkins-county.png", "permian.png", "perryville.png", "petrolia.png", "pharr-san-juan-alamo-memorial.png", "pharr-san-juan-alamo-north.png", "pierce.png", "pikes-peak-christian.png", "pine-creek.png", "pittsburg.png", "plainview-osmond.png", "plano-east.png", "platte-canyon.png", "platte-county.png", "pleasant-hill.png", "pleasant-hope.png", "pocola.png", "polo.png", "ponderosa.png", "poplar-bluff.png", "porter-consolidated.png", "porum.png", "poteet.png", "pottsboro.png", "prairie.png", "premont.png", "preston.png", "priddy.png", "princeton.png", "pueblo-central.png", "pueblo-south.png", "purcell.png", "quest-forward.png", "rangely.png", "rangeview.png", "raymond-central.png", "raymore-peculiar.png", "raytown-south.png", "red-oak.png", "redwater.png", "reedy.png", "regent-prep.png", "regents-academy.png", "regents.png", "resurrection-christian.png", "rice.png", "richmond.png", "ridge-point.png", "riesel.png", "rockport-fulton.png", "rocksprings.png", "rogers.png", "roma.png", "roosevelt.png", "round-rock.png", "round-top-carmine.png", "rouse.png", "royse-city.png", "rye.png", "sachse.png", "salida.png", "salina.png", "san-antonio-christian.png", "san-antonio-marshall.png", "san-antonio-southwest.png", "san-augustine.png", "san-marcos-baptist-academy.png", "san-marcos.png", "sand-creek.png", "sand-springs.png", "sandhills-valley.png", "sandy-creek.png", "sangre-de-cristo.png", "savannah.png", "savoy.png", "saxony-lutheran.png", "scarborough.png", "schertz-john-paul-ii.png", "seckman.png", "sequoyah-tahlequah.png", "seward.png", "shallowater.png", "sharyland.png", "sheridan.png", "shining-mountain.png", "sidney.png", "sierra-blanca.png", "sierra-grande.png", "sierra.png", "silo.png", "silverton.png", "simla.png", "sinton.png", "slocum.png", "smithson-valley.png", "snook.png", "sonora.png", "soroco.png", "south-hills.png", "south-iron.png", "southcrest-christian.png", "southern-valley.png", "southern.png", "southwest-christian.png", "southwest-legacy.png", "spruce.png", "st-augustine.png", "st-john-xxiii.png", "st-mark-s.png", "st-mary-s.png", "st-michael-s.png", "st-thomas-episcopal.png", "staley.png", "stamford.png", "standley-lake.png", "stargate-school.png", "stephenville-faith.png", "stephenville.png", "stigler.png", "stillwater.png", "stony-point.png", "stratford.png", "stratton.png", "stroud.png", "sulphur-springs.png", "summer-creek.png", "taloga.png", "taylor.png", "telluride.png", "texas-school-for-the-deaf.png", "texas-wind.png", "the-classical-academy.png", "the-colony.png", "the-vanguard-school.png", "the-woodlands-christian-academy.png", "thomas-maclaren.png", "throckmorton.png", "timpson.png", "tmi-episcopal.png", "tolar.png", "tonkawa.png", "travis.png", "trent.png", "trenton.png", "trinity-christian-academy.png", "trinity-christian-leadership.png", "trinity-school-of-texas.png", "tulia.png", "tulsa-central.png", "tushka.png", "tyler-legacy.png", "tyler-street-christian-academy.png", "tyrone.png", "ume-preparatory-academy.png", "union-city.png", "valentine.png", "valley-mills.png", "valley-park.png", "valley.png", "van-horn.png", "vandegrift.png", "vanguard-classical.png", "vashon.png", "vela.png", "verdigris.png", "veritas-academy.png", "vernon.png", "versailles.png", "victoria-faith-academy.png", "waelder.png", "wall.png", "walthill.png", "washington.png", "waskom.png", "watauga-harvest-christian.png", "waukomis.png", "waurika.png", "waynoka.png", "weatherford-christian.png", "weatherford.png", "weleetka.png", "weslaco-east.png", "west-hardin.png", "west-holt.png", "west-orange-stark.png", "west-platte.png", "west-point-beemer.png", "west-sabine.png", "westlake-academy.png", "westminster-christian-academy.png", "westminster.png", "wetumka.png", "wewoka.png", "white-deer.png", "whitehouse.png", "whitharral.png", "wiggins.png", "wilburton.png", "willis.png", "wilson.png", "wimberley.png", "windsor-imperial.png", "windsor.png", "windthorst.png", "winfield.png", "wink.png", "winnsboro.png", "wisdom.png", "wolfe-city.png", "wood-river.png", "woodland-park.png", "woodland.png", "woodlands-college-park.png", "woodson.png", "woodville.png", "woodward.png", "wynot.png"]);   // logos dark enough to sink into a dark card
// Dark or light changed: the styles turn over by themselves; only what the script colors from a team's color is drawn again.
function redrawAll(){ if (typeof g !== 'undefined' && g && R) refresh(); else if (PAGE_Q.has('preview')) renderPreview(); }
document.addEventListener('click', e => {
  if (!(e.target.closest && e.target.closest('#lookbtn'))) return;
  const t = darkNow() ? 'light' : 'dark'; try { localStorage.setItem('pressbox.look', t); } catch (x) {}
  setTheme(t); redrawAll();
});

function teamMark(s, size){ return markFor(g.teams[s], size); }
// Any team's mark, for places that show other games (the scoreboard).
function markFor(t, size){
  let [url, ...alts] = logoUrls(t);
  // The small copy first, and the full logo behind it if the copy isn't there yet.
  // Not for a school with no logo on file, whose addresses are only guesses at its name: a guess is enough misses.
  if (url && size <= 56 && !LOGO_GUESS.has(url)){ const sm = smallLogo(url); if (sm !== url){ alts.unshift(url); url = sm; } }
  const txt = String(t.abbr || t.name || '?').slice(0, size >= 40 ? 4 : 3);
  const fs = Math.max(8, Math.round(size * (txt.length > 3 ? .28 : .36)));
  const mono = hide => `<span class="tmono" aria-hidden="true"${hide ? ' hidden' : ''} style="--tc:${esc(t.color)};width:${size}px;height:${size}px;font-size:${fs}px">${esc(txt)}</span>`;
  if (!url) return mono(false);
  // Only when it's near the screen: the week strip carries every game in the state (300+ logos) and shows five.
  return `<img class="tlogo${DARK_LOGOS.has(decodeURIComponent(url.split('?')[0].split('/').pop())) ? ' lo' : ''}" loading="lazy" decoding="async" src="${esc(url)}" data-alts="${esc(alts.join('|'))}" alt="" width="${size}" height="${size}" style="width:${size}px;height:${size}px"`
    + ` onerror="logoMiss(this)">${mono(true)}`;
}
/* ================================================================
   Gamecast views: current drive and field, line score, play-by-play
   (scoring or all plays), box score, team stats, and the side rail
   (game leaders, team stat bars). Shared by the scorer and viewers.
   ================================================================ */
// Players go by name, number if none; a box score's players are keyed by their names.
const PT = (s, n) => n === 'team' ? 'Team' : rosterName(s, n) || (/^\d+$/.test(n) ? `#${n}` : playerName(n));
// The same name, linked to the player's own page for anyone watching (the scorer stays put).
const plName = (s, n) => ui.viewer ? plLink(PT(s, n), g.teams[s].name, esc(PT(s, n))) : esc(PT(s, n));
const whenTxt = (q, clk) => clk != null && q <= 4 ? `${mmss(clk)} - ${perShort(q)}` : q <= 4 ? `${ord(q)} Quarter` : perShort(q);
const openDrive = () => { const d = R.drives[R.drives.length - 1]; return d && d.open ? d : null; };
const plural2 = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const driveSum = d => `${plural2(d.plays, 'play')}, ${plural2(Math.round(d.last - d.start), 'yard')}`;
function lastPlay(){ for (let k = R.log.length - 1; k >= 0; k--) if (R.log[k].t !== 'set') return R.log[k]; return null; }

// A headline for a play, the way a gamecast names it: "19-yd Pass", "Touchdown", "Punt".
function playTitle(e){
  const p = g.plays[e.i] || {}, txt = e.text || '', tg = e.tags.map(t => t[1]);
  if (/TOUCHDOWN/.test(txt)) return 'Touchdown';
  if (/SAFETY/.test(txt)) return 'Safety';
  if (/^Two-point try/.test(txt)) return 'Two-Point Try';
  if (/^One-point try/.test(txt)) return 'One-Point Try';
  if (e.wiped || p.t === 'pen') return 'Penalty';
  if (tg.includes('INT')) return 'Interception';
  if (tg.includes('Fumble')) return 'Fumble';
  switch (p.t){
    case 'run': {
      if (p.r === 'team' && /kn|kneel|victory/i.test(p.q || '')) return 'Kneel Down';
      const y = +p.y || 0; return y > 0 ? `${y}-yd Run` : y < 0 ? `${-y}-yd Loss` : 'No Gain';
    }
    case 'pass': return p.res === 'c' ? `${+p.y || 0}-yd Pass` : p.res === 'i' ? 'Incomplete Pass' : p.res === 's' ? 'Sack' : 'Pass';
    case 'punt': return 'Punt';
    case 'ko': return 'Kickoff';
    case 'fg': return /BLOCKED/.test(txt) ? 'Blocked Field Goal' : /NO GOOD/.test(txt) ? 'Missed Field Goal' : 'Field Goal';
    case 'try': return p.kind === 'kick' ? 'Extra Point' : rulesOf(g).conv === 1 ? 'One-Point Try' : 'Two-Point Try';
    case 'to': return 'Timeout';
    case 'endq': return 'End of Period';
    case 'final': return 'Final';
    case 'note': return 'Note';
  }
  return 'Play';
}

/* ---------- Replay (Chuck, 2026-11-16): the game again from the kickoff, a play every 2 seconds ---------- */
const RP_MS = 2000;
// Plays a fan never sees ("ball at the 23") don't get their own 2 seconds.
const rpHidden = i => g.plays[i] && g.plays[i].t === 'set';
function rpClock(){
  const lp = lastPlay();
  return lp && lp.clk != null && lp.q === R.st.q ? lp.clk : (g.set.qtr || 12) * 60;
}
function rpTick(){
  if (!ui.rp || !g) return;
  let n = ui.rp.n + 1;
  while (n < g.plays.length && rpHidden(n - 1)) n++;
  if (n > g.plays.length) return rpStop();
  ui.rp.n = n; refresh();
}
function rpRun(){ clearInterval(ui.rp.t); ui.rp.t = setInterval(rpTick, RP_MS); ui.rp.on = true; }
function rpStop(draw = true){ if (ui.rp) clearInterval(ui.rp.t); ui.rp = null; if (draw) refresh(); }
function rpAct(a){
  if (a === 'start'){ rpStop(false); ui.rp = {id:g.id, n:0}; rpRun(); return refresh(); }
  if (!ui.rp) return;
  if (a === 'stop') return rpStop();
  if (a === 'pause'){ clearInterval(ui.rp.t); ui.rp.on = false; return refresh(); }
  if (a === 'play'){ rpRun(); rpTick(); }
}
function rpCtl(){
  if (g.box || g.statBox || !g.plays.length) return '';
  if (!ui.rp) return `<div class="rp-ctl"><button type="button" class="rp-btn" data-rp="start"><svg viewBox="0 0 12 12"><path d="M2 1l9 5-9 5z"/></svg>Replay</button></div>`;
  const shown = i => g.plays.slice(0, i).filter((p, k) => !rpHidden(k)).length;
  return `<div class="rp-ctl"><span class="pill">${shown(ui.rp.n)} of ${shown(g.plays.length)}</span>
    <button type="button" class="rp-btn" data-rp="${ui.rp.on ? 'pause' : 'play'}">${ui.rp.on ? '<svg viewBox="0 0 12 12"><rect x="1.5" y="1" width="3.4" height="10"/><rect x="7.1" y="1" width="3.4" height="10"/></svg>Pause' : '<svg viewBox="0 0 12 12"><path d="M2 1l9 5-9 5z"/></svg>Play'}</button>
    <button type="button" class="rp-btn" data-rp="stop"><svg viewBox="0 0 12 12"><rect x="1.5" y="1.5" width="9" height="9"/></svg>Stop</button></div>`;
}

/* ---------- Gamecast tab ---------- */
function cardDrive(){
  const st = R.st, d = openDrive();
  let title = 'Current Drive', sub = '';
  if (st.final) title = 'Final';
  else if (st.phase === 'kick') title = st.kickKind === 'free' ? 'Free Kick' : 'Kickoff';
  else if (st.phase === 'try') title = 'Try';
  else if (d && d.team === st.poss) sub = driveSum(d);
  const down = st.phase === 'kick' ? (st.kickKind === 'free' ? 'Free kick' : 'Kickoff') : st.phase === 'try' ? 'Try'
    : `${ord(st.down)} & ${st.ltg >= R.FL ? 'Goal' : fy(st.ltg - st.spot)}`;
  const ball = R.yl(st.poss, st.phase === 'kick' ? st.kickFrom : st.spot);
  const lp = lastPlay();
  return `<section class="card">
    <div class="card-hd">${st.final ? '' : teamMark(st.poss, 34)}<div><h2 class="card-title">${title}</h2>${sub ? `<div class="card-sub">${esc(sub)}</div>` : ''}</div>${ui.viewer ? rpCtl() : ''}</div>
    ${st.final ? `<div class="cd-split"><div><div class="cd-lbl">${esc(g.teams.A.name)}</div><div class="cd-val">${st.score.A}</div></div><i></i><div><div class="cd-lbl">${esc(g.teams.H.name)}</div><div class="cd-val">${st.score.H}</div></div></div>`
      : `<div class="cd-split"><div><div class="cd-lbl">Down:</div><div class="cd-val">${esc(down)}</div></div><i></i><div><div class="cd-lbl">Ball on:</div><div class="cd-val">${esc(ball)}</div></div></div>`}
    <div class="fieldbox" id="field"></div>
    ${lp ? `<div class="inner lp"><div class="lp-hd"><div class="lp-title">${esc(playTitle(lp))}</div><span class="pill">Last Play</span></div>
      <div class="lp-txt">${lp.wiped ? `<s>${esc(lp.wiped)}</s> ` : ''}${esc(lp.text)}</div>
      <div class="lp-sit">${esc(lp.sit)}${lp.clk != null && lp.q <= 4 ? ` · ${whenTxt(lp.q, lp.clk)}` : ''}</div></div>` : ''}
  </section>`;
}
// One quarter's cell in a line score: blank while the game hasn't reached it, and an X in a finished game for a
// quarter that was never played (8-man ends at 45 points from the half on; weather and forfeits do the same).
// The columns a line score shows: four quarters, then one for each overtime the game went to — OT, 2OT, 3OT…
// Everywhere that draws a line score asks this, so the card, the strip, the scoreboard and the exports agree.
function lineCols(st){
  const A = st.lines.A || [], H = st.lines.H || [];
  // The last overtime the game actually reached: whoever scored in it, or the clock having got there. A scoreless
  // overtime still gets its column — leaving it out would shift 4OT's points under 3OT.
  let last = 3;
  for (let i = 4; i < Math.max(A.length, H.length); i++) if (A[i] || H[i]) last = i;   // 0 alone isn't an overtime
  if (st.q > 4) last = Math.max(last, st.q - 1);                                       // the clock reached it
  return Array.from({length:last + 1}, (_, i) => i);
}
const colLabel = i => i < 4 ? String(i + 1) : i === 4 ? 'OT' : `${i - 3}OT`;
// A box score posted with only the final has no quarter figures at all: its quarters are blank, not X.
const noQuarters = st => ![...(st.lines.A || []), ...(st.lines.H || [])].some(v => v != null);
function qCell(st, s, i){
  const v = st.lines[s][i];
  if (v == null) return noQuarters(st) ? '' : 'X';                  // the scorer left this quarter blank
  if (st.typed) return v;                                           // typed by hand: show it, reached or not
  if (i < 4 && st.final && i >= (st.qPlayed || 0)) return 'X';
  return i === 4 || st.q > i || st.final ? v : '';
}
function cardLinescore(){
  const st = R.st, T = g.teams, cols = lineCols(st);
  return `<section class="card"><div class="tbl-wrap"><table class="ls">
    <thead><tr><th></th>${cols.map(i => `<th>${colLabel(i)}</th>`).join('')}<th>T</th></tr></thead>
    <tbody>${['A', 'H'].map(s => `<tr><td><span class="tm">${teamMark(s, 22)}${esc(schoolName(T[s].name))}</span></td>${cols.map(i => `<td>${qCell(st, s, i)}</td>`).join('')}<td class="tot">${st.score[s]}</td></tr>`).join('')}</tbody>
  </table></div></section>`;
}
function scoringList(){
  if (!R.scoring.length) return '<div class="empty">No scores yet.</div>';
  let h = '', q = null;
  for (const e of R.scoring){
    if (e.q !== q){ h += `<div class="qhd">${qName(e.q)}</div>`; q = e.q; }
    const d = R.drives.find(x => x.i1 === e.i && x.team === e.side);
    h += `<div class="inner scard">${teamMark(e.side, 46)}
      <div><div class="sc-title">${({TD:'Touchdown', FG:'Field Goal', Safety:'Safety'})[e.how] || esc(e.how)}</div><div class="sc-time">${whenTxt(e.q, e.clk)}</div></div>
      <div class="sc-score"><b>${e.A}</b><b>${e.H}</b><span>${esc(ab('A'))}</span><span>${esc(ab('H'))}</span></div>
      <div class="sc-desc">${esc(e.desc)}</div>${d ? `<div class="sc-drive">${driveSum(d)}</div>` : ''}</div>`;
  }
  return h;
}
// Every play, grouped by quarter with a header where each drive begins. Newest first unless `oldFirst`.
let pbpSortPick = null; try { pbpSortPick = localStorage.getItem('pressbox.pbpSort'); } catch (e) {}
const pbpOldFirst = () => (pbpSortPick || (ui.viewer ? 'old' : 'new')) === 'old';
function playsList(oldFirst = false){
  if (!R.log.length) return '<div class="empty">No plays yet. Record the opening kickoff to start the log.</div>';
  // "WIN ball at WIN 23" says where the ball is, it isn't a play. Fans never see those lines; the scorer sees only
  // the ones he typed (they carry his text), to fix one — not the ones an import put in. Play numbers count what's shown.
  const shown = e => !(e.t === 'set' && (ui.viewer || !e.src)), num = [];
  let c = 0; R.log.forEach(e => { if (shown(e)) num[e.i] = ++c; });
  const row = e => {
    const open = ui.open === e.i;
    // Viewers get outcomes only: no typed shorthand, no bookkeeping tags.
    const tags = ui.viewer ? e.tags.filter(([, t]) => t !== 'Spot') : e.tags;
    let h = `<button type="button" class="pl ${open ? 'open' : ''}" data-row="${e.i}">
      <div><div class="pl-clk">${e.clk != null && !(g.plays[e.i] || {}).clkGuess ? mmss(e.clk) : '—'}</div><span class="pl-no">Play ${num[e.i]}</span></div>
      <div><div class="pl-sit">${['endq', 'final'].includes(e.t) ? '' : esc(e.sit)}${(() => { const q = playSrc(e); return q ? ` <code class="qsrc">${esc(q)}</code>` : ''; })()}</div>
      <div class="pl-txt">${e.wiped ? `<s>${esc(e.wiped)}</s> ` : ''}${esc(e.text)}${tags.length ? `<span class="tags">${tagHtml(tags)}</span>` : ''}</div></div></button>`;
    // Editing a play, or adding one before it, opens the entry box right there in the log (Chuck, 2026-11-05);
    // renderView moves #pad into the slot. A play put in before this one lands on its earlier side.
    if (ui.editing === e.i && !ui.viewer){
      const slot = `<div class="pl-slot" data-slot="${e.i}"></div>`;
      if (!ui.ins) return h.replace('class="pl ', 'class="pl editing ') + slot;
      return oldFirst ? slot + h : h + slot;
    }
    if (open){
      const editable = !['endq', 'final', 'to'].includes(e.t);
      h += `<div class="pl-act">${editable ? `<button class="btn small" data-edit="${e.i}">Edit</button>` : ''}
        <button class="btn small" data-ins="${e.i}">Add a play before</button>
        <button class="btn small danger" data-del="${e.i}">${ui.confirm === e.i ? 'Tap again to delete' : 'Delete'}</button>
        <button class="linkbtn" data-row="${e.i}">Close</button></div>`;
    }
    return h;
  };
  // Every play goes in a drive (Chuck, 2026-10-19, ESPN's play-by-play): a finished drive folds into one line —
  // how it ended, plays, yards and time, the score after it — and opens or folds on a tap.
  // Plays between drives: a kickoff opens the next drive, a try or the end of a quarter closes the last one.
  // Plays after the last drive with none to follow (the kickoff just recorded) stand on their own, always open.
  const D = R.drives, CK = driveClocks(), groups = D.map((d, k) => ({d, k, plays:[]})), loose = [];
  const owner = [];
  D.forEach((d, k) => { if (d.i0 == null) return; const end = d.open || d.i1 == null ? R.log.length - 1 : d.i1; for (let i = d.i0; i <= end; i++) owner[i] = k; });
  let kicked;   // where the last kickoff went; a flag before the first snap goes with it, or it lands ahead of the kick
  R.log.forEach(e => {
    if (!shown(e)) return;
    let k = owner[e.i];
    if (k != null) kicked = undefined;
    else if (kicked !== undefined) k = kicked;
    else {
      const next = D.findIndex(d => d.i0 != null && d.i0 > e.i);
      let prev = -1; D.forEach((d, j) => { if (d.i1 != null && d.i1 < e.i) prev = j; });
      // An end of quarter logged while a kickoff was due is still the end of the quarter, not a kick.
      const kick = e.t === 'ko' || (e.phase === 'kick' && !['endq', 'final', 'to', 'note'].includes(e.t));
      k = kick ? (next >= 0 ? next : null) : prev >= 0 ? prev : next >= 0 ? next : null;
      // A flag on the team that just got the ball (Chuck, 2026-11-28: Derby's holding after the interception sat in
      // Mill Valley's drive) goes with that team's drive, or stands on its own until its first snap.
      // A try stays with the drive that scored, even a defensive score (a pick-six's try belongs with the drive it ended).
      if (!kick && k === prev && e.poss && D[prev].team !== e.poss && e.t !== 'try' && e.phase !== 'try') k = next >= 0 && D[next].team === e.poss ? next : null;
      if (k === prev && next < 0 && !['try', 'endq', 'final', 'to', 'pen', 'note'].includes(e.t) && e.phase !== 'try') k = null;
      if (kick) kicked = k;
    }
    if (k == null) loose.push(e); else groups[k].plays.push(e);
  });
  const RES = {TD:'Touchdown', FG:'Field Goal', Punt:'Punt', INT:'Interception', Fumble:'Fumble', Downs:'Turnover on Downs', Safety:'Safety',
    'Missed FG':'Missed Field Goal', 'Blocked FG':'Blocked Field Goal', Half:'End of Half', 'End of game':'End of Game',
    'End of regulation':'End of Regulation', 'End of OT':'End of OT'};
  const head = (gr, isOpen) => {
    const d = gr.d, last = gr.plays[gr.plays.length - 1] || R.log[d.i1 != null ? d.i1 : R.log.length - 1];
    const title = d.open ? (R.st.final ? 'Drive' : 'Current Drive') : RES[d.res] || 'Drive', top = CK[gr.k] && CK[gr.k].top;
    return `<button type="button" class="inner scard pbd ${isOpen ? 'on' : ''}" data-pdrive="${d.i0}" aria-expanded="${isOpen}">${teamMark(d.team, 40)}
      <div><div class="sc-title">${esc(title)}</div><div class="sc-time">${plural2(d.plays, 'play')}, ${plural2(Math.round(d.last - d.start), 'yard')}${top != null ? `, ${mmss(top)}` : ''}</div></div>
      <div class="pbd-r"><div class="sc-score"><b>${last ? last.A : 0}</b><b>${last ? last.H : 0}</b><span>${esc(ab('A'))}</span><span>${esc(ab('H'))}</span></div><i class="pbd-chev" aria-hidden="true"></i></div></button>`;
  };
  const list = groups.filter(gr => gr.plays.length).map(gr => ({q:gr.d.q, gr, plays:gr.plays}));
  if (loose.length) list.push({q:loose[0].q, gr:null, plays:loose});
  if (!oldFirst) list.reverse();
  let h = '', lastQ = null;
  for (const it of list){
    if (it.q !== lastQ){ h += `<div class="qhd">${qName(it.q)}</div>`; lastQ = it.q; }
    const plays = oldFirst ? it.plays : it.plays.slice().reverse();
    if (!it.gr){ h += plays.map(row).join(''); continue; }
    const key = `${g.id}:${it.gr.d.i0}`, pick = ui.pbpFold && ui.pbpFold[key];
    // The scorer sees every drive open and folds what they like (Chuck, 2026-10-30); anyone on a link sees them
    // folded, all but the drive under way.
    const isOpen = (ui.editing != null && it.plays.some(e => e.i === ui.editing)) || (pick != null ? pick : !ui.viewer || it.gr.d.open);
    h += head(it.gr, isOpen) + (isOpen ? `<div class="pbd-plays">${plays.map(row).join('')}</div>` : '');
  }
  // The admin can open or fold every drive at once (Chuck, 2026-11-14).
  let adm = ui.admin; try { adm = adm || localStorage.getItem('pressbox.admin') === '1'; } catch (e) {}
  const tools = adm && list.some(it => it.gr) ? `<div class="pbd-all"><button type="button" class="h-btn" data-pfoldall="1">Expand all</button><button type="button" class="h-btn" data-pfoldall="0">Collapse all</button></div>` : '';
  return `${tools}<div class="plays">${h}</div>`;
}
function cardPbp(){
  const mode = ui.pbp || (ui.viewer ? 'scoring' : 'all');
  return `<section class="card"><div class="card-hd"><h2 class="card-title">Play-by-Play</h2></div>
    <div class="segctl" role="group" aria-label="Which plays"><button type="button" data-pbp="scoring" aria-pressed="${mode === 'scoring'}">Scoring Plays</button><button type="button" data-pbp="all" aria-pressed="${mode === 'all'}">All Plays</button><button type="button" data-pbp="drives" aria-pressed="${mode === 'drives'}">Drives</button></div>
    ${mode === 'scoring' ? scoringList() : mode === 'drives' ? driveChart() : playsList()}
    <div class="card-ft"><button class="linkbtn2" data-tab="pbp">Full Play-by-Play</button></div></section>`;
}

/* ---------- Box Score tab: each stat group, both teams side by side ---------- */
const BOX_CATS = [
  ['Passing', ['C/Att', 'Yds', 'TD', 'Int', 'Lng', 'Sack'], p => p.pa || p.psk, p => [`${p.pc}/${p.pa}`, p.py, p.ptd, p.pint, p.plg, p.psk], 'py'],
  ['Rushing', ['Car', 'Yds', 'Avg', 'TD', 'Lng'], p => p.ru, p => [p.ru, p.ry, avg(p.ry, p.ru), p.rtd, p.rlg], 'ry'],
  ['Receiving', ['Rec', 'Yds', 'Avg', 'TD', 'Lng'], p => p.re, p => [p.re, p.rey, avg(p.rey, p.re), p.retd, p.relg], 'rey'],
  // Fumbles (Chuck, 2026-10-07, ESPN's table): fumbles, lost, and recoveries — the defense's and his own side's.
  ['Fumbles', ['Fum', 'Lost', 'Rec'], p => p.fum || p.fuml || p.fr || p.ofr, p => [p.fum || 0, p.fuml || 0, (p.fr || 0) + (p.ofr || 0)], p => (p.fum || 0) * 10 + (p.fr || 0) + (p.ofr || 0)],
  ['Defense', ['Tot', 'Solo', 'Ast', 'TFL', 'Sack', 'Int', 'PBU', 'FF', 'FR'], p => p.tk || p.ast || p.sk || p.dint || p.pbu || p.ff || p.fr || p.bk,
    p => [p.tk + p.ast, p.tk, p.ast, fy(p.tfl), fy(p.sk), p.dint, p.pbu, p.ff, p.fr], p => p.tk + p.ast],
  ['Kicking', ['FG', 'Lng', 'XP', 'KO', 'TB', 'Pts'], p => p.fga || p.xpa || p.ko, p => [`${p.fgm}/${p.fga}`, p.fglg || '—', `${p.xpm}/${p.xpa}`, p.ko, p.ktb, p.fgm * 3 + p.xpm + (p.kadj || 0)], 'fga'],
  ['Punting', ['No', 'Yds', 'Avg', 'Lng', 'In 20', 'TB'], p => p.pu, p => [p.pu, p.puy, avg(p.puy, p.pu), p.pulg, p.pi20, p.ptb], 'pu'],
  // Kick and punt returns each get a table of their own (Chuck, 2026-11-06).
  ['Kick Returns', ['No', 'Yds', 'Avg', 'Lng', 'TD'], p => p.kr, p => [p.kr, p.kry, avg(p.kry, p.kr), p.krlg, p.krtd || 0], 'kry'],
  ['Punt Returns', ['No', 'Yds', 'Avg', 'Lng', 'TD'], p => p.pr, p => [p.pr, p.pry, avg(p.pry, p.pr), p.prlg, p.prtd || 0], 'pry']];
function viewBoxTab(){
  const T = g.teams;
  // The sort column is a key, or a sum of them — the defense goes in order of total tackles.
  const val = (p, key) => typeof key === 'function' ? key(p) || 0 : p[key] || 0;
  const pick = (s, keep, key) => Object.values(R.S.pl[s]).filter(keep).sort((a, b) => (a.n === 'team') - (b.n === 'team') || val(b, key) - val(a, key));
  let h = '';
  // A pasted box score has no longest gains and no sacks to show (Chuck, 2026-10-08): those columns go, a gamecast keeps them.
  const gone = g.box || g.statBox ? ['Lng', 'Sack'] : [];
  for (const [title, heads0, keep, row0, key] of BOX_CATS){
    const keepCol = heads0.map(x => !gone.includes(x));
    const heads = heads0.filter((x, i) => keepCol[i]), row = p => row0(p).filter((v, i) => keepCol[i]);
    const lists = {A:pick('A', keep, key), H:pick('H', keep, key)};
    if (!lists.A.length && !lists.H.length) continue;
    const table = s => `<div><div class="bx-team">${teamMark(s, 22)}${ui.viewer ? `<a class="tlink" href="?team=${encodeURIComponent(schoolName(T[s].name))}">${esc(schoolName(T[s].name))}</a>` : esc(schoolName(T[s].name))}</div>${lists[s].length
      ? `<div class="tbl-wrap"><table class="st"><thead><tr><th>${title}</th>${heads.map(x => `<th>${x}</th>`).join('')}</tr></thead>
        <tbody>${lists[s].map(p => `<tr><td>${plName(s, p.n)}</td>${row(p).map(v => `<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
      : `<div class="muted" style="font-size:13px;padding:6px 0">No ${title.toLowerCase()}${/s$/.test(title) ? '' : ' stats'}</div>`}</div>`;
    h += `<section class="card"><div class="card-hd"><h2 class="card-title">${title}</h2></div><div class="bx2${heads.length >= 8 ? ' wide' : ''}">${table('A')}${table('H')}</div></section>`;
  }
  // The scorer can hand the player stats over to a pasted box score (a stream that cut off before the end).
  const own = !ui.viewer && !g.box && g.plays.length ? `<section class="card"><div class="line"><button type="button" class="btn small" data-statbox-open>${g.statBox
    ? 'Edit the pasted player stats' : 'Use a pasted box score for player stats'}</button></div></section>` : '';
  return own + (h || '<section class="card"><div class="empty">No player stats yet.</div></section>');
}

/* ---------- Team Stats: ESPN's comparison (Chuck, 2026-11-28: "can we mimic this", the Notre Dame-Syracuse card).
   One bar a row, split between the teams: the visitors' share striped and the home team's solid, each in its own
   color, so two schools in the same color still read apart. 3rd and 4th down as made/tried, split by the made. ---------- */
// A color too pale to see on the white card (a gold, a silver) draws in the page's ink instead.
function barInk(c0){
  const c = lift(c0);
  const m = /^#?([0-9a-f]{6})$/i.exec(String(c || ''));
  if (!m) return 'var(--ink-2)';
  const n = parseInt(m[1], 16), lum = (0.2126 * (n >> 16 & 255) + 0.7152 * (n >> 8 & 255) + 0.0722 * (n & 255)) / 255;
  return lum > 0.8 ? 'var(--ink-2)' : '#' + m[1];
}
const cmpFill = (s, c) => s === 'A' ? `repeating-linear-gradient(135deg,${c} 0 2px,transparent 2px 5px)` : c;
function cmpRows(full){
  const S = R.S.team, conv = (m, a) => `${m}/${a}`;
  const rows = [
    ['Total Yards', s => S[s].rushY + S[s].passY],
    ['Turnovers', s => S[s].fumL + S[s].passInt],
    ['1st Downs', s => S[s].fd],
    ['Passing Yards', s => S[s].passY],
    ['Rushing Yards', s => S[s].rushY],
    ['Penalties', s => S[s].pen, s => `${S[s].pen}-${fy(S[s].penY)}`],
    ['3rd Down', s => S[s].d3m, s => conv(S[s].d3m, S[s].d3a)],
    ['4th Down', s => S[s].d4m, s => conv(S[s].d4m, S[s].d4a)]];
  if (S.A.top || S.H.top) rows.push(['Possession', s => S[s].top, s => mmss(S[s].top)]);
  // A box score carries whatever the paper printed: show the rows it filled in, and nothing it left out.
  const any = r => ['A', 'H'].some(s => { const v = r[1](s); return typeof v === 'number' ? v > 0 : !!v; });
  const keep = R.box ? rows.filter(any)
    : full ? rows : rows.filter(r => ['Total Yards', 'Turnovers', '1st Downs', 'Penalties', '3rd Down', '4th Down', 'Possession'].includes(r[0]));
  const T = g.teams, ink = {A:barInk(T.A.color), H:barInk(T.H.color)};
  return keep.map(([label, v, show]) => {
    const a = Math.max(0, v('A')), h = Math.max(0, v('H')), tot = a + h, wa = tot ? a / tot * 100 : 50;
    const seg = (s, w) => w > 0 ? `<i style="width:${w}%;background:${tot ? cmpFill(s, ink[s]) : 'var(--line)'}"></i>` : '';
    return `<div class="cmp"><div class="cmp-top"><b>${show ? show('A') : v('A')}</b><span>${label}</span><b>${show ? show('H') : v('H')}</b></div>
      <div class="cmp-bar">${seg('A', wa)}${seg('H', 100 - wa)}</div></div>`;
  }).join('');
}
function cardCmp(full){
  const T = g.teams, key = s => `<i class="cmp-key" style="background:${cmpFill(s, barInk(T[s].color))}"></i>`;
  return `<section class="card"><div class="card-hd"><h2 class="card-title">Team Stats</h2></div>
    <div class="cmp-teams"><span>${teamMark('A', 40)}${key('A')}${esc(ab('A'))}</span><span>${esc(ab('H'))}${key('H')}${teamMark('H', 40)}</span></div>
    ${cmpRows(full)}${full ? '' : '<div class="card-ft"><button class="linkbtn2" data-tab="team">Full Team Stats</button></div>'}</section>`;
}
function cardTeamTable(){
  return `<section class="card"><div class="card-hd"><h2 class="card-title">Stat Details</h2></div><div class="tbl-wrap"><table class="st">
    <thead><tr><th></th><th>${esc(ab('A'))}</th><th>${esc(ab('H'))}</th></tr></thead>
    <tbody>${teamRows().map(([l, f]) => `<tr><td>${l}</td><td>${f('A')}</td><td>${f('H')}</td></tr>`).join('')}</tbody></table></div></section>`;
}
function cardDrives(){
  if (!R.drives.length) return '';
  // Quarter only: the clock at the start and the drive's length aren't wanted here.
  return `<section class="card"><div class="card-hd"><h2 class="card-title">Drives</h2></div><div class="tbl-wrap"><table class="st">
    <thead><tr><th>Team</th><th>Qtr</th><th>Start</th><th>Plays</th><th>Yds</th><th>Result</th></tr></thead>
    <tbody>${R.drives.map(d => `<tr><td>${esc(ab(d.team))}</td><td>${perLabel(d.q)}</td><td>${esc(R.yl(d.team, d.start))}</td>
      <td>${d.plays}</td><td>${Math.round(d.last - d.start)}</td><td>${esc(d.res)}</td></tr>`).join('')}</tbody></table></div></section>`;
}

/* ---------- Drive chart (Play-by-Play): every drive in order, how it began and ended, and what it used ---------- */
// The clock a scorer types sticks until it's changed, so a time counts only on the play where it was set.
// A drive's start is the last clock set from the previous drive's last play through this drive's first;
// its end is the first clock set from its last play through the next drive's first. Otherwise, a dash.
// For each drive: where the clock stood at its start (t0) and end (t1), and the time it used (top); null if not known.
function driveClocks(){
  const D = R.drives, L = R.log, P = g.plays, qSec = (g.set.qtr || 12) * 60;
  const set = i => typeof P[i].clk === 'number' && (!i || L[i - 1].q !== L[i].q || P[i].clk !== P[i - 1].clk);
  const clockIn = (a, b, q, last) => {
    let hit = null;
    for (let i = Math.max(0, a); i <= Math.min(b, L.length - 1); i++) if (L[i].q === q && set(i)){ hit = P[i].clk; if (!last) break; }
    return hit;
  };
  let endAt = null;
  const timed = P.some(p => typeof p.clk === 'number' && p.t !== 'endq');
  return D.map((d, k) => {
    const prev = D[k - 1], next = D[k + 1];
    // The clock can't run back up within a quarter, so a start later than the last drive's end takes that end,
    // and an end later than its own start is a mistyped clock, left out.
    // A drive starts the moment the last one ended (Chuck, 2026-11-07: "it starts as soon as the [last] drive ends",
    // kickoffs included), and the first drive of a quarter at the top of it. Only when the last drive's end isn't
    // known is a clock typed after it used, and never this drive's own first play: that's when the play was over.
    let t0 = null;
    if (d.q <= 4){
      if (endAt && endAt.q === d.q) t0 = endAt.t;
      else if ((!prev || prev.endQ < d.q) && timed) t0 = qSec;
      else t0 = clockIn(prev ? prev.i1 : 0, d.i0 - 1, d.q, true);
    }
    if (t0 != null && endAt && endAt.q === d.q && t0 > endAt.t) t0 = endAt.t;
    let t1 = d.open || d.endQ > 4 ? null : clockIn(d.i1, next ? next.i0 : L.length - 1, d.endQ, false);
    // A clock that hit 0:00 stays there, so a drive whose last play is at 0:00 ends at 0:00 even if the zero was typed earlier.
    if (t1 == null && !d.open && d.endQ <= 4 && d.i1 != null && P[d.i1] && P[d.i1].clk === 0 && L[d.i1].q === d.endQ) t1 = 0;
    if (t1 != null && t0 != null && d.endQ === d.q && t1 > t0) t1 = null;
    endAt = t1 != null ? {q:d.endQ, t:t1} : null;
    return {t0, t1, top:t0 != null && t1 != null ? Math.max(0, (d.endQ - d.q) * qSec + t0 - t1) : null};
  });
}
// How a drive's team got the ball: a kickoff between the two drives, or how the other team's drive ended.
// The drive chart and the printed sheet both ask this.
function driveHow(d, prev){
  const P = g.plays;
  if (d.q > 4) return 'OT';
  if (!prev) return 'Kickoff';
  for (let i = prev.i1 + 1; i < d.i0; i++) if (P[i] && P[i].t === 'ko') return P[i].res === 'onside' ? 'Onside' : 'Kickoff';
  // After a score or the half the ball comes by a kick, even when the scorer only typed where the drive began.
  if (['TD', 'FG', 'Half'].includes(prev.res)) return 'Kickoff';
  if (prev.res === 'Safety') return 'Free kick';
  return ['Punt', 'Downs', 'INT', 'Fumble', 'Missed FG', 'Blocked FG'].includes(prev.res) ? prev.res : '—';
}
function driveChart(){
  const D = R.drives, P = g.plays;
  if (!D.length) return '<div class="empty">No drives yet.</div>';
  const CK = driveClocks(), how = driveHow;
  const badge = r => ['TD', 'FG'].includes(r) ? 'score' : ['INT', 'Fumble', 'Downs', 'Safety'].includes(r) ? 'to' : '';
  let rows = '', dash = false;
  const tm = v => { if (v == null){ dash = true; return '—'; } return mmss(v); };
  D.forEach((d, k) => {
    const prev = D[k - 1];
    if (prev && d.q > 2 && d.q <= 4 && prev.q <= 2) rows += '<tr class="dc-half"><td colspan="12">2nd Half</td></tr>';
    if (d.q > 4 && (!prev || prev.q <= 4)) rows += '<tr class="dc-half"><td colspan="12">Overtime</td></tr>';
    const {t0, t1, top} = CK[k];
    // A drive left open in a game that's already over says nothing: a dash, not "In progress".
    const res = d.open ? (R.st.final ? '—' : 'In progress') : d.res, b = badge(res), ot = d.q > 4;
    rows += `<tr><td><span class="dc-tm">${teamMark(d.team, 22)}${esc(ab(d.team))}</span></td>
      <td class="sep">${esc(R.yl(d.team, d.start))}</td><td>${perShort(d.q)}</td><td>${ot ? '' : tm(t0)}</td><td>${esc(how(d, prev))}</td>
      <td class="sep">${esc(R.yl(d.team, d.last))}</td><td>${d.open ? '' : perShort(d.endQ)}</td><td>${d.open || ot ? '' : tm(t1)}</td>
      <td class="sep dc-res">${b ? `<span class="tag ${b}">${esc(res)}</span>` : esc(res)}</td><td class="num">${d.plays}</td><td class="num">${Math.round(d.last - d.start)}</td>
      <td class="num">${d.open || ot ? '' : top != null ? mmss(top) : '—'}</td></tr>`;
  });
  return `<div class="tbl-wrap"><table class="st dc">
    <thead><tr><th></th><th class="dc-grp sep" colspan="4">Drive Started</th><th class="dc-grp sep" colspan="3">Drive Ended</th><th class="dc-grp sep" colspan="4">Consumed</th></tr>
      <tr><th>Team</th><th class="sep">Spot</th><th>Qtr</th><th>Time</th><th>Obtained</th><th class="sep">Spot</th><th>Qtr</th><th>Time</th>
      <th class="sep">Result</th><th class="num">Plays</th><th class="num">Yds</th><th class="num">TOP</th></tr></thead>
    <tbody>${rows}</tbody></table></div>${dash ? '<p class="hint dc-note">A dash means the clock wasn’t entered at that point in the game.</p>' : ''}`;
}
const cardDriveChart = () => R.drives.length ? `<section class="card"><div class="card-hd"><h2 class="card-title">Drive Chart</h2></div>${driveChart()}</section>` : '';

/* ---------- side rail ---------- */
function cardLeaders(){
  const cats = [
    ['Passing Yards', p => p.pa, p => p.py, p => `${p.pc}/${p.pa}, ${p.py} YDS${p.ptd ? `, ${p.ptd} TD` : ''}${p.pint ? `, ${p.pint} INT` : ''}`],
    ['Rushing Yards', p => p.ru, p => p.ry, p => `${p.ru} CAR, ${p.ry} YDS${p.rtd ? `, ${p.rtd} TD` : ''}`],
    ['Receiving Yards', p => p.re, p => p.rey, p => `${p.re} REC, ${p.rey} YDS${p.retd ? `, ${p.retd} TD` : ''}`],
    ['Tackles', p => p.tk + p.ast, p => p.tk + p.ast, p => `${p.tk + p.ast} TKL${p.sk ? `, ${fy(p.sk)} SK` : ''}${p.dint ? `, ${p.dint} INT` : ''}`]];
  const cell = (s, has, val, line) => {
    const best = Object.values(R.S.pl[s]).filter(p => p.n !== 'team' && has(p) > 0).sort((a, b) => val(b) - val(a))[0];
    if (!best) return `<div class="ldr ldr-empty"><div class="ldr-mark">${teamMark(s, 28)}</div><div class="ldr-name muted">—</div></div>`;
    return `<div class="ldr"><div class="ldr-mark">${teamMark(s, 28)}</div><div class="ldr-name">${plName(s, best.n)}</div>
      <div class="ldr-big">${fy(val(best))}</div><div class="ldr-line">${esc(line(best))}</div></div>`;
  };
  // Tackles only when the game has some recorded; a box score never does.
  const shown = cats.filter(([t]) => t !== 'Tackles' || ['A', 'H'].some(s => Object.values(R.S.pl[s]).some(p => p.tk + p.ast > 0)));
  return `<section class="card"><div class="card-hd"><h2 class="card-title">Game Leaders</h2></div>
    ${shown.map(([t, has, val, line]) => `<div class="ldr-cat">${t}</div><div class="ldr-row">${cell('A', has, val, line)}${cell('H', has, val, line)}</div>`).join('')}</section>`;
}
// Game Leaders, Team Stats, then Win Probability for a game with plays (27-winprob.js).
function renderRail(){
  const el = $('#rail'); if (!el || !g || !R) return;
  el.innerHTML = cardLeaders() + cardCmp(false) + (wpShow(g) ? cardWinProb() : '');
  wpBind();
}

// A game scored play by play that has reached the 3rd quarter can be split at the half. Not a pasted box score:
// its numbers are for the whole game.
function halfSplit(){
  if (g.box || g.statBox || !R || !R.log.length) return null;
  const e = R.log.find(e => e.q >= 3); if (!e) return null;
  const h = e.i;
  return {1:() => replay(g, h), 2:() => replay(g, g.plays.length, h)};
}
const halfBar = on => `<div class="segctl half-tog" role="group" aria-label="Which half">${[['all', 'Full Game'], ['1', '1st Half'], ['2', '2nd Half']]
  .map(([k, l]) => `<button type="button" data-half="${k}" aria-pressed="${on === k}">${l}</button>`).join('')}</div>`;
function renderView(){
  document.querySelectorAll('#tabs .gtab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === ui.tab)));
  if (!g || !R) return;
  const pbpCard = () => { const old = pbpOldFirst();
    return `<section class="card"><div class="card-hd"><h2 class="card-title">Play-by-Play</h2>
      <div class="segctl" role="group" aria-label="Order"><button type="button" data-pbsort="old" aria-pressed="${old}">First to last</button><button type="button" data-pbsort="new" aria-pressed="${!old}">Most recent</button></div></div>${playsList(old)}</section>`; };
  // A game entered from a box score has no plays: Gamecast and Play-by-Play show its scoring summary.
  const scoringCard = () => `<section class="card"><div class="card-hd"><h2 class="card-title">Scoring Summary</h2></div>${scoringList()}</section>`;
  const V = g.box
    ? (({gamecast:() => cardLinescore() + scoringCard() + viewBoxTab(), box:viewBoxTab, pbp:scoringCard, team:() => cardLinescore() + cardCmp(true)})[ui.tab] || (() => ''))
    : ({gamecast:() => cardDrive() + cardLinescore() + cardPbp(), box:viewBoxTab, pbp:() => pbpCard() + cardDriveChart(),
        team:() => cardLinescore() + cardCmp(true) + cardTeamTable() + cardDrives()})[ui.tab] || (() => '');
  // The entry box goes home before the log is redrawn (or it would be wiped with it), then back into the play's slot.
  // Moving it drops the cursor, so a box being typed in gets it back where it was.
  const pad = $('#pad'), view = $('#view'), act = document.activeElement, typing = pad && act && pad.contains(act) && act.matches('input,textarea');
  const sel = typing ? [act.selectionStart, act.selectionEnd] : null;
  if (pad && view.contains(pad)) view.before(pad);
  // Box Score and Team Stats split by half (Chuck, 2026-11-06): the same cards drawn from the plays of one half.
  const split = ['box', 'team'].includes(ui.tab) ? halfSplit() : null, half = split && split[ui.half] ? ui.half : 'all';
  if (half === 'all') view.innerHTML = (split ? halfBar('all') : '') + V();
  else { const full = R; R = split[half](); try { view.innerHTML = halfBar(half) + V(); } finally { R = full; } }
  const slot = ui.editing != null && view.querySelector(`.pl-slot[data-slot="${ui.editing}"]`);
  if (pad && slot) slot.append(pad);
  if (typing && document.activeElement !== act && act.isConnected){ act.focus({preventScroll:true}); try { act.setSelectionRange(...sel); } catch (e) {} }
  renderField();
}

// A play's shorthand beside it in the play-by-play: what was typed, or for a play that came in some other way (a
// host's Presto feed) the line that would make it. The scorer sees it in the tracker; the admin sees it everywhere
// (Chuck, 2026-11-28: "I should be able to see this on every play since I am admin").
function playSrc(e){
  if (ui.viewer && !ui.admin) return '';
  if (e.src) return e.src;
  if (['set', 'endq', 'final', 'note'].includes(e.t) || typeof playShort !== 'function' || typeof quickTeams !== 'function') return '';
  const p = g.plays[e.i]; if (!p) return '';
  try { return playShort(p, {poss:e.poss, spot:e.spot, down:e.down, kickKind:e.phase === 'kick' && /free/i.test(e.text || '') ? 'free' : 'kickoff'}); } catch (err) { return ''; }
}
/* ================================================================
   The printed box score. Chuck, 2026-12-09, sent PrestoSports' newer print PDF (Colorado at Georgia Tech) and said
   "I'd like to change the PDFs to look like this". It replaced the 2026-10-19 monospace Butler CC sheet.
   Verdana, black on white, gray bands on every other row. The pages are: the summary (title, score by quarters,
   scoring summary), Team Statistics, Individual Offense, Individual Defensive, the Drive Chart and the Play By Play,
   each starting a new page. Drawn into #printsheet, which is the only thing on the page while printing
   (pb/1-head.html, @media print).
   ================================================================ */
const psNum = x => x % 1 ? x.toFixed(1) : String(x);
const psClk = s => s == null ? '' : mmss(s).padStart(5, '0');          // 02:03, as the sheet sets times
const psDash = v => v ? v : '—';                                        // the defense page dashes its zeros
const psAb = s => esc(String(ab(s)).toUpperCase());
// The scorer's clock sticks until it's changed, so a time shows only on the play where it was set.
function psClockSet(e){
  const P = g.plays;
  return clockUsed(g) && e.q <= 4 && typeof (P[e.i] || {}).clk === 'number' && (!e.i || R.log[e.i - 1].q !== e.q || P[e.i].clk !== P[e.i - 1].clk);
}

/* ---- Page 1: the title, score by quarters and scoring summary ---- */
function psHeader(){
  const T = g.teams, d = gameDay(g), fin = R.st.final;
  const date = `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}`;
  const rec = s => { const r = recordText(T[s], s, !fin, gameWeek(g), R.st.score).split(',')[0]; return r ? ` (${esc(r)})` : ''; };
  return `<div class="ps-title">${esc(schoolName(T.A.name))}${rec('A')} -vs- ${esc(schoolName(T.H.name))}${rec('H')}</div>
    <div class="ps-title">${date}</div>`;
}
function psLines(){
  const st = R.st, cols = lineCols(st), lab = i => i < 4 ? ord(i + 1) : colLabel(i), d = gameDay(g);
  const date = `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}`;
  return `<div class="ps-top"><div class="ps-facts"><div><b>Date:</b> ${date}</div></div>
    <table class="ps-ls"><thead><tr><th class="l">Score By Quarters</th>${cols.map(i => `<th>${lab(i)}</th>`).join('')}<th>Total</th></tr></thead>
    <tbody>${['A', 'H'].map(s => `<tr><td class="l">${psAb(s)}</td>${cols.map(i => `<td>${qCell(st, s, i)}</td>`).join('')}<td><b>${st.score[s]}</b></td></tr>`).join('')}</tbody></table></div>`;
}
function psScoring(){
  if (!R.scoring.length) return '';
  const CK = R.drives.length ? driveClocks() : [];
  const rows = R.scoring.map(e => {
    const k = R.drives.findIndex(x => x.i1 === e.i && x.team === e.side), d = R.drives[k];
    const top = d && CK[k] && CK[k].top != null ? `, TOP ${psClk(CK[k].top)}` : '';
    const drive = d ? `, ${plural2(d.plays, 'play')}, ${plural2(Math.round(d.last - d.start), 'yard')}${top}` : '';
    const clk = e.clk != null && e.q <= 4 && (g.box || clockUsed(g)) ? psClk(e.clk) : '';
    return `<tr><td class="l">${perShort(e.q)}</td><td class="l">${clk}</td><td class="l ps-play">${psAb(e.side)} - ${esc(e.desc)}${drive}</td><td>${e.A}</td><td>${e.H}</td></tr>`;
  }).join('');
  return `<div class="ps-h2">Scoring Summary</div><table class="ps-t ps-sc">
    <thead><tr><th class="l">Qtr</th><th class="l">Time</th><th class="l">Scoring Play</th><th>${psAb('A')}</th><th>${psAb('H')}</th></tr></thead><tbody>${rows}</tbody></table>`;
}

/* ---- Team Statistics: headings in capitals, the lines under them stepped in ---- */
function psTeam(){
  const S = R.S.team, P = s => Object.values(R.S.pl[s]), sum = (s, k) => P(s).reduce((t, p) => t + (p[k] || 0), 0);
  const o = s => s === 'A' ? 'H' : 'A';
  const rows = [
    ['FIRST DOWNS', 0, s => S[s].fd],
    ['Rushing', 1, s => S[s].fdR], ['Passing', 1, s => S[s].fdP], ['Penalty', 1, s => S[s].fdX],
    ['NET YARDS RUSHING', 0, s => S[s].rushY],
    ['Attempts', 1, s => S[s].rushN], ['Avg. Per Rush', 1, s => avg(S[s].rushY, S[s].rushN)], ['Rushing TDs', 1, s => sum(s, 'rtd')],
    ['NET YARDS PASSING', 0, s => S[s].passY],
    ['Comp. - Att. - Int.', 1, s => `${S[s].passC}-${S[s].passA}-${S[s].passInt}`], ['Avg. / Att.', 1, s => avg(S[s].passY, S[s].passA)],
    ['Avg. / Comp.', 1, s => avg(S[s].passY, S[s].passC)], ['TDs', 1, s => S[s].passTD || sum(s, 'ptd')],
    ['TOTAL OFFENSE YARDS', 0, s => S[s].rushY + S[s].passY],
    ['Plays', 1, s => S[s].rushN + S[s].passA], ['Avg. / Play', 1, s => avg(S[s].rushY + S[s].passY, S[s].rushN + S[s].passA)],
    ['Fumbles - Lost', 1, s => `${S[s].fum}-${S[s].fumL}`],
    ['Penalties - Yards', 1, s => `${S[s].pen}-${psNum(S[s].penY)}`],
    ['PUNTS-YARDS', 0, s => `${S[s].pnt}-${S[s].pntY}`], ['Avg. / Punt', 1, s => avg(S[s].pntY, S[s].pnt - S[s].pntBlk)],
    ['Inside 20', 1, s => sum(s, 'pi20')], ['Touchbacks', 1, s => S[s].pntTB],
    ['KICKOFFS-YARDS', 0, s => `${S[s].koN}-${S[s].koY}`], ['Avg. Yards / Kickoff', 1, s => avg(S[s].koY, S[s].koN)], ['Touchbacks', 1, s => S[s].koTB],
    ['RETURNS', 0, () => ''],
    ['Punt: Total - Yards - TDs', 1, s => `${S[s].prN}-${S[s].prY}-${sum(s, 'prtd')}`], ['Punt: Avg. / Return', 1, s => avg(S[s].prY, S[s].prN)],
    ['Kickoff: Total - Yards - TDs', 1, s => `${S[s].krN}-${S[s].krY}-${sum(s, 'krtd')}`], ['Kickoff: Avg. / Return', 1, s => avg(S[s].krY, S[s].krN)],
    ['INT: Total - Yards', 1, s => `${S[s].intN}-${S[s].intY}`],
    ['MISCELLANEOUS', 0, () => '']];
  if (S.A.top || S.H.top) rows.push(['Possession Time', 1, s => mmss(S[s].top)]);
  rows.push(['3rd Down Conversions', 1, s => `${S[s].d3m} of ${S[s].d3a}`], ['4th Down Conversions', 1, s => `${S[s].d4m} of ${S[s].d4a}`],
    ['Sacks: Total - Yards', 1, s => `${psNum(S[o(s)].sk)}-${S[o(s)].skY}`],
    ['PAT: Total - Made', 1, s => `${sum(s, 'xpa')}-${sum(s, 'xpm')}`], ['Field Goals: Total - Made', 1, s => `${sum(s, 'fga')}-${sum(s, 'fgm')}`]);
  // A pasted box score carries only what the paper printed: rows with nothing in them for either side go.
  // So do averages with no yards behind them (a scorer who kept kickoffs but not how far they went).
  const empty = v => !/[1-9]/.test(String(v));
  const keep = rows.filter(r => r[2]('A') === '' || !((g.box || r[0].startsWith('Avg.')) && empty(r[2]('A')) && empty(r[2]('H'))));
  return `<section class="ps-page"><table class="ps-t ps-ts">
    <thead><tr><th class="l">Team Statistics</th><th>${psAb('A')}</th><th>${psAb('H')}</th></tr></thead>
    <tbody>${keep.map(([l, k, f]) => `<tr><td class="l${k ? ' in' : ''}">${l}</td><td>${f('A')}</td><td>${f('H')}</td></tr>`).join('')}</tbody></table></section>`;
}

/* ---- Individual Offense: both teams side by side, one table per stat group, a Totals row under each ---- */
// cols: [heading, value(p)]; tot(list) gives the Totals cells, or nothing for a group without one.
function psSide(s, title, cols, keep, sort, tot, opt = {}){
  const list = Object.values(R.S.pl[s]).filter(keep).sort((a, b) => (a.n === 'team') - (b.n === 'team') || sort(b) - sort(a));
  // What the team line has that no player does (a kneel or a snap over the punter's head) goes on a TEAM row, as the PDF
  // does, so the Totals match Team Statistics.
  const left = opt.rest && !list.some(p => p.n === 'team') ? opt.rest(s, list) : null;
  if (left) list.push(Object.assign({n:'team'}, left));
  const head = opt.head || `<tr><th class="l">${title}</th>${cols.map(c => `<th>${c[0]}</th>`).join('')}</tr>`;
  const body = list.map(p => `<tr><td class="l">${p.n === 'team' ? 'TEAM' : esc(PT(s, p.n))}</td>${cols.map(c => `<td${opt.cls ? ` class="${opt.cls(c)}"` : ''}>${c[1](p)}</td>`).join('')}</tr>`).join('');
  const t = list.length && tot ? tot(list) : null;
  return `<table class="ps-t ps-pl${opt.tcls ? ` ${opt.tcls}` : ''}"><thead>${head}</thead><tbody>${body}</tbody>
    ${t ? `<tfoot><tr><td class="l">${opt.total || 'Totals'}</td>${t.map((v, i) => `<td${opt.cls ? ` class="${opt.cls(cols[i])}"` : ''}>${v}</td>`).join('')}</tr></tfoot>` : ''}</table>`;
}
function psGroup(title, cols, keep, sort, tot, opt){
  if (!['A', 'H'].some(s => Object.values(R.S.pl[s]).some(keep))) return '';
  return `<div class="ps-two ps-grp">${['A', 'H'].map(s => `<div>${psSide(s, title, cols, keep, sort, tot, opt)}</div>`).join('')}</div>`;
}
// Every field goal tried, in order, from the play-by-play: quarter, clock where it was set, distance and result.
function psFieldGoals(){
  const P = g.plays, att = {A:[], H:[]};
  for (const e of R.log){
    const p = P[e.i];
    if (!p || p.t !== 'fg' || !e.poss) continue;
    const m = /(\d+)-yard field goal/.exec(e.text || '');
    att[e.poss].push({k:p.k, q:e.q, clk:psClockSet(e) ? p.clk : null, d:p.d || (m ? m[1] : ''), res:p.res === 'good' ? 'GOOD' : p.res === 'blk' ? 'BLKD' : 'MISSED'});
  }
  if (!att.A.length && !att.H.length) return '';
  const side = s => `<table class="ps-t ps-pl"><thead><tr><th class="l">Field Goals</th><th>Qtr.</th><th>Clock</th><th>Yds.</th><th class="l">Result</th></tr></thead>
    <tbody>${att[s].map(a => `<tr><td class="l">${esc(a.k ? PT(s, String(a.k)) : 'Team')}</td><td>${perShort(a.q)}</td><td>${psClk(a.clk)}</td><td>${a.d}</td><td class="l">${a.res}</td></tr>`).join('')}</tbody></table>`;
  return `<div class="ps-two ps-grp"><div>${side('A')}</div><div>${side('H')}</div></div>`;
}
function psOffense(){
  const add = (L, k) => L.reduce((t, p) => t + (p[k] || 0), 0), most = (L, k) => Math.max(0, ...L.map(p => p[k] || 0));
  // A pasted box score has no longest gains: those columns go, as on the Box Score tab.
  const lg = !(g.box || g.statBox), L = (a, v) => lg ? a.concat([v]) : a;
  const T = g.teams;
  const groups = [
    psGroup('Passing', L([['Cmp', p => p.pc], ['Att.', p => p.pa], ['Yds.', p => p.py], ['TD', p => p.ptd], ['INT', p => p.pint]], ['Long', p => p.plg || 0]).concat([['Sack', p => p.psk || 0]]),
      p => p.pa, p => p.pa * 1000 + p.py, a => L([add(a, 'pc'), add(a, 'pa'), add(a, 'py'), add(a, 'ptd'), add(a, 'pint')], most(a, 'plg')).concat([add(a, 'psk')])),
    psGroup('Rushing', L([['Att.', p => p.ru], ['Net', p => p.ry], ['TD', p => p.rtd]], ['Lg.', p => p.rlg || 0]).concat([['Avg.', p => avg(p.ry, p.ru)]]),
      p => p.ru, p => p.ry, a => L([add(a, 'ru'), add(a, 'ry'), add(a, 'rtd')], most(a, 'rlg')).concat([avg(add(a, 'ry'), add(a, 'ru'))]),
      {rest:(s, list) => { const t = R.S.team[s], n = t.rushN - add(list, 'ru'), y = t.rushY - add(list, 'ry'); return n > 0 ? {ru:n, ry:y, rtd:0, rlg:0} : null; }}),
    psGroup('Receiving', L([['Rec.', p => p.re], ['Yds', p => p.rey], ['TD', p => p.retd]], ['Long.', p => p.relg || 0]),
      p => p.re, p => p.rey, a => L([add(a, 're'), add(a, 'rey'), add(a, 'retd')], most(a, 'relg'))),
    psGroup('Punting', [['Punts', p => p.pu], ['Yds.', p => p.puy], ['Avg.', p => avg(p.puy, p.pu)], ['Long', p => p.pulg || 0], ['In. 20', p => p.pi20 || 0], ['TB', p => p.ptb || 0]],
      p => p.pu, p => p.pu, a => [add(a, 'pu'), add(a, 'puy'), avg(add(a, 'puy'), add(a, 'pu')), most(a, 'pulg'), add(a, 'pi20'), add(a, 'ptb')]),
    psReturns(lg, add, most),
    psFieldGoals(),
    psGroup('Kickoffs', [['No.', p => p.ko], ['Yds.', p => p.koy], ['TB', p => p.ktb || 0], ['Avg.', p => avg(p.koy, p.ko)]], p => p.ko, p => p.ko, null)];
  return `<section class="ps-page"><div class="ps-title">Individual Offense</div>
    <div class="ps-two ps-names"><div>${esc(schoolName(T.A.name))}</div><div>${esc(schoolName(T.H.name))}</div></div>${groups.join('')}</section>`;
}
// All Returns: punts, kickoffs and interceptions in one table, a rule between the three.
function psReturns(lg, add, most){
  const keep = p => p.pr || p.kr || p.dint;
  const cols = [['No.', p => p.pr || 0, 'pr'], ['Yds.', p => p.pry || 0, 'pr'], ...(lg ? [['Lg', p => p.prlg || 0, 'pr e']] : []),
    ['No.', p => p.kr || 0, 'kr'], ['Yds.', p => p.kry || 0, 'kr'], ...(lg ? [['Lg', p => p.krlg || 0, 'kr e']] : []),
    ['No.', p => p.dint || 0, 'in'], ['Yds.', p => p.dintY || 0, 'in']];
  if (!lg){ cols[1][2] += ' e'; cols[3][2] += ' e'; }
  const n = lg ? 3 : 2;
  const head = `<tr class="ps-sup"><th></th><th colspan="${n}" class="c e">Punts</th><th colspan="${n}" class="c e">Kickoffs</th><th colspan="2" class="c">Interceptions</th></tr>
    <tr><th class="l">All Returns</th>${cols.map(c => `<th class="${c[2].includes('e') ? 'e' : ''}">${c[0]}</th>`).join('')}</tr>`;
  const tot = a => [add(a, 'pr'), add(a, 'pry'), ...(lg ? [most(a, 'prlg')] : []), add(a, 'kr'), add(a, 'kry'), ...(lg ? [most(a, 'krlg')] : []), add(a, 'dint'), add(a, 'dintY')];
  return psGroup('All Returns', cols, keep, p => (p.pry || 0) + (p.kry || 0) + (p.dintY || 0), tot,
    {head, total:'Total', tcls:'ps-ret', cls:c => c[2].includes('e') ? 'e' : ''});
}

/* ---- Individual Defensive: a full-width table for each team, zeros as dashes ---- */
function psDefense(){
  const keep = p => p.tk || p.ast || p.sk || p.tfl || p.dint || p.pbu || p.ff || p.fr || p.bk;
  if (!['A', 'H'].some(s => Object.values(R.S.pl[s]).some(keep))) return '';
  const add = (L, k) => L.reduce((t, p) => t + (p[k] || 0), 0);
  const cols = [['Solo', p => psDash(p.tk)], ['Ast', p => psDash(p.ast)], ['Tot', p => psDash(p.tk + p.ast)], ['TFL', p => psDash(p.tfl && psNum(p.tfl))],
    ['Sack', p => psDash(p.sk && psNum(p.sk))], ['FF', p => psDash(p.ff)], ['FR', p => psDash(p.fr)], ['INT', p => psDash(p.dint)], ['BrUp', p => psDash(p.pbu)], ['Blkd', p => psDash(p.bk)]];
  const tot = a => [add(a, 'tk'), add(a, 'ast'), add(a, 'tk') + add(a, 'ast'), psNum(add(a, 'tfl')), psNum(add(a, 'sk')), add(a, 'ff'), add(a, 'fr'), add(a, 'dint'), add(a, 'pbu'), add(a, 'bk')].map(psDash);
  const T = g.teams;
  return `<section class="ps-page"><div class="ps-title">Individual Defensive</div>
    ${['A', 'H'].map(s => `<div class="ps-grp">${psSide(s, esc(schoolName(T[s].name)), cols, keep, p => (p.tk + p.ast) * 100 + p.tk, tot)}</div>`).join('')}</section>`;
}

/* ---- Drive Chart: each team's drives, how they began, how they ended, what they used ---- */
const PS_HOW = {Kickoff:'KO', Onside:'ONSIDE', 'Free kick':'FREE KICK', Punt:'PUNT', Downs:'DOWNS', INT:'INT', Fumble:'FUMB', 'Missed FG':'FGA',
  'Blocked FG':'FGA', TD:'TD', FG:'FG', Safety:'SAFETY', Half:'HALF', 'End of game':'END', 'End of OT':'END', OT:'OT'};
function psDrives(){
  const D = R.drives;
  if (!D.length) return '';
  const CK = driveClocks(), T = g.teams, how = r => PS_HOW[r] || String(r || '—').toUpperCase();
  const pyds = d => { const y = Math.round(d.last - d.start); return `${d.plays}-${y < 0 ? `(${y})` : y}`; };
  const team = s => {
    const rows = D.map((d, k) => [d, k]).filter(([d]) => d.team === s).map(([d, k]) => {
      const {t0, t1, top} = CK[k], ot = d.q > 4;
      const lost = d.open ? (R.st.final ? '—' : '') : how(d.res);
      return `<tr><td class="l">${perShort(d.q)}</td><td class="c e0">${esc(R.yl(d.team, d.start))}</td><td class="l">${ot ? '' : psClk(t0)}</td><td class="l">${how(driveHow(d, D[k - 1]))}</td>
        <td class="c e0">${esc(R.yl(d.team, d.last))}</td><td class="l">${d.open || ot ? '' : psClk(t1)}</td><td class="l">${lost}</td>
        <td class="c e0">${pyds(d)}</td><td class="l">${d.open || ot ? '' : psClk(top)}</td></tr>`;
    }).join('');
    return `<div class="ps-h2">${esc(schoolName(T[s].name))}</div><table class="ps-t ps-dc">
      <thead><tr class="ps-sup"><th></th><th colspan="3" class="c e0">Drive Started</th><th colspan="3" class="c e0">Drive Ended</th><th colspan="2" class="c e0">Consumed</th></tr>
      <tr><th class="l">Qtr</th><th class="c e0">Spot</th><th class="l">Time</th><th class="l">Obtained</th><th class="c e0">Spot</th><th class="l">Time</th><th class="l">How Lost</th><th class="c e0">Plays-Yds.</th><th class="l">TOP</th></tr></thead>
      <tbody>${rows}</tbody></table>`;
  };
  return `<section class="ps-page"><div class="ps-title">Drive Chart</div>${team('A')}${team('H')}</section>`;
}

/* ---- Play By Play: by quarter, a heading where each drive begins, down and distance beside every play ---- */
function psPbp(){
  const L = R.log.filter(e => e.t !== 'set');
  if (!L.length) return '';
  const driveOf = [], CK = driveClocks();
  R.drives.forEach((d, k) => { if (d.i0 == null) return; const end = d.open || d.i1 == null ? R.log.length - 1 : d.i1; for (let i = d.i0; i <= end; i++) driveOf[i] = [d, k]; });
  // "CU · 1st & 10 at CU 12" reads "1st and 10 at CU 12"; a kick or a try says just that.
  const sit = e => {
    if (['endq', 'final'].includes(e.t)) return '';
    const s = String(e.sit || '');
    if (/^(Kickoff|Free kick)/.test(s)) return s.split(' · ')[0];
    if (/^Try/.test(s)) return 'PAT';
    return s.replace(/^[^·]*·\s*/, '').replace(' & ', ' and ');
  };
  let h = '', q = null, lastD = null;
  for (const e of L){
    if (e.q !== q){ h += `${q != null ? '</tbody></table>' : ''}<div class="ps-qh">Start of ${qName(e.q)}</div><table class="ps-t ps-pbp"><tbody>`; q = e.q; lastD = null; }
    const dk = driveOf[e.i] || null, d = dk && dk[0];
    if (d && d !== lastD){
      const t0 = CK[dk[1]] && CK[dk[1]].t0;
      h += `<tr class="ps-dr"><td></td><td class="l">${esc(schoolName(g.teams[d.team].name))}${t0 != null && d.q <= 4 ? ` at ${psClk(t0)}` : ''}</td></tr>`;
    }
    lastD = d;
    const clk = psClockSet(e) ? `(${psClk(g.plays[e.i].clk)}) ` : '';
    h += `<tr><td class="l ps-nw">${esc(sit(e))}</td><td class="l">${clk}${e.wiped ? `<s>${esc(e.wiped)}</s> ` : ''}${esc(e.text)}</td></tr>`;
  }
  return `<section class="ps-page"><div class="ps-title">Play By Play</div>${h}</tbody></table></section>`;
}
const printSheet = () => `<section class="ps-first">${psHeader()}${psLines()}${psScoring()}</section>${psTeam()}${psOffense()}${psDefense()}${g.box ? '' : psDrives() + psPbp()}`;
/* ================================================================
   AVCTL — the Ark Valley-Chisholm Trail League and its four
   divisions, with the pages Butler County has: a scoreboard,
   standings, and player and team stats, all of it the league's own
   schools only. The alignment is KPreps' (its league pages, 2026);
   the names are this site's, so logos and rosters match.
   ================================================================ */
const AVCTL_DIV = ST ? {} : {
  I:   ['Campus', 'Derby', 'Hutchinson', 'Maize', 'Maize South', 'Salina South', 'Valley Center'],
  II:  ['Andover', 'Andover Central', 'Arkansas City', 'Eisenhower', 'Goddard', 'Newton', 'Salina Central'],
  III: ['Augusta', 'Buhler', 'Circle', 'McPherson', 'Mulvane', 'Winfield'],
  IV:  ['Andale', 'Clearwater', 'El Dorado', 'Rose Hill', 'Wellington', 'Wichita Collegiate']
};
// What KPreps and the schools themselves call some of them.
const AVCTL_ALIASES = {Campus:['Haysville Campus'], Eisenhower:['Goddard-Eisenhower'], Circle:['Towanda-Circle']};
const AVCTL = Object.keys(AVCTL_DIV).reduce((all, d) => all.concat(AVCTL_DIV[d]), []);
const AV_NAMES = ST ? [] : ['I', 'II', 'III', 'IV'];
const avctlOf = name => AVCTL.find(c => [c, ...(AVCTL_ALIASES[c] || [])].some(a => logoSlug(a) === logoSlug(name))) || null;
const avctlDiv = name => { const s = avctlOf(name); return s ? AV_NAMES.find(d => AVCTL_DIV[d].indexOf(s) > -1) : null; };
// A game belongs to the league if either team does.
const inAvctl = x => !!x && !!x.teams && (!!avctlOf(x.teams.A.name) || !!avctlOf(x.teams.H.name));

const AV_BOARD = new URLSearchParams(location.search).has('avctl');       // ?avctl: the league's scoreboard
const AV_STAND = new URLSearchParams(location.search).has('standings');   // ?standings: the four divisions
const AV_STATS = new URLSearchParams(location.search).has('avstats');     // ?avstats: the league's stats

/* ---------- standings ---------- */
const stand = {err:''};

async function startStandings(){
  ui.viewer = true; ui.stand = true; document.body.classList.add('viewer', 'bpage');
  $('#board').hidden = false;
  loadLogos(); renderStandings();
  try {
    const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-`;
    const [appM, fsM] = await Promise.all([import(base + 'app.js'), import(base + 'firestore.js')]);
    const fsdb = fsM.getFirestore(appM.initializeApp(firebaseConfig));
    scoresReady({fsM, fsdb});   // the scores strip, the hidden list, every shared game and the records
  } catch (e) { stand.err = 'Can’t reach the games. Check your connection and reload.'; renderStandings(); }
}

// A team's league season: every final on the site, with the division games counted apart from the rest,
// and home and away kept apart the way a standings table shows them. `peer` says which opponents count as
// league games: the team's own AVCTL division unless a league's page says otherwise (12c-leagues.js).
function avRecord(name, peer){
  const div = avctlDiv(name);
  const same = peer || (o => avctlDiv(o) === div);
  const r = {gp:0, w:0, l:0, t:0, pf:0, pa:0, dgp:0, dw:0, dl:0, dt:0, dpf:0, dpa:0, hw:0, hl:0, ht:0, aw:0, al:0, at:0,
    beat:new Set(), lostTo:new Set()};   // league opponents beaten and lost to, for head-to-head
  schoolRows(name).forEach(row => {
    const f = finalOf(row.x); if (!f.fin) return;
    const us = f.score[row.side], them = f.score[row.opp];
    const i = us > them ? 'w' : us < them ? 'l' : 't';
    r.gp++; r.pf += us; r.pa += them; r[i]++;
    if (!neutralGame(row.x)) r[(row.side === 'H' ? 'h' : 'a') + i]++;
    if (same(row.x.teams[row.opp].name)){
      r.dgp++; r.dpf += us; r.dpa += them; r['d' + i]++;
      const o = canonSchool(row.x.teams[row.opp].name);
      if (i === 'w') r.beat.add(o); else if (i === 'l') r.lostTo.add(o);
    }
  });
  return r;
}
// League winning percentage; a team yet to play a league game sits at .500, between the unbeaten and the winless.
const avPct = r => r.dw + r.dl + r.dt ? (r.dw + r.dt / 2) / (r.dw + r.dl + r.dt) : .5;
const allPct = r => r.w + r.l + r.t ? (r.w + r.t / 2) / (r.w + r.l + r.t) : .5;
// The table's order, as KPreps keeps it: league percentage, then fewer league losses, more league wins, the
// overall percentage, and the name.
const standOrder = (a, b) => avPct(b.r) - avPct(a.r) || (a.r.dl - b.r.dl) || (b.r.dw - a.r.dw)
  || allPct(b.r) - allPct(a.r) || a.name.localeCompare(b.name);
// Teams level in the league are put in order (Chuck, 2026-10-07: "Collegiate beat El Dorado"): head-to-head among
// them when they've all played each other, then league point differential, then the overall percentage and the name.
// There's no official tiebreaker for a league title, so co-champions still show the same record.
function standSort(rows){
  rows = rows.slice().sort(standOrder);
  const key = o => `${avPct(o.r).toFixed(4)}|${o.r.dl}|${o.r.dw}`, k = o => canonSchool(o.name), out = [];
  for (let i = 0; i < rows.length;){
    let j = i; while (j < rows.length && key(rows[j]) === key(rows[i])) j++;
    const g = rows.slice(i, j), met = (a, b) => a.r.beat.has(k(b)) || a.r.lostTo.has(k(b));
    const all = g.length > 1 && g.every(a => g.every(b => a === b || met(a, b)));
    const h2h = o => { let w = 0, n = 0; g.forEach(b => { if (b === o) return;
      if (o.r.beat.has(k(b))){ w++; n++; } else if (o.r.lostTo.has(k(b))) n++; }); return n ? w / n : .5; };
    out.push(...g.sort((a, b) => (all ? h2h(b) - h2h(a) : 0) || ((b.r.dpf - b.r.dpa) - (a.r.dpf - a.r.dpa))
      || allPct(b.r) - allPct(a.r) || a.name.localeCompare(b.name)));
    i = j;
  }
  return out;
}
const avRec = (w, l, t) => `${w}-${l}${t ? '-' + t : ''}`;

function standingsRows(div){
  return standSort(AVCTL_DIV[div].map(name => ({name, r:avRecord(name), rec:shownRecord(name)})));
}

// One standings table: the league games first, then the whole season — the way a league table reads.
function standingsCard(title, list){
  const rows = list.map(o => {
    const {r} = o, rec = o.rec || {};
    const overall = rec.rec || avRec(r.w, r.l, r.t);
    const home = rec.home || avRec(r.hw, r.hl, r.ht);
    const away = rec.away || avRec(r.aw, r.al, r.at);
    return `<tr><td class="rk">${cMark(o.name)}</td><td class="nm"><a class="tlink" href="?team=${encodeURIComponent(o.name)}">${esc(o.name)}</a></td>
      <td class="num gsep">${avRec(r.dw, r.dl, r.dt)}</td><td class="num">${r.dpf}</td><td class="num">${r.dpa}</td>
      <td class="num gsep">${esc(overall)}</td><td class="num">${r.pf}</td><td class="num">${r.pa}</td>
      <td class="num">${esc(home)}</td><td class="num">${esc(away)}</td></tr>`;
  }).join('');
  return `<section class="bcard ccard"><div class="ccard-hd"><h2>${esc(title)}</h2></div>
    <div class="tbl-wrap"><table class="ctbl av-st"><thead>
      <tr class="cgrp"><th class="rk"></th><th class="nm"></th><th colspan="3">${ST ? ST.group : 'League'}</th><th colspan="5">Overall</th></tr>
      <tr><th class="rk"></th><th class="nm"></th><th class="num gsep">W-L</th><th class="num">PF</th><th class="num">PA</th>
        <th class="num gsep">W-L</th><th class="num">PF</th><th class="num">PA</th><th class="num">Home</th><th class="num">Away</th></tr></thead>
    <tbody>${rows}</tbody></table></div></section>`;
}

// A state's standings: one class at a time, a table for each district (?standings&class=<class>).
function stStandingsHtml(){
  const names = ST.classes.map(c => c[1]);
  if (!names.includes(stand.cls)){ const q = new URLSearchParams(location.search).get('class'); stand.cls = names.includes(q) ? q : names[0]; }
  document.title = `${stand.cls} Standings · ${ST_LABEL} · ${SITE_TITLE}`;
  const head = `<section class="bcard bhead"><div class="bhead-top"><h1 class="c-title">${esc(ST_LABEL)} Standings</h1></div>
    <div class="c-pills st-cls">${names.map(n => `<button type="button"${n === stand.cls ? ' class="on"' : ''} data-stcls="${esc(n)}">${stClsTxt(n)}</button>`).join('')}</div></section>`;
  if (stand.err) return head + `<section class="bcard"><p class="bempty">${esc(stand.err)}</p></section>`;
  if (!allGames.list) return head + skelRows(8, 4);
  return head + LEAGUES.filter(l => l.cls === stand.cls).map(l => { const mine = new Set(l.teams.map(canonSchool));
    return standingsCard(l.short, standSort(l.teams.map(name => ({name, r:avRecord(name, o => mine.has(canonSchool(o))), rec:shownRecord(name)})))); }).join('');
}
document.addEventListener('click', e => {
  const b = ST && e.target.closest && e.target.closest('[data-stcls]'); if (!b) return;
  const cls = b.dataset.stcls, q = ui.teamPage ? 'teams' : 'standings';
  stand.cls = cls; history.replaceState(null, '', `?${q}&class=${encodeURIComponent(cls)}`);
  ui.teamPage ? renderTeamPage() : renderStandings();
});
function standingsHtml(){
  if (ST) return stStandingsHtml();
  document.title = `${SITE_AV ? 'Standings' : 'AVCTL Standings'} · ${SITE_TITLE}`;
  const head = leagueNav('standings');
  if (stand.err) return head + `<section class="bcard"><p class="bempty">${esc(stand.err)}</p></section>`;
  if (!allGames.list) return head + skelRows(8, 4);
  return head + AV_NAMES.map(div => standingsCard(`Division ${div}`, standingsRows(div))).join('');
}

function renderStandings(){
  if (!ui.stand) return;
  $('#board').innerHTML = LG ? lgStandingsHtml() : standingsHtml();
}

// A table scrolled sideways has its numbers passing under the pinned team name: mark it so the name can go
// solid while that is true. Scroll doesn't bubble, so this listens on the way down, and it survives a redraw.
document.addEventListener('scroll', e => {
  const w = e.target;
  if (w && w.classList && w.classList.contains('tbl-wrap')) w.classList.toggle('pinned', w.scrollLeft > 0);
}, true);
/* ================================================================
   Leagues — every league with a 2A-6A school in it (3A and 2A added
   2026-10-12), and the leagues of the four Butler County schools that aren't in the AVCTL
   (Bluestem, Douglass, Remington, and Flinthills, whose league is
   8-man), under State › Leagues. Each has three pages: its standings
   (the main one), player stats and team stats, the same pages the
   AVCTL has. Smaller schools come along with their leagues.
   The alignment is KPreps' (its league pages, 2026); the names are
   this site's, so logos and records match. .github/kp/leagues.py
   prints this table again if a league realigns. The AVCTL keeps its
   own four divisions in 12b-avctl.js and is listed here first.

     ?league=<slug>                 standings
     ?league=<slug>&lgstats         player stats (lgstats=rushing …)
     ?league=<slug>&lgstats=team    team stats
   ================================================================ */
// A state's groups are its districts, class by class.
const LEAGUES = ST ? ST.classes.flatMap(([c, name]) => [...new Set(ST.schools.filter(s => s.c === c).map(s => s.d))].sort((a, b) => typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b)))
  .map(d => ({slug:stGroupSlug(c, d), name:d === name ? name : `${name} ${stGrp(d)}`, short:typeof d === 'number' || d === name ? stGrp(d) : `${name} ${d}`, cls:name, teams:ST.schools.filter(s => s.c === c && s.d === d).map(s => s.n)}))) : [
  {slug:'big-east-league', name:"Big East League", teams:["Hiawatha", "Holton", "Jefferson West", "Nemaha Central", "Perry-Lecompton", "Riley County", "Rossville", "Royal Valley", "Sabetha", "Silver Lake", "St Marys"]},
  {slug:'cnc-league', name:"CNC League", teams:["Baxter Springs", "Columbus", "Frontenac", "Galena", "Girard", "Riverton", "St Mary's Colgan"]},
  {slug:'centennial-league', name:"Centennial League", teams:["Emporia", "Hayden", "Junction City", "Manhattan", "Topeka High", "Washburn Rural"]},
  {slug:'central-kansas-league', name:"Central Kansas League", teams:["Halstead", "Haven", "Hesston", "Hillsboro", "Hoisington", "Larned", "Nickerson", "Pratt", "Smoky Valley"]},
  {slug:'central-plains-league', name:"Central Plains League", teams:["Belle Plaine", "Chaparral", "Cheney", "Conway Springs", "Douglass", "Garden Plain", "Kingman", "Medicine Lodge", "Wichita Trinity"]},
  {slug:'eastern-kansas-league', name:"Eastern Kansas League", teams:["Bishop Miege", "Blue Valley", "Blue Valley North", "Blue Valley Northwest", "Blue Valley Southwest", "Blue Valley West", "St James", "St Thomas Aquinas"]},
  {slug:'flint-hills-league', name:"Flint Hills League", teams:["Council Grove", "Mission Valley", "Osage City", "Wabaunsee", "West Franklin"]},
  {slug:'frontier-league', name:"Frontier League", teams:["Baldwin", "Bonner Springs", "Eudora", "Louisburg", "Ottawa", "Paola", "Tonganoxie"]},
  {slug:'great-west-activities-conference', name:"Great West Activities Conference", teams:["Cimarron", "Colby", "Goodland", "Holcomb", "Hugoton", "Scott City", "Ulysses"]},
  {slug:'greater-wichita-athletic-league', name:"Greater Wichita Athletic League", teams:["Bishop Carroll", "Kapaun Mt Carmel", "Wichita East", "Wichita Heights", "Wichita North", "Wichita Northwest", "Wichita South", "Wichita Southeast", "Wichita West"]},
  {slug:'heart-of-america', name:"Heart of America", teams:["Hutch Trinity", "Inman", "Marion", "Moundridge", "Remington", "Sedgwick", "Sterling"]},
  {slug:'hi-plains-league', name:"Hi-Plains League", teams:["Lakin", "Southwestern Heights", "Syracuse"]},
  {slug:'kaw-valley-conference', name:"Kaw Valley Conference", teams:["Bishop Ward", "Maranatha"]},
  {slug:'meadowlark-conference', name:"Meadowlark Conference", teams:["Atchison", "Harmon", "Highland Park", "KC Sumner", "Schlagle", "Washington", "Wyandotte"]},
  {slug:'mid-continent-league', name:"Mid-Continent League", teams:["Norton", "Phillipsburg", "Plainville", "Russell", "Smith Center", "Thomas More Prep"]},
  {slug:'north-central-activities-association', name:"North Central Activities Association", teams:["Beloit", "Ellsworth", "Lyons", "Minneapolis", "Republic County", "Sacred Heart", "Southeast of Saline"]},
  {slug:'north-central-kansas-league', name:"North Central Kansas League", teams:["Abilene", "Chapman", "Clay Center", "Concordia", "Marysville", "Rock Creek", "Wamego"]},
  {slug:'northeast-kansas-league', name:"Northeast Kansas League", teams:["Atchison County", "Horton", "Jackson Heights", "Jefferson County North", "Maur Hill-Mount", "McLouth", "Oskaloosa", "Pleasant Ridge", "Riverside", "Valley Falls"]},
  {slug:'pioneer-league', name:"Pioneer League", teams:["Anderson County", "Burlington", "Iola", "Osawatomie", "Prairie View", "Santa Fe Trail", "Wellsville"]},
  {slug:'south-central-border-league', name:"South Central Border League", teams:["Cedar Vale-Dexter", "Central Burden", "Flinthills", "Oxford", "Sedan", "South Sumner", "Udall", "West Elk"]},
  {slug:'southeast-kansas-league', name:"Southeast Kansas League", teams:["Chanute", "Field Kindley", "Fort Scott", "Independence", "Labette County"]},
  {slug:'sunflower-league', name:"Sunflower League", teams:["Gardner Edgerton", "Lawrence", "Lawrence Free State", "Mill Valley", "Olathe East", "Olathe North", "Olathe Northwest", "Olathe South", "Olathe West", "Shawnee Mission East", "Shawnee Mission North", "Shawnee Mission Northwest", "Shawnee Mission South", "Shawnee Mission West"]},
  {slug:'three-rivers-league', name:"Three Rivers League", teams:["Central Heights", "Jayhawk-Linn", "Northeast-Arma", "Uniontown"]},
  {slug:'tri-valley-league', name:"Tri-Valley League", teams:["Bluestem", "Caney Valley", "Cherryvale", "Eureka", "Fredonia", "Humboldt", "Neodesha"]},
  {slug:'twin-valley-league', name:"Twin Valley League", teams:["Centralia", "Doniphan West", "Onaga", "Valley Heights"]},
  {slug:'twin-valley-league-8-man', name:"Twin Valley League (8-Man)", teams:["Axtell", "BV Randolph", "Clifton-Clyde", "Frankfort", "Hanover", "Linn", "Washington County"]},
  {slug:'united-kansas-conference', name:"United Kansas Conference", teams:["Basehor-Linwood", "De Soto", "Lansing", "Leavenworth", "Piper", "Seaman", "Shawnee Heights", "Spring Hill", "Topeka West", "Turner"]},
  {slug:'western-athletic-conference', name:"Western Athletic Conference", teams:["Dodge City", "Garden City", "Great Bend", "Hays", "Liberal"]},
];
// A league KPreps keeps as an 11-man and an 8-man page ("Twin Valley League (8-Man)") is one league here with a tab
// for each (Chuck, 2026-10-16): one name in the menu, and the page switches between them.
const lgPlain = n => n.replace(/\s*\((?:8|6)-Man\)$/, '');
const lgDivs = l => LEAGUES.filter(x => lgPlain(x.name) === lgPlain(l.name));
const lgDivName = l => (l.name.match(/\(((?:8|6)-Man)\)$/) || [, '11-Man'])[1];
// The Leagues menu, AVCTL first: its pages are on its own site, AVCTLstats.com.
const LEAGUE_MENU = [...(ST ? [] : [{name:'AVCTL', href:`${AV_SITE}?standings`}]),
  ...LEAGUES.filter(l => lgDivs(l)[0] === l).map(l => ({name:lgPlain(l.name), href:`?league=${l.slug}`}))];

const LG_Q = new URLSearchParams(location.search);
const LG = LEAGUES.find(l => l.slug === LG_Q.get('league')) || null;   // the league whose page this is
const LG_STATS = !!LG && LG_Q.has('lgstats');                          // its player or team stats
const LG_STAND = !!LG && !LG_STATS;                                    // its standings

// A school in this league, under the league's spelling of it, however a game writes it ("Wichita North" is North).
const lgOf = name => LG && name ? LG.teams.find(t => canonSchool(t) === canonSchool(name)) || null : null;
// A game belongs to the league if either team does.
const inLeague = x => !!x && !!x.teams && (!!lgOf(x.teams.A.name) || !!lgOf(x.teams.H.name));

// The three pages of a league, as tabs over each of them: Standings, Player Stats, Team Stats.
function leagueNav(on){
  if (SITE_AV) return '';   // the AVCTL site has these pages in its menu bar
  const av = !LG, base = av ? '' : `league=${LG.slug}`;
  const tabs = av
    ? [['standings', 'Standings', '?standings'], ['players', 'Player Stats', '?avstats'], ['team', 'Team Stats', '?avstats=team']]
    : [['standings', 'Standings', `?${base}`], ['players', 'Player Stats', `?${base}&lgstats`], ['team', 'Team Stats', `?${base}&lgstats=team`]];
  // 11-man and 8-man, where the league has both: the same page for the other one
  const divs = av ? [] : lgDivs(LG), page = {standings:'', players:'&lgstats', team:'&lgstats=team'}[on] ?? '';
  const divTabs = divs.length > 1 ? `<nav class="tp-links lg-divs" aria-label="11-man or 8-man">${divs.map(l =>
      `<a class="h-btn${l === LG ? ' on' : ''}" href="?league=${l.slug}${page}"${l === LG ? ' aria-current="page"' : ''}>${esc(lgDivName(l))}</a>`).join('')}</nav>` : '';
  return `<section class="bcard lg-head"><div class="bhead-top"><h1 class="c-title">${esc(av ? 'AVCTL' : lgPlain(LG.name))}</h1></div>
    ${divTabs}<nav class="c-tabs lg-tabs" aria-label="League pages">${tabs.map(([k, label, href]) =>
      `<a href="${href}"${k === on ? ' class="on" aria-current="page"' : ''}>${label}</a>`).join('')}</nav></section>`;
}

/* ---------- a league's standings: one table, its league games apart from the rest ---------- */
function lgStandingsHtml(){
  document.title = `${LG.name} Standings · ${SITE_TITLE}`;
  const head = leagueNav('standings');
  if (stand.err) return head + `<section class="bcard"><p class="bempty">${esc(stand.err)}</p></section>`;
  if (!allGames.list) return head + skelRows(10, 4);
  const rows = standSort(LG.teams.map(name => ({name, r:avRecord(name, o => !!lgOf(o)), rec:shownRecord(name)})));
  return head + standingsCard('Standings', rows);
}
/* ================================================================
   Sync. Games follow a Google sign-in through the stats project's own
   Firebase (fb-stats, kept apart from the Pick 'ems pool): collection
   "pressbox", one document per game, private to its owner. The copy in
   this browser stays the working copy, so the page keeps running with
   no signal; when two copies meet, whichever was edited last wins.
   Rules live in firestore.rules in the STATS folder.
   ================================================================ */
const FIREBASE_VERSION = '10.14.1';
const firebaseConfig = {
  apiKey:            'AIzaSyBnIdA4E1hhAOCIR51bjXHJKoAQ4kBIr3Q',
  authDomain:        'signin.pressrowlive.com',
  projectId:         'fb-stats-dc058',
  storageBucket:     'fb-stats-dc058.firebasestorage.app',
  messagingSenderId: '1096629098263',
  appId:             '1:1096629098263:web:6e0b8989816b0f7c09c952'
};
// Google refuses sign-in inside Facebook, Instagram, X and similar in-app browsers.
const IN_APP_BROWSER = /FBAN|FBAV|FB_IAB|Instagram|Twitter|LinkedInApp|Snapchat|Line\/|MicroMessenger|GSA\//i.test(navigator.userAgent)
  || /Android.*;\s*wv\)/i.test(navigator.userAgent);
// Sign-in keeps who is signed in in the browser's storage database (IndexedDB). On some iPhones that database stops
// answering — Safari's known hang — and sign-in then never says who it is: the tracker sat at "Connecting…", and the
// scoreboards waited on it for that night's games (Chuck, 2026-11-20). A 3-second check before every sign-in (that
// fix) failed on a busy page that was fine, signed his Mac out and left no Sign out (2026-11-27). Now sign-in is
// normal everywhere; only a device where it has really hung — no answer in 20 seconds, and the storage database
// itself not answering either — is switched for good to the page's ordinary storage, and reloaded once.
const AUTH_LOCAL = 'kms-auth-local';
const authLocal = () => { try { return localStorage.getItem(AUTH_LOCAL) === '1'; } catch (e) { return false; } };
function idbAnswers(ms){
  return new Promise(res => {
    let done = false; const end = v => { if (!done){ done = true; res(v); } };
    try { const r = indexedDB.open('kms-probe'); r.onsuccess = () => { try { r.result.close(); } catch (e) {} end(true); }; r.onerror = r.onblocked = () => end(false); }
    catch (e) { end(false); }
    setTimeout(() => end(false), ms);
  });
}
async function authFor(authM, app){
  if (authLocal()){
    try { return authM.initializeAuth(app, {persistence:[authM.browserLocalPersistence, authM.inMemoryPersistence], popupRedirectResolver:authM.browserPopupRedirectResolver}); }
    catch (e) { return authM.getAuth(app); }
  }
  const auth = authM.getAuth(app);
  let heard = false; const off = authM.onAuthStateChanged(auth, () => { heard = true; off(); });
  setTimeout(async () => {
    if (heard || await idbAnswers(5000)) return;
    try {
      localStorage.setItem(AUTH_LOCAL, '1');
      if (!sessionStorage.getItem('kms-auth-reload')){ sessionStorage.setItem('kms-auth-reload', '1'); location.reload(); }
    } catch (e) {}
  }, 20000);
  return auth;
}
const sync = {state:'off', user:null, api:null, unsub:null, first:true, timers:{}, pending:0, err:'', failed:new Set()};

async function startSync(){
  if (location.protocol === 'file:'){ sync.state = 'unavailable'; return renderSync(); }
  try {
    const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-`;
    const load = Promise.all(['app', 'auth', 'firestore'].map(m => import(base + m + '.js')));
    const [appM, authM, fsM] = await Promise.race([load, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 12000))]);
    const app = appM.initializeApp(firebaseConfig);
    sync.api = {authM, fsM, auth:await authFor(authM, app), fsdb:fsM.getFirestore(app)};
  } catch (e) { sync.state = 'unavailable'; return renderSync(); }
  const {authM, auth} = sync.api;
  pickPersistence();
  scoresReady(sync.api);   // shared games for the scoreboard need no sign-in
  watchRosters(sync.api);  // and other scorers' rosters, for Setup
  authM.getRedirectResult(auth).catch(err => { sync.err = friendlySync(err); renderSync(); });
  authM.onAuthStateChanged(auth, user => {
    if (sync.unsub){ sync.unsub(); sync.unsub = null; }
    sync.user = user; sync.first = true; sync.err = '';
    // The admin's devices remember it, so the scoreboard pages there sign in too and show Hide.
    ui.admin = !!user && user.uid === ADMIN_UID;
    try { localStorage.setItem('pressbox.admin', ui.admin ? '1' : ''); localStorage.setItem('pressbox.scorer', user ? '1' : ''); } catch (e) {}
    sync.state = user ? 'saving' : 'signed-out';
    if (!user && sync.editId) toast('Sign in to edit this game');
    if (user){ listen(); saveProfile(user); }
    if (ui.admin) setTimeout(pushPrivateFinals, 4000);   // after the page has drawn
    renderSync();
    if (typeof renderStart === 'function') renderStart();   // the sign-in gate opens or closes
  });
  // Still no word from sign-in after 12 seconds: say so, instead of "Connecting…" forever.
  setTimeout(() => { if (sync.state === 'off'){ sync.state = 'error'; sync.err = 'Can’t reach your account on this device. Close the browser all the way, then open the site again.'; renderSync(); } }, 12000);
  addEventListener('online', () => { retryFailed(); renderSync(); });
  addEventListener('offline', renderSync);
  setInterval(retryFailed, 30000);   // a signal can come back without the browser saying so
}

// Who a scorer is, for the admin’s Others window (Chuck, 2026-11-06: their email, not an account code). Private:
// public game records never carry it, since anyone can read those. One
// record per account, written once a day on sign-in, so games saved before this get a name too.
function saveProfile(user){
  if (!user.email) return;
  const key = `${user.uid}|${user.email}|${new Date().toDateString()}`;
  try { if (localStorage.getItem('pressbox.profile') === key) return; } catch (e) {}
  const {fsM, fsdb} = sync.api;
  putDoc(fsM, fsM.doc(fsdb, 'pressbox', `user-${user.uid}`), {owner:user.uid, updated:Date.now(), public:false, kind:'user',
    email:user.email, name:user.displayName || '', json:'{}'})
    .then(() => { try { localStorage.setItem('pressbox.profile', key); } catch (e) {} }).catch(() => {});
}
function openToEdit(){
  g = db.games[sync.editId]; sync.editId = null;
  resetUi(); ui.start = false; setCurrent(); persist(); refresh();
  if (g.box) boxPop();
}
const newestGame = () => Object.values(db.games).filter(x => !x.sample && !x.foreign).sort((a, b) => (b.updated || 0) - (a.updated || 0))[0];
// The game most recently saved, from this device or another, in place of an older one this device last had open —
// unless that game was asked for by name, or something is being typed or edited in it right now.
function newestOver(){
  const n = newestGame();
  if (!n || !g || g.sample || n.id === g.id || (g.updated || 0) >= (n.updated || 0) || ui.editing != null || ui.dlg) return false;
  // Asked for by name: kept, except that a finished game never holds the tracker over one still being played (Chuck,
  // 2026-11-20: "it keeps trying to make me do the Carroll game", last week's final, with Buhler-McPherson under way).
  // A refreshed page keeps its game only if that game was worked on in the last six hours.
  const fresh = Date.now() - (g.updated || 0) < 6 * 3600e3;
  if (ui.pinned === 'edit' || (ui.pinned && fresh && !(idleGame(g) && !idleGame(n)))) return false;
  g = n; resetUi(); return true;
}

function listen(){
  const {fsM, fsdb} = sync.api;
  const q = fsM.query(fsM.collection(fsdb, 'pressbox'), fsM.where('owner', '==', sync.user.uid));
  sync.unsub = fsM.onSnapshot(q, snap => {
    let changed = false, scored = false, current = null;
    if (!snap.metadata.fromCache) sync.remote = new Set(snap.docs.map(d => d.id));
    snap.docChanges().forEach(ch => {
      if (ch.type === 'removed' || ch.doc.metadata.hasPendingWrites) return;
      const id = ch.doc.id, d = ch.doc.data(), local = db.games[id];
      if (otherSt(d)) return;   // a game kept on another state's page
      if (id === teamsDocId()) return mergeTeams(d.json);        // the saved-teams library, not a game
      if (id === mySchoolsDocId() || d.kind === 'my-schools') return mergeMySchools(d.json);   // schools this scorer added, not a game
      if (id === HIDE_DOC || id === RECS_DOC || id === MINS_DOC || d.kind === 'user' || d.kind === 'roster' || d.kind === 'massey' || d.kind === 'flips') return;   // hidden games, team records, stat minimums, shared rosters, the old Massey lines, coin flips: not games
      if (d.kind === 'score'){ if (mergeScore(id, d)) scored = true; return; }   // a quick score, not a game
      const lu = local ? local.updated || 0 : -1, ru = d.updated || 0;
      if (ru > lu){
        if (d.deleted){ if (local){ delete db.games[id]; changed = true; if (g && g.id === id) current = 'gone'; } return; }
        let remote; try { remote = JSON.parse(d.json); } catch (e) { return; }
        const sound = soundGame(remote); if (!sound) return;   // a half-written record from another device
        db.games[id] = sound; changed = true;
        if (g && g.id === id) current = 'updated';
      } else if (local && lu > ru) syncPush(local, 0);
      // A game saved before the scoreboard existed gets its week, so fans' scoreboards can find it.
      else if (local && !d.deleted && !d.week) syncPush(local, 0);
      // The admin put this private game on the scoreboards once it was final: this device keeps it there too, or its
      // next save would take it back off.
      const cur = db.games[id];
      if (cur && d.public && d.finalLive && !cur.share && !cur.finalLive){ cur.share = true; cur.finalLive = true; changed = true; }
    });
    // Only the database's own answer says which games it has. The first answer can come from the browser's copy,
    // holding only the games other parts of the page happened to read, and taking that for the whole list sent
    // every game on this device up again on each visit: 206 at once on Chuck's laptop, which froze the page.
    if (sync.first && !snap.metadata.fromCache){
      sync.first = false;
      // Games made on this device before signing in go up to the account.
      const remoteIds = new Set(snap.docs.map(x => x.id));
      Object.values(db.games).forEach(x => { if (!x.sample && !x.foreign && !remoteIds.has(x.id)) syncPush(x, 0); });
      Object.values(qsLib()).forEach(x => { if (!remoteIds.has(x.id)) pushScore(x); });
      if (!remoteIds.has(teamsDocId()) && savedTeams().length) syncTeams(0);
      if (!remoteIds.has(mySchoolsDocId()) && mySchoolNames().length) syncMySchools(0);
      // A device still showing the sample opens the latest real game instead.
      if (g && g.sample && newestGame()){ g = newestGame(); resetUi(); ui.start = idleGame(g); current = 'opened'; changed = true; }
      // Signed in on a device that had an older game open: the account's latest game, which may be newer than any here.
      else if (newestOver()){ ui.start = idleGame(g); current = 'opened'; changed = true; }
    }
    if (current === 'updated') g = db.games[g.id];
    if (current === 'gone'){ g = newestGame() || sampleGame(); resetUi(); ui.start = idleGame(g); }
    if (changed){ db.games[g.id] = g; db.cur = g.id; }
    if (changed || scored) persist();
    if (scored) renderScores();
    if (current){
      if (ui.editing != null && ui.editing >= g.plays.length) resetUi();
      refresh();
      toast(current === 'opened' ? (ui.start ? 'Your games are synced' : 'Opened your latest game') : current === 'gone' ? 'That game was deleted on another device' : 'Updated from another device');
    }
    // ?edit=<id> on a device that didn't have the game yet: now it does, or the database says it isn't this account's.
    if (sync.editId && db.games[sync.editId]) openToEdit();
    else if (sync.editId && !snap.metadata.fromCache){ const id = sync.editId; sync.editId = null; if (ui.admin) editAnyone(id); else toast('That game isn’t in your account'); }
    if (ui.dlg === 'games') dlg().innerHTML = dlgGames();
    if (!sync.pending && !Object.keys(sync.timers).length && !sync.err) sync.state = 'on';
    renderSync();
  }, err => { sync.state = 'error'; sync.err = friendlySync(err); renderSync(); });
}

// The one-line score a shared link shows on social media ("Independence 14, Augusta 28" · "Final · Fri, Sep 11").
// The preview-page job in the site's repo (.github/previews.py) reads it from each shared game.
function shareCard(game){
  const A = game.teams.A.name, H = game.teams.H.name;
  try {
    const m = summary(game), day = gameDay(game).toLocaleDateString('en-US', {weekday:'short', month:'short', day:'numeric'});
    if (m.pre) return {t:`${A} at ${H}`, s:day};
    // The higher score first ("Augusta 28, Independence 14"); a tie keeps visitors first.
    const [hi, lo] = m.score.H > m.score.A ? [[H, m.score.H], [A, m.score.A]] : [[A, m.score.A], [H, m.score.H]];
    return {t:`${hi[0]} ${hi[1]}, ${lo[0]} ${lo[1]}`, s:`${m.status} · ${day}`};
  } catch (e) { return {t:`${A} at ${H}`, s:''}; }
}
// A game's link to share. On the site itself it's the preview page (/g/<id>/), which shows the game on social media
// and sends people straight to it.
const gameLink = id => !ST && location.hostname === 'football.pressrowlive.com'
  ? `https://football.pressrowlive.com/g/${encodeURIComponent(id)}/` : `${location.origin}${location.pathname}?game=${encodeURIComponent(id)}`;

function syncPush(game, delay = 700){
  // Another scorer's game (the admin editing it) goes back to them through saveForeign, a moment after each change.
  if (game && game.foreign) return autoForeign(game);
  if (!sync.user || !game || game.sample) return;
  clearTimeout(sync.timers[game.id]);
  sync.timers[game.id] = setTimeout(() => pushNow(game.id), delay);
  sync.state = 'saving'; renderSync();
}
async function pushNow(id){
  delete sync.timers[id];
  const game = db.games[id];
  if (!game || !sync.user) return;
  const {fsM, fsdb} = sync.api;
  sync.pending++;
  try {
    await putDoc(fsM, fsM.doc(fsdb, 'pressbox', id), {owner:sync.user.uid, updated:game.updated || Date.now(), public:!!game.share, week:gameWeek(game),
      title:`${game.teams.A.abbr} at ${game.teams.H.abbr}`, card:shareCard(game), json:JSON.stringify(game)});
    sync.err = ''; sync.failed.delete(id);
  } catch (e) { sync.err = friendlySync(e); sync.failed.add(id); }
  sync.pending--;
  sync.state = sync.err ? 'error' : sync.pending || Object.keys(sync.timers).length ? 'saving' : 'on';
  renderSync();
}
// A save that didn't reach the account is kept and tried again. Without this a game imported or scored where
// there is no signal stays on the one device, looking saved, and never reaches the scoreboards.
function retryFailed(){
  if (!sync.user || !sync.failed.size) return;   // tried even when the browser says offline: it can be wrong
  [...sync.failed].forEach(id => { if (db.games[id]) syncPush(db.games[id], 0); else sync.failed.delete(id); });
}
// Deleting leaves a marker rather than removing the document, so other devices learn about it too.
function syncDelete(id){
  if (!sync.user || id === 'sample') return;
  clearTimeout(sync.timers[id]); delete sync.timers[id];
  const {fsM, fsdb} = sync.api;
  putDoc(fsM, fsM.doc(fsdb, 'pressbox', id), {owner:sync.user.uid, updated:Date.now(), deleted:true, json:''})
    .catch(e => { sync.err = friendlySync(e); sync.state = 'error'; renderSync(); });
}

// Embedded browsers may block IndexedDB; walk down to whatever storage this one allows. Once, as the page loads.
async function pickPersistence(){
  const {authM, auth} = sync.api;
  for (const p of [...(authLocal() ? [] : [authM.indexedDBLocalPersistence]), authM.browserLocalPersistence, authM.browserSessionPersistence, authM.inMemoryPersistence]){
    try { await authM.setPersistence(auth, p); break; } catch (e) { /* try the next */ }
  }
}
async function signIn(){
  if (!sync.api) return openDialog('games');
  if (IN_APP_BROWSER) return toast('Open this page in Safari or Chrome to sign in');
  const {authM, auth} = sync.api, provider = new authM.GoogleAuthProvider();
  // The Google window opens straight from the tap, nothing awaited first: Safari only lets a window open in the same
  // moment as the click, and the storage step that used to run here first got it blocked as a pop-up (Chuck,
  // 2026-11-27: "I can't" sign in). That step now runs when the page loads (pickPersistence).
  try { await authM.signInWithPopup(auth, provider); }
  catch (err){
    let e = err;
    // Phones routinely block the popup; a redirect works where it doesn't.
    if (/popup-blocked|popup-closed-by-user|operation-not-supported/.test(err?.code || '')){
      try { await authM.signInWithRedirect(auth, provider); return; } catch (e2) { e = e2; }
    }
    sync.err = friendlySync(e); if (sync.err) toast(sync.err); renderSync();
  }
}
// Signing out takes the account's games off this device (Chuck, 2026-11-27: signed out, he could still see every
// game in the list). A game still waiting to go up stays, so nothing is lost.
async function signOutSync(){
  if (!sync.api) return;
  const mine = sync.remote || new Set(), waiting = id => sync.failed.has(id) || !!sync.timers[id];
  try { await sync.api.authM.signOut(sync.api.auth); } catch (e) { return toast(friendlySync(e)); }
  Object.keys(db.games).forEach(id => { const x = db.games[id]; if (x && !x.sample && (mine.has(id) || x.foreign) && !waiting(id)){ delete db.games[id]; goneIds.add(id); } });
  sync.remote = null;
  if (!db.games[g && g.id]) g = sampleGame();
  resetUi(); ui.start = true; persist(); refresh();
  if (ui.dlg === 'games' && dlg().open) dlg().innerHTML = dlgGames();
  toast('Signed out');
}
function friendlySync(e){
  const code = e?.code || '';
  if (code.includes('permission-denied')) return 'Firebase turned the save down. The Press Box rules may not be published yet.';
  if (code.includes('not-found') || /database .*does not exist/i.test(e?.message || '')) return 'The stats project has no Firestore database yet. Create one in the Firebase console.';
  if (code.includes('operation-not-allowed')) return 'Google sign-in isn’t switched on in the stats project yet (Authentication → Sign-in method).';
  if (code.includes('unauthorized-domain')) return 'Google sign-in isn’t allowed at this address yet. Add it in the stats Firebase project under Authentication → Settings → Authorized domains.';
  if (code.includes('disallowed-useragent') || code.includes('operation-not-supported')) return 'This browser can’t complete Google sign-in. Open the page in Safari or Chrome.';
  if (code.includes('web-storage-unsupported')) return 'This browser is blocking site storage, which sign-in needs. Open the page in Safari or Chrome.';
  if (code.includes('unavailable') || code.includes('network')) return 'Can’t reach the server. Your games are still saved on this device.';
  if (code.includes('cancelled') || code.includes('popup-closed')) return '';
  return e?.message || 'Something went wrong with sync.';
}

function renderSync(){
  const el = $('#sync'); if (!el) return;
  let s = sync.state;
  if (s === 'off'){ el.innerHTML = '<button class="abtn syncbtn busy" data-sync title="Connecting to your account"><i></i>Connecting…</button>'; return; }
  // The browser's own online flag can stick on "offline" after a change of network while saves go through fine
  // (Chuck, 2026-11-27, the 4A title game: "Offline · saved here", every play already in his account). It counts only
  // when something is actually waiting to go up.
  if (sync.user && navigator.onLine === false && (sync.pending || sync.failed.size || Object.keys(sync.timers).length)) s = 'offline';
  const label = {unavailable:'This device only', 'signed-out':'Sign in to sync', on:'Synced', saving:'Saving…', offline:'Offline · saved here', error:'Sync problem'}[s];
  const cls = {on:'ok', saving:'busy', offline:'busy', error:'bad'}[s] || '';
  const tip = sync.err || (sync.user ? `Signed in as ${sync.user.email || ''}` : s === 'unavailable' ? 'Syncing works on your own site' : 'Keep your games on every device');
  // The same bar as the other pages (Chuck, 2026-10-30): Synced, Live, Games, Others, Setup.
  el.innerHTML = `<button class="abtn syncbtn ${cls}" data-sync title="${esc(tip)}"><i></i>${label}</button>`;
  const ob = $('#othersbtn'); if (ob) ob.hidden = !ui.admin;
  if (ui.dlg === 'others' && dlg().open) dlg().innerHTML = dlgOthers();
  // Only the account line and the saved-where note: redrawing the whole list replays every game on the device, and
  // doing that on each status change froze Safari at sign-out and while saving (Chuck, 2026-11-27).
  if (ui.dlg === 'games' && dlg().open){ const a = $('#acct'); if (a) a.outerHTML = syncBlock(); const h = $('#g-saved'); if (h) h.textContent = savedWhere(); }
  if (ui.dlg === 'share' && dlg().open) dlg().innerHTML = dlgShare();
}

/* ---------- live look-in: ?live=<game id> shows a shared game, read-only ---------- */
// A game's own page: ?game=<id> (the older ?live=<id> links still work).
const LIVE_ID = new URLSearchParams(location.search).get('game') || new URLSearchParams(location.search).get('live');
async function startViewer(id){
  ui.viewer = true; document.body.classList.add('viewer');
  // The scoreboard's Box Score button opens a game straight to that tab.
  const tab0 = new URLSearchParams(location.search).get('tab');
  if (['gamecast', 'box', 'pbp', 'team'].includes(tab0)) ui.tab = tab0;
  $('#sample').hidden = true;
  if (!g) $('#view').innerHTML = `<div class="panel">${skelList(8, 4)}</div>`;
  let api; try { api = await viewerApi(); } catch (e) { viewerApiP = null; return viewerMessage('Can’t reach the live game. Check your connection and reload.'); }
  const {fsM, fsdb, asAdmin} = api;
  let noted = false;
  const gone = () => viewerMessage('This game isn’t being shared right now.');
  // Once per page: a school's gamecast calls this again each time that school's game changes.
  if (!startViewer.ready){ startViewer.ready = true; scoresReady({fsM, fsdb}); setInterval(renderLive, 5000); loadRatings(); }
  if (startViewer.unsub) startViewer.unsub();
  startViewer.unsub = fsM.onSnapshot(fsM.doc(fsdb, 'pressbox', id), snap => {
    const d = snap.exists() ? snap.data() : null;
    if (!d || d.deleted || (!d.public && !asAdmin)) return gone();
    if (otherSt(d)) return SITE_AV ? gone() : location.replace(`/${d.st ? d.st + '/' : ''}${location.search}`);   // another state's game: its own page
    if (!d.public && !noted){ noted = true; toast('Private game: only you, as the admin, can see it'); }
    // On the site itself the address becomes the game's preview link (/g/<id>/), so copying it and posting it shows
    // this game on social media. Only once that page exists: a brand-new game's link stays ?game=, which previews
    // as the site. The base keeps the page's own links pointing at the site.
    if (d.public && !ST && !SCHOOL_CAST && location.hostname === 'football.pressrowlive.com' && !location.pathname.startsWith('/g/') && !startViewer.checked){
      startViewer.checked = true;
      dataFetch(`${DATA}/g/${encodeURIComponent(id)}/`, {method:'HEAD'}).then(r => {
        if (!r.ok || location.pathname.startsWith('/g/')) return;
        if (!document.querySelector('base')){ const b = document.createElement('base'); b.href = '/'; document.head.prepend(b); }
        const tab = new URLSearchParams(location.search).get('tab');
        history.replaceState(null, '', `/g/${encodeURIComponent(id)}/${tab ? `?tab=${encodeURIComponent(tab)}` : ''}`);
      }).catch(() => {});
    }
    let game; try { game = soundGame(JSON.parse(d.json)); } catch (e) { return; }
    if (!game) return gone();   // a half-written copy: nothing to show, and it must not break the page
    g = game; $('#tabs').hidden = false;
    // The admin sees every play's shorthand on a game's own page too (Chuck, 2026-11-28): that needs the tracker's reader.
    if (asAdmin && !ui.admin){ ui.admin = true; loadTracker(() => { if (typeof renderView === 'function') renderView(); }); }
    refresh(); viewerTools(id, asAdmin);
    const [hi, lo] = R.st.score.H > R.st.score.A ? ['H', 'A'] : ['A', 'H'];   // the higher score first, like the link's preview
    document.title = `${schoolName(g.teams[hi].name)} ${R.st.score[hi]}, ${schoolName(g.teams[lo].name)} ${R.st.score[lo]} · ${SITE_TITLE}`;
  }, gone);
}
// Firebase for a watcher's page, set up once and shared (a school's gamecast moves from game to game).
let viewerApiP = null;
function viewerApi(){
  if (viewerApiP) return viewerApiP;
  return viewerApiP = (async () => {
    const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-`;
    // The admin's devices sign in here too, so an unshared game opened from All Games can be read.
    let admin = false; try { admin = localStorage.getItem('pressbox.admin') === '1'; } catch (e) {}
    const [appM, fs, authM] = await Promise.all(['app', 'firestore', ...(admin ? ['auth'] : [])].map(m => import(base + m + '.js')));
    const app = appM.initializeApp(firebaseConfig), fsdb = fs.getFirestore(app);
    let asAdmin = false;
    if (authM) asAdmin = await new Promise(res => { (async () => { const off = authM.onAuthStateChanged(await authFor(authM, app), u => { off(); res(!!u && u.uid === ADMIN_UID); }); })(); });
    return {fsM:fs, fsdb, asAdmin};
  })();
}

/* ---------- a school's gamecast: ?gamecast=<school> shows whatever game that school is playing ----------
   For a newspaper that wants Friday's game in an article before anyone has started keeping stats on it (a game only
   gets its own address once a scorer starts it). It watches this week's shared games and last week's: the school's
   game in progress, else this week's tracked game, else a note about the game coming up, else last week's game. */
const SCHOOL_CAST = new URLSearchParams(location.search).get('gamecast');
async function startSchoolCast(school){
  ui.viewer = true; document.body.classList.add('viewer');
  $('#sample').hidden = true;
  $('#view').innerHTML = '<div class="panel"><div class="empty">Finding the game…</div></div>';
  let api; try { api = await viewerApi(); } catch (e) { viewerApiP = null; return viewerMessage('Can’t reach the live game. Check your connection and reload.'); }
  const {fsM, fsdb} = api;
  loadLogos();   // a school's other names ("Haysville Campus") only match once the school list is here
  const now = weekKey(Date.now()), prev = weekKey(fromYmd(now).getTime() - 3 * 864e5);
  const weeks = {[now]:null, [prev]:null};
  let showing = null;
  const pick = () => {
    if (Object.values(weeks).some(v => v === null)) return;
    const want = canonSchool(String(school).replace(/[-_]+/g, ' '));
    const mine = [...Object.values(weeks[now]), ...Object.values(weeks[prev])]
      .filter(x => x.teams && x.teams.A && x.teams.H && ['A', 'H'].some(s => canonSchool(x.teams[s].name) === want));
    const newest = (a, b) => (b.updated || 0) - (a.updated || 0);
    const tracked = mine.filter(x => x.kind !== 'score' && (Array.isArray(x.plays) || x.box));
    const inProgress = x => { if (x.box || !x.plays.length) return false; try { return !replay(x).st.final; } catch (e) { return false; } };
    const live = tracked.filter(inProgress).sort(newest)[0];
    const thisWeek = tracked.filter(x => x._wk === now).sort(newest)[0];
    const coming = mine.filter(x => x.kind === 'score' && x._wk === now && !qsOver(x.per)).sort((a, b) => gameDay(a) - gameDay(b))[0];
    const game = live || thisWeek || (coming ? null : tracked.filter(x => x._wk === prev).sort(newest)[0]);
    if (game){ if (showing !== game.id){ showing = game.id; startViewer(game.id); } return; }
    if (showing){ if (startViewer.unsub) startViewer.unsub(); startViewer.unsub = null; showing = null; }
    const q = coming || mine.filter(x => x.kind === 'score').sort(newest)[0];
    const name = schoolName(String(school).replace(/[-_]+/g, ' '));
    if (!q) return viewerMessage(`No game this week for ${name} yet. The gamecast shows up here as soon as there is one.`);
    const T = q.teams;
    viewerMessage(qsOver(q.per)
      ? `${QS_STATUS[q.per]}: ${T.A.name} ${+q.A || 0}, ${T.H.name} ${+q.H || 0}. Nobody kept stats on this game, so there’s no gamecast.`
      : `${T.A.name} at ${T.H.name}, ${dayShort(gameDay(q))}${q.time ? ' at ' + q.time : ''}. The gamecast starts here once someone keeps stats on the game.`);
  };
  [now, prev].forEach(k => fsM.onSnapshot(fsM.query(fsM.collection(fsdb, 'pressbox'), fsM.where('public', '==', true), fsM.where('week', '==', stWeek(k))), snap => {
    const docs = {};
    snap.forEach(d => { const v = d.data(); if (v.deleted || !v.json) return; try { const x = JSON.parse(v.json); if (x && x.teams) docs[d.id] = Object.assign(x, {id:d.id, _wk:k}); } catch (e) {} });
    weeks[k] = docs; pick();
  }, () => { weeks[k] = {}; pick(); }));
  setInterval(pick, 60000);   // the school list arriving, or the day turning over
}
// On a game's own page: Edit, only for its scorer, signed in on the device where the game is kept, and for the
// admin every game, whoever keeps it (Chuck, 2026-12-29: "I need to be able to edit all"). AVCTLstats.com has no sign-in:
// there the admin's devices (AV_ADMIN, 0-site.js) get a link to the stats site's tracker, which checks who they are.
// Everyone else just watches (the address bar has the link).
function viewerTools(id, own){
  const el = $('#vbtns'); if (!el) return;
  let mine = false;
  try {
    const d = JSON.parse(localStorage.getItem(STORE) || 'null');
    mine = !!own || (localStorage.getItem('pressbox.scorer') === '1' && !!(d && d.games && d.games[id]));
  } catch (e) {}
  if (SITE_AV) mine = AV_ADMIN;
  el.hidden = !mine;
  // Always the site's own address, never the current one: on a preview link the path is /g/<id>/, and that page
  // only bounces back here, so Edit built from it would send the scorer round in a circle.
  const home = SITE_AV ? DATA + '/' : !ST && (location.hostname === 'football.pressrowlive.com' || location.pathname.startsWith('/g/')) ? '/' : location.pathname;
  el.innerHTML = mine ? `<a class="abtn" href="${esc(home)}?edit=${encodeURIComponent(id)}">Edit</a>` : '';
}
function viewerMessage(msg){
  g = null;
  $('#sb').innerHTML = ''; $('#rail').innerHTML = ''; $('#tabs').hidden = true;
  $('#view').innerHTML = `<div class="panel"><div class="empty">${esc(msg)}</div></div>`;
  renderLive();
}
function renderLive(){
  const el = $('#livebadge'); if (!el) return;
  if (!ui.viewer || !g){ el.hidden = true; return; }
  const final = R && R.st.final, ago = Math.max(0, Math.round((Date.now() - (g.updated || Date.now())) / 1000));
  el.hidden = false; el.classList.toggle('final', !!final);
  // Short, so it sits on the menu bar's one row: a final is just Final; a live game says how fresh it is.
  el.innerHTML = `<i></i>${final ? 'Final' : `Live · ${ago < 60 ? `${ago}s` : `${Math.round(ago / 60)} min`} ago`}`;
}
function syncBlock(){
  const s = sync.state, u = sync.user;
  // Still reaching the account (Chuck's phone, 2026-11-20, showed nothing here and none of his games).
  if (s === 'off') return '<div class="acct" id="acct"><p class="hint">Connecting to your account…</p></div>';
  if (s === 'unavailable') return `<div class="acct" id="acct"><p class="hint">Games are saved in this browser only. To keep them on every device, open Press Box from your own site and sign in with Google.</p></div>`;
  if (!u) return `<div class="acct" id="acct"><div><b>Keep your games on every device</b>
    ${sync.err ? `<p class="hint">${esc(sync.err)}</p>` : ''}<p class="hint">Sign in with your Google account and your games follow you to any phone or computer where you sign in.</p></div>
    <button class="btn small primary" data-signin>Sign in with Google</button></div>`;
  return `<div class="acct" id="acct"><div><b>Syncing to ${esc(u.email || 'your account')}</b>
    <p class="hint">${sync.err ? esc(sync.err) : 'Every change is saved here and to your account. Sign in on another device to pick up where you left off.'}</p></div>
    <button class="btn small" data-signout>Sign out</button></div>`;
}
/* ================================================================
   Saved teams: each school's short name, color and roster, kept so a
   new game fills itself in. Saved in this browser and, when signed in,
   to the account as one private "teams-<uid>" document in the same
   pressbox collection (so the existing Firestore rules already cover it).
   ================================================================ */
const teamKey = s => String(s || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const DEFAULT_TEAM_NAMES = ['', 'visitors', 'home'];
const teamLib = () => db.teams || (db.teams = {});
const savedTeams = () => Object.values(teamLib()).filter(t => !t.deleted && t.name).sort((a, b) => a.name.localeCompare(b.name));
function findTeam(name){ const t = teamLib()[teamKey(name)]; return t && !t.deleted ? t : null; }
const rosterToText = r => Object.entries(r || {}).sort((a, b) => parseInt(a[0]) - parseInt(b[0])).map(([n, v]) => `${n} ${v}`).join('\n');
function parseRosterText(txt){
  const o = {};
  // "7/82 Brett Lemonds SR": a player who wears 7 at home and 82 on the road, kept as "7/82" (home first).
  // A line copied from a spreadsheet has its columns (class, positions, height, weight): the name and class are kept.
  String(txt || '').split('\n').forEach(l => {
    const m = l.match(/^\s*#?(\d{1,2})(?:\s*\/\s*(\d{1,2}))?\s*[-–,.:)]?\s*(.+?)\s*$/); if (!m) return;
    const name = rosterNameCase(splitClass(m[3]).name), yr = splitClass(m[3]).yr;
    if (name) o[m[2] && m[2] !== m[1] ? `${m[1]}/${m[2]}` : m[1]] = yr ? `${name} ${yr}` : name;
  });
  return o;
}
// "BRETT LEMONDS" reads as "Brett Lemonds" in the play-by-play; a name typed in ordinary capitals is left alone.
function rosterNameCase(s){
  if (!/[A-Z]{2}/.test(s) || /[a-z]/.test(s)) return s;
  return s.toLowerCase().replace(/(^|[\s'’-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\bMc([a-z])/g, (m, a) => 'Mc' + a.toUpperCase());
}
// From a game's Setup. A newer save wins, and an empty roster or mascot never wipes out a saved one.
function rememberTeam(t, when = Date.now()){
  const k = teamKey(t.name); if (DEFAULT_TEAM_NAMES.includes(k)) return false;
  const cur = teamLib()[k];
  if (cur && (cur.updated || 0) > when) return false;
  const keep = cur && !cur.deleted ? cur : {};
  teamLib()[k] = {name:t.name, mascot:t.mascot || keep.mascot || '', abbr:t.abbr, color:t.color,
    roster:{...(Object.keys(t.roster || {}).length ? t.roster : keep.roster)}, updated:when};
  return true;
}
function forgetTeam(k){ teamLib()[k] = {deleted:true, name:'', updated:Date.now()}; }
// First run: teams from games already set up go into the library (never over a deletion).
function seedTeamLibrary(){
  let added = false;
  Object.values(db.games).forEach(x => {
    // A record saved without teams (a half-finished game, or one that arrived from another device mid-write) must
    // not take the whole page down on the way in.
    if (!x || x.sample || !x.teams || !x.teams.A || !x.teams.H) return;
    ['A', 'H'].forEach(s => { if (!teamLib()[teamKey(x.teams[s].name)]) added = rememberTeam(x.teams[s], x.updated || x.created || 0) || added; });
  });
  if (added) persist();
}

/* ---------- sync: one document per account ---------- */
const teamsDocId = () => `teams${stTag}-` + (sync.user ? sync.user.uid : '');
let teamTimer = null;
function syncTeams(delay = 700){
  if (!sync.user || !sync.api) return;
  clearTimeout(teamTimer);
  teamTimer = setTimeout(() => {
    const {fsM, fsdb} = sync.api;
    putDoc(fsM, fsM.doc(fsdb, 'pressbox', teamsDocId()), {owner:sync.user.uid, updated:Date.now(), public:false, kind:'teams', json:JSON.stringify(teamLib())})
      .catch(e => { sync.err = friendlySync(e); sync.state = 'error'; renderSync(); });
  }, delay);
}
// Team by team, whichever copy was saved last wins.
function mergeTeams(json){
  let remote; try { remote = JSON.parse(json || '{}') || {}; } catch (e) { return; }
  const lib = teamLib(); let changed = false, mineNewer = false;
  for (const k of new Set([...Object.keys(lib), ...Object.keys(remote)])){
    const a = lib[k], b = remote[k];
    if (b && (!a || (b.updated || 0) > (a.updated || 0))){ lib[k] = b; changed = true; }
    else if (a && (!b || (a.updated || 0) > (b.updated || 0))) mineNewer = true;
  }
  // Teams arriving from another device refresh whichever window is showing them.
  if (changed){ persist(); if (dlg().open && (ui.dlg === 'teams' || ui.dlg === 'games')) dlg().innerHTML = ui.dlg === 'teams' ? dlgTeams() : dlgGames(); }
  if (mineNewer) syncTeams(0);
}

/* ---------- the Games screen's Saved teams section, and the team editor ---------- */
function teamsBlock(){
  const list = savedTeams();
  return `<div class="grp"><h3>Saved teams</h3>
    <p class="hint">A school's short name, color and roster are saved whenever you set up a game. Type a saved school's name in a new game and they fill in.</p>
    ${list.length ? `<div class="glist">${list.map(t => { const k = teamKey(t.name);
      return `<div class="gitem"><div><b>${esc(t.name)}</b><div class="meta">${esc(t.abbr || '')}${t.mascot ? ' · ' + esc(t.mascot) : ''} · ${plural2(Object.keys(t.roster || {}).length, 'player')}</div></div>
        <div class="acts"><button class="btn small" data-team-edit="${esc(k)}">Edit</button><button class="btn small danger" data-team-del="${esc(k)}">${ui.confirm === 't:' + k ? 'Tap again' : 'Delete'}</button></div></div>`; }).join('')}</div>`
      : '<p class="hint">No saved teams yet.</p>'}
    <div class="line"><button class="btn small" data-team-edit="">Add a team</button></div></div>`;
}
// Saved teams get their own window: the games list runs long, and teams shouldn't be buried under it.
function dlgTeams(){
  return `${dlgHead('Teams')}<div class="dlg-bd">${teamsBlock()}</div>
    <div class="dlg-ft"><button type="button" class="btn" data-open="games">Games</button><button type="button" class="btn primary" data-close>Done</button></div>`;
}
function dlgTeam(key){
  const t = (key && findTeam(key)) || {name:'', mascot:'', abbr:'', color:'#1F4E9C', roster:{}};
  return `${dlgHead(key ? 'Edit team' : 'Add a team')}<div class="dlg-bd"><div class="grp"><div class="teamset">
      <div class="fld"><label class="eyebrow" for="t-name">School</label>${schoolPicker('t-name', t.name, 'School name')}</div>
      <div class="fld"><label class="eyebrow" for="t-mascot">Mascot</label><input class="inp" id="t-mascot" value="${esc(t.mascot || '')}" placeholder="e.g. Bulldogs"></div>
      <div class="fld"><label class="eyebrow" for="t-abbr">Short</label><input class="inp" id="t-abbr" maxlength="5" value="${esc(t.abbr || '')}"></div>
      <div class="fld"><label class="eyebrow" for="t-color">Color</label><input type="color" id="t-color" value="${esc(t.color || '#1F4E9C')}"></div></div>
    <div class="fld"><label class="eyebrow" for="t-roster">Roster · one player per line, number then name</label>
      <textarea class="inp" id="t-roster" rows="10" placeholder="7 Cole Brandt&#10;22 Mason Ortiz">${esc(rosterToText(t.roster))}</textarea></div></div></div>
    <div class="dlg-ft"><button type="button" class="btn" data-open="teams">Back</button><button type="button" class="btn primary" data-team-save="${esc(key || '')}">Save team</button></div>`;
}
function saveTeamDialog(oldKey){
  const name = $('#t-name').value.trim();
  if (!name) return toast('Give the team a name');
  if (!schoolsSettled(['t-name'], () => saveTeamDialog(oldKey))) return;
  const t = {name, mascot:$('#t-mascot').value.trim(), abbr:($('#t-abbr').value.trim() || name.replace(/[^A-Za-z]/g, '').slice(0, 4)).toUpperCase(), color:$('#t-color').value, roster:parseRosterText($('#t-roster').value)};
  if (oldKey && oldKey !== teamKey(name)) forgetTeam(oldKey);
  teamLib()[teamKey(name)] = {...t, updated:Date.now()};   // an edit here replaces the saved roster outright
  persist(); syncTeams(); shareRoster(t); openDialog('teams'); toast('Team saved');
}

document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('button'); if (!b || ui.viewer) return;
  const d = b.dataset;
  if ('teamEdit' in d){ ui.teamKey = d.teamEdit; return openDialog('team'); }
  if (d.teamDel){
    const k = d.teamDel;
    if (ui.confirm !== 't:' + k){ ui.confirm = 't:' + k; dlg().innerHTML = dlgGames(); return; }
    forgetTeam(k); ui.confirm = null; persist(); syncTeams(); dlg().innerHTML = dlgGames(); return toast('Team removed');
  }
  if ('teamSave' in d) return saveTeamDialog(d.teamSave);
  if (d.useroster){
    const s = d.useroster, t = findTeam($(`#s-${s}-name`).value);
    if (t){ $(`#s-${s}-roster`).value = rosterToText(t.roster); $(`#s-${s}-lib`).textContent = 'Using the saved roster.'; }
  }
});
// Typing a saved school's name in Setup fills its mascot, short name, color and (if the box is empty) roster.
document.addEventListener('input', e => {
  const el = e.target; if (!el.id || !/^s-[AH]-name$/.test(el.id)) return;
  const s = el.id[2], t = findTeam(el.value), hint = $(`#s-${s}-lib`);
  // A school on the list but not saved as a team still brings its mascot.
  if (!t){ if (hint) hint.textContent = ''; const mc = listMascot(el.value), f = $(`#s-${s}-mascot`); if (mc && f && !f.value) f.value = mc; const lc = listColor(el.value), cf = $(`#s-${s}-color`); if (lc && cf) cf.value = lc; return; }
  $(`#s-${s}-mascot`).value = t.mascot || listMascot(t.name) || '';
  $(`#s-${s}-abbr`).value = t.abbr || '';
  $(`#s-${s}-color`).value = t.color || '#1F4E9C';
  const box = $(`#s-${s}-roster`), n = Object.keys(t.roster || {}).length;
  if (!n) hint.textContent = 'Filled from your saved teams.';
  else if (!box.value.trim() || box.value === box.dataset.auto){ box.value = box.dataset.auto = rosterToText(t.roster); hint.textContent = `Filled from your saved teams: ${plural2(n, 'player')}.`; }
  else hint.innerHTML = `Saved roster has ${plural2(n, 'player')}. <button type="button" class="linkbtn" data-useroster="${s}">Use it</button>`;
});
/* ================================================================
   Scoreboard: the week's games across the top, the way ESPN runs its
   scores strip. The scorer sees every game on this device plus anyone's
   shared games; fans on a live link see the shared ones (the Firestore
   rules let anyone read a game whose live link is on). Quick scores —
   a score and nothing else, for games nobody is keeping stats on — ride
   along and are always on everyone's scoreboard.
   Weeks follow the Kansas high school calendar: Week 1 is the first
   Friday in September, and a week runs Tuesday through Monday so a
   Monday make-up game stays with its Friday. A game's week comes from
   the day it was set up.
   ================================================================ */
const WEEK_MS = 7 * 864e5;
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromYmd = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
// The Tuesday that starts the week holding time t, as "YYYY-MM-DD".
function weekKey(t){ const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 5) % 7); return ymd(d); }
// Week 1's Tuesday: three days before the first Friday in September.
function week1(y){ const d = new Date(y, 8, 1); d.setDate(1 + (12 - d.getDay()) % 7 - 3 + (ST ? ST.opener : 0)); return d; }
const weekNum = k => { const d = fromYmd(k); return Math.round((d - week1(d.getFullYear())) / WEEK_MS) + 1; };
// Nine regular-season weeks, then the four playoff rounds.
const PLAYOFFS = ST ? ST.rounds : ['Regionals', 'Sectionals', 'Sub-State', 'State Championship'];
const REG_WEEKS = ST ? ST.weeks : 9;
function weekLabel(k){
  const n = weekNum(k);
  if (n >= 1 && n <= REG_WEEKS) return `Week ${n}`;
  if (n > REG_WEEKS && n <= REG_WEEKS + PLAYOFFS.length) return PLAYOFFS[n - REG_WEEKS - 1];
  const f = fromYmd(k); f.setDate(f.getDate() + 3);   // that week's Friday
  return 'Week of ' + f.toLocaleDateString(undefined, {month:'short', day:'numeric'});
}
// A game's date: the one set in Setup or on the score form, else the day it was set up. Its week follows.
const gameDay = x => x.date ? fromYmd(x.date) : new Date(x.created || x.updated || Date.now());
const gameWeek = x => weekKey(gameDay(x).getTime());

/* ---------- quick scores: a game's score and nothing else ---------- */
// Kept apart from the games (db.scores), synced as their own documents (kind 'score'), always public.
const qsLib = () => db.scores || (db.scores = {});
// Forfeits are set on team pages (Chuck, 2026-11-01); 'ff' shows here only on a game that already is one.
const QS_PER = [['pre', 'Pre'], ['1', '1st'], ['2', '2nd'], ['half', 'Half'], ['3', '3rd'], ['4', '4th'], ['ot', 'OT'], ['final', 'Final'], ['fot', 'OT/F'], ['ff', 'Forfeit']];
// Halftime lasts until the third quarter's first real play (Chuck, 2026-11-28): a timeout, a spot or a note logged
// during the break doesn't start the second half.
function atHalf(x, st){
  if (!st || st.q !== 3 || st.final || !x || !x.plays) return false;
  for (let i = x.plays.length - 1; i >= 0; i--){
    const t = x.plays[i].t;
    if (t === 'endq') return true;
    if (['run', 'pass', 'punt', 'ko', 'fg', 'try', 'pen'].includes(t)) return false;
  }
  return false;
}
const QS_STATUS = {pre:'Pregame', half:'Halftime', ot:'OT', final:'Final', fot:'Final/OT', ff:'Forfeit'};
// Over and done: a final, a final that went to overtime, or a forfeit.
const qsOver = per => per === 'final' || per === 'fot' || per === 'ff';
// A forfeit is a 2-0 win, the way KSHSAA records it.
const FORFEIT = 2;
const dayShort = d => `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}`;
const inQuarter = per => /^[1-4]$/.test(String(per));
// A short name for a school with none saved: initials for two or more words, else the first letters.
// Initials, with a compass word kept whole: "Olathe Northwest" is ONW, not ON — which is Olathe North (Chuck, 2026-10-21).
const COMPASS = {northwest:'NW', northeast:'NE', southwest:'SW', southeast:'SE'};
function initialsOf(name){
  const w = String(name).replace(/[^A-Za-z ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (w.length > 1) return w.map(x => COMPASS[x.toLowerCase()] || x[0]).join('').slice(0, 4).toUpperCase();
  const one = w[0] || '?'; return (one.length <= 4 ? one : one.slice(0, 3)).toUpperCase();
}
function shortName(name){
  const listed = typeof listAbbr === 'function' ? listAbbr(name) : '';   // the logo list's own short name wins
  return listed || initialsOf(name);
}
// A game's saved short name, unless it's only the bare initials guessed before the school list had loaded
// ("ON" saved for Olathe Northwest): then the list's own.
function abbrOf(t){
  const naive = String(t.name || '').replace(/[^A-Za-z ]+/g, ' ').trim().split(/\s+/).filter(Boolean).map(x => x[0]).join('').slice(0, 4).toUpperCase();
  return (t.abbr && t.abbr !== naive ? t.abbr : shortName(t.name)) || t.abbr || t.name;
}
function pushScore(x){
  // The tracker signs in through sync; a school's page signs the admin in beside the records. Either will do.
  const api = sync.api || teamRecs.api, uid = (sync.user && sync.user.uid) || (ui.admin ? ADMIN_UID : null);
  if (!x || !api || !uid) return;
  const {fsM, fsdb} = api;
  const doc = x.deleted ? {owner:uid, updated:x.updated, deleted:true, kind:'score', json:''}
    : {owner:uid, updated:x.updated, public:x.share !== false, week:gameWeek(x), kind:'score', title:`${x.teams.A.abbr} at ${x.teams.H.abbr}`, json:JSON.stringify(x)};
  putDoc(fsM, fsM.doc(fsdb, 'pressbox', x.id), doc).catch(e => {
    // A schedule entry another account already put up can't be written from this one; that's expected.
    if (x.sched && /permission/.test(e?.code || '')) return;
    sync.err = friendlySync(e); sync.state = 'error'; renderSync();
  });
}
// A score added where the tracker's sync isn't running can be left sitting on the device. Once the admin is
// signed in and the shared list has arrived, put up anything of theirs that isn't in it — once per load.
let caughtUp = false;
function pushLocalScores(){
  if (caughtUp || !ui.admin || !teamRecs.api || !allGames.list) return;
  caughtUp = true;
  const have = new Set(allGames.list.map(x => x.id));
  const mine = Object.values(qsLib()).filter(x => x && !x.deleted && x.share !== false && x.teams && x.teams.A && x.teams.H && !have.has(x.id));
  if (!mine.length) return;
  mine.forEach(x => pushScore(x));
  toast(`Put ${plural2(mine.length, 'game')} up for everyone`);
}

// From the account: whichever copy was saved last wins, and a deletion sticks.
// Says whether it changed anything; the caller saves and redraws once for the whole batch. Doing both here, score by score,
// froze the tracker at sign-in on any device without them yet: 890 saves and redraws in a row (Chuck, 2026-12-30).
function mergeScore(id, d){
  const lib = qsLib(), a = lib[id], ru = d.updated || 0, lu = a ? a.updated || 0 : -1;
  if (ru > lu){
    if (d.deleted) lib[id] = {id, kind:'score', deleted:true, updated:ru};
    else { try { lib[id] = JSON.parse(d.json); } catch (e) { return false; } }
    return true;
  }
  if (a && lu > ru) pushScore(a);
  return false;
}
// A new score goes on today, unless the strip is showing another week: then on that week's Friday.
function scoreDefaultDate(){
  const k = ui.week;
  if (!k || k === weekKey(Date.now())) return ymd(new Date());
  const f = fromYmd(k); f.setDate(f.getDate() + 3); return ymd(f);
}
function dlgScore(id){
  const x = id && qsLib()[id] && !qsLib()[id].deleted ? qsLib()[id] : null;
  // Opened from a school's page: that school is in it already, as a game still to come.
  const pre = !x && ui.qsPrefill ? ui.qsPrefill : null;
  const per = x ? String(x.per) : pre ? 'pre' : '1';
  const date = x ? ymd(gameDay(x)) : scoreDefaultDate();
  // Saved teams and every school with a logo, so a typed name finds its logo.
  const side = (s, label) => `<div class="qs-side"><div class="fld"><label class="eyebrow" for="qs-${s}-name">${label}</label>
      ${schoolPicker(`qs-${s}-name`, x ? x.teams[s].name : (pre && pre.side === s ? pre.name : ''), s === 'A' ? 'Visiting school' : 'Home school')}</div>
    <div class="fld qs-pts"><label class="eyebrow" for="qs-${s}-pts">Score</label>
      <input class="inp" id="qs-${s}-pts" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" value="${x ? +x[s] || 0 : ''}" placeholder="0"></div></div>
`;
  // On a school's page the admin is signed in beside the records, not through the tracker's sync.
  const upThere = !!sync.user || (ui.admin && !!teamRecs.api);
  const quiet = quietNow() && (!x || x.share === false);   // between seasons a new score is private unless marked public
  const note = quiet ? 'Private scores show only to you.' : upThere ? 'Shows on everyone’s scoreboard as soon as you save.'
    : sync.state === 'unavailable' ? 'Saved on this device. From your own site, signed in, scores go on everyone’s scoreboard.'
    : `Saved on this device. Sign in to put it on everyone’s scoreboard.${sync.api ? ' <button type="button" class="linkbtn" data-signin>Sign in</button>' : ''}`;
  // The bigger jobs first, where they're seen: a box score or keeping stats; then the plain score.
  return `${dlgHead(x ? 'Update score' : 'Add a score')}<div class="dlg-bd">
    <div class="line qs-top">${x ? `<button type="button" class="btn small primary" data-qs-box="${esc(x.id)}">Paste box score</button><button type="button" class="btn small" data-qs-stats="${esc(x.id)}">Keep stats on this game</button>`
      : '<button type="button" class="btn small primary" data-qs-box="">Paste a box score instead</button>'}</div>
    <p class="hint qs-or">${x ? 'Or just update the score:' : 'Or just enter the score:'}</p>
    ${side('A', 'Visitors')}${side('H', 'Home')}
    <div class="fld"><span class="eyebrow">Status</span><div class="seg" id="qs-per">${QS_PER.filter(([v]) => v !== 'ff' || per === 'ff').map(([v, l]) => `<button type="button" data-qs-per="${v}" aria-pressed="${per === v}">${l}</button>`).join('')}</div></div>
    <div class="fld"${inQuarter(per) ? '' : ' hidden'}><label class="eyebrow" for="qs-clk">Time left, optional</label><input class="inp" id="qs-clk" inputmode="numeric" placeholder="4:12" value="${esc(x && x.clk || '')}"></div>
    <p class="hint" id="qs-ff"${per === 'ff' ? '' : ' hidden'}>A forfeit goes down as ${FORFEIT}-0. Put the ${FORFEIT} beside the team that was awarded the win.</p>
    <div class="fld"><label class="eyebrow" for="qs-date">Game date</label><input class="inp" type="date" id="qs-date" value="${date}"></div>
    ${quiet ? publicBox(false) : ''}<p class="hint">${note}</p>
    </div>
    <div class="dlg-ft">${x ? `<button type="button" class="btn danger" data-qs-del="${esc(x.id)}" style="margin-right:auto">Delete</button>` : ''}
      <button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn primary" data-qs-save="${esc(x ? x.id : '')}">Save</button></div>`;
}
function saveScore(id){
  const nm = s => $(`#qs-${s}-name`).value.trim(), A = nm('A'), H = nm('H');
  if (!A || !H) return toast('Type both schools');
  if (!schoolsSettled(['qs-A-name', 'qs-H-name'], () => saveScore(id))) return;
  const lib = qsLib(), old = id && lib[id] && !lib[id].deleted ? lib[id] : null;
  // A saved team brings its short name and color; otherwise keep what this score had, or make one up.
  const team = (s, name, was) => { const t = findTeam(name), same = was && was.name === name;
    return {name, abbr:(t && t.abbr) || (same && was.abbr) || shortName(name), color:(t && t.color) || (same && was.color) || '#4A4B4D',
      rec:recValue('qs', s, 'rec', was && was.rec), hrec:recValue('qs', s, 'hrec', was && was.hrec)}; };
  const pts = s => { const el = $(`#qs-${s}-pts`); return clamp(parseInt(el.value || el.dataset.was || '0', 10) || 0, 0, 199); };
  const perBtn = $('#qs-per [aria-pressed="true"]'), per = perBtn ? perBtn.dataset.qsPer : '1', c = parseClock($('#qs-clk').value);
  const dv = $('#qs-date').value, date = /^\d{4}-\d\d-\d\d$/.test(dv) ? dv : ymd(new Date());
  let a = pts('A'), h = pts('H');
  if (per === 'ff'){
    if (a === h) return toast(`Which team won it? Put ${FORFEIT} beside them and 0 beside the other`);
    [a, h] = a > h ? [FORFEIT, 0] : [0, FORFEIT];
  }
  const x = Object.assign(old || {id:'s' + Date.now().toString(36), kind:'score', created:Date.now(), ...(quietNow() ? {share:false} : {})}, {
    teams:{A:team('A', A, old && old.teams.A), H:team('H', H, old && old.teams.H)}, A:a, H:h,
    per, clk:inQuarter(per) && c != null ? mmss(c) : '', date, updated:Date.now()});
  if (markedPublic()) delete x.share;
  lib[x.id] = x; persist(); pushScore(x); ui.qsPrefill = null; closeDialog();
  renderTeamPage();   // a school's page shows the new game straight away
  // Show the week it went into, in case that isn't the week on screen.
  const wk = gameWeek(x); if (wk !== shownWeek()) ui.week = wk;
  renderScores(); toast(`Score saved to ${weekLabel(wk)}`);
}
function deleteScore(id){
  qsLib()[id] = {id, kind:'score', deleted:true, updated:Date.now()};
  persist(); pushScore(qsLib()[id]); closeDialog(); renderScores(); toast('Score removed');
}

/* ---------- shared games for the week, live from Firestore ---------- */
const scores = {api:null, key:null, unsub:null, docs:{}, seen:null};
// The three files the site serves itself — last night's games, the schedule and Friday's KPreps finals — need no
// database, so a page reads them the moment it opens instead of waiting on the Firebase code to download and the
// database to answer. That is the difference between a board that fills in at once and one that sits empty for
// three seconds. The live copies land on top a moment later.
function loadFiles(){ loadKpScores(); loadSchedFile(); watchAllGames(null); }
function scoresReady(api){ scores.api = api; loadFiles(); scores.key = null; watchHidden(api); watchTeamRecs(api); watchAllGames(api); watchSchools(api); renderScores(); }

/* ---------- games the admin has hidden from the scoreboards ---------- */
// One shared list, in a document only the admin's account can change (the rules let only a document's owner write
// it) and anyone can read, since it's public. Hidden games are left off both scoreboards, the strip and BUCO Stats;
// the admin still sees them on the scoreboards, faded, with Show to bring one back.
const ADMIN_UID = '2lbD7tPuufPdkBPtxbgSYnZwizp2';
const HIDE_DOC = 'hidden-games' + stTag;
const hideList = {ids:new Set(), shown:new Set(), api:null, unsub:null};
// Off the scoreboards: a game the admin hid, or a game between two other schools (an opponent's own game) that the
// admin hasn't shown. Those still count toward records and team schedules; only a game the admin hid doesn't.
// Only a game the admin hid with the Hide button is hidden; every other game shows, opponents' games included.
const isHidden = x => !!x && (hideList.ids.has(x.id) || bkStale(x));
function watchHidden(api){
  hideList.api = api;
  if (hideList.unsub) return;
  const {fsM, fsdb} = api;
  // Until the admin first hides something there is no list, and reading it is refused: then nothing is hidden.
  hideList.unsub = fsM.onSnapshot(fsM.doc(fsdb, 'pressbox', HIDE_DOC), snap => {
    const d = snap.exists() ? snap.data() : null;
    let ids = [], shown = [];
    if (d && d.owner === ADMIN_UID && !d.deleted){ try { const j = JSON.parse(d.json); ids = j.ids || []; shown = j.shown || []; } catch (e) {} }
    hideList.ids = new Set(ids); hideList.shown = new Set(shown); hiddenChanged();
  }, () => { hideList.unsub = null; });
}
function hiddenChanged(){
  if (allGames.list) indexGames();   // a hidden game no longer counts toward a team's record or schedule
  renderScores(); renderScoreboard(); renderHome(); renderTeamPage(); if (ui.county) renderCounty();
}
// Hide a game, or show it again. Every game starts shown.
async function toggleHide(id){
  if (!ui.admin || !hideList.api) return;
  const ids = new Set(hideList.ids), shown = new Set(hideList.shown);
  const hide = !ids.has(id);
  if (hide) ids.add(id); else ids.delete(id);
  hideList.ids = ids; hideList.shown = shown; hiddenChanged();
  const {fsM, fsdb} = hideList.api;
  try {
    await putDoc(fsM, fsM.doc(fsdb, 'pressbox', HIDE_DOC), {owner:ADMIN_UID, updated:Date.now(), public:true, kind:'hidden',
      title:'Hidden from the scoreboards', json:JSON.stringify({ids:[...ids], shown:[...shown]})});
    toast(hide ? 'Hidden from the scoreboards' : 'On the scoreboard');
    if (!hideList.unsub) watchHidden(hideList.api);   // the first save makes the list: follow it from now on
  } catch (e) { toast('Couldn’t save that. Sign in on the Game Tracker, then try again.'); }
}
// On a game night every play any scorer saves comes in live, several a second across the state, and redrawing for each
// one (a second's work on the scoreboard) left the page no time to scroll or tap: it froze (Chuck, 2026-10-30). The
// work runs a moment after the first change and then no more than once every `gap` ms, with whatever is newest.
function calmly(key, fn, gap){
  const s = calmly.s || (calmly.s = {}), k = s[key] || (s[key] = {t:0, last:0});
  k.fn = fn;
  if (k.t) return;
  k.t = setTimeout(() => { k.t = 0; k.last = Date.now(); k.fn(); }, Math.max(250, k.last + gap - Date.now()));
}
function watchWeek(key){
  if (!scores.api || scores.key === key) return;
  if (scores.unsub) scores.unsub();
  scores.key = key; scores.docs = {}; scores.ready = null;
  const {fsM, fsdb} = scores.api;
  const q = fsM.query(fsM.collection(fsdb, 'pressbox'), fsM.where('public', '==', true), fsM.where('week', '==', stWeek(key)));
  scores.unsub = fsM.onSnapshot(q, snap => {
    const docs = {};
    snap.forEach(x => { const d = x.data(); if (d.deleted || !d.json) return; try { docs[x.id] = JSON.parse(d.json); } catch (e) {} });
    scores.docs = docs; scores.ready = key;
    calmly('week', () => { renderScores(); renderScoreboard(); renderHome(); }, 2000);
  }, () => { scores.docs = {}; scores.ready = key; renderScores(); renderScoreboard(); renderHome(); });
}

/* ---------- which week and which games ---------- */
function shownWeek(){
  if (ui.week) return ui.week;
  if (g && !g.sample) return gameWeek(g);
  // once the season is over, the scores open on its last week instead of an empty one
  const k = weekKey(Date.now()), d = new Date(), y = d.getMonth() < 7 ? d.getFullYear() - 1 : d.getFullYear(), last = week1(y); last.setDate(last.getDate() + (SEASON_WEEKS - 1) * 7);
  return k > ymd(last) && d < week1(y + 1) ? ymd(last) : k;
}
// Shared copies first; this device's own copy wins, since it's the working copy.
// The admin's hidden games are left out, unless asked for (the admin's own view of a scoreboard); so are the
// opponents' own games (the State Scoreboard asks for those).
function weekGames(key, withHidden, withOpp){
  const out = {};
  // The database has the live copies, but it takes a few seconds to answer. Until it does, the week is drawn
  // from last night's snapshot, which is already in hand — the board fills in at once instead of sitting empty.
  if (scores.ready === key) Object.entries(scores.docs).forEach(([id, x]) => { if (x && x.teams) out[id] = Object.assign(x, {id}); });
  else (allGames.list || []).forEach(x => { if (x && x.teams && gameWeek(x) === key) out[x.id] = x; });
  if (!ui.viewer){
    Object.values(db.games).forEach(x => { if (x && x.teams && x.teams.A && x.teams.H && !x.sample && gameWeek(x) === key && (x.share || !quietGame(x))) out[x.id] = x; });   // a private one made between seasons takes no real game's place
    Object.values(qsLib()).forEach(x => { if (x.deleted) delete out[x.id]; else if (x.teams && gameWeek(x) === key) out[x.id] = x; });
  }
  if (g && !g.sample && gameWeek(g) === key && (ui.viewer || g.share || !quietGame(g))) out[g.id] = g;
  schedMissing(Object.values(out), key).forEach(x => { out[x.id] = x; });   // the rest of the week, from the schedule file
  // A game someone is keeping stats on takes the place of its schedule entry or quick score.
  Object.entries(out).forEach(([id, x]) => { const f = kpFill(x); if (f !== x) out[id] = f; });
  const pair = x => [x.teams.A.name, x.teams.H.name].map(canonSchool).sort().join('|');
  // One card per matchup. A gamecast with plays in it wins (two of them: the one with more plays, then the
  // newer one); a gamecast nobody has entered plays in doesn't hide a typed-in score. A hidden game takes no part.
  // A snapshot game has no plays to count, so it says for itself whether stats were kept on it.
  // A game following a host's live stats (Presto) counts as kept from the moment it's brought in, before the first play.
  const plays = x => x.kind === 'score' ? -1 : x.snap ? (hasStats(x) ? 1 : 0) : (x.plays && x.plays.length) || (x.box || (x.feed && x.feed.presto) ? 1 : 0);
  const byPair = new Map();
  Object.values(out).forEach(x => { if (isHidden(x)) return; const k = pair(x); (byPair.get(k) || byPair.set(k, []).get(k)).push(x); });
  byPair.forEach(xs => {
    if (xs.length < 2) return;
    const best = xs.filter(x => plays(x) > 0).sort((a, b) => plays(b) - plays(a) || (b.updated || 0) - (a.updated || 0))[0];
    const hasScore = xs.some(x => x.kind === 'score');
    xs.forEach(x => {
      if (best ? x !== best : hasScore && x.kind !== 'score') delete out[x.id];
    });
    // Two typed-in scores for one matchup that week (Olathe West-Mill Valley: the Friday schedule entry, and the
    // Thursday final typed in fresh): the final stands for the game, and the unplayed copy goes.
    const left = xs.filter(x => out[x.id]);
    if (left.length > 1 && left.some(x => summary(x).fin)) left.forEach(x => { if (!summary(x).fin && !summary(x).live) delete out[x.id]; });
    // The same final typed in twice: one game, the newer copy.
    const finals = left.filter(x => out[x.id]).sort((a, b) => (b.updated || 0) - (a.updated || 0));
    const said = x => { const m = summary(x); return ['A', 'H'].map(s => `${canonSchool(x.teams[s].name)}:${m.score[s]}`).sort().join(); };
    finals.slice(1).forEach(x => { if (summary(x).fin && said(x) === said(finals[0])) delete out[x.id]; });
  });
  if (!withHidden) Object.values(out).forEach(x => { if (isHidden(x)) delete out[x.id]; });
  return Object.values(out).sort((a, b) => gameDay(a) - gameDay(b) || (a.created || 0) - (b.created || 0));
}
// Every week of this season, plus any week this device has a game or score in.
function weekOptions(cur){
  const ks = new Set([cur, weekKey(Date.now())]);
  if (!ui.viewer){
    Object.values(db.games).forEach(x => { if (!x.sample) ks.add(gameWeek(x)); });
    Object.values(qsLib()).forEach(x => { if (!x.deleted && x.created) ks.add(gameWeek(x)); });
  }
  seasonKeys(new Date().getFullYear()).forEach(k => ks.add(k));   // the whole season, so a game or score can go in any week
  return [...ks].sort();
}

/* ---------- team records, typed in by the scorer ---------- */
// ESPN style, "1-2, 0-1 Away": the season record, then the road or home record. Empty until one is entered.
// A game still to come (current) with no record typed in shows the team's record from its team page.
// State title games are played at neutral sites (Chuck, 2026-11-28): they count in a record, but not as home or away.
function neutralWeek(wk){ return !!wk && weekLabel(wk) === 'State Championship'; }
function neutralGame(x){ return neutralWeek(gameWeek(x)); }
function recordText(t, s, current, thru, score){
  let rec = t && t.rec, hrec = t && t.hrec;
  // A record typed into the game is the one going in. Once the game is final it counts this game too.
  if (!current && score && (rec || hrec)){
    const a = +score[s], b = +score[s === 'A' ? 'H' : 'A'], i = a > b ? 0 : a < b ? 1 : 2;
    const bump = v => { const p = parseRec(v); if (!p) return v; p[i]++; return fmtRec(p); };
    rec = bump(rec); hrec = bump(hrec);
  }
  // Nothing typed into the game itself: fall back to the tally — as it stands for a game to come, as it stood
  // that week for one already played.
  if (t && !rec && !hrec){ const r = shownRecord(t.name, current ? null : thru); if (r){ rec = r.rec || ''; hrec = (s === 'A' ? r.away : r.home) || ''; } }
  const where = s === 'A' ? 'Away' : 'Home', ha = hrec && !neutralWeek(thru) ? `${hrec} ${where}` : '';
  return rec || ha ? [rec, ha].filter(Boolean).join(', ') : '';
}
// Records used to be typed in here. They are worked out now from the season's own results, so there is
// nothing to ask for (2026-09-26) — a record already saved on a game is kept, it just can't be edited.
function recFields(){ return ''; }
const recValue = (pre, s, k, was) => { const el = $(`#${pre}-${s}-${k}`); return el ? el.value.trim().slice(0, 9) : (was || ''); };

/* ---------- quarter scores from MaxPreps ----------
   For finals kept without quarters (Chuck, 2026-11-02: "fill in the quarter by quarter scoring if it's available"):
   qlines.json holds MaxPreps' quarters by date and schools. They show only when they add up to the final on the site,
   so a score he has changed never shows quarters that don't match it. */
const qLines = {list:null, p:null, idx:null, lib:undefined};
function loadQLines(){
  return qLines.p || (qLines.p = dataFetch(DATA + '/qlines.json', {cache:'no-cache'}).then(r => r.ok ? r.json() : []).catch(() => [])
    .then(list => { qLines.list = Array.isArray(list) ? list : []; renderScores(); renderScoreboard(); renderHome(); }));
}
const qPair = (a, b) => [canonSchool(a), canonSchool(b)].sort().join('|');
function qLinesFor(x, score){
  if (!qLines.list){ loadQLines(); return null; }
  // Keyed again once the school list arrives, like the class index: before it, only exact spellings match.
  if (!qLines.idx || qLines.lib !== logoLib.list){
    qLines.lib = logoLib.list; qLines.idx = new Map();
    qLines.list.forEach(o => qLines.idx.set(o.d + '|' + qPair(o.t[0], o.t[1]), o));
  }
  const day = gameDay(x), pair = qPair(x.teams.A.name, x.teams.H.name);
  for (const off of [0, -1, 1, -2, 2, -3, 3]){   // a few days either way: a game moved for weather keeps its quarters
    const o = qLines.idx.get(ymd(new Date(day.getTime() + off * 864e5)) + '|' + pair); if (!o) continue;
    const a = canonSchool(o.t[0]) === canonSchool(x.teams.A.name) ? 0 : 1, L = {A:o.q[a], H:o.q[1 - a]};
    const sum = r => r.reduce((n, v) => n + (+v || 0), 0);
    return sum(L.A) === +score.A && sum(L.H) === +score.H ? L : null;
  }
  return null;
}

/* ---------- the strip ---------- */
// What a strip card or a scoreboard row needs from a game or a quick score: status, score, line score, stats.
// A final with no quarters of its own takes MaxPreps', when they add up.
function summary(x){
  const m = summary0(x);
  if (!m.fin || m.ff || (m.lines && ['A', 'H'].some(s => (m.lines[s] || []).slice(0, 4).some(v => v != null)))) return m;
  const L = qLinesFor(x, m.score);
  return L ? {...m, lines:L, qPlayed:4, typed:true} : m;
}
function summary0(x){
  // A snapshot game (season.json) already carries its result, so the board can draw it the moment the file
  // lands, without waiting on the database. It draws again, with the line score and the leaders, when the live
  // copy arrives a moment later. A quick score with its own score in it is the real thing, not a snapshot:
  // some documents were saved with a stale snapshot inside them, and the score they carry is the one that counts.
  if (x.snap && !(x.kind === 'score' && (x.A != null || x.H != null))){
    // A finished game in the stats file has its line score and every player's numbers there already, in the
    // shape the card reads, so it doesn't wait on the database for them either.
    const n = x.snap.fin && typeof fileNumbers === 'function' ? fileNumbers(x.id) : null;
    const pl = s => Object.fromEntries(n[s].pl.map(p => [p.name, {...p, n:p.name}]));
    return {quick:x.kind === 'score', snap:true, fin:!!x.snap.fin, live:!!x.snap.live,
    pre:!x.snap.fin && !x.snap.live, ff:false, q:x.snap.q || 0, score:x.snap.score || {A:0, H:0},
    status:x.snap.status || (x.snap.fin ? 'Final' : x.snap.live ? 'Live' : dayShort(gameDay(x))),
    poss:null, men:rulesOf(x).men,
    ...(n ? {lines:{A:n.A.lines, H:n.H.lines}, qPlayed:4, S:{pl:{A:pl('A'), H:pl('H')}}} : {lines:null, S:null})};
  }
  // A gamecast nobody ever kept, with the final filled in from KPreps, reads like a score: there are no plays
  // to replay, and without this it would sit at "Pregame" for good with the result already in hand.
  if (x.kind === 'score' || (x.kp && !hasStats(x))){
    // Before kickoff a scheduled game shows its day ("Fri 9/18") and no score.
    const fin = qsOver(x.per), pre = x.per === 'pre';
    return {quick:true, fin, pre, ff:x.per === 'ff', live:!pre && !fin, q:{pre:0, half:2, ot:5, final:4, fot:5, ff:4}[x.per] ?? +x.per,
      status:pre ? ((x.time || titleTime(x)) ? `${dayShort(gameDay(x)).split(' ')[0]} ${x.time || titleTime(x)}` : dayShort(gameDay(x))) : QS_STATUS[x.per] || `${x.clk ? x.clk + ' - ' : ''}${ord(+x.per)}`,
      score:{A:+x.A || 0, H:+x.H || 0}, poss:null, lines:null, S:null, men:0};
  }
  const r = replay(x), st = r.st;
  let status, live = false;
  if (st.final) status = st.q > 4 ? 'Final/OT' : 'Final';
  else if (st.boxStage){ live = true; status = st.boxStage === 2 ? 'Halftime' : `End of ${ord(st.boxStage)}`; }   // a box score posted mid-game
  else if (!x.plays.length) status = titleTime(x) ? `${dayShort(gameDay(x)).split(' ')[0]} ${titleTime(x)}` : 'Pregame';
  else {
    live = true;
    const last = x.plays[x.plays.length - 1], c = x.clk;
    if (atHalf(x, st)) status = 'Halftime';
    else if (st.q > 4) status = perShort(st.q);
    else status = `${c && clockUsed(x) ? mmss(c.run ? c.s - (Date.now() - c.at) / 1000 : c.s) + ' - ' : ''}${ord(st.q)}`;
  }
  return {quick:false, fin:st.final, pre:!x.plays.length && !x.box, live, q:st.q, status, score:st.score, poss:live && st.phase !== 'kick' ? st.poss : null,
    lines:st.lines, qPlayed:st.qPlayed, typed:st.typed, S:r.S, men:rulesOf(x).men, rp:r};
}
const leadOf = m => m.score.A === m.score.H ? null : m.score.A > m.score.H ? 'A' : 'H';
// Is anyone keeping stats on this game? A snapshot game says so itself; a live copy carries the plays.
const hasStats = x => !!(x.snap ? (x.box || x.stats) : ((x.plays && x.plays.length) || x.box));
function scoreCard(x){
  const m = summary(x), T = x.teams, lead = leadOf(m), cur = !m.quick && !!g && x.id === g.id;
  // The record beside the school: where it stands for a game still to come, counting this one once it's final.
  const rec = s => { const r = (recordText(T[s], s, !m.fin, gameWeek(x), m.score) || '').split(',')[0].trim();
    return r ? `<span class="sc-rec">${esc(r)}</span>` : ''; };
  const row = s => `<div class="sc-row${m.fin && lead ? (lead === s ? ' won' : ' lose') : ''}">${markFor(T[s], 20)}<span class="sc-ab">${esc(abbrOf(T[s]))}</span>${rec(s)}`
    + `${m.poss === s ? '<i class="sc-ball" title="Has the ball"></i>' : ''}<span class="sc-pts">${m.pre ? '' : m.score[s]}</span><i class="sc-win"></i></div>`;
  // Friday is game night; a final from any other day says which one: "Final - Thurs."
  const dayName = ['Sun.', 'Mon.', 'Tues.', 'Wed.', 'Thurs.', 'Fri.', 'Sat.'][gameDay(x).getDay()];
  const status = m.fin && gameDay(x).getDay() !== 5 ? `${m.status} - ${dayName}` : m.status;
  const inner = `<div class="sc-st">${esc(status)}</div>${row('A')}${row('H')}`;
  const cls = `sc-game${m.quick ? ' qs' : ''}${cur ? ' cur' : ''}${m.live ? ' live' : ''}`;
  // A game opens once stats are being kept on it; the scorer can always open their own.
  if (!m.quick){
    const title = esc(`${T.A.name} at ${T.H.name}`);
    if (hasStats(x) || (!ui.viewer && db.games[x.id]))
      return `<a class="${cls}" href="?game=${encodeURIComponent(x.id)}" data-sc="${esc(x.id)}" title="${title}">${inner}</a>`;
    // Not started yet: the card opens its pregame page.
    if (m.pre) return `<a class="${cls}" href="?preview=${encodeURIComponent(x.id)}" data-sc="${esc(x.id)}" title="${title}">${inner}</a>`;
    return `<div class="${cls}" title="${title}">${inner}</div>`;
  }
  // A quick score: the scorer taps it to update; for fans there's no game behind it to open. Before kickoff
  // there's nothing to update yet, so everyone gets the pregame page instead.
  const title = esc(`${T.A.name} at ${T.H.name}${m.pre ? '' : ` · score updated ${new Date(x.updated).toLocaleTimeString([], {hour:'numeric', minute:'2-digit'})}`}`);
  if (m.pre) return `<a class="${cls}" href="?preview=${encodeURIComponent(x.id)}" title="${title}">${inner}</a>`;
  return ui.viewer ? `<div class="${cls}" title="${title}">${inner}</div>` : `<a class="${cls}" href="#" role="button" data-qs="${esc(x.id)}" title="${title}">${inner}</a>`;
}
const chev = d => `<svg width="10" height="18" viewBox="0 0 10 18" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>`;
// The menu bar under the strip: underline the page you're on. Game Tracker is the scorer's page, which opens the
// last game kept on this device.
(function markNav(){
  const q = new URLSearchParams(location.search);
  // The site's plain address is Home; the Game Tracker is ?tracker (or ?edit=<id>).
  const here = q.has('tracker') || q.has('edit') ? 'tracker'
    : q.has('brackets') ? 'phist' : q.has('bracket') ? 'po26'   // ?bracket=<class>: the 2026 Playoffs tab
    : q.has('league') ? 'leagues' : q.has('matchup') ? 'matchup'
    : q.has('avctl') ? 'avscores' : q.has('standings') ? 'standings' : q.has('avstats') ? 'avstats'
    : q.has('scores') ? 'scores' : q.has('state') ? 'state' : q.has('statestats') ? 'sstats'
    : q.has('stats') ? 'stats' : q.has('team') || q.has('teams') ? 'teams' : q.has('game') || q.has('live') || q.has('gamecast') || q.has('preview') ? '' : 'home';
  // Each menu's pages sit under its own name: Butler County, AVCTL, State. The AVCTL site has no menus, just a link
  // for each page, Team Stats apart from Player Stats.
  if (SITE_AV) return markSite(here === 'avstats' && q.get('avstats') === 'team' ? 'avteam' : here === 'avscores' ? 'avctl' : here);
  const UNDER = {scores:'buco', stats:'buco', teams:'buco', avscores:'avctl', standings:'avctl', avstats:'avctl', state:'state', sstats:'state', leagues:'state', matchup:'state'};
  const top = ST && UNDER[here] ? 'state' : UNDER[here] || here;
  const a = top && document.querySelector(`.navlink[data-nav="${top}"]`);
  if (a){
    a.classList.add('on'); if (a.tagName === 'A') a.setAttribute('aria-current', 'page');
    // On a phone the links scroll sideways: bring this page's link into view.
    const nl = a.parentElement; nl.scrollLeft += a.getBoundingClientRect().left - nl.getBoundingClientRect().left - (nl.clientWidth - a.offsetWidth) / 2;
  }
})();
function markSite(here){
  const a = document.querySelector(`.navlink[data-nav="${here}"]`); if (!a) return;
  a.classList.add('on'); a.setAttribute('aria-current', 'page');
  const nl = a.parentElement; nl.scrollLeft += a.getBoundingClientRect().left - nl.getBoundingClientRect().left - (nl.clientWidth - a.offsetWidth) / 2;
}
// Which page of a menu is open, so the menu can mark it.
function menuHere(){
  if (ui.teamPage) return 'teams';
  if (ui.phist) return PH_VIEW ? `phist-${PH_VIEW}` : 'phist';
  if (LG) return 'leagues';
  if (ui.stand) return 'standings';
  if (ui.board) return ui.av ? 'avscores' : ui.state ? 'state' : 'scores';
  if (ui.county){
    if (STATE_STATS) return ST && county.view === 'team' ? 'steam' : 'sstats';
    const t = county.view === 'team';
    return AV_STATS ? (t ? 'avteam' : 'avstats') : (t ? 'team' : 'stats');
  }
  return '';
}
// The menus: open on hover with a mouse, on a tap on a phone, and mark the page you're on. Opening one closes the rest.
(function navMenus(){
  const bar = document.querySelector('.navbar'); if (!bar) return;
  // State › Leagues: the list comes from LEAGUE_MENU (12c-leagues.js), so a league added there shows up here.
  const lgList = document.querySelector('.nm-panel[data-panel="leagues"]');
  if (lgList) lgList.insertAdjacentHTML('beforeend', LEAGUE_MENU.map(l => `<a role="menuitem" data-league href="${esc(l.href)}">${esc(l.name)}</a>`).join(''));
  const shut = [];
  document.querySelectorAll('.navdrop').forEach(btn => {
  const menu = document.getElementById(btn.getAttribute('aria-controls'));
  if (!menu) return;
  const hover = matchMedia('(hover: hover)').matches;
  let t = 0;
  const close = () => { clearTimeout(t); menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  shut.push(close);
  // Under the name and on screen, with the notch pointing up at the name.
  const place = () => {
    const b = btn.getBoundingClientRect(), r = bar.getBoundingClientRect();
    const left = Math.max(8, Math.min(b.left - r.left, r.width - menu.offsetWidth - 8));
    menu.style.left = `${left}px`;
    menu.style.setProperty('--notch', `${b.left - r.left + b.width / 2 - left - 8}px`);
  };
  // A menu with a second list in it (State › Leagues) opens on its first; Leagues swaps to the list, and back.
  const panel = name => {
    menu.querySelectorAll('.nm-panel').forEach(p => { p.hidden = p.dataset.panel !== name; });
    place();
  };
  menu.addEventListener('click', e => {
    const sub = e.target.closest('[data-sub]'); if (!sub) return;
    e.preventDefault(); e.stopPropagation(); clearTimeout(t);
    panel(sub.dataset.sub);
    const first = menu.querySelector(`.nm-panel[data-panel="${sub.dataset.sub}"] a`); if (first) first.focus({preventScroll:true});
  });
  const open = () => {
    clearTimeout(t);
    if (!menu.hidden) return;
    shut.forEach(f => { if (f !== close) f(); });
    const cur = menuHere(), lg = LG ? `?league=${LG.slug}` : ui.stand || AV_STATS ? '?standings' : '';
    menu.querySelectorAll('[data-menu]').forEach(x => x.classList.toggle('on', x.dataset.menu === cur));
    menu.querySelectorAll('[data-league]').forEach(x => x.classList.toggle('on', x.getAttribute('href') === lg));
    menu.hidden = false; btn.setAttribute('aria-expanded', 'true');
    if (menu.querySelector('.nm-panel')) panel('main'); else place();
  };
  btn.addEventListener('click', e => { e.stopPropagation(); if (hover || menu.hidden) open(); else close(); });
  if (hover) [btn, menu].forEach(el => { el.addEventListener('mouseenter', open); el.addEventListener('mouseleave', () => { clearTimeout(t); t = setTimeout(close, 200); }); });
  document.addEventListener('click', e => { if (!menu.hidden && !menu.contains(e.target)) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  btn.parentElement.addEventListener('scroll', close, {passive:true});
  addEventListener('resize', close);
  });
})();

// The phone tab bar: mark the section you're in, and point Gamecast at a game worth watching.
function lgTabs(){
  const bar = $('#lgtabs'); if (!bar) return;
  const q = new URLSearchParams(location.search);
  const here = q.has('tracker') || q.has('edit') ? 'tracker' : q.has('standings') || LG_STAND ? 'standings'
    : q.has('game') || q.has('live') || q.has('gamecast') || q.has('preview') ? 'gamecast'
    : q.has('state') || q.has('scores') || q.has('avctl') ? 'scores' : q.has('avstats') ? 'stats' : q.has('teams') || q.has('team') ? 'teams' : '';
  bar.querySelectorAll('[data-lgtab]').forEach(a => { if (a.dataset.lgtab === here) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const gc = $('#lgtab-gc'); if (!gc || !scores.docs) return;
  const games = weekGames(shownWeek(), false, true).filter(x => x.kind !== 'score' && x.plays && x.plays.length);
  const live = games.find(x => summary(x).live), pick = live || games.sort((a, b) => (b.updated || 0) - (a.updated || 0))[0];
  gc.href = pick ? `?game=${encodeURIComponent(pick.id)}` : '?home';
}
function renderScores(){
  lgTabs();
  const box = $('#scores'); if (!box) return;
  const key = shownWeek(); watchWeek(key);
  // On the AVCTL's pages the strip is the league's games, on a league's (State › Leagues) that league's, and on
  // BUCO's the county's (their opponents included).
  const league = !ST && (SITE_AV || AV_BOARD || AV_STAND || AV_STATS), buco = (BOARD && !STATE_BOARD && !AV_BOARD) || (COUNTY_PAGE && !STATE_STATS && !AV_STATS && !LG_STATS);
  const games = LG ? weekGames(key, false, true).filter(inLeague) : league ? weekGames(key, false, true).filter(inAvctl)
    : buco ? weekGames(key).filter(inBuco) : weekGames(key);
  // The scorer always gets the strip, for its Add a score button; fans only when there's something to show.
  const any = !ui.viewer || games.length > 0;
  box.hidden = !any;
  if (!any) return;
  const old = box.querySelector('.sc-list'), keep = old ? old.scrollLeft : 0;
  box.innerHTML = `<div class="scores-in">
    <div class="sc-wk"><select id="scweek" aria-label="Week">${weekOptions(key).map(k => `<option value="${k}"${k === key ? ' selected' : ''}>${esc(weekLabel(k))}</option>`).join('')}</select></div>
    <div class="sc-wrap"><div class="sc-list">${games.length ? games.map(scoreCard).join('') : `<div class="sc-empty">No games for ${esc(weekLabel(key))} yet.</div>`}</div>
      <button type="button" class="sc-arrow l" data-scroll="-1" aria-label="Earlier games" hidden>${chev('M9 1L1 9l8 8')}</button>
      <button type="button" class="sc-arrow r" data-scroll="1" aria-label="More games" hidden>${chev('M1 1l8 8-8 8')}</button></div>
    <a class="sc-full" href="?${LG ? 'state' : league ? 'avctl' : 'scores'}=${key}">All Scores</a>
    ${ui.viewer ? '' : `<button type="button" class="sc-add" data-qs-new aria-label="Add a score from another game"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M9 2v14M2 9h14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg><span>Score</span></button>`}</div>`;
  const sel = box.querySelector('#scweek');
  fitSelect(sel); sel.addEventListener('change', () => fitSelect(sel));
  const list = box.querySelector('.sc-list');
  // A redraw keeps the strip where it was; a new week brings the open game into view.
  if (scores.seen === key) list.scrollLeft = keep;
  else { scores.seen = key; const c = list.querySelector('.sc-game.cur'); if (c) list.scrollLeft = Math.max(0, c.offsetLeft - (list.clientWidth - c.offsetWidth) / 2); }
  list.addEventListener('scroll', scoreArrows, {passive:true});
  scoreArrows();
  tickerSetup(list);
}

/* ---------- the scores strip scrolls itself like a ticker, and stops while someone's over it ---------- */
const TICK_PX = 28;                                    // pixels a second: about one game every 6-7 seconds
const ticker = {raf:0, last:0, pos:0, until:0};
// Off while we see whether the constant scrolling was costing anything: it writes scrollLeft every animation
// frame and doubles the cards in the strip to loop them. Set TICKER_ON back to true to bring it back.
const TICKER_ON = false;
function tickerSetup(list){
  if (!TICKER_ON) return;
  if (!list || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (list.scrollWidth <= list.clientWidth + 24) return;          // everything fits: nothing to scroll
  // A second copy of the cards right after the first, so it loops without jumping back. Screen readers and
  // the Tab key skip the copies.
  [...list.children].forEach(c => {
    const d = c.cloneNode(true);
    d.classList.add('sc-dup'); d.setAttribute('aria-hidden', 'true'); d.setAttribute('tabindex', '-1');
    list.appendChild(d);
  });
  ticker.pos = list.scrollLeft;
  // A swipe or a wheel nudge takes over for a few seconds.
  const pause = () => { ticker.until = Date.now() + 4000; };
  list.addEventListener('touchstart', pause, {passive:true});
  list.addEventListener('wheel', pause, {passive:true});
  if (!ticker.raf) ticker.raf = requestAnimationFrame(tickerStep);
}
function tickerStep(t){
  ticker.raf = requestAnimationFrame(tickerStep);
  const dt = ticker.last ? Math.min(100, t - ticker.last) : 0; ticker.last = t;
  const list = $('#scores .sc-list'), dup = list && list.querySelector('.sc-dup');
  if (!dup) return;
  const wrap = list.parentElement, sel = $('#scweek');
  // Held: the mouse is over it, something in it has focus, the week picker is open, the tab is hidden, or a swipe just happened.
  if (wrap.matches(':hover') || wrap.contains(document.activeElement) || document.activeElement === sel || document.hidden || Date.now() < ticker.until){
    ticker.pos = list.scrollLeft; return;
  }
  const loop = dup.offsetLeft - list.firstElementChild.offsetLeft;   // one full set of games
  ticker.pos += TICK_PX * dt / 1000;
  if (ticker.pos >= loop) ticker.pos -= loop;
  list.scrollLeft = ticker.pos;                                       // kept as a fraction in pos, so slow speeds still move
}
// The week picker only as wide as the week showing ("Week 2"), not its longest choice ("State Championship").
function fitSelect(sel){
  if (!sel || !sel.options.length) return;
  const c = getComputedStyle(sel), cv = fitSelect.cv || (fitSelect.cv = document.createElement('canvas')), ctx = cv.getContext('2d');
  ctx.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
  const px = k => parseFloat(c[k]) || 0;
  sel.style.width = Math.ceil(ctx.measureText(sel.options[sel.selectedIndex].text).width
    + px('paddingLeft') + px('paddingRight') + px('borderLeftWidth') + px('borderRightWidth') + 2) + 'px';
}
function scoreArrows(){
  const box = $('#scores'), list = box && box.querySelector('.sc-list'); if (!list) return;
  const max = list.scrollWidth - list.clientWidth;
  box.querySelector('.sc-arrow.l').hidden = list.scrollLeft < 4;
  box.querySelector('.sc-arrow.r').hidden = list.scrollLeft > max - 4;
}
addEventListener('resize', scoreArrows);

document.addEventListener('click', e => {
  const t = e.target; if (!t.closest) return;
  const b = t.closest('[data-scroll]');
  if (b){ const list = $('#scores .sc-list'); if (list) list.scrollBy({left:+b.dataset.scroll * list.clientWidth * .8, behavior:'smooth'}); return; }
  // The scorer's own pages, and the admin wherever they are: the score window works the same in both.
  if (!ui.viewer || ui.admin){
    // Quick scores: open, pick the status, save, delete.
    const q = t.closest('[data-qs]');
    if (q){ e.preventDefault(); ui.qsId = q.dataset.qs; return openDialog('score'); }
    if (t.closest('[data-qs-new]')){ ui.qsId = null; ui.qsPrefill = null; return openDialog('score'); }
    // Start a stat game from a scheduled game or quick score: Setup opens with its schools and date.
    const ks = t.closest('[data-qs-stats]');
    if (ks && !ui.viewer){ ui.fromSched = ks.dataset.qsStats; return openDialog('new'); }
    const per = t.closest('[data-qs-per]');
    if (per){
      per.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === per)));
      const v = per.dataset.qsPer;
      $('#qs-clk').closest('.fld').hidden = !inQuarter(v);
      const ffNote = $('#qs-ff'); if (ffNote) ffNote.hidden = v !== 'ff';
      if (v === 'ff'){
        const a = $('#qs-A-pts'), h = $('#qs-H-pts');
        if (!(+a.value) && !(+h.value)){ a.value = String(FORFEIT); h.value = '0'; }
      }
      return;
    }
    const sv = t.closest('[data-qs-save]');
    if (sv) return saveScore(sv.dataset.qsSave);
    const del = t.closest('[data-qs-del]');
    if (del){
      const id = del.dataset.qsDel;
      if (ui.confirm !== 'qs:' + id){ ui.confirm = 'qs:' + id; del.textContent = 'Tap again to delete'; return; }
      ui.confirm = null; return deleteScore(id);
    }
  }
  const a = t.closest('a.sc-game');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
  if (ui.viewer && a.classList.contains('cur')){ e.preventDefault(); return; }
  // Every game opens its own page, with its own link: for fans always, and for the scorer once it's finished (or a
  // box score). The scorer's own game still being played opens right here, to keep scoring it.
  const x = !ui.viewer && db.games[a.dataset.sc];
  if (!x || x.box || replay(x).st.final) return;
  e.preventDefault();
  if (a.classList.contains('cur')) return;
  g = x; resetUi(); setCurrent(); refresh();
});
document.addEventListener('change', e => {
  if (e.target.id !== 'scweek') return;
  ui.week = e.target.value; renderScores(); renderHome();
  // On the scoreboard page the page below follows the strip to that week.
  if (ui.board){ history.pushState(null, '', boardUrl()); renderScoreboard(); }
});
// Tapping a score clears it for the new one, with the old one showing faintly; leave it blank to keep it.
// (Selecting the text instead is unreliable on phones, where lifting the finger drops the selection.)
const isQsPts = el => /^qs-[AH]-pts$/.test(el.id || '');
document.addEventListener('focusin', e => { const el = e.target; if (!isQsPts(el) || el.value === '') return; el.dataset.was = el.value; el.placeholder = el.value; el.value = ''; });
document.addEventListener('focusout', e => { const el = e.target; if (isQsPts(el) && el.value.trim() === '' && el.dataset.was) el.value = el.dataset.was; });
// Live games' clocks keep moving between plays.
setInterval(() => {
  const box = $('#scores');
  if (!box || box.hidden || document.hidden || (document.activeElement && document.activeElement.id === 'scweek')) return;
  if (box.querySelector('.sc-game.live')) renderScores();
}, 5000);

// Phones: the site bar's menu button opens and closes the list of Kansas Media sites.
(function(){
  const bar = document.querySelector('.sitebar'), btn = document.getElementById('sitemenu-btn');
  if (!bar || !btn) return;
  const set = open => { bar.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open)); };
  btn.addEventListener('click', e => { e.stopPropagation(); set(!bar.classList.contains('open')); });
  document.addEventListener('click', e => { if (bar.classList.contains('open') && !bar.contains(e.target)) set(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && bar.classList.contains('open')){ set(false); btn.focus(); } });
  document.addEventListener('click', e => { const d = $('#allst'); if (d && d.open && !d.contains(e.target)) d.open = false; }, true);
  document.addEventListener('keydown', e => { const d = $('#allst'); if (e.key === 'Escape' && d && d.open){ d.open = false; d.querySelector('summary').focus(); } });
})();
/* ================================================================
   Scoreboard page (?scores, or ?scores=<week>): every shared game and
   quick score for a week, grouped by day, the way ESPN's scoreboard
   lays it out — line scores and stat leaders on a computer, just the
   scores on a phone. Everyone sees the same page: shared games only.
   That is the BUCO Scoreboard; ?state (or ?state=<week>) is the State
   Scoreboard: the games someone kept stats on, from anywhere, and the
   scheduled games still to come.
   ================================================================ */
const STATE_BOARD = new URLSearchParams(location.search).has('state');
const BOARD = new URLSearchParams(location.search).has('scores') || STATE_BOARD || AV_BOARD;
const boardParam = () => ui.av ? 'avctl' : ui.state ? 'state' : 'scores';
// What each board is called, and which games it keeps.
// A Butler County game: at least one of the county's schools is playing.
const inBuco = x => !!x && !!x.teams && ['A', 'H'].some(s => x.teams[s] && COUNTY.some(n => canonSchool(n) === canonSchool(x.teams[s].name)));
const boardName = () => ui.av ? 'AVCTL' : ST ? ST_LABEL : ui.state ? 'State' : 'BUCO';
// Every game goes on the State and AVCTL boards: tracked, scored by hand or from KPreps, played or still to come.
const onStateBoard = x => !!x;
const SEASON_WEEKS = REG_WEEKS + PLAYOFFS.length;   // nine regular-season weeks, then regionals, sectionals, sub-state and state
const board = {err:'', seen:null, cls:new URLSearchParams(location.search).get('class') || '', lg:new URLSearchParams(location.search).get('lg') || ''};
// The State Scoreboard one class at a time (Chuck, 2026-10-30): a game is in a class when either school is.
const BOARD_CLASSES = ST ? ST.classes.map(c => c[1]) : ['6A', '5A', '4A', '3A', '2A', '1A', '8-Man I', '8-Man II', '6-Man'];
// And one league at a time (Chuck, 2026-11-01), the same way: the list is the Leagues menu's, AVCTL first.
const BOARD_LEAGUES = [...(ST ? [] : [{slug:'avctl', name:'AVCTL'}]), ...LEAGUES.filter(l => lgDivs(l)[0] === l).map(l => ({slug:l.slug, name:lgPlain(l.name), cls:l.cls, short:l.short}))];
const boardLeague = () => BOARD_LEAGUES.find(l => l.slug === board.lg) || null;
function inBoardLeague(x){
  const l = ui.state && boardLeague(); if (!l) return true;
  if (l.slug === 'avctl') return inAvctl(x);
  const teams = new Set(lgDivs(LEAGUES.find(y => y.slug === l.slug)).flatMap(d => d.teams).map(canonSchool));
  return ['A', 'H'].some(s => teams.has(canonSchool(x.teams[s].name)));
}
// Schools the poll's class lists spell another way.
const BOARD_CLASS_AKA = {'Lakeside':'Lakeside Downs', 'Madison':'Madison/Hamilton', "St John's":"St. John's/Tipton Catholic", 'Elkhart':'Elkhart/Rolla',
  'Skyline':'Pratt Skyline', 'Maranatha':'Maranatha Academy', 'Plainville':'Plainville/Natoma', 'Perry-Lecompton':'Perry-Lecompton/Bishop Seabury',
  'St John':'St. John-Hudson', 'Maur Hill-Mount':'Maur Hill-Mount Academy'};
// Its own index, made again once the school list (and with it every school's other names) has arrived: one made
// before then only knows the names exactly as the class lists spell them.
const boardCls = {idx:null, lib:undefined};
function boardClassOf(n){
  if (!boardCls.idx || boardCls.lib !== logoLib.list){
    boardCls.lib = logoLib.list; boardCls.idx = new Map();
    Object.entries(RANK_CLASSES).forEach(([cls, list]) => list.forEach(x => boardCls.idx.set(canonSchool(x), cls)));
  }
  return boardCls.idx.get(canonSchool(n)) || boardCls.idx.get(canonSchool(BOARD_CLASS_AKA[n] || '')) || null;
}
/* Skeleton screens (Chuck, 2026-11-02): while a page's data is on its way, grey shapes where its rows will be,
   not a "Loading…" line. */
const SK_W = [62, 48, 70, 55, 66, 44, 58, 72, 50, 64];
function skelList(n = 8, nums = 5){
  return `<div class="sk-list" aria-hidden="true">${Array.from({length:n}, (_, i) => `<div class="sk-row"><i class="sk sk-dot"></i><i class="sk" style="width:${SK_W[i % 10] * .5}%"></i>
    <span class="sk-nums">${'<i class="sk"></i>'.repeat(nums)}</span></div>`).join('')}</div>`;
}
function skelRows(n = 10, nums = 5){ return `<section class="bcard" aria-busy="true"><i class="sk sk-hd"></i>${skelList(n, nums)}</section>`; }
function skelGames(n = 6){
  const team = i => `<div class="sk-team"><i class="sk sk-dot"></i><i class="sk" style="width:${SK_W[i % 10] * .7}%"></i></div>`;
  return `<section class="bcard" aria-busy="true"><i class="sk sk-hd"></i><div aria-hidden="true">${Array.from({length:n}, (_, i) =>
    `<div class="sk-game"><div class="sk-teams">${team(2 * i)}${team(2 * i + 1)}</div><i class="sk sk-st"></i></div>`).join('')}</div></section>`;
}
const inBoardClass = x => !board.cls || !ui.state || ['A', 'H'].some(s => boardClassOf(x.teams[s].name) === board.cls);
const boardUrl = () => `?${boardParam()}=${ui.week}${board.cls && ui.state ? '&class=' + encodeURIComponent(board.cls) : ''}${board.lg && ui.state ? '&lg=' + encodeURIComponent(board.lg) : ''}`;
const seasonKeys = y => Array.from({length:SEASON_WEEKS}, (_, i) => weekKey(week1(y).getTime() + i * WEEK_MS + 3 * 864e5));
// This week, kept inside the season: before Week 1 it opens Week 1, after the finals the last week.
function boardDefaultWeek(){
  const now = weekKey(Date.now()), n = weekNum(now), keys = seasonKeys(new Date().getFullYear());
  return n < 1 ? keys[0] : n > SEASON_WEEKS ? keys[SEASON_WEEKS - 1] : now;
}
const monShort = d => d.toLocaleDateString('en-US', {month:'short'}).toUpperCase();
// A week's game days, Thursday through Sunday (Week 1 of 2026 is Sept. 3–6). Games still count toward the
// week from its Tuesday to the next Monday, so a make-up game early in the week stays with its Friday.
function weekRange(k){
  const a = fromYmd(k), b = fromYmd(k); a.setDate(a.getDate() + 2); b.setDate(b.getDate() + 5);
  return a.getMonth() === b.getMonth() ? `${monShort(a)} ${a.getDate()} - ${b.getDate()}` : `${monShort(a)} ${a.getDate()} - ${monShort(b)} ${b.getDate()}`;
}

async function startScoreboard(){
  ui.viewer = true; ui.board = true; ui.state = STATE_BOARD; ui.av = AV_BOARD; document.body.classList.add('viewer', 'bpage');
  $('#board').hidden = false;
  document.title = `${SITE_AV ? '' : boardName() + ' '}Scoreboard · ${SITE_TITLE}`;
  const want = new URLSearchParams(location.search).get(boardParam()) || '';
  ui.week = /^\d{4}-\d\d-\d\d$/.test(want) ? weekKey(fromYmd(want).getTime()) : boardDefaultWeek();
  loadLogos(); loadFiles(); loadStatsFile(); loadRatings(); renderScoreboard();
  // The admin's own devices (the Game Tracker marks them at sign-in) sign in here too, for the Hide buttons.
  let admin = false; try { admin = localStorage.getItem('pressbox.admin') === '1'; } catch (e) {}
  try {
    const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-`;
    const [appM, fsM, authM] = await Promise.all(['app', 'firestore', ...(admin ? ['auth'] : [])].map(m => import(base + m + '.js')));
    const app = appM.initializeApp(firebaseConfig);
    if (authM) authM.onAuthStateChanged(await authFor(authM, app), u => { ui.admin = !!u && u.uid === ADMIN_UID; renderScoreboard(); });
    const fsdb = fsM.getFirestore(app);
    scoresReady({fsM, fsdb});
    loadStats({fsM, fsdb});   // season leaders for the games that haven't kicked off
  } catch (e) { board.err = 'Can’t reach the scores. Check your connection and reload.'; renderScoreboard(); }
}

/* ---------- one game ---------- */
// Initial and last name, then the number: "I. Ford #28".
// The full name behind a leader's short one, for the link to his page.
function leaderFull(x, s, n){
  if (n === 'team') return '';
  const num = /^\d+$/.test(n);
  return playerName(rosterGet(x.teams[s].roster, n, s) || (num ? fillName(x.teams[s].name, n, s) : n)) || '';
}
function leaderName(x, s, n){
  if (n === 'team') return 'TEAM';
  // A box score's players are keyed by name and have no number.
  const num = /^\d+$/.test(n), full = playerName(rosterGet(x.teams[s].roster, n, s) || (num ? fillName(x.teams[s].name, n, s) : n));
  if (!full) return `#${n}`;
  const p = full.split(/\s+/);
  return `${p.length > 1 ? `${p[0][0]}. ${p.slice(1).join(' ')}` : full}${num ? ` #${n}` : ''}`;
}
function boardLeaders(x, S){
  // The game's best in each group, whichever side he's on, ESPN style; the school's logo stands where ESPN has a headshot.
  const best = (s, k) => { let top = null; Object.values(S.pl[s]).forEach(p => { if (p.n !== 'team' && p[k] > 0 && (!top || p[k] > top[k])) top = p; }); return top; };
  const td = (n, w) => n ? `, <b>${n}</b> ${w}` : '';
  return [
    ['Pass', 'py', p => `<b>${p.pc}/${p.pa}</b>, <b>${p.py}</b> YDS${td(p.ptd, 'TD')}${td(p.pint, 'INT')}`],
    ['Rush', 'ry', p => `<b>${p.ru}</b> CAR, <b>${p.ry}</b> YDS${td(p.rtd, 'TD')}`],
    ['Rec', 'rey', p => `<b>${p.re}</b> REC, <b>${p.rey}</b> YDS${td(p.retd, 'TD')}`]
  ].map(([k, key, line]) => {
    const o = ['A', 'H'].map(s => ({s, p:best(s, key)})).filter(o => o.p).sort((a, b) => b.p[key] - a.p[key])[0];
    if (!o) return '';
    const [nm, no] = leaderName(x, o.s, o.p.n).split(/ (?=#\d+$)/);
    return `<div class="bp"><span class="bp-k">${k}</span>${markFor(x.teams[o.s], 30)}<div class="bp-body">
      <div class="bp-who">${plLink(leaderFull(x, o.s, o.p.n), x.teams[o.s].name, esc(nm))} <span>${no ? `${esc(no)} - ` : ''}${esc(x.teams[o.s].abbr || shortName(x.teams[o.s].name))}</span></div>
      <div class="bp-line">${line(o.p)}</div></div></div>`;
  }).join('');
}
// Before kickoff there's no box score to show, so the space beside the line score carries what each team
// has done this season: its passing, rushing and receiving leader.
function preLeaders(x){
  if (typeof seasonLeaders !== 'function' || !(county.games || []).length) return '';
  const L = {A:seasonLeaders(x.teams.A.name), H:seasonLeaders(x.teams.H.name)};
  const td = (n, w) => n ? `, <b>${n}</b> ${w}` : '';
  const rows = [
    ['Pass', 'pass', p => `<b>${p.pc || 0}/${p.pa || 0}</b>, <b>${p.py}</b> YDS${td(p.ptd, 'TD')}${td(p.pint, 'INT')}`],
    ['Rush', 'rush', p => `<b>${p.ru || 0}</b> CAR, <b>${p.ry}</b> YDS${td(p.rtd, 'TD')}`],
    ['Rec', 'rec', p => `<b>${p.re || 0}</b> REC, <b>${p.rey}</b> YDS${td(p.retd, 'TD')}`]
  ].map(([k, key, line]) => {
    const sides = ['A', 'H'].map(s => ({s, p:L[s] && L[s][key]})).filter(o => o.p);
    if (!sides.length) return '';
    return `<div class="bl"><span class="bl-k">${k}</span><div class="bl-body">${sides.map(o => `<div class="bl-side">
      <div class="bl-who">${plLink(o.p.name, x.teams[o.s].name, esc(shortPlayer(o.p.name)))} <span>- ${esc(x.teams[o.s].abbr || shortName(x.teams[o.s].name))}</span></div>
      <div class="bl-line">${line(o.p)}</div></div>`).join('')}</div></div>`;
  }).join('');
  return rows ? `<div class="bl-hd">Season leaders</div>${rows}` : '';
}
/* ---------- a final's headline and first line, the way a recap opens (Chuck, 2026-10-31, ESPN's scoreboard) ----------
   Written here from the game's own numbers, so it costs nothing and never says what the numbers don't. */
const storyTd = n => n === 1 ? 'a touchdown' : `${['', '', 'two', 'three', 'four', 'five', 'six'][n] || n} touchdowns`;
const storyScores = n => n === 1 ? 'a score' : `${['', '', 'two', 'three', 'four', 'five', 'six'][n] || n} scores`;
// The star's line, said a few different ways so a week of finals doesn't read the same (Chuck, 2026-11-28:
// "we want some variety in the writing"). pick() chooses by the game, so a story never changes on a redraw.
function starLine(st, pick){
  const Y = plural2(st.y, 'yard'), T = st.t, td = storyTd(T), sc = storyScores(T);
  const caught = st.re === 1 ? 'a pass' : `${st.re} passes`, catches = st.re === 1 ? 'one catch' : `${st.re} catches`;
  const ways = {
    run:T ? [`ran for ${Y} and ${td}`, `rushed for ${Y} and ${sc}`, `piled up ${Y} on the ground and ${T === 1 ? 'scored once' : `scored ${T === 2 ? 'twice' : `${['', '', '', 'three', 'four', 'five', 'six'][T] || T} times`}`}`, `carried the load with ${Y} and ${td}`]
      : [`ran for ${Y}`, `rushed for ${Y}`, `piled up ${Y} on the ground`],
    pass:T ? [`threw for ${Y} and ${td}`, `passed for ${Y} and ${sc}`, `threw ${T === 1 ? 'a touchdown pass' : `${['', '', 'two', 'three', 'four', 'five', 'six'][T] || T} touchdown passes`} and finished with ${Y}`, `racked up ${Y} through the air and ${td}`]
      : [`threw for ${Y}`, `passed for ${Y}`, `racked up ${Y} through the air`],
    catch:T ? [`caught ${caught} for ${Y} and ${td}`, `had ${catches} for ${Y} and ${sc}`, `hauled in ${caught} for ${Y} and ${td}`]
      : [`caught ${caught} for ${Y}`, `had ${catches} for ${Y}`, `hauled in ${caught} for ${Y}`]};
  return pick(ways[st.kind]);
}
// The winner's best day with the ball: yards, and 20 for each touchdown. Under 50 of those isn't worth a mention.
function storyStar(x, S, s){
  let top = null;
  Object.values(S.pl[s]).forEach(p => {
    const name = p.n === 'team' ? '' : leaderFull(x, s, p.n);
    if (!name || name.startsWith('#')) return;
    [['pass', p.py, p.ptd], ['run', p.ry, p.rtd], ['catch', p.rey, p.retd, p.re]].forEach(([kind, y, t, re]) => {
      const v = (y || 0) + (t || 0) * 20;
      if (v >= 50 && (!top || v > top.v)) top = {v, name, kind, y:y || 0, t:t || 0, re:re || 0};
    });
  });
  return top;
}
// What happened in this game that no other game had (Chuck, 2026-11-28: "every game is different. like Andale, 55
// unanswered points. Derby, big 2nd half run... Andale forced like 5 turnovers"). Read from the plays of a game kept
// play by play: scoring runs, the halves, turnovers, comebacks, defense, the ground game, sacks, a late winner. Each
// is scored by how unusual it is, so the story leads with the one that stands out. Worked out once per version.
const storyLineMemo = new Map();
function storyLines(x, m, W, L, won, lost){
  const r = m.rp || null; if (!r || !r.log || !r.S || !r.S.team) return [];
  const key = `${x.id}|${x.updated || 0}|${r.log.length}`; if (storyLineMemo.has(key)) return storyLineMemo.get(key);
  const out = [], TW = r.S.team[W], TL = r.S.team[L], yds = T => (T.rushY || 0) + (T.passY || 0);
  // Scoring runs: the most points in a row with nothing from the other side, and what the score was when it began.
  let pa = 0, ph = 0, run = 0, best = 0, from = null, bestFrom = null;
  r.log.forEach(e => {
    const dW = (W === 'A' ? e.A - pa : e.H - ph), dL = (W === 'A' ? e.H - ph : e.A - pa);
    if (dL > 0){ run = 0; from = null; }
    if (dW > 0){ if (!run) from = {w:W === 'A' ? pa : ph, l:W === 'A' ? ph : pa}; run += dW; if (run > best){ best = run; bestFrom = from; } }
    pa = e.A; ph = e.H;
  });
  const total = W === 'A' ? pa : ph;
  const lostPts = W === 'A' ? ph : pa;
  if (!lostPts) out.push({v:4 + total / 20, kind:'shutout', text:`${won} never let ${lost} score.`});
  else if (best >= 21 && best >= total * .6){
    const behind = bestFrom && bestFrom.l > bestFrom.w;
    out.push({v:best / 6 + (behind ? 2 : 0), kind:'run', n:best, from:behind ? `${bestFrom.l}-${bestFrom.w}` : '',
      text:behind ? `${won} fell behind ${bestFrom.l}-${bestFrom.w}, then scored ${best} unanswered points.` : `${won} scored ${best} unanswered points.`});
  }
  // The halves: yards before and after halftime.
  const h = r.log.findIndex(e => e.q >= 3);
  if (h > 0){
    const r1 = replay(x, h), y1 = yds(r1.S.team[W]), y2 = yds(TW) - y1;
    if (y2 >= 180 && y2 >= 2.5 * y1 + 40) out.push({v:4 + y2 / 100, kind:'half2', text:`${won} had ${y1} yards at halftime and ${y2} after it.`});
    else if (y1 >= 200 && y1 >= 2.5 * y2 + 40) out.push({v:3 + y1 / 120, kind:'half1', text:`${won} piled up ${y1} yards in the first half.`});
    // Behind at the break and won anyway.
    const e1 = r.log[h - 1] || {}, hw = W === 'A' ? e1.A : e1.H, hl = W === 'A' ? e1.H : e1.A;
    if (hl > hw) out.push({v:4 + (hl - hw) / 4, kind:'comeback', text:`${won} trailed ${hl}-${hw} at halftime.`});
  }
  // Behind in the fourth quarter.
  let deficit = 0; r.log.forEach(e => { if (e.q === 4){ const d = (W === 'A' ? e.H - e.A : e.A - e.H); if (d > deficit) deficit = d; } });
  if (deficit >= 7) out.push({v:6 + deficit / 7, kind:'comeback', text:`${won} came back from ${deficit} down in the fourth quarter.`});
  // The deciding score late: the winner's last points inside the final two minutes of a one-score game.
  const lastW = [...r.log].reverse().find((e, k, arr) => { const prev = arr[k + 1] || {A:0, H:0}; return (W === 'A' ? e.A - prev.A : e.H - prev.H) > 0; });
  const fin = W === 'A' ? pa - ph : ph - pa;
  if (lastW && lastW.q === 4 && lastW.clk != null && lastW.clk <= 120 && fin <= 8){
    const before = W === 'A' ? r.log[lastW.i - 1] : r.log[lastW.i - 1];
    out.push({v:7, kind:'late', text:`${won} scored the go-ahead points with ${mmss(lastW.clk)} left.`});
  }
  // Turnovers the winner forced, and none of its own.
  const tl = (TL.fumL || 0) + (TL.passInt || 0), tw = (TW.fumL || 0) + (TW.passInt || 0);
  if (tl >= 3) out.push({v:tl * 1.3 + (tw ? 0 : 1), kind:'to', n:tl, text:`${won} forced ${numWord(tl)} turnovers${tw ? '' : ' and gave the ball away none'}.`});
  // Defense: the loser's whole offense.
  if (yds(TL) <= 150 && r.log.length > 60) out.push({v:4 + (150 - yds(TL)) / 30, kind:'def', text:`${won} held ${lost} to ${yds(TL)} total yards.`});
  // The ground game, and sacks.
  if ((TW.rushY || 0) >= 300) out.push({v:3 + TW.rushY / 150, kind:'rush', text:`${won} ran for ${TW.rushY} yards.`});
  if ((TL.sk || 0) >= 4) out.push({v:2 + TL.sk / 2, kind:'sack', text:`${won} sacked ${lost} ${numWord(TL.sk)} times.`});
  if (yds(TW) >= 2 * yds(TL) && yds(TW) - yds(TL) >= 200) out.push({v:3 + (yds(TW) - yds(TL)) / 150, kind:'yards', text:`${won} outgained ${lost} ${yds(TW)} to ${yds(TL)}.`});
  out.sort((a, b) => b.v - a.v);
  storyLineMemo.set(key, out);
  return out;
}
// Last season's state champions, from playoffs/years/2025.json. A new list each year.
const STORY_CHAMPS = {'Manhattan':'6A', 'Salina Central':'5A', 'Kapaun Mt Carmel':'4A', 'Andale':'3A', 'Nemaha Central':'2A', 'Sterling':'1A',
  'South Central':'8-Man I', 'Hanover':'8-Man II', 'Cunningham':'6-Man'};
const storyChamp = n => { if (ST) return ''; const k = canonSchool(n), hit = Object.keys(STORY_CHAMPS).find(c => canonSchool(c) === k); return hit ? STORY_CHAMPS[hit] : ''; };
// Every school's state titles (playoffs/records.json), for the title-game stories (Chuck, 2026-11-28: "last
// title, repeating, first in school history"). Asked for the first time a title game's story is drawn.
const storyTitles = {list:null, asked:false};
function titleYears(name){
  if (!storyTitles.asked){
    storyTitles.asked = true;
    dataFetch(DATA + '/playoffs/records.json', {cache:'no-cache'}).then(r => r.ok ? r.json() : null)
      .then(d => { if (d && d.titles){ storyTitles.list = d.titles; renderScoreboard(); } }).catch(() => {});
  }
  if (!storyTitles.list) return null;
  const k = canonSchool(name), t = storyTitles.list.find(t => canonSchool(t.s) === k);
  return t ? Object.values(t.c).flat().sort((a, b) => a - b) : [];
}
const NTH = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'];
const nth = n => NTH[n] || ord(n);
const numWord = n => ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][n] || String(n);
// What a title means to the school that won it: its first ever, a repeat, or the first in a long while.
// Just the count, for a headline that already said what the title means: "It's the 10th state title for Andale."
function titleCount(name, school, year){
  const ys = titleYears(name); if (!ys) return '';
  const n = ys.filter(y => y < year).length + 1;
  return n > 1 ? `It's the ${nth(n)} state title for ${school}.` : '';
}
function titleFact(name, school, year, pick = l => l[0]){
  const ys = titleYears(name); if (!ys) return '';
  const before = ys.filter(y => y < year), n = before.length + 1, last = before[before.length - 1];
  if (!before.length) return pick([`It's the first state title in ${school} history.`, `${school} wins the first state championship in school history.`,
    `A first for ${school}: its first state title ever.`]);
  if (last === year - 1){
    let run = 1; while (before.includes(year - run - 1)) run++;
    const all = n > run + 1;
    return pick([`${school} wins its ${nth(run + 1)} straight title${all ? `, its ${nth(n)} overall` : ''}.`,
      `That's ${['', '', 'two', 'three', 'four', 'five', 'six', 'seven'][run + 1] || run + 1} in a row for ${school}${all ? `, and ${numWord(n)} titles in all` : ''}.`,
      `${school} makes it ${['', '', 'two', 'three', 'four', 'five', 'six', 'seven'][run + 1] || run + 1} straight state championships${all ? ` and ${numWord(n)} all-time` : ''}.`]);
  }
  if (year - last >= 5) return pick([`It's ${school}'s first state title since ${last}, and its ${nth(n)} overall.`,
    `${school}'s first title since ${last}, and the ${nth(n)} in school history.`, `The wait since ${last} is over: ${school} has its ${nth(n)} state title.`]);
  return pick([`It's the ${nth(n)} state title for ${school}.`, `${school} adds a ${nth(n)} state championship.`, `State title No. ${n} for ${school}.`]);
}
// What a score can't say: the two schools, then the line to run under their game.
const STORY_NOTES = [['Herington', 'Northern Heights', 'The game was called in the fourth quarter because of weather.']];
const storyPair = (a, b) => [a, b].map(canonSchool).sort().join('|');
const storyNote = x => (STORY_NOTES.find(([a, b]) => storyPair(a, b) === storyPair(x.teams.A.name, x.teams.H.name)) || [])[2] || '';
// The two schools' other games this season, by pair; made again once the games or the school list change.
const storyMeets = {list:null, lib:undefined, map:null};
function earlierMeeting(x){
  const list = allGames.list; if (!list) return null;
  if (storyMeets.list !== list || storyMeets.lib !== logoLib.list){
    storyMeets.list = list; storyMeets.lib = logoLib.list; storyMeets.map = new Map();
    list.forEach(y => { if (!y || !y.teams) return; const k = storyPair(y.teams.A.name, y.teams.H.name); (storyMeets.map.get(k) || storyMeets.map.set(k, []).get(k)).push(y); });
  }
  const day = gameDay(x).getTime(), xs = (storyMeets.map.get(storyPair(x.teams.A.name, x.teams.H.name)) || []).filter(y => y.id !== x.id && gameDay(y).getTime() < day);
  xs.sort((p, q) => gameDay(q) - gameDay(p));
  for (const y of xs){
    const m = summary(y); if (!m.fin || m.ff) continue;
    const same = canonSchool(y.teams.A.name) === canonSchool(x.teams.A.name);
    const d = gameDay(y);
    return {A:+m.score[same ? 'A' : 'H'], H:+m.score[same ? 'H' : 'A'], day:`${['Jan.', 'Feb.', 'March', 'April', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'][d.getMonth()]} ${d.getDate()}`};
  }
  return null;
}
function gameStory(x, m, po){
  const a = +m.score.A, b = +m.score.H, hi = Math.max(a, b), lo = Math.min(a, b);
  if (!m.fin) return null;
  // A forfeit (Chuck, 2026-11-01): one marked as one, or a 1-0, a score no game can end on. A bare 2-0 is left alone: it could be played.
  if (a !== b && (m.ff || /forfeit/i.test(m.status || '') || (!lo && hi === 1))){
    const s = a > b ? 'A' : 'H', r = (recordText(x.teams[s], s, false, gameWeek(x), m.score) || '').split(',')[0];
    return {head:`${schoolName(x.teams[s].name)} won by forfeit${/^\d+-\d+/.test(r) ? ` and improves to ${r}` : ''}`, text:''};
  }
  if (!lo && hi <= 2) return null;
  if (a === b) return {head:`${schoolName(x.teams.A.name)} and ${schoolName(x.teams.H.name)} play to a tie`, text:storyNote(x)};
  const W = a > b ? 'A' : 'H', L = W === 'A' ? 'H' : 'A', gap = hi - lo, won = schoolName(x.teams[W].name), lost = schoolName(x.teams[L].name);
  const ot = m.q > 4 || /OT/.test(m.status || '');
  const three = s => m.lines ? m.lines[s].slice(0, 3).reduce((n, v) => n + (+v || 0), 0) : 0;
  const hash = [...x.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 0) >>> 0, pick = l => l[hash % l.length];
  // Other choices, well mixed so games with near-identical ids don't all land on the same wording.
  const mix = k => { let h = (hash + k * 0x9e3779b9) | 0; h ^= h >>> 16; h = Math.imul(h, 0x45d9f3b); h ^= h >>> 16; h = Math.imul(h, 0x45d9f3b); return (h ^ (h >>> 16)) >>> 0; };
  const pick2 = l => l[mix(2) % l.length], pick3 = l => l[mix(3) % l.length];
  const rec = s => { const r = (recordText(x.teams[s], s, false, gameWeek(x), m.score) || '').split(',')[0]; return /^\d+-\d+/.test(r) ? r : ''; };
  const wr = rec(W), lr = rec(L), [ww, wl] = wr.split('-').map(Number), [lw, ll] = lr.split('-').map(Number);
  const [cls, round] = po ? po.label.split(' Playoffs · ') : [];
  // The clock ran out on a blowout before the fourth quarter did: only a game scored by quarters can show that.
  const mercy = !ot && m.q >= 1 && m.q < 4 && !m.quick && gap >= 35;
  // An upset: the ratings still have the loser ahead after counting this game, or the seeds or records going in say so.
  // Not one when the winner came in with the better record, whatever the ratings think.
  const line = !m.pre && pre.rat ? ourLine(x.teams.A.name, x.teams.H.name) : null;
  const dog = line && !line.thin ? (L === 'H' ? line.spread : -line.spread) : 0;
  const sw = po && po.seed(x.teams[W].name), sl = po && po.seed(x.teams[L].name);
  const pct = (w, l) => w / (w + l), games = wr && lr ? [ww - 1 + wl, lw + ll - 1] : [0, 0];
  const recUpset = games[0] >= 4 && games[1] >= 4 && pct(lw, ll - 1) - pct(ww - 1, wl) >= .4;
  const worse = games[0] && games[1] && pct(ww - 1, wl) < pct(lw, ll - 1);
  const upset = dog >= 7 && worse ? `${won} came in as the underdog.` : sw && sl && sw - sl >= 4 ? `${won}, the No. ${sw} seed, knocked off No. ${sl}.`
    : recUpset ? `${won} came in ${ww - 1}-${wl} against a ${lw}-${ll - 1} team.` : '';
  const met = earlierMeeting(x), wasW = met && (W === 'A' ? met.A : met.H), wasL = met && (W === 'A' ? met.H : met.A);
  const revenge = met && wasL > wasW;
  const champL = storyChamp(x.teams[L].name), champW = storyChamp(x.teams[W].name);
  const verb = ot ? 'outlasts' : upset ? pick(['stuns', 'upsets', 'shocks']) : revenge ? pick(['gets revenge on', 'evens the score with'])
    : three(L) > three(W) ? pick(['rallies past', 'comes back to beat']) : !lo ? pick(['shuts out', 'blanks'])
    : gap >= 28 ? pick(['rolls past', 'routs', 'cruises past']) : gap >= 14 ? pick(['beats', 'pulls away from', 'handles'])
    : gap >= 7 ? pick(['beats', 'gets past', 'tops']) : pick(['edges', 'holds off', 'slips past']);
  let where = ot ? ' in overtime' : mercy ? ' by mercy rule' : W === 'A' && round !== 'State Championship' ? ' on the road' : '';
  if (po) where += round === 'State Championship' ? ` for the ${cls} title` : ` in ${cls} ${round === 'First Round' ? 'first round' : `${round.toLowerCase()} round`}`;
  // Title games get headlines of their own (Chuck, 2026-11-28: "all the headlines are the same"): what the title
  // means to the school when there's something to say (a first, a repeat, a long wait), or one of a few plain ways.
  let head = `${won} ${verb} ${lost}${where}`, headSaid = false;
  const lines = storyLines(x, m, W, L, won, lost), top = lines[0];
  if (round === 'State Championship'){
    const yr = gameDay(x).getFullYear(), ys = titleYears(x.teams[W].name), before = ys ? ys.filter(y => y < yr) : null;
    let run = 0; if (before) while (before.includes(yr - run - 1)) run++;
    const last = before && before[before.length - 1], o = ot ? ' in overtime' : '';
    const special = !before ? [] : !before.length ? [`${won} wins its first state title`, `${won} claims the first title in school history`]
      : run >= 2 ? [`${won} makes it ${numWord(run + 1)} straight in ${cls}`, `${won} wins ${cls} for the ${nth(run + 1)} year in a row`]
      : run === 1 ? [`${won} repeats as ${cls} champion`, `${won} goes back-to-back in ${cls}`]
      : yr - last >= 5 ? [`${won} ends a ${yr - last}-year wait with the ${cls} title`, `${won} is back on top in ${cls}`] : [];
    const plain = [head, `${won} ${verb} ${lost} for the ${cls} crown${o}`, `${won} claims the ${cls} title${o}`, `${won} takes the ${cls} championship${o}`];
    const pick5 = l => l[mix(5) % l.length];
    head = pick5([...special, ...special, ...plain]);   // the school's own story, when there is one, twice as likely
    headSaid = special.includes(head);
    // A game with a story of its own (55 unanswered, a second-half surge, six takeaways) leads with it.
    const SH = top && top.v >= 5 && {run:top.from ? `${won} answers an early ${top.from} hole with ${top.n} straight for the ${cls} title` : `${won} scores ${top.n} straight to win the ${cls} title`,
      shutout:`${won} shuts out ${lost} for the ${cls} title`, half2:`${won} pulls away after halftime to win ${cls}`,
      comeback:`${won} rallies for the ${cls} title`, late:`${won} wins ${cls} in the final minutes`, to:`${won} forces ${numWord(top.n)} turnovers to win ${cls}`,
      def:`${won}'s defense wins the ${cls} title`, rush:`${won} runs to the ${cls} title`, yards:`${won} overpowers ${lost} for the ${cls} title`}[top.kind];
    // The numbers behind a headline that only names the story (a second-half surge, a comeback) still go under it.
    if (SH){ head = SH; headSaid = false; if (['run', 'to', 'shutout'].includes(top.kind)) top.used = true; }
  }
  const star = m.S && storyStar(x, m.S, W), up = pick(['improved', 'moved']), next = po && BK_ROUND_NAMES[BK_ROUND_NAMES.indexOf(round) + 1];
  // The most telling things first; the card has room for two sentences, and a star's line is the first when there is one.
  // The game's own storylines: the best one not already the headline, and for a title game a second if it's strong.
  const own = lines.filter(l => !l.used);
  const facts = [
    storyNote(x),
    mercy ? 'The mercy rule ended it early.' : '',
    own[0] ? own[0].text : '',
    round === 'State Championship' ? (headSaid ? titleCount(x.teams[W].name, won, gameDay(x).getFullYear()) : titleFact(x.teams[W].name, won, gameDay(x).getFullYear(), pick2)) : '',
    champL ? (po ? `${won} ended the title defense of the ${champL} champions.` : `${lost} is the defending ${champL} champion.`) : '',
    upset,
    revenge ? `${won} avenged a ${wasL}-${wasW} loss on ${met.day}.` : met && wasW > wasL ? `${won} also won the first meeting, ${wasW}-${wasL}, on ${met.day}.` : met ? `The first meeting ended in a ${wasW}-${wasL} tie on ${met.day}.` : '',
    lr && ll === 1 && lw >= 3 ? `${lost} had been unbeaten.` : '',
    champW && wr ? `The defending ${champW} champion ${!wl && ww >= 5 ? `stays perfect at ${wr}` : `${up} to ${wr}`}.` : '',
    !champW && wr && !wl && ww >= 5 ? (round === 'State Championship' ? `${won} finishes a perfect ${wr} season.` : `${won} stays perfect at ${wr}.`) : '',
    wr && ww === 1 && wl >= 3 ? `${won} got its first win of the season.` : '',
    next ? `${won} moves on to the ${next === 'State Championship' ? 'state championship' : `${next.toLowerCase()} round`}.` : ''
  ].filter(Boolean);
  const said = [];
  const pick4 = l => l[mix(4) % l.length];
  // A title game with a strong storyline tells it ahead of the player's line; the title history stays second.
  if (round === 'State Championship' && own[0] && own[0].v >= 4){
    const t = facts.filter(f => f !== own[0].text && f !== storyNote(x));
    return {head, text:[own[0].text, t[0] || (star ? `${star.name} ${starLine(star, pick3)}.` : '')].filter(Boolean).join(' ')};
  }
  if (star) said.push(`${star.name} ${starLine(star, pick3)}${facts.length || !wr ? '' : pick4([` as ${won} ${up} to ${wr}`, ` to help ${won} improve to ${wr}`, `, and ${won} is now ${wr}`])}.`);
  said.push(...facts);
  if (!said.length && wr) said.push(`${won} ${up} to ${wr}${lr ? (po ? ` and ${lost}'s season ended at ${lr}` : ` while ${lost} fell to ${lr}`) : ''}.`);
  return {head, text:said.slice(0, 2).join(' ')};
}

// Where a game stands, for a live card and the Scoreboard menu: "2nd & 7" and "SOU 29". Only a game scored play by play knows.
function gameSit(x, m){
  const r = m.rp, st = r && r.st;
  if (!st || !m.live || x.box || !(x.plays || []).length || st.final || atHalf(x, st)) return null;
  const FL = r.FL, pos = st.phase === 'kick' ? st.kickFrom : st.spot;
  const down = st.phase === 'kick' ? (st.kickKind === 'free' ? 'Free kick' : 'Kickoff') : st.phase === 'try' ? 'Try'
    : `${ord(st.down)} & ${st.ltg >= FL ? 'Goal' : fy(st.ltg - st.spot)}`;
  return {down, at:r.yl(st.poss, pos), pos};
}
// A live game's field, measured off ESPN's (Chuck, 2026-11-01): the team's mark on a pin with the way it's going, the
// drive so far on the bar, then the down and the last play.
function boardField(x, m){
  const sit = gameSit(x, m); if (!sit) return '';
  const r = m.rp, st = r.st, FL = r.FL, s = st.poss, play = st.phase === 'play';
  const X = v => (s === 'A' ? v : FL - v) / FL * 100, to = X(sit.pos), d = r.drives[r.drives.length - 1];
  let ticks = ''; for (let y = 0; y <= FL; y += 10) ticks += `<i class="bf-tick" style="left:${y / FL * 100}%"></i>`;
  const from = play && d && d.open && d.team === s ? X(d.start) : to, lo = Math.min(from, to);
  const last = [...r.log].reverse().find(e => e.text && !['set', 'note'].includes(e.t));
  const end = t => esc(x.teams[t].abbr || shortName(x.teams[t].name));
  const marks = [[0, end('A')], ...[20, FL / 2, FL - 20].map(y => [y, y <= FL / 2 ? y : FL - y]), [FL, end('H')]];
  return `<div class="bf"><div class="bf-chart"><i class="bf-bar"></i><div class="bf-yds">${ticks}
      <i class="bf-drive" style="left:${lo}%;width:${Math.abs(to - from)}%"></i>
      <span class="bf-pin" style="left:${to}%">${markFor(x.teams[s], 16)}</span><i class="bf-dir ${s === 'A' ? 'r' : 'l'}" style="left:${to}%"></i>
      ${marks.map(([y, t]) => `<span class="bf-mk" style="left:${y / FL * 100}%">${t}</span>`).join('')}</div></div>
    <div class="bf-sit">${esc(sit.down)} at ${esc(sit.at)}</div>
    ${last ? `<p class="bf-last"><b>Last Play:</b> ${esc(last.text)}</p>` : ''}</div>`;
}

function boardGame(x){
  const m = summary(x), T = x.teams, lead = leadOf(m), id = encodeURIComponent(x.id);
  // The admin types a final straight into the T column of a game nobody is keeping stats on.
  const canType = ui.admin && x.kind === 'score' && !hasStats(x), typing = canType && board.edit && board.edit.id === x.id;
  const tCell = s => typing ? `<div class="bt-t"><input class="inp b-in" id="bs-${s}" inputmode="numeric" maxlength="3" autocomplete="off"
        value="${esc(board.edit[s] != null ? board.edit[s] : m.pre ? '' : String(m.score[s]))}" aria-label="${esc(schoolName(T[s].name))} final"></div>`
    : canType ? `<button type="button" class="bt-t b-type" data-bscore="${esc(x.id)}" data-side="${s}" title="Type the final">${m.pre ? '' : m.score[s]}</button>`
    : `<div class="bt-t">${m.pre ? `<span class="bt-rec">${esc((recordText(T[s], s, true, gameWeek(x), m.score) || '').split(',')[0])}</span>` : m.score[s]}</div>`;
  // Quarters played so far (every one, once it's final; OT when there was one); a quick score has no line score.
  // Four quarters, plus a column for each overtime the game went to.
  const idx = m.lines ? lineCols({q:m.q, lines:m.lines}) : [];
  const nq = idx.length, played = m.fin ? nq : Math.min(m.q, nq);
  const cells = f => idx.map((i, n) => `<span>${f(i, n)}</span>`).join('');
  const po = bkGameInfo(x);   // a playoff game: seeds before the names, the round under the teams
  const story = gameStory(x, m, po);
  const team = s => {
    const cls = m.fin && lead ? (lead === s ? ' won' : ' lose') : '', sd = po && po.seed(T[s].name);
    // The record as entered, ESPN style "(1-2, 0-1 Away)"; until then the mascot and Away or Home.
    const rec = recordText(T[s], s, !m.fin, gameWeek(x), m.score), sub = rec ? `(${rec})` : [T[s].mascot || listMascot(T[s].name), neutralGame(x) ? '' : s === 'A' ? 'Away' : 'Home'].filter(Boolean).join(' · ');
    return `<div class="bt${cls}"><div class="bt-team">${markFor(T[s], 32)}<div class="bt-id">
        <div class="bt-name"><span>${sd ? `<b class="bt-seed">${sd}</b>` : ''}<a class="tlink" href="?team=${encodeURIComponent(schoolName(T[s].name))}">${esc(schoolName(T[s].name))}</a></span>${m.poss === s ? '<i class="sc-ball" title="Has the ball"></i>' : ''}</div><div class="bt-sub${rec ? ' rec' : ''}">${esc(sub)}</div></div></div>
      <div class="bt-q">${cells((i, n) => m.lines[s][i] == null ? (noQuarters(m) ? '' : 'X') : m.typed ? m.lines[s][i] : (i < 4 && m.fin && i >= (m.qPlayed || 0)) ? 'X' : n < played ? m.lines[s][i] : '')}</div>${tCell(s)}<i class="sc-win"></i></div>`;
  };
  const status = esc(m.status);   // no 11-man/8-man tag (Chuck, 2026-11-28: "we dont need the 11-man, 8-man stuff")
  // No click-through until stats are being kept (live or entered afterward): schedule entries and quick scores never.
  const acts = m.pre ? `<a class="bbtn" href="?preview=${id}">Preview</a>` : m.quick || !hasStats(x) ? '' : x.box ? `<a class="bbtn" href="?game=${id}&amp;tab=box">Box Score</a>` : `<a class="bbtn" href="?game=${id}">Gamecast</a><a class="bbtn box" href="?game=${id}&amp;tab=box">Box Score</a><a class="bbtn box" href="?game=${id}&amp;tab=pbp">Play-By-Play</a>`;
  const typeActs = typing ? `<label class="b-ot"><input type="checkbox" id="bs-ot"${board.edit.ot ? ' checked' : ''}> OT/F</label>
    <button type="button" class="bbtn" data-bsave>Save final</button><button type="button" class="bhide" data-bcancel>Cancel</button>` : '';
  // ESPN's four columns: the score, the story or the field, the leaders, the buttons. Either middle column takes
  // the other's room when it has nothing to show.
  const leaders = m.pre ? preLeaders(x) : m.S ? boardLeaders(x, m.S) : '';
  const field = boardField(x, m), mid = field || (story ? `<div class="bs-h">${esc(story.head)}</div>${story.text ? `<p class="bs-t">— ${esc(story.text)}</p>` : ''}` : '');
  return `<article class="bgame${m.live ? ' live' : ''}${typing ? ' btyping' : ''}${mid && leaders ? '' : ' one'}${mid ? '' : ' nomid'}">
    <div class="b-main"><div class="b-hd"><span class="b-st">${status}</span><div class="bt-q b-qh">${cells(i => i < 4 ? i + 1 : 'OT')}</div><span class="b-th">T</span><i></i></div>
      ${team('A')}${team('H')}${po ? `<div class="b-round">${esc(po.label)}</div>` : ''}</div>
    ${mid ? `<div class="b-mid${field ? '' : ' story'}">${mid}</div>` : ''}${leaders ? `<div class="b-lead">${leaders}</div>` : ''}
    <div class="b-acts"><span class="b-st2">${status}</span>${typing ? typeActs : acts}</div></article>`;
}

/* ---------- beside the games: a league's standings and the quick links ---------- */
const RAIL_KEY = 'pressbox.railLeague';
function railLeagues(){
  const av = AV_NAMES.map(d => ({id:`av-${d}`, name:`AVCTL Division ${d}`, href:`${SITE_AV ? '' : AV_SITE}?standings`, rows:() => standingsRows(d)}));
  return SITE_AV ? av : av.concat(LEAGUES.map(l => ({id:l.slug, name:l.name, href:`?league=${l.slug}`, rows:() => {
    const mine = new Set(l.teams.map(canonSchool));
    return standSort(l.teams.map(name => ({name, r:avRecord(name, o => mine.has(canonSchool(o))), rec:shownRecord(name)})));
  }})));
}
function boardRail(){
  if (!matchMedia('(min-width:1200px)').matches) return '';   // no room for it: drawn only when it shows
  const all = railLeagues(), I = homeIcons();
  const table = l => allGames.list ? `<table class="rs-tbl"><thead><tr><th colspan="2"></th><th class="num">${ST ? ST.group : 'League'}</th><th class="num">Overall</th></tr></thead><tbody>${l.rows().map(o => `<tr><td class="rk">${cMark(o.name)}</td><td class="nm"><a class="tlink" href="?team=${encodeURIComponent(o.name)}">${esc(o.name)}</a></td>
      <td class="num">${avRec(o.r.dw, o.r.dl, o.r.dt)}</td><td class="num">${esc((o.rec && o.rec.rec) || avRec(o.r.w, o.r.l, o.r.t))}</td></tr>`).join('')}</tbody></table>` : '';
  const quick = l => `<section class="hcard"><h2 class="h-rail">${homeIcon(I.link)}Quick Links</h2>
      <nav class="h-links" aria-label="Quick links">${l.map(([t, h, d]) => `<a href="${esc(h)}">${homeIcon(d)}${esc(t)}</a>`).join('')}</nav></section>`;
  const cards = l => l.map(o => `<section class="hcard"><h2 class="h-rail">${homeIcon(I.list)}${esc(o.name.replace('AVCTL ', ''))}</h2>${table(o)}<a class="rs-more" href="${esc(o.href)}">Full standings</a></section>`).join('');
  // The AVCTL site has four divisions and no more: all of them, each time (Chuck, 2026-11-01).
  if (SITE_AV) return `${cards(all)}
    ${quick([['Standings', '?standings', I.list], ['Player Stats', '?avstats', I.stats], ['Team Stats', '?avstats=team', I.team], ['Teams', '?teams', I.team]])}`;
  // A league picked above the games stays here until it's cleared (Chuck, 2026-11-01): every division of it.
  const picked = ui.state && boardLeague();
  if (picked) return `${cards(all.filter(l => picked.slug === 'avctl' ? l.id.startsWith('av-') : lgPlain(l.name) === picked.name))}
    ${quick(homeLinks())}`;
  // A different league each visit (Chuck, 2026-10-31), never the one shown last; it holds through this visit's redraws.
  if (board.rail == null){
    let last = ''; try { last = localStorage.getItem(RAIL_KEY) || ''; } catch (e) {}
    const rest = all.filter(l => l.id !== last);
    board.rail = rest[Math.floor(Math.random() * rest.length)].id;
    try { localStorage.setItem(RAIL_KEY, board.rail); } catch (e) {}
  }
  const on = all.find(l => l.id === board.rail) || all[0];
  return `<section class="hcard"><h2 class="h-rail">${homeIcon(I.list)}Standings</h2>
      <select class="c-sel rs-sel" id="railleague" aria-label="League">${all.map(l => `<option value="${esc(l.id)}"${l === on ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}</select>
      ${table(on)}<a class="rs-more" href="${esc(on.href)}">Full standings</a></section>
    ${quick(homeLinks())}`;
}

/* ---------- the page ---------- */
function renderScoreboard(){
  if (ui.preview) renderPreview();   // a game's preview follows the week's live games too
  if (!ui.board) return;
  const box = $('#board'), key = ui.week;
  watchWeek(key);
  const keys = seasonKeys(fromYmd(key).getFullYear());
  if (!keys.includes(key)){ keys.push(key); keys.sort(); }
  const tabs = keys.map(k => `<button type="button" class="bw${k === key ? ' on' : ''}" data-bweek="${k}"${k === key ? ' aria-current="true"' : ''}>
    <b>${esc(weekLabel(k).toUpperCase())}</b><span>${weekRange(k)}</span></button>`).join('');
  // The State Scoreboard: games with stats kept on them, and games still to come.
  // The league board draws on the same pool as the State board, then keeps its own schools' games.
  const games = weekGames(key, false, ui.state || ui.av).filter(x => (!ui.state && !ui.av) ? inBuco(x) : (onStateBoard(x) && (!ui.av || inAvctl(x)) && inBoardClass(x) && inBoardLeague(x))), note = t => `<section class="bcard"><p class="bempty">${esc(t)}</p></section>`;
  let body;
  if (board.err) body = note(board.err);
  else if (scores.ready !== key && !allGames.list) body = skelGames(6);
  else if (!games.length) body = note(`No ${ui.state ? [board.cls, (boardLeague() || {}).name].filter(Boolean).map(t => t + ' ').join('') : ''}games for ${weekLabel(key)} yet.`);
  else {
    const days = [];
    games.forEach(x => {
      const d = gameDay(x), k = ymd(d);
      let day = days.find(y => y.k === k); if (!day) days.push(day = {k, d, games:[]});
      day.games.push(x);
    });
    // Live games first, then finals, then games still to come; a day with a game going on moves to the top.
    const rank = new Map(games.map(x => { const m = summary(x); return [x, m.live ? 0 : m.fin ? 1 : 2]; }));
    // Within a day, A to Z by the visiting school (Chuck, 2026-10-30), so the cards sit in the same order in the
    // snapshot and in the live copy that replaces it a moment later — nothing jumps under the reader's finger.
    const bySchool = x => x.teams.A.name.toLowerCase();
    days.forEach(day => { day.games.sort((a, b) => rank.get(a) - rank.get(b) || bySchool(a).localeCompare(bySchool(b)) || canonSchool(a.teams.H.name).localeCompare(canonSchool(b.teams.H.name))); day.live = rank.get(day.games[0]) === 0; });
    days.sort((a, b) => (b.live ? 1 : 0) - (a.live ? 1 : 0) || a.k.localeCompare(b.k));
    // The first dozen cards now, the rest as they scroll near (a State week is 160 games); the card being typed on
    // is always drawn.
    const lk = 'board|' + boardName() + '|' + key + '|' + board.cls + '|' + board.lg;
    if (board.lazyKey !== lk){ lazyReset(); board.lazyKey = lk; }
    let room = 12;
    body = days.map((day, di) => { const first = board.edit && day.games.some(x => x.id === board.edit.id) ? day.games.length : room;
      room = Math.max(0, room - day.games.length);
      return `<section class="bcard"><h2 class="bday">${esc(day.d.toLocaleDateString('en-US', {weekday:'long', month:'long', day:'numeric', year:'numeric'}))}</h2>
      ${lazyList(day.games, boardGame, board.lazyKey + '|' + day.k, {first})}</section>`; }).join('');
  }
  const old = box.querySelector('.bweeks'), keep = old ? old.scrollLeft : 0;
  const act = document.activeElement, focusId = act && box.contains(act) && act.id && act.id.startsWith('bs-') ? act.id : null;
  // Live games redraw the page every few seconds: the side bar stays put unless it changed, or its list would snap shut.
  const rail = boardRail(), oldRail = box.querySelector('.b-rail');
  box.innerHTML = `<div class="bd-grid"><div class="bd-col"><section class="bcard bhead"><div class="bhead-top"><h1 class="b-title">${boardName()} Scoreboard</h1>${ui.state ? `<div class="bfilters"><select class="c-sel bcls" id="blg" aria-label="League">
      ${[{slug:'', name:ST ? `All ${ST.group.toLowerCase()}s` : 'All leagues'}, ...BOARD_LEAGUES.filter(l => !ST || !board.cls || l.cls === board.cls)].map(l => `<option value="${esc(l.slug)}"${l.slug === board.lg ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}</select><select class="c-sel bcls" id="bcls" aria-label="Class">
      ${['', ...BOARD_CLASSES].map(c => `<option value="${esc(c)}"${c === board.cls ? ' selected' : ''}>${c ? esc(c) : 'All classes'}</option>`).join('')}</select></div>` : ''}</div>
    <div class="bweeks-wrap"><button type="button" class="bw-arrow" data-bscroll="-1" aria-label="Earlier weeks">${chev('M9 1L1 9l8 8')}</button>
      <div class="bweeks">${tabs}</div>
      <button type="button" class="bw-arrow" data-bscroll="1" aria-label="Later weeks">${chev('M1 1l8 8-8 8')}</button></div></section>${body}</div><aside class="b-rail"></aside></div>`;
  if (oldRail && board.railHtml === rail) box.querySelector('.b-rail').replaceWith(oldRail);
  else { box.querySelector('.b-rail').innerHTML = rail; board.railHtml = rail; }
  lazyWatch(box);
  if (focusId){ const f = $('#' + focusId); if (f){ f.focus(); if (f.setSelectionRange && f.type !== 'checkbox') f.setSelectionRange(f.value.length, f.value.length); } }
  // A redraw keeps the week tabs where they were; a new week brings its tab into view.
  const wk = box.querySelector('.bweeks');
  if (board.seen === key) wk.scrollLeft = keep;
  else { board.seen = key; const on = wk.querySelector('.bw.on'); if (on) wk.scrollLeft = Math.max(0, on.offsetLeft - (wk.clientWidth - on.offsetWidth) / 2); }
}

document.addEventListener('click', e => {
  if (!ui.board || !e.target.closest) return;
  const w = e.target.closest('[data-bweek]');
  if (w){ ui.week = w.dataset.bweek; history.pushState(null, '', boardUrl()); renderScores(); return renderScoreboard(); }
  const ty = e.target.closest('[data-bscore]');
  if (ty){
    const x = weekGames(ui.week, ui.admin, true).find(y => y.id === ty.dataset.bscore);
    board.edit = {id:ty.dataset.bscore, A:null, H:null, ot:!!x && x.per === 'fot'};
    renderScoreboard(); const f = $('#bs-' + (ty.dataset.side || 'A')); if (f){ f.focus(); f.select(); }
    return;
  }
  if (e.target.closest('[data-bsave]')) return saveBoardFinal();
  if (e.target.closest('[data-bcancel]')){ board.edit = null; return renderScoreboard(); }
  const a = e.target.closest('[data-bscroll]');
  if (a){ const wk = $('#board .bweeks'); wk.scrollBy({left:+a.dataset.bscroll * wk.clientWidth * .7, behavior:'smooth'}); }
});
document.addEventListener('change', e => {
  if (ui.board && e.target.id === 'railleague'){
    board.rail = e.target.value;
    return renderScoreboard();
  }
  if (!ui.board || (e.target.id !== 'bcls' && e.target.id !== 'blg')) return;
  board[e.target.id === 'bcls' ? 'cls' : 'lg'] = e.target.value;
  if (ST && e.target.id === 'bcls' && board.cls && (boardLeague() || {}).cls !== board.cls) board.lg = '';   // a district of another class
  history.pushState(null, '', boardUrl()); renderScoreboard();
});
// The final typed on a card: both boxes filled, then saved the same way as from a team page.
function saveBoardFinal(){
  const ed = board.edit; if (!ed) return;
  const v = s => parseInt(($('#bs-' + s) || {}).value, 10), A = v('A'), H = v('H');
  if (isNaN(A) || isNaN(H)) return toast('Enter both scores');
  const x = weekGames(ui.week, ui.admin, true).find(y => y.id === ed.id), ot = ($('#bs-ot') || {}).checked;
  board.edit = null;
  saveFinal(x, {A, H}, ot);
  renderScoreboard();
}
// What's typed survives a redraw (the board redraws itself every few seconds while a game is live).
document.addEventListener('input', e => {
  if (!ui.board || !board.edit) return;
  const id = e.target.id || '';
  if (/^bs-[AH]$/.test(id)) board.edit[id.slice(3)] = e.target.value;
  if (id === 'bs-ot') board.edit.ot = e.target.checked;
});
document.addEventListener('keydown', e => {
  if (!ui.board || !board.edit || !/^bs-[AH]$/.test((e.target && e.target.id) || '')) return;
  // Enter or Tab from the visitors' box goes to the home box; Enter there saves.
  const other = $(e.target.id === 'bs-A' ? '#bs-H' : '#bs-A');
  if ((e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey)) && e.target.id === 'bs-A' && other){ e.preventDefault(); other.focus(); other.select(); return; }
  if (e.key === 'Tab' && e.shiftKey && e.target.id === 'bs-H' && other){ e.preventDefault(); other.focus(); other.select(); return; }
  if (e.key === 'Enter'){ e.preventDefault(); saveBoardFinal(); }
  if (e.key === 'Escape'){ board.edit = null; renderScoreboard(); }
});
// Live games' clocks keep moving between updates.
setInterval(() => { if (ui.board && !document.hidden && $('#board .bgame.live')) renderScoreboard(); }, 5000);
/* ================================================================
   The 2026 Butler County schedule (from "2026 FOOTBALL SCHEDULES.xlsx"),
   loaded once on the scorer's devices as scheduled games: quick scores
   at Pregame, dated that week's Friday, on everyone's scoreboard. Each
   has a fixed id and an old timestamp, so loading on a second device
   makes no duplicates, and any later edit or deletion wins.
   A game between two Butler County schools is listed once.
   ================================================================ */
const SCHEDULE_2026 = [   // [week, away, home]
  [1, 'Andover', 'Hutchinson'],
  [1, 'Andover Central', 'Maize'],
  [1, 'Augusta', 'McPherson'],
  [1, 'Humboldt', 'Bluestem'],
  [1, 'Circle', 'Pratt'],
  [1, 'Douglass', 'Conway Springs'],
  [1, 'Wichita Collegiate', 'El Dorado'],
  [1, 'Udall', 'Flinthills'],
  [1, 'Remington', 'Marion'],
  [1, 'Rose Hill', 'Andale'],
  [2, 'Andover', 'Andover Central'],
  [2, 'Independence', 'Augusta'],
  [2, 'Uniontown', 'Bluestem'],
  [2, 'Winfield', 'Circle'],
  [2, 'Medicine Lodge', 'Douglass'],
  [2, 'El Dorado', 'Andale'],
  [2, 'Oxford', 'Flinthills'],
  [2, 'Onaga', 'Remington'],
  [2, 'Clearwater', 'Rose Hill'],
  [3, 'Valley Center', 'Andover'],
  [3, 'Newton', 'Andover Central'],
  [3, 'Circle', 'Augusta'],
  [3, 'Bluestem', 'Cherryvale'],
  [3, 'Douglass', 'Belle Plaine'],
  [3, 'Clearwater', 'El Dorado'],
  [3, 'Flinthills', 'Central Burden'],
  [3, 'Remington', 'Sedgwick'],
  [3, 'Wichita Collegiate', 'Rose Hill'],
  [4, 'Arkansas City', 'Andover'],
  [4, 'Andover Central', 'Maize South'],
  [4, 'Augusta', 'Winfield'],
  [4, 'Bluestem', 'Eureka'],
  [4, 'Circle', 'McPherson'],
  [4, 'Douglass', 'Haven'],
  [4, 'El Dorado', 'Wellington'],
  [4, 'Flinthills', 'Sedan'],
  [4, 'Remington', 'Hillsboro'],
  [4, 'Rose Hill', 'Chanute'],
  [5, 'Eisenhower', 'Andover'],
  [5, 'Goddard', 'Andover Central'],
  [5, 'Rose Hill', 'Augusta'],
  [5, 'Syracuse', 'Bluestem'],
  [5, 'Buhler', 'Circle'],
  [5, 'Garden Plain', 'Douglass'],
  [5, 'McPherson', 'El Dorado'],
  [5, 'Marmaton Valley', 'Flinthills'],
  [5, 'Remington', 'Mission Valley'],
  [6, 'Andover', 'Goddard'],
  [6, 'Andover Central', 'Arkansas City'],
  [6, 'Augusta', 'Abilene'],
  [6, 'Sedgwick', 'Bluestem'],
  [6, 'Circle', 'El Dorado'],
  [6, 'Douglass', 'Halstead'],
  [6, 'Flinthills', 'St. Paul'],
  [6, 'Inman', 'Remington'],
  [6, 'Winfield', 'Rose Hill'],
  [7, 'Andover', 'Newton'],
  [7, 'Andover Central', 'Salina Central'],
  [7, 'Mulvane', 'Augusta'],
  [7, 'Bluestem', 'Belle Plaine'],
  [7, 'Abilene', 'Circle'],
  [7, 'Lakin', 'Douglass'],
  [7, 'El Dorado', 'Rose Hill'],
  [7, 'Flinthills', 'Colony-Crest'],
  [7, 'Remington', 'Moundridge'],
  [8, 'Salina Central', 'Andover'],
  [8, 'Eisenhower', 'Andover Central'],
  [8, 'Augusta', 'Buhler'],
  [8, 'Bluestem', 'Conway Springs'],
  [8, 'Mulvane', 'Circle'],
  [8, 'Marion', 'Douglass'],
  [8, 'El Dorado', 'Independence'],
  [8, 'Madison', 'Flinthills'],
  [8, 'Hutchinson Trinity', 'Remington'],
  [8, 'Rose Hill', 'Wellington']
];
const SCHED_STAMP = Date.UTC(2026, 8, 14);
function seedSchedule(){
  if (ST) return;
  const lib = qsLib(); let added = false;
  const team = name => { const t = findTeam(name); return {name, abbr:(t && t.abbr) || shortName(name), color:(t && t.color) || '#4A4B4D'}; };
  SCHEDULE_2026.forEach(([w, A, H]) => {
    const id = `sch26-w${w}-${teamKey(A)}-${teamKey(H)}`;
    if (lib[id]) return;
    const fri = week1(2026); fri.setDate(fri.getDate() + 3 + (w - 1) * 7);
    lib[id] = {id, kind:'score', sched:true, created:SCHED_STAMP, updated:SCHED_STAMP, date:ymd(fri),
      teams:{A:team(A), H:team(H)}, A:0, H:0, per:'pre', clk:''};
    added = true;
  });
  if (added) persist();
}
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
/* ================================================================
   BUCO Stats (?stats, or ?stats=rushing etc.): season stats for the
   Butler County schools, laid out like ESPN's stats pages, from every
   game that's been statted, live or entered from a box score. Quick
   scores have no stats, so they aren't counted. Built from the shared
   games, like the scoreboard, so everyone sees the same page.
   No defense: tackles and sacks are never complete (box scores don't
   carry them). Nor first downs, third downs, penalties or fumbles,
   which only live-statted games have.
   ================================================================ */
// State Stats (?statestats) is this same page for every school in the state, next to the State Scoreboard.
const STATE_STATS = new URLSearchParams(location.search).has('statestats');
const COUNTY_PAGE = new URLSearchParams(location.search).has('stats') || STATE_STATS || AV_STATS || LG_STATS;
const COUNTY = ST ? [] : ['Andover', 'Andover Central', 'Augusta', 'Bluestem', 'Circle', 'Douglass', 'El Dorado', 'Flinthills', 'Remington', 'Rose Hill'];
const COUNTY_ALIASES = {Bluestem:['Leon-Bluestem'], Circle:['Towanda-Circle'], Remington:['Whitewater-Remington']};
// Which schools this page covers: Butler County, the AVCTL, a league (State › Leagues), or (State Stats) whoever
// turns up in the games.
// The AVCTL site's pages (its home's leaders too) are always the league's.
const GROUP = AV_STATS || SITE_AV ? AVCTL : LG_STATS ? LG.teams : COUNTY;
const GROUP_ALIASES = AV_STATS || SITE_AV ? AVCTL_ALIASES : LG_STATS ? {} : COUNTY_ALIASES;
const groupOf = name => LG_STATS ? lgOf(name)
  : GROUP.find(c => [c, ...(GROUP_ALIASES[c] || [])].some(a => logoSlug(a) === logoSlug(name))) || null;
const countyOf = name => COUNTY.find(c => [c, ...(COUNTY_ALIASES[c] || [])].some(a => logoSlug(a) === logoSlug(name))) || null;
// Whole-state numbers: State Stats, and a state's own front page.
const ALL_STATE = STATE_STATS || (!!ST && !LG_STATS);
const groupName = () => AV_STATS ? 'AVCTL' : LG_STATS ? LG.name : ST ? ST_LABEL : STATE_STATS ? 'State' : 'BUCO';
const C_VIEWS = ['passing', 'rushing', 'receiving', 'scoring', 'kicking', 'team'];
const county = {games:null, err:'', team:'all', season:new Date().getFullYear(), view:'passing', sort:{}, part:'team', cls:'', size:''};
// Team Stats comes in three parts, like the player pages' Passing / Rushing / Receiving: Team, Offense, Defense
// (Chuck, 2026-11-02: "there are too many teams to just scroll to the bottom").
const C_PARTS = [['team', 'Team'], ['offense', 'Offense'], ['defense', 'Defense']];
// The page's address: the view, and the part and class when they aren't the default.
const cAddr = () => `?${LG_STATS ? `league=${LG.slug}&lgstats` : AV_STATS ? 'avstats' : STATE_STATS ? 'statestats' : 'stats'}=${county.view}`
  + (county.view === 'team' && county.part !== 'team' ? `&part=${county.part}` : '') + (county.size ? `&size=${county.size}` : '')
  + (STATE_STATS && county.cls ? `&class=${encodeURIComponent(county.cls)}` : '');
// 11-Man, 8-Man or 6-Man only (Chuck, 2026-11-02), then State Stats one class at a time. A school we have no
// class for shows only under All.
const C_SIZES = [['', 'All'], ['11', '11-Man'], ['8', '8-Man'], ['6', '6-Man']].filter(([k]) => !ST || !k || ST.classes.some(c => String(c[2]) === k));
const sizeOfCls = c => ST ? String((ST.classes.find(x => x[1] === c) || [])[2] || '') || null : /^[1-6]A$/.test(c || '') ? '11' : /^8-Man/.test(c || '') ? '8' : /^6-Man/.test(c || '') ? '6' : null;
const inCls = name => (!county.size || sizeOfCls(boardClassOf(name)) === county.size)
  && (!STATE_STATS || !county.cls || boardClassOf(name) === county.cls);
// The toggle shows where the page has both kinds of schools: always statewide, and a county or league only if so.
const hasSizes = list => STATE_STATS || new Set(list.map(n => sizeOfCls(boardClassOf(n))).filter(Boolean)).size > 1;

async function startCounty(){
  ui.viewer = true; ui.county = true; document.body.classList.add('viewer', 'bpage');
  $('#board').hidden = false;
  document.title = `${groupName()} Stats · ${SITE_TITLE}`;
  const want = new URLSearchParams(location.search).get(AV_STATS ? 'avstats' : LG_STATS ? 'lgstats' : STATE_STATS ? 'statestats' : 'stats');
  if (C_VIEWS.includes(want)) county.view = want;
  // &team=<school>, from a team's page: that team's stats (statewide, any school).
  const pickTeam = new URLSearchParams(location.search).get('team');
  if (GROUP.includes(pickTeam) || (STATE_STATS && pickTeam)) county.team = pickTeam;
  const pickSeason = +new URLSearchParams(location.search).get('season');   // &season=2025
  if (pickSeason) county.season = pickSeason;
  const qp = new URLSearchParams(location.search), part = qp.get('part'), cls = qp.get('class');
  if (C_PARTS.some(([k]) => k === part)) county.part = part;
  if (C_SIZES.some(([k]) => k && k === qp.get('size'))) county.size = qp.get('size');
  if (STATE_STATS && BOARD_CLASSES.includes(cls) && (!county.size || sizeOfCls(cls) === county.size)) county.cls = cls;
  loadLogos(); loadStatsFile(); renderCounty();
  try {
    // The admin's own devices (the Game Tracker marks them at sign-in) sign in here too, to set the minimums.
    let admin = false; try { admin = localStorage.getItem('pressbox.admin') === '1'; } catch (e) {}
    const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-`;
    const [appM, fsM, authM] = await Promise.all(['app', 'firestore', ...(admin ? ['auth'] : [])].map(m => import(base + m + '.js')));
    const app = appM.initializeApp(firebaseConfig);
    if (authM) authM.onAuthStateChanged(await authFor(authM, app), u => { ui.admin = !!u && u.uid === ADMIN_UID; renderCounty(); });
    const fsdb = fsM.getFirestore(app);
    scoresReady({fsM, fsdb});   // the week's scores strip, above the menu bar
    watchStatMins({fsM, fsdb});
    loadStats({fsM, fsdb});
  } catch (e) { county.err = 'Can’t reach the stats. Check your connection and reload.'; renderCounty(); }
}

// The season's numbers feed three pages: the stats pages, a pregame page, and the scoreboard, where a game
// that hasn't kicked off shows each team's season leaders where a played game shows its own.
function statsArrived(){ if (typeof g !== 'undefined' && g && g.box && typeof refresh === 'function' && !ui.board) refresh(); renderCounty(); renderAvHome(); if (ui.home) renderHome(); if (ui.player) renderPlayer(); if (ui.preview) renderPreview(); if (ui.board) renderScoreboard(); }
// A game as the stats file carries it: the numbers already added up, and just enough around them to be
// filtered by week and team.
const statsGame = e => ({id:e.id, date:e.date || '', wk:e.wk, updated:e.updated || 0, opp:e.opp,
  teams:{A:{name:e.numbers.A.name}, H:{name:e.numbers.H.name}}, numbers:e.numbers});

// The season's numbers come from stats.json — worked out once instead of in every visitor's browser — and
// anything saved since that file was written comes live on top, so a box score pasted a minute ago is in.
// The file is asked for the moment a page starts (loadStatsFile), not after the database library has loaded:
// that library takes a second or more on a phone, and the file needs nothing from it.
let statsFile = null;
function loadStatsFile(){
  loadRosterNames();
  return statsFile || (statsFile = dataFetch(DATA + '/stats.json', {cache:'no-cache'})
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(d => {
      if (!d || !Array.isArray(d.games) || !d.games.length) throw new Error('empty');
      if (!county.games) county.games = d.games.map(statsGame);   // live copies that beat the file stay
      county.err = ''; statsArrived(); return d.built || 0;
    })
    .catch(() => 0));      // no file: ask for every game, the way this used to work
}
// A finished game's numbers from the stats file, by id: the board draws its line score and leaders from these
// before the database answers.
function fileNumbers(id){
  const x = (county.games || []).find(y => y.id === id);
  return x && x.numbers ? x.numbers : null;
}
async function loadStats(api){
  const {fsM, fsdb} = api;
  const built = await loadStatsFile();
  const col = fsM.collection(fsdb, 'pressbox'), pub = fsM.where('public', '==', true);
  listenStats(fsM, built ? fsM.query(col, pub, fsM.where('updated', '>', built)) : fsM.query(col, pub, ...stOnly(fsM)), () => {
    // Refused (the public + updated index isn't there yet): read every game instead, so nothing is stale.
    console.warn('Press Row Live: catch-up query refused, reading every game instead.');
    listenStats(fsM, fsM.query(col, pub, ...stOnly(fsM)), null);
  });
}
function listenStats(fsM, q, onRefused){
  fsM.onSnapshot(q, snap => {
    const by = new Map((county.games || []).map(x => [x.id, x]));
    snap.docChanges().forEach(ch => {
      if (ch.type === 'removed') return;
      const d = ch.doc, v = d.data(); if (!v || v.public !== true || otherSt(v)) return;
      if (v.deleted || v.kind === 'score' || !v.json){ by.delete(d.id); return; }
      try { const x = JSON.parse(v.json); if (x.teams && ((x.plays && x.plays.length) || x.box)) by.set(d.id, Object.assign(x, {id:d.id})); } catch (e) {}
    });
    county.games = [...by.values()]; county.err = ''; calmly('stats', statsArrived, 4000);
  }, e => {
    if (onRefused) return onRefused(e);
    if (!county.games){ county.err = 'Can’t load the stats right now. Reload to try again.'; renderCounty(); }
  });
}

/* ---------- short names ---------- */
// The full names on each school's shared rosters: rosters.json, written by the nightly rebuild, plus any roster
// this page already has from the database (team and player pages watch them).
const rosterBook = {map:null, busy:false};
function loadRosterNames(){
  if (rosterBook.map || rosterBook.busy || typeof fetch !== 'function') return;
  rosterBook.busy = true;
  dataFetch(DATA + '/rosters.json', {cache:'no-cache'}).then(r => r.ok ? r.json() : null)
    .then(d => { rosterBook.map = new Map(Object.entries((d && d.schools) || {})); statsArrived(); })
    .catch(() => { rosterBook.map = new Map(); });
}
function rosterNamesOf(team){
  const k = canonSchool(team), out = [];
  (rosterBook.map || new Map()).forEach((names, school) => { if (canonSchool(school) === k) out.push(...names); });
  ((typeof sharedRosters !== 'undefined' && sharedRosters.list) || []).slice().sort((a, b) => (b.owner === ADMIN_UID) - (a.owner === ADMIN_UID)).forEach(r => {
    if (canonSchool(r.name) === k) Object.values(r.roster || {}).forEach(v => { const n = playerName(v); if (n) out.push(n); });
  });
  return out;
}
// A nickname on a roster, in quotes or brackets: A’Keem "King" Anderson. The full name ("A’Keem Anderson"), the nickname
// with the last name ("King Anderson") and the two together are one player (Chuck, 2026-10-07).
const nickParts = n => { const m = String(n || '').trim().match(/^(\S+)\s+["“”'‘’(]([^"“”‘’()]+)["“”'‘’)]\s+(.+)$/);
  return m ? {first:m[1], nick:m[2].trim(), last:m[3], plain:`${m[1]} ${m[3]}`, short:`${m[2].trim()} ${m[3]}`} : null; };
// Names compared the way people type them: any apostrophe is an apostrophe, case and spacing don't matter.
const nameKey = n => String(n || '').replace(/[’‘`´]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
// Every way a team's roster names a player with a nickname, pointing at the roster's own spelling. Kept per team and
// rebuilt only when the rosters change: it's asked for once per stat line.
const nickCache = {map:undefined, list:undefined, by:new Map()};
function nickBook(team){
  // Built again whenever either source is replaced: the file arriving, or a roster saved (a new list each time).
  const list = typeof sharedRosters !== 'undefined' ? sharedRosters.list : null;
  if (nickCache.map !== rosterBook.map || nickCache.list !== list){ nickCache.map = rosterBook.map; nickCache.list = list; nickCache.by = new Map(); }
  const k = canonSchool(team);
  if (!nickCache.by.has(k)){
    const book = new Map();
    // Any roster name, however its apostrophes were typed; and a nicknamed one by each of its forms.
    const list = [...new Set(rosterNamesOf(team).filter(f => isFullName(f)))];
    list.forEach(f => { book.set(nameKey(f), f); const n = nickParts(f); if (n) [n.plain, n.short].forEach(v => book.set(nameKey(v), f)); });
    book.list = list;   // the roster names in order, the admin's first
    nickCache.by.set(k, book);
  }
  return nickCache.by.get(k);
}
// A name one letter off a roster name on the same team is that player, under the roster's spelling — the rosters are
// copied from the schools (Chuck, 2026-10-08): Konor → Konnor Bretthauer, Izreal → Izrael Telles, Caluido → Caludio
// Mussback. One letter missing, extra or wrong, or two side by side swapped. A name that is itself on the roster is
// never moved, so two players whose names are a letter apart stay two.
function oneLetterOff(a, b){
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length){
    if (a.slice(i + 1) === b.slice(i + 1)) return true;                                         // one wrong
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);         // two swapped
  }
  const [lo, sh] = a.length > b.length ? [a, b] : [b, a];
  return lo.slice(i + 1) === sh.slice(i);                                                        // one missing
}
function rosterSpelling(team, nm, played){
  const roster = nickBook(team).list || [], k = nameKey(nm);
  if (roster.some(r => nameKey(r) === k)) return nm;
  const near = key => roster.filter(r => { const n = nickParts(r); return [r, n && n.plain].some(f => f && nameKey(f).length >= 8 && oneLetterOff(nameKey(f), key)); });
  const one = near(k); if (one.length === 1) return one[0];
  if (one.length) return nm;
  // Or two steps, a letter at a time, through another spelling seen this season: "Ja'Myais Galdwell" → "Ja'Myais
  // Caldwell" → the roster's Ja'Myias Caldwell. Never through a name that is itself on the roster.
  const via = new Set();
  (played || []).forEach(p => { const pk = nameKey(p); if (pk.length >= 8 && oneLetterOff(pk, k) && !roster.some(r => nameKey(r) === pk)) near(pk).forEach(r => via.add(r)); });
  return via.size === 1 ? [...via][0] : nm;
}
// First names that are the same name (Chuck, 2026-10-07: "a William Quinn and a Will Quinn"): one the start of the
// other ("Will", "William"; "Max", "Maximus"; "Gio", "Giovanny"), or a nickname that isn't ("Charlie", "Charles").
const FIRST_NICKS = {charlie:['charles'], chuck:['charles'], bill:['william'], billy:['william'], bob:['robert'], bobby:['robert'],
  robbie:['robert'], mike:['michael'], mikey:['michael'], jimmy:['james'], jamie:['james'], tony:['anthony'], drew:['andrew'],
  jake:['jacob'], gabe:['gabriel'], zeke:['ezekiel'], nate:['nathan', 'nathaniel'], danny:['daniel'], johnny:['john', 'jonathan'],
  joe:['joseph'], joey:['joseph'], tommy:['thomas'], timmy:['timothy'], ricky:['richard'], rick:['richard'], steve:['steven', 'stephen'],
  dave:['david'], davey:['david'], teddy:['theodore', 'edward'], hank:['henry'], harry:['henry', 'harold'], jerry:['gerald', 'jerome'],
  larry:['lawrence'], ronnie:['ronald'], pete:['peter'], xander:['alexander'], zack:['zachary'], manny:['emmanuel', 'manuel']};
function sameFirst(a, b){
  if (!a || !b || a === b) return false;
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  return (s.length >= 3 && l.startsWith(s)) || (FIRST_NICKS[s] || []).includes(l) || (FIRST_NICKS[l] || []).includes(s);
}
// A full name and the other spellings of it on the same team: the roster's own (the admin's first), or else the
// longest first name. Left alone when the short name could be two different people (Chris: Christopher, Christian).
function sameNameAs(team, nm, played){
  const split = f => { const n = nickParts(f), w = (n ? n.plain : f).split(/\s+/); return {first:nameKey(w[0]), last:nameKey(w.slice(1).join(' '))}; };
  const me = split(nm), roster = nickBook(team).list || [], seen = new Map();
  [...roster, ...(played || [])].forEach(f => { if (isFullName(f) && !seen.has(nameKey(f))) seen.set(nameKey(f), f); });
  const group = [...seen.values()].filter(f => { const o = split(f); return o.last === me.last && sameFirst(o.first, me.first); });
  if (!group.length) return nm;
  const firsts = [...new Set(group.map(f => split(f).first).filter(f => f.length > me.first.length))];
  if (firsts.length > 1 && firsts.some((a, i) => firsts.some((b, j) => i !== j && !sameFirst(a, b)))) return nm;
  const all = [nm, ...group];
  return roster.find(r => all.some(f => nameKey(f) === nameKey(r))) || all.sort((a, b) => split(b).first.length - split(a).first.length)[0];
}
// "J." or "J" in front of a last name is an initial, not a first name.
const isInitial = w => /^[a-z]\.?$/i.test(w);
const isFullName = n => { const w = String(n).trim().split(/\s+/); return w.length > 1 && !isInitial(w[0]) && !String(n).startsWith('#'); };
// Who has touched the ball this season, team by team: the full names with numbers in these games.
function playedNames(games){
  const by = new Map();
  games.forEach(x => {
    const n = gameNumbers(x); if (!n) return;
    ['A', 'H'].forEach(s => {
      const k = canonSchool(n[s].name); if (!by.has(k)) by.set(k, new Set());
      (n[s].pl || []).forEach(p => { const nm = playerName(p.name); if (isFullName(nm)) by.get(k).add(nm); });
    });
  });
  return by;
}
// A name a box score gave short — "Smith", "J. Smith" — as the one player on that team it can be (Chuck, 2026-10-01).
// The candidates are the team's roster and the full names with numbers this season; the last name has to match,
// and the first initial too when one is given. Only one fits: him. Several fit: the one who has touched the ball,
// if only one of them has. Otherwise the name stays as written, and a first name or an initial settles it.
function fullNameOf(team, raw, played){
  const nm = playerName(raw).trim(), w = nm.split(/\s+/);
  if (!nm || nm.startsWith('#')) return nm;
  const nick = nickBook(team).get(nameKey(nm));   // "King Anderson" is A’Keem "King" Anderson
  if (isFullName(nm)) return sameNameAs(team, nick || rosterSpelling(team, nm, played), played);   // and "William Quinn" is Will Quinn
  const init = w.length > 1 ? w[0][0].toLowerCase() : '', last = (w.length > 1 ? w.slice(1) : w).join(' ').toLowerCase();
  const pool = new Map();
  [...rosterNamesOf(team), ...(played || [])].forEach(f => { if (isFullName(f) && !pool.has(f.toLowerCase())) pool.set(f.toLowerCase(), f); });
  const fits = [...pool.values()].filter(f => { const n = nickParts(f), p = (n ? n.plain : f).split(/\s+/);
    return nameKey(p.slice(1).join(' ')) === nameKey(last) && (!init || p[0][0].toLowerCase() === init || (n && n.nick[0].toLowerCase() === init)); });
  if (nick) return nick;
  if (fits.length === 1) return fits[0];
  const touched = fits.filter(f => played && [...played].some(q => q.toLowerCase() === f.toLowerCase()));
  return touched.length === 1 ? touched[0] : nm;
}

/* ---------- the numbers ---------- */
const seasonOf = x => fromYmd(gameWeek(x)).getFullYear();
function countySeasons(){
  const ys = new Set([new Date().getFullYear(), ...(ST || STATE_STATS || AV_STATS || LG_STATS ? [] : [2025])]);   // 2025: Butler County's season leaderboard (25-stats2025.js)
  (county.games || []).forEach(x => ys.add(seasonOf(x)));
  return [...ys].sort((a, b) => b - a);
}
// The season's statted games, one per matchup a week: a game entered twice counts once, the newest copy.
function countyGames(){
  const season = new Set(seasonKeys(county.season)), pick = {};
  (county.games || []).forEach(x => {
    if (!season.has(gameWeek(x)) || isHidden(x)) return;   // nor any the admin has hidden
    const k = gameWeek(x) + '|' + [x.teams.A.name, x.teams.H.name].map(canonSchool).sort().join('|');
    if (!pick[k] || (x.updated || 0) > (pick[k].updated || 0)) pick[k] = x;
  });
  return Object.values(pick);
}
const T_KEYS = ['rushN', 'rushY', 'passC', 'passA', 'passY', 'passTD', 'passInt'];
// What the stats pages need from one game: the score, the quarters, each team's totals and each player's line.
// A game read from the site's own stats file arrives in this shape already (x.numbers); anything else is worked
// out from its plays or its box score, once.
function gameNumbers(x){
  if (x.numbers) return x.numbers;
  let r; try { r = replay(x); } catch (e) { return null; }
  const st = r.st;
  const side = s => ({
    name:x.teams[s].name, score:st.score[s], lines:st.lines[s],
    team:Object.fromEntries(T_KEYS.map(k => [k, +r.S.team[s][k] || 0])),
    pl:Object.values(r.S.pl[s]).filter(p => p.n !== 'team').map(p => {
      // A statted game keys players by number (named from its roster); a box score keys them by name.
      const name = /^\d+$/.test(p.n) ? playerName(rosterGet(x.teams[s].roster, p.n, s)) || playerName(fillName(x.teams[s].name, p.n, s)) || `#${p.n}` : playerName(p.n);
      // Return touchdowns: a box score's own count, or a statted game's touchdowns that weren't runs or catches.
      const ret = (+p.rettd || 0) + Math.max(0, (+p.tds || 0) - (+p.rtd || 0) - (+p.retd || 0));
      const row = {name};
      C_KEYS.forEach(k => { const v = k === 'ret' ? ret : k === 'two' ? +p.two || 0 : +p[k] || 0; if (v) row[k] = v; });
      return row;
    }).filter(row => C_KEYS.some(k => row[k]))
  });
  return {fin:!!st.final, q:st.q, A:side('A'), H:side('H')};
}
const C_KEYS = ['pc', 'pa', 'py', 'ptd', 'pint', 'ru', 'ry', 'rtd', 're', 'rey', 'retd', 'ret', 'two', 'fgm', 'fga', 'xpm', 'xpa', 'kadj', 'cadj'];
// A school from another state carries its state in its name: "Rockhurst (Mo.)", "Dalhart (TX)", "Holyoke (Colo.)".
// State Stats is Kansas schools only (Chuck, 2026-11-02).
// The states by name, since a Kansas school can carry a county the same way: "Southeast (Cherokee)".
const outOfState = n => /\((?:Mo|Okla|Neb|Colo|Tex|Texas|Ark|Iowa|Ill|Wyo|N\.? ?M|N\.? ?D|S\.? ?D|MO|OK|NE|CO|TX|AR|IA|NM)\.?\)\s*$/.test(String(n || ''));
function countyStats(games){
  // Each team's own offense and, from the other side of the same games, what opponents did against it ('o' keys).
  const blank = c => Object.assign({name:c, gp:0, w:0, l:0, t:0, pf:0, pa:0, qf:[0, 0, 0, 0, 0], qa:[0, 0, 0, 0, 0], ot:false},
    zeros(T_KEYS), zeros(T_KEYS.map(k => 'o' + k)));
  const teams = Object.fromEntries((ALL_STATE ? [] : GROUP).map(c => [c, blank(c)])), players = {};
  // Whose side counts: in Butler County only its ten schools, by their proper names; statewide every school, one row
  // each however its name was typed (the first spelling seen names the row).
  const names = {}, sideOf = n => ALL_STATE ? (outOfState(n) ? null : names[canonSchool(n)] || (names[canonSchool(n)] = n)) : groupOf(n);
  const played = playedNames(games);
  for (const x of games){
    const g = gameNumbers(x); if (!g) continue;
    ['A', 'H'].forEach(s => {
      const c = sideOf(g[s].name); if (!c) return;
      const o = other(s), T = teams[c] || (teams[c] = blank(c)), S = g[s].team, O = g[o].team;
      T.gp++; T.pf += g[s].score; T.pa += g[o].score;
      T_KEYS.forEach(k => { T[k] += +S[k] || 0; T['o' + k] += +O[k] || 0; });
      // Four quarters of their own; every overtime a game went to adds into the one OT column.
      const mine = g[s].lines || [], theirs = g[o].lines || [];
      for (let i = 0; i < Math.max(5, mine.length); i++){
        const j = Math.min(i, 4);
        T.qf[j] += +mine[i] || 0; T.qa[j] += +theirs[i] || 0;
      }
      if (g.q > 4 || mine[4] || theirs[4]) T.ot = true;
      if (g.fin) T[g[s].score > g[o].score ? 'w' : g[s].score < g[o].score ? 'l' : 't']++;
      g[s].pl.forEach(row => {
        if (!C_KEYS.some(k => +row[k])) return;
        // A number the game had no name for (baked into the stats file as "#8"): the school's saved roster may know it.
        // A class that rode along with the name ("Cole Brandt SR") is dropped here too.
        // A name given short ("Smith", "J. Smith") becomes the one player it can be (fullNameOf).
        const nmr = /^#\d+$/.test(row.name) && playerName(fillName(g[s].name, row.name.slice(1), s)) || fullNameOf(g[s].name, row.name, played.get(canonSchool(g[s].name)));
        const key = `${c}|${nmr.toLowerCase()}`;
        const P = players[key] || (players[key] = Object.assign({name:nmr, team:c, gp:0}, zeros(C_KEYS)));
        P.gp++; C_KEYS.forEach(k => { P[k] += +row[k] || 0; });
      });
    });
  }
  // One player spelled two ways in different box scores ("Kirchhoff-Jones", "Kirchoff-Jones"): same team, same first
  // name, last names one letter apart. The one with more games keeps the spelling.
  const oneOff = (a, b) => {
    if (a === b || Math.abs(a.length - b.length) > 1) return a === b;
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    return a.slice(i + (a.length >= b.length ? 1 : 0)) === b.slice(i + (b.length >= a.length ? 1 : 0));
  };
  const split = n => { const p = n.toLowerCase().split(/\s+/); return [p[0], p.slice(1).join(' ')]; };
  // Compared within each team only (a match is always the same team): every player against every other statewide was
  // most of a 0.6-second redraw, and failed the nightly site check on slower days (2026-11-27).
  const byTeam = new Map();
  Object.entries(players).forEach(e => { const t = e[1].team; if (!byTeam.has(t)) byTeam.set(t, []); byTeam.get(t).push(e); });
  byTeam.forEach(list => list.forEach(([k1, P]) => list.forEach(([k2, Q]) => {
    if (k1 === k2 || !players[k1] || !players[k2] || P.team !== Q.team || !P.name.includes(' ') || !Q.name.includes(' ')) return;
    const [f1, l1] = split(P.name), [f2, l2] = split(Q.name);
    if (f1 !== f2 || l1 === l2 || Math.min(l1.length, l2.length) < 5 || !oneOff(l1, l2)) return;
    const [keep, drop, dk] = P.gp >= Q.gp ? [P, Q, k2] : [Q, P, k1];
    keep.gp += drop.gp; C_KEYS.forEach(n => { keep[n] += drop[n]; }); delete players[dk];
  })));
  return {teams:Object.values(teams), players:Object.values(players)};
}
// 2025: players' season totals from the leaderboard, with no games behind them; each team's offense is its players
// added up. Games played aren't known, so gp stays blank (per-game columns show a dash).
function countyStats2025(){
  const players = STATS_2025.map(r => Object.assign({gp:undefined, ret:0, two:0, fgm:0, fga:0, xpm:0, xpa:0}, r));
  const teams = COUNTY.map(c => {
    const T = Object.assign({name:c, gp:undefined, w:0, l:0, t:0, pf:0, pa:0, qf:[0, 0, 0, 0, 0], qa:[0, 0, 0, 0, 0], ot:false},
      zeros(T_KEYS), zeros(T_KEYS.map(k => 'o' + k)));
    players.filter(p => p.team === c).forEach(p => {
      T.rushN += p.ru; T.rushY += p.ry; T.passC += p.pc; T.passA += p.pa; T.passY += p.py; T.passTD += p.ptd; T.passInt += p.pint;
    });
    return T;
  });
  return {teams, players};
}

/* ---------- views. A column is [heading, value to sort by (null: none), decimals, text to show instead] ---------- */
const num = v => v == null || Number.isNaN(v) ? null : v;
const per = (a, b) => b ? a / b : null;
const tdAll = p => p.rtd + p.retd + p.ret;
// kadj and cadj carry what 6-man kicks and tries are worth beyond the 11-man count (3-engine.js).
const ptsOf = p => 6 * tdAll(p) + 3 * p.fgm + p.xpm + 2 * p.two + (+p.kadj || 0) + (+p.cadj || 0);
// Passer rating, the NFL formula: four parts, each held between 0 and 2.375, so it runs 0 to 158.3.
const rating = p => {
  if (!p.pa) return null;
  const part = v => Math.max(0, Math.min(2.375, v));
  return (part((p.pc / p.pa - 0.3) * 5) + part((p.py / p.pa - 3) * 0.25) + part(p.ptd / p.pa * 20) + part(2.375 - p.pint / p.pa * 25)) / 6 * 100;
};
const P_VIEWS = {
  passing:{label:'Passing', keep:p => p.pa > 0, def:3, qual:p => p.pa, unit:'pass attempts', rate:['CMP%', 'AVG', 'RTG'], cols:[['CMP', p => p.pc], ['ATT', p => p.pa], ['CMP%', p => per(100 * p.pc, p.pa), 1], ['YDS', p => p.py],
    ['AVG', p => per(p.py, p.pa), 1], ['TD', p => p.ptd], ['INT', p => p.pint], ['RTG', rating, 1]]},
  rushing:{label:'Rushing', keep:p => p.ru > 0, def:1, qual:p => p.ru, unit:'carries', rate:['AVG'], cols:[['ATT', p => p.ru], ['YDS', p => p.ry], ['AVG', p => per(p.ry, p.ru), 1], ['TD', p => p.rtd]]},
  receiving:{label:'Receiving', keep:p => p.re > 0 || p.rey !== 0, def:1, qual:p => p.re, unit:'catches', rate:['AVG'], cols:[['REC', p => p.re], ['YDS', p => p.rey], ['AVG', p => per(p.rey, p.re), 1], ['TD', p => p.retd]]},
  scoring:{label:'Scoring', keep:p => ptsOf(p) > 0, def:7, groups:[['TOUCHDOWNS', 4], ['SCORING', 5]], cols:[['RUSH', p => p.rtd], ['REC', p => p.retd], ['RET', p => p.ret], ['TD', tdAll],
    ['FG', p => p.fgm], ['XP', p => p.xpm], ['2PT', p => p.two], ['PTS', ptsOf], ['PTS/G', p => per(ptsOf(p), p.gp), 1]]},
  kicking:{label:'Kicking', keep:p => p.fga > 0 || p.xpa > 0, def:6, qual:p => p.fga, unit:'field goal tries', rate:['FG%'], cols:[['FGM', p => p.fgm], ['FGA', p => p.fga], ['FG%', p => per(100 * p.fgm, p.fga), 1],
    ['XPM', p => p.xpm], ['XPA', p => p.xpa], ['XP%', p => per(100 * p.xpm, p.xpa), 1], ['PTS', p => 3 * p.fgm + p.xpm]]}};
// 2025's Scoring: the leaderboard has rushing and receiving touchdowns, no kicks or two-point tries.
const SCORING_25 = {label:'Scoring', keep:p => p.rtd + p.retd > 0, def:2, groups:[['TOUCHDOWNS', 3]],
  cols:[['RUSH', p => p.rtd], ['REC', p => p.retd], ['TD', p => p.rtd + p.retd]]};
const C_TABS = [['offense', 'Offense', 'passing'], ['scoring', 'Scoring', 'scoring'], ['special', 'Special Teams', 'kicking'], ['team', 'Team Stats', 'team']];
const tabOf = v => ({passing:'offense', rushing:'offense', receiving:'offense', scoring:'scoring', kicking:'special', team:'team'})[v];
const signed = v => `${v > 0 ? '+' : ''}${v.toFixed(1)}`;
const T_COLS = [['GP', t => t.gp], ['W-L', t => t.gp ? (t.w + t.t / 2) / t.gp + t.w / 1000 : null, 0, t => `${t.w}-${t.l}${t.t ? `-${t.t}` : ''}`],
  ['PF', t => t.pf], ['PA', t => t.pa], ['PF/G', t => per(t.pf, t.gp), 1], ['PA/G', t => per(t.pa, t.gp), 1],
  ['MARGIN/G', t => per(t.pf - t.pa, t.gp), 1, t => signed((t.pf - t.pa) / t.gp)]];
// The same columns for a team's own offense (p '') and for what its opponents did against it (p 'o').
function yardCols(p){
  const k = (t, n) => t[p + n], ry = t => k(t, 'rushY'), py = t => k(t, 'passY'), plays = t => k(t, 'rushN') + k(t, 'passA');
  return [['RUSH', t => k(t, 'rushN')], ['RUSH YDS', ry], ['RUSH/G', t => per(ry(t), t.gp), 1], ['YDS/CAR', t => per(ry(t), k(t, 'rushN')), 1],
    ['C/ATT', t => k(t, 'passC'), 0, t => `${k(t, 'passC')}/${k(t, 'passA')}`], ['PASS YDS', py], ['PASS/G', t => per(py(t), t.gp), 1], ['PASS TD', t => k(t, 'passTD')],
    [p ? 'INT MADE' : 'INT', t => k(t, 'passInt')], ['TOTAL YDS', t => ry(t) + py(t)], ['YDS/G', t => per(ry(t) + py(t), t.gp), 1], ['YDS/PLAY', t => per(ry(t) + py(t), plays(t)), 1]];
}
// Points for and against each quarter ("21-7"), sorted by the margin; halves after, and OT once there's been one.
function quarterCols(ot){
  const q = (t, i) => [i.reduce((a, n) => a + t.qf[n], 0), i.reduce((a, n) => a + t.qa[n], 0)];
  const col = (label, ...i) => [label, t => { const [f, a] = q(t, i); return f - a; }, 0, t => q(t, i).join('-')];
  return [col('1ST', 0), col('2ND', 1), col('3RD', 2), col('4TH', 3), ...(ot ? [col('OT', 4)] : []), col('1ST HALF', 0, 1), col('2ND HALF', 2, 3)];
}

/* ---------- minimums to rank in a rate (passer rating, yards per carry…), kept by the admin ---------- */
// One shared setting, like the hidden games: only the admin's account can change it, and anyone can read it.
// {passing:25} means a passer needs 25 attempts to be ranked when the table is sorted by RTG, CMP% or AVG.
// Totals (yards, touchdowns) rank everyone, the way ESPN does it.
const MINS_DOC = 'stat-minimums' + stTag;
const statMins = {map:{}, api:null, unsub:null};
const statMin = view => Math.max(0, +statMins.map[view] || 0);
function watchStatMins(api){
  statMins.api = api;
  if (statMins.unsub) return;
  const {fsM, fsdb} = api;
  // Until the first minimum is saved there is no document, and reading it is refused: then there are none.
  statMins.unsub = fsM.onSnapshot(fsM.doc(fsdb, 'pressbox', MINS_DOC), snap => {
    const d = snap.exists() ? snap.data() : null;
    let map = {}; if (d && d.owner === ADMIN_UID && !d.deleted){ try { map = JSON.parse(d.json).views || {}; } catch (e) {} }
    statMins.map = map; if (ui.county) renderCounty();
  }, () => { statMins.unsub = null; });
}
async function saveStatMin(view, val){
  if (!ui.admin || !statMins.api) return toast('Sign in on the Game Tracker to set minimums');
  const n = Math.floor(+val);
  if (!(n >= 0) || n > 999) return toast('Type a number, or 0 for no minimum');
  const map = Object.assign({}, statMins.map);
  if (n) map[view] = n; else delete map[view];
  const {fsM, fsdb} = statMins.api;
  try {
    // Save first, then show it: a refused write must not leave the table ranked by a minimum nobody else sees.
    await putDoc(fsM, fsM.doc(fsdb, 'pressbox', MINS_DOC), {owner:ADMIN_UID, updated:Date.now(), public:true, kind:'minimums',
      title:'Minimums to rank', json:JSON.stringify({views:map})});
    statMins.map = map; renderCounty();
    toast(n ? `Minimum saved: ${n} ${P_VIEWS[view].unit}` : 'Minimum removed');
    if (!statMins.unsub) watchStatMins(statMins.api);   // the first save makes the document: follow it from now on
  } catch (e) { toast('Couldn’t save that. Sign in on the Game Tracker, then try again.'); }
}
// Under the table: what the minimum is, for everyone; a box to change it, for the admin.
function minLine(V, min){
  if (!V.qual) return '';
  const what = `to rank in ${V.rate.join(', ')}`;
  if (ui.admin) return `<div class="c-min"><label for="cmin">Minimum ${what}:</label><input id="cmin" type="number" inputmode="numeric" min="0" max="999" value="${min || ''}" placeholder="none"><span>${esc(V.unit)}</span><button type="button" data-cminsave>Save</button></div>`;
  return '';   // fans see who's under the minimum in the table itself
}

/* ---------- the table, ESPN style: rank, name, then numbers; the sorted column shaded ---------- */
function statTable(id, rows, cols, def, o){
  const s = county.sort[id] || {i:def, desc:!o.asc}, key = r => num(cols[s.i][1](r));
  // Sorted by a rate (RTG, AVG…) with a minimum set: players short of it go below everyone who has it, unranked.
  const q = o.qual && o.rate && o.rate.has(s.i) ? o.qual : null;
  // A team with no games yet always sorts to the bottom, whichever way the column runs; so do blanks.
  const sorted = rows.slice().sort((a, b) => {
    if ((a.gp === 0) !== (b.gp === 0)) return a.gp === 0 ? 1 : -1;
    if (q && q(a) !== q(b)) return q(a) ? -1 : 1;
    const x = key(a), y = key(b);
    if (x == null || y == null) return (x == null) - (y == null) || a.name.localeCompare(b.name);
    return (s.desc ? y - x : x - y) || a.name.localeCompare(b.name);
  });
  let rank = 0, prev, n = 0;   // ties share a rank
  const rk = sorted.map(r => { if (q && !q(r)) return ''; const v = key(r); if (n === 0 || v !== prev) rank = n + 1; prev = v; n++; return rank; });
  const firstShort = q ? sorted.findIndex(r => !q(r)) : -1;
  const cell = (c, r) => {
    if (r.gp === 0 && c[0] !== 'GP') return '—';
    if (c[3]) return c[3](r);
    const v = num(c[1](r)); return v == null ? '—' : c[2] ? v.toFixed(c[2]) : Math.round(v * 10) / 10;
  };
  const groups = o.groups ? `<tr class="cgrp"><th class="rk"></th><th class="nm"></th>${o.groups.map(([g, n]) => `<th colspan="${n}">${g}</th>`).join('')}</tr>` : '';
  return `<div class="tbl-wrap"><table class="ctbl"><thead>${groups}<tr><th class="rk">RK</th><th class="nm">${o.first || 'NAME'}</th>
      ${cols.map((c, i) => `<th class="num${i === s.i ? ' on' : ''}" data-csort="${id}:${i}"><span>${c[0]}</span>${i === s.i ? `<i>${s.desc ? '▾' : '▴'}</i>` : ''}</th>`).join('')}</tr></thead>
    <tbody>${sorted.map((r, j) => `${j === firstShort ? `<tr class="nq-hd"><td colspan="${cols.length + 2}">${esc(o.shortLabel || 'Below the minimum')}</td></tr>` : ''}<tr class="${[o.hi && o.hi(r) && 'hi', q && !q(r) && 'nq'].filter(Boolean).join(' ')}"><td class="rk">${rk[j]}</td><td class="nm"><div class="cn-in">${o.name(r)}</div></td>
      ${cols.map((c, i) => `<td class="num${i === s.i ? ' on' : ''}">${esc(String(cell(c, r)))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
const cMark = name => markFor({name, abbr:shortName(name), color:listColor(name) || '#4A4B4D'}, 26);   // phones: 22 (1-head.html)
// "Will Quinn" -> "W. Quinn"; one-word names and numbers ("#12") stay as they are.
const plShort = n => { const p = String(n).trim().split(/\s+/); return p.length < 2 || p[0].startsWith('#') ? n : `${p[0][0]}. ${p.slice(1).join(' ')}`; };
// Statewide: every school in the season's games, once each, by the first spelling seen (as countyStats names them).
// One entry per school, under the name this site uses, however the games spell it.
const sameTeamName = (a, b) => !!a && !!b && canonSchool(a) === canonSchool(b);
function stateTeamList(games){
  const seen = {};
  games.forEach(x => ['A', 'H'].forEach(s => { const k = canonSchool(x.teams[s].name); if (!seen[k] && !outOfState(x.teams[s].name)) seen[k] = schoolName(x.teams[s].name); }));
  return Object.values(seen).sort((a, b) => a.localeCompare(b));
}
function renderCounty(){
  if (!ui.county) return;
  const box = $('#board'), v = county.view, tab = tabOf(v), games = countyGames();
  const allLabel = STATE_STATS ? `All ${ST_LABEL} Teams` : AV_STATS ? 'All AVCTL Teams' : LG_STATS ? `All ${LG.name} Teams` : 'All County Teams', allTeams = STATE_STATS ? stateTeamList(games) : GROUP;
  const sizes = hasSizes(allTeams);
  if (!sizes) county.size = '';
  const teamList = allTeams.filter(inCls);
  const sizeLabel = (C_SIZES.find(([k]) => k && k === county.size) || [])[1];
  const who = county.team !== 'all' ? county.team : STATE_STATS && county.cls ? `All ${county.cls} Teams`
    : sizeLabel ? allLabel.replace(/ Teams$/, ` ${sizeLabel} Teams`) : allLabel;
  const title = v === 'team' ? `${who} Team Stats ${county.season}` : `${who} Player ${P_VIEWS[v].label} Stats ${county.season}`;
  document.title = `${title} · ${groupName()} Stats`;
  const head = `<section class="bcard bhead"><div class="bhead-top"><h1 class="c-title">${esc(title)}</h1></div>
    <nav class="c-tabs">${C_TABS.map(([k, label, first]) => `<button type="button"${k === tab ? ' class="on"' : ''} data-cview="${first}">${label}</button>`).join('')}</nav>
    ${v === 'team' ? `<div class="c-pills">${C_PARTS.map(([k, label]) => `<button type="button"${k === county.part ? ' class="on"' : ''} data-cpart="${k}">${label}</button>`).join('')}</div>` : ''}
    ${tab === 'offense' ? `<div class="c-pills">${['passing', 'rushing', 'receiving'].map(k => `<button type="button"${k === v ? ' class="on"' : ''} data-cview="${k}">${P_VIEWS[k].label}</button>`).join('')}</div>` : ''}
    <div class="c-filters"><select class="c-sel" id="cseason" aria-label="Season">${countySeasons().map(y => `<option value="${y}"${y === county.season ? ' selected' : ''}>${y}</option>`).join('')}</select>
      ${sizes ? `<div class="c-pills c-size">${C_SIZES.map(([k, label]) => `<button type="button"${k === county.size ? ' class="on"' : ''} data-csize="${k}">${label}</button>`).join('')}</div>` : ''}
      ${STATE_STATS ? `<select class="c-sel" id="ccls" aria-label="Class">${['', ...BOARD_CLASSES.filter(c => !county.size || sizeOfCls(c) === county.size)].map(c => `<option value="${esc(c)}"${c === county.cls ? ' selected' : ''}>${c ? esc(c) : 'All classes'}</option>`).join('')}</select>` : ''}
      <select class="c-sel" id="cteam" aria-label="Team">${['all', ...teamList].map(c => `<option value="${esc(c)}"${county.team === c ? ' selected' : ''}>${c === 'all' ? allLabel : esc(c)}</option>`).join('')}</select></div></section>`;
  // 2025 comes from the season leaderboard, not games: passing, rushing, receiving and touchdowns, and nothing to load.
  const y25 = county.season === 2025 && !STATE_STATS && !AV_STATS && !LG_STATS, note = t => `<section class="bcard"><p class="bempty">${esc(t)}</p></section>`;
  let body;
  if (county.err && !y25) body = note(county.err);
  else if (!county.games && !y25) body = skelRows(12, v === 'team' ? 7 : 6);
  else {
    const {teams, players} = y25 ? countyStats2025() : countyStats(games);
    if (v === 'team'){
      const o = {first:'TEAM', name:t => `${cMark(t.name)}<a class="tlink" href="?team=${encodeURIComponent(t.name)}"><b>${esc(t.name)}</b></a>`, hi:t => sameTeamName(t.name, county.team)};
      const card = (title, id, cols, def, asc) => `<section class="bcard ccard"><div class="ccard-hd"><h2>${title}</h2></div>${statTable(id, teams.filter(t => (!STATE_STATS || t.gp) && inCls(t.name)), cols, def, {...o, asc})}</section>`;
      if (y25){
        const cols = yardCols('').filter(c => !c[0].endsWith('/G'));
        body = card('Offense', 'off25', cols, cols.findIndex(c => c[0] === 'TOTAL YDS'));
      } else {
        const qcols = quarterCols(teams.some(t => t.ot));
        body = county.part === 'offense' ? card('Offense', 'off', yardCols(''), 10)
          : county.part === 'defense' ? card('Defensive Team Stats', 'allow', yardCols('o'), 10, true)
          : card('Team Totals', 'team', T_COLS, 1) + card('Scoring by Quarter (for-against)', 'qtr', qcols, qcols.length - 2);
      }
    } else if (y25 && v === 'kicking') body = note('The 2025 leaderboard has no kicking stats.');
    else {
      const V = y25 && v === 'scoring' ? SCORING_25 : P_VIEWS[v], rows = players.filter(p => V.keep(p) && inCls(p.team) && (county.team === 'all' || sameTeamName(p.team, county.team)));
      // Phones show the short form, like ESPN's ("W. Quinn").
      const name = p => `${cMark(p.team)}<a class="c-pl" href="${playerHref(p.name, p.team)}"><b><span class="pl-full">${esc(p.name)}</span><span class="pl-short">${esc(plShort(p.name))}</span></b><small>${esc(shortName(p.team))}${p.yr ? `<span class="pl-yr"> · ${esc(p.yr)}</span>` : ''}</small></a>`;
      // 2025's tables keep their own sort (its Scoring has fewer columns than this season's).
      const min = V.qual ? statMin(v) : 0, rateAt = new Set((V.rate || []).map(h => V.cols.findIndex(c => c[0] === h)));
      const mo = min ? {qual:p => V.qual(p) >= min, rate:rateAt, shortLabel:`Under ${min} ${V.unit}`} : {};
      body = `<section class="bcard ccard">${rows.length ? statTable(y25 ? v + '25' : v, rows, V.cols, V.def, {name, groups:V.groups, ...mo})
        : `<p class="bempty" style="padding:4px 20px 10px">No ${V.label.toLowerCase()} stats yet${county.team === 'all' ? '' : ` for ${esc(county.team)}`}.</p>`}${minLine(V, min)}</section>`;
    }
  }
  // A league's stats sit under its tabs: Standings, Player Stats, Team Stats.
  box.innerHTML = (AV_STATS || LG_STATS ? leagueNav(v === 'team' ? 'team' : 'players') : '') + head + body;
}
document.addEventListener('click', e => {
  if (!ui.county || !e.target.closest) return;
  if (e.target.closest('[data-cminsave]')) return saveStatMin(county.view, $('#cmin') && $('#cmin').value);
  const vb = e.target.closest('[data-cview]');
  if (vb){
    county.view = vb.dataset.cview;
    // The address keeps the page it's on: a league's, the AVCTL's, the state's or the county's.
    history.pushState(null, '', cAddr());
    return renderCounty();
  }
  const pb = e.target.closest('[data-cpart]');
  if (pb){ county.part = pb.dataset.cpart; history.replaceState(null, '', cAddr()); return renderCounty(); }
  const zb = e.target.closest('[data-csize]');
  if (zb){
    county.size = zb.dataset.csize;
    // A class or school from the other kind would show nothing: back to all of them.
    if (county.cls && county.size && sizeOfCls(county.cls) !== county.size) county.cls = '';
    if (county.team !== 'all' && !inCls(county.team)) county.team = 'all';
    history.replaceState(null, '', cAddr()); return renderCounty();
  }
  const th = e.target.closest('[data-csort]'); if (!th) return;
  const [id, i] = th.dataset.csort.split(':'), cur = county.sort[id];
  county.sort[id] = {i:+i, desc:cur && cur.i === +i ? !cur.desc : true};
  renderCounty();
});
document.addEventListener('keydown', e => {
  if (ui.county && e.key === 'Enter' && e.target.id === 'cmin') saveStatMin(county.view, e.target.value);
});
document.addEventListener('change', e => {
  if (!ui.county) return;
  if (e.target.id === 'cteam'){ county.team = e.target.value; renderCounty(); }
  if (e.target.id === 'cseason'){ county.season = +e.target.value; renderCounty(); }
  if (e.target.id === 'ccls'){
    county.cls = e.target.value;
    // A school picked from another class would show nothing: back to all teams.
    if (county.team !== 'all' && !inCls(county.team)) county.team = 'all';
    history.replaceState(null, '', cAddr()); renderCounty();
  }
});
/* Where each school's logo is. The stats site's own logos folder first (the set Chuck uploaded 2026-09-15),
   then whatever Media Rankings or Pick 'Em had for schools that set doesn't cover. Generated by logomap.py,
   then updated in place when the new logo set landed. */
const LOGO_MAP = {
"abilene": "https://football.pressrowlive.com/logos/Abilene.png",
"altoona-midway": "https://football.pressrowlive.com/logos/Altoona-Midway.png",
"andale": "https://football.pressrowlive.com/logos/Andale.png",
"anderson-county": "https://football.pressrowlive.com/logos/Anderson%20County.png",
"andover": "https://football.pressrowlive.com/logos/Andover.png",
"andover-central": "https://football.pressrowlive.com/logos/Andover%20Central.png",
"aquinas": "https://football.pressrowlive.com/logos/St%20Thomas%20Aquinas.png",
"argonia": "https://football.pressrowlive.com/logos/Argonia.png",
"arkansas-city": "https://football.pressrowlive.com/logos/Arkansas%20City.png",
"ashland": "https://football.pressrowlive.com/logos/Ashland.png",
"atchison": "https://football.pressrowlive.com/logos/Atchison.png",
"atchison-county": "https://football.pressrowlive.com/logos/Atchison%20County.png",
"attica": "https://football.pressrowlive.com/logos/Attica.png",
"attica-argonia": "https://football.pressrowlive.com/logos/Attica-Argonia.png",
"augusta": "https://football.pressrowlive.com/logos/Augusta.png",
"axtell": "https://football.pressrowlive.com/logos/Axtell.png",
"baldwin": "https://football.pressrowlive.com/logos/Baldwin.png",
"basehor-linwood": "https://football.pressrowlive.com/logos/Basehor-Linwood.png",
"baxter-springs": "https://football.pressrowlive.com/logos/Baxter%20Springs.png",
"belle-plaine": "https://football.pressrowlive.com/logos/Belle%20Plaine.png",
"beloit": "https://football.pressrowlive.com/logos/Beloit.png",
"bennington": "https://football.pressrowlive.com/logos/Bennington.png",
"berean": "https://football.pressrowlive.com/logos/Berean.png",
"bishop-carroll": "https://football.pressrowlive.com/logos/Bishop%20Carroll.png",
"bishop-miege": "https://football.pressrowlive.com/logos/Bishop%20Miege.png",
"bishop-seabury": "https://football.pressrowlive.com/logos/Bishop%20Seabury.png",
"bishop-ward": "https://football.pressrowlive.com/logos/Bishop%20Ward.png",
"blue-valley": "https://football.pressrowlive.com/logos/Blue%20Valley.png",
"blue-valley-north": "https://football.pressrowlive.com/logos/Blue%20Valley%20North.png",
"blue-valley-northwest": "https://football.pressrowlive.com/logos/Blue%20Valley%20Northwest.png",
"blue-valley-southwest": "https://football.pressrowlive.com/logos/Blue%20Valley%20Southwest.png",
"blue-valley-west": "https://football.pressrowlive.com/logos/Blue%20Valley%20West.png",
"bluestem": "https://football.pressrowlive.com/logos/Bluestem.png",
"bonner-springs": "https://football.pressrowlive.com/logos/Bonner%20Springs.png",
"bucklin": "https://football.pressrowlive.com/logos/Bucklin.png",
"buhler": "https://football.pressrowlive.com/logos/Buhler.png",
"burlingame": "https://football.pressrowlive.com/logos/Burlingame.png",
"burlington": "https://football.pressrowlive.com/logos/Burlington.png",
"burrton": "https://football.pressrowlive.com/logos/Burrton.png",
"bv": "https://football.pressrowlive.com/logos/Blue%20Valley.png",
"bv-northwest": "https://football.pressrowlive.com/logos/Blue%20Valley%20Northwest.png",
"bv-randolph": "https://football.pressrowlive.com/logos/BV%20Randolph.png",
"bv-southwest": "https://football.pressrowlive.com/logos/Blue%20Valley%20Southwest.png",
"bv-west": "https://football.pressrowlive.com/logos/Blue%20Valley%20West.png",
"bvnw": "https://football.pressrowlive.com/logos/Blue%20Valley%20Northwest.png",
"bvsw": "https://football.pressrowlive.com/logos/Blue%20Valley%20Southwest.png",
"bvw": "https://football.pressrowlive.com/logos/Blue%20Valley%20West.png",
"cair-paravel": "https://football.pressrowlive.com/logos/Cair%20Paravel.png",
"caldwell": "https://football.pressrowlive.com/logos/Caldwell.png",
"campus": "https://football.pressrowlive.com/logos/Campus.png",
"caney-valley": "https://football.pressrowlive.com/logos/Caney%20Valley.png",
"canton-galva": "https://football.pressrowlive.com/logos/Canton-Galva.png",
"cedar-vale-dexter": "https://football.pressrowlive.com/logos/Cedar%20Vale-Dexter.png",
"central": "https://football.pressrowlive.com/logos/Central.png",
"central-burden": "https://football.pressrowlive.com/logos/Central.png",
"central-christian": "https://football.pressrowlive.com/logos/Central%20Christian.png",
"central-heights": "https://football.pressrowlive.com/logos/Central%20Heights.png",
"central-plains": "https://football.pressrowlive.com/logos/Central%20Plains.png",
"centralia": "https://football.pressrowlive.com/logos/Centralia.png",
"centre": "https://football.pressrowlive.com/logos/Centre.png",
"chanute": "https://football.pressrowlive.com/logos/Chanute.png",
"chaparral": "https://football.pressrowlive.com/logos/Chaparral.png",
"chapman": "https://football.pressrowlive.com/logos/Chapman.png",
"chase": "https://football.pressrowlive.com/logos/Chase.png",
"chase-county": "https://football.pressrowlive.com/logos/Chase%20County.png",
"cheney": "https://football.pressrowlive.com/logos/Cheney.png",
"cherryvale": "https://football.pressrowlive.com/logos/Cherryvale.png",
"chetopa": "https://football.pressrowlive.com/logos/Chetopa.png",
"cheylin": "https://football.pressrowlive.com/logos/Cheylin.png",
"cimarron": "https://football.pressrowlive.com/logos/Cimarron.png",
"circle": "https://football.pressrowlive.com/logos/Circle.png",
"clay-center": "https://football.pressrowlive.com/logos/Clay%20Center.png",
"clearwater": "https://football.pressrowlive.com/logos/Clearwater.png",
"clifton-clyde": "https://football.pressrowlive.com/logos/Clifton-Clyde.png",
"coffeyville": "https://football.pressrowlive.com/logos/Coffeyville.png",
"colby": "https://football.pressrowlive.com/logos/Colby.png",
"collegiate": "https://football.pressrowlive.com/logos/Wichita%20Collegiate.png",
"colony-crest": "https://football.pressrowlive.com/logos/Colony-Crest.png",
"columbus": "https://football.pressrowlive.com/logos/Columbus.png",
"concordia": "https://football.pressrowlive.com/logos/Concordia.png",
"conway-springs": "https://football.pressrowlive.com/logos/Conway%20Springs.png",
"council-grove": "https://football.pressrowlive.com/logos/Council%20Grove.png",
"cunningham": "https://football.pressrowlive.com/logos/Cunningham.png",
"de-soto": "https://football.pressrowlive.com/logos/De%20Soto.png",
"decatur": "https://football.pressrowlive.com/logos/Decatur.png",
"decatur-community": "https://football.pressrowlive.com/logos/Decatur.png",
"deerfield": "https://football.pressrowlive.com/logos/Deerfield.png",
"derby": "https://football.pressrowlive.com/logos/Derby.png",
"dighton": "https://football.pressrowlive.com/logos/Dighton.png",
"dodge-city": "https://football.pressrowlive.com/logos/Dodge%20City.png",
"doniphan-west": "https://football.pressrowlive.com/logos/Doniphan%20West.png",
"douglass": "https://football.pressrowlive.com/logos/Douglass.png",
"eisenhower": "https://football.pressrowlive.com/logos/Eisenhower.png",
"el-dorado": "https://football.pressrowlive.com/logos/El%20Dorado.png",
"elk-valley": "https://football.pressrowlive.com/logos/Elk%20Valley.png",
"elkhart": "https://football.pressrowlive.com/logos/Elkhart.png",
"ell-saline": "https://football.pressrowlive.com/logos/Ell-Saline.png",
"ellinwood": "https://football.pressrowlive.com/logos/Ellinwood.png",
"ellis": "https://football.pressrowlive.com/logos/Ellis.png",
"ellsworth": "https://football.pressrowlive.com/logos/Ellsworth.png",
"elyria-christian": "https://football.pressrowlive.com/logos/Elyria%20Christian.png",
"emporia": "https://football.pressrowlive.com/logos/Emporia.png",
"erie": "https://football.pressrowlive.com/logos/Erie.png",
"eudora": "https://football.pressrowlive.com/logos/Eudora.png",
"eureka": "https://football.pressrowlive.com/logos/Eureka.png",
"fairfield": "https://football.pressrowlive.com/logos/Fairfield.png",
"field-kindley": "https://football.pressrowlive.com/logos/Coffeyville.png",
"flinthills": "https://football.pressrowlive.com/logos/Flinthills.png",
"fort-scott": "https://football.pressrowlive.com/logos/Fort%20Scott.png",
"frankfort": "https://football.pressrowlive.com/logos/Frankfort.png",
"fredonia": "https://football.pressrowlive.com/logos/Fredonia.png",
"free-state": "https://football.pressrowlive.com/logos/Lawrence%20Free%20State.png",
"frontenac": "https://football.pressrowlive.com/logos/Frontenac.png",
"galena": "https://football.pressrowlive.com/logos/Galena.png",
"garden-city": "https://football.pressrowlive.com/logos/Garden%20City.png",
"garden-plain": "https://football.pressrowlive.com/logos/Garden%20Plain.png",
"gardner-edgerton": "https://football.pressrowlive.com/logos/Gardner-Edgerton.png",
"girard": "https://football.pressrowlive.com/logos/Girard.png",
"goddard": "https://football.pressrowlive.com/logos/Goddard.png",
"goddard-eisenhower": "https://football.pressrowlive.com/logos/Eisenhower.png",
"goessel": "https://football.pressrowlive.com/logos/Goessel.png",
"golden-plains": "https://football.pressrowlive.com/logos/Golden%20Plains.png",
"goodland": "https://football.pressrowlive.com/logos/Goodland.png",
"great-bend": "https://football.pressrowlive.com/logos/Great%20Bend.png",
"greeley-county": "https://football.pressrowlive.com/logos/Greeley%20County.png",
"halstead": "https://football.pressrowlive.com/logos/Halstead.png",
"hanover": "https://football.pressrowlive.com/logos/Hanover.png",
"harmon": "https://football.pressrowlive.com/logos/Harmon.png",
"hartford": "https://football.pressrowlive.com/logos/Hartford.png",
"haven": "https://football.pressrowlive.com/logos/Haven.png",
"hayden": "https://football.pressrowlive.com/logos/Hayden.png",
"hays": "https://football.pressrowlive.com/logos/Hays.png",
"haysville-campus": "https://football.pressrowlive.com/logos/Campus.png",
"heights": "https://football.pressrowlive.com/logos/Heights.png",
"herington": "https://football.pressrowlive.com/logos/Herington.png",
"hesston": "https://football.pressrowlive.com/logos/Hesston.png",
"hiawatha": "https://football.pressrowlive.com/logos/Hiawatha.png",
"highland-park": "https://football.pressrowlive.com/logos/Highland%20Park.png",
"hill-city": "https://football.pressrowlive.com/logos/Hill%20City.png",
"hillsboro": "https://football.pressrowlive.com/logos/Hillsboro.png",
"hodgeman-county": "https://football.pressrowlive.com/logos/Hodgeman%20County.png",
"hoisington": "https://football.pressrowlive.com/logos/Hoisington.png",
"holcomb": "https://football.pressrowlive.com/logos/Holcomb.png",
"holton": "https://football.pressrowlive.com/logos/Holton.png",
"horton": "https://football.pressrowlive.com/logos/Horton.png",
"hoxie": "https://football.pressrowlive.com/logos/Hoxie.png",
"hugoton": "https://football.pressrowlive.com/logos/Hugoton.png",
"humboldt": "https://football.pressrowlive.com/logos/Humboldt.png",
"hutch-central-christian": "https://football.pressrowlive.com/logos/Central%20Christian.png",
"hutch-trinity": "https://football.pressrowlive.com/logos/Hutch%20Trinity.png",
"hutchinson": "https://football.pressrowlive.com/logos/Hutchinson.png",
"hutchinson-central-christian": "https://football.pressrowlive.com/logos/Central%20Christian.png",
"hutchinson-trinity": "https://football.pressrowlive.com/logos/Hutch%20Trinity.png",
"independence": "https://football.pressrowlive.com/logos/Independence.png",
"ingalls": "https://football.pressrowlive.com/logos/Ingalls.png",
"inman": "https://football.pressrowlive.com/logos/Inman.png",
"iola": "https://football.pressrowlive.com/logos/Iola.png",
"jackson-heights": "https://football.pressrowlive.com/logos/Jackson%20Heights.png",
"jayhawk-linn": "https://football.pressrowlive.com/logos/Jayhawk-Linn.png",
"jc-harmon": "https://football.pressrowlive.com/logos/Harmon.png",
"jefferson-county-north": "https://football.pressrowlive.com/logos/Jefferson%20County%20North.png",
"jefferson-west": "https://football.pressrowlive.com/logos/Jefferson%20West.png",
"jennings": "https://football.pressrowlive.com/logos/Jennings.png",
"junction-city": "https://football.pressrowlive.com/logos/Junction%20City.png",
"kansas-city-christian": "https://football.pressrowlive.com/logos/Kansas%20City%20Christian.png",
"kansas-school-for-the-deaf": "https://football.pressrowlive.com/logos/Kansas%20School%20for%20the%20Deaf.png",
"kapaun-mt-carmel": "https://football.pressrowlive.com/logos/Kapaun%20Mt%20Carmel.png",
"kc-harmon": "https://football.pressrowlive.com/logos/JC%20Harmon.png",
"kc-piper": "https://football.pressrowlive.com/logos/Piper.png",
"kc-sumner": "https://football.pressrowlive.com/logos/KC%20Sumner.png",
"kingman": "https://football.pressrowlive.com/logos/Kingman.png",
"kinsley": "https://football.pressrowlive.com/logos/Kinsley.png",
"kiowa-county": "https://football.pressrowlive.com/logos/Kiowa%20County.png",
"la-crosse": "https://football.pressrowlive.com/logos/La%20Crosse.png",
"labette-county": "https://football.pressrowlive.com/logos/Labette%20County.png",
"lakeside": "https://football.pressrowlive.com/logos/Lakeside.png",
"lakin": "https://football.pressrowlive.com/logos/Lakin.png",
"lansing": "https://football.pressrowlive.com/logos/Lansing.png",
"larned": "https://football.pressrowlive.com/logos/Larned.png",
"lawrence": "https://football.pressrowlive.com/logos/Lawrence.png",
"lawrence-free-state": "https://football.pressrowlive.com/logos/Lawrence%20Free%20State.png",
"leavenworth": "https://football.pressrowlive.com/logos/Leavenworth.png",
"lebo": "https://football.pressrowlive.com/logos/Lebo.png",
"leon-bluestem": "https://football.pressrowlive.com/logos/Bluestem.png",
"leoti": "https://football.pressrowlive.com/logos/Wichita%20County.png",
"leoti-wichita-co": "https://football.pressrowlive.com/logos/Wichita%20County.png",
"liberal": "https://football.pressrowlive.com/logos/Liberal.png",
"life-prep": "https://football.pressrowlive.com/logos/Life%20Prep.png",
"lincoln": "https://football.pressrowlive.com/logos/Lincoln.png",
"linn": "https://football.pressrowlive.com/logos/Linn.png",
"little-river": "https://football.pressrowlive.com/logos/Little%20River.png",
"logan": "https://football.pressrowlive.com/logos/Logan.png",
"louisburg": "https://football.pressrowlive.com/logos/Louisburg.png",
"lyndon": "https://football.pressrowlive.com/logos/Lyndon.png",
"lyons": "https://football.pressrowlive.com/logos/Lyons.png",
"macksville": "https://football.pressrowlive.com/logos/Macksville.png",
"madison": "https://football.pressrowlive.com/logos/Madison.png",
"maize": "https://football.pressrowlive.com/logos/Maize.png",
"maize-s": "https://football.pressrowlive.com/logos/Maize%20South.png",
"maize-south": "https://football.pressrowlive.com/logos/Maize%20South.png",
"manhattan": "https://football.pressrowlive.com/logos/Manhattan.png",
"marais-des-cygnes-valley": "https://football.pressrowlive.com/logos/Marais%20des%20Cygnes%20Valley.png",
"maranatha": "https://football.pressrowlive.com/logos/Maranatha.png",
"marion": "https://football.pressrowlive.com/logos/Marion.png",
"marmaton-valley": "https://football.pressrowlive.com/logos/Marmaton%20Valley.png",
"marysville": "https://football.pressrowlive.com/logos/Marysville.png",
"maur-hill-mount": "https://football.pressrowlive.com/logos/Maur%20Hill-Mount.png",
"mclouth": "https://football.pressrowlive.com/logos/McLouth.png",
"mcpherson": "https://football.pressrowlive.com/logos/McPherson.png",
"meade": "https://football.pressrowlive.com/logos/Meade.png",
"medicine-lodge": "https://football.pressrowlive.com/logos/Medicine%20Lodge.png",
"mill-valley": "https://football.pressrowlive.com/logos/Mill%20Valley.png",
"minneapolis": "https://football.pressrowlive.com/logos/Minneapolis.png",
"minneola": "https://football.pressrowlive.com/logos/Minneola.png",
"mission-valley": "https://football.pressrowlive.com/logos/Mission%20Valley.png",
"moscow": "https://football.pressrowlive.com/logos/Moscow.png",
"moundridge": "https://football.pressrowlive.com/logos/Moundridge.png",
"mulvane": "https://football.pressrowlive.com/logos/Mulvane.png",
"natoma": "https://football.pressrowlive.com/logos/Natoma.png",
"nemaha-central": "https://football.pressrowlive.com/logos/Nemaha%20Central.png",
"neodesha": "https://football.pressrowlive.com/logos/Neodesha.png",
"ness-city": "https://football.pressrowlive.com/logos/Ness%20City.png",
"newton": "https://football.pressrowlive.com/logos/Newton.png",
"nickerson": "https://football.pressrowlive.com/logos/Nickerson.png",
"north": "https://football.pressrowlive.com/logos/North.png",
"ridgeview": "https://football.pressrowlive.com/logos/Ridgeview.png",
"union": "https://football.pressrowlive.com/logos/Union.png",
"wichita-north": "https://football.pressrowlive.com/logos/North.png",
"northeast": "https://football.pressrowlive.com/logos/Northeast.png",
"northeast-arma": "https://football.pressrowlive.com/logos/Northeast.png",
"northern-heights": "https://football.pressrowlive.com/logos/Northern%20Heights.png",
"northern-valley": "https://football.pressrowlive.com/logos/Northern%20Valley.png",
"norton": "https://football.pressrowlive.com/logos/Norton.png",
"norwich": "https://football.pressrowlive.com/logos/Norwich.png",
"oakley": "https://football.pressrowlive.com/logos/Oakley.png",
"oberlin-decatur": "https://football.pressrowlive.com/logos/Decatur.png",
"oberlin-decatur-co": "https://football.pressrowlive.com/logos/Oberlin-Decatur.png",
"olathe-east": "https://football.pressrowlive.com/logos/Olathe%20East.png",
"olathe-heritage-christian": "https://football.pressrowlive.com/logos/Olathe%20Heritage%20Christian.png",
"olathe-north": "https://football.pressrowlive.com/logos/Olathe%20North.png",
"olathe-northwest": "https://football.pressrowlive.com/logos/Olathe%20Northwest.png",
"olathe-south": "https://football.pressrowlive.com/logos/Olathe%20South.png",
"olathe-west": "https://football.pressrowlive.com/logos/Olathe%20West.png",
"olpe": "https://football.pressrowlive.com/logos/Olpe.png",
"onaga": "https://football.pressrowlive.com/logos/Onaga.png",
"osage-city": "https://football.pressrowlive.com/logos/Osage%20City.png",
"osawatomie": "https://football.pressrowlive.com/logos/Osawatomie.png",
"osborne": "https://football.pressrowlive.com/logos/Osborne.png",
"oskaloosa": "https://football.pressrowlive.com/logos/Oskaloosa.png",
"oswego": "https://football.pressrowlive.com/logos/Oswego.png",
"otis-bison": "https://football.pressrowlive.com/logos/Otis-Bison.png",
"ottawa": "https://football.pressrowlive.com/logos/Ottawa.png",
"oxford": "https://football.pressrowlive.com/logos/Oxford.png",
"paola": "https://football.pressrowlive.com/logos/Paola.png",
"parsons": "https://football.pressrowlive.com/logos/Parsons.png",
"pawnee-heights": "https://football.pressrowlive.com/logos/Pawnee%20Heights.png",
"peabody-burns": "https://football.pressrowlive.com/logos/Peabody-Burns.png",
"perry-lecompton": "https://football.pressrowlive.com/logos/Perry-Lecompton.png",
"phillipsburg": "https://football.pressrowlive.com/logos/Phillipsburg.png",
"pike-valley": "https://football.pressrowlive.com/logos/Pike%20Valley.png",
"piper": "https://football.pressrowlive.com/logos/Piper.png",
"pittsburg": "https://football.pressrowlive.com/logos/Pittsburg.png",
"plainville": "https://football.pressrowlive.com/logos/Plainville.png",
"pleasant-ridge": "https://football.pressrowlive.com/logos/Pleasant%20Ridge.png",
"pleasanton": "https://football.pressrowlive.com/logos/Pleasanton.png",
"prairie-view": "https://football.pressrowlive.com/logos/Prairie%20View.png",
"pratt": "https://football.pressrowlive.com/logos/Pratt.png",
"pretty-prairie": "https://football.pressrowlive.com/logos/Pretty%20Prairie.png",
"quinter": "https://football.pressrowlive.com/logos/Quinter.png",
"rawlins-county": "https://football.pressrowlive.com/logos/Rawlins%20County.png",
"remington": "https://football.pressrowlive.com/logos/Remington.png",
"republic-county": "https://football.pressrowlive.com/logos/Republic%20County.png",
"riley-county": "https://football.pressrowlive.com/logos/Riley%20County.png",
"riverside": "https://football.pressrowlive.com/logos/Riverside.png",
"riverton": "https://football.pressrowlive.com/logos/Riverton.png",
"rock-creek": "https://football.pressrowlive.com/logos/Rock%20Creek.png",
"rock-hills": "https://football.pressrowlive.com/logos/Rock%20Hills.png",
"rolla": "https://football.pressrowlive.com/logos/Rolla.png",
"rose-hill": "https://football.pressrowlive.com/logos/Rose%20Hill.png",
"rossville": "https://football.pressrowlive.com/logos/Rossville.png",
"royal-valley": "https://football.pressrowlive.com/logos/Royal%20Valley.png",
"rural-vista": "https://football.pressrowlive.com/logos/Rural%20Vista.png",
"russell": "https://football.pressrowlive.com/logos/Russell.png",
"sabetha": "https://football.pressrowlive.com/logos/Sabetha.png",
"sacred-heart": "https://football.pressrowlive.com/logos/Sacred%20Heart.png",
"saint-mary-s-academy": "https://football.pressrowlive.com/logos/Saint%20Mary%27s%20Academy.png",
"salina-central": "https://football.pressrowlive.com/logos/Salina%20Central.png",
"salina-south": "https://football.pressrowlive.com/logos/Salina%20South.png",
"santa-fe-trail": "https://football.pressrowlive.com/logos/Santa%20Fe%20Trail.png",
"satanta": "https://football.pressrowlive.com/logos/Satanta.png",
"schlagle": "https://football.pressrowlive.com/logos/Schlagle.png",
"scott-city": "https://football.pressrowlive.com/logos/Scott%20City.png",
"seaman": "https://football.pressrowlive.com/logos/Seaman.png",
"sedan": "https://football.pressrowlive.com/logos/Sedan.png",
"sedgwick": "https://football.pressrowlive.com/logos/Sedgwick.png",
"shawnee-heights": "https://football.pressrowlive.com/logos/Shawnee%20Heights.png",
"shawnee-mission-east": "https://football.pressrowlive.com/logos/Shawnee%20Mission%20East.png",
"shawnee-mission-north": "https://football.pressrowlive.com/logos/Shawnee%20Mission%20North.png",
"shawnee-mission-northwest": "https://football.pressrowlive.com/logos/Shawnee%20Mission%20Northwest.png",
"shawnee-mission-south": "https://football.pressrowlive.com/logos/Shawnee%20Mission%20South.png",
"shawnee-mission-west": "https://football.pressrowlive.com/logos/Shawnee%20Mission%20West.png",
"silver-lake": "https://football.pressrowlive.com/logos/Silver%20Lake.png",
"skyline": "https://football.pressrowlive.com/logos/Skyline.png",
"sm-north": "https://football.pressrowlive.com/logos/Shawnee%20Mission%20North.png",
"sm-west": "https://football.pressrowlive.com/logos/Shawnee%20Mission%20West.png",
"smith-center": "https://football.pressrowlive.com/logos/Smith%20Center.png",
"smn": "https://football.pressrowlive.com/logos/Shawnee%20Mission%20North.png",
"smoky-valley": "https://football.pressrowlive.com/logos/Smoky%20Valley.png",
"smw": "https://football.pressrowlive.com/logos/Shawnee%20Mission%20West.png",
"solomon": "https://football.pressrowlive.com/logos/Solomon.png",
"south-barber": "https://football.pressrowlive.com/logos/South%20Barber.png",
"south-central": "https://football.pressrowlive.com/logos/South%20Central.png",
"south-gray": "https://football.pressrowlive.com/logos/South%20Gray.png",
"south-haven": "https://football.pressrowlive.com/logos/South%20Haven.png",
"south-sumner": "https://football.pressrowlive.com/logos/South%20Sumner.png",
"south-sumner-co": "https://football.pressrowlive.com/logos/South%20Sumner%20County.png",
"south-sumner-county": "https://football.pressrowlive.com/logos/South%20Sumner.png",
"southeast-cherokee": "https://football.pressrowlive.com/logos/Southeast%20%28Cherokee%29.png",
"southeast-of-saline": "https://football.pressrowlive.com/logos/Southeast%20of%20Saline.png",
"southeast-saline": "https://football.pressrowlive.com/logos/Southeast%20of%20Saline.png",
"southeast-wichita": "https://football.pressrowlive.com/logos/Southeast%20%28Wichita%29.png",
"southern-cloud": "https://football.pressrowlive.com/logos/Southern%20Cloud.png",
"southern-coffey-county": "https://football.pressrowlive.com/logos/Southern%20Coffey%20County.png",
"southwestern-heights": "https://football.pressrowlive.com/logos/Southwestern%20Heights.png",
"spearville": "https://football.pressrowlive.com/logos/Spearville.png",
"spring-hill": "https://football.pressrowlive.com/logos/Spring%20Hill.png",
"st-francis": "https://football.pressrowlive.com/logos/St%20Francis.png",
"st-james": "https://football.pressrowlive.com/logos/St%20James.png",
"st-james-academy": "https://football.pressrowlive.com/logos/St%20James.png",
"st-john": "https://football.pressrowlive.com/logos/St%20John.png",
"st-john-s": "https://football.pressrowlive.com/logos/St%20John%27s.png",
"st-mary-s": "https://football.pressrowlive.com/logos/St%20Marys.png",
"st-mary-s-colgan": "https://football.pressrowlive.com/logos/St%20Mary%27s%20Colgan.png",
"st-marys": "https://football.pressrowlive.com/logos/St%20Marys.png",
"st-marys-colgan": "https://football.pressrowlive.com/logos/St%20Mary%27s%20Colgan.png",
"st-paul": "https://football.pressrowlive.com/logos/St%20Paul.png",
"st-thomas-aquinas": "https://football.pressrowlive.com/logos/St%20Thomas%20Aquinas.png",
"st-xavier": "https://football.pressrowlive.com/logos/St%20Xavier.png",
"sta": "https://football.pressrowlive.com/logos/St%20Thomas%20Aquinas.png",
"stafford": "https://football.pressrowlive.com/logos/Stafford.png",
"stanton-county": "https://football.pressrowlive.com/logos/Stanton%20County.png",
"sterling": "https://football.pressrowlive.com/logos/Sterling.png",
"stjames": "https://football.pressrowlive.com/logos/St%20James%20Academy.png",
"stockton": "https://football.pressrowlive.com/logos/Stockton.png",
"sublette": "https://football.pressrowlive.com/logos/Sublette.png",
"sunrise-christian": "https://football.pressrowlive.com/logos/Sunrise%20Christian.png",
"sylvan-lucas-unified": "https://football.pressrowlive.com/logos/Sylvan-Lucas%20Unified.png",
"syracuse": "https://football.pressrowlive.com/logos/Syracuse.png",
"tescott": "https://football.pressrowlive.com/logos/Tescott.png",
"thomas-more-prep": "https://football.pressrowlive.com/logos/Thomas%20More%20Prep.png",
"thomas-more-prep-marian": "https://football.pressrowlive.com/logos/Thomas%20More%20Prep.png",
"thunder-ridge": "https://football.pressrowlive.com/logos/Thunder%20Ridge.png",
"tmp-marian": "https://football.pressrowlive.com/logos/Thomas%20More%20Prep.png",
"tonganoxie": "https://football.pressrowlive.com/logos/Tonganoxie.png",
"topeka": "https://football.pressrowlive.com/logos/Topeka.png",
"topeka-hayden": "https://football.pressrowlive.com/logos/Hayden.png",
"topeka-high": "https://football.pressrowlive.com/logos/Topeka.png",
"topeka-highland-park": "https://football.pressrowlive.com/logos/Highland%20Park.png",
"topeka-seaman": "https://football.pressrowlive.com/logos/Seaman.png",
"topeka-west": "https://football.pressrowlive.com/logos/Topeka%20West.png",
"towanda-circle": "https://football.pressrowlive.com/logos/Circle.png",
"triplains-brewster": "https://football.pressrowlive.com/logos/Triplains-Brewster.png",
"troy": "https://football.pressrowlive.com/logos/Troy.png",
"turner": "https://football.pressrowlive.com/logos/Turner.png",
"udall": "https://football.pressrowlive.com/logos/Udall.png",
"ulysses": "https://football.pressrowlive.com/logos/Ulysses.png",
"uniontown": "https://football.pressrowlive.com/logos/Uniontown.png",
"valley-center": "https://football.pressrowlive.com/logos/Valley%20Center.png",
"valley-falls": "https://football.pressrowlive.com/logos/Valley%20Falls.png",
"valley-heights": "https://football.pressrowlive.com/logos/Valley%20Heights.png",
"veritas-christian": "https://football.pressrowlive.com/logos/Veritas%20Christian.png",
"victoria": "https://football.pressrowlive.com/logos/Victoria.png",
"wabaunsee": "https://football.pressrowlive.com/logos/Wabaunsee.png",
"wakeeney-trego": "https://football.pressrowlive.com/logos/WaKeeney-Trego.png",
"wakefield": "https://football.pressrowlive.com/logos/Wakefield.png",
"wallace-county": "https://football.pressrowlive.com/logos/Wallace%20County.png",
"wamego": "https://football.pressrowlive.com/logos/Wamego.png",
"washburn-rural": "https://football.pressrowlive.com/logos/Washburn%20Rural.png",
"washington": "https://football.pressrowlive.com/logos/Washington.png",
"washington-county": "https://football.pressrowlive.com/logos/Washington%20County.png",
"waverly": "https://football.pressrowlive.com/logos/Waverly.png",
"wellington": "https://football.pressrowlive.com/logos/Wellington.png",
"wellsville": "https://football.pressrowlive.com/logos/Wellsville.png",
"weskan": "https://football.pressrowlive.com/logos/Weskan.png",
"west-elk": "https://football.pressrowlive.com/logos/West%20Elk.png",
"west-elk-elk-valley": "https://football.pressrowlive.com/logos/West%20Elk.png",
"west-franklin": "https://football.pressrowlive.com/logos/West%20Franklin.png",
"western-plains": "https://football.pressrowlive.com/logos/Western%20Plains.png",
"wheatland-grinnell": "https://football.pressrowlive.com/logos/Wheatland-Grinnell.png",
"whitewater-remington": "https://football.pressrowlive.com/logos/Remington.png",
"wichita": "https://football.pressrowlive.com/logos/Wichita.png",
"wichita-classical": "https://football.pressrowlive.com/logos/Wichita%20Classical.png",
"wichita-collegiate": "https://football.pressrowlive.com/logos/Wichita%20Collegiate.png",
"wichita-county": "https://football.pressrowlive.com/logos/Wichita%20County.png",
"wichita-east": "https://football.pressrowlive.com/logos/Wichita%20East.png",
"wichita-heights": "https://football.pressrowlive.com/logos/Heights.png",
"wichita-independent": "https://football.pressrowlive.com/logos/Wichita%20Independent.png",
"wichita-north": "https://football.pressrowlive.com/logos/North.png",
"wichita-northwest": "https://football.pressrowlive.com/logos/Wichita%20Northwest.png",
"wichita-se": "https://football.pressrowlive.com/logos/Wichita%20Southeast.png",
"wichita-south": "https://football.pressrowlive.com/logos/Wichita%20South.png",
"wichita-southeast": "https://football.pressrowlive.com/logos/Southeast%20%28Wichita%29.png",
"wichita-trinity": "https://football.pressrowlive.com/logos/Wichita%20Trinity.png",
"wichita-west": "https://football.pressrowlive.com/logos/Wichita%20West.png",
"winfield": "https://football.pressrowlive.com/logos/Winfield.png",
"wyandotte": "https://football.pressrowlive.com/logos/Wyandotte.png",
"yates-center": "https://football.pressrowlive.com/logos/Yates%20Center.png"
};

/* ================================================================
   Home page (?home): what Press Row Live is and how to keep stats
   on a game, laid out like ESPN's front page: quick links on the left,
   the guide in the middle, what every tracked game gets on the right.
   ================================================================ */
// The front door: the site's plain address opens here. The Game Tracker has its own, ?tracker (and ?edit=<id>).
const PAGE_Q = new URLSearchParams(location.search);
const TRACKER_PAGE = PAGE_Q.has('tracker') || PAGE_Q.has('edit');
// A league's page only when the league is one we have (12c-leagues.js); any other ?league= is Home.
const HOME_PAGE = PAGE_Q.has('home') || (!TRACKER_PAGE && !LG && !['scores', 'state', 'stats', 'statestats', 'avctl', 'avstats', 'standings', 'game', 'live', 'gamecast', 'preview', 'team', 'teams', 'player', 'bracket', 'brackets', 'matchup'].some(k => PAGE_Q.has(k)));

// On a scorer's device (signed in on the Game Tracker), the menu bar's scorer buttons show on every page too. Away
// from the tracker they open it, with that window up: ?tracker&open=games, setup, export or share.
function scorerBar(){
  let signedIn = false, live = false;
  try {
    // A scorer's device: signed in on the Game Tracker (it notes that at sign-in and clears it at sign-out). Signed
    // out, the bar is just the site's pages, even with games kept here; the Game Tracker link still gets to them.
    signedIn = localStorage.getItem('pressbox.scorer') === '1';
    const d = JSON.parse(localStorage.getItem(STORE) || 'null'), cur = d && d.games && d.games[d.cur];
    live = !!(cur && cur.share && !cur.sample);
  } catch (e) {}
  const go = k => `?tracker&amp;open=${k}`;
  // Signed out: just a Sign in link, to the tracker's Games window with its Sign in with Google button.
  if (!signedIn){
    document.body.classList.add('signin');
    $('#sync').innerHTML = `<a class="abtn" href="${go('games')}" title="Sign in to keep stats and put your games on the scoreboard">Sign in</a>`;
    return;
  }
  document.body.classList.add('scorer');
  $('#sync').innerHTML = `<a class="abtn syncbtn ok" href="${go('games')}" title="Your games are kept in your account"><i></i>Synced</a>`;
  document.querySelector('.navtools .abtns').innerHTML = `<a class="abtn${live ? ' live' : ''}" href="${go('share')}">${live ? '<i></i>Live' : 'Private'}</a>`
    + `<a class="abtn" href="${go('games')}">Games</a>`
    + (localStorage.getItem('pressbox.admin') === '1' ? `<a class="abtn" href="${go('others')}">Others</a>` : '')   // the admin's devices only
    + `<a class="abtn" href="${go('setup')}">Setup</a>`;
}
if (!TRACKER_PAGE && !SITE_AV) scorerBar();   // the AVCTL site is for fans: no sign-in

async function startHome(){
  if (SITE_AV) return startAvHome();   // the AVCTL site's own front page (37-avhome.js)
  ui.viewer = true; ui.home = true; document.body.classList.add('viewer', 'bpage');
  $('#board').hidden = false;
  document.title = ST ? `${ST_LABEL} Football · ${SITE_TITLE}` : `${SITE_TITLE} · Track high school football live`;
  renderHome();
  try {
    const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-`;
    const [appM, fsM] = await Promise.all([import(base + 'app.js'), import(base + 'firestore.js')]);
    const fsdb = fsM.getFirestore(appM.initializeApp(firebaseConfig));
    scoresReady({fsM, fsdb});   // the week's scores strip
    if (ST) loadStats({fsM, fsdb});   // a state has no nightly stats file: its season leaders come from the games themselves
  } catch (e) {}
}

const HOME_CODES = [
  ['A ball at A35 1-10', 'Augusta ball, 1st & 10 at its own 35. Start each drive this way; the down and distance are optional.'],
  ['3-10', '#3 runs for 10 yards'],
  ['3--2', '#3 runs for a loss of 2'],
  ['3-td', '#3 runs it in for a touchdown from wherever the ball is'],
  ['7-88-15', '#7 completes a pass to #88 for 15'],
  ['7-inc', 'Incomplete (7-inc-88 if it was meant for #88)'],
  ['7-sack-6-90', '#7 sacked for a loss of 6 by #90'],
  ['7-int-24-E10', 'Intercepted by #24 at the El Dorado 10'],
  ['15-xp · 15-fg', 'Extra point / field goal good (add -no if it missed)'],
  ['19-punt-40-11-6', '#19 punts 40 yards, #11 returns it 6'],
  ['19-punt ball at E35', 'A punt with no return: the distance works itself out from where El Dorado starts'],
  ['8-5 lateral 11-35', '#8 runs 5, laterals to #11 who goes 35 more'],
  ['19-punt-40-muff-44', 'The punt is muffed by #44 and your team falls on it'],
  ['ko-A25', 'Kickoff; Augusta’s drive starts at its 25'],
  ['pen E 15 pf', '15-yard personal foul on El Dorado'],
  ['pen E 15 pf 1st', 'The same, with an automatic first down (1st, auto or af)'],
  ['28 is now 35', 'A player changed jerseys: everything he does stays on one line in the book'],
  ['to A · eoq · undo', 'Augusta timeout / end of the quarter / take back the last play'],
  ['3-10 8:40 @54', 'Extras on any line: the clock time, and the tackler after @']];

function homeIcon(d){ return `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`; }
function homeIcons(){
  return {board:'M3 4h14v12H3zM3 8h14M8 8v8', stats:'M4 16V9M10 16V4M16 16v-5', team:'M10 3l6 3v4c0 4-3 6-6 7-3-1-6-3-6-7V6z',
    state:'M3 6l5-2 4 2 5-2v10l-5 2-4-2-5 2zM8 4v10M12 6v10', track:'M3 10h3l2-5 4 10 2-5h3', ext:'M8 4H4v12h12v-4M11 3h6v6M17 3l-8 8',
    list:'M4 5h12M4 10h12M4 15h8', link:'M8 12l4-4M7 9l-2 2a3 3 0 004 4l2-2M13 11l2-2a3 3 0 00-4-4L9 7', shield:'M10 3l6 3v4c0 4-3 6-6 7-3-1-6-3-6-7V6z'};
}
// The quick links, on the front page and beside the scoreboards. With two leagues' pages here, each stats link says whose it is.
function homeLinks(){
  const I = homeIcons(), tracker = '?tracker';
  if (ST) return [['Scoreboard', '?state', I.board], ['Standings', '?standings', I.list], ['Player Stats', '?statestats', I.stats], ['Team Stats', '?statestats=team', I.team], ['Teams', '?teams', I.shield], ['Game Tracker', tracker, I.track]];
  return [['BUCO Scoreboard', '?scores', I.board], ['BUCO Player Stats', '?stats', I.stats], ['BUCO Team Stats', '?stats=team', I.team],
    ['AVCTL Scoreboard', `${AV_SITE}?avctl`, I.board], ['AVCTL Standings', `${AV_SITE}?standings`, I.list], ['AVCTL Player Stats', `${AV_SITE}?avstats`, I.stats], ['AVCTL Team Stats', `${AV_SITE}?avstats=team`, I.team],
    ['State Scoreboard', '?state', I.state], ['Game Tracker', tracker, I.track],
    ['Media Rankings', 'https://kansasmediarankings.com/', I.ext], ['Pick ’Em', 'https://picks.kansasmediarankings.com', I.ext], ['Helmets', 'https://kansasmediarankings.com/helmets.html', I.ext]];
}

// The week's games on the front page (Chuck, 2026-11-01), for Friday nights: top of the left column, the live ones first.
const HOME_BOARD_GAMES = 8;
function homeBoardGame(x){
  const m = summary(x), T = x.teams, lead = leadOf(m), sit = gameSit(x, m);
  const row = s => `<div class="ms-row${m.fin && lead && lead !== s ? ' lose' : ''}">${markFor(T[s], 20)}<span class="ms-name">${esc(schoolName(T[s].name))}</span>${m.poss === s ? '<i class="sc-ball" title="Has the ball"></i>' : ''}<b>${m.pre ? '' : m.score[s]}</b></div>`;
  const side = `<div class="ms-st"><b>${esc(m.status)}</b>${sit ? `<span>${esc(sit.down)}</span><span>${esc(sit.at)}</span>` : ''}</div>`;
  const id = encodeURIComponent(x.id), href = hasStats(x) ? `?game=${id}` : m.pre ? `?preview=${id}` : '', cls = `ms-game${m.live ? ' live' : ''}`, inner = `<div class="ms-teams">${row('A')}${row('H')}</div>${side}`;
  return href ? `<a class="${cls}" href="${href}">${inner}</a>` : `<div class="${cls}">${inner}</div>`;
}
function homeBoard(only){
  const key = shownWeek(), rank = x => { const m = summary(x); return m.live ? (x.plays && x.plays.length ? 0 : 1) : m.fin ? 2 : 3; };
  const games = weekGames(key, false, true).filter(only || Boolean).map(x => [rank(x), x]).sort((a, b) => a[0] - b[0] || (a[0] === 2 ? (b[1].updated || 0) - (a[1].updated || 0) : 0)).slice(0, HOME_BOARD_GAMES).map(o => o[1]);
  if (!games.length) return allGames.list || scores.ready === key || only ? '' : `<section class="hcard ms" aria-busy="true"><h2 class="ms-hd">${esc(weekLabel(key))} Scoreboard</h2>
      <div class="ms-grid">${Array.from({length:HOME_BOARD_GAMES}, (_, i) => `<div class="ms-game"><div class="ms-teams">${[0, 1].map(j => `<div class="ms-row"><i class="sk sk-dot"></i><i class="sk" style="width:${SK_W[(2 * i + j) % 10]}%"></i></div>`).join('')}</div><i class="sk sk-st"></i></div>`).join('')}</div></section>`;
  return `<section class="hcard ms"><h2 class="ms-hd">${esc(weekLabel(key))} Scoreboard</h2>
      <div class="ms-grid">${games.map(homeBoardGame).join('')}</div>
      <a class="ms-all" href="?${SITE_AV ? 'avctl' : 'state'}=${key}">Complete scoreboard</a></section>`;
}
// ---------- the home page in the new look: quick links, the banner, how to track, the scoreboard, teams, leaders, standings (no Gamecast: Chuck took it off) ----------
const homeTable = (title, href, head, rows) => `<div><div class="nh-sh"><h2>${esc(title)}</h2><a href="${href}">More</a></div><table class="nh-t"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
function homeTeams(){
  if (!allGames.list || ST) return '';
  return `<section class="nh-sec"><div class="nh-sh"><h2>Butler County</h2><a href="?teams">All teams</a></div><div class="nh-row" style="--n:${COUNTY.length}">${COUNTY.map(n => { const r = shownRecord(n); return `<a class="nh-tm" href="?team=${encodeURIComponent(n)}"><span class="b">${markFor({name:n, abbr:shortName(n), color:'#4A4B4D'}, 68)}</span><b>${esc(n)}</b><i>${esc(r && r.rec || '')}</i></a>`; }).join('')}</div></section>`;
}
function homeLeaders(){
  if (!county.games) return '';
  const {players} = countyStats(countyGames());
  if (ST && !players.length) return '';
  return `<section class="nh-sec nh-3">${[['Passing', 'passing', p => p.pa > 0, p => p.py], ['Rushing', 'rushing', p => p.ru > 0, p => p.ry], ['Receiving', 'receiving', p => p.re > 0, p => p.rey]].map(([t, v, ok, val]) =>
    homeTable(t, `?${ST ? 'statestats' : 'stats'}=${v}`, '<th>Player</th><th class="r">Yards</th>', players.filter(ok).sort((a, b) => val(b) - val(a) || a.name.localeCompare(b.name)).slice(0, 5)
      .map(p => `<tr><td><a class="nh-who" href="${playerHref(p.name, p.team)}">${markFor({name:p.team, abbr:shortName(p.team), color:'#4A4B4D'}, 28)}<span>${esc(p.name)}<small>${esc(p.team)}</small></span></a></td><td class="r b">${val(p).toLocaleString()}</td></tr>`).join(''))).join('')}</section>`;
}
function homeStand(){
  if (!allGames.list || ST) return '';
  return `<section class="nh-sec nh-2">${AV_NAMES.map(d => homeTable(`AVCTL Division ${d}`, `${AV_SITE}?standings`, '<th>Team</th><th class="r">League</th><th class="r">Overall</th>', standingsRows(d).map(o => { const r = o.r;
    return `<tr><td><a class="nh-who" href="?team=${encodeURIComponent(o.name)}">${markFor({name:o.name, abbr:shortName(o.name), color:'#4A4B4D'}, 24)}<span>${esc(o.name)}</span></a></td><td class="r">${avRec(r.dw, r.dl, r.dt)}</td><td class="r b">${esc(o.rec && o.rec.rec || avRec(r.w, r.l, r.t))}</td></tr>`; }).join(''))).join('')}</section>`;
}
function renderHome(){
  if (ui.avhome) return renderAvHome();
  if (!ui.home) return;
  loadLogos(); loadStatsFile();
  const I = homeIcons(), gets = [['Gamecast', 'The live field, drive by drive, with each play drawn on it'], ['Box Score', 'Passing, rushing, receiving, kicking and scoring for both teams'], ['Play-by-Play', 'Every snap, grouped into drives'],
    ['Team Stats', 'The two teams side by side: yards, first downs, turnovers and more'], ['Its own link', 'Fans follow it live on any phone, with no app or sign-in']];
  const part = f => { try { return f(); } catch (e) { console.error(e); return ''; } };
  $('#board').innerHTML = `<div class="nh"><div class="nh-top">
    <section class="hcard nh-ql"><h2 class="h-rail">${homeIcon(I.link)}Quick Links</h2><nav class="h-links" aria-label="Quick links">${homeLinks().map(([t, h, d]) => `<a href="${esc(h)}">${homeIcon(d)}${esc(t)}</a>`).join('')}</nav></section>
    <section class="hcard nh-hero"><div class="nh-art">${ST ? '<img src="/press-row-live-plain.png" alt="Press Row Live">' : `<img src="/img/92be93d7e0a9.png" alt="Press Row Live">`}</div><div class="nh-bd"><span class="h-eyebrow">Press Row Live</span><h1>Track any high school football game, live</h1>
      <p>Log each play from the press box or the stands. The Gamecast, box score and stats build themselves as you go, and fans follow along with one link.</p>
      <div class="h-btns"><a class="h-btn primary" href="?tracker">Start tracking</a><a class="h-btn" href="#how">How it works</a><a class="h-btn" href="?state">Scoreboard</a></div></div></section>
    <div class="nh-how"><section class="hcard" id="how"><span class="h-eyebrow">How it works</span>
        <h2 class="h-sec">How to track a game</h2>
        <p class="h-p">Anyone can keep stats. All it takes is a phone or a laptop, a roster if you can get one, and a view of the field. You log what happened on each play; the site does the math.</p>
        <p class="h-p"><b>You keep stats on both teams, not just yours.</b> One person tracks the whole game — every snap by either side — and that one game gives both schools their box score, their team stats and their season numbers. Two people tracking the same game from opposite sides would make two half-games, not one good one.</p>
        <ol class="h-steps">
          <li><b>Sign in.</b> Open the <a href="?tracker">Game Tracker</a> and tap <b>Sign in to sync</b>, so your games follow you to every device and can go live.</li>
          <li><b>Start the game.</b> Open <b>Games</b> and choose <b>New game</b>, or tap a scheduled game in the scores strip and choose <b>Keep stats on this game</b>. Enter both schools, 11-man, 8-man or 6-man, and the rosters if you have them (a number and a name on each line, or pasted straight from a spreadsheet). A player who wears one number at home and another on the road goes in once, home number first: <b>7/82 Brett Lemonds</b>.</li>
          <li><b>Type the school’s full name, not initials.</b> “Free State”, not “FS”. The name box suggests schools as you type — take the suggestion, and the school’s helmet or logo and any roster already saved for it fill in on their own. Initials leave the game with a plain monogram and no roster. Use the same spelling when you paste a box score, so its stat lines land on the right team.</li>
          ${quietNow() ? '<li><b>It starts private.</b> Until the season starts in August, a new game is only yours: off the scoreboard, and out of the stats and records. For a real game, check <b>Make this game public</b> when you set it up, or tap <b>Private</b> → <b>Go live</b> later.</li>'
            : `<li><b>It goes live on its own.</b> Once you're signed in, a new game is on the scoreboard, with a link fans can follow. To keep one to yourself, check <b>Keep this game private</b> when you set it up, or tap <b>Live</b> → <b>Make private</b> later.</li>`}
          <li><b>Log every play by both teams</b>, typing shorthand or tapping buttons — whoever has the ball. The tracker follows possession for you, so you just record what happened. The Gamecast, box score, drives and stats build themselves as you go, for both schools.</li>
          <li><b>Finish.</b> End each quarter as it happens (<code>eoq</code> in shorthand, or the button under the play). When the fourth quarter ends, the game goes Final on every scoreboard.</li>
        </ol>
        </section></div>
    <aside class="nh-right">${homeBoard()}<section class="hcard nh-gets"><h2 class="h-rail">${homeIcon(I.shield)}Every game you track gets</h2><dl>${gets.map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join('')}</dl></section></aside></div>
    ${part(homeTeams)}${part(homeLeaders)}${part(homeStand)}
    <section class="nh-sec nh-modes"><div class="nh-sh"><h2>Ways to enter a play</h2></div><div class="h-modes">
          <div class="h-mode"><span class="h-tag">Fastest</span><h3>Shorthand</h3>
            <p>Type each play as one short line and press Enter. It’s built for a laptop in the press box: once you know it, you can keep up with a hurry-up offense. The line under the box shows how each play will read before you record it.</p>
            <table class="h-codes"><tbody>${HOME_CODES.map(([c, m]) => `<tr><td><code>${esc(c)}</code></td><td>${esc(m)}</td></tr>`).join('')}</tbody></table>
            <p class="h-note">Teams go by a letter of their short name (here A for Augusta and E for El Dorado); the tracker shows which letters right under the box. <b>td</b> always means somebody scored. The full list is under <b>Shorthand</b> in the tracker.</p></div>
          <div class="h-mode"><span class="h-tag blue">Easiest to learn</span><h3>Buttons</h3>
            <p>Tap through each play instead of typing. It’s the best fit on a phone, and a good way to learn the game flow before switching to shorthand.</p>
            <ol>
              <li>Under <b>Next play</b>, tap the kind of play: <b>Run</b>, <b>Pass</b>, <b>Punt</b>, <b>Field Goal</b>, <b>Penalty</b>, <b>Timeout</b> or <b>Note</b> (<b>Kickoff</b> when a team kicks off).</li>
              <li>Fill in the numbers: the ball carrier, or the passer and the receiver; the yards gained or lost; and the tackler if you saw it. The roster chips (#28, #22…) fill in a number with one tap.</li>
              <li>Check the preview, which says exactly how the play will read, then tap <b>Record play</b>.</li>
              <li>Made a mistake? <b>Undo last</b> takes back the latest play, and <b>Edit</b> on any play in the Play-by-Play fixes an older one. Everything after it updates.</li>
            </ol>
            <p class="h-note">In the tracker, <b>Use the full form instead</b> switches to buttons and <b>Back to quick entry</b> switches back. It remembers your choice, and you can switch in the middle of a drive.</p></div>
          <div class="h-mode"><span class="h-tag">Type it how you'd say it</span><h3>Plain English</h3>
            <p>The same box takes a sentence. Write the play the way you’d say it out loud and the tracker works it out — numbers for the players, words for the rest. It’s longer than shorthand but nothing to memorize, and you can mix the two on one line.</p>
            <table class="h-codes h-say"><tbody>${[
              ['3 runs for 9 yards tackled by 55', '#3 rush for 9 yards (#55)'],
              ['3 sacked for 10 yards by 54 3:55', '#3 sacked by #54 for a loss of 10, at 3:55'],
              ['7 pass complete to 88 for 15 yards', 'Completion to #88, first down if it gets there'],
              ['7 incomplete to 88', 'Incomplete, intended for #88'],
              ['7 intercepted by 24', 'Picked off by #24'],
              ['3 runs it in for a touchdown', 'Touchdown from wherever the ball is'],
              ['8 for 9 yards tackled by 55', 'Shortest of all: a number, the yards, the tackler'],
              ['19 punts, 11 returns 5, ball at E35', '#19 punts, #11 returns it 5 — you never work out how far the punt went'],
              ['1 caught the kickoff at the 8 and ran it to the 20', 'Same for kickoffs: the yard lines are the receiving team’s, and the kick’s distance fills itself in'],
              ['3 tackled in the end zone for a safety', 'A safety said plainly (7 sacked in the end zone works too)'],
              ['pen aug 15 personal foul', 'A penalty in words; add 1st for an automatic first down'],
              ['pen aug 5 false start declined', 'Declined: it goes on the log and nothing moves. Offsetting replays the down']
            ].map(([c, m]) => `<tr><td><code>${esc(c)}</code></td><td>${esc(m)}</td></tr>`).join('')}</tbody></table>
            <p class="h-note">Put the clock anywhere on the line (<code>3:55</code>) and the tackler after the play. A few things stay short because there’s no sentence for them: the extra point is <code>15 xp</code> or <code>15 kick good</code>, and a drive starts with <code>A ball at A35</code>.</p></div>
          <div class="h-mode"><span class="h-tag gray">After the game</span><h3>Paste a box score</h3>
            <p>No one at the game to keep stats? Copy the box score from the newspaper or the school and paste it in: tap the game in the scores strip and choose <b>Paste box score</b>, or tap <b>+ Score</b>, then <b>Paste a box score instead</b>.</p>
            <p>The line score, scoring summary and player stats fill in, the game opens to its Box Score, and its stats count toward the season totals.</p></div>
        </div>
      </section></div>`;
}


/* ================================================================
   Game Tracker start screen. When no game is under way (the last one
   just went final, or there's only the sample or a pasted box score),
   the tracker opens here instead of on the old game: start a new one,
   pick one off the schedule, or reopen a recent game to fix a play.
   ================================================================ */
// A game that isn't under way: the sample, a pasted box score, or one that's over.
// A game never started whose day has passed counts too: a phone kept opening a blank Carroll-Andover from the
// week before (Chuck, 2026-11-20).
const idleGame = x => !x || !!x.sample || !!x.box || (!(x.plays && x.plays.length) && gameDay(x) < new Date(new Date().setHours(0, 0, 0, 0))) || replay(x).st.final;

// This week's games still to come that nobody is keeping stats on yet; next week's once this week's are played.
function startSchedule(){
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const pick = k => weekGames(k).filter(x => x.kind === 'score' && !qsOver(x.per) && gameDay(x) >= today);
  const wk = weekKey(Date.now()), next = weekKey(fromYmd(wk).getTime() + WEEK_MS + 3 * 864e5);
  const now = pick(wk);
  return now.length ? {k:wk, list:now} : {k:next, list:pick(next)};
}

function renderStart(){
  const locked = typeof trackLocked === 'function' && trackLocked();
  const on = (!!ui.start || locked) && !ui.viewer;
  document.body.classList.toggle('starting', on);
  const box = $('#start'); if (!box) return;
  box.hidden = !on;
  if (!on) return;
  if (locked){
    box.innerHTML = `<div class="s-main"><section class="hcard s-hero"><span class="h-eyebrow">Game Tracker</span>
      <h1>Sign in to keep stats</h1>
      <p>${sync.state === 'error' && sync.err ? esc(sync.err) : 'Every game is kept in your account, so it’s on the site from the first play and never stuck on one phone or computer.'}</p>
      <div class="h-btns"><button type="button" class="h-btn primary" data-signin>Sign in with Google</button></div></section></div>`;
    return;
  }
  const sched = startSchedule();
  // Each school's logo stays with its name, so a long name wraps between the teams, not away from its logo.
  const matchup = T => `<span class="s-t">${markFor(T.A, 24)}${esc(T.A.name)}</span><em>at</em><span class="s-t">${markFor(T.H, 24)}${esc(T.H.name)}</span>`;
  const schedRows = sched.list.map(x => {
    const m = summary(x), when = `${dayShort(gameDay(x))}${x.time ? ' · ' + x.time : ''}`;
    return `<li><div class="s-teams"><b>${matchup(x.teams)}</b><span>${esc(when)}${m.pre ? '' : ' · ' + esc(m.status)}</span></div>
      <button type="button" class="s-go primary" data-qs-stats="${esc(x.id)}">Keep stats</button></li>`;
  }).join('');
  const mine = Object.values(db.games).filter(x => !x.sample).sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, 6);
  const mineRows = mine.map(x => {
    const st = replay(x).st, T = x.teams;
    const status = x.box ? 'Box score' : st.final ? (st.q > 4 ? 'Final/OT' : 'Final') : x.plays.length ? `In progress · ${perLabel(st.q)}` : 'Not started';
    const line = x.plays.length || x.box ? `${T.A.name} ${st.score.A}, ${T.H.name} ${st.score.H}` : `${T.A.name} at ${T.H.name}`;
    const date = gameDay(x).toLocaleDateString('en-US', {month:'short', day:'numeric'});
    return `<li><div class="s-teams"><b><span>${esc(line)}</span>${x.id === g.id ? '<i class="s-tag">Last game</i>' : ''}</b><span>${esc(date)} · ${esc(status)}</span></div>
      <button type="button" class="s-go" data-start-open="${esc(x.id)}">Open</button></li>`;
  }).join('');
  box.innerHTML = `<div class="s-main">
      <section class="hcard s-hero"><span class="h-eyebrow">Game Tracker</span>
        <h1>Start a new game</h1>
        <p>Set one up from scratch, pick a game off the schedule below, enter one that’s already been played, or bring in another crew’s gamecast.</p>
        <div class="h-btns"><button type="button" class="h-btn primary" data-open="new">New game</button>
          <button type="button" class="h-btn" data-box-new>Paste a box score</button>
          <button type="button" class="h-btn" data-qs-new>Add a score</button>
          ${sync.user && sync.user.uid === ADMIN_UID ? '<button type="button" class="h-btn" data-turbo="open">Import a game</button>' : ''}</div>
      </section>
      <section class="hcard"><h2 class="h-rail">On the schedule · ${esc(weekLabel(sched.k))}</h2>
        ${schedRows ? `<ul class="s-list">${schedRows}</ul>` : `<p class="h-note">Nothing left on the schedule for ${esc(weekLabel(sched.k))}. Start a new game, or add one with <b>Add a score</b>.</p>`}
      </section>
    </div>
    <aside class="s-side"><section class="hcard"><h2 class="h-rail">Your games</h2>
      ${mineRows ? `<ul class="s-list">${mineRows}</ul><p class="h-note">Open a game to look it over or fix a play. Every game is under <b>Games</b> too.</p>` : '<p class="h-note">Games you track show up here.</p>'}
    </section></aside>`;
}

// Open one of your games from the start screen.
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-start-open]'); if (!b) return;
  const x = db.games[b.dataset.startOpen]; if (!x) return;
  g = x; resetUi(); setCurrent(); refresh(); scrollTo(0, 0);
});

/* ================================================================
   Teams: an index of every school (?teams) and a page for each one
   (?team=<name>) with its record, schedule and results. The admin
   sets each team's record here once; from then on every final on the
   site adds to it, and the scoreboards show it on the team's games
   still to come.
   ================================================================ */
const TEAM_PAGE = (PAGE_Q.has('team') || PAGE_Q.has('teams')) && !PAGE_Q.has('stats');
const tpage = {edit:false, draft:null, sug:null, name:'', season:'', hist:{}, po:{}, poAll:false};

/* ---------- every shared game, for the schools' schedules and their records ---------- */
// The home page and BUCO Stats don't need it; the scoreboards, game pages, tracker and team pages do.
//
// History comes from season.json, a file the site serves itself: every shared game boiled down to who played,
// the score and whether it's final. It costs no database reads at all, which matters because this used to ask
// for every game on every page — 370-odd reads a visit, growing with the season. This week's games arrive live
// on top of it (watchWeek), so a score still moves the moment it changes.
const allGames = {list:null, idx:null, err:'', unsub:null, built:0, api:null, since:null};
// Called twice: once at page start with no database yet (the file needs none), and again when the database is
// ready, which is when the handful of games saved since the file was written can be asked for.
function watchAllGames(api){
  if (api) allGames.api = api;                 // kept, because the file usually lands after this is called
  if (allGames.unsub || ui.county){
    if (allGames.list) watchSince(allGames.api, allGames.built);
    return;
  }
  allGames.unsub = () => {};
  loadSeason(api);
}
// A snapshot game, shaped like the real thing so everything downstream reads it the same way.
function seasonGame(e){
  return {id:e.id, teams:{A:e.a, H:e.h}, date:e.date || '', kind:e.kind || '', wk:e.wk,
    opp:e.opp, sched:e.sched, per:e.per, clk:e.clk, time:e.time, updated:e.updated || 0,
    box:!!e.box, stats:!!e.stats, players:e.pl || null,
    snap:{fin:!!e.fin, live:!!e.live, status:e.status || '', q:e.q || 0, score:{A:+e.A || 0, H:+e.H || 0}}};
}
async function loadSeason(api){
  let d;
  // Only reading the file is worth falling back over. Anything that goes wrong drawing what it says is a bug to
  // see in the console, not a reason to throw the file away and ask the database for all 400 games again.
  try {
    const r = await dataFetch(DATA + '/season.json', {cache:'no-cache'});
    if (!r.ok) throw new Error(r.status);
    d = await r.json();
    if (!d || !Array.isArray(d.games) || !d.games.length) throw new Error('empty');
  } catch (e) {
    // No file, or it can't be read: ask the database for the games, the way this used to work.
    allGames.unsub = null;
    return watchAllGamesLive(api || allGames.api);
  }
  allGames.list = d.games.map(seasonGame); allGames.built = d.built || 0; allGames.err = '';
  indexGames(); recordsChanged();
  // And whatever has changed since the file was written. The database is usually ready before the file lands,
  // so the connection is taken from whichever call had one — waiting for this call's own `api` missed it, and
  // finals entered after the last rebuild never reached the team pages.
  watchSince(api || allGames.api, allGames.built);
}
// Anything saved since the snapshot was built — a box score pasted for an old week, a score corrected — read
// live and laid over it. It asks only for documents newer than the file, which on a normal day is a handful.
function watchSince(api, built){
  if (!api || !built || allGames.since) return;
  const {fsM, fsdb} = api;
  try {
    const q = fsM.query(fsM.collection(fsdb, 'pressbox'), fsM.where('public', '==', true), fsM.where('updated', '>', built));
    allGames.since = fsM.onSnapshot(q, snap => {
      let changed = false;
      // Only what changed: the rest are as they were, and reading every game's plays again on each save is slow.
      snap.docChanges().forEach(ch => {
        if (ch.type === 'removed') return;
        const d = ch.doc, v = d.data();
        if (!v || v.public !== true || otherSt(v)) return;
        const at = allGames.list.findIndex(x => x.id === d.id);
        if (v.deleted || !v.json){ if (at >= 0){ allGames.list.splice(at, 1); changed = true; } return; }
        let x; try { x = JSON.parse(v.json); } catch (e) { return; }
        if (!x.teams || !x.teams.A || !x.teams.H) return;
        x = Object.assign(x, {id:d.id});
        if (at >= 0) allGames.list[at] = x; else allGames.list.push(x);
        changed = true;
      });
      if (changed) calmly('records', () => { indexGames(); recordsChanged(); }, 4000);
    }, e => {
      // The query needs a composite index (public + updated). Until it exists, read every game the way this used
      // to: dearer, but a box score pasted for an old week still shows the moment it's saved.
      console.warn('Press Row Live: catch-up query refused, reading every game instead.', e && e.code);
      allGames.since = null; allGames.unsub = null; watchAllGamesLive(api);
    });
  } catch (e) { allGames.unsub = null; watchAllGamesLive(api); }
}

function watchAllGamesLive(api){
  if (allGames.unsub || !api) return;
  const {fsM, fsdb} = api;
  allGames.unsub = fsM.onSnapshot(fsM.query(fsM.collection(fsdb, 'pressbox'), fsM.where('public', '==', true), ...stOnly(fsM)), snap => {
    const out = [];
    snap.forEach(d => {
      const v = d.data(); if (v.deleted || !v.json || otherSt(v)) return;
      try { const x = JSON.parse(v.json); if (x.teams && x.teams.A && x.teams.H) out.push(Object.assign(x, {id:d.id})); } catch (e) {}
    });
    allGames.list = out; allGames.err = '';
    calmly('records', () => { indexGames(); recordsChanged(); }, 4000);
  }, () => { allGames.err = 'Can’t load the games right now. Reload to try again.'; allGames.list = allGames.list || []; renderTeamPage(); });
}
// Each school's games, one per week and opponent: the one with stats if there is one, else the newest copy.
function indexGames(){
  const idx = new Map();
  // The week showing is watched live, so its games are the current word on themselves: they replace the
  // snapshot's copy, which may have been written before tonight's result.
  const live = Object.entries(scores.docs || {}).map(([id, x]) => Object.assign({}, x, {id}));
  const byId = new Map();
  (allGames.list || []).forEach(x => byId.set(x.id, x));
  live.forEach(x => { if (x && x.teams && x.teams.A && x.teams.H) byId.set(x.id, x); });
  const have = [...byId.values()];
  [...have, ...schedMissing(have)].map(kpFill).forEach(x => {
    // Only a game the admin hid is left out; the other schools' games count even though they're off the scoreboards.
    if (isHidden(x)) return;
    const stats = x.stats != null ? !!x.stats : (x.kind !== 'score' && ((x.plays && x.plays.length) || !!x.box)), wk = x.wk || gameWeek(x);
    ['A', 'H'].forEach(side => {
      const opp = side === 'A' ? 'H' : 'A', k = canonSchool(x.teams[side].name), key = wk + '|' + canonSchool(x.teams[opp].name);
      let m = idx.get(k); if (!m) idx.set(k, m = {});
      const was = m[key];
      if (!was || (stats && !was.stats) || (stats === was.stats && (x.updated || 0) > (was.x.updated || 0))) m[key] = {x, side, opp, wk, stats, key};
    });
  });
  allGames.idx = idx; recCache.clear();
  pushLocalScores();   // anything added on this device that never went up
  // The bracket's games changed: once more with them in. Only once: two versions of the bracket that each bring
  // the other back would otherwise go round and round and freeze the page.
  if (!indexGames.again && bkSchedRefresh()){ indexGames.again = true; try { indexGames(); } finally { indexGames.again = false; } }
}
const schoolRows = name => Object.values((allGames.idx && allGames.idx.get(canonSchool(name))) || {}).sort((a, b) => gameDay(a.x) - gameDay(b.x));
// Whether a game is final and its score, worked out once per version of the game (a replay isn't free).
const finMemo = new Map();
function finalOf(x){
  // A snapshot game carries its result, so nothing is replayed to find it again.
  // A score typed in since (a quick score with its own numbers) wins over the file's — the same rule the scoreboard uses.
  if (x.snap && !(x.kind === 'score' && (x.A != null || x.H != null))) return {fin:x.snap.fin, live:x.snap.live, score:x.snap.score, status:x.snap.status, q:x.snap.q};
  const k = `${x.id}:${x.updated || 0}`;
  let v = finMemo.get(k);
  if (!v){ const m = summary(x); v = {fin:m.fin, live:m.live, score:m.score, status:m.status, q:m.q}; finMemo.set(k, v); }
  return v;
}

/* ---------- team records, kept by the admin ---------- */
// One shared list, like the hidden games: only the admin's account can change it, and anyone can read it.
const RECS_DOC = 'team-records' + stTag;
const teamRecs = {map:{}, api:null, unsub:null};
function watchTeamRecs(api){
  teamRecs.api = api;
  if (teamRecs.unsub) return;
  const {fsM, fsdb} = api;
  // Until the first record is saved there is no list, and reading it is refused: then there are no records.
  teamRecs.unsub = fsM.onSnapshot(fsM.doc(fsdb, 'pressbox', RECS_DOC), snap => {
    const d = snap.exists() ? snap.data() : null;
    let map = {}; if (d && d.owner === ADMIN_UID && !d.deleted){ try { map = JSON.parse(d.json).teams || {}; } catch (e) {} }
    teamRecs.map = map; recCache.clear(); recordsChanged();
  }, () => { teamRecs.unsub = null; });
}
function recordsChanged(){ renderScores(); renderScoreboard(); renderTeamPage(); renderStandings(); renderAvHome(); if (g && R && !ui.board) renderBoard(); }

// "3-1" or "3-1-1" as numbers, or null when it's something else (left as typed).
const parseRec = s => { const m = String(s || '').trim().match(/^(\d+)\s*-\s*(\d+)(?:\s*-\s*(\d+))?$/); return m ? [+m[1], +m[2], +(m[3] || 0)] : null; };
const fmtRec = ([w, l, t]) => `${w}-${l}${t ? '-' + t : ''}`;
// The record as shown: what the admin saved, plus every final on the site since. Saving notes the finals already on
// the site (those are in what was typed); after that a final counts if it's dated on or after the day it was saved.
const recCache = new Map();
function shownRecord(name, thru){
  const k0 = name && canonSchool(name); if (!k0) return null;
  const k = thru ? `${k0}|${thru}` : k0;
  if (recCache.has(k)) return recCache.get(k);
  // A game already played shows the record as it stood that week, so a Week 1 final doesn't read Week 3's record.
  const upTo = r => !thru || r.wk <= thru;
  const base = teamRecs.map[k0]; let out = null;
  if (base){
    out = {rec:base.rec || '', home:base.home || '', away:base.away || ''};
    if (allGames.idx){
      const seen = new Set(base.seen || []), from = new Date(base.asOf || base.updated || 0); from.setHours(0, 0, 0, 0);
      const P = {rec:parseRec(base.rec), home:parseRec(base.home), away:parseRec(base.away)};
      schoolRows(name).forEach(r => {
        if (seen.has(r.key) || gameDay(r.x) < from || !upTo(r)) return;
        const f = finalOf(r.x); if (!f.fin) return;
        const a = f.score[r.side], b = f.score[r.opp], i = a > b ? 0 : a < b ? 1 : 2;
        [P.rec, neutralGame(r.x) ? null : r.side === 'H' ? P.home : P.away].forEach(p => { if (p) p[i]++; });
      });
      ['rec', 'home', 'away'].forEach(kk => { if (P[kk]) out[kk] = fmtRec(P[kk]); });
    }
  } else if (allGames.idx){
    // No record set: tally every final on the site, overall and home or away. A pasted box score is a final
    // like any other, so it counts. For a school whose whole schedule isn't here this is the record as far as
    // the site knows, and its page says so.
    const T = {rec:[0, 0, 0], home:[0, 0, 0], away:[0, 0, 0]}; let n = 0;
    schoolRows(name).forEach(r => {
      const f = finalOf(r.x); if (!f.fin || !upTo(r)) return;
      const a = f.score[r.side], b = f.score[r.opp], i = a > b ? 0 : a < b ? 1 : 2;
      T.rec[i]++; if (!neutralGame(r.x)) (r.side === 'H' ? T.home : T.away)[i]++; n++;
    });
    if (n) out = {rec:fmtRec(T.rec), home:fmtRec(T.home), away:fmtRec(T.away)};
  }
  recCache.set(k, out);
  return out;
}
async function saveTeamRecord(name, rec){
  if (!ui.admin || !teamRecs.api) return toast('Sign in on the Game Tracker to edit records');
  const map = Object.assign({}, teamRecs.map), k = canonSchool(name);
  if (rec.rec || rec.home || rec.away){
    const seen = schoolRows(name).filter(r => finalOf(r.x).fin).map(r => r.key);
    map[k] = Object.assign({name}, rec, {asOf:Date.now(), seen, updated:Date.now()});
  } else delete map[k];
  teamRecs.map = map; recCache.clear(); recordsChanged();
  const {fsM, fsdb} = teamRecs.api;
  try {
    await putDoc(fsM, fsM.doc(fsdb, 'pressbox', RECS_DOC), {owner:ADMIN_UID, updated:Date.now(), public:true, kind:'records',
      title:'Team records', json:JSON.stringify({teams:map})});
    toast('Record saved');
    if (!teamRecs.unsub) watchTeamRecs(teamRecs.api);   // the first save makes the list: follow it from now on
  } catch (e) { toast('Couldn’t save that. Sign in on the Game Tracker, then try again.'); }
}
// Wipe the typed records: from then on every school's record is the finals the site has, which is what a
// pasted box score feeds. Nothing else is touched — the games, their scores and their stats stay as they are.
async function clearTeamRecords(){
  if (!ui.admin || !teamRecs.api) return toast('Sign in on the Game Tracker first');
  const n = Object.keys(teamRecs.map || {}).length;
  if (!n) return toast('No typed records to clear');
  if (ui.confirm !== 'recs'){ ui.confirm = 'recs'; if (ui.dlg === 'schools') dlg().innerHTML = dlgSchools(); return toast(`Clear ${n} typed record${n === 1 ? '' : 's'}? Tap again`); }
  ui.confirm = null;
  const {fsM, fsdb} = teamRecs.api;
  try {
    // Save first, then forget them here: a refused write must not leave the screen saying they are gone.
    await putDoc(fsM, fsM.doc(fsdb, 'pressbox', RECS_DOC), {owner:ADMIN_UID, updated:Date.now(), public:true, kind:'records',
      title:'Team records', json:JSON.stringify({teams:{}})});
    teamRecs.map = {}; recCache.clear(); recordsChanged();
    toast(`Cleared ${n} typed record${n === 1 ? '' : 's'}`);
  } catch (e) { toast('Couldn’t clear those. Sign in on the Game Tracker, then try again.'); }
  if (ui.dlg === 'schools') dlg().innerHTML = dlgSchools();
}
const recParts = r => r ? [r.rec, r.home && `${r.home} Home`, r.away && `${r.away} Away`].filter(Boolean) : [];

/* ---------- the pages ---------- */
async function startTeamPage(){
  ui.viewer = true; ui.teamPage = true; document.body.classList.add('viewer', 'bpage');
  $('#board').hidden = false;
  loadLogos();   // the school list: without it "Haysville Campus" and "Campus" are two different schools
  loadRatings();  // so a school's own KPreps spelling can be found for its past seasons
  renderTeamPage();
  // The admin's own devices sign in here too, for Edit record.
  let admin = false; try { admin = localStorage.getItem('pressbox.admin') === '1'; } catch (e) {}
  try {
    const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-`;
    const [appM, fsM, authM] = await Promise.all(['app', 'firestore', ...(admin ? ['auth'] : [])].map(m => import(base + m + '.js')));
    const app = appM.initializeApp(firebaseConfig);
    if (authM) authM.onAuthStateChanged(await authFor(authM, app), u => { ui.admin = !!u && u.uid === ADMIN_UID; renderTeamPage(); });
    const fsdb = fsM.getFirestore(app);
    scoresReady({fsM, fsdb});   // the scores strip, the records and every shared game
    watchRosters({fsM, fsdb});  // and the rosters scorers have shared, for the roster card
  } catch (e) { allGames.err = 'Can’t reach the games. Check your connection and reload.'; allGames.list = []; renderTeamPage(); }
}

// Past seasons for a school, when this site has them on file.
function teamHistory(name){
  const k = logoSlug(name); if (!k) return null;
  if (tpage.hist[k] === undefined){
    tpage.hist[k] = null;
    fetchHistory(name, d => { tpage.hist[k] = d || false; renderTeamPage(); });
  }
  return tpage.hist[k] || null;
}

function renderTeamPage(){
  if (ui.bracket) renderBracket();     // the bracket reads the same games
  if (ui.preview) renderPreview();
  if (!ui.teamPage) return;
  const name = PAGE_Q.get('team');
  $('#board').innerHTML = name ? teamPageHtml(name) : teamsIndexHtml();
}

// Every 11-man school in Kansas (6A-1A, KPreps' 2026 list, in this site's names), so the Teams page has each one
// whether or not a game of theirs is on the site yet. Printed by .github/kp/eleven.py.
const ELEVEN_MAN = ST ? [] : [
  "Abilene", "Andale", "Anderson County", "Andover", "Andover Central", "Arkansas City", "Atchison", "Atchison County",
  "Augusta", "Baldwin", "Basehor-Linwood", "Baxter Springs", "Belle Plaine", "Beloit", "Bishop Carroll", "Bishop Miege",
  "Bishop Ward", "Blue Valley", "Blue Valley North", "Blue Valley Northwest", "Blue Valley Southwest", "Blue Valley West", "Bluestem", "Bonner Springs",
  "Buhler", "Burlington", "Campus", "Caney Valley", "Central Heights", "Centralia", "Chanute", "Chaparral",
  "Chapman", "Cheney", "Cherryvale", "Cimarron", "Circle", "Clay Center", "Clearwater", "Colby",
  "Columbus", "Concordia", "Conway Springs", "Council Grove", "De Soto", "Derby", "Dodge City", "Doniphan West",
  "Douglass", "Eisenhower", "El Dorado", "Ellinwood", "Ellsworth", "Emporia", "Eudora", "Eureka",
  "Field Kindley", "Fort Scott", "Fredonia", "Frontenac", "Galena", "Garden City", "Garden Plain", "Gardner Edgerton",
  "Girard", "Goddard", "Goodland", "Great Bend", "Halstead", "Harmon", "Haven", "Hayden",
  "Hays", "Hesston", "Hiawatha", "Highland Park", "Hillsboro", "Hoisington", "Holcomb", "Holton",
  "Horton", "Hugoton", "Humboldt", "Hutch Trinity", "Hutchinson", "Independence", "Inman", "Iola",
  "Jackson Heights", "Jayhawk-Linn", "Jefferson County North", "Jefferson West", "Junction City", "KC Sumner", "Kapaun Mt Carmel", "Kingman",
  "Labette County", "Lakin", "Lansing", "Larned", "Lawrence", "Lawrence Free State", "Leavenworth", "Liberal",
  "Louisburg", "Lyons", "Maize", "Maize South", "Manhattan", "Maranatha", "Marion", "Marysville",
  "Maur Hill-Mount", "McLouth", "McPherson", "Medicine Lodge", "Mill Valley", "Minneapolis", "Mission Valley", "Moundridge",
  "Mulvane", "Nemaha Central", "Neodesha", "Newton", "Nickerson", "Northeast-Arma", "Norton",
  "Olathe East", "Olathe North", "Olathe Northwest", "Olathe South", "Olathe West", "Olpe", "Onaga", "Osage City",
  "Osawatomie", "Oskaloosa", "Ottawa", "Paola", "Parsons", "Perry-Lecompton", "Phillipsburg", "Piper",
  "Pittsburg", "Plainville", "Pleasant Ridge", "Prairie View", "Pratt", "Remington", "Republic County", "Riley County",
  "Riverside", "Riverton", "Rock Creek", "Rose Hill", "Rossville", "Royal Valley", "Russell", "Sabetha",
  "Sacred Heart", "Salina Central", "Salina South", "Santa Fe Trail", "Schlagle", "Scott City", "Seaman", "Sedgwick",
  "Shawnee Heights", "Shawnee Mission East", "Shawnee Mission North", "Shawnee Mission Northwest", "Shawnee Mission South", "Shawnee Mission West", "Silver Lake", "Smith Center",
  "Smoky Valley", "Southeast of Saline", "Southwestern Heights", "Spring Hill", "St James", "St Mary's Colgan", "St Marys", "St Thomas Aquinas",
  "Sterling", "Syracuse", "Thomas More Prep", "Tonganoxie", "Topeka High", "Topeka West", "Turner", "Ulysses",
  "Uniontown", "Valley Center", "Valley Falls", "Valley Heights", "Wabaunsee", "Wamego", "Washburn Rural", "Washington",
  "Wellington", "Wellsville", "West Franklin", "Wichita Collegiate", "Wichita East", "Wichita Heights", "Wichita North", "Wichita Northwest", "Wichita South",
  "Wichita Southeast", "Wichita Trinity", "Wichita West", "Winfield", "Wyandotte",
];
// The playoff round a game was, from its week (KSHSAA football manual, "Playoff round designations"): 11-man's
// week 9 is the first bracketed game, then every class plays Regional, Sectional, Sub-State and State in weeks
// 10-13. 8-man's week 9 is still the regular season. The same weeks held every season from 2021 on.
const ROUND_OF_WEEK = {9:'Round 1', 10:'Regional', 11:'Sectional', 12:'Sub-State', 13:'State'};
const isEleven = name => ELEVEN_MAN.some(s => canonSchool(s) === canonSchool(name));
function roundOf(day, school){
  const n = weekNum(weekKey(day.getTime()));
  if (ST) return PLAYOFFS[n - REG_WEEKS - 1] || '';
  return n === 9 && !isEleven(school) ? '' : ROUND_OF_WEEK[n] || '';
}
const roundTag = r => r ? `<span class="tp-rnd">${esc(r)}</span>` : '';
/* ---------- playoff history: every playoff game the school has played, 1969 on (.github/kp/playoffs.py) ---------- */
function teamPlayoffs(name){
  const k = logoSlug(name); if (!k) return null;
  if (tpage.po[k] === undefined){
    tpage.po[k] = null;
    dataFetch(`${DATA}/playoffs/${k}.json`, {cache:'no-cache'}).then(x => x.ok ? x.json() : false)
      .then(d => { tpage.po[k] = d || false; renderTeamPage(); }).catch(() => { tpage.po[k] = false; });
  }
  return tpage.po[k] || null;
}
const PO_VIEW = PAGE_Q.has('playoffs');   // the team page's Playoff history page
const PO_CLASS = {'8M':'8-Man', '8M-I':'8-Man I', '8M-II':'8-Man II', '6M':'6-Man', '4A-I':'4A-I', '4A-II':'4A-II'};
function poFinish(s){
  const g = s.g[s.g.length - 1];
  // the title game is "State" (KPreps, and 1969-74) or "Finals" (1975-2009)
  if (g.r === 'State' || g.r === 'Finals') return g.w ? 'State champion' : 'State runner-up';
  if (g.r === 'Third place') return g.w ? 'Third place' : 'Fourth place';
  return g.w ? `Won ${g.r}` : `Lost in ${g.r}`;
}
function playoffCard(name){
  const P = teamPlayoffs(name);
  if (!P) return `<section class="bcard"><h2 class="tp-h">Playoff History</h2>${tpage.po[logoSlug(name)] === false ? '<p class="bempty">No playoff games on file.</p>' : skelList(4, 2)}</section>`;
  if (!P.seasons || !P.seasons.length) return '';
  const games = P.seasons.flatMap(s => s.g), w = games.filter(g => g.w === 1).length, l = games.filter(g => g.w === 0).length;
  const titles = P.seasons.filter(s => poFinish(s) === 'State champion').map(s => s.y).sort((a, b) => a - b);
  const second = P.seasons.filter(s => poFinish(s) === 'State runner-up').length;
  const box = (v, label) => `<div class="tp-rec"><b>${v}</b><span>${label}</span></div>`;
  const opp = g => g.p ? `<a href="?team=${encodeURIComponent(g.o)}">${esc(g.o)}</a>` : esc(g.o);
  const shown = P.seasons;
  const rows = shown.map(s => { const f = poFinish(s);
    return `<tr${f === 'State champion' ? ' class="po-champ"' : ''}><td class="po-y">${s.y}</td><td class="po-c">${esc(PO_CLASS[s.c] || s.c)}</td><td class="po-f">${esc(f)}</td>
      <td class="po-g">${s.g.map(g => `<div><b class="${g.w === 1 ? 'w' : g.w === 0 ? 'l' : ''}">${g.w === 1 ? 'W' : g.w === 0 ? 'L' : 'T'}</b> ${g.def ? 'def.' : g.w === 0 ? `${g.them ?? '?'}-${g.us ?? '?'}` : `${g.us ?? '?'}-${g.them ?? '?'}`}${g.ot ? ' (OT)' : ''} ${g.loc === 'a' ? 'at' : 'vs'} ${opp(g)}${g.loc === 'n' && g.at ? `<span class="po-at">at ${esc(g.at)}</span>` : ''}<span class="tp-rnd">${esc(g.r)}</span></div>`).join('')}</td></tr>`; }).join('');
  return `<section class="bcard"><h2 class="tp-h">Playoff History</h2>
    <div class="tp-recs po-recs">${box(P.seasons.length, 'Appearances')}${box(`${w}-${l}`, 'Record')}${box(titles.length, 'State titles')}${box(second, 'Runner-up')}${['h', 'a', 'n'].map((k, i) => { const gs = games.filter(g => (g.loc || 'n') === k);   /* where it's not known yet: neutral for now (Chuck) */ return box(`${gs.filter(g => g.w === 1).length}-${gs.filter(g => g.w === 0).length}`, ['Home', 'Away', 'Neutral'][i]); }).join('')}</div>
    ${titles.length ? `<p class="po-titles">${titles.map(y => `<b>${y}</b>`).join(' ')}</p>` : ''}
    <div class="tbl-x"><table class="tp-sched po-tbl"><tbody>${rows}</tbody></table></div>
    </section>`;
}
// Everyone but the county: the county's opponents, the AVCTL, and any school that turns up in a game someone has kept —
// a school joins this list the moment its first game does.
function otherTeams(){
  const county = new Set(COUNTY.map(canonSchool)), named = new Map();
  const add = n => { const k = n && canonSchool(n); if (!k || county.has(k) || named.has(k)) return; named.set(k, schoolName(n)); };
  Object.keys(SCHOOL_INFO).forEach(add);
  AVCTL.forEach(add);
  ELEVEN_MAN.forEach(add);
  (allGames.list || []).forEach(x => ['A', 'H'].forEach(sd => add(x.teams[sd] && x.teams[sd].name)));
  return [...named.values()].sort((a, b) => a.localeCompare(b));
}
// Any team's page from any other's, without going back to the Teams page (Chuck, 2026-11-01).
function teamPicker(name){
  const list = (SITE_AV ? AV_NAMES.flatMap(d => AVCTL_DIV[d]) : [...COUNTY, ...otherTeams()]).slice().sort((a, b) => a.localeCompare(b));
  const k = canonSchool(name), all = list.some(n => canonSchool(n) === k) ? list : [name, ...list];
  return `<select class="c-sel tp-jump" id="tp-jump" aria-label="Team">${all.map(n => `<option value="${esc(n)}"${canonSchool(n) === k ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
}
function teamsIndexHtml(){
  document.title = `Teams · ${SITE_TITLE}`;
  // The AVCTL site: the league's schools, by division.
  if (SITE_AV) return `<section class="bcard bhead"><div class="bhead-top"><h1>Teams</h1></div></section>`
    + AV_NAMES.map(d => `<section class="bcard"><h2 class="tp-h">Division ${d}</h2><div class="tp-grid">${AVCTL_DIV[d].map(n => { const r = recParts(shownRecord(n));
      return `<a class="tp-card" href="?team=${encodeURIComponent(n)}">${markFor({name:n, abbr:shortName(n), color:'#4A4B4D'}, 56)}<b>${esc(n)}</b>${r.length ? `<span>${esc(r[0])}</span>` : ''}</a>`; }).join('')}</div></section>`).join('');
  // A state's schools, one class at a time, by district.
  if (ST){
    const names = ST.classes.map(c => c[1]);
    if (!names.includes(stand.cls)){ const q = PAGE_Q.get('class'); stand.cls = names.includes(q) ? q : names[0]; }
    return `<section class="bcard bhead"><div class="bhead-top"><h1>${esc(ST_LABEL)} Teams</h1></div>
      <div class="c-pills st-cls">${names.map(n => `<button type="button"${n === stand.cls ? ' class="on"' : ''} data-stcls="${esc(n)}">${stClsTxt(n)}</button>`).join('')}</div></section>
      ${LEAGUES.filter(l => l.cls === stand.cls).map(l => `<section class="bcard"><h2 class="tp-h">${esc(l.short)}</h2><div class="tp-grid">${l.teams.map(n => { const r = recParts(shownRecord(n));
        return `<a class="tp-card" href="?team=${encodeURIComponent(n)}">${markFor({name:n, abbr:shortName(n), color:listColor(n) || '#4A4B4D'}, 56)}<b>${esc(n)}</b>${r.length ? `<span>${esc(r[0])}</span>` : ''}</a>`; }).join('')}</div></section>`).join('')}`;
  }
  // The teams the county plays, each with its whole schedule on the site (their own opponents aren't listed: the site
  // has only their games against these teams).
  const others = otherTeams();
  const card = (n, size) => { const r = recParts(shownRecord(n));
    return `<a class="tp-card" href="?team=${encodeURIComponent(n)}">${markFor({name:n, abbr:shortName(n), color:'#4A4B4D'}, size)}<b>${esc(n)}</b>${r.length ? `<span>${esc(r[0])}</span>` : ''}</a>`; };
  return `<section class="bcard bhead"><div class="bhead-top"><h1>Teams</h1></div></section>
    <section class="bcard"><h2 class="tp-h">Butler County</h2><div class="tp-grid">${COUNTY.map(n => card(n, 56)).join('')}</div></section>
    <section class="bcard"><h2 class="tp-h">Every other team</h2>${allGames.err ? `<p class="bempty">${esc(allGames.err)}</p>` : ''}
      <div class="tp-grid small">${others.map(n => card(n, 28)).join('')}</div></section>`;
}

function teamPageHtml(nameIn){
  const k = canonSchool(nameIn), rows = schoolRows(nameIn), any = rows[0], tm = any ? any.x.teams[any.side] : null;
  const roster = rosterFor(nameIn) || rosterFromGames(nameIn);
  const lib = (logoLib.list || []).find(t => logoSlug(t.name) === k);
  const name = COUNTY.find(n => canonSchool(n) === k) || (lib && lib.name) || (tm && tm.name) || nameIn;
  tpage.name = name; document.title = `${name}${PO_VIEW ? ' Playoff History' : ''} · ${SITE_TITLE}`;
  const inCounty = COUNTY.some(n => canonSchool(n) === k), r = shownRecord(name);
  const mark = {name, abbr:(tm && tm.abbr) || shortName(name), color:(tm && tm.color) || listColor(name) || '#4A4B4D'};
  // The record from the finals on the site, offered when entering one (it misses any game that isn't on the site).
  const c = {w:0, l:0, t:0, hw:0, hl:0, aw:0, al:0};
  rows.forEach(({x, side, opp}) => {
    const f = finalOf(x); if (!f.fin) return;
    const a = f.score[side], b = f.score[opp], res = a > b ? 'w' : a < b ? 'l' : 't';
    c[res]++; if (res !== 't' && !neutralGame(x)) c[(side === 'H' ? 'h' : 'a') + res]++;
    c.pf = (c.pf || 0) + +a; c.pa = (c.pa || 0) + +b;
  });
  const f2 = (w, l, t) => `${w}-${l}${t ? '-' + t : ''}`;
  tpage.sug = {rec:f2(c.w, c.l, c.t), home:f2(c.hw, c.hl), away:f2(c.aw, c.al)};
  const val = kk => esc(tpage.draft && kk in tpage.draft ? tpage.draft[kk] : (r && r[kk]) || '');
  const recBox = (kk, label) => `<div class="tp-rec"><b>${esc((r && r[kk]) || '–')}</b><span>${label}</span></div>`;
  const form = ui.admin && tpage.edit ? `<div class="tp-form">
      <div class="row">${[['rec', 'Overall', '3-1'], ['home', 'Home', '2-0'], ['away', 'Away', '1-1']].map(([kk, l, ph]) =>
        `<div class="fld"><label class="eyebrow" for="tp-${kk}">${l}</label><input class="inp" id="tp-${kk}" maxlength="9" autocomplete="off" value="${val(kk)}" placeholder="${ph}"></div>`).join('')}</div>
      <p class="h-note">From the finals on the site: <b>${esc(tpage.sug.rec)}</b> (${esc(tpage.sug.home)} home, ${esc(tpage.sug.away)} away). <button type="button" class="linkbtn" data-tp-use>Use these</button></p>
      <div class="tp-acts"><button type="button" class="btn primary" data-tp-save>Save record</button><button type="button" class="btn" data-tp-cancel>Cancel</button>
        ${teamRecs.map[k] ? '<button type="button" class="btn" data-tp-clear>Clear it (use the tally)</button>' : ''}</div>
      <p class="h-note">Records tally themselves from the results on the site. Set one here only to correct it (say, for a game that isn’t on the site); from then on each new final adds to it. It shows on the scoreboards on ${esc(name)}’s games still to come, and a record typed into one game wins for that game.</p></div>` : '';
  const now = {w:0, l:0, t:0};
  const sched = rows.map(({x, side, opp, wk, stats}) => {
    const m = finalOf(x), o = x.teams[opp], a = m.score[side], b = m.score[opp];
    const res = m.fin ? `<b class="${a > b ? 'w' : a < b ? 'l' : ''}">${a > b ? 'W' : a < b ? 'L' : 'T'}</b> ${a}-${b}${m.q > 4 ? ' (OT)' : ''}`
      : m.live ? `<span class="live">${esc(m.status)}</span> ${a}-${b}` : esc(dayShort(gameDay(x)));
    const go = stats ? `<a class="tp-go" href="?game=${encodeURIComponent(x.id)}${x.box ? '&amp;tab=box' : ''}">${x.box ? 'Box Score' : 'Gamecast'}</a>` : '';
    // The admin can fix a scheduled game or quick score right here (a game with stats is edited through the game).
    const edit = ui.admin && x.kind === 'score', open = edit && tpage.editing && tpage.editing.id === x.id;
    const cell = edit ? `<button type="button" class="tp-res-btn" data-tp-score="${esc(x.id)}" data-side="${side}" title="Edit the score">${res}</button>` : res;
    const d = tpage.sdraft || {}, val = (k, v) => esc(String(d[k] != null ? d[k] : m.fin ? v : ''));
    const form = open ? `<tr class="tp-edit-row"><td colspan="5"><div class="tp-score-form">
        <label>${esc(x.teams[side].name)}<input class="inp" id="tp-s-mine" inputmode="numeric" maxlength="3" autocomplete="off" value="${val('mine', a)}"></label>
        <label>${esc(o.name)}<input class="inp" id="tp-s-opp" inputmode="numeric" maxlength="3" autocomplete="off" value="${val('opp', b)}"></label>
        <label class="tp-ot"><input type="checkbox" id="tp-s-ot"${(d.ot != null ? d.ot : x.per === 'fot') ? ' checked' : ''}> OT/F</label>
        <a class="btn" href="?tracker&amp;box=${encodeURIComponent(x.id)}">Paste box score</a>
        <button type="button" class="btn primary" data-tp-score-save>Save final</button>
        ${m.fin ? '<button type="button" class="btn" data-tp-score-clear>Not played yet</button>' : ''}
        <button type="button" class="btn" data-tp-score-cancel>Cancel</button>
        ${tpage.removing === x.id
          ? `<span class="tp-rm-ask">Take ${esc(x.teams.A.name)} at ${esc(x.teams.H.name)} off every schedule?
             <button type="button" class="btn danger" data-tp-remove-yes>Remove</button><button type="button" class="linkbtn" data-tp-remove-no>Keep it</button></span>`
          : '<button type="button" class="btn danger" data-tp-remove>Remove game</button>'}</div></td></tr>` : '';
    if (m.fin) now[a > b ? 'w' : a < b ? 'l' : 't']++;
    // Before kickoff the record's spot links to the game's pregame page; a final (or a game someone is tracking) takes it over.
    const runNow = m.fin ? `${now.w}-${now.l}${now.t ? '-' + now.t : ''}`
      : !m.live && !stats ? `<a class="tp-go" href="?preview=${encodeURIComponent(x.id)}">Preview</a>` : '';
    const rnd = roundOf(gameDay(x), name);
    return `<tr><td class="wk">${esc(weekLabel(wk))}</td><td class="opp"><em>${side === 'A' && !neutralWeek(wk) ? 'at' : 'vs'}</em><a href="?team=${encodeURIComponent(schoolName(o.name))}">${markFor(o, 24)}${esc(schoolName(o.name))}</a>${roundTag(rnd)}</td>
      <td class="res">${cell}</td><td class="tp-run">${runNow}</td><td class="lnk">${go}</td></tr>${form}`;
  }).join('');
  // Earlier seasons, from KPreps: a year to pick, and that year's games in place of this season's.
  // This season is the site's own games, up top; KPreps' copy of the same year would only repeat it.
  const H = teamHistory(name), thisYear = String(new Date().getFullYear());
  const years = H && H.seasons ? Object.keys(H.seasons).filter(y => y !== thisYear).sort((a, b) => b - a) : [];
  if (tpage.season && !years.includes(tpage.season)) tpage.season = '';
  const seasonPick = years.length ? `<div class="tp-season"><label class="eyebrow" for="tp-season">Season</label>
      <select class="inp" id="tp-season"><option value=""${tpage.season ? '' : ' selected'}>${thisYear} (this season)</option>
      ${years.map(y => `<option value="${y}"${tpage.season === y ? ' selected' : ''}>${y}</option>`).join('')}</select></div>` : '';
  const S = tpage.season && H && H.seasons[tpage.season];
  const pastRec = S ? S.record : '';
  // Points a game for and against, under the record (Chuck, 2026-10-24: "PPG: PPA:"), from the season's played games.
  // A past season reads its file; this one, the finals on the site (the tally above).
  const pg = S ? (S.games || []).filter(g => g.us != null && g.them != null) : [];
  const pts = S ? [pg.length, pg.reduce((n, g) => n + +g.us, 0), pg.reduce((n, g) => n + +g.them, 0)] : [c.w + c.l + c.t, c.pf || 0, c.pa || 0];
  const ppg = pts[0] ? `<div class="tp-ppg"><span>PPG <b>${(pts[1] / pts[0]).toFixed(1)}</b></span><span>PPA <b>${(pts[2] / pts[0]).toFixed(1)}</b></span></div>` : '';
  const run = {w:0, l:0, t:0};   // the record as it stood after each game
  const past = S ? (S.games || []).map(g => {
    const played = g.us != null;
    if (played) run[g.us > g.them ? 'w' : g.us < g.them ? 'l' : 't']++;
    const res = played ? `<b class="${g.us > g.them ? 'w' : g.us < g.them ? 'l' : ''}">${g.us > g.them ? 'W' : g.us < g.them ? 'L' : 'T'}</b> ${g.us}-${g.them}${g.ot ? ' (OT)' : ''}` : '&#8212;';
    const opp = schoolName(g.opp) || g.opp, md = String(g.date || '').match(/^(\d{1,2})\/(\d{1,2})/);
    // Seasons before KPreps (2000-2007, kansashsfootballhistory.com) have no dates or sides; a playoff game says so.
    const rnd = md ? roundOf(new Date(+tpage.season, +md[1] - 1, +md[2]), name) : g.po ? 'Playoffs' : '';
    return `<tr><td class="wk">${esc(g.date || '')}</td>
      <td class="opp"><em>${g.at === 'away' ? 'at' : g.at ? 'vs' : ''}</em><a href="?team=${encodeURIComponent(schoolName(opp))}">${markFor({name:opp, abbr:shortName(opp), color:'#4A4B4D'}, 24)}${esc(schoolName(opp))}</a>${roundTag(rnd)}</td>
      <td class="res">${res}</td><td class="lnk tp-run">${played ? `${run.w}-${run.l}${run.t ? '-' + run.t : ''}` : ''}</td></tr>`;
  }).join('') : '';

  return `<section class="bcard tp-head">
      <div class="tp-id">${markFor(mark, 72)}<div><h1>${esc(name)}</h1>${(s => s ? `<p class="tp-sub">${esc(s)}</p>` : '')([listMascot(name).toUpperCase(), schoolLine(name)].filter(Boolean).join(' | '))}</div></div>
      <div class="tp-recwrap"><div class="tp-recs">${recBox('rec', 'Overall')}${recBox('home', 'Home')}${recBox('away', 'Away')}</div>${ppg}</div>
      <div class="tp-tools">${teamPicker(name)}${ui.admin && !tpage.edit ? `<button type="button" class="bhide" data-tp-add-game>Add a game</button>` : ''}</div>
      ${form}
      ${inCounty || rows.some(r => r.stats) || roster || ui.admin ? (() => {
        // Butler County has its own stats pages; every other school's numbers live on State Stats. On the AVCTL site
        // only the league's schools have stats pages.
        const av = SITE_AV && avctlOf(name);
        const p = av ? '?avstats' : inCounty ? '?stats' : '?statestats', t = av ? '?avstats=team' : inCounty ? '?stats=team' : '?statestats=team';
        const q = encodeURIComponent(av || name);
        const stats = (SITE_AV ? !!av : inCounty || rows.some(r => r.stats))
          ? `<a class="h-btn" href="${p}&amp;team=${q}">Player stats</a><a class="h-btn" href="${t}&amp;team=${q}">Team stats</a>` : '';
        // The playoff history is a page of its own (?team=…&playoffs), with a way back to the schedule.
        const P = teamPlayoffs(name), here = `?team=${encodeURIComponent(name)}`;
        const po = PO_VIEW ? `<a class="h-btn" href="${here}">Schedule</a>` : P && P.seasons && P.seasons.length ? `<a class="h-btn" href="${here}&amp;playoffs">Playoff history</a>` : '';
        return `<div class="tp-links">${stats}${po}${!PO_VIEW && (roster || ui.admin) ? '<button type="button" class="h-btn" data-tp-roster>Roster</button>' : ''}</div>`;
      })() : ''}
    </section>
    ${PO_VIEW ? playoffCard(name) : `<section class="bcard"><div class="tp-h-row"><h2 class="tp-h">Schedule &amp; Results</h2>${seasonPick}</div>
      ${past ? `<div class="tbl-x"><table class="tp-sched"><tbody>${past}</tbody></table></div>`
        : allGames.list ? (sched ? `<div class="tbl-x"><table class="tp-sched"><tbody>${sched}</tbody></table></div>` : `<p class="bempty">No games for ${esc(name)} on the site yet.</p>`)
        : allGames.err ? `<p class="bempty">${esc(allGames.err)}</p>` : skelList(8, 2)}
    </section>`}
    ${PO_VIEW ? '' : (() => {
      // Whoever has kept a game for this school has shared its roster; anyone setting one up can use it.
      // The admin can type one here for a school nobody has tracked.
      const r = roster;
      if (tpage.rosterEdit === k && ui.admin){
        const text = r ? r.players.map(p => `${p.num || ''} ${p.name}`.trim()).join('\n') : '';
        return `<section class="bcard" id="roster"><h2 class="tp-h">Roster</h2>
          <div class="fld"><label class="eyebrow" for="tp-roster">One player per line: number then name</label>
            <textarea class="inp" id="tp-roster" rows="12" spellcheck="false" placeholder="7 Cole Brandt&#10;28 Isaiah Ford">${esc(text)}</textarea></div>
          <p class="h-note">A line with no number in front is left out. Saving shares it with every scorer, the same as a roster saved in Setup.</p>
          <div class="line"><button type="button" class="btn primary" data-tp-roster-save>Save roster</button>
            <button type="button" class="btn" data-tp-roster-cancel>Cancel</button></div></section>`;
      }
      if (!r) return ui.admin ? `<section class="bcard" id="roster"><h2 class="tp-h">Roster</h2>
        <p class="bempty">No roster for ${esc(name)} yet.</p>
        <div class="line"><button type="button" class="btn" data-tp-roster-edit>Add a roster</button></div></section>` : '';
      const list = r.players.map(p => `<div class="tp-p"><b>${p.num ? esc(p.num) : ''}</b><span>${p.name ? plLink(p.name, name, esc(p.name)) : esc('#' + p.num)}</span></div>`).join('');
      const note = r.fromGames
        ? `${plural2(r.count, 'player')} from ${esc(name)}’s games on the site — a pasted box score gives names without numbers.
           Keep a game for them, or save their roster in Setup, and the numbers fill in for everyone.`
        : `${plural2(r.count, 'player')}, from a scorer who has kept a game for ${esc(name)}.
           Anyone starting a game with them can use it in Setup.`;
      return `<section class="bcard" id="roster"><h2 class="tp-h">Roster</h2><div class="tp-roster">${list}</div>
        <p class="h-note" style="margin:10px 0 0">${note}</p>
        ${ui.admin ? '<div class="line" style="margin-top:10px"><button type="button" class="btn" data-tp-roster-edit>Edit roster</button></div>' : ''}</section>`;
    })()}`;
}

// The Roster button takes you down to the card (scroll-margin-top keeps it clear of the bars).
document.addEventListener('change', e => {
  if (e.target.id === 'tp-jump'){ location.href = `?team=${encodeURIComponent(e.target.value)}`; return; }
  if (e.target.id !== 'tp-season') return;
  tpage.season = e.target.value; renderTeamPage();
});
document.addEventListener('click', e => {
  const c = s => e.target.closest && e.target.closest(s);
  if (c('[data-tp-roster]')){ const el = $('#roster'); if (el) el.scrollIntoView({behavior:'smooth', block:'start'}); return; }
  if (c('[data-tp-roster-edit]')){ tpage.rosterEdit = canonSchool(tpage.name); renderTeamPage(); const t = $('#tp-roster'); if (t) t.focus(); return; }
  if (c('[data-tp-roster-cancel]')){ tpage.rosterEdit = null; renderTeamPage(); return; }
  if (c('[data-tp-roster-save]')) return saveTeamRoster(tpage.name, ($('#tp-roster') || {}).value || '');
  // A game the schedule doesn't have: the score window, with this school already in it.
  if (c('[data-tp-add-game]')){ ui.qsId = null; ui.qsPrefill = {name:tpage.name, side:'H'}; return openDialog('score'); }
});

// Type a roster for a school on its own page. It goes up as a shared roster, so every scorer gets it.
async function saveTeamRoster(name, text){
  // A school's page has no sync of its own — it signs the admin in beside the records, so use that handle.
  const api = sync.api || teamRecs.api, uid = (sync.user && sync.user.uid) || (ui.admin ? ADMIN_UID : null);
  if (!ui.admin || !api || !uid) return toast('Sign in on the Game Tracker first');
  const roster = parseRosterText(text), n = Object.keys(roster).length;
  const {fsM, fsdb} = api, id = `roster${stTag}-${teamKey(name)}-${uid}`;
  const doc = n ? {owner:uid, updated:Date.now(), public:true, kind:'roster', title:`${name} roster`,
    json:JSON.stringify({name, roster, count:n, updated:Date.now()})}
    : {owner:uid, updated:Date.now(), public:true, kind:'roster', deleted:true, json:''};
  try {
    await putDoc(fsM, fsM.doc(fsdb, 'pressbox', id), doc);
    tpage.rosterEdit = null; renderTeamPage();
    toast(n ? `Roster saved — ${plural2(n, 'player')}` : 'Roster cleared');
  } catch (e) { toast('Couldn’t save that roster. Sign in on the Game Tracker, then try again.'); }
}

// Take a game off the schedules — a duplicate, or one that was never going to be played. The document is marked
// deleted with its contents kept, so a mistake can be put back from the database; every page skips it either way.
async function removeTeamGame(){
  const id = tpage.removing, x0 = id && ((allGames.list || []).find(y => y.id === id) || schedById(id));
  if (!x0 || !teamRecs.api) return;
  const title = `${x0.teams.A.name} at ${x0.teams.H.name}`;
  // A game from the schedule file has no document of its own: it goes on the admin's hidden list instead.
  if (x0.file && !(allGames.list || []).some(y => y.id === id)){
    tpage.editing = null; tpage.sdraft = null; tpage.removing = null;
    return toast(await schedRemove(id) ? `Removed ${title}` : 'Couldn’t remove that game. Sign in on the Game Tracker, then try again.');
  }
  allGames.list = allGames.list.filter(y => y.id !== id);
  if (scores.docs && scores.docs[id]) delete scores.docs[id];
  tpage.editing = null; tpage.sdraft = null; tpage.removing = null; indexGames(); recordsChanged();
  const {fsM, fsdb} = teamRecs.api;
  try {
    // Keep what the document held. A game read from the season file is only a summary, so read the real one.
    let keep = x0.snap ? '' : JSON.stringify(x0), owner = ADMIN_UID;
    try {
      const d = await fsM.getDoc(fsM.doc(fsdb, 'pressbox', id));
      if (d.exists()){
        let y = {}; try { y = JSON.parse(d.data().json || '{}') || {}; } catch (e) {}
        if (!d.data().deleted && ((y.plays && y.plays.length) || y.box)) return toast('Someone is keeping stats on this game, so it stays.');
        if (!keep) keep = d.data().json || ''; if (d.data().owner) owner = d.data().owner;   // its owner stays, or the write is refused
      }
    } catch (e) {}
    await putDoc(fsM, fsM.doc(fsdb, 'pressbox', id), {owner, updated:Date.now(), public:true, week:gameWeek(x0), kind:'score',
      title, deleted:true, json:keep});
    toast(`Removed ${title}`);
  } catch (e) { toast('Couldn’t remove that game. Sign in on the Game Tracker, then try again.'); }
}
// Save a score fixed on a team page: the game's own document, which the admin's account owns (it loaded the schedule).
async function saveTeamScore(clear){
  const ed = tpage.editing, x0 = ed && ((allGames.list || []).find(y => y.id === ed.id) || schedById(ed.id));
  const mine = parseInt(($('#tp-s-mine') || {}).value, 10), theirs = parseInt(($('#tp-s-opp') || {}).value, 10);
  if (!clear && (isNaN(mine) || isNaN(theirs))) return toast('Enter both scores');
  const opp = ed && ed.side === 'A' ? 'H' : 'A';
  const ot = ($('#tp-s-ot') || {}).checked;
  tpage.editing = null; tpage.sdraft = null;
  saveFinal(x0, clear ? null : {[ed.side]:mine, [opp]:theirs}, ot);
}
// Save a final typed by the admin — from a team page's schedule or straight onto a scoreboard card — into the
// game's own document. `sc` is {A, H}, or null for "not played yet". True once it's on its way.
async function saveFinal(x0, sc, ot, per){
  if (!x0 || !teamRecs.api){ toast('Couldn’t save that score. Sign in on the Game Tracker, then try again.'); return false; }
  const x = JSON.parse(JSON.stringify(x0));
  delete x.snap; delete x.kp;   // the overnight file's result, or KPreps', for this game: now out of date
  if (!sc) Object.assign(x, {A:0, H:0, per:'pre', clk:''});
  else Object.assign(x, {A:clamp(sc.A, 0, 199), H:clamp(sc.H, 0, 199), per:per || (ot ? 'fot' : 'final'), clk:''});
  x.updated = Date.now();
  // Shown at once, here and on the scoreboards; put back if the save is turned down.
  const before = allGames.list, wasLive = scores.docs && scores.docs[x.id];
  allGames.list = (allGames.list || []).some(y => y.id === x.id) ? allGames.list.map(y => y.id === x.id ? x : y) : [...(allGames.list || []), x];
  if (scores.docs && scores.ready === gameWeek(x)) scores.docs[x.id] = x;
  const undo = () => { allGames.list = before; if (scores.docs){ if (wasLive) scores.docs[x.id] = wasLive; else delete scores.docs[x.id]; } indexGames(); recordsChanged(); };
  indexGames(); recordsChanged();
  const {fsM, fsdb} = teamRecs.api;
  try {
    // Another scorer may already have saved this game under the same name. The admin can correct it, but only
    // with its owner left as it was; writing the admin's own name over theirs is refused.
    // If that scorer is keeping stats on it — plays or a box score — their game stands and the typed score isn't saved.
    let owner = ADMIN_UID;
    try {
      const was = await fsM.getDoc(fsM.doc(fsdb, 'pressbox', x.id));
      if (was.exists() && !was.data().deleted){
        let y = {}; try { y = JSON.parse(was.data().json || '{}') || {}; } catch (e) {}
        if ((y.plays && y.plays.length) || y.box || (y.kind && y.kind !== 'score')){
          undo(); toast('Someone is keeping stats on this game, so their score stands.'); return false;
        }
        if (was.data().owner) owner = was.data().owner;
      }
    } catch (e) {}
    await putDoc(fsM, fsM.doc(fsdb, 'pressbox', x.id), {owner, updated:x.updated, public:true, week:gameWeek(x), kind:'score',
      title:`${x.teams.A.abbr || shortName(x.teams.A.name)} at ${x.teams.H.abbr || shortName(x.teams.H.name)}`, json:JSON.stringify(x)});
    toast(sc ? 'Score saved' : 'Back to not played');
    return true;
  } catch (e) { undo(); toast('Couldn’t save that score. Sign in on the Game Tracker, then try again.'); return false; }
}

document.addEventListener('click', e => {
  if (!ui.teamPage || !e.target.closest) return;
  const t = e.target;
  const sc = t.closest('[data-tp-score]');
  if (sc){ tpage.editing = {id:sc.dataset.tpScore, side:sc.dataset.side}; tpage.sdraft = null; tpage.removing = null; return renderTeamPage(); }
  if (t.closest('[data-tp-score-cancel]')){ tpage.editing = null; tpage.sdraft = null; tpage.removing = null; return renderTeamPage(); }
  if (t.closest('[data-tp-score-save]')) return saveTeamScore(false);
  // A forfeit in one tap (Chuck, 2026-10-24): 2-0 to that side, marked Forfeit.
  const tff = t.closest('[data-tp-ff]');
  if (tff){
    const ed = tpage.editing, x0 = ed && ((allGames.list || []).find(y => y.id === ed.id) || schedById(ed.id)); if (!x0) return;
    const opp = ed.side === 'A' ? 'H' : 'A', win = tff.dataset.tpFf === 'mine' ? ed.side : opp;
    tpage.editing = null; tpage.sdraft = null;
    return saveFinal(x0, {[win]:FORFEIT, [win === 'A' ? 'H' : 'A']:0}, false, 'ff');
  }
  if (t.closest('[data-tp-score-clear]')) return saveTeamScore(true);
  if (t.closest('[data-tp-remove]')){ tpage.removing = tpage.editing && tpage.editing.id; return renderTeamPage(); }
  if (t.closest('[data-tp-remove-no]')){ tpage.removing = null; return renderTeamPage(); }
  if (t.closest('[data-tp-remove-yes]')) return removeTeamGame();
  if (t.closest('[data-tp-edit]')){ tpage.edit = true; tpage.draft = null; return renderTeamPage(); }
  if (t.closest('[data-tp-cancel]')){ tpage.edit = false; tpage.draft = null; return renderTeamPage(); }
  if (t.closest('[data-tp-clear]')){ tpage.edit = false; tpage.draft = null; return saveTeamRecord(tpage.name, {rec:'', home:'', away:''}); }
  if (t.closest('[data-tp-use]')){ tpage.draft = Object.assign({}, tpage.sug); ['rec', 'home', 'away'].forEach(k => { $('#tp-' + k).value = tpage.sug[k]; }); return; }
  if (t.closest('[data-tp-save]')){
    const v = k => $('#tp-' + k).value.trim().slice(0, 9), rec = {rec:v('rec'), home:v('home'), away:v('away')};
    tpage.edit = false; tpage.draft = null; return saveTeamRecord(tpage.name, rec);
  }
});
// What's typed survives a redraw while the record is being edited.
document.addEventListener('input', e => {
  const id = e.target.id || '';
  if (ui.teamPage && /^tp-(rec|home|away)$/.test(id)){ tpage.draft = tpage.draft || {}; tpage.draft[id.slice(3)] = e.target.value; }
  if (ui.teamPage && /^tp-s-(mine|opp)$/.test(id)){ tpage.sdraft = tpage.sdraft || {}; tpage.sdraft[id.slice(5)] = e.target.value; }
  if (ui.teamPage && id === 'tp-s-ot'){ tpage.sdraft = tpage.sdraft || {}; tpage.sdraft.ot = e.target.checked; }
});
/* Generated from the KPreps Kansas football week pages (kpreps.com/kansas/scores/football/?week=N), 2026 regular
   season: every game of the Butler County schools' opponents that doesn't include a county school (the county
   schedule stands as it is). [date, away, home, away score, home score]; scores are null until played. */
const OPP_SCHEDULE_2026 = [
  ["2026-09-03", "Haysville Campus", "Goddard", 12, 36],
  ["2026-09-04", "Abilene", "Concordia", 0, 33],
  ["2026-09-04", "Arkansas City", "Winfield", 26, 6],
  ["2026-09-04", "Belle Plaine", "Hutchinson Trinity", 14, 30],
  ["2026-09-04", "Buhler", "Maize South", 28, 7],
  ["2026-09-04", "Caney Valley", "Eureka", 58, 0],
  ["2026-09-04", "Chanute", "Mulvane", 12, 24],
  ["2026-09-04", "Chaparral", "Medicine Lodge", 47, 22],
  ["2026-09-04", "Cherryvale", "Fredonia", 36, 16],
  ["2026-09-04", "Colony-Crest", "Yates Center", 0, 48],
  ["2026-09-04", "Derby", "Eisenhower", 45, 21],
  ["2026-09-04", "Garden Plain", "Cheney", 27, 28],
  ["2026-09-04", "Haven", "Nickerson", 46, 7],
  ["2026-09-04", "Hesston", "Halstead", 35, 6],
  ["2026-09-04", "Hillsboro", "Hoisington", 8, 26],
  ["2026-09-04", "Holcomb", "Lakin", 40, 0],
  ["2026-09-04", "Independence", "Columbus", 36, 33],
  ["2026-09-04", "Inman", "Sedgwick", 71, 0],
  ["2026-09-04", "Lebo", "Madison", 30, 6],
  ["2026-09-04", "Marmaton Valley", "Oswego", 32, 56],
  ["2026-09-04", "Mission Valley", "Council Grove", 6, 62],
  ["2026-09-04", "Moundridge", "Sterling", 21, 53],
  ["2026-09-04", "Onaga", "Doniphan West", 24, 20],
  ["2026-09-04", "Oxford", "Chase County", 12, 26],
  ["2026-09-04", "Pleasanton", "St. Paul", 38, 30],
  ["2026-09-04", "Salina South", "Salina Central", 35, 33],
  ["2026-09-04", "Sedan", "Central Burden", 26, 40],
  ["2026-09-04", "Syracuse", "Ulysses", 0, 60],
  ["2026-09-04", "Uniontown", "Jayhawk-Linn", 8, 44],
  ["2026-09-04", "Valley Center", "Newton", 36, 34],
  ["2026-09-04", "Wellington", "Clearwater", 48, 7],
  ["2026-09-11", "Belle Plaine", "Kingman", 8, 42],
  ["2026-09-11", "Central Burden", "Chase County", 14, 52],
  ["2026-09-11", "Coffeyville", "Chanute", 8, 43],
  ["2026-09-11", "Conway Springs", "Cheney", 0, 37],
  ["2026-09-11", "Eisenhower", "Haysville Campus", 32, 28],
  ["2026-09-11", "Eureka", "Humboldt", 0, 42],
  ["2026-09-11", "Holcomb", "Garden Plain", 21, 25],
  ["2026-09-11", "Hutchinson", "Derby", 13, 55],
  ["2026-09-11", "Lakin", "Syracuse", 0, 13],
  ["2026-09-11", "Larned", "Hillsboro", 0, 37],
  ["2026-09-11", "Madison", "Waverly", 44, 40],
  ["2026-09-11", "Maize", "Salina South", 48, 6],
  ["2026-09-11", "Maize South", "Valley Center", 48, 20],
  ["2026-09-11", "Marion", "Inman", 0, 41],
  ["2026-09-11", "Marmaton Valley", "Yates Center", 58, 50],
  ["2026-09-11", "McPherson", "Great Bend", 3, 21],
  ["2026-09-11", "Mission Valley", "West Franklin", 43, 13],
  ["2026-09-11", "Moundridge", "Sedgwick", 41, 0],
  ["2026-09-11", "Mulvane", "Buhler", 23, 28],
  ["2026-09-11", "Neodesha", "Cherryvale", 49, 22],
  ["2026-09-11", "Newton", "Arkansas City", 25, 48],
  ["2026-09-11", "Nickerson", "Halstead", 6, 56],
  ["2026-09-11", "Oswego", "St. Paul", 59, 14],
  ["2026-09-11", "Pratt", "Haven", 41, 42],
  ["2026-09-11", "Salina Central", "Goddard", 34, 20],
  ["2026-09-11", "Sedan", "Cedar Vale-Dexter", 74, 24],
  ["2026-09-11", "Southeast-Cherokee", "Colony-Crest", 52, 44],
  ["2026-09-11", "Sterling", "Hutchinson Trinity", 55, 0],
  ["2026-09-11", "Udall", "West Elk", 0, 48],
  ["2026-09-11", "Wamego", "Abilene", 57, 13],
  ["2026-09-11", "Wellington", "Wichita Collegiate", 33, 13],
  ["2026-09-18", "Andale", "Wellington", null, null],
  ["2026-09-18", "Arkansas City", "Salina Central", null, null],
  ["2026-09-18", "Buhler", "McPherson", null, null],
  ["2026-09-18", "Central Heights", "Uniontown", null, null],
  ["2026-09-18", "Chanute", "Louisburg", null, null],
  ["2026-09-18", "Chaparral", "Conway Springs", null, null],
  ["2026-09-18", "Chapman", "Abilene", null, null],
  ["2026-09-18", "Ellinwood", "Moundridge", null, null],
  ["2026-09-18", "Eureka", "Neodesha", null, null],
  ["2026-09-18", "Fort Scott", "Independence", null, null],
  ["2026-09-18", "Garden Plain", "Wichita Trinity", null, null],
  ["2026-09-18", "Goddard", "Eisenhower", null, null],
  ["2026-09-18", "Goodland", "Lakin", null, null],
  ["2026-09-18", "Halstead", "Larned", null, null],
  ["2026-09-18", "Hesston", "Pratt", null, null],
  ["2026-09-18", "Hillsboro", "Haven", null, null],
  ["2026-09-18", "Humboldt", "Caney Valley", null, null],
  ["2026-09-18", "Hutchinson Trinity", "Marion", null, null],
  ["2026-09-18", "Inman", "Sterling", null, null],
  ["2026-09-18", "Madison", "Northern Heights", null, null],
  ["2026-09-18", "Maize South", "Maize", null, null],
  ["2026-09-18", "Medicine Lodge", "Kingman", null, null],
  ["2026-09-18", "Olpe", "Mission Valley", null, null],
  ["2026-09-18", "Oswego", "Colony-Crest", null, null],
  ["2026-09-18", "Pleasanton", "Marmaton Valley", null, null],
  ["2026-09-18", "Salina South", "Hutchinson", null, null],
  ["2026-09-18", "Southeast-Cherokee", "Oxford", null, null],
  ["2026-09-18", "Southwestern Heights", "Syracuse", null, null],
  ["2026-09-18", "St. Paul", "Yates Center", null, null],
  ["2026-09-18", "Udall", "Stafford", null, null],
  ["2026-09-18", "Wabaunsee", "Onaga", null, null],
  ["2026-09-18", "West Elk", "Sedan", null, null],
  ["2026-09-18", "Winfield", "Mulvane", null, null],
  ["2026-09-24", "Medicine Lodge", "Belle Plaine", null, null],
  ["2026-09-25", "Abilene", "Rock Creek", null, null],
  ["2026-09-25", "Cedar Vale-Dexter", "Central Burden", null, null],
  ["2026-09-25", "Cheney", "Clearwater", null, null],
  ["2026-09-25", "Cherryvale", "Galena", null, null],
  ["2026-09-25", "Coffeyville", "Independence", null, null],
  ["2026-09-25", "Colony-Crest", "Madison", null, null],
  ["2026-09-25", "Derby", "Maize", null, null],
  ["2026-09-25", "Erie", "Udall", null, null],
  ["2026-09-25", "Goddard", "Newton", null, null],
  ["2026-09-25", "Great Bend", "Buhler", null, null],
  ["2026-09-25", "Halstead", "Garden Plain", null, null],
  ["2026-09-25", "Humboldt", "Fredonia", null, null],
  ["2026-09-25", "Hutchinson", "Haysville Campus", null, null],
  ["2026-09-25", "Inman", "Hutchinson Trinity", null, null],
  ["2026-09-25", "Lakin", "Cimarron", null, null],
  ["2026-09-25", "Marion", "Chaparral", null, null],
  ["2026-09-25", "Mission Valley", "Onaga", null, null],
  ["2026-09-25", "Moundridge", "Conway Springs", null, null],
  ["2026-09-25", "Mulvane", "Wamego", null, null],
  ["2026-09-25", "Pratt", "Larned", null, null],
  ["2026-09-25", "Salina Central", "Eisenhower", null, null],
  ["2026-09-25", "South Sumner Co.", "Oxford", null, null],
  ["2026-09-25", "St. Paul", "Marmaton Valley", null, null],
  ["2026-09-25", "Sterling", "Sedgwick", null, null],
  ["2026-09-25", "Uniontown", "Northeast-Arma", null, null],
  ["2026-09-25", "Valley Center", "Salina South", null, null],
  ["2026-09-25", "Wichita Collegiate", "Andale", null, null],
  ["2026-09-25", "Wichita Trinity", "Syracuse", null, null],
  ["2026-10-02", "Andale", "Cheney", null, null],
  ["2026-10-02", "Baxter Springs", "Cherryvale", null, null],
  ["2026-10-02", "Central Burden", "South Sumner Co.", null, null],
  ["2026-10-02", "Central Heights", "Humboldt", null, null],
  ["2026-10-02", "Chanute", "Independence", null, null],
  ["2026-10-02", "Clay Center", "Abilene", null, null],
  ["2026-10-02", "Clearwater", "Wichita Trinity", null, null],
  ["2026-10-02", "Coffeyville", "Winfield", null, null],
  ["2026-10-02", "Conway Springs", "Medicine Lodge", null, null],
  ["2026-10-02", "Derby", "Maize South", null, null],
  ["2026-10-02", "Haven", "Marion", null, null],
  ["2026-10-02", "Haysville Campus", "Valley Center", null, null],
  ["2026-10-02", "Hillsboro", "Inman", null, null],
  ["2026-10-02", "Hoisington", "Pratt", null, null],
  ["2026-10-02", "Hutchinson Trinity", "Moundridge", null, null],
  ["2026-10-02", "Maize", "Hutchinson", null, null],
  ["2026-10-02", "Newton", "Salina Central", null, null],
  ["2026-10-02", "Olpe", "Eureka", null, null],
  ["2026-10-02", "Osawatomie", "Uniontown", null, null],
  ["2026-10-02", "Oxford", "Udall", null, null],
  ["2026-10-02", "Reno County Homeschool", "Belle Plaine", null, null],
  ["2026-10-02", "Salina South", "Arkansas City", null, null],
  ["2026-10-02", "Sedan", "Madison", null, null],
  ["2026-10-02", "Sedgwick", "Nickerson", null, null],
  ["2026-10-02", "Southeast of Saline", "Wichita Collegiate", null, null],
  ["2026-10-02", "Southwestern Heights", "Lakin", null, null],
  ["2026-10-02", "St. Paul", "Colony-Crest", null, null],
  ["2026-10-02", "Sterling", "Halstead", null, null],
  ["2026-10-02", "Valley Falls", "Onaga", null, null],
  ["2026-10-02", "Wellington", "Mulvane", null, null],
  ["2026-10-08", "Newton", "Eisenhower", null, null],
  ["2026-10-09", "Belle Plaine", "Conway Springs", null, null],
  ["2026-10-09", "Buhler", "Wellington", null, null],
  ["2026-10-09", "Cheney", "Wichita Collegiate", null, null],
  ["2026-10-09", "Cherryvale", "Caney Valley", null, null],
  ["2026-10-09", "Colony-Crest", "Sedan", null, null],
  ["2026-10-09", "Eureka", "Northeast-Arma", null, null],
  ["2026-10-09", "Fort Scott", "Chanute", null, null],
  ["2026-10-09", "Haven", "Larned", null, null],
  ["2026-10-09", "Haysville Campus", "Maize", null, null],
  ["2026-10-09", "Humboldt", "Neodesha", null, null],
  ["2026-10-09", "Hutchinson Trinity", "Sacred Heart", null, null],
  ["2026-10-09", "Independence", "Ottawa", null, null],
  ["2026-10-09", "Jackson Heights", "Onaga", null, null],
  ["2026-10-09", "Lakin", "Kingman", null, null],
  ["2026-10-09", "Lincoln", "Oxford", null, null],
  ["2026-10-09", "Madison", "Marmaton Valley", null, null],
  ["2026-10-09", "Maize South", "Salina South", null, null],
  ["2026-10-09", "Marion", "Garden Plain", null, null],
  ["2026-10-09", "McPherson", "Mulvane", null, null],
  ["2026-10-09", "Mission Valley", "St. Marys", null, null],
  ["2026-10-09", "Moundridge", "Hillsboro", null, null],
  ["2026-10-09", "Osage City", "Clearwater", null, null],
  ["2026-10-09", "Pratt", "Nickerson", null, null],
  ["2026-10-09", "Salina Central", "Hutchinson", null, null],
  ["2026-10-09", "St. Marys Colgan", "Uniontown", null, null],
  ["2026-10-09", "Syracuse", "Medicine Lodge", null, null],
  ["2026-10-09", "Udall", "Central Burden", null, null],
  ["2026-10-09", "Valley Center", "Derby", null, null],
  ["2026-10-09", "Wichita Trinity", "Andale", null, null],
  ["2026-10-16", "Andale", "Clearwater", null, null],
  ["2026-10-16", "Cedar Vale-Dexter", "Udall", null, null],
  ["2026-10-16", "Central Burden", "Oxford", null, null],
  ["2026-10-16", "Chanute", "Pittsburg", null, null],
  ["2026-10-16", "Cherryvale", "Humboldt", null, null],
  ["2026-10-16", "Conway Springs", "Sedgwick", null, null],
  ["2026-10-16", "Council Grove", "Inman", null, null],
  ["2026-10-16", "Eisenhower", "Arkansas City", null, null],
  ["2026-10-16", "Garden Plain", "Haven", null, null],
  ["2026-10-16", "Goddard", "Derby", null, null],
  ["2026-10-16", "Halstead", "Marion", null, null],
  ["2026-10-16", "Hillsboro", "Hutchinson Trinity", null, null],
  ["2026-10-16", "Hutchinson", "Maize South", null, null],
  ["2026-10-16", "Independence", "Labette County", null, null],
  ["2026-10-16", "Maize", "Valley Center", null, null],
  ["2026-10-16", "Marmaton Valley", "Sedan", null, null],
  ["2026-10-16", "Medicine Lodge", "Ellinwood", null, null],
  ["2026-10-16", "Onaga", "Valley Heights", null, null],
  ["2026-10-16", "Pratt", "Cheney", null, null],
  ["2026-10-16", "Rossville", "Mission Valley", null, null],
  ["2026-10-16", "St. Paul", "Madison", null, null],
  ["2026-10-16", "Sterling", "Syracuse", null, null],
  ["2026-10-16", "Tonganoxie", "McPherson", null, null],
  ["2026-10-16", "Uniontown", "Eureka", null, null],
  ["2026-10-16", "Wellington", "Fort Scott", null, null],
  ["2026-10-16", "Wichita Collegiate", "Wichita Trinity", null, null],
  ["2026-10-16", "Winfield", "Buhler", null, null],
  ["2026-10-22", "Eureka", "St. Marys Colgan", null, null],
  ["2026-10-23", "Abilene", "Marysville", null, null],
  ["2026-10-23", "Central Burden", "Oswego", null, null],
  ["2026-10-23", "Chaparral", "Lakin", null, null],
  ["2026-10-23", "Clearwater", "Wichita Collegiate", null, null],
  ["2026-10-23", "Colony-Crest", "Marmaton Valley", null, null],
  ["2026-10-23", "Goddard", "Arkansas City", null, null],
  ["2026-10-23", "Haven", "Halstead", null, null],
  ["2026-10-23", "Hoisington", "Garden Plain", null, null],
  ["2026-10-23", "Hutchinson", "Valley Center", null, null],
  ["2026-10-23", "Jayhawk-Linn", "Humboldt", null, null],
  ["2026-10-23", "Labette County", "Chanute", null, null],
  ["2026-10-23", "Lyons", "Pratt", null, null],
  ["2026-10-23", "Maize", "Newton", null, null],
  ["2026-10-23", "Maize South", "Haysville Campus", null, null],
  ["2026-10-23", "McPherson", "Winfield", null, null],
  ["2026-10-23", "Medicine Lodge", "Sterling", null, null],
  ["2026-10-23", "Moundridge", "Inman", null, null],
  ["2026-10-23", "Olpe", "Uniontown", null, null],
  ["2026-10-23", "Onaga", "Centralia", null, null],
  ["2026-10-23", "Oxford", "Cedar Vale-Dexter", null, null],
  ["2026-10-23", "Reno County Homeschool", "Andale", null, null],
  ["2026-10-23", "Riverton", "Cherryvale", null, null],
  ["2026-10-23", "Sedan", "St. Paul", null, null],
  ["2026-10-23", "Sedgwick", "Belle Plaine", null, null],
  ["2026-10-23", "Smoky Valley", "Hillsboro", null, null],
  ["2026-10-23", "Syracuse", "Ellinwood", null, null],
  ["2026-10-23", "Udall", "South Sumner Co.", null, null],
  ["2026-10-23", "Wabaunsee", "Mission Valley", null, null]
];

/* ================================================================
   The 2026 schedules of the Butler County schools' opponents, from the
   KPreps week pages (OPP_SCHEDULE_2026 in 22-oppdata.js), loaded like
   the county schedule: a scheduled game, or the final score once
   played, each with a fixed id so a second device makes no duplicates
   and any later edit wins. The county's own games aren't in it; its
   schedule stands as it is. They fill the team pages, count toward
   records and show on the State Scoreboard; the BUCO Scoreboard, the
   scores strip and the tracker's start screen leave them out.
   ================================================================ */
const OPP_STAMP = Date.UTC(2026, 8, 14, 18);
function seedOppSchedule(){
  if (ST) return;
  const lib = qsLib(); let added = false;
  // An earlier version loaded these from MaxPreps, which had some home teams and scores the wrong way round: those go.
  Object.values(lib).forEach(x => { if (x.id && x.id.startsWith('opp26-') && !x.deleted){ lib[x.id] = {id:x.id, kind:'score', deleted:true, updated:Date.now()}; added = true; } });
  const team = name => { const t = findTeam(name); return {name, abbr:(t && t.abbr) || shortName(name), color:(t && t.color) || '#4A4B4D'}; };
  OPP_SCHEDULE_2026.forEach(([date, A, H, a, h]) => {
    const id = `kp26-${date}-${teamKey(A)}-${teamKey(H)}`;
    if (lib[id]) return;
    const fin = a != null && h != null;
    lib[id] = {id, kind:'score', sched:true, opp:true, created:OPP_STAMP, updated:OPP_STAMP, date,
      teams:{A:team(A), H:team(H)}, A:fin ? a : 0, H:fin ? h : 0, per:fin ? 'final' : 'pre', clk:''};
    added = true;
  });
  if (added) persist();
}

/* ================================================================
   Each school's classification and league, from KPreps (its Class and
   League pages, 2026): the Butler County schools and everyone they
   play. The team pages show it under the name, "CLASS 4A | AVCTL-III".
   ================================================================ */
const SCHOOL_INFO = ST ? Object.fromEntries(ST.schools.map(s => [s.n, [stClass(s.c)[1], stGroup(s)]])) : {   // school: [class, league]
  'Abilene': ['4A', 'North Central Kansas League'],
  'Andale': ['3A', 'AVCTL-IV'],
  'Andover': ['5A', 'AVCTL-II'],
  'Andover Central': ['5A', 'AVCTL-II'],
  'Arkansas City': ['4A', 'AVCTL-II'],
  'Augusta': ['4A', 'AVCTL-III'],
  'Belle Plaine': ['1A', 'Central Plains League'],
  'Bluestem': ['1A', 'Tri-Valley League'],
  'Buhler': ['4A', 'AVCTL-III'],
  'Campus': ['6A', 'AVCTL-I'],
  'Central Burden': ['8M-I', 'South Central Border League'],
  'Chanute': ['4A', 'Southeast Kansas League'],
  'Cherryvale': ['2A', 'Tri-Valley League'],
  'Circle': ['4A', 'AVCTL-III'],
  'Clearwater': ['3A', 'AVCTL-IV'],
  'Derby': ['6A', 'AVCTL-I'],
  'Colony-Crest': ['8M-II', 'Three Rivers League'],
  'Conway Springs': ['1A', 'Central Plains League'],
  'Douglass': ['2A', 'Central Plains League'],
  'Eisenhower': ['5A', 'AVCTL-II'],
  'El Dorado': ['4A', 'AVCTL-IV'],
  'Eureka': ['1A', 'Tri-Valley League'],
  'Flinthills': ['8M-II', 'South Central Border League'],
  'Garden Plain': ['2A', 'Central Plains League'],
  'Goddard': ['5A', 'AVCTL-II'],
  'Halstead': ['2A', 'Central Kansas League'],
  'Haven': ['2A', 'Central Kansas League'],
  'Hillsboro': ['1A', 'Central Kansas League'],
  'Humboldt': ['2A', 'Tri-Valley League'],
  'Hutchinson': ['5A', 'AVCTL-I'],
  'Hutchinson Trinity': ['1A', 'Heart of America'],
  'Independence': ['4A', 'Southeast Kansas League'],
  'Inman': ['1A', 'Heart of America'],
  'Lakin': ['2A', 'Hi-Plains League'],
  'Madison': ['8M-II', 'Lyon County League'],
  'Maize': ['6A', 'AVCTL-I'],
  'Maize South': ['5A', 'AVCTL-I'],
  'Marion': ['2A', 'Heart of America'],
  'Marmaton Valley': ['8M-II', 'Three Rivers League'],
  'McPherson': ['4A', 'AVCTL-III'],
  'Medicine Lodge': ['1A', 'Central Plains League'],
  'Mission Valley': ['1A', 'Flint Hills League'],
  'Moundridge': ['1A', 'Heart of America'],
  'Mulvane': ['4A', 'AVCTL-III'],
  'Newton': ['5A', 'AVCTL-II'],
  'Onaga': ['1A', 'Twin Valley League'],
  'Oxford': ['8M-I', 'South Central Border League'],
  'Pratt': ['3A', 'Central Kansas League'],
  'Remington': ['1A', 'Heart of America'],
  'Rose Hill': ['4A', 'AVCTL-IV'],
  'Salina Central': ['5A', 'AVCTL-II'],
  'Salina South': ['5A', 'AVCTL-I'],
  'Sedan': ['8M-II', 'South Central Border League'],
  'Sedgwick': ['1A', 'Heart of America'],
  'St. Paul': ['8M-II', 'Three Rivers League'],
  'Syracuse': ['1A', 'Hi-Plains League'],
  'Udall': ['8M-I', 'South Central Border League'],
  'Uniontown': ['1A', 'Three Rivers League'],
  'Valley Center': ['5A', 'AVCTL-I'],
  'Wellington': ['4A', 'AVCTL-IV'],
  'Wichita Collegiate': ['3A', 'AVCTL-IV'],
  'Winfield': ['4A', 'AVCTL-III'],
};
let schoolIdx = null;
const schoolInfo = name => {
  if (!schoolIdx) schoolIdx = new Map(Object.entries(SCHOOL_INFO).map(([n, v]) => [canonSchool(n), v]));
  return name ? schoolIdx.get(canonSchool(name)) : null;
};
// The schools whose whole schedule is on the site: Butler County's and every team they play. Anyone else shows up
// only in games against them, so their records would be wrong.
const coveredSchool = name => !!schoolInfo(name);
// "CLASS 4A | AVCTL-III", or "8-MAN DIVISION II | SOUTH CENTRAL BORDER LEAGUE"; empty for a school not listed.
function schoolLine(name){
  const v = schoolInfo(name); if (!v) return '';
  const cls = ST ? v[0].toUpperCase() : v[0].startsWith('8M-') ? `8-MAN DIVISION ${v[0].slice(3)}` : `CLASS ${v[0]}`;
  return v[1] ? `${cls} | ${v[1].toUpperCase()}` : cls;
}

/* The classes the Media Rankings poll uses, as that site lists them (kansasmediarankings.com). A school not in
   SCHOOL_INFO still needs its class for the rankings and the pregame predictor. */
const RANK_CLASSES = ST ? Object.fromEntries(ST.classes.map(([c, name]) => [name, ST.schools.filter(s => s.c === c).map(s => s.n)])) : {
  '6A':['Wichita East', 'Derby', 'Wichita Southeast', 'Garden City', 'Wichita North', 'Dodge City', 'Manhattan', 'KC Wyandotte', 'Olathe Northwest', 'Washburn Rural', 'Olathe North', 'Wichita South', 'Wichita Heights', 'Olathe South', 'Gardner Edgerton', 'Junction City', 'Shawnee Mission East', 'Olathe East', 'Campus', 'Topeka High', 'BV Northwest', 'BV West', 'Shawnee Mission Northwest', 'Lawrence Free State', 'Lawrence', 'Shawnee Mission South', 'Shawnee Mission West', 'Olathe West', 'Maize', 'Wichita Northwest', 'Shawnee Mission North', 'Mill Valley'],
  '5A':['Blue Valley', 'Liberal', 'Blue Valley North', 'Wichita West', 'KC Washington', 'JC Harmon', 'Bishop Carroll', 'Leavenworth', 'Hutchinson', 'Emporia', 'Topeka West', 'Blue Valley Southwest', 'Spring Hill', 'Seaman', 'Maize South', 'KC Turner', 'Hays', 'Shawnee Heights', 'Valley Center', 'Salina South', 'St. James Academy', 'KC Piper', 'Andover', 'De Soto', 'Salina Central', 'Pittsburg', 'Goddard', 'Eisenhower', 'Newton', 'Kapaun Mt. Carmel', 'Basehor-Linwood', 'Andover Central'],
  '4A':['Arkansas City', 'Lansing', 'KC Sumner Academy', 'Great Bend', 'Highland Park', 'St. Thomas Aquinas', 'KC Schlagle', 'Bonner Springs', 'Bishop Miege', 'Ottawa', 'Buhler', 'McPherson', 'Circle', 'Paola', 'Tonganoxie', 'Winfield', 'Eudora', 'Louisburg', 'Mulvane', 'Independence', 'Fort Scott', 'Augusta', 'Field Kindley', 'Rose Hill', 'Chanute', 'Wamego', 'El Dorado', 'Abilene', 'Wellington', 'Labette County', 'Rock Creek', 'Ulysses'],
  '3A':['Baldwin', 'Andale', 'Parsons', 'Atchison', 'Concordia', 'Clearwater', 'Chapman', 'Hayden', 'Perry-Lecompton/Bishop Seabury', 'Pratt', 'Clay Center', 'Santa Fe Trail', 'Hugoton', 'Hesston', 'Holton', 'Frontenac', 'Iola', 'Girard', 'Scott City', 'Osawatomie', 'Colby', 'Jefferson West', 'Anderson County', 'KC Bishop Ward', 'Columbus', 'Holcomb', 'Nemaha Central', 'Prairie View', 'Goodland', 'Wichita Collegiate', 'Hoisington', 'Burlington', 'Hiawatha', 'Larned', 'Wichita Trinity Academy', 'Smoky Valley', 'Wellsville', 'Lyons', 'Nickerson', 'Cheney'],
  '2A':['Marysville', 'Baxter Springs', 'Halstead', 'Council Grove', 'Neodesha', 'Beloit', 'Haven', 'Silver Lake', 'Riley County', 'Royal Valley', 'Caney Valley', 'Galena', 'Sabetha', 'Southeast of Saline', 'Maranatha Academy', 'Russell', 'Chaparral', 'Cherryvale', 'Minneapolis', 'Fredonia', 'Ellsworth', 'Kingman', 'Osage City', 'Riverside', 'Riverton', 'Lakin', 'Pleasant Ridge', 'Norton', 'Garden Plain', 'West Franklin', 'Central Heights', 'Phillipsburg', 'Southwestern Heights', 'Cimarron', 'Oskaloosa', 'Douglass', 'Marion', 'Horton', 'Jayhawk Linn', 'Humboldt'],
  '1A':['Hillsboro', 'Remington', 'Sterling', 'Medicine Lodge', 'Syracuse', 'St. Marys', 'Atchison County', 'Plainville/Natoma', 'Northeast-Arma', 'Bluestem', 'Rossville', 'Thomas More Prep-Marian', 'Eureka', 'Sedgwick', 'Belle Plaine', 'Moundridge', 'McLouth', 'Maur Hill-Mount Academy', 'Ellinwood', 'Mission Valley', 'Jackson Heights', 'Jefferson County North', 'Conway Springs', 'St. Mary\'s Colgan', 'Republic County', 'Doniphan West', 'Smith Center', 'Hutch Trinity', 'Inman', 'Uniontown', 'Sacred Heart', 'Valley Falls', 'Wabaunsee', 'Valley Heights', 'Centralia', 'Olpe', 'Onaga'],
  '8-Man I':['Oswego', 'Oakley', 'Southeast Cherokee', 'Herington', 'Lyndon', 'Ell-Saline', 'South Sumner County', 'Cair Paravel', 'West Elk/Elk Valley', 'Bennington', 'Chase County', 'Solomon', 'Elkhart/Rolla', 'WaKeeney-Trego', 'Washington County', 'Stanton County', 'Yates Center', 'Cedar Vale/Dexter', 'Udall', 'South Central', 'Oxford', 'Hoxie', 'Erie', 'Sublette', 'Canton-Galva', 'Clifton-Clyde', 'Rawlins County', 'Spearville', 'Wichita County', 'Central Plains', 'Northern Heights', 'Hill City', 'Central Burden', 'Lincoln', 'Kiowa County', 'Oberlin-Decatur', 'South Gray', 'Rock Hills', 'Pleasanton', 'St. John-Hudson'],
  '8-Man II':['Goessel', 'Little River', 'Sedan', 'Sylvan-Lucas Unified', 'Flinthills', 'La Crosse', 'Pretty Prairie', 'Kinsley', 'St. Francis', 'Meade', 'Ellis', 'Quinter', 'Norwich', 'Attica/Argonia', 'Rural Vista', 'Lakeside Downs', 'Pratt Skyline', 'Madison/Hamilton', 'Greeley County', 'Troy', 'Frankfort', 'Macksville', 'Osborne', 'St. John\'s/Tipton Catholic', 'Wichita Independent', 'Stockton', 'Burlingame', 'BV Randolph', 'Hodgeman County', 'Marmaton Valley', 'Fairfield', 'Hutch Central Christian', 'Lebo', 'Ness City', 'Colony Crest', 'Cunningham', 'Stafford', 'Minneola', 'Victoria', 'St. Paul', 'Wakefield', 'Linn', 'Pike Valley', 'Hanover', 'Hartford', 'Dighton', 'Waverly', 'Thunder Ridge', 'Wallace County', 'Axtell'],
  '6-Man':['Ingalls', 'South Barber', 'Deerfield', 'Golden Plains', 'Peabody-Burns', 'Satanta', 'Ashland', 'Centre', 'Wheatland-Grinnell', 'Tescott', 'Pawnee Heights', 'Bucklin', 'Altoona-Midway', 'Elyria Christian', 'Cheylin', 'Moscow', 'Southern Coffey County', 'Western Plains', 'Marais des Cygnes Valley', 'Northern Valley', 'Chase', 'Logan', 'Chetopa', 'Palco', 'Otis-Bison', 'Weskan', 'Brewster', 'Winona-Triplains']
};
let rankClassIdx = null;
// 6-, 8- or 11-man from the school itself: 8M-I/8M-II/6M in SCHOOL_INFO, or the poll's 8-Man and 6-Man classes.
// Null when we don't know the school, so the format is left alone.
function menOfSchool(name){
  const info = schoolInfo(name), cls = (info && info[0]) || rankClassOf(name);
  if (ST) return cls ? +sizeOfCls(cls) || null : null;
  return cls ? (/^(?:6M|6-Man)/i.test(cls) ? 6 : /^(?:8M|8-Man)/i.test(cls) ? 8 : 11) : null;
}
function rankClassOf(name){
  if (!rankClassIdx){ rankClassIdx = new Map();
    Object.entries(RANK_CLASSES).forEach(([cls, list]) => list.forEach(n => rankClassIdx.set(canonSchool(n), cls))); }
  return name ? rankClassIdx.get(canonSchool(name)) || null : null;
}
/* ================================================================
   Shared rosters. When a signed-in scorer saves a team's roster (in a
   game's Setup, or in Saved teams), a copy goes up for everyone:
   "roster-<school>-<uid>", public, one per scorer per school. Anyone
   setting up a game with that school sees the others' copies under the
   roster box and can use one; nothing changes unless they tap Use it.
   Only numbers and names are shared, not who saved it.
   ================================================================ */
const sharedRosters = {list:null, unsub:null};
function watchRosters(api){
  if (sharedRosters.unsub || !api) return;
  const {fsM, fsdb} = api;
  const q = fsM.query(fsM.collection(fsdb, 'pressbox'), fsM.where('public', '==', true), fsM.where('kind', '==', 'roster' + stTag));
  sharedRosters.unsub = fsM.onSnapshot(q, snap => {
    const out = [];
    snap.forEach(d => {
      const v = d.data(); if (v.deleted || !v.json) return;
      try { const r = JSON.parse(v.json); if (r.name && r.roster) out.push(Object.assign(r, {id:d.id, owner:v.owner})); } catch (e) {}
    });
    sharedRosters.list = out; refreshRosterHints();
  }, () => { sharedRosters.unsub = null; });
}
// Other scorers' rosters for a school, newest first (your own is already in your saved teams).
function rostersFor(name){
  const k = name && canonSchool(name); if (!k) return [];
  return (sharedRosters.list || []).filter(r => canonSchool(r.name) === k && Object.keys(r.roster).length && !(sync.user && r.owner === sync.user.uid))
    .sort((a, b) => (b.updated || 0) - (a.updated || 0));
}
// The admin's own copy of a school's roster wins whenever there is one, newest first: a roster fixed on the school's
// page has to be the one shown, even when another copy has more lines. Wichita Collegiate (2026-10-07): a scorer's
// 32-line copy listed Landon Langston twice, as #11 and #13, and hid Chuck's corrected 31 with him as 11/13.
const adminCopy = list => list.filter(r => r.owner === ADMIN_UID).sort((a, b) => (b.updated || 0) - (a.updated || 0))[0] || null;
// The roster a new game starts with: the fullest copy there is — this device's saved team, a roster saved on the
// school's page, or another scorer's — newest on a tie. Your own shared copies count too (a page's roster is yours).
function bestRoster(name){
  const k = name && canonSchool(name); if (!k) return null;
  const all = (sharedRosters.list || []).filter(r => canonSchool(r.name) === k && Object.keys(r.roster || {}).length)
    .map(r => ({roster:r.roster, updated:r.updated || 0, from:'shared', owner:r.owner}));
  const boss = adminCopy(all); if (boss) return boss;
  const mine = (typeof savedTeams === 'function' ? savedTeams() : []).find(t => canonSchool(t.name) === k && Object.keys(t.roster || {}).length);
  if (mine) all.push({roster:mine.roster, updated:mine.updated || 0, from:'saved'});
  return all.sort((a, b) => Object.keys(b.roster).length - Object.keys(a.roster).length || b.updated - a.updated)[0] || null;
}
// Fill an empty roster box in Setup from bestRoster; a roster already typed or pasted is never replaced.
function fillSetupRoster(s){
  const nm = $(`#s-${s}-name`), box = $(`#s-${s}-roster`), hint = $(`#s-${s}-lib`);
  if (!nm || !box) return;
  // A box still holding what was filled in for another school follows the school; anything typed stays.
  const auto = !!box.dataset.auto && box.value === box.dataset.auto;
  if (box.value.trim() && !auto) return;
  const b = nm.value.trim() && bestRoster(nm.value.trim());
  if (!b){ if (auto){ box.value = ''; box.dataset.auto = ''; if (hint) hint.textContent = ''; } return; }
  const text = rosterToText(b.roster); if (auto && text === box.value) return;
  box.value = text; box.dataset.auto = text;
  if (hint) hint.textContent = `Roster filled in from ${b.from === 'saved' ? 'your saved teams' : 'the one saved for this school'}: ${plural2(Object.keys(b.roster).length, 'player')}.`;
}
// The best copy of a school's roster for showing on its page: the fullest, then the newest, counting this
// device's saved team as well as everyone else's shared copies.
function rosterFor(name){
  const k = name && canonSchool(name); if (!k) return null;
  const all = (sharedRosters.list || []).filter(r => canonSchool(r.name) === k && Object.keys(r.roster || {}).length)
    .map(r => ({roster:r.roster, updated:r.updated || 0, owner:r.owner}));
  const mine = (typeof savedTeams === 'function' ? savedTeams() : []).find(t => canonSchool(t.name) === k && Object.keys(t.roster || {}).length);
  if (mine) all.push({roster:mine.roster, updated:mine.updated || 0});
  const boss = adminCopy(all);
  const best = boss ? Object.assign(boss, {count:Object.keys(boss.roster).length}) : all.map(r => Object.assign(r, {count:Object.keys(r.roster).length}))
    .sort((a, b) => b.count - a.count || b.updated - a.updated)[0];
  if (!best) return null;
  return {players:Object.entries(best.roster).map(([num, v]) => ({num:String(num), name:playerName(v)}))
    .sort((a, b) => (parseInt(a.num) || 999) - (parseInt(b.num) || 999)), count:best.count, fromGames:false};
}

// Failing a shared roster, the players a school's own games know: a pasted box score gives names with no
// numbers, a tracked game gives numbers and whatever names its roster had.
function rosterFromGames(name){
  const k = name && canonSchool(name); if (!k || !allGames.idx) return null;
  const out = new Map();                                   // key -> {num, name}
  schoolRows(name).forEach(r => {
    const x = r.x;
    // From season.json: the names that game knew, with no numbers.
    if (x.players){
      (x.players[r.side === 'A' ? 'a' : 'h'] || []).forEach(n => { if (n && !out.has(n)) out.set(n, {num:'', name:n}); });
      return;
    }
    if (!(x.kind !== 'score' && ((x.plays && x.plays.length) || x.box))) return;
    if (x.box){
      const b = boxData(x); if (!b || !b.pl) return;   // a snapshot game only says there was a box score
      Object.keys(b.pl[r.side] || {}).forEach(n => { if (n !== 'team' && !out.has(n)) out.set(n, {num:'', name:n}); });
      return;
    }
    let rep; try { rep = replay(x); } catch (e) { return; }
    const roster = (x.teams[r.side] || {}).roster || {};
    Object.values(rep.S.pl[r.side] || {}).forEach(p => {
      if (p.n === 'team') return;
      const nm = playerName(rosterGet(roster, p.n, r.side)) || '';
      const key = nm || '#' + p.n;
      if (!out.has(key)) out.set(key, {num:String(p.n), name:nm});
    });
  });
  if (!out.size) return null;
  const list = [...out.values()].sort((a, b) => (+a.num || 999) - (+b.num || 999) || a.name.localeCompare(b.name));
  return {players:list, count:list.length, fromGames:true};
}

// Put a saved roster up for everyone (only when signed in, and only a real school with players on it).
function shareRoster(t){
  if (!sync.user || !sync.api || !t || !t.name || DEFAULT_TEAM_NAMES.includes(teamKey(t.name))) return;
  if (!Object.keys(t.roster || {}).length || !sharedRosters.list) return;   // (not before the saved copies are in)
  // Adds to your copy, never shrinks it: a game set up with half a roster mustn't wipe out the full one saved
  // for the school (a roster is cut down only on the school's own page).
  const id = `roster${stTag}-${teamKey(t.name)}-${sync.user.uid}`, mine = (sharedRosters.list || []).find(r => r.id === id);
  const roster = Object.assign({}, mine && mine.roster, t.roster), n = Object.keys(roster).length;
  const {fsM, fsdb} = sync.api, r = {name:t.name, roster, count:n, updated:Date.now()};
  putDoc(fsM, fsM.doc(fsdb, 'pressbox', id),
    {owner:sync.user.uid, updated:r.updated, public:true, kind:'roster', title:`${t.name} roster`, json:JSON.stringify(r)}).catch(() => {});
}
// The line under a roster box in Setup: up to three others' copies, each with Use it.
function sharedHint(s, name){
  const day = r => new Date(r.updated).toLocaleDateString('en-US', {month:'short', day:'numeric'});
  // Already in the box (Setup fills the fullest copy in on its own): it says so, instead of a Use it that seems to do
  // nothing (Chuck, 2026-11-27: "i'm clicking on use it and it's not using it").
  const box = $(`#s-${s}-roster`), has = r => box && box.value.trim() === rosterToText(r.roster).trim();
  return rostersFor(name).slice(0, 3).map(r => `Shared roster: ${plural2(r.count, 'player')}, updated ${day(r)}.
    ${has(r) ? '<b>In use</b>' : `<button type="button" class="linkbtn" data-use-shared="${esc(r.id)}" data-side="${s}">Use it</button>`}`).join('<br>');
}
function refreshRosterHints(){
  ['A', 'H'].forEach(s => { const el = $(`#s-${s}-shared`), nm = $(`#s-${s}-name`); fillSetupRoster(s); if (el && nm) el.innerHTML = sharedHint(s, nm.value.trim()); });
  renderTeamPage();   // a school's page lists its roster too
}
document.addEventListener('input', e => { if (e.target.id && /^s-[AH]-name$/.test(e.target.id)){ refreshRosterHints(); fillSetupFormat(); } });
// The schools say the format: both 11-man schools means 11-man; otherwise the smaller game either school plays
// (a 6-man school makes it 6-man). A format picked by hand is left alone, and so is a school we don't know.
function fillSetupFormat(){
  const seg = $('#s-men'); if (!seg || seg.dataset.picked) return;
  const a = ($('#s-A-name') || {}).value, h = ($('#s-H-name') || {}).value;
  const ms = [a, h].map(n => menOfSchool((n || '').trim())).filter(Boolean);
  if (!ms.length) return;
  const men = ms.includes(6) ? 6 : ms.includes(8) ? 8 : 11;
  seg.querySelectorAll('[data-men]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.men === men)));
  const hint = $('#s-rulehint'); if (hint) hint.textContent = ruleHint(men);
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-use-shared]'); if (!b || ui.viewer) return;
  const r = (sharedRosters.list || []).find(x => x.id === b.dataset.useShared), box = $(`#s-${b.dataset.side}-roster`);
  if (!r || !box) return;
  box.value = rosterToText(r.roster);
  const el = $(`#s-${b.dataset.side}-shared`), nm = $(`#s-${b.dataset.side}-name`); if (el && nm) el.innerHTML = sharedHint(b.dataset.side, nm.value.trim());
  toast(`Using the shared ${r.name} roster`);
});
/* 2025 season stats for the Butler County schools, from "2025 Butler County Leaderboard.xlsx" (its PLAYERS sheet):
   each player's season totals. No games, records, points or kicking are in it. Passing pc/pa/py/ptd/pint, rushing
   ru/ry/rtd, receiving re/rey/retd. */
const STATS_2025 = [
  {"name":"Ben Reynolds","team":"Andover","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":12,"rey":192,"retd":2},
  {"name":"Barrett Hill","team":"Andover","yr":"SR","pc":0,"pa":1,"py":0,"ptd":0,"pint":1,"ru":51,"ry":516,"rtd":3,"re":7,"rey":191,"retd":2},
  {"name":"Gatlin Tilson","team":"Andover","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":4,"rey":99,"retd":1},
  {"name":"Leland Schmaucher","team":"Andover","yr":"JR","pc":0,"pa":1,"py":0,"ptd":0,"pint":0,"ru":18,"ry":62,"rtd":2,"re":2,"rey":11,"retd":0},
  {"name":"Pete Vega","team":"Andover","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":213,"ry":1016,"rtd":7,"re":0,"rey":0,"retd":0},
  {"name":"Will Quinn","team":"Andover","yr":"JR","pc":26,"pa":40,"py":504,"ptd":5,"pint":1,"ru":118,"ry":775,"rtd":17,"re":0,"rey":0,"retd":0},
  {"name":"Nas Williams","team":"Andover","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":32,"ry":185,"rtd":5,"re":0,"rey":0,"retd":0},
  {"name":"Kaeden Stuart","team":"Andover","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":6,"ry":89,"rtd":1,"re":0,"rey":0,"retd":0},
  {"name":"Brooks Brown","team":"Andover","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":5,"ry":18,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Brody Bailey","team":"Andover","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":1,"ry":10,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Tyler Jones","team":"Andover","yr":"SO","pc":0,"pa":1,"py":0,"ptd":0,"pint":0,"ru":3,"ry":9,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Carson Goentzel","team":"Andover","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":2,"ry":9,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Daniel Beck","team":"Andover","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":1,"ry":4,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Jaxson Siroky","team":"Andover","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":1,"ry":1,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Cooper Mason","team":"Andover Central","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":2,"ry":4,"rtd":0,"re":27,"rey":308,"retd":3},
  {"name":"Noah Sawdy","team":"Andover Central","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":24,"rey":288,"retd":2},
  {"name":"Jett Thompson","team":"Andover Central","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":8,"rey":118,"retd":0},
  {"name":"Caden Rubio","team":"Andover Central","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":6,"rey":101,"retd":1},
  {"name":"Jaxson Green","team":"Andover Central","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":170,"ry":1314,"rtd":14,"re":6,"rey":68,"retd":1},
  {"name":"Bryce Skahan","team":"Andover Central","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":2,"rey":6,"retd":0},
  {"name":"Aiden Jordan","team":"Andover Central","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":1,"rey":3,"retd":0},
  {"name":"Bubba Hall","team":"Andover Central","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":32,"ry":85,"rtd":1,"re":0,"rey":0,"retd":0},
  {"name":"Max Olson","team":"Andover Central","yr":"SR","pc":75,"pa":156,"py":900,"ptd":7,"pint":5,"ru":54,"ry":79,"rtd":3,"re":0,"rey":0,"retd":0},
  {"name":"Bobby Sands","team":"Andover Central","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":1,"ry":2,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Trey DeGarmo","team":"Andover Central","yr":"FR","pc":0,"pa":1,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Brecken Albert","team":"Augusta","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":34,"rey":745,"retd":9},
  {"name":"Cade Camac","team":"Augusta","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":3,"ry":7,"rtd":0,"re":12,"rey":265,"retd":2},
  {"name":"Roman Bridwell","team":"Augusta","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":3,"ry":44,"rtd":0,"re":11,"rey":153,"retd":1},
  {"name":"Jett Highfill","team":"Augusta","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":1,"ry":12,"rtd":0,"re":5,"rey":101,"retd":1},
  {"name":"Bryce Schwinn","team":"Augusta","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":8,"rey":97,"retd":0},
  {"name":"Owen Roberts","team":"Augusta","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":130,"ry":816,"rtd":7,"re":9,"rey":92,"retd":0},
  {"name":"Cade Wills","team":"Augusta","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":5,"rey":86,"retd":0},
  {"name":"Rylee McMichael","team":"Augusta","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":2,"rey":40,"retd":0},
  {"name":"Jackson Ingram","team":"Augusta","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":6,"ry":9,"rtd":3,"re":4,"rey":33,"retd":1},
  {"name":"Cyrus Hubbard","team":"Augusta","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":1,"rey":8,"retd":0},
  {"name":"Gunner Highfill","team":"Augusta","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":4,"ry":8,"rtd":0,"re":1,"rey":2,"retd":0},
  {"name":"Nick Robbins","team":"Augusta","yr":"FR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":1,"rey":0,"retd":0},
  {"name":"Brody Haskell","team":"Augusta","yr":"SR","pc":97,"pa":169,"py":1628,"ptd":13,"pint":11,"ru":79,"ry":503,"rtd":5,"re":0,"rey":0,"retd":0},
  {"name":"Jaydyn Harris","team":"Augusta","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":18,"ry":118,"rtd":3,"re":0,"rey":0,"retd":0},
  {"name":"Cannon Terry","team":"Augusta","yr":"FR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":10,"ry":31,"rtd":1,"re":0,"rey":0,"retd":0},
  {"name":"Mason Skov","team":"Augusta","yr":"SO","pc":2,"pa":2,"py":2,"ptd":0,"pint":0,"ru":1,"ry":16,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Cooper Witty","team":"Bluestem","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":1,"rey":46,"retd":1},
  {"name":"Axton Vice","team":"Bluestem","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":113,"ry":769,"rtd":8,"re":5,"rey":25,"retd":0},
  {"name":"Hunter Thompson","team":"Bluestem","yr":"SR","pc":0,"pa":1,"py":0,"ptd":0,"pint":1,"ru":2,"ry":41,"rtd":1,"re":1,"rey":23,"retd":1},
  {"name":"Dallyn Ashley-Moore","team":"Bluestem","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":1,"rey":23,"retd":0},
  {"name":"Evan Worrell","team":"Bluestem","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":9,"ry":12,"rtd":0,"re":1,"rey":10,"retd":1},
  {"name":"Logan Squier","team":"Bluestem","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":51,"ry":459,"rtd":4,"re":1,"rey":3,"retd":0},
  {"name":"Emmett Brice","team":"Bluestem","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":1,"rey":3,"retd":0},
  {"name":"Ayson Shepherd","team":"Bluestem","yr":"JR","pc":11,"pa":21,"py":137,"ptd":3,"pint":1,"ru":84,"ry":385,"rtd":2,"re":0,"rey":0,"retd":0},
  {"name":"Myles Highbarger","team":"Bluestem","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":12,"ry":105,"rtd":2,"re":0,"rey":0,"retd":0},
  {"name":"Tucker Reed","team":"Bluestem","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":3,"ry":14,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Dominic Sawyer","team":"Circle","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":2,"ry":-3,"rtd":0,"re":33,"rey":555,"retd":5},
  {"name":"Jason Smith","team":"Circle","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":64,"ry":669,"rtd":7,"re":11,"rey":233,"retd":2},
  {"name":"Jay Bonewitz","team":"Circle","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":4,"ry":16,"rtd":0,"re":15,"rey":169,"retd":2},
  {"name":"Rocky Cosby","team":"Circle","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":12,"rey":128,"retd":0},
  {"name":"Bodie Janzen","team":"Circle","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":5,"rey":101,"retd":1},
  {"name":"Frank Ekue","team":"Circle","yr":"SR","pc":0,"pa":1,"py":0,"ptd":0,"pint":0,"ru":86,"ry":343,"rtd":3,"re":7,"rey":62,"retd":0},
  {"name":"Aymon Oliver","team":"Circle","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":14,"ry":25,"rtd":0,"re":3,"rey":42,"retd":0},
  {"name":"Gabe Duncan","team":"Circle","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":3,"rey":19,"retd":0},
  {"name":"Cody Hoefer","team":"Circle","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":1,"rey":1,"retd":0},
  {"name":"Cole Wilbur","team":"Circle","yr":"SO","pc":48,"pa":101,"py":632,"ptd":4,"pint":5,"ru":45,"ry":85,"rtd":1,"re":0,"rey":0,"retd":0},
  {"name":"Jarrion Johnson","team":"Circle","yr":"FR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":1,"ry":3,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Mason Stobart","team":"Circle","yr":"SR","pc":42,"pa":95,"py":678,"ptd":6,"pint":6,"ru":6,"ry":-39,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Bronsyn Knisley","team":"Douglass","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":22,"rey":531,"retd":7},
  {"name":"Carter Green","team":"Douglass","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":105,"ry":724,"rtd":12,"re":10,"rey":99,"retd":2},
  {"name":"Wyatt Moore","team":"Douglass","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":2,"ry":-4,"rtd":0,"re":8,"rey":82,"retd":0},
  {"name":"Brody Rush","team":"Douglass","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":2,"rey":65,"retd":0},
  {"name":"Justin West","team":"Douglass","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":8,"rey":57,"retd":0},
  {"name":"Charlie Kielhorn","team":"Douglass","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":30,"ry":140,"rtd":1,"re":2,"rey":38,"retd":0},
  {"name":"Ryan Stiner","team":"Douglass","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":14,"ry":101,"rtd":1,"re":2,"rey":37,"retd":0},
  {"name":"Hunter West","team":"Douglass","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":61,"ry":215,"rtd":0,"re":2,"rey":3,"retd":0},
  {"name":"Kane Ast","team":"Douglass","yr":"JR","pc":54,"pa":114,"py":910,"ptd":10,"pint":9,"ru":56,"ry":224,"rtd":1,"re":0,"rey":0,"retd":0},
  {"name":"Oliver Tilton","team":"Douglass","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":8,"ry":20,"rtd":1,"re":0,"rey":0,"retd":0},
  {"name":"Cooper Prather","team":"Douglass","yr":"FR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":2,"ry":5,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Jaxson Brewer","team":"Douglass","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":1,"ry":4,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Peyton Wight","team":"El Dorado","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":23,"ry":-18,"rtd":0,"re":16,"rey":149,"retd":0},
  {"name":"Nellieon Williams","team":"El Dorado","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":8,"rey":100,"retd":0},
  {"name":"Hunter Conrad","team":"El Dorado","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":44,"ry":160,"rtd":0,"re":8,"rey":69,"retd":1},
  {"name":"Kingston Klein","team":"El Dorado","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":4,"rey":54,"retd":0},
  {"name":"DJ Mitchell","team":"El Dorado","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":5,"ry":-6,"rtd":0,"re":3,"rey":48,"retd":0},
  {"name":"Maddix Soper","team":"El Dorado","yr":"JR","pc":0,"pa":1,"py":0,"ptd":0,"pint":0,"ru":3,"ry":4,"rtd":0,"re":5,"rey":46,"retd":1},
  {"name":"Kolby Cooper","team":"El Dorado","yr":"FR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":2,"rey":28,"retd":0},
  {"name":"Cameron Fullerton","team":"El Dorado","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":2,"rey":14,"retd":0},
  {"name":"Daniel Bowlin","team":"El Dorado","yr":"JR","pc":53,"pa":130,"py":508,"ptd":2,"pint":9,"ru":74,"ry":11,"rtd":1,"re":1,"rey":13,"retd":0},
  {"name":"Jaxson Markowitz","team":"El Dorado","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":8,"ry":3,"rtd":0,"re":1,"rey":-1,"retd":0},
  {"name":"Britton Wescott","team":"El Dorado","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":3,"rey":-3,"retd":0},
  {"name":"Skyler Demel","team":"El Dorado","yr":"SO","pc":1,"pa":2,"py":13,"ptd":0,"pint":1,"ru":2,"ry":-18,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Ty Finley","team":"Flinthills","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":11,"ry":40,"rtd":0,"re":13,"rey":201,"retd":6},
  {"name":"Beau Hall","team":"Flinthills","yr":"JR","pc":2,"pa":4,"py":13,"ptd":0,"pint":0,"ru":151,"ry":1331,"rtd":22,"re":12,"rey":159,"retd":1},
  {"name":"Hunter Davis","team":"Flinthills","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":1,"ry":-4,"rtd":0,"re":6,"rey":78,"retd":0},
  {"name":"Garrett Jackson","team":"Flinthills","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":4,"rey":70,"retd":0},
  {"name":"Taylor Carroll","team":"Flinthills","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":3,"ry":9,"rtd":1,"re":5,"rey":43,"retd":0},
  {"name":"Deken Girty","team":"Flinthills","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":7,"rey":40,"retd":0},
  {"name":"Jaxon Swafford","team":"Flinthills","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":4,"ry":16,"rtd":0,"re":2,"rey":25,"retd":0},
  {"name":"Tripp Carney","team":"Flinthills","yr":"JR","pc":37,"pa":86,"py":498,"ptd":6,"pint":3,"ru":47,"ry":252,"rtd":6,"re":3,"rey":19,"retd":0},
  {"name":"Cody Wells","team":"Flinthills","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":1,"ry":8,"rtd":0,"re":1,"rey":8,"retd":0},
  {"name":"Newell Marsh","team":"Flinthills","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":3,"ry":-9,"rtd":0,"re":3,"rey":0,"retd":0},
  {"name":"Kaleb Grunder","team":"Flinthills","yr":"SO","pc":11,"pa":24,"py":96,"ptd":1,"pint":3,"ru":14,"ry":26,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Mason Randall","team":"Flinthills","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":1,"ry":3,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Shawn Kenneson","team":"Flinthills","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":1,"ry":1,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Aiden Davis","team":"Flinthills","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":1,"ry":-4,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Talon Scribner","team":"Flinthills","yr":"JR","pc":2,"pa":2,"py":8,"ptd":0,"pint":0,"ru":2,"ry":-8,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Parker Sutton","team":"Flinthills","yr":"SR","pc":0,"pa":1,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Sam Tillotson","team":"Remington","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":15,"rey":200,"retd":0},
  {"name":"Elliott Hochstetler","team":"Remington","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":11,"rey":162,"retd":1},
  {"name":"Ryder Armstrong","team":"Remington","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":14,"ry":8,"rtd":0,"re":14,"rey":146,"retd":0},
  {"name":"Severo De La Rosa","team":"Remington","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":1,"ry":1,"rtd":0,"re":14,"rey":140,"retd":0},
  {"name":"Skylar Knowles","team":"Remington","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":4,"ry":14,"rtd":0,"re":10,"rey":134,"retd":0},
  {"name":"Ethan Zeurcher","team":"Remington","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":6,"ry":15,"rtd":0,"re":7,"rey":70,"retd":0},
  {"name":"Asher Irving","team":"Remington","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":4,"rey":61,"retd":0},
  {"name":"Ethan Koehn","team":"Remington","yr":"FR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":2,"ry":4,"rtd":0,"re":6,"rey":58,"retd":1},
  {"name":"Darian Schwind","team":"Remington","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":75,"ry":413,"rtd":2,"re":8,"rey":22,"retd":0},
  {"name":"Breeson George","team":"Remington","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":1,"rey":9,"retd":0},
  {"name":"Pius Graf","team":"Remington","yr":"SR","pc":92,"pa":179,"py":994,"ptd":5,"pint":12,"ru":92,"ry":244,"rtd":5,"re":0,"rey":0,"retd":0},
  {"name":"Darius Hancock","team":"Remington","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":51,"ry":207,"rtd":1,"re":0,"rey":0,"retd":0},
  {"name":"Kaden Kramer","team":"Remington","yr":"FR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":3,"ry":22,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Rueben Jury","team":"Remington","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":4,"ry":19,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Caleb Klingenberg","team":"Remington","yr":"FR","pc":4,"pa":7,"py":52,"ptd":0,"pint":0,"ru":6,"ry":-1,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Sebastian Bentley","team":"Rose Hill","yr":"SR","pc":0,"pa":1,"py":0,"ptd":0,"pint":0,"ru":7,"ry":30,"rtd":1,"re":13,"rey":185,"retd":1},
  {"name":"Cooper Dees","team":"Rose Hill","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":8,"rey":165,"retd":2},
  {"name":"KJ Jones","team":"Rose Hill","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":108,"ry":985,"rtd":17,"re":6,"rey":144,"retd":2},
  {"name":"Leven Jones","team":"Rose Hill","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":2,"rey":33,"retd":1},
  {"name":"Kai Kirchhoff-Jones","team":"Rose Hill","yr":"JR","pc":0,"pa":1,"py":0,"ptd":0,"pint":0,"ru":80,"ry":618,"rtd":7,"re":1,"rey":25,"retd":0},
  {"name":"Remington Merlau","team":"Rose Hill","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":16,"ry":32,"rtd":1,"re":2,"rey":16,"retd":0},
  {"name":"Andrew Poss","team":"Rose Hill","yr":"JR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":0,"ry":0,"rtd":0,"re":1,"rey":7,"retd":0},
  {"name":"Kaden Stuhr","team":"Rose Hill","yr":"SR","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":9,"ry":167,"rtd":2,"re":1,"rey":1,"retd":0},
  {"name":"Isaac Hill","team":"Rose Hill","yr":"JR","pc":0,"pa":2,"py":0,"ptd":0,"pint":0,"ru":8,"ry":115,"rtd":0,"re":0,"rey":0,"retd":0},
  {"name":"Zander Ford","team":"Rose Hill","yr":"JR","pc":30,"pa":75,"py":531,"ptd":6,"pint":4,"ru":34,"ry":113,"rtd":2,"re":0,"rey":0,"retd":0},
  {"name":"Elias Hernandez","team":"Rose Hill","yr":"SO","pc":0,"pa":0,"py":0,"ptd":0,"pint":0,"ru":12,"ry":34,"rtd":0,"re":0,"rey":0,"retd":0}
];

/* Names for jersey numbers a game's own roster doesn't have. A scorer may start a game with half a roster; the
   fuller one saved later for the school (on its page or in Setup) names the rest, for display only: nothing is
   written back to the game. Pages that already watch the shared rosters use them; a viewer's page asks for
   just that school's copies, and only when a game shows a number with no name. */
const rosterFill = {};
function fillName(teamName, n, s){
  const k = teamName && canonSchool(teamName); if (!k || n == null || n === '' || n === 'team') return '';
  if (sharedRosters.list){ const b = bestRoster(teamName); return b ? rosterGet(b.roster, n, s) || '' : ''; }
  if (!ui.viewer) return '';
  if (!(k in rosterFill)) loadFillRoster(teamName);
  return rosterFill[k] ? rosterGet(rosterFill[k], n, s) || '' : '';
}
async function loadFillRoster(name){
  const k = canonSchool(name); rosterFill[k] = null;
  try {
    const {fsM, fsdb} = await viewerApi();
    const snap = await fsM.getDocs(fsM.query(fsM.collection(fsdb, 'pressbox'), fsM.where('public', '==', true),
      fsM.where('kind', '==', 'roster' + stTag), fsM.where('title', '==', `${name} roster`)));
    let best = null;
    snap.forEach(d => {
      const v = d.data(); if (v.deleted || !v.json) return;
      try { const r = JSON.parse(v.json), c = Object.keys(r.roster || {}).length;
        if (c && (!best || c > best.c || (c === best.c && (r.updated || 0) > best.u))) best = {roster:r.roster, c, u:r.updated || 0}; } catch (e) {}
    });
    if (!best) return;
    rosterFill[k] = best.roster;
    clearTimeout(loadFillRoster.t); loadFillRoster.t = setTimeout(rosterFilled, 50);
  } catch (e) {}
}
function rosterFilled(){
  if (ui.county) return renderCounty();
  if (g && ui.viewer) refresh();
  if (ui.board) renderScoreboard();
}
/* ================================================================
   Others (admin only): every other scorer's games, shared or not, in
   their own window beside Games. Read-only: open one to watch it.
   The database lets only the admin's account read the unshared ones
   (fb stats/firestore.rules, isAdmin).
   ================================================================ */
const others = {list:null, err:'', unsub:null, show:'all'};
const agoText = ms => {
  const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} hr ago` : `${Math.round(m / 1440)} days ago`;
};
// Every game another scorer keeps: tracked games, box scores and quick scores (not their saved rosters or team
// lists). Live, so a game in progress updates while the window is open.
function watchOthers(){
  if (others.unsub || !sync.api || !sync.user || sync.user.uid !== ADMIN_UID) return;
  const {fsM, fsdb} = sync.api;
  const redraw = () => { if (ui.dlg === 'others' && dlg().open) dlg().innerHTML = dlgOthers(); };
  others.unsub = fsM.onSnapshot(fsM.collection(fsdb, 'pressbox'), snap => {
    const list = [], who = {};
    snap.forEach(d => {
      const v = d.data();
      if (v.kind === 'user' && v.email){ who[v.owner] = v.email; return; }
      if (v.deleted || !v.json || otherSt(v) || v.owner === ADMIN_UID || ['roster', 'teams', 'hidden', 'records'].includes(v.kind)) return;
      try {
        const x = Object.assign(JSON.parse(v.json), {id:d.id});
        if (x.teams && x.teams.A && x.teams.H) list.push({x, owner:v.owner || '', shared:!!v.public, updated:v.updated || x.updated || 0});
      } catch (e) {}
    });
    list.forEach(o => { o.email = who[o.owner] || ''; });
    others.list = list.sort((a, b) => b.updated - a.updated); others.err = ''; redraw();
  }, e => {
    others.unsub = null;   // opening the window again tries again
    others.err = String((e && e.code) || '').includes('permission')
      ? 'The database isn’t letting your account read other scorers’ unshared games yet. Paste the updated rules (fb stats/firestore.rules) into the Firebase console and Publish, then open this again.'
      : 'Can’t load other scorers’ games right now. Check your connection and try again.';
    redraw();
  });
}
const othersSum = new Map();
function othersRow(o){
  const {x} = o, A = x.teams.A, H = x.teams.H;
  // Each game's line worked out once per version: this window is redrawn on every sync change (2026-11-27, Safari froze).
  const key = `${x.id}:${o.updated || x.updated || 0}:${(x.plays || []).length}`;
  let m = othersSum.get(key);
  if (!m){ try { m = summary(Object.assign({plays:[]}, x)); } catch (e) { m = {score:{A:0, H:0}, status:'—', pre:true}; } othersSum.set(key, m); }
  const how = x.kind === 'score' ? 'quick score' : x.box ? 'box score' : `${(x.plays || []).length} plays`;
  // A quick score is just a score: there's no game behind it to watch.
  const watch = x.kind === 'score' ? '' : `<a class="btn small" href="?game=${encodeURIComponent(x.id)}" target="_blank" rel="noopener">Watch</a>`;
  // A quick score is a score and nothing else; there are no plays to fix.
  const mine = db.games[x.id] && db.games[x.id].foreign;
  const edit = x.kind === 'score' ? '' : `<button class="btn small${mine ? ' primary' : ''}" data-adopt="${esc(x.id)}">${mine ? 'Back to editing' : 'Edit'}</button>`;
  // Put another scorer's game on the scoreboards, or take it off again. It stays their game and keeps updating
  // as they enter plays; this only says whether everyone can see it.
  const live = `<button class="btn small${o.shared ? '' : ' primary'}" data-golive="${esc(x.id)}">${o.shared ? 'Take off' : 'Push live'}</button>`;
  return `<div class="gitem"><div><b>${esc(A.abbr || A.name)} ${m.pre ? '' : m.score.A} at ${esc(H.abbr || H.name)} ${m.pre ? '' : m.score.H}</b>`
    + `<span class="cur-tag"${o.shared ? '' : ' style="color:var(--flag-ink)"'}>${o.shared ? 'Shared' : 'Not shared'}</span>
    <div class="meta">${esc(A.name)} at ${esc(H.name)} · ${gameDay(x).toLocaleDateString()} · ${esc(m.status)} · ${how} · ${o.email ? `<b>${esc(o.email)}</b>` : `scorer ${esc(o.owner.slice(0, 6))}`} · updated ${agoText(o.updated)}</div></div>
    <div class="acts">${watch}${edit}${live}<button class="btn small danger" data-odel="${esc(x.id)}">${ui.confirm === 'o:' + x.id ? 'Tap again' : 'Delete'}</button></div></div>`;
}
function dlgOthers(){
  let body;
  if (!sync.user || sync.user.uid !== ADMIN_UID) body = '<p class="hint">Only the admin account can see other scorers’ games. Sign in with it under Games.</p>';
  else if (others.err) body = `<p class="hint">${esc(others.err)}</p>`;
  else if (!others.list){ watchOthers(); body = '<p class="hint">Loading every scorer’s games…</p>'; }
  else {
    const L = others.list, notShared = L.filter(o => !o.shared).length, scorers = new Set(L.map(o => o.owner)).size;
    const rows = L.filter(o => others.show === 'all' || (others.show === 'private' ? !o.shared : o.shared));
    const pick = (k, label) => `<button type="button" class="btn small${others.show === k ? ' primary' : ''}" data-others-show="${k}">${label}</button>`;
    body = `<p class="hint">${L.length} game${L.length === 1 ? '' : 's'} from ${scorers} other scorer${scorers === 1 ? '' : 's'}${notShared ? ` · ${notShared} not shared` : ''}. Only you can see this list.</p>
      <div class="line">${pick('all', 'All')}${pick('private', 'Not shared')}${pick('shared', 'Shared')}</div>
      <div class="glist">${rows.map(othersRow).join('') || '<p class="hint">None here.</p>'}</div>`;
  }
  return `${dlgHead('Others')}<div class="dlg-bd">${body}</div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-others-show]'); if (!b) return;
  others.show = b.dataset.othersShow; dlg().innerHTML = dlgOthers();
});

/* ---------- editing someone else's game ----------
   A game opened from this window is a copy on this device, marked with whose
   it is. It syncs nowhere on its own: the admin saves it back to the scorer's
   own record on purpose, and only after the database agrees that the scorer
   hasn't changed it in the meantime. */
function adoptGame(id){
  // Already editing it: go back to that copy rather than throwing away the work in it.
  if (db.games[id] && db.games[id].foreign){
    g = db.games[id]; resetUi(); setCurrent(); closeDialog(); refresh();
    return toast('Back to your copy of their game');
  }
  const o = (others.list || []).find(v => v.x.id === id);
  if (!o) return toast('That game isn’t loaded any more');
  adoptCopy(id, o);
}
// ?edit=<id> of a game another scorer keeps, from the Edit button on its own page.
async function editAnyone(id){
  try {
    const {fsM, fsdb} = sync.api, snap = await fsM.getDoc(fsM.doc(fsdb, 'pressbox', id)), d = snap.exists() ? snap.data() : null;
    if (!d || d.deleted || !d.json || otherSt(d)) return toast('That game is no longer in the database');
    adoptCopy(id, {x:Object.assign(JSON.parse(d.json), {id}), owner:d.owner || '', updated:d.updated || 0});
  } catch (e) { toast('Couldn’t open that game. Check your connection and try again.'); }
}
function adoptCopy(id, o){
  let copy; try { copy = soundGame(JSON.parse(JSON.stringify(o.x))); } catch (e) { copy = null; }
  if (!copy) return toast('That game can’t be opened');
  copy.foreign = {uid:o.owner, base:o.updated || copy.updated || 0};
  db.games[id] = copy; g = copy; resetUi(); ui.start = false; setCurrent(); closeDialog(); refresh();
  toast(`Editing ${scorerName(o.owner)}’s game`);
}
const scorerName = uid => `scorer ${String(uid || '').slice(0, 6)}`;

/* ---------- putting someone else's game on the scoreboards ----------
   The database lets the admin change another scorer's game as long as it stays theirs (firestore.rules,
   isAdmin), so this sets the one field that decides who can see it. Nothing else about the game is touched:
   they go on keeping it, and every play they enter shows up live. The week goes in alongside, because that is
   what the scoreboards ask the database for, and a game saved before weeks existed hasn't got one. */
// Other scorers' private games that are already final go on the scoreboards too (Chuck, 2026-10-27), each once:
// finalLive marks it, so one the scorer or the admin takes off again stays off. Run when the admin signs in.
// It replays every private game it looks at, and the admin's devices sign in on every page, so it ran on each page
// load and froze the browser (Chuck, 2026-10-30). Now: once a day per device, games saved in the last ten days only,
// and a breath between games so the page can still draw and scroll.
async function pushPrivateFinals(){
  if (quietNow()) return;   // between seasons a private game stays private (0-site.js)
  if (!sync.api || !sync.user || sync.user.uid !== ADMIN_UID) return;
  const day = new Date().toDateString();
  try { if (localStorage.getItem('pressbox.finalsCheck' + stTag) === day) return; localStorage.setItem('pressbox.finalsCheck' + stTag, day); } catch (e) { return; }
  const {fsM, fsdb} = sync.api, since = Date.now() - 10 * 864e5;
  try {
    const snap = await fsM.getDocs(fsM.query(fsM.collection(fsdb, 'pressbox'), fsM.where('public', '==', false)));
    let n = 0;
    for (const d of snap.docs){
      const v = d.data();
      if (v.deleted || !v.json || otherSt(v) || v.finalLive || v.owner === ADMIN_UID || v.kind || (v.updated || 0) < since) continue;
      await new Promise(r => setTimeout(r, 30));
      let x; try { x = Object.assign(JSON.parse(v.json), {id:d.id}); } catch (e) { continue; }
      if (!x.teams || !x.teams.A || !x.teams.H || x.sample || x.finalLive || quietGame(x)) continue;
      let fin = false; try { fin = !!summary(Object.assign({plays:[]}, x)).fin; } catch (e) {}
      if (!fin) continue;
      await patchDoc(fsM, fsM.doc(fsdb, 'pressbox', d.id), {public:true, finalLive:true, week:gameWeek(x)});
      n++;
    }
    if (n) toast(`${n} private final${n === 1 ? '' : 's'} put on the scoreboards`);
  } catch (e) {}
}
/* Deleting another scorer's game (Chuck, 2026-10-27: old games "just sitting, taking up space"). The rules let the
   admin update a scorer's document but not remove it, so it's emptied and marked deleted, the way a scorer's own
   Delete does it: off every scoreboard and list, and their devices drop it too. */
async function deleteOthersGame(id){
  if (ui.confirm !== 'o:' + id){ ui.confirm = 'o:' + id; dlg().innerHTML = dlgOthers(); return; }
  ui.confirm = null;
  if (!sync.api || !sync.user) return toast('Sign in first');
  try {
    const {fsM, fsdb} = sync.api;
    await patchDoc(fsM, fsM.doc(fsdb, 'pressbox', id), {deleted:true, json:'', public:false, updated:Date.now()});
    if (db.games[id] && db.games[id].foreign){
      delete db.games[id];
      if (g && g.id === id){ g = newestGame() || sampleGame(); resetUi(); ui.start = idleGame(g); }
      setCurrent(); refresh();
    }
    toast('Game deleted');
  } catch (e) {
    toast(String((e && e.code) || '').includes('permission')
      ? 'The database wouldn’t allow that. Publish the updated rules (fb stats/firestore.rules), then try again.'
      : 'Couldn’t delete that game. Check your connection and try again.');
  }
  if (ui.dlg === 'others' && dlg().open) dlg().innerHTML = dlgOthers();
}
async function pushOthersLive(id){
  const o = (others.list || []).find(v => v.x.id === id);
  if (!o || !sync.api || !sync.user) return toast('That game isn’t loaded any more');
  const on = !o.shared;
  try {
    const {fsM, fsdb} = sync.api;
    await patchDoc(fsM, fsM.doc(fsdb, 'pressbox', id), {public:on, week:gameWeek(o.x), ...(on ? {finalLive:true} : {})});
    // A game taken off the scoreboards by hand shouldn't come back as hidden as well.
    if (on && hideList.ids.has(id)) toggleHide(id);
    toast(on ? `${o.x.teams.A.name} at ${o.x.teams.H.name} is live on the scoreboards` : 'Taken off the scoreboards');
  } catch (e) {
    toast(String((e && e.code) || '').includes('permission')
      ? 'The database wouldn’t allow that. Publish the updated rules (fb stats/firestore.rules), then try again.'
      : 'Couldn’t change that game. Check your connection and try again.');
  }
}

// Said plainly, above the game, the whole time it is open.
function renderForeign(){
  const el = $('#foreign'); if (!el) return;
  const f = !ui.viewer && g && g.foreign;
  el.hidden = !f;
  if (!f) return;
  const saved = (g.updated || 0) <= f.base;
  el.innerHTML = `<span>Editing <b>${esc(scorerName(f.uid))}</b>’s game. ${ui.confirm === 'foreign' ? 'They’ve saved since your last change, so yours are waiting.' : 'Your changes go live as you make them.'}</span>`
    + `<button type="button" class="${saved ? 'done' : ''}" data-foreign="save">${ui.confirm === 'foreign' ? 'Save anyway' : saved ? 'Saved' : (foreignAuto || {}).busy ? 'Saving…' : 'Save to their game'}</button>`
    + `<button type="button" class="done" data-foreign="drop">${ui.confirm === 'drop' ? 'Tap again to close' : 'Close their game'}</button>`;
}

// Chuck, 2026-11-28: "they should see my updates live." The admin's changes to someone else's game save on their
// own a moment after each one, so fans see them as they're made. The check stays: if the scorer has saved since,
// it stops and asks (Save anyway) instead of writing over their plays, and waits there until he answers.
var foreignAuto = {t:null, busy:false};   // var: renderForeign can run before this line does
function autoForeign(game){
  if (!game.foreign || !sync.user || sync.user.uid !== ADMIN_UID || ui.confirm === 'foreign') return;
  clearTimeout(foreignAuto.t);
  foreignAuto.t = setTimeout(() => { if (g === game && (game.updated || 0) > game.foreign.base) saveForeign(false, true); }, 800);
}
async function saveForeign(force, quiet){
  const f = g && g.foreign; if (!f) return;
  if (!sync.api || !sync.user || sync.user.uid !== ADMIN_UID) return toast('Sign in with the admin account first');
  const {fsM, fsdb} = sync.api, game = g, ref = fsM.doc(fsdb, 'pressbox', game.id);
  if (foreignAuto.busy) return autoForeign(game);   // one save at a time; the next change goes after it
  foreignAuto.busy = true; renderForeign();
  try {
    const snap = await fsM.getDoc(ref);
    if (!snap.exists()) return toast('That game is no longer in the database');
    const d = snap.data();
    // The scorer has been at it since this copy was taken: say so rather than wiping their work.
    if (!force && (d.updated || 0) > f.base){
      ui.confirm = 'foreign'; renderForeign();
      return toast('They’ve changed this game since you opened it — Save anyway to replace theirs');
    }
    const sent = game.updated || 0, now = Math.max(Date.now(), sent + 1);
    const out = Object.assign({}, game, {updated:now}); delete out.foreign;
    await putDoc(fsM, ref, {owner:d.owner, updated:now, public:!!d.public, week:gameWeek(out),
      title:`${out.teams.A.abbr} at ${out.teams.H.abbr}`, card:shareCard(out), json:JSON.stringify(out)});
    // A change made while this one was on its way is newer than what went up: it goes in the next save.
    const changed = (game.updated || 0) !== sent;
    game.updated = changed ? Math.max(game.updated, now + 1) : now;
    f.base = now; ui.confirm = null;
    setCurrent(); renderForeign();
    if (!quiet) toast('Saved to their game');
    if (changed) autoForeign(game);
  } catch (e) {
    const code = String((e && e.code) || '');
    toast(code.includes('permission')
      ? 'The database won’t let you change another scorer’s game yet. Publish the updated rules (firestore.rules) in the Firebase console.'
      : friendlySync(e) || 'Couldn’t save to their game');
  } finally { foreignAuto.busy = false; renderForeign(); }
}

function dropForeign(){
  if (!g || !g.foreign) return;
  const unsaved = (g.updated || 0) > g.foreign.base;
  if (unsaved && ui.confirm !== 'drop'){ ui.confirm = 'drop'; renderForeign(); return toast('Close without saving? Tap Close again'); }
  delete db.games[g.id]; ui.confirm = null;
  g = newestGame() || sampleGame(); resetUi(); ui.start = idleGame(g); setCurrent(); refresh();
  toast('Closed their game');
}

document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('[data-adopt]');
  if (a) return adoptGame(a.dataset.adopt);
  const L = e.target.closest && e.target.closest('[data-golive]');
  if (L) return void pushOthersLive(L.dataset.golive);
  const X = e.target.closest && e.target.closest('[data-odel]');
  if (X) return void deleteOthersGame(X.dataset.odel);
  const b = e.target.closest && e.target.closest('[data-foreign]'); if (!b) return;
  if (b.dataset.foreign === 'save') return saveForeign(ui.confirm === 'foreign');
  if (b.dataset.foreign === 'drop') return dropForeign();
});
/* ================================================================
   Win Probability: after every play, an estimate of how often a team
   in that spot goes on to win. It combines the score margin with the
   time left, plus what having the ball is worth at that down and field
   position, and a small home edge that fades as the clock runs.
   Standard football numbers, tuned for high school: 48 minutes, and
   more big swings than college. Tap the chart to walk the game.
   ================================================================ */
// The chart is drawn for the width it actually gets (about 340 px, in the side column or on a phone),
// so its labels show at their real size: a 300-wide plot with room on the right for 100 / 50 / 100.
const WP = {sigma:18, hfa:2, cache:{}, W:300, H:170, top:8, vbW:334};
// Where the chart starts. A game doesn't open even: the site's own line (ratings.json, by way of ourLine)
// says who should win and by how much, and that expected margin carries the chart until the game itself has
// said enough to take over. With no line for these two schools, it falls back to the small home edge.
function wpPrior(x){
  const OL = typeof ourLine === 'function' && x && x.teams ? ourLine(x.teams.A.name, x.teams.H.name) : null;
  // Held to four touchdowns: past that the chart would open pinned to the top with nowhere to go, and a high
  // school game is too loose to claim more before anyone has played a down.
  return OL ? Math.max(-28, Math.min(28, OL.spread)) : WP.hfa;   // points, positive when the home team is favored
}
const wpErf = x => {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return x >= 0 ? y : -y;
};
const wpPhi = z => 0.5 * (1 + wpErf(z / Math.SQRT2));
// Points the team with the ball can expect from here: about -0.5 backed up at its own goal, about 5.6 at the other.
const wpEP = (spot, FL, down) => (6.2 * Math.pow(Math.max(0, Math.min(1, spot / FL)), 1.2) - 0.5) * ({1:1, 2:0.95, 3:0.85, 4:0.6}[down] || 1);

// Seconds left in the quarter for each play. The clock a scorer types sticks until it's changed, so it's only a
// known time on the play where it changes (or the quarter's first play). Plays in between are spread evenly from
// that time to the next known one, or to the quarter's end; in a quarter still being played, about 25 seconds a play.
function wpClock(x, log, qSec, final){
  const n = log.length, est = new Array(n), known = new Array(n).fill(false);
  const raw = x.plays.map(p => typeof p.clk === 'number' ? p.clk : null);
  for (let i = 0; i < n; i++){
    const prev = i && log[i - 1].q === log[i].q ? raw[i - 1] : undefined;
    known[i] = raw[i] != null && raw[i] !== prev;
  }
  for (let i = 0; i < n;){
    let j = i; while (j < n && log[j].q === log[i].q) j++;          // this quarter is plays i .. j-1
    let lastT = qSec, lastK = i - 1;
    for (let k = i; k <= j; k++){
      if (k < j && !known[k]) continue;
      const open = k === j && j === n && !final;                     // the quarter being played now
      const t = Math.min(lastT, k < j ? raw[k] : open ? Math.max(0, lastT - 25 * (k - lastK)) : 0);
      for (let m = lastK + 1; m < k; m++) est[m] = lastT + (t - lastT) * (m - lastK) / (k - lastK);
      if (k < j){ est[k] = t; lastT = t; lastK = k; } else known.fill(false, lastK + 1, j);
    }
    i = j;
  }
  return {est, known};
}

// The visitors' chance after each play, with where that play falls on the game clock.
function wpSeries(x){
  const key = `${x.id}|${x.plays.length}|${x.updated || 0}|${typeof pre === 'object' && pre.rat ? 1 : 0}`;
  if (WP.cache[key]) return WP.cache[key];
  const RU = rulesOf(x), FL = RU.len, qSec = (x.set.qtr || 12) * 60, total = 4 * qSec;
  const prior = wpPrior(x);
  const full = replay(x), log = full.log, pts = [];
  const {est, known} = wpClock(x, log, qSec, full.st.final);
  log.forEach((e, i) => {
    const st = replay(x, i + 1).st, q = Math.min(e.q || 1, 5), c = est[i];
    const elapsed = q > 4 ? total + (qSec - c) * 0.25 : (q - 1) * qSec + (qSec - c);
    const remain = st.final ? 0 : q > 4 ? 30 : Math.max(0, total - elapsed);
    const t = remain / total, m = st.score.A - st.score.H;
    let v = 0;
    if (st.phase === 'try') v = st.poss === 'A' ? 0.95 : -0.95;                       // the extra point to come
    else if (st.phase === 'kick') v = (other(st.poss) === 'A' ? 1 : -1) * wpEP(0.3 * FL, FL, 1);   // the receiving team's drive
    else v = (st.poss === 'A' ? 1 : -1) * wpEP(st.spot, FL, st.down);
    const wa = st.final ? (m > 0 ? 1 : m < 0 ? 0 : 0.5) : wpPhi((m + v - prior * t) / (WP.sigma * Math.sqrt(Math.max(t, 0.0025))));
    pts.push({i, x:Math.min(elapsed / total, 1.08), wa, e, clk:known[i] ? x.plays[i].clk : null});
  });
  const start = {i:-1, x:0, wa:wpPhi(-prior / WP.sigma), e:null};   // the opening kickoff, before a play
  return (WP.cache[key] = [start, ...pts]);
}

// Games with enough plays to say anything, and never a game entered from a box score.
const wpShow = x => !!x && !x.box && x.plays.length > 3;
function cardWinProb(){
  const pts = wpSeries(g), T = g.teams, last = pts[pts.length - 1];
  const {W, H, top} = WP, mid = top + H / 2, maxX = Math.max(1, ...pts.map(p => p.x));
  const X = v => (v / maxX) * W, Y = wa => top + (1 - wa) * H;
  const line = pts.map((p, k) => `${k ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.wa).toFixed(1)}`).join('');
  const area = `${line}L${X(last.x).toFixed(1)},${mid}L0,${mid}Z`;
  const {A:colA, H:colH} = liftPair(T.A.color || '#4A4B4D', T.H.color || '#3772DF');
  const qx = [1, 2, 3].map(q => X(q / 4));
  const pct = wa => `${(wa * 100).toFixed(1)}%`;
  const row = (s, wa) => `<div class="wp-team">${markFor(T[s], 30)}<span class="wp-ab">${esc(T[s].abbr || T[s].name)}</span><i class="wp-key" style="background:${s === 'A' ? colA : colH}"></i><b class="wp-pct" id="wp-${s}">${pct(wa)}</b></div>`;
  return `<section class="card wp-card"><div class="card-hd"><h2 class="card-title">Win Probability</h2></div>
    ${row('A', last.wa)}
    <div class="wp-chart"><svg viewBox="0 0 ${WP.vbW} ${H + top + 20}" role="img" aria-label="Win probability through the game">
      <defs><clipPath id="wp-top"><rect x="0" y="0" width="${W}" height="${mid}"/></clipPath><clipPath id="wp-bot"><rect x="0" y="${mid}" width="${W}" height="${H}"/></clipPath></defs>
      ${[0.25, 0.75].map(f => `<line x1="0" x2="${W}" y1="${top + f * H}" y2="${top + f * H}" class="wp-grid"/>`).join('')}
      ${qx.map(x => `<line x1="${x}" x2="${x}" y1="${top}" y2="${top + H}" class="wp-grid"/>`).join('')}
      <path d="${area}" fill="${colA}" fill-opacity=".22" clip-path="url(#wp-top)"/>
      <path d="${area}" fill="${colH}" fill-opacity=".22" clip-path="url(#wp-bot)"/>
      <line x1="0" x2="${W}" y1="${mid}" y2="${mid}" class="wp-mid"/>
      <path d="${line}" class="wp-line"/>
      <line id="wp-cur" x1="${X(last.x)}" x2="${X(last.x)}" y1="${top}" y2="${top + H}" class="wp-cur"/>
      <circle id="wp-dot" cx="${X(last.x)}" cy="${Y(last.wa)}" r="5" class="wp-dot"/>
      <text x="${W + 6}" y="${top + 4}" class="wp-ax">100</text><text x="${W + 6}" y="${mid + 4}" class="wp-ax">50</text><text x="${W + 6}" y="${top + H + 4}" class="wp-ax">100</text>
      ${['1st', '2nd', '3rd', '4th'].map((l, k) => `<text x="${X((k + 0.5) / 4)}" y="${top + H + 16}" text-anchor="middle" class="wp-ax">${l}</text>`).join('')}
      <rect id="wp-hit" x="0" y="0" width="${W}" height="${H + top}" fill="transparent"/>
    </svg></div>
    ${row('H', 1 - last.wa)}
    <div class="wp-play" id="wp-play">${wpPlayHtml(last)}</div>
    <p class="wp-note">An estimate from the score, clock, possession, down and field position. Tap the chart to see any play.</p></section>`;
}
function wpPlayHtml(p){
  if (!p.e) return '<div class="wp-sit">Kickoff</div>';
  const T = g.teams, e = p.e, clk = typeof p.clk === 'number' ? `${mmss(p.clk)} - ` : '';   // only a time the scorer actually set
  return `<div class="wp-sit">${esc(e.sit || '')}</div><div class="wp-sc"><b>${e.A}</b><b>${e.H}</b><span>${esc(ab('A'))}</span><span>${esc(ab('H'))}</span></div>
    <div class="wp-clk">${clk}${esc(perShort(e.q))}</div><p class="wp-txt">${esc(e.text || '')}</p>`;
}
// Tap or drag along the chart: the dot, the line and the play follow.
function wpBind(){
  const hit = $('#wp-hit'); if (!hit) return;
  const pts = wpSeries(g), maxX = Math.max(1, ...pts.map(p => p.x)), svg = hit.ownerSVGElement;
  const pick = ev => {
    const r = svg.getBoundingClientRect(), fx = ((ev.clientX - r.left) / r.width) * WP.vbW / WP.W;
    const want = Math.max(0, Math.min(1, fx)) * maxX;
    const p = pts.reduce((a, b) => Math.abs(b.x - want) < Math.abs(a.x - want) ? b : a);
    const x = (p.x / maxX) * WP.W, y = WP.top + (1 - p.wa) * WP.H;
    $('#wp-cur').setAttribute('x1', x); $('#wp-cur').setAttribute('x2', x);
    $('#wp-dot').setAttribute('cx', x); $('#wp-dot').setAttribute('cy', y);
    $('#wp-A').textContent = `${(p.wa * 100).toFixed(1)}%`; $('#wp-H').textContent = `${((1 - p.wa) * 100).toFixed(1)}%`;
    $('#wp-play').innerHTML = wpPlayHtml(p);
  };
  hit.addEventListener('pointerdown', pick); hit.addEventListener('pointermove', ev => { if (ev.buttons || ev.pointerType === 'mouse') pick(ev); });
}
/* ================================================================
   The school list, as the admin keeps it. Schools come from
   logos/teams.json, and this is the layer on top: a different short
   name for a school, a school hidden from the pickers, or a school
   the list doesn't have yet. One public document the admin writes and
   everyone reads (the same trick as the hidden-games list), so no
   rules change and no editing the file by hand.
   ================================================================ */
const SCHOOLS_DOC = 'schools-list' + stTag;
const schoolsDoc = {abbr:{}, hidden:[], added:[], api:null, unsub:null};
const schoolsHidden = () => new Set(schoolsDoc.hidden.map(logoSlug));

function watchSchools(api){
  schoolsDoc.api = api;
  if (schoolsDoc.unsub) return;
  const {fsM, fsdb} = api;
  // Until the admin saves one there is no document, and reading it is refused: then nothing is overridden.
  schoolsDoc.unsub = fsM.onSnapshot(fsM.doc(fsdb, 'pressbox', SCHOOLS_DOC), snap => {
    const d = snap.exists() ? snap.data() : null;
    let j = {};
    if (d && d.owner === ADMIN_UID && !d.deleted){ try { j = JSON.parse(d.json) || {}; } catch (e) {} }
    schoolsDoc.abbr = j.abbr || {}; schoolsDoc.hidden = j.hidden || []; schoolsDoc.added = j.added || [];
    schoolsChanged();
  }, () => { schoolsDoc.unsub = null; });
}
function schoolsChanged(){
  if (dlg().open && ui.dlg === 'schools') dlg().innerHTML = dlgSchools();
  renderScores(); renderScoreboard(); if (ui.county) renderCounty(); if (g && R) renderBoard();
}

// Every school the pickers offer: this site's own list plus any the admin added, minus the hidden ones.
function schoolsAll(){
  const own = (LOGO_SRC[0].list || []).map(t => t.name).filter(Boolean);
  const names = new Set([...own, ...schoolsDoc.added]);
  const hide = schoolsHidden();
  return [...names].filter(n => !hide.has(logoSlug(n))).sort((a, b) => a.localeCompare(b));
}
// A school's short name: the admin's, then the list's, then nothing (shortName() works one out).
function schoolAbbr(name){
  const k = logoSlug(name);
  for (const [n, v] of Object.entries(schoolsDoc.abbr)) if (logoSlug(n) === k && v) return v;
  return '';
}

/* ---------- the admin's Schools window ---------- */
function dlgSchools(){
  const q = (ui.schoolQ || '').trim().toLowerCase();
  const hide = schoolsHidden();
  const own = (LOGO_SRC[0].list || []).map(t => ({name:t.name, abbr:t.abbr || ''}));
  const all = [...own, ...schoolsDoc.added.map(n => ({name:n, abbr:''}))]
    .filter(t => t.name && (!q || t.name.toLowerCase().includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const rows = all.map(t => {
    const k = logoSlug(t.name), off = hide.has(k), shown = schoolAbbr(t.name) || t.abbr || shortName(t.name);
    return `<div class="sch-row${off ? ' off' : ''}"><span class="sch-nm">${esc(t.name)}</span>
      <input class="inp sch-ab" data-sch="${esc(t.name)}" value="${esc(shown)}" maxlength="12" autocomplete="off" aria-label="Short name for ${esc(t.name)}">
      <button type="button" class="btn small${off ? ' primary' : ' danger'}" data-sch-hide="${esc(t.name)}">${off ? 'Put back' : 'Remove'}</button></div>`;
  }).join('');
  return `${dlgHead('Schools')}<div class="dlg-bd">
    <p class="hint">Every school the pickers offer. Change a short name — two to four letters fits everywhere, longer is cut
      short in the scores strip — and it shows wherever that school appears. Remove the ones that don't play football and
      they're gone from the pickers; a game already played keeps its school, and Put back undoes it.</p>
    <div class="fld"><input class="inp" id="sch-q" placeholder="Search schools" value="${esc(ui.schoolQ || '')}" autocomplete="off"></div>
    <div class="sch-list">${rows || '<p class="hint">No school by that name.</p>'}</div>
    <div class="grp"><h3>Add a school</h3><div class="line">
      <input class="inp" id="sch-new" placeholder="School name" autocomplete="off" style="flex:1">
      <button type="button" class="btn small" data-sch-add>Add</button></div>
      <p class="hint">For a school the logo list doesn’t have yet. It gets a monogram until a logo is added.</p></div>
    <div class="grp"><h3>Typed records</h3><div class="line">
      <button type="button" class="btn small danger" data-recs-clear>${ui.confirm === 'recs' ? 'Tap again to clear' : `Clear typed records (${Object.keys(teamRecs.map || {}).length})`}</button></div>
      <p class="hint">A record you type by hand on a team’s page wins over the games. Clear them and every school’s record
        is worked out from the finals on the site, which is what a pasted box score adds to.</p></div></div>
    <div class="dlg-ft"><button type="button" class="btn" data-close>Done</button><button type="button" class="btn primary" data-sch-save>Save short names</button></div>`;
}
async function saveSchools(patch, note){
  if (!ui.admin || !schoolsDoc.api) return toast('Sign in as the admin first');
  const next = {abbr:{...schoolsDoc.abbr}, hidden:[...schoolsDoc.hidden], added:[...schoolsDoc.added], ...patch};
  const {fsM, fsdb} = schoolsDoc.api;
  try {
    await putDoc(fsM, fsM.doc(fsdb, 'pressbox', SCHOOLS_DOC), {owner:ADMIN_UID, updated:Date.now(), public:true, kind:'schools',
      title:'The school list', json:JSON.stringify(next)});
    Object.assign(schoolsDoc, next); schoolsChanged(); toast(note);
    if (!schoolsDoc.unsub) watchSchools(schoolsDoc.api);   // the first save makes the document: follow it from now on
  } catch (e) { toast('Couldn’t save that. Sign in on the Game Tracker, then try again.'); }
}
// Only the short names that differ from the list are kept, so the file stays the source of truth.
function saveSchoolAbbrs(){
  const abbr = {...schoolsDoc.abbr};
  document.querySelectorAll('.sch-ab').forEach(el => {
    const name = el.dataset.sch, v = el.value.trim();
    const hit = (LOGO_SRC[0].list || []).find(t => logoSlug(t.name) === logoSlug(name)) || {}, listed = hit.abbr || '';
    // Any older entry for the same school under another spelling goes too ("Gardner-Edgerton": "G-E" kept winning
    // over a new "GE" for Gardner Edgerton, Chuck 2026-11-13).
    const same = new Set([name, ...(hit.aliases || [])].map(logoSlug));
    Object.keys(abbr).forEach(n => { if (same.has(logoSlug(n))) delete abbr[n]; });
    if (v && v !== listed) abbr[name] = v;
  });
  saveSchools({abbr}, 'Short names saved');
}
function toggleSchoolHidden(name){
  const hide = schoolsHidden(), k = logoSlug(name);
  const hidden = hide.has(k) ? schoolsDoc.hidden.filter(n => logoSlug(n) !== k) : [...schoolsDoc.hidden, name];
  saveSchools({hidden}, hide.has(k) ? `${name} is back` : `${name} removed`);
}
function addSchool(){
  const el = $('#sch-new'), name = el ? el.value.trim() : '';
  if (!name) return toast('Type the school’s name');
  if (schoolsAll().some(n => logoSlug(n) === logoSlug(name))) return toast('That school is already on the list');
  saveSchools({added:[...schoolsDoc.added, name]}, `${name} added`);
}

document.addEventListener('click', e => {
  if (e.target.closest && e.target.closest('[data-recs-clear]')) return clearTeamRecords();
  const b = e.target.closest && e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if ('schSave' in d) return saveSchoolAbbrs();
  if (d.schHide) return toggleSchoolHidden(d.schHide);
  if ('schAdd' in d) return addSchool();
});
document.addEventListener('input', e => {
  if (e.target && e.target.id === 'sch-q'){ ui.schoolQ = e.target.value; const l = dlg().querySelector('.sch-list');
    if (l) l.outerHTML = dlgSchools().match(/<div class="sch-list">[\s\S]*?<\/div>\s*<div class="grp">/)[0].replace(/\s*<div class="grp">$/, ''); }
});

/* ================================================================
   A school that isn't on the list. Anyone keeping a game can type
   one in: the picker suggests schools as they type, and a name that
   looks like one already on the list ("Andover Centrl", "Derby High
   School", "Classen" for "Northwest Classen") asks first — "Did you
   mean …?" — so the same school doesn't end up under two names. A
   school they add stays on their own list (this device, and their
   account when signed in), not everyone's.
   ================================================================ */
const mySchoolLib = () => db.schools || (db.schools = {});
const mySchoolNames = () => Object.values(mySchoolLib()).filter(s => s && !s.deleted && s.name).map(s => s.name);
const mySchoolsDocId = () => `schools${stTag}-` + (sync.user ? sync.user.uid : '');
let mySchoolTimer = null;
function addMySchool(name){
  const k = logoSlug(name); if (!k || DEFAULT_TEAM_NAMES.includes(k)) return;
  const cur = mySchoolLib()[k]; if (cur && !cur.deleted) return;
  mySchoolLib()[k] = {name, updated:Date.now()};
  persist(); syncMySchools();
  toast(`${name} is on your school list now`);
}
function syncMySchools(delay = 700){
  if (!sync.user || !sync.api) return;
  clearTimeout(mySchoolTimer);
  mySchoolTimer = setTimeout(() => {
    const {fsM, fsdb} = sync.api;
    putDoc(fsM, fsM.doc(fsdb, 'pressbox', mySchoolsDocId()), {owner:sync.user.uid, updated:Date.now(), public:false, kind:'my-schools',
      json:JSON.stringify(mySchoolLib())}).catch(() => {});
  }, delay);
}
// The same school list from another of this scorer's devices: newest wins, school by school.
function mergeMySchools(json){
  let remote; try { remote = JSON.parse(json || '{}') || {}; } catch (e) { return; }
  const lib = mySchoolLib(); let changed = false, mineNewer = false;
  for (const k of new Set([...Object.keys(lib), ...Object.keys(remote)])){
    const a = lib[k], b = remote[k];
    if (b && (!a || (b.updated || 0) > (a.updated || 0))){ lib[k] = b; changed = true; }
    else if (a && (!b || (a.updated || 0) > (b.updated || 0))) mineNewer = true;
  }
  if (changed) persist();
  if (mineNewer) syncMySchools(0);
}

/* ---------- is it a school we have, or one that looks like it? ---------- */
// Words that say nothing about which school it is ("Derby High School" is Derby).
const SCH_FILLER = new Set(['high', 'school', 'hs', 'sr', 'jr', 'senior', 'junior', 'the', 'of', 'usd', 'football']);
// Words many schools share, so "Central" alone doesn't make Andover Central a match.
const SCH_COMMON = new Set(['city', 'county', 'central', 'north', 'south', 'east', 'west', 'northeast', 'northwest', 'southeast', 'southwest',
  'valley', 'hill', 'hills', 'mount', 'saint', 'lake', 'river', 'creek', 'heights', 'park', 'springs', 'center', 'christian', 'catholic',
  'academy', 'rural', 'unified', 'prairie', 'plains', 'new', 'and', 'trail', 'ridge']);
function schoolWords(n){
  return String(n || '').toLowerCase().replace(/\bh\.\s*s\.?/g, ' ').replace(/&/g, ' and ').replace(/\bst\.?(?=\s)/g, 'saint ').replace(/\bmt\.?(?=\s)/g, 'mount ')
    .replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w && !SCH_FILLER.has(w));
}
function editDistance(a, b){
  if (Math.abs(a.length - b.length) > 3) return 99;
  let prev = Array.from({length:b.length + 1}, (_, i) => i);
  for (let i = 1; i <= a.length; i++){
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
// How much a typed name looks like a school's name: 0 not at all, 1 the same school written another way.
function schoolLikeness(typed, name){
  const a = schoolWords(typed), b = schoolWords(name); if (!a.length || !b.length) return 0;
  const x = a.join(''), y = b.join('');
  if (x === y) return 1;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  // "Classen" and "Northwest Classen": every word of one is in the other, and a word that means something
  if (short.every(w => long.includes(w)) && short.some(w => !SCH_COMMON.has(w) && w.length > 2)) return short === a ? .85 : .72;
  // "Ark City" for "Arkansas City", "SM East" for "Shawnee Mission East": the same words, cut short or down to initials
  if (a.length > 1 && a.length < b.length + 1){
    let i = 0;
    const fits = a.every(w => {
      if (b[i] && (b[i] === w || (w.length >= 2 && b[i].startsWith(w)))){ i++; return true; }
      if (w.length >= 2 && i + w.length <= b.length && b.slice(i, i + w.length).map(v => v[0]).join('') === w){ i += w.length; return true; }
      return false;
    });
    if (fits && i === b.length) return .8;
  }
  // "BVW" for "Blue Valley West", or the short name the list uses
  if (a.length === 1 && a[0].length >= 2 && ((b.length >= 2 && a[0] === b.map(w => w[0]).join('')) || a[0] === logoSlug(listAbbr(name)).replace(/-/g, ''))) return .75;
  // a typo: "Andover Centrl", "El Dorada"
  if (x.length >= 4){
    const d = editDistance(x, y), ratio = 1 - d / Math.max(x.length, y.length);
    if (d === 1 || (d === 2 && x.length >= 7) || ratio >= .82) return Math.max(.7, Math.min(.95, ratio));
  }
  return 0;
}
// The school's name as the list writes it, when what was typed is a school we have (aliases count: "BVNW").
function knownSchool(v){
  const k = canonSchool(v); if (!k) return null;
  const hit = schoolList().find(n => canonSchool(n) === k);
  if (hit) return hit;
  const lib = (logoLib.list || []).find(t => logoSlug(t.name) === k);
  if (lib) return lib.name;
  return schoolsDoc.hidden.find(n => canonSchool(n) === k) || null;
}
function similarSchools(v, max = 3){
  const best = new Map(), hide = schoolsHidden();
  const entries = [...schoolList().map(n => [n, n]),
    ...(LOGO_SRC[0].list || []).filter(t => !hide.has(logoSlug(t.name))).flatMap(t => (t.aliases || []).map(a => [a, t.name]))];
  for (const [label, name] of entries){
    const s = schoolLikeness(v, label);
    if (s >= .7 && s > (best.get(name) || 0)) best.set(name, s);
  }
  return [...best].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, max).map(e => e[0]);
}

// Not close enough to ask "did you mean", but worth a look before adding: schools sharing a word ("Northwest").
function relatedSchools(v, max = 4){
  const words = schoolWords(v).filter(w => w.length >= 4 && !/^\d+$/.test(w)); if (!words.length) return [];
  return schoolList().map(n => [n, schoolWords(n).filter(w => words.includes(w)).length]).filter(e => e[1])
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, max).map(e => e[0]);
}

/* ---------- "Did you mean …?" ---------- */
let askDone = null;
function askDialog(){
  let d = $('#askdlg');
  if (!d){
    d = document.createElement('dialog'); d.id = 'askdlg'; d.className = 'ask'; document.body.appendChild(d);
    d.addEventListener('close', () => finishAsk(null));
    d.addEventListener('click', e => { if (e.target === d) finishAsk(null); });
  }
  return d;
}
const schoolMark = (n, size) => markFor({name:n, abbr:listAbbr(n) || shortName(n), color:'#4A4B4D'}, size);
// Asked before any school goes on the list. Resolves with the school picked (Yes), false (add the typed one)
// or null (go back and fix it). like: close look-alikes; near: schools sharing a word, when nothing is close.
function askSimilar(typed, like, near = []){
  return new Promise(res => {
    const d = askDialog(), names = like.length ? like : near, T = `<b>${esc(typed)}</b>`;
    const title = like.length === 1 ? `Did you mean ${esc(like[0])}?` : like.length ? 'Did you mean one of these?' : near.length ? 'Is it one of these?' : 'Add a new school?';
    const lead = like.length ? `You typed ${T}. ${like.length === 1 ? 'That looks like a school already on the list.' : 'Those look like schools already on the list.'}`
      : near.length ? `${T} isn’t on the school list. These have a similar name:`
      : `${T} isn’t on the school list. Check the spelling first: a school added under two names splits its games and stats.`;
    d.innerHTML = `<div class="dlg-hd"><h2>${title}</h2></div>
      <div class="dlg-bd"><p class="ask-q">${lead}</p>
        ${names.length ? `<div class="ask-opts">${names.map(n => `<button type="button" class="ask-opt" data-ask-yes="${esc(n)}">${schoolMark(n, 32)}<span>${esc(n)}</span><b>Yes</b></button>`).join('')}</div>` : ''}</div>
      <div class="dlg-ft"><button type="button" class="btn" data-ask-back>Go back</button>
        <button type="button" class="btn${names.length ? '' : ' primary'}" data-ask-no>${names.length ? `No, add ${esc(typed)} as a new school` : `Add ${esc(typed)}`}</button></div>`;
    askDone = res;
    if (!d.hasAttribute('open')){
      if (typeof d.showModal === 'function'){ try { d.showModal(); } catch (e) { d.classList.add('fallback'); d.setAttribute('open', ''); } }
      else { d.classList.add('fallback'); d.setAttribute('open', ''); }
    }
    const first = d.querySelector('.ask-opt') || d.querySelector('[data-ask-back]'); if (first) first.focus();
  });
}
function finishAsk(v){
  const f = askDone; askDone = null;
  const d = $('#askdlg');
  if (d && d.hasAttribute('open')){ if (typeof d.close === 'function' && !d.classList.contains('fallback')) d.close(); else d.removeAttribute('open'); d.classList.remove('fallback'); }
  if (f) f(v);
}
document.addEventListener('click', e => {
  const y = e.target.closest && e.target.closest('[data-ask-yes]'); if (y) return finishAsk(y.dataset.askYes);
  if (e.target.closest && e.target.closest('[data-ask-no]')) return finishAsk(false);
  if (e.target.closest && e.target.closest('[data-ask-back]')) return finishAsk(null);
});

// Settle what's in a school box: the list's own spelling, a Yes to a look-alike, or a new school on this scorer's list.
// Resolves false only when they closed the question without answering.
function settleSchool(el){
  if (el._settling) return el._settling;
  el._settling = (async () => {
    const v = el.value.trim().replace(/\s+/g, ' '); if (!v) return true;
    const known = knownSchool(v);
    if (known){ if (known !== el.value) setSchoolValue(el, known); return true; }
    // Nothing goes on the list without asking first: look-alikes, then schools sharing a word, then plain "add it?".
    const like = similarSchools(v), pick = await askSimilar(v, like, like.length ? [] : relatedSchools(v));
    if (pick === null){ el.focus(); return false; }
    if (pick){ setSchoolValue(el, pick); return true; }
    setSchoolValue(el, v); addMySchool(v); return true;
  })().finally(() => { el._settling = null; });
  return el._settling;
}
// Before a save: true when every school box already holds a school we know; otherwise settle them, then save again.
function schoolsSettled(ids, retry){
  const els = ids.map(id => $('#' + id)).filter(el => el && el.value.trim() && !knownSchool(el.value.trim()));
  if (!els.length) return true;
  (async () => { for (const el of els) if (!(await settleSchool(el))) return; retry(); })();
  return false;
}
function setSchoolValue(el, v){
  el.value = v; closeSchoolSug(el);
  el.dataset.quiet = '1'; el.dispatchEvent(new Event('input', {bubbles:true})); delete el.dataset.quiet;   // fills a saved team's colors and roster
}

/* ---------- the picker's suggestions ---------- */
function schoolMatches(q){
  const low = q.trim().toLowerCase(), names = schoolList();
  if (!low) return names.map(name => ({name, r:0, also:''}));
  const out = [];
  names.forEach(name => {
    const nl = name.toLowerCase();
    let r = nl.startsWith(low) ? 0 : nl.split(/[\s-]+/).some(w => w.startsWith(low)) ? 1 : nl.includes(low) ? 2 : -1, also = '';
    if (r < 0){
      const t = (LOGO_SRC[0].list || []).find(t => t.name === name);
      const a = t && (t.aliases || []).find(x => x.toLowerCase().includes(low));
      if (a){ r = 3; also = a; }
    }
    if (r < 0 && low.length >= 4 && schoolLikeness(q, name) >= .7) r = 4;
    if (r >= 0) out.push({name, r, also});
  });
  return out.sort((a, b) => a.r - b.r || a.name.localeCompare(b.name));
}
function showSchoolSug(el){
  const box = document.getElementById(el.id + '-sug'); if (!box) return;
  const q = el.value.trim(), mine = new Set(mySchoolNames().map(logoSlug)), known = q && knownSchool(q);
  // A name we don't have that looks like one we do: say so while they're still typing, before they add anything.
  const close = q.length >= 3 && !known ? similarSchools(q, 3) : [];
  const list = [...close.map(name => ({name, close:true})), ...schoolMatches(q).filter(m => !close.includes(m.name))].slice(0, 400);
  const row = (m, i) => `<div class="sch-opt${m.close ? ' close' : ''}" role="option" id="${esc(el.id)}-o${i}" data-pick="${esc(m.name)}" aria-selected="false">${schoolMark(m.name, 24)}
    <span class="sch-opt-nm">${esc(m.name)}</span>${m.close ? '<span class="sch-opt-note">Close match</span>' : m.also ? `<span class="sch-opt-note">${esc(m.also)}</span>` : mine.has(logoSlug(m.name)) ? '<span class="sch-opt-note">Added by you</span>' : ''}</div>`;
  let html = close.length ? `<div class="sch-head" role="presentation">Did you mean${close.length === 1 ? '' : ' one of these'}?</div>` : '';
  html += list.map(row).join('');
  if (q && !known && !el.dataset.noadd) html += `<div class="sch-opt new" role="option" id="${esc(el.id)}-onew" data-pick-new="1" aria-selected="false"><span class="sch-plus" aria-hidden="true">+</span>
    <span class="sch-opt-nm">Add “${esc(q)}”</span><span class="sch-opt-note">Not on the list</span></div>`;
  box.innerHTML = html; box.hidden = !html; box.scrollTop = 0;
  el.setAttribute('aria-expanded', String(!!html)); el.removeAttribute('aria-activedescendant');
}
function closeSchoolSug(el){
  const box = document.getElementById(el.id + '-sug'); if (box){ box.hidden = true; box.innerHTML = ''; }
  el.setAttribute('aria-expanded', 'false'); el.removeAttribute('aria-activedescendant');
}
function pickSchoolOption(el, opt){
  if (opt.dataset.pickNew){ closeSchoolSug(el); return settleSchool(el); }
  setSchoolValue(el, opt.dataset.pick);
}
const isSchoolBox = el => !!(el && el.classList && el.classList.contains('sch-in'));
let schTap = null;                      // the suggestion a finger is down on
const schBoxOf = opt => { const b = opt.closest && opt.closest('.sch-sug'); return b ? document.getElementById(String(b.id).replace(/-sug$/, '')) : null; };
document.addEventListener('focusin', e => { if (isSchoolBox(e.target)) showSchoolSug(e.target); });
document.addEventListener('input', e => { if (isSchoolBox(e.target) && !e.target.dataset.quiet) showSchoolSug(e.target); });
// The box losing focus puts the list away — unless a finger is down on the list itself, which is what
// happens on a phone the moment you touch a suggestion.
document.addEventListener('focusout', e => { if (isSchoolBox(e.target) && !schTap) closeSchoolSug(e.target); });
// Leaving the box with a name we don't have asks about it right then.
document.addEventListener('change', e => { if (isSchoolBox(e.target) && !askDone && !e.target.dataset.noadd) settleSchool(e.target); });
document.addEventListener('pointerdown', e => {
  const sug = e.target.closest && e.target.closest('.sch-sug');
  if (!sug){    // a touch anywhere else puts an open list away, since the box may already have lost focus
    if (!isSchoolBox(e.target)) document.querySelectorAll('.sch-sug:not([hidden])')
      .forEach(b => { const el = document.getElementById(String(b.id).replace(/-sug$/, '')); if (el) closeSchoolSug(el); });
    return;
  }
  schTap = e.target.closest('.sch-opt') || null;
  // A mouse is held off the list so the box keeps focus. A finger is not: blocking it stops the list
  // scrolling, and on a phone it can swallow the tap that was meant to pick the school.
  if (e.pointerType === 'mouse') e.preventDefault();
});
// The pick is made on the release. A phone doesn't always send a click after a tap on something that just
// took the focus, and a school chosen is too important to lose to that.
document.addEventListener('pointerup', e => {
  const opt = schTap; schTap = null;
  if (!opt || (e.target.closest && e.target.closest('.sch-opt')) !== opt) return;   // slid off: not a pick
  const el = schBoxOf(opt); if (el) pickSchoolOption(el, opt);
});
document.addEventListener('pointercancel', () => { schTap = null; });   // a scroll took the finger away
if (!window.PointerEvent) document.addEventListener('click', e => {
  const opt = e.target.closest && e.target.closest('.sch-opt'); if (!opt) return;
  const el = schBoxOf(opt); if (el) pickSchoolOption(el, opt);
});
document.addEventListener('keydown', e => {
  const el = e.target; if (!isSchoolBox(el)) return;
  const box = document.getElementById(el.id + '-sug'), open = box && !box.hidden;
  const opts = open ? [...box.querySelectorAll('.sch-opt')] : [];
  const at = opts.findIndex(o => o.getAttribute('aria-selected') === 'true');
  const mark = i => { opts.forEach((o, j) => o.setAttribute('aria-selected', String(i === j))); if (opts[i]){ el.setAttribute('aria-activedescendant', opts[i].id); opts[i].scrollIntoView({block:'nearest'}); } };
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){
    e.preventDefault();
    if (!open){ showSchoolSug(el); return; }
    mark(e.key === 'ArrowDown' ? Math.min(opts.length - 1, at + 1) : Math.max(0, at - 1));
  } else if (e.key === 'Enter'){
    e.preventDefault();
    if (open && at >= 0) return pickSchoolOption(el, opts[at]);
    closeSchoolSug(el); if (!el.dataset.noadd) settleSchool(el);
  } else if (e.key === 'Escape' && open){
    e.preventDefault(); e.stopPropagation(); closeSchoolSug(el);
  }
});
/* ================================================================
   Embed (?embed=1): the scoreboard, the stats pages or one game's
   gamecast running inside another site's page. The chrome comes off
   in CSS (1c-embed.html); here the frame is kept the height of the
   page so nothing scrolls inside a box, links stay in the frame
   instead of dropping the host's page into it, and the bottom is
   signed with a way back to the full site.
   ================================================================ */
const EMBEDDED = document.documentElement.classList.contains('is-embed');
// Pasted into WordPress as a plain link (embed/<page>/), WordPress frames the page with "#?secret=…" on the end
// and sizes the frame when told the height with that secret — the only way in on a site that strips iframes.
const WP_SECRET = (location.hash.match(/[#?&]secret=([A-Za-z0-9]+)/) || [])[1] || '';

// The host page listens for this and sets the iframe's height, so the embed
// grows with the week's games instead of scrolling inside a fixed box.
function embedSize(){
  const h = Math.ceil(document.documentElement.getBoundingClientRect().height);
  if (!h || h === embedSize.last) return;
  embedSize.last = h;
  try { parent.postMessage({kms:'height', height:h}, '*'); } catch (e) {}
  if (WP_SECRET) try { parent.postMessage({message:'height', value:h, secret:WP_SECRET}, '*'); } catch (e) {}
}

// A link inside the embed keeps the reader inside the embed: same page, still
// embedded. Anything off this site opens in a new tab, so the host never
// finds another site loaded inside its article.
function embedLinks(){
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    let url;
    try { url = new URL(a.getAttribute('href'), location.href); } catch (err) { return; }
    if (url.origin !== location.origin){ a.target = '_blank'; a.rel = 'noopener'; return; }
    if (a.hasAttribute('download') || a.target === '_blank') return;
    if (url.pathname === location.pathname && url.search === location.search && url.hash) return;  // same page
    if (url.searchParams.has('embed') && (!WP_SECRET || url.hash)) return;
    url.searchParams.set('embed', '1');
    if (WP_SECRET) url.hash = '?secret=' + WP_SECRET;   // the next page keeps telling WordPress its height
    a.href = url.toString();   // not preventDefault: the click follows the new address
  });
}

// Whatever is being shown, full size, in a new tab.
function embedFoot(){
  // Drop embed from the address without rewriting the rest of it: ?state stays
  // ?state, not ?state=.
  const url = new URL(location.href);
  url.search = url.search.replace(/([?&])embed(=[^&]*)?(?=&|$)/, '$1').replace(/[?&]$/, '').replace(/&&+/g, '&');
  url.hash = '';
  const what = BOARD ? 'scoreboard' : COUNTY_PAGE ? 'stats page' : AV_STAND ? 'standings' : TEAM_PAGE ? 'page' : 'game';
  const el = document.createElement('div');
  el.className = 'emb-foot';
  el.innerHTML = `<a href="${esc(url.toString())}" target="_blank" rel="noopener">`
    + `Open this ${what} at Press Row Live &#8599;</a>`;
  document.body.appendChild(el);
  // WordPress locks its frames against new tabs; it opens a link on our site in the reader's own tab when asked.
  if (WP_SECRET) el.querySelector('a').addEventListener('click', e => {
    e.preventDefault();
    try { parent.postMessage({message:'link', value:url.toString(), secret:WP_SECRET}, '*'); } catch (err) {}
  });
}

function startEmbed(){
  startEmbedButton();
  if (!EMBEDDED) return;
  embedLinks();
  embedFoot();
  embedSize();
  addEventListener('load', embedSize);
  addEventListener('resize', embedSize);
  if (window.ResizeObserver) new ResizeObserver(embedSize).observe(document.body);
  // Scores arrive after the first paint, and a render can change the height
  // without resizing the body, so check on a slow beat as well.
  setInterval(embedSize, 1000);
}

/* ---------- the admin's Embed button: the WordPress link for the page you're on ----------
   Only on the admin's devices (the same flag that shows Others). Each link is an embed/<page>/ address that
   .github/embeds.py writes; pasted on its own line in a WordPress post, it becomes this page in a box. */
const EMBED_BASE = 'https://football.pressrowlive.com/embed/';
const onAdminDevice = () => { try { return localStorage.getItem('pressbox.admin') === '1'; } catch (e) { return false; } };
function embedChoices(){
  const q = new URLSearchParams(location.search), out = [];
  const page = (label, slug) => out.push({label, slug});
  if (q.has('scores')) page('BUCO Scoreboard', 'buco-scoreboard');
  if (q.has('stats')) q.get('stats') === 'team' ? page('BUCO Team Stats', 'buco-team-stats') : page('BUCO Player Stats', 'buco-stats');
  if (q.has('avctl')) page('AVCTL Scoreboard', 'avctl-scoreboard');
  if (q.has('standings')) page('AVCTL Standings', 'avctl-standings');
  if (q.has('avstats')) q.get('avstats') === 'team' ? page('AVCTL Team Stats', 'avctl-team-stats') : page('AVCTL Player Stats', 'avctl-stats');
  if (q.has('state')) page('State Scoreboard', 'state-scoreboard');
  if (q.has('statestats')) page('State Stats', 'state-stats');
  // A school's gamecast link follows whatever game that school is playing; only schools on the list have one.
  const listed = new Set((LOGO_SRC[0].list || []).map(t => t.slug));
  const school = n => { const k = n && canonSchool(n); if (k && listed.has(k) && !out.some(o => o.slug === 'gamecast/' + k))
    out.push({label:`${schoolName(n)} gamecast`, note:'Whatever game they’re playing: live once someone keeps stats, then the final', slug:'gamecast/' + k}); };
  if (LIVE_ID){ out.push({label:'This game', note:'Always this one game', slug:'game/' + LIVE_ID, check:true}); if (g) ['A', 'H'].forEach(s => school(g.teams[s].name)); }
  if (SCHOOL_CAST) school(String(SCHOOL_CAST).replace(/[-_]+/g, ' '));
  if (TEAM_PAGE && tpage.name) school(tpage.name);
  return out;
}
function dlgEmbed(){
  const rows = embedChoices().map((c, i) => `<div class="grp emb-row"><h3>${esc(c.label)}</h3>${c.note ? `<p class="hint">${esc(c.note)}</p>` : ''}
    <div class="line"><input class="inp emb-url" id="emb-${i}" value="${esc(EMBED_BASE + c.slug + '/')}" readonly>
      <button type="button" class="btn small primary" data-emb-copy="emb-${i}">Copy</button></div>
    ${c.check ? `<p class="hint emb-check" data-emb-check="${esc(c.slug)}" hidden>This game’s own link isn’t made yet; it comes with the nightly rebuild. Use a school’s gamecast link for now.</p>` : ''}</div>`).join('');
  return `<div class="dlg-hd"><h2>Embed</h2><button class="x" type="button" data-emb-close aria-label="Close">×</button></div>
    <div class="dlg-bd"><p class="hint">Paste a link on its own line in a WordPress post and it turns into this page in a box.</p>
      ${rows || '<p class="hint">This page has no embed link.</p>'}</div>
    <div class="dlg-ft"><button type="button" class="btn primary" data-emb-close>Done</button></div>`;
}
function openEmbed(){
  ui.dlg = 'embed'; dlg().innerHTML = dlgEmbed(); if (!dlg().hasAttribute('open')) showDialog();
  // A game's page doesn't load the school list, and the gamecast links need it: fetch it, then show them.
  if (!(LOGO_SRC[0].list || []).length) fetch(LOGO_SRC[0].base + 'teams.json', {cache:'no-cache'}).then(r => r.ok ? r.json() : [])
    .then(list => { if (!Array.isArray(list) || !list.length) return; LOGO_SRC[0].list = list; if (ui.dlg === 'embed' && dlg().open) openEmbed(); }).catch(() => {});
  // A game's own link only exists once the rebuild has made it.
  dlg().querySelectorAll('[data-emb-check]').forEach(el => fetch(DATA + '/embed/' + el.dataset.embCheck + '/oembed.json', {method:'HEAD', cache:'no-cache'})
    .then(r => { if (!r.ok) el.hidden = false; }).catch(() => {}));
}
function startEmbedButton(){
  if (EMBEDDED || !onAdminDevice()) return;
  const tools = document.querySelector('.navtools'); if (!tools) return;
  const q = new URLSearchParams(location.search);
  if (!['scores', 'stats', 'avctl', 'standings', 'avstats', 'state', 'statestats', 'game', 'live', 'gamecast', 'team'].some(k => q.has(k))) return;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'abtn'; b.id = 'embedbtn'; b.textContent = 'Embed';
  tools.insertBefore(b, tools.querySelector('#sync'));
}
document.addEventListener('click', e => {
  const t = e.target.closest && e.target.closest('button'); if (!t) return;
  if (t.id === 'embedbtn') return openEmbed();
  if (t.dataset.embCopy) return copyFrom(t.dataset.embCopy);
  if ('embClose' in t.dataset) return closeDialog();
});
/* ================================================================
   Pregame (?preview=<game id>): what a game looks like before anyone
   starts keeping stats on it. Both schools with their records and
   Media Rankings, a matchup predictor, each team's season leaders, its
   last five games and its league standings. Once the tracker starts the
   game, the page points to the gamecast.
   ================================================================ */
const PREVIEW_ID = new URLSearchParams(location.search).get('preview');
const pre = {meet:{}, rank:null, stats:null, err:'', hist:{}, rat:null, ratIdx:{}};

// The Media Rankings live in their own database (kansasmediarankings.com). Only published weeks are read, and
// the points are tallied the way that site does: 10 for a first-place vote down to 1 for tenth (5 in 6-Man).
const RANK_FIREBASE = {apiKey:'AIzaSyBTiNraruWtESR_ioYAEM4QaxkqBYY3ZAg', authDomain:'ks-football-poll.firebaseapp.com', projectId:'ks-football-poll',
  appId:'1:359451879003:web:36df8102763cfab727817e'};
const RANK_CLASS = {'6A':'6A', '5A':'5A', '4A':'4A', '3A':'3A', '2A':'2A', '1A':'1A', '8M-I':'8-Man I', '8M-II':'8-Man II', '6M':'6-Man'};
async function loadRankings(classes){
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-`;
  const [appM, fsM] = await Promise.all([import(base + 'app.js'), import(base + 'firestore.js')]);
  const app = appM.getApps().find(a => a.name === 'rankings') || appM.initializeApp(RANK_FIREBASE, 'rankings');
  const db = fsM.getFirestore(app);
  const settings = await fsM.getDoc(fsM.doc(db, 'meta', 'settings'));
  const weeks = (settings.exists() && settings.data().weeks) || [];
  let week = null;
  for (let i = weeks.length - 1; i >= 0; i--){
    const r = await fsM.getDoc(fsM.doc(db, 'releases', weeks[i]));
    if (r.exists() && r.data().released){ week = weeks[i]; break; }
  }
  const out = {week, byClass:{}};
  if (!week) return out;
  await Promise.all([...new Set(classes)].filter(Boolean).map(async cls => {
    const snap = await fsM.getDocs(fsM.collection(db, 'polls', `${week}__${cls}`, 'entries'));
    const count = cls === '6-Man' ? 5 : 10, points = {}, first = {};
    snap.forEach(d => (d.data().rankings || []).forEach((school, i) => {
      if (!school) return;
      points[school] = (points[school] || 0) + (count - i);
      if (i === 0) first[school] = (first[school] || 0) + 1;
    }));
    const rows = Object.keys(points).map(school => ({school, pts:points[school], fpv:first[school] || 0}))
      .sort((a, b) => b.pts - a.pts || b.fpv - a.fpv || a.school.localeCompare(b.school));
    let rank = 0;
    rows.forEach((r, i) => { if (!i || r.pts !== rows[i - 1].pts || r.fpv !== rows[i - 1].fpv) rank = i + 1; r.rank = rank; });
    out.byClass[cls] = {rows, ballots:snap.size, top:count};
  }));
  return out;
}
// A school's place in its class: {rank, pts, top} (ranked) or {votes, pts} (receiving votes), or null.
function rankOf(name){
  // The poll's own class list first: a school this site doesn't carry a class for still gets its ranking.
  const info = schoolInfo(name), cls = rankClassOf(name) || (info && RANK_CLASS[info[0]]);
  const c = cls && pre.rank && pre.rank.byClass[cls]; if (!c) return null;
  const k = canonSchool(name), row = c.rows.find(r => canonSchool(r.school) === k);
  if (!row) return null;
  return row.rank <= c.top ? {rank:row.rank, pts:row.pts, cls} : {votes:true, pts:row.pts, cls};
}

/* ---------- this site's own line, from ratings.json (.github/kp/ratings.py) ----------
   Every Kansas result since 2021 is fitted at once: each school's offense and defense in points, plus home
   field. A game's line is simply what the two are expected to score. Nothing here is a bet. */
function loadRatings(){
  if (pre.rat !== null) return;
  pre.rat = false;
  dataFetch(DATA + '/ratings.json', {cache:'no-cache'}).then(r => r.ok ? r.json() : null)
    .then(d => { if (d && d.teams){ pre.rat = d; renderPreview(); renderScoreboard(); if (typeof renderRail === 'function') renderRail(); } }).catch(() => {});
}
// The ratings are keyed the way KPreps writes a school ("towanda-circle"); match ours to them once each.
const RAT_ALIAS = {'field-kindley':'coffeyville'};
function ratingOf(name){
  const k = canonSchool(name); if (!k || !pre.rat) return null;
  if (pre.ratIdx[k] !== undefined) return pre.ratIdx[k];
  let hit = pre.rat.teams[k] ? k : null;
  // KPreps' names, which the ratings use: County is "co", and a county school carries its town in front
  // ("tribune-greeley-co" for Greeley County, "atwood-rawlins-co"); Field Kindley is Coffeyville (Chuck, 2026-10-26:
  // "some match ups aren't populating" — Jefferson County North, among eight).
  if (!hit){
    const co = k.replace(/-county(?=-|$)/g, '-co');
    hit = pre.rat.teams[co] ? co : /-county(-|$)/.test(k) ? Object.keys(pre.rat.teams).find(s => s.endsWith('-' + co)) || null : null;
    if (!hit && RAT_ALIAS[k] && pre.rat.teams[RAT_ALIAS[k]]) hit = RAT_ALIAS[k];
  }
  if (!hit){
    let best = 0;
    Object.keys(pre.rat.teams).forEach(s => {
      const score = schoolLikeness(name, s.replace(/-/g, ' '));
      if (score > best && score >= .7){ best = score; hit = s; }
    });
  }
  pre.ratIdx[k] = hit ? Object.assign({slug:hit}, pre.rat.teams[hit]) : null;
  return pre.ratIdx[k];
}
// What each side is expected to score, home team first.
const TOTAL_PULL = .5;   // how much of the total's own opinion to keep; see below
function ourLine(A, H){
  const a = ratingOf(A), h = ratingOf(H);
  if (!a || !h || a.group !== h.group) return null;
  const g = pre.rat.groups[h.group] || {mu:26, hfa:1.5};
  const hp = g.mu + h.off + a.def + g.hfa / 2, ap = g.mu + a.off + h.def - g.hfa / 2;
  const round1 = v => Math.round(v * 2) / 2;
  // The margin is well judged, the total is not: on its own it is too sure of itself, calling blowouts higher
  // and slugfests lower than they come out. Counting only half its distance from the group's average takes the
  // miss on the total from 13.33 points to 12.91 in 11-man, 15.42 to 14.74 in 8-man and 17.70 to 16.95 in
  // 6-man — every group, walking the seasons forward a week at a time. The margin is left exactly as it was.
  // In 11-man the total's own opinion comes from the log fit (see LOG_K in .github/kp/ratings.py): a team that
  // never scores stops looking average against a soft defense.
  const lg = g.log, logged = lg && h.lo != null && a.lo != null;
  const raw = logged ? lg.scale * (Math.exp(lg.mu + h.lo + a.ld + lg.hfa / 2) + Math.exp(lg.mu + a.lo + h.ld - lg.hfa / 2) - 2 * lg.k) : hp + ap;
  const base = 2 * g.mu, marg = hp - ap;
  const total = base + (raw - base) * TOTAL_PULL;
  const hs = (total + marg) / 2, as = (total - marg) / 2;
  return {home:hs, away:as, spread:round1(marg), total:round1(total), hs:Math.round(hs), as:Math.round(as), thin:Math.min(a.gp, h.gp) < 6};
}

// The pregame line: the ratings' line, plus what the Media Rankings and past meetings add. Both were measured
// against real results (2026-09-23) rather than guessed:
// - Rankings, on this season's first three weeks with each week held out in turn: the ratings alone picked 173
//   of 245 winners, with the poll added 186. Votes are worth half of being ranked, and each spot up the top 10
//   (top 5 in 6-Man) adds on: about 4.7 points for votes, 10.4 for #10, 19 for #1. Within a class only, so a
//   1A #1 against a 6A #1 cancels out; the ratings handle the class gap. Worth re-checking as weeks come in:
//   the ratings lean on last season early, which is when the poll knows most that they don't.
// - Past meetings, on 3,527 games from 2023-2025 with a meeting in the five seasons before: they add little,
//   because those same games are already in both schools' ratings. 0.05 a point of average margin, at most 0.7.
// - Rankings again, 2026-10-23, every 11-man game in weeks 2-7 predicted from the ratings and poll of its own week
//   (622 games): the boost only helped in week 2 (missing by 17.4 with it, 18.6 without). From week 3 on it made
//   every week worse, 16.1 against 14.9 over the season: once the ratings know who is good, the poll counts the same
//   thing twice. A ranked team against an unranked one came out 12.3 points too strong.
// - And with Chuck's 2024 and 2025 polls added (2,164 games, each week's line from that week's ratings and poll):
//   the preseason poll made week 1 worse (17.75 without it, 18.97 at 9.5 points), the week 2 poll helped in all
//   three seasons and most at about 7 points (17.74 without, 17.10 at 7, 17.29 at 9.5), and from week 3 on no
//   boost at all was best (13.37 in weeks 4-8, 15.44 at 9.5). So: the week 2 poll counts 7 points, nothing else.
const MEET_W = .05, MEET_CAP = 14;
const rankPts = () => (pre.rank && pre.rank.week) === 'Week 2' ? 7 : 0;
const pollScore = n => { const r = rankOf(n); if (!r) return 0; const top = r.cls === '6-Man' ? 5 : 10; return r.rank ? 1 + (top + 1 - r.rank) / top : .5; };
function gameLine(A, H, year){
  const L = ourLine(A, H); if (!L) return null;
  const rank = rankPts() * (pollScore(H) - pollScore(A));
  const met = pastMeetings(A, H).filter(m => !m.old && m.year >= year - 5);
  const avg = met.length ? met.reduce((t, m) => t + (m.them - m.us), 0) / met.length : 0;   // home team's side
  const meet = MEET_W * Math.max(-MEET_CAP, Math.min(MEET_CAP, avg));
  const m = L.home - L.away + rank + meet, round1 = v => Math.round(v * 2) / 2;
  return Object.assign({}, L, {home:(L.total + m) / 2, away:(L.total - m) / 2, spread:round1(m),
    hs:Math.round((L.total + m) / 2), as:Math.round((L.total - m) / 2), base:L.home - L.away, rank, meet, nMeet:met.length});
}

/* ---------- past seasons, from KPreps by way of history/<school>.json (.github/kphistory.py) ---------- */
// The files are named the way KPreps writes a school, so try our spelling first and then theirs.
function fetchHistory(name, done){
  const tries = [logoSlug(name)], r = typeof ratingOf === 'function' ? ratingOf(name) : null;
  if (r && r.slug && !tries.includes(r.slug)) tries.push(r.slug);
  (function next(i){
    if (i >= tries.length) return done(false);
    dataFetch(`${DATA}/history/${tries[i]}.json`, {cache:'no-cache'}).then(x => x.ok ? x.json() : null)
      .then(d => d ? done(d) : next(i + 1)).catch(() => next(i + 1));
  })(0);
}
// Older meetings, from kansashsfootballhistory.com by way of .github/khsfh: one file a school, keyed by
// our slugs. No dates and no sides in that archive, so these rows carry the year and the score only.
function loadMeetings(name){
  const k = logoSlug(name); if (!k || pre.meet[k] !== undefined) return;
  pre.meet[k] = null;
  const tries = [k], r = typeof ratingOf === 'function' ? ratingOf(name) : null;
  if (r && r.slug && !tries.includes(r.slug)) tries.push(r.slug);
  (function next(i){
    if (i >= tries.length){ pre.meet[k] = false; if (ui.matchup) renderMatchup(); return renderPreview(); }
    dataFetch(`${DATA}/meetings/${tries[i]}.json`, {cache:'no-cache'}).then(x => x.ok ? x.json() : null)
      .then(d => { if (!d) return next(i + 1); pre.meet[k] = d; renderPreview(); if (ui.matchup) renderMatchup(); }).catch(() => next(i + 1));
  })(0);
}
function loadHistory(name){
  const k = logoSlug(name); if (!k || pre.hist[k] !== undefined) return;
  pre.hist[k] = null;
  fetchHistory(name, d => { pre.hist[k] = d || false; renderPreview(); if (ui.matchup) renderMatchup(); });
}
// How a school has done over the seasons on file: wins, losses and points, for the predictor's longer view.
function fiveYear(name){
  const f = pre.hist[logoSlug(name)];
  if (!f || !f.seasons) return null;
  const r = {w:0, l:0, t:0, pf:0, pa:0, gp:0, years:0};
  // The five seasons before this one, and this one: the files reach back to 2000 now.
  const from = new Date().getFullYear() - 5;
  Object.entries(f.seasons).filter(([y]) => +y >= from).map(([, s]) => s).forEach(s => {
    let played = 0;
    (s.games || []).forEach(g => { if (g.us == null) return; played++;
      r.gp++; r.pf += g.us; r.pa += g.them; r[g.us > g.them ? 'w' : g.us < g.them ? 'l' : 't']++; });
    if (played) r.years++;
  });
  return r.gp ? r : null;
}

// Every meeting between two schools in the seasons on file, newest first, told from the first school's side.
const ratingSlug = n => { const r = typeof ratingOf === 'function' ? ratingOf(n) : null; return (r && r.slug) || logoSlug(n); };
function pastMeetings(a, b){
  const want = canonSchool(b), out = [], seen = new Set();
  // The other school by our name or by KPreps' ("Towanda-Circle" is Circle).
  const kpA = ratingSlug(a), kpB = ratingSlug(b);
  const isOpp = (g, flip) => canonSchool(g.opp) === (flip ? canonSchool(a) : want) || logoSlug(g.opp) === (flip ? kpA : kpB);
  const take = (file, flip) => {
    if (!file || !file.seasons) return;
    Object.entries(file.seasons).forEach(([year, s]) => (s.games || []).forEach(g => {
      if (g.us == null || !isOpp(g, flip)) return;
      // A dated game is itself; an undated one (the archive's seasons) is its score told from the first school's side,
      // so the copy in the other school's file is the same game.
      const key = `${year}|${g.date || 'old' + (flip ? g.them + '-' + g.us : g.us + '-' + g.them)}`; if (seen.has(key)) return; seen.add(key);
      out.push({year:+year, date:g.date || '', ot:g.ot, ...(g.date ? {} : {old:true}),
        us:flip ? g.them : g.us, them:flip ? g.us : g.them,
        at:flip ? (g.at === 'home' ? 'away' : g.at === 'away' ? 'home' : g.at) : g.at});
    }));
  };
  take(pre.hist[logoSlug(a)], false);
  take(pre.hist[logoSlug(b)], true);
  // Before those seasons: the archive's rows, in whichever school's file they turn up.
  const older = (file, other, flip) => {
    const rows = file && file.opp && file.opp[other]; if (!rows) return;
    rows.forEach(([year, us, them, note]) => {
      if (held.has(+year)) return;
      const key = `${year}|old`; if (seen.has(key)) return; seen.add(key);
      out.push({year:+year, date:'', ot:/ot$/.test(note || ''), old:true,
        us:flip ? them : us, them:flip ? us : them, at:''});
    });
  };
  // The meetings archive is older than the history files used to be; any year they now hold is already in.
  const held = new Set([pre.hist[logoSlug(a)], pre.hist[logoSlug(b)]].flatMap(f => f && f.seasons ? Object.keys(f.seasons).map(Number) : []));
  const slugA = ratingSlug(a), slugB = ratingSlug(b);
  if (slugB) older(pre.meet[logoSlug(a)], slugB, false);
  if (slugA) older(pre.meet[logoSlug(b)], slugA, true);
  return out.sort((x, y) => y.year - x.year || (y.date || '').localeCompare(x.date || ''));
}

/* ---------- the numbers behind the page ---------- */
function teamSeason(name){
  const r = {gp:0, w:0, l:0, t:0, pf:0, pa:0, last:[], opps:[]};
  schoolRows(name).forEach(row => {
    const f = finalOf(row.x); if (!f.fin) return;
    const us = f.score[row.side], them = f.score[row.opp];
    r.gp++; r.pf += us; r.pa += them; r[us > them ? 'w' : us < them ? 'l' : 't']++;
    r.last.push({row, us, them});
    r.opps.push(row.x.teams[row.opp].name);
  });
  r.last = r.last.sort((a, b) => gameDay(b.row.x) - gameDay(a.row.x)).slice(0, 5);
  return r;
}
// The predictor, in points: who's better and by how much, from what the site knows. Each part is spelled out on
// the page. Past meetings join it once the earlier seasons are loaded.
// Class sizes, for the one line of the predictor that uses them. A school on the bump list is never
// punished for playing up: in those games the class line reads even, whichever way it falls.
const CLASS_STEP = {'6A':6, '5A':5, '4A':4, '3A':3, '2A':2, '1A':1, '8M-I':0, '8M-II':-.5, '6M':-1};
const bumpSchool = n => { const r = ratingOf(n); return !!(r && r.bump); };
// How a projected margin becomes a chance to win. Fitted 2026-09-23 on 4,112 games from 2023-2025, each one
// predicted only from the games before it: favorites by 3-7 won 64% (this says 63%), by 7-10 69% (72%), by
// 10-14 78% (79%), by 14-21 86% (87%). 8-man and 6-man scores swing more, so a point there is worth less.
const WIN_SCALE = {'11-man':8.5, '8-man':10.5, '6-man':9.6};
function predict(A, H, year){
  const side = n => {
    const s = teamSeason(n), g = s.w + s.l + s.t;
    const wp = (s.w + s.t / 2 + 1) / (g + 2);                  // a record, pulled toward .500 while it's short
    const margin = s.gp ? (s.pf - s.pa) / s.gp : 0;
    const info = schoolInfo(n), rk = rankOf(n);
    const cls = info ? CLASS_STEP[info[0]] : CLASS_STEP[({'8-Man I':'8M-I', '8-Man II':'8M-II', '6-Man':'6M'}[rankClassOf(n)]) || rankClassOf(n)];
    const five = fiveYear(n), fwp = five ? (five.w + five.t / 2 + 2) / (five.gp + 4) : null;
    // Who they've played: the average rating of the schools on the schedule so far. Beating a team that
    // hasn't won in two years isn't the same as beating a good one, and this is where that shows up.
    const sos = typeof sosOf === 'function' ? sosOf(n) : null;
    return {s, wp, margin, sos, five, fwp, cls:cls == null ? null : cls, bonus:rk ? (rk.rank ? (11 - rk.rank) * 1.2 : 1) : 0, rk};
  };
  const a = side(A), h = side(H);
  // Past meetings: the average margin of the games on file, counted lightly and never worth more than a touchdown.
  const met = pastMeetings(A, H), hh = met.length ? met.reduce((t, m) => t + (m.them - m.us), 0) / met.length : 0;
  const parts = [
    ['Scoring margin', Math.max(-12, Math.min(12, .4 * (h.margin - a.margin)))],
    // Who they played, not just how they did: the ratings' view of every school on the card so far. This line
    // was worth far too little. Tested against this season's 457 results — with each game taken back out of
    // its own two teams' records first, so nothing is judged on knowing its own outcome — the predictor picked
    // 75.1% of games straight up and missed the margin by 23.7 points at the old weight, and 80.1% missing by
    // 22.5 at this one. A record counts for more alongside it, since it is now read against the schedule
    // behind it. Two games still say little about a schedule, so it grows as they are played.
    ['Schedule faced', a.sos && h.sos && a.sos.faced != null && h.sos.faced != null
      ? Math.max(-16, Math.min(16, 1.2 * (h.sos.faced - a.sos.faced) * (n => n / (n + 2))(Math.min(a.s.gp, h.s.gp)))) : 0],
    ['Record', 16 * (h.wp - a.wp)],
    ['Media Rankings', h.bonus - a.bonus],
    ['Class', a.cls != null && h.cls != null && !bumpSchool(A) && !bumpSchool(H) ? 3.5 * (h.cls - a.cls) : 0],
    ['Past meetings', Math.max(-7, Math.min(7, .35 * hh))],
    // The last five seasons, when both schools have them on file: how good these programs have been, counted lightly.
    ['Last 5 seasons', a.fwp != null && h.fwp != null ? Math.max(-6, Math.min(6, 12 * (h.fwp - a.fwp))) : 0],
    ['Home field', 2.5]];
  // With a Game line, the ring is that line's margin turned into a chance, so the two can never disagree.
  const L = gameLine(A, H, year || new Date().getFullYear());
  if (L){
    const m = L.home - L.away, sc = WIN_SCALE[ratingOf(H).group] || 9;
    const home = Math.min(.99, Math.max(.01, 1 / (1 + Math.exp(-m / sc))));
    return {home, away:1 - home, pts:m, parts, a, h, line:L};
  }
  // No line (a school the ratings don't have, or 11-man against 8-man): the hand-weighted parts above.
  const pts = parts.reduce((t, p) => t + p[1], 0);
  const home = Math.min(.97, Math.max(.03, 1 / (1 + Math.exp(-pts / 8))));
  return {home, away:1 - home, pts, parts, a, h};
}
// Season leaders, from the same games the stats pages use: the file, plus every game saved since it was built.
// Every school's season totals, added up once and kept a few seconds: a scoreboard asks for two schools per card,
// and adding the whole season up again for each one made a 160-game week take eight seconds to draw.
var leadersCache = {at:0, src:null, n:0, season:null, by:null};
function seasonLeaders(name){
  const C = leadersCache || (leadersCache = {at:0, by:null}), now = Date.now();
  if (!C.by || C.src !== county.games || C.n !== (county.games || []).length || C.season !== county.season || now - C.at > 5000){
    const by = {};
    (typeof countyGames === 'function' ? countyGames() : []).forEach(x => {
      const n = gameNumbers(x); if (!n) return;
      ['A', 'H'].forEach(s => {
        const T = n[s]; if (!T) return;
        const pl = by[canonSchool(T.name)] || (by[canonSchool(T.name)] = {});
        (T.pl || []).forEach(p => { const o = pl[p.name] || (pl[p.name] = {name:p.name}); C_KEYS.forEach(c => { if (p[c]) o[c] = (o[c] || 0) + p[c]; }); });
      });
    });
    Object.assign(C, {at:now, src:county.games, n:(county.games || []).length, season:county.season, by, best:{}});
  }
  const k = canonSchool(name);
  if (C.best[k]) return C.best[k];
  const pl = C.by[k] || {};
  const best = key => Object.values(pl).filter(p => p[key] > 0).sort((a, b) => b[key] - a[key])[0] || null;
  return C.best[k] = {pass:best('py'), rush:best('ry'), rec:best('rey')};
}

const shortPlayer = n => { const w = playerName(n).split(/\s+/); return w.length > 1 ? `${w[0][0]}. ${w.slice(1).join(' ')}` : w[0]; };

/* ---------- the page ---------- */
async function startPreview(id){
  ui.viewer = true; ui.preview = true; document.body.classList.add('viewer', 'bpage');
  $('#board').hidden = false;
  loadLogos(); loadRatings(); loadStatsFile(); renderPreview();
  try {
    const api = await viewerApi();
    scoresReady({fsM:api.fsM, fsdb:api.fsdb});   // the scores strip, every shared game and the records
    loadStats({fsM:api.fsM, fsdb:api.fsdb});     // the season's stats: the file, then anything saved since
  } catch (e) { pre.err = 'Can’t reach the games. Check your connection and reload.'; renderPreview(); }
  // The rankings wait for the game (they need its schools' classes).
  const wait = setInterval(() => {
    const x = previewGame(); if (!x) return;
    clearInterval(wait);
    ['A', 'H'].forEach(s => { loadHistory(x.teams[s].name); loadMeetings(x.teams[s].name); });
    const classes = ['A', 'H'].map(s => { const n = x.teams[s].name, i = schoolInfo(n); return rankClassOf(n) || (i && RANK_CLASS[i[0]]); });
    (ST ? Promise.resolve({week:null, byClass:{}}) : loadRankings(classes)).then(r => { pre.rank = r; renderPreview(); }).catch(() => { pre.rank = {week:null, byClass:{}}; renderPreview(); });
  }, 300);
}
function previewGame(){
  const x = (allGames.list || []).find(g => g.id === PREVIEW_ID) || (scores.docs && scores.docs[PREVIEW_ID]) || schedById(PREVIEW_ID);
  return x && x.teams && x.teams.A && x.teams.H ? x : null;
}
function renderPreview(){
  if (!ui.preview) return;
  $('#board').innerHTML = previewHtml();
}
function previewHtml(){
  const x = previewGame();
  if (!x) return pre.err || allGames.list ? `<section class="bcard"><p class="bempty">${esc(pre.err || 'That game isn’t on the site.')}</p></section>` : skelRows(6, 3);
  const T = x.teams, A = T.A.name, H = T.H.name;
  document.title = `${A} at ${H} · Preview · ${SITE_TITLE}`;
  const day = gameDay(x), P = predict(A, H, day.getFullYear());
  const when = `${day.toLocaleDateString('en-US', {weekday:'long', month:'long', day:'numeric'})}`;
  const time = x.time || titleTime(x) || '7:00 PM';   // 7 p.m. unless the site set a kickoff itself (title games); outside listings are ignored
  // A game someone is keeping stats on. Once the first play is in, a shared preview link becomes the gamecast
  // on its own — nobody has to send the link again.
  const pair = [A, H].map(canonSchool).sort().join('|');
  const tracked = [...Object.values(scores.docs || {}), ...(allGames.list || [])]
    .filter(g => g && g.teams && g.kind !== 'score' && g.id !== x.id && gameWeek(g) === gameWeek(x)
      && [g.teams.A.name, g.teams.H.name].map(canonSchool).sort().join('|') === pair);
  const live = tracked.find(g => (g.plays && g.plays.length) || g.box || g.stats);
  if (live && !pre.went){ pre.went = true; location.replace(`?game=${encodeURIComponent(live.id)}`); }
  const soon = !live && tracked[0];
  const recLine = n => { const r = shownRecord(n), info = schoolInfo(n); return [r && r.rec, info && info[1]].filter(Boolean).join(' · '); };
  const rankTag = n => { const r = rankOf(n); return r && r.rank ? `<span class="pg-rank">${r.rank}</span>` : ''; };
  // A game that's over with only its final on the site (no stats to open) still comes here, from the bracket and the
  // schedules: the header then shows the final, not the kickoff time (Chuck, 2026-11-27: a completed game "just went
  // to the preview and not the finished game").
  const F = (() => { try { const f = finalOf(typeof kpFill === 'function' ? kpFill(x) : x); return f && f.fin && f.score ? f.score : null; } catch (e) { return null; } })();
  const won = F && +F.A !== +F.H ? (+F.A > +F.H ? 'A' : 'H') : null;
  const pts = s => F ? `<b class="pg-score${won === s ? ' w' : won ? ' l' : ''}">${+F[s] || 0}</b>` : '';
  if (F) document.title = `${A} ${+F.A || 0}, ${H} ${+F.H || 0} · Final · ${SITE_TITLE}`;
  const head = `<section class="bcard pg-head${F ? ' fin' : ''}">
      <div class="pg-team">${markFor(T.A, 64)}<div><div class="pg-name">${rankTag(A)}<a class="tlink" href="?team=${encodeURIComponent(A)}">${esc(A)}</a></div><div class="pg-sub">${esc(recLine(A))}</div></div>${pts('A')}</div>
      <div class="pg-when">${F ? `<b class="pg-fs"><span class="${won === 'A' ? '' : won ? 'l' : ''}">${+F.A || 0}</span> – <span class="${won === 'H' ? '' : won ? 'l' : ''}">${+F.H || 0}</span></b><b>Final</b><span>${esc(when)}</span>` : `<b>${esc(when)}</b><span>${esc(time)}</span>`}<span class="pg-at">at ${esc(x.site || H)}</span></div>
      <div class="pg-team h">${pts('H')}<div><div class="pg-name">${rankTag(H)}<a class="tlink" href="?team=${encodeURIComponent(H)}">${esc(H)}</a></div><div class="pg-sub">${esc(recLine(H))}</div></div>${markFor(T.H, 64)}</div>
    </section>
    ${live ? `<section class="bcard pg-live"><b>This game has started.</b> <a class="bbtn" href="?game=${encodeURIComponent(live.id)}">Watch the gamecast</a></section>`
      : soon ? `<section class="bcard pg-live"><b>Someone is set to keep stats on this game.</b> This page turns into the gamecast on the first play.</section>` : ''}`;

  // Matchup predictor: a ring split between the two schools.
  const pctA = Math.round(P.away * 1000) / 10, pctH = Math.round(P.home * 1000) / 10;
  const R = 70, C = 2 * Math.PI * R, fav = P.pts >= 0 ? H : A;
  const known = c => c && c !== '#4A4B4D' ? lift(c) : '', colorA = known(T.A.color) || (darkNow() ? '#E2E5E9' : '#2B2C2D'), colorH = known(T.H.color) || (darkNow() ? '#6B717A' : '#A5A6A7');
  const ring = `<svg class="pg-ring" viewBox="0 0 180 180" role="img" aria-label="${esc(A)} ${pctA} percent, ${esc(H)} ${pctH} percent">
      <circle cx="90" cy="90" r="${R}" fill="none" stroke="${esc(colorH)}" stroke-width="16"/>
      <circle cx="90" cy="90" r="${R}" fill="none" stroke="${esc(colorA)}" stroke-width="16" stroke-dasharray="${(P.away * C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 90 90) scale(1 -1) translate(0 -180)"/>
    </svg>`;
  const partRows = P.line ? lineRows(A, H, P) : P.parts.map(([k, v]) => `<tr><td>${k}</td><td class="num">${Math.abs(v) < .05 ? 'even' : `${esc(v > 0 ? H : A)} +${Math.abs(v).toFixed(1)}`}</td></tr>`).join('');
  const predictor = `<section class="bcard pg-card"><h2 class="pg-h">Matchup predictor</h2>
      <div class="pg-pred"><div class="pg-pct"><b>${pctA}%</b><span>${esc(T.A.abbr || shortName(A))}</span></div>
        <div class="pg-ringwrap">${ring}<div class="pg-marks">${markFor(T.A, 34)}${markFor(T.H, 34)}</div></div>
        <div class="pg-pct r"><b>${pctH}%</b><span>${esc(T.H.abbr || shortName(H))}</span></div></div>
      <details class="pg-how"><summary>How it’s figured</summary>
        <table class="pg-parts">${partRows}</table>${sosNote(A, H, P)}</details>
    </section>`;

  const info = n => { const i = schoolInfo(n); return i ? ST ? `${i[0]} · ${i[1]}` : `Class ${i[0].replace('8M-', '8-Man ').replace('6M', '6-Man')} · ${i[1]}` : ''; };
  const gameInfo = `<section class="bcard pg-card"><h2 class="pg-h">Game information</h2>
      <div class="pg-info"><b>${esc(time)}, ${esc(day.toLocaleDateString('en-US', {month:'long', day:'numeric', year:'numeric'}))}</b><span>At ${esc(H)}</span></div>
      ${[A, H].map(n => info(n) ? `<div class="pg-info"><b>${esc(n)}</b><span>${esc(info(n))}</span></div>` : '').join('')}
    </section>`;

  // The line: the site's own, from every Kansas result since 2021.
  const OL = P.line || null;
  const oddsRow = (s, n) => {
    const ourSpread = !OL ? '&#8212;' : OL.spread === 0 ? 'PK' : (s === 'H') === (OL.spread > 0) ? `&#8722;${Math.abs(OL.spread)}` : `+${Math.abs(OL.spread)}`;
    return `<tr><td><div class="pg-oteam">${markFor(T[s], 22)}<b>${esc(T[s].abbr || shortName(n))}</b></div></td>
      <td class="num">${ourSpread}</td><td class="num">${OL ? `${s === 'A' ? 'o' : 'u'}${OL.total}` : '&#8212;'}</td></tr>`;
  };
  const odds = `<section class="bcard pg-card"><h2 class="pg-h">Game line</h2>
      <div class="pg-tbl"><table class="ctbl pg-odds"><thead><tr><th></th><th class="num">Spread</th><th class="num">Total</th></tr></thead><tbody>
        ${oddsRow('A', A)}${oddsRow('H', H)}</tbody></table></div>
      ${OL ? '' : `<p class="hint">No line for this game yet: the ratings don't have both schools.</p>`}
    </section>`;

  const {leaders, five, past, standings} = pgCards(T);

  // Three columns on a computer, the way a gamecast reads: the predictor and the game's details down the left, the
  // leaders and last games in the middle, the line and standings down the right.
  return `${head}<div class="pg-grid"><div class="pg-col">${ST ? '' : predictor}${gameInfo}</div><div class="pg-col pg-mid">${leaders}${five}${past}</div><div class="pg-col">${ST ? '' : odds}${standings}</div></div>`;
}

// The two teams' cards — season leaders, last five games, past meetings, AVCTL standings — for the preview and the
// Matchup Calculator (Chuck, 2026-10-26: "put the history of the two schools as well… the stuff we'd see on the preview
// page"). T is {A, H}, each a team as a game carries it (name, abbr, color).
function pgCards(T){
  const A = T.A.name, H = T.H.name;
  // Season leaders, the two teams side by side.
  const LA = seasonLeaders(A), LH = seasonLeaders(H);
  const line = (p, k) => !p ? '' : k === 'pass' ? `${p.pc || 0}/${p.pa || 0}, ${p.ptd || 0} TD${p.pint ? `, ${p.pint} INT` : ''}` : k === 'rush' ? `${p.ru || 0} CAR, ${p.rtd || 0} TD` : `${p.re || 0} REC, ${p.retd || 0} TD`;
  const who = (p, key, right) => `<div class="pg-who${right ? ' r' : ''}"><b>${p ? esc(shortPlayer(p.name)) : 'No stats yet'}</b>${p ? `<span>${esc(line(p, key))}</span>` : ''}</div>`;
  const leadRow = (label, key, stat) => {
    const a = LA[key], h = LH[key];
    return `<div class="pg-lrow">${who(a, key)}<b class="num pg-n">${a ? a[stat] : '&#8212;'}</b><span class="pg-l">${label}</span><b class="num pg-n">${h ? h[stat] : '&#8212;'}</b>${who(h, key, true)}</div>`;
  };
  const noStats = county.games && !LA.pass && !LA.rush && !LA.rec && !LH.pass && !LH.rush && !LH.rec;
  const leaders = `<section class="bcard pg-card"><h2 class="pg-h">Season leaders</h2>
      <div class="pg-lhead"><span>${markFor(T.A, 26)}<b>${esc(T.A.abbr || shortName(A))}</b></span><span><b>${esc(T.H.abbr || shortName(H))}</b>${markFor(T.H, 26)}</span></div>
      <div class="pg-leaders">${!county.games ? skelList(5, 1) : noStats ? '<p class="bempty">Neither team has stats on the site yet.</p>'
        : leadRow('Passing yards', 'pass', 'py') + leadRow('Rushing yards', 'rush', 'ry') + leadRow('Receiving yards', 'rec', 'rey')}</div>
    </section>`;

  // Last five games.
  // Short tags for this table: a name like "Wellington" is squeezed to WELL so the row can't run past the card.
  const tag = x => { const t = String(x || '').trim(); if (t.length <= 5) return t;
    const w = t.replace(/[^A-Za-z ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
    return (w.length > 1 ? w.map(y => y[0]).join('').slice(0, 4) : w[0].slice(0, 4)).toUpperCase(); };
  const lastFive = n => {
    const s = teamSeason(n);
    const out = s.last.map(({row, us, them}) => { const o = row.x.teams[row.opp], d = gameDay(row.x);
      return {when:`${d.getMonth() + 1}/${d.getDate()}`, at:row.side, opp:o.name, abbr:tag(o.abbr || shortName(o.name)), mark:markFor(o, 20), us, them};
    });
    // Fewer than five this season: keep going back through the seasons on file.
    const H = pre.hist[logoSlug(n)];
    if (out.length < 5 && H && H.seasons){
      Object.keys(H.seasons).sort((a, b) => b - a).forEach(year => {
        (H.seasons[year].games || []).slice().reverse().forEach(g => {
          if (out.length >= 5 || g.us == null) return;
          const same = out.some(o => canonSchool(o.opp) === canonSchool(g.opp) && o.when === g.date);
          if (same) return;
          const opp = schoolName(g.opp) || g.opp;
          out.push({when:g.date ? `${g.date}/${year.slice(2)}` : year, at:g.at === 'away' ? 'A' : g.at ? 'H' : '', opp, abbr:tag(listAbbr(opp) || shortName(opp)),
            mark:markFor({name:opp, abbr:shortName(opp), color:'#4A4B4D'}, 20), us:g.us, them:g.them, old:true});
        });
      });
    }
    const rows = out.slice(0, 5).map(r => `<tr><td class="num">${esc(r.when)}</td><td><span class="pg-opp">${r.at === 'H' ? 'vs' : r.at ? '@' : ''} ${r.mark}<a class="tlink" href="?team=${encodeURIComponent(r.opp)}">${esc(r.abbr)}</a></span></td>
        <td class="num"><b class="${r.us > r.them ? 'pg-w' : r.us < r.them ? 'pg-lo' : ''}">${r.us > r.them ? 'W' : r.us < r.them ? 'L' : 'T'}</b> ${r.us}-${r.them}</td></tr>`).join('');
    return `<div class="pg-five"><div class="pg-fhead">${markFor({name:n, abbr:shortName(n), color:'#4A4B4D'}, 26)}<b>${esc(n)}</b></div>
      ${rows ? `<div class="pg-tbl"><table class="ctbl"><thead><tr><th>Date</th><th>Opp</th><th class="num">Result</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="bempty">No finals on the site yet.</p>'}</div>`;
  };
  const five = `<section class="bcard pg-card"><h2 class="pg-h">Last five games</h2><div class="pg-fives">${lastFive(A)}${lastFive(H)}</div></section>`;

  // Past meetings, from the seasons on file for the county's schools.
  const met = pastMeetings(A, H), waiting = [A, H].some(n => pre.hist[logoSlug(n)] === null || pre.meet[logoSlug(n)] === null);
  // "2025 · at Augusta · AUG 47, CIR 6": where it was played, then the score with the winner first.
  const ab2 = {A:T.A.abbr || shortName(A), H:T.H.abbr || shortName(H)};
  const metRows = met.slice(0, 6).map(m => {
    const host = m.at === 'home' ? A : m.at === 'away' ? H : '';
    // The older archive records the score and the year, not where it was played.
    const side = s => `${esc(ab2[s])} ${s === 'A' ? m.us : m.them}`;
    const first = m.them > m.us ? side('H') : side('A'), second = m.them > m.us ? side('A') : side('H');
    return `<tr><td class="num">${m.year}</td><td>${host ? `at ${esc(host)}` : m.old ? '&#8212;' : 'neutral site'}</td>
      <td class="num">${first}, ${second}${m.ot ? ' (OT)' : ''}</td></tr>`;
  }).join('');
  const past = met.length || waiting ? `<section class="bcard pg-card"><h2 class="pg-h">Past meetings</h2>
      ${waiting && !met.length ? skelList(5, 2) : `<div class="pg-tbl"><table class="ctbl"><thead><tr><th>Year</th><th>Where</th><th class="num">Final</th></tr></thead><tbody>${metRows}</tbody></table></div>`}
    </section>` : '';

  // Standings: each team's AVCTL division (one table when they share it).
  const divs = [...new Set([A, H].map(avctlDiv).filter(Boolean))];
  const standings = divs.length ? `<section class="bcard pg-card"><h2 class="pg-h">${new Date().getFullYear()} standings</h2>
      ${divs.map(div => `<h3 class="pg-sub-h">AVCTL Division ${div}</h3><div class="pg-tbl"><table class="ctbl pg-st"><thead><tr><th>Team</th><th class="num">League</th><th class="num">Overall</th></tr></thead><tbody>
        ${standingsRows(div).map(o => `<tr class="${[A, H].some(n => canonSchool(n) === canonSchool(o.name)) ? 'pg-us' : ''}"><td><a class="tlink" href="?team=${encodeURIComponent(o.name)}">${esc(o.name)}</a></td>
          <td class="num">${avRec(o.r.dw, o.r.dl, o.r.dt)}</td><td class="num">${esc((o.rec && o.rec.rec) || avRec(o.r.w, o.r.l, o.r.t))}</td></tr>`).join('')}</tbody></table></div>`).join('')}
    </section>` : '';

  return {leaders, five, past, standings};
}

/* ---------- strength of schedule ----------
   The line (ourLine) already takes the schedule into account: the ratings are fitted to every result at once,
   so beating a good team moves a school further than beating a poor one. The predictor's record line did not —
   3-0 counted the same however it was earned. This is what fixes that, and what the SOS numbers on the pages
   are drawn from. Ratings are in points, and a game's expected margin is simply the difference between them. */
const SOS_SIGMA = 14;                        // how often the better team actually wins, in points
let sosMemo = {}, sosStamp = '';
function sosOf(name){
  const k = canonSchool(name); if (!k || !pre.rat || !sched.rows) return null;
  // Games and schedules arrive one after another: an answer worked out before they landed must not be kept.
  const stamp = `${(allGames.list || []).length}|${sched.rows.length}|${(logoLib.list || []).length}`;
  if (stamp !== sosStamp){ sosMemo = {}; sosStamp = stamp; }
  if (sosMemo[k]) return sosMemo[k];
  schedStubs();
  const full = [], faced = [];
  let exp = 0, act = 0, gp = 0;
  // The whole 2026 card, from the schedule file: who they play, whatever has been played so far.
  sched.stubs.forEach(x => {
    const side = canonSchool(x.teams.A.name) === k ? 'A' : canonSchool(x.teams.H.name) === k ? 'H' : null;
    if (!side) return;
    const opp = ratingOf(x.teams[side === 'A' ? 'H' : 'A'].name);
    if (opp) full.push(opp.rating);
  });
  // The games actually played, and how likely each one was to be won by a team of this quality.
  const me = ratingOf(name);
  schoolRows(name).forEach(({x, side, opp}) => {
    const f = finalOf(x); if (!f.fin || !f.score) return;
    const other = ratingOf(x.teams[opp].name); if (!other || !me) return;
    const hfa = (pre.rat.groups[me.group] || {hfa:1.5}).hfa;
    const edge = me.rating - other.rating + (side === 'H' ? hfa : -hfa);
    exp += 1 / (1 + Math.exp(-edge / SOS_SIGMA));
    act += f.score[side] > f.score[opp] ? 1 : f.score[side] === f.score[opp] ? .5 : 0;
    faced.push(other.rating); gp++;
  });
  const mean = a => a.length ? a.reduce((t, v) => t + v, 0) / a.length : null;
  const out = {full:mean(full), faced:mean(faced), n:full.length, gp, exp, act,
    over:gp ? (act - exp) / gp : 0};   // wins above what the schedule asked for, per game
  sosMemo[k] = out;
  return out;
}
// Where a school's schedule ranks in its own class, the way a strength-of-schedule table reads.
function sosRank(name){
  const info = schoolInfo(name), cls = info && info[0]; if (!cls) return null;
  const peers = (logoLib.list || []).filter(t => { const i = schoolInfo(t.name); return i && i[0] === cls; });
  const rows = peers.map(t => ({name:t.name, sos:(sosOf(t.name) || {}).full})).filter(r => r.sos != null)
    .sort((a, b) => b.sos - a.sos);
  const at = rows.findIndex(r => canonSchool(r.name) === canonSchool(name));
  return at < 0 ? null : {rank:at + 1, of:rows.length, cls, sos:rows[at].sos};
}

// Strength of schedule, said plainly under the predictor: what each side's opponents rate, on average, and how
// the whole 2026 card compares. A plus number is a schedule tougher than the middle of the state.
// "How it's figured" when the ring comes from the Game line: each school's rating, home field, the margin.
function lineRows(A, H, P){
  const ra = ratingOf(A), rh = ratingOf(H), hfa = (pre.rat.groups[rh.group] || {hfa:1.5}).hfa;
  const sg = v => (v > 0 ? '+' : v < 0 ? '\u2212' : '') + Math.abs(v).toFixed(1);
  const sp = P.line.spread, fav = sp > 0 ? H : A;
  const edge = v => Math.abs(v) < .05 ? 'even' : `${esc(v > 0 ? H : A)} +${Math.abs(v).toFixed(1)}`;
  return `<tr><td>${esc(A)} rating</td><td class="num">${sg(ra.rating)}</td></tr>
    <tr><td>${esc(H)} rating</td><td class="num">${sg(rh.rating)}</td></tr>
    <tr><td>Home field</td><td class="num">${esc(H)} +${hfa.toFixed(1)}</td></tr>
    <tr><td>Media Rankings</td><td class="num">${edge(P.line.rank)}</td></tr>
    <tr><td>Past meetings${P.line.nMeet ? ` (${P.line.nMeet})` : ''}</td><td class="num">${P.line.nMeet ? edge(P.line.meet) : 'none on file'}</td></tr>
    <tr><td><b>Projected margin</b></td><td class="num"><b>${sp === 0 ? 'even' : `${esc(fav)} by ${Math.abs(sp)}`}</b></td></tr>`;
}
function sosNote(A, H, P){
  const a = P.a.sos, h = P.h.sos;
  if (!a || !h || a.faced == null || h.faced == null) return '';
  const num = v => (v > 0 ? '+' : '') + v.toFixed(1);
  const row = (n, o) => `<tr><td>${esc(shortName(n))}</td><td class="num">${o.gp ? num(o.faced) : '\u2014'}</td>`
    + `<td class="num">${o.full != null ? num(o.full) : '\u2014'}</td></tr>`;
  return `<div class="pg-sos"><b>Strength of schedule</b>
    <table class="pg-parts"><thead><tr><td></td><td class="num">PLAYED</td><td class="num">FULL YEAR</td></tr></thead>
    <tbody>${row(A, a)}${row(H, h)}</tbody></table></div>`;
}
/* ================================================================
   Friday night's finals, for the games nobody kept stats on.

   A job reads KPreps after the games end and writes /kpscores.json
   (.github/kp/scores.py). Here that file fills in the score of any
   schedule entry still sitting at 0-0, so a Friday score shows up
   without anyone typing it. A game someone tracked, a quick score
   already entered, or any game with a box score is left alone.
   ================================================================ */
const kps = {rows:null, idx:null, want:false, logos:0};
// KPreps writes some schools another way round — "Towanda-Circle" for the school this site calls Circle.
// The logo list carries those aliases, so both names settle on ours.
// Remembered for each name until the logo list changes: it searched all 350 schools on every call, thousands of
// times each time the games were indexed, which froze iPhones for a second or two on every score (Chuck, 2026-11-20:
// "lots of lagging").
const kpAliasMemo = {list:undefined, n:-1, m:new Map()};
const kpAlias = n => {
  const L = logoLib.list;
  if (kpAliasMemo.list !== L || kpAliasMemo.n !== (L ? L.length : -1)){ kpAliasMemo.list = L; kpAliasMemo.n = L ? L.length : -1; kpAliasMemo.m = new Map(); }
  let v = kpAliasMemo.m.get(n);
  if (v !== undefined) return v;
  const k = logoSlug(n);
  const t = (L || []).find(x => logoSlug(x.name) === k || x.slug === k || (x.aliases || []).some(a => logoSlug(a) === k));
  v = canonSchool(t ? t.name : n);
  kpAliasMemo.m.set(n, v);
  return v;
};
function loadKpScores(){
  if (kps.want) return;
  kps.want = true;
  dataFetch(DATA + '/kpscores.json', {cache:'no-cache'}).then(r => r.ok ? r.json() : null).then(d => {
    if (!d || !Array.isArray(d.games)) return;
    kps.rows = d.games; kps.idx = null;
    renderScores(); renderScoreboard(); renderTeamPage(); renderHome();
  }).catch(() => {});
}
// Keyed by the two schools and the week, under both the name KPreps prints and its own slug, since we
// write some schools another way round ("Circle" for towanda-circle).
function kpIndex(){
  const n = (logoLib.list || []).length;
  if (kps.idx && kps.logos === n) return kps.idx;
  kps.logos = n;
  const idx = new Map();
  (kps.rows || []).forEach(r => {
    const wk = r.d ? weekKey(fromYmd(r.d).getTime()) : '';
    [[r.hn, r.an], [r.h.replace(/-/g, ' '), r.a.replace(/-/g, ' ')]].forEach(([h, a]) => {
      const k = `${wk}|${[kpAlias(h), kpAlias(a)].sort().join('|')}`;
      if (!idx.has(k)) idx.set(k, r);
    });
  });
  kps.idx = idx;
  return idx;
}
// The final for this game, if KPreps has one and we don't.
function kpFinal(x){
  if (!kps.rows || !x || !x.teams || !x.teams.A || !x.teams.H) return null;
  // A schedule entry, or a gamecast somebody opened and never kept: either way nothing has been entered, so
  // the final we already have can stand in. A game with plays, a box score or a typed score is left alone.
  if (x.box || x.stats || (x.plays && x.plays.length)) return null;
  // Nothing entered at all: not before kickoff, and not a game marked final with nobody's score in it.
  // A game in progress keeps whatever the scorer has, and any score at all is left alone.
  if (!['pre', 'final', 'fot'].includes(x.per || 'pre') || (+x.A || 0) || (+x.H || 0)) return null;    // a score is already in
  const A = x.teams.A.name, H = x.teams.H.name;
  const r = kpIndex().get(`${gameWeek(x)}|${[kpAlias(A), kpAlias(H)].sort().join('|')}`);
  if (!r) return null;
  // Whoever KPreps has at home may be the other way round from our schedule; go by the school, not the side.
  const home = kpAlias(r.hn) === kpAlias(H) || kpAlias(r.h.replace(/-/g, ' ')) === kpAlias(H);
  return {A:home ? r.ap : r.hp, H:home ? r.hp : r.ap};
}
// The same game with that score in it. Nothing is written to the database: this is how the page reads it.
function kpFill(x){
  // Friday night's file first, then the schedule file, which carries KPreps' finals for every week of the season.
  const f = kpFinal(x) || schedFinal(x);
  if (!f) return x;
  // A snapshot game carries its result in snap, so that has to say final too, or the page reads the old 0-0.
  const snap = x.snap ? {snap:{fin:true, live:false, status:'Final', q:4, score:{A:f.A, H:f.H}}} : null;
  return Object.assign({}, x, {A:f.A, H:f.H, per:'final', kp:true}, snap);
}
/* ================================================================
   Every logo school's full schedule, from KPreps.

   .github/kp/schedule.py writes /schedule.json after each crawl: every
   2026 game with a logo school in it, in this site's own school names.
   A game the site already has — tracked, scored by hand, or entered from
   a county schedule — always wins; anything missing fills in from here
   as a schedule entry, with its final when KPreps has one. They show
   on the scoreboards, team pages and records like any other game.
   ================================================================ */
const sched = {rows:null, stubs:null, byId:null, want:false, logos:-1};
function loadSchedFile(){
  if (sched.want) return;
  sched.want = true;
  dataFetch(DATA + '/schedule.json', {cache:'no-cache'}).then(r => r.ok ? r.json() : null).then(d => {
    if (!d || !Array.isArray(d.games)) return;
    // A bye week ("OPEN" on KPreps) isn't a game: leave it off every schedule (Chuck, 2026-10-22).
    const bye = n => /^(open|bye)$/i.test(String(n || '').trim());
    sched.rows = d.games.filter(r => !bye(r.hn) && !bye(r.an)); sched.stubs = null;
    if (allGames.list) indexGames();
    renderScores(); renderScoreboard(); renderTeamPage(); renderHome(); if (ui.preview) renderPreview();
  }).catch(() => {});
}
// The file's games, shaped like a schedule entry. Built once, and again if the logo list grows (short names
// and colors come from it).
function schedStubs(){
  const n = (logoLib.list || []).length;
  if (sched.stubs && sched.logos === n) return sched.stubs;
  sched.logos = n;
  const team = name => { const t = findTeam(name); return {name, abbr:(t && t.abbr) || shortName(name), color:(t && t.color) || '#4A4B4D'}; };
  sched.stubs = (sched.rows || []).map(r => {
    const fin = r.hp != null && r.ap != null;
    return bkWeek9Fix({id:r.id, kind:'score', sched:true, opp:true, file:true, created:0, updated:0, date:r.d,
      teams:{A:team(r.an), H:team(r.hn)}, A:fin ? r.ap : 0, H:fin ? r.hp : 0,
      per:fin ? (r.ot ? 'fot' : 'final') : 'pre', clk:'', ...(fin ? {kp:true} : {})});
  });
  sched.byId = new Map(sched.stubs.map(x => [x.id, x]));
  sched.byPair = new Map(sched.stubs.map(x => [schedPair(x), x]));
  return sched.stubs;
}
// The file's final for a game the site is still showing at 0-0. The opponents' schedules were seeded once, when
// those games hadn't been played, and each one is a saved entry that outranks the schedule file — so without this
// a result sits in the file while the team page still reads "Fri 9/18". A score someone typed, a tracked game and
// a box score are all left alone: only an untouched schedule entry fills in.
function schedFinal(x){
  if (!sched.rows || !x || !x.teams || !x.teams.A || !x.teams.H) return null;
  if (x.box || x.stats || (x.plays && x.plays.length)) return null;
  // Nothing entered at all: not before kickoff, and not a game marked final with nobody's score in it.
  // A game in progress keeps whatever the scorer has, and any score at all is left alone.
  if (!['pre', 'final', 'fot'].includes(x.per || 'pre') || (+x.A || 0) || (+x.H || 0)) return null;   // a score is already in
  schedStubs();
  const r = sched.byPair.get(schedPair(x));
  if (!r || r.per === 'pre' || r.id === x.id) return null;
  // Whichever side the file has at home may be the other way round from ours: go by the school, not the side.
  const home = kpAlias(r.teams.H.name) === kpAlias(x.teams.H.name);
  return {A:home ? r.A : r.H, H:home ? r.H : r.A};
}
// A bracket game (bk26-…) is looked up the same way, so its preview opens (Chuck, 2026-10-24: "previews aren't working
// for the first round").
const schedById = id => { if (sched.rows){ schedStubs(); const x = sched.byId.get(id); if (x) return x; } return bkSched.list.find(x => x.id === id) || null; };
// The same two schools in the same week, however either side spells them.
const schedPair = x => `${gameWeek(x)}|${[kpAlias(x.teams.A.name), kpAlias(x.teams.H.name)].sort().join('|')}`;
// The schedule's games that the site doesn't already have: nothing already there is ever replaced, and a game
// the admin took off the schedules stays off.
// Our own bracket's playoff games (pb/35-bracket.js) come after the file's: a game the file has already, or the site,
// is that game.
function schedMissing(have, week){
  const taken = new Set(), ids = new Set(), busy = new Set(), today = ymd(new Date());
  const seats = x => [x.teams.A.name, x.teams.H.name].map(n => `${gameWeek(x)}|${kpAlias(n)}`);
  have.forEach(x => { if (x && x.teams && x.teams.A && x.teams.H){ taken.add(schedPair(x)); ids.add(x.id); seats(x).forEach(k => busy.add(k)); } });
  return (sched.rows ? schedStubs() : []).concat(bkSched.list).filter(x => {
    if ((week && gameWeek(x) !== week) || ids.has(x.id) || hideList.ids.has(x.id) || taken.has(schedPair(x))) return false;
    // Our bracket is a forecast, and a coin flip can change it (Chuck, 2026-11-01): it never gives a school a second game
    // in a week, and a round whose day has gone by was played as it was played, not as we had it.
    if (x.playoff && (x.date < today || seats(x).some(k => busy.has(k)))) return false;
    taken.add(schedPair(x)); seats(x).forEach(k => busy.add(k)); return true;
  });
}
// Playoff games from our bracket, as schedule entries; filled in by bkSchedRefresh once the games are indexed.
const bkSched = {list:[], sig:''};
// A bracket game someone saved a score on, from a version of the bracket a coin flip has since changed: its two schools
// don't meet in the bracket as it stands, so it never happened.
const bkStale = x => /^bk26-/.test(x.id || '') && !!bkSched.info && !!x.teams && !bkSched.info.has([canonSchool(x.teams.A.name), canonSchool(x.teams.H.name)].sort().join('|'));
// Take a schedule game off for good. It has no document of its own to delete, and KPreps may go on listing it, so it
// joins the list every page reads and .github/kp/schedule.py drops it from schedule.json on each crawl.
async function schedRemove(id){
  if (!ui.admin || !hideList.api) return false;
  const ids = new Set(hideList.ids), shown = new Set(hideList.shown);
  ids.add(id); shown.delete(id);
  hideList.ids = ids; hideList.shown = shown; hiddenChanged();
  const {fsM, fsdb} = hideList.api;
  try {
    await putDoc(fsM, fsM.doc(fsdb, 'pressbox', HIDE_DOC), {owner:ADMIN_UID, updated:Date.now(), public:true, kind:'hidden',
      title:'Hidden from the scoreboards', json:JSON.stringify({ids:[...ids], shown:[...shown]})});
    if (!hideList.unsub) watchHidden(hideList.api);
    return true;
  } catch (e) { return false; }
}
/* ================================================================
   A player's own page (?player=<name>&team=<school>): his season and
   career numbers laid out like ESPN's player page, and a Game Log
   button next to it, the way a team page has Schedule and Roster.
   Everything comes from the same statted games the stats pages use,
   so a player is here the moment his first game is.
   No defense: tackles and sacks are never complete on this site.
   ================================================================ */
const PLAYER_PAGE = PAGE_Q.has('player');
const ppage = {view:'stats', season:null, name:'', team:''};
// The school as this site names it, whatever the link said: "Haysville Campus" is Campus.
const pTeam = () => schoolName(ppage.team);

async function startPlayerPage(){
  ui.viewer = true; ui.player = true; document.body.classList.add('viewer', 'bpage');
  $('#board').hidden = false;
  ppage.name = (PAGE_Q.get('player') || '').trim();
  ppage.team = (PAGE_Q.get('team') || '').trim();
  loadLogos(); loadStatsFile();
  renderPlayer();
  shareAddress();
  try {
    const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-`;
    const [appM, fsM] = await Promise.all(['app', 'firestore'].map(m => import(base + m + '.js')));
    const fsdb = fsM.getFirestore(appM.initializeApp(firebaseConfig));
    loadStats({fsM, fsdb});     // the season's numbers, the same file the stats pages read
    watchRosters({fsM, fsdb});  // for his jersey number
  } catch (e) { county.err = 'Can’t reach the stats. Check your connection and reload.'; renderPlayer(); }
}

// On the site itself the address becomes the player's preview link (/p/<school>-<name>/), so copying it and
// posting it shows his card. Only once that page exists: a player added tonight keeps ?player= until the rebuild.
function shareAddress(){
  if (location.hostname !== 'football.pressrowlive.com' || location.pathname.startsWith('/p/')) return;
  const k = `${logoSlug(pTeam())}-${logoSlug(ppage.name)}`;
  dataFetch(`${DATA}/p/${k}/`, {method:'HEAD'}).then(r => {
    if (!r.ok || location.pathname.startsWith('/p/')) return;
    if (!document.querySelector('base')){ const b = document.createElement('base'); b.href = '/'; document.head.prepend(b); }
    history.replaceState(null, '', `/p/${k}/`);
  }).catch(() => {});
}

// Every game this player has a line in: the game, which side he was on, and his numbers from it.
function playerGames(){
  const key = String(ppage.name || '').trim().toLowerCase(), team = ppage.team;
  if (!key || !county.games) return [];
  const out = [], games = countyGames(), played = playedNames(games);
  games.forEach(x => {
    const n = gameNumbers(x); if (!n) return;
    ['A', 'H'].forEach(s => {
      if (!sameTeamName(n[s].name, team)) return;
      // A line a box score gave as "Smith" or "J. Smith" is his when he's the one player it can be.
      const row = (n[s].pl || []).find(p => fullNameOf(n[s].name, p.name, played.get(canonSchool(n[s].name))).toLowerCase() === key);
      if (row) out.push({x, s, o:s === 'A' ? 'H' : 'A', n, row});
    });
  });
  return out.sort((a, b) => gameDay(a.x) - gameDay(b.x));
}
// 2025, for a Butler County player: his season totals from the county leaderboard. There were no games behind it,
// so it is passing, rushing and receiving only — no kicking, returns or games played.
function p2025(){
  const key = String(ppage.name || '').trim().toLowerCase();
  if (!key || typeof STATS_2025 === 'undefined') return null;
  const hit = STATS_2025.find(r => sameTeamName(r.team, ppage.team) && playerName(r.name).toLowerCase() === key);
  return hit ? Object.assign({gp:null, src25:true}, zeros(C_KEYS), {pc:hit.pc, pa:hit.pa, py:hit.py, ptd:hit.ptd, pint:hit.pint,
    ru:hit.ru, ry:hit.ry, rtd:hit.rtd, re:hit.re, rey:hit.rey, retd:hit.retd}) : null;
}
const pTot = rows => { const t = Object.assign({gp:0}, zeros(C_KEYS)); rows.forEach(r => { t.gp++; C_KEYS.forEach(k => { t[k] += +r.row[k] || 0; }); }); return t; };

// The sections, in ESPN's order. Each one is shown only when he has something in it.
const P_SEC = [
  ['Passing', p => p.pa > 0, [['CMP', p => p.pc], ['ATT', p => p.pa], ['CMP%', p => per(100 * p.pc, p.pa), 1], ['YDS', p => p.py],
    ['AVG', p => per(p.py, p.pa), 1], ['TD', p => p.ptd], ['INT', p => p.pint], ['RTG', rating, 1]]],
  ['Rushing', p => p.ru > 0 || p.ry !== 0, [['CAR', p => p.ru], ['YDS', p => p.ry], ['AVG', p => per(p.ry, p.ru), 1], ['TD', p => p.rtd]]],
  ['Receiving', p => p.re > 0 || p.rey !== 0, [['REC', p => p.re], ['YDS', p => p.rey], ['AVG', p => per(p.rey, p.re), 1], ['TD', p => p.retd]]],
  ['Kicking', p => p.fga > 0 || p.xpa > 0, [['FGM', p => p.fgm], ['FGA', p => p.fga], ['FG%', p => per(100 * p.fgm, p.fga), 1],
    ['XPM', p => p.xpm], ['XPA', p => p.xpa], ['PTS', p => 3 * p.fgm + p.xpm]]],
  ['Scoring', p => ptsOf(p) > 0, [['RUSH', p => p.rtd], ['REC', p => p.retd], ['RET', p => p.ret], ['TD', tdAll],
    ['2PT', p => p.two], ['PAT', p => p.xpm], ['FG', p => p.fgm], ['PTS', ptsOf]]]];

// The 2025 leaderboard knows nothing about kicks, returns or two-point tries, so those columns stay blank for it.
const NOT_IN_25 = ['RET', '2PT', 'PAT', 'FG', 'FGM', 'FGA', 'FG%', 'XPM', 'XPA'];
const pCell = (c, t) => {
  if (t.src25 && NOT_IN_25.includes(c[0])) return '—';
  const v = num(c[1](t)); return v == null ? '—' : c[2] ? v.toFixed(c[2]) : String(Math.round(v * 10) / 10);
};
// One category: a row per season, then the career line. Season and team on the left, numbers on the right.
function pSeasonTable(title, cols, bySeason, career){
  if (title === 'Kicking') bySeason = bySeason.filter(([, t]) => !t.src25);   // nothing about kicking in 2025
  const row = (label, team, t, cls) => `<tr${cls ? ` class="${cls}"` : ''}><td class="nm"><b>${esc(label)}</b></td>
    <td class="nm">${team ? `<div class="cn-in">${cMark(team)}<span>${esc(shortName(team))}</span></div>` : ''}</td>
    ${cols.map(c => `<td class="num">${esc(pCell(c, t))}</td>`).join('')}</tr>`;
  return `<div class="pl-sec"><h3>${esc(title)}</h3>
    <div class="tbl-wrap"><table class="ctbl pl-tbl"><thead><tr><th class="nm">SEASON</th><th class="nm">TEAM</th>${cols.map(c => `<th class="num">${c[0]}</th>`).join('')}</tr></thead>
    <tbody>${bySeason.map(([y, t]) => row(String(y), pTeam(), t)).join('')}
      ${bySeason.length > 1 ? row('Career', '', career, 'pl-career') : ''}</tbody></table></div></div>`;
}

// "Fri 9/18", the opponent with its logo, and the result the way a schedule shows it.
function pLogRow(r, cols){
  // The score comes from the game's own numbers: a game read from the stats file has no plays to replay.
  const opp = r.x.teams[r.o].name, home = r.s === 'H';
  const mine = r.n[r.s].score, theirs = r.n[r.o].score;
  const res = !r.n.fin || mine == null ? '<span class="pl-res">—</span>'
    : `<span class="pl-res ${mine > theirs ? 'w' : mine < theirs ? 'l' : 't'}">${mine > theirs ? 'W' : mine < theirs ? 'L' : 'T'} ${mine}-${theirs}</span>`;
  const d = gameDay(r.x);
  return `<tr><td class="nm"><div class="cn-in">${esc(d.toLocaleDateString('en-US', {weekday:'short', month:'numeric', day:'numeric'}))}</div></td>
    <td class="nm"><div class="cn-in"><a class="pl-opp" href="?team=${encodeURIComponent(opp)}">${cMark(opp)}<b>${home ? 'vs' : '@'} ${esc(shortName(opp))}</b></a></div></td>
    <td class="nm"><div class="cn-in"><a class="pl-opp" href="?game=${encodeURIComponent(r.x.id)}">${res}</a></div></td>
    ${cols.map(c => `<td class="num">${esc(pCell(c, Object.assign(zeros(C_KEYS), r.row)))}</td>`).join('')}</tr>`;
}
// The game log, a table to each category (Chuck, 2026-10-07): Passing, Rushing, Receiving, Kicking … each with the
// games he did something that way in, and its own total.
function pLogTables(secs, rows){
  return secs.map(([title, keep, cols]) => {
    const mine = rows.filter(r => keep(Object.assign(zeros(C_KEYS), r.row)));
    if (!mine.length) return '';
    const tot = pTot(mine);
    return `<div class="pl-sec"><h3>${esc(title)}</h3>
      <div class="tbl-wrap"><table class="ctbl pl-tbl pl-log"><thead>
        <tr><th class="nm">DATE</th><th class="nm">OPP</th><th class="nm">RESULT</th>${cols.map(c => `<th class="num">${c[0]}</th>`).join('')}</tr></thead>
      <tbody>${mine.map(r => pLogRow(r, cols)).join('')}
        <tr class="pl-career"><td class="nm"><b>Total</b></td><td class="nm"></td><td class="nm"></td>
          ${cols.map(c => `<td class="num">${esc(pCell(c, tot))}</td>`).join('')}</tr></tbody></table></div></div>`;
  }).join('');
}

// His jersey number, from the roster saved for the school.
function pNumber(){
  const r = rosterFor(pTeam());
  if (!r || !r.players) return '';
  const hit = r.players.find(p => playerName(p.name).toLowerCase() === ppage.name.toLowerCase());
  return hit && hit.num ? String(hit.num).split('/')[0] : '';
}

function renderPlayer(){
  if (!ui.player) return;
  const box = $('#board');
  document.title = `${ppage.name} · ${pTeam()} · ${SITE_TITLE}`;
  const rows = playerGames();
  const seasons = [...new Set(rows.map(r => seasonOf(r.x)))].sort((a, b) => b - a);
  if (ppage.season == null || !seasons.includes(ppage.season)) ppage.season = seasons[0] || new Date().getFullYear();
  const no = pNumber();
  const T = pTeam();
  const head = `<section class="bcard bhead"><div class="pl-head">${markFor({name:T, abbr:shortName(T), color:'#4A4B4D'}, 64)}
      <div><h1 class="pl-name">${esc(ppage.name)}</h1>
        <p class="pl-sub">${no ? `#${esc(no)} · ` : ''}<a href="?team=${encodeURIComponent(T)}">${esc(T)}</a></p></div></div>
    <div class="tp-links">${[['stats', 'Stats'], ['log', 'Game Log']].map(([k, l]) =>
      `<button type="button" class="h-btn${ppage.view === k ? ' on' : ''}" data-pview="${k}">${l}</button>`).join('')}</div></section>`;
  const note = t => `<section class="bcard"><p class="bempty">${esc(t)}</p></section>`;
  let body;
  if (county.err) body = note(county.err);
  else if (!county.games) body = skelRows(6, 6);
  else if (!rows.length && !p2025()) body = note(`No stats for ${ppage.name} yet. A player turns up here once a game he played in has been kept on this site.`);
  else {
    const old25 = p2025();
    const career = pTot(rows);
    if (old25) C_KEYS.forEach(k => { career[k] += +old25[k] || 0; });
    const secs = P_SEC.filter(([, keep]) => keep(career));
    if (ppage.view === 'log'){
      const mine = rows.filter(r => seasonOf(r.x) === ppage.season);
      const logSecs = secs.filter(([t]) => t !== 'Scoring');      // scoring is the same touchdowns over again
      const pick = seasons.length > 1 ? `<select class="c-sel" id="pseason" aria-label="Season">${seasons.map(y =>
        `<option value="${y}"${y === ppage.season ? ' selected' : ''}>${y}</option>`).join('')}</select>` : '';
      body = `<section class="bcard ccard pl-stats"><div class="ccard-hd"><h2>${ppage.season} Game Log</h2>${pick}</div>
        ${mine.length ? pLogTables(logSecs.length ? logSecs : secs, mine) : `<p class="bempty" style="padding:4px 20px 10px">No games for ${ppage.season}.</p>`}</section>`;
    } else {
      let bySeason = seasons.slice().sort((a, b) => a - b).map(y => [y, pTot(rows.filter(r => seasonOf(r.x) === y))]);
      if (old25 && !bySeason.some(([y]) => y === 2025)) bySeason = [[2025, old25], ...bySeason].sort((a, b) => a[0] - b[0]);
      body = `<section class="bcard ccard pl-stats"><div class="ccard-hd"><h2>Stats</h2></div>
        ${secs.map(([title, , cols]) => pSeasonTable(title, cols, bySeason, career)).join('')}
        ${old25 ? '<p class="h-note pl-note">2025 is the season total from the Butler County leaderboard: passing, rushing and receiving only, with no games behind it.</p>' : ''}</section>`;
    }
  }
  box.innerHTML = head + body;
  const sel = $('#pseason');
  if (sel) sel.addEventListener('change', () => { ppage.season = +sel.value; renderPlayer(); });
}
document.addEventListener('click', e => {
  if (!ui.player || !e.target.closest) return;
  const b = e.target.closest('[data-pview]'); if (!b) return;
  ppage.view = b.dataset.pview; renderPlayer();
});
// A player's name on the stats pages and in the leaders links here.
const playerHref = (name, team) => `?player=${encodeURIComponent(name)}&team=${encodeURIComponent(team)}`;
// Wrap a name in a link to his page, when we know the school and his name (not a bare "#12").
function plLink(name, team, inner){
  const n = playerName(name || '');
  if (!n || /^#/.test(n) || n === 'Team' || n === 'TEAM' || !team) return inner;
  return `<a class="tlink" href="${playerHref(n, team)}">${inner}</a>`;
}
/* ================================================================
   Bracketology (?bracket=4A): where the playoff bracket stands today,
   by the KSHSAA's own seeding rules for Classes 6A, 5A and 4A —
   the 16 schools in each half of the state are seeded 1-16 on:
     1. win-loss percentage, weeks 1-8
     2. head-to-head, when everyone tied has played everyone else
     3. average margin, no more than 13 points a game (1 in overtime)
     4. drawn by lot
   The higher seed hosts, and the East and West champions meet for the
   title. Week #9 pairs 1-16, 8-9, 4-13, 5-12, 2-15, 7-10, 3-14, 6-11.

   Classes 3A, 2A and 1A, and both 8-player divisions, play for district
   places, and the top four in each district go on. A district's order:
     1. win-loss percentage in district games
     2. head-to-head, when everyone tied has played everyone else
     3. average margin in district games, 21 a game (1 in overtime);
        with three or more tied and no one who beat them all, the best
        margin takes the first place and the rest start over
     4. drawn by lot
   3A-1A: each half is seeded 1-16 by place — the champions 1-4, the
   runners-up 5-8, thirds 9-12, fourths 13-16 — and within a place by
   the 4A-6A order; the same week 9 pairs, the higher seed hosts.
   8-player: no seeding, the manual's bracket goes straight from the
   district places (D5 #1 plays D6 #4 …), and the #1 and #2 teams host.
   6-player isn't here: the manual's bracket is the 2025 one, drawn
   for districts of other sizes than 2026's four districts of seven.
   ================================================================ */
const BRACKET_PAGE = PAGE_Q.has('bracket');
// The KSHSAA's east and west sections, 2026-27 (FootballDistrictAssignments_26-27), under this site's own names.
const SECTIONS = {
  '4A': {
    East:['Labette County', 'Bonner Springs', 'Chanute', 'Field Kindley', 'Eudora', 'Fort Scott', 'Independence', 'Schlagle',
      'KC Sumner', 'Lansing', 'Louisburg', 'St. Thomas Aquinas', 'Ottawa', 'Paola', 'Bishop Miege', 'Tonganoxie'],
    West:['Abilene', 'Arkansas City', 'Augusta', 'Buhler', 'El Dorado', 'Great Bend', 'McPherson', 'Mulvane', 'Rose Hill',
      'Rock Creek', 'Highland Park', 'Circle', 'Ulysses', 'Wamego', 'Wellington', 'Winfield']},
  '5A': {
    East:['Basehor-Linwood', 'De Soto', 'JC Harmon', 'Piper', 'Turner', 'Washington', 'Leavenworth', 'St. James Academy',
      'Blue Valley', 'Blue Valley North', 'Blue Valley Southwest', 'Pittsburg', 'Spring Hill', 'Shawnee Heights', 'Seaman', 'Topeka West'],
    West:['Andover', 'Andover Central', 'Emporia', 'Goddard', 'Eisenhower', 'Hays', 'Hutchinson', 'Liberal', 'Maize South', 'Newton',
      'Salina Central', 'Salina South', 'Valley Center', 'Bishop Carroll', 'Kapaun Mt. Carmel', 'Wichita West']},
  '6A': {
    East:['Gardner Edgerton', 'Wyandotte', 'Lawrence', 'Olathe East', 'Olathe North', 'Olathe Northwest', 'Olathe South', 'Olathe West',
      'BV Northwest', 'BV West', 'Shawnee Mission East', 'Shawnee Mission North', 'Shawnee Mission Northwest', 'Shawnee Mission South',
      'Shawnee Mission West', 'Mill Valley'],
    West:['Derby', 'Dodge City', 'Garden City', 'Campus', 'Junction City', 'Lawrence Free State', 'Maize', 'Manhattan', 'Topeka High',
      'Washburn Rural', 'Wichita East', 'Wichita Heights', 'Wichita North', 'Wichita Northwest', 'Wichita South', 'Wichita Southeast']}};
const BK_PAIRS = [[1, 16], [8, 9], [4, 13], [5, 12], [2, 15], [7, 10], [3, 14], [6, 11]];
// Classes 3A-1A and both 8-player divisions, district by district (FootballDistrictAssignments_26-27, this site's
// names). Districts 1-4 are the East, 5-8 the West.
const DISTRICTS = {
  '3A':[
    ["Columbus", "Frontenac", "Girard", "Iola", "Parsons"],
    ["Burlington", "Anderson County", "Prairie View", "Osawatomie", "Wellsville"],
    ["Baldwin", "Bishop Ward", "Perry-Lecompton", "Santa Fe Trail", "Hayden"],
    ["Atchison", "Hiawatha", "Holton", "Jefferson West", "Nemaha Central"],
    ["Chapman", "Clay Center", "Concordia", "Hesston", "Smoky Valley"],
    ["Andale", "Cheney", "Clearwater", "Wichita Collegiate", "Wichita Trinity"],
    ["Hoisington", "Larned", "Lyons", "Nickerson", "Pratt"],
    ["Colby", "Goodland", "Holcomb", "Hugoton", "Scott City"],
  ],
  '2A':[
    ["Baxter Springs", "Caney Valley", "Cherryvale", "Galena", "Riverton"],
    ["Fredonia", "Humboldt", "Neodesha", "Jayhawk-Linn", "Central Heights"],
    ["Osage City", "Oskaloosa", "West Franklin", "Maranatha", "Silver Lake"],
    ["Pleasant Ridge", "Horton", "Royal Valley", "Riverside", "Sabetha"],
    ["Council Grove", "Southeast of Saline", "Marysville", "Minneapolis", "Riley County"],
    ["Beloit", "Ellsworth", "Norton", "Phillipsburg", "Russell"],
    ["Douglass", "Garden Plain", "Halstead", "Haven", "Marion"],
    ["Chaparral", "Cimarron", "Kingman", "Southwestern Heights", "Lakin"],
  ],
  '1A':[
    ["Northeast-Arma", "Eureka", "Olpe", "St Mary's Colgan", "Uniontown"],
    ["Mission Valley", "Rossville", "St Marys", "Wabaunsee"],
    ["Maur Hill-Mount", "Atchison County", "Doniphan West", "McLouth", "Jefferson County North"],
    ["Valley Heights", "Centralia", "Jackson Heights", "Onaga", "Valley Falls"],
    ["Hillsboro", "Hutch Trinity", "Inman", "Moundridge", "Remington"],
    ["Republic County", "Thomas More Prep", "Plainville", "Sacred Heart", "Smith Center"],
    ["Belle Plaine", "Conway Springs", "Bluestem", "Sedgwick"],
    ["Ellinwood", "Medicine Lodge", "Sterling", "Syracuse"],
  ],
  '8M-I':[
    ["Southeast (Cherokee)", "Erie", "West Elk", "Oswego", "Yates Center"],
    ["Central Burden", "Cedar Vale-Dexter", "Oxford", "South Sumner", "Udall"],
    ["Northern Heights", "Chase County", "Lyndon", "Pleasanton", "Cair Paravel"],
    ["Canton-Galva", "Clifton-Clyde", "Herington", "Solomon", "Washington County"],
    ["Bennington", "Ell-Saline", "Lincoln", "Rock Hills", "WaKeeney-Trego"],
    ["Rawlins County", "Hill City", "Hoxie", "Oakley", "Decatur"],
    ["Central Plains", "Kiowa County", "South Central", "Spearville", "St John"],
    ["Elkhart", "Stanton County", "Wichita County", "South Gray", "Sublette"],
  ],
  '8M-II':[
    ["Colony-Crest", "Madison", "Marmaton Valley", "Flinthills", "Sedan", "St Paul"],
    ["Attica-Argonia", "Cunningham", "Hutch Central Christian", "Fairfield", "Norwich", "Pretty Prairie"],   // Wichita Independent isn't playing in 2026
    ["Burlingame", "Goessel", "Hartford", "Lebo", "Rural Vista", "Wakefield", "Waverly"],
    ["Axtell", "Frankfort", "Hanover", "Linn", "BV Randolph", "Troy"],
    ["Hodgeman County", "Kinsley", "Macksville", "Meade", "Minneola", "Skyline"],
    ["Ellis", "La Crosse", "Little River", "Stafford", "Sylvan-Lucas Unified", "Victoria"],
    ["St John's", "Lakeside", "Thunder Ridge", "Osborne", "Pike Valley", "Stockton"],
    ["Dighton", "Ness City", "Quinter", "Wallace County", "St Francis", "Greeley County"],
  ],
  // 6-player: four districts of seven, and all 28 go to the playoffs (Chuck, 2026-10-23; KSHSAA bracket 6442).
  // The district list spells Satanta "Santana".
  '6M':[
    ["Altoona-Midway", "Chetopa", "Southern Coffey County", "Centre", "Elyria Christian", "Marais des Cygnes Valley", "Peabody-Burns"],
    ["Chase", "Logan", "Otis-Bison", "Palco", "Western Plains", "Pawnee Heights", "Tescott"],
    ["Ashland", "Bucklin", "Deerfield", "Ingalls", "South Barber", "Moscow", "Satanta"],
    ["Northern Valley", "Cheylin", "Brewster", "Wheatland-Grinnell", "Golden Plains", "Weskan", "Winona-Triplains"],
  ],
};
const BK_CLASSES = ['6A', '5A', '4A', '3A', '2A', '1A', '8M-I', '8M-II', '6M'];
const bkTab = c => c === '8M-I' ? '8-Man I' : c === '8M-II' ? '8-Man II' : c === '6M' ? '6-Man' : `Class ${c}`;
const bkLabel = c => c === '8M-I' ? '8-Man Division I' : c === '8M-II' ? '8-Man Division II' : c === '6M' ? '6-Man' : `Class ${c}`;
// How many from each district go on: four, except 6-player, where all seven do.
const bkCut = c => c === '6M' ? 7 : 4;
// 8-player week 9, from the manual's bracket: [district, place] against [district, place].
const BK_8M = {
  East:[[[1, 1], [2, 4]], [[4, 2], [3, 3]], [[2, 1], [1, 4]], [[3, 2], [4, 3]], [[3, 1], [4, 4]], [[2, 2], [1, 3]], [[4, 1], [3, 4]], [[1, 2], [2, 3]]],
  West:[[[5, 1], [6, 4]], [[8, 2], [7, 3]], [[6, 1], [5, 4]], [[7, 2], [8, 3]], [[7, 1], [8, 4]], [[6, 2], [5, 3]], [[8, 1], [7, 4]], [[5, 2], [6, 3]]]};
// 6-player week 9, KSHSAA's 2026 bracket (6442): each district champion has a bye (null). Districts 1-2 are the
// East, 3-4 the West; the KSHSAA draws the West on top.
const BK_6M = {
  East:[[[1, 1], null], [[2, 4], [1, 5]], [[2, 2], [1, 7]], [[1, 3], [2, 6]], [[2, 1], null], [[1, 4], [2, 5]], [[1, 2], [2, 7]], [[2, 3], [1, 6]]],
  West:[[[3, 1], null], [[4, 4], [3, 5]], [[4, 2], [3, 7]], [[3, 3], [4, 6]], [[4, 1], null], [[3, 4], [4, 5]], [[3, 2], [4, 7]], [[4, 3], [3, 6]]]};
const bk = {cls:'4A'};

async function startBracket(){
  ui.viewer = true; ui.bracket = true; document.body.classList.add('viewer', 'bpage');
  $('#board').hidden = false;
  const want = String(PAGE_Q.get('bracket') || '4A').toUpperCase();
  if (SECTIONS[want] || DISTRICTS[want]) bk.cls = want;
  loadLogos();
  renderBracket();
  // On the site itself the address becomes the brackets' link card (po/?c=<class>), so the link people copy shows
  // the card and still opens this class. The base keeps the page's own links pointing at the site.
  if (location.hostname === 'football.pressrowlive.com' && !location.pathname.startsWith('/po/')){
    if (!document.querySelector('base')){ const b = document.createElement('base'); b.href = '/'; document.head.prepend(b); }
    history.replaceState(null, '', `/po/?c=${encodeURIComponent(bk.cls)}`);
  }
  // The admin's own devices sign in here too, to settle coin flips.
  let admin = false; try { admin = localStorage.getItem('pressbox.admin') === '1'; } catch (e) {}
  try {
    const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-`;
    const [appM, fsM, authM] = await Promise.all(['app', 'firestore', ...(admin ? ['auth'] : [])].map(m => import(base + m + '.js')));
    const app = appM.initializeApp(firebaseConfig);
    if (authM) authM.onAuthStateChanged(await authFor(authM, app), u => { ui.admin = !!u && u.uid === ADMIN_UID; renderBracket(); });
    const fsdb = fsM.getFirestore(app);
    scoresReady({fsM, fsdb});
    watchFlips({fsM, fsdb});
  } catch (e) { flips.ready = true; allGames.err = 'Can’t reach the games. Check your connection and reload.'; renderBracket(); }
}

/* ---------- coin flips, as the KSHSAA calls them ----------
   The admin taps the team that won each flip on the bracketology page (Chuck, 2026-10-23: "a button as admin").
   One shared list, like the team records: only the admin's account writes it, anyone reads it. Each tie is
   "<season>|<class>|<schools in it>" and holds the schools in the order the flips put them (the winner first;
   in a three-way, the next one tapped is second, and so on). */
const FLIPS_DOC = 'bracket-flips';
// The bracket waits for the flips (Chuck, 2026-11-02): drawn before them, a settled tie showed as a coin flip for
// a second. Five seconds at most, so a slow connection still gets the bracket.
const flips = {map:{}, api:null, ready:false};
const flipsReady = () => { if (!flips.ready){ flips.ready = true; renderBracket(); } };
function watchFlips(api){
  flips.api = api;
  const {fsM, fsdb} = api;
  setTimeout(flipsReady, 5000);
  fsM.onSnapshot(fsM.doc(fsdb, 'pressbox', FLIPS_DOC), snap => {
    const d = snap.exists() ? snap.data() : null;
    let map = {}; if (d && d.owner === ADMIN_UID && !d.deleted){ try { map = JSON.parse(d.json).flips || {}; } catch (e) {} }
    flips.map = map; flips.ready = true; renderBracket();
  }, flipsReady);
}
// A bracket's outline while it loads: the real bracket with every box empty, never table rows (Chuck, 2026-11-04).
function skelBracket(){
  const none = Array(16).fill(null);
  return `<section class="bcard ccard" aria-busy="true">${bkFullHtml(none, none)}</section>`;
}
const flipKey = group => `${BK_WEEK8_END.slice(0, 4)}|${bk.cls}|${group.map(t => canonSchool(t.name)).sort().join(',')}`;
// The order the flips gave for a tie among `group`, from a settled tie that takes them all in (a three-way flip
// covers the two-way tie left after it). Null when none has been settled.
function flipOrder(group){
  const want = group.map(t => canonSchool(t.name)), pre = `${BK_WEEK8_END.slice(0, 4)}|${bk.cls}|`;
  for (const [k, order] of Object.entries(flips.map)){
    if (!k.startsWith(pre)) continue;
    const names = k.slice(pre.length).split(',');
    if (want.every(n => names.includes(n)) && order.some(n => want.includes(n))) return {key:k, order};
  }
  return null;
}
async function saveFlips(map){
  if (!ui.admin || !flips.api) return toast('Sign in on the Game Tracker to settle a coin flip');
  flips.map = map; renderBracket();
  const {fsM, fsdb} = flips.api;
  try {
    await putDoc(fsM, fsM.doc(fsdb, 'pressbox', FLIPS_DOC), {owner:ADMIN_UID, updated:Date.now(), public:true, kind:'flips',
      title:'Coin flips', json:JSON.stringify({flips:map})});
  } catch (e) { toast('Couldn’t save that. Sign in on the Game Tracker, then try again.'); }
}
document.addEventListener('click', e => {
  if (!ui.bracket || !ui.admin || !e.target.closest) return;
  const b = e.target.closest('[data-flip-key]'); if (!b) return;
  e.preventDefault();
  const k = b.dataset.flipKey, map = Object.assign({}, flips.map);
  if (b.dataset.flipWin){
    const order = (map[k] || []).filter(n => n !== b.dataset.flipWin);
    map[k] = order.concat(b.dataset.flipWin);
    toast(`${b.dataset.flipName} won the flip`);
  } else { delete map[k]; toast('Coin flip cleared'); }
  saveFlips(map);
});

// One school's season so far: record, and the average margin the KSHSAA counts (13 a game, 1 in overtime).
function bkTeam(name){
  const t = {name, w:0, l:0, t:0, gp:0, marg:0, beat:new Set(), lost:new Set(), games:[], left:[]};
  schoolRows(name).forEach(({x, side, opp}) => {
    // Seeding is weeks 1-8 only: a playoff game, once it's final, changes nobody's record or margin here.
    if (gameDay(x) > fromYmd(BK_WEEK8_END)) return;
    const f = finalOf(x);
    // Not played yet (or no final on file): one of the games that can still move it, through week 8. Once week 8 is
    // over, a game with no score is the manual's "no game played" (Ellinwood at Southwestern Heights, 9/4) and holds
    // nothing up.
    if (!f.fin || !f.score){ if (gameDay(x) <= fromYmd(BK_WEEK8_END) && Date.now() < fromYmd(BK_WEEK8_END).getTime() + 864e5) t.left.push({opp:x.teams[opp].name, key:`${ymd(gameDay(x))}|${[canonSchool(name), canonSchool(x.teams[opp].name)].sort().join('|')}`}); return; }
    const mine = +f.score[side], theirs = +f.score[opp], other = x.teams[opp].name;
    // A forfeit counts the most the margin allows, +13 or -13 (manual, forfeiture policy 3) — not the 1-0 or 2-0 on
    // the scoreboard. Baldwin's forfeit win over Bishop Ward is what puts them ahead of Burlington in 3A.
    const ff = /forfeit/i.test(f.status || '') || (Math.min(mine, theirs) === 0 && Math.max(mine, theirs) <= 2);
    const ot = !ff && (f.q || 0) > 4, cap = ot ? 1 : 13;
    const d = ff ? Math.sign(mine - theirs) * cap : Math.max(-cap, Math.min(cap, mine - theirs));
    t.gp++; t.marg += d; t.games.push({opp:other, mine, theirs, ot, ff});
    if (mine > theirs){ t.w++; t.beat.add(canonSchool(other)); }
    else if (mine < theirs){ t.l++; t.lost.add(canonSchool(other)); }
    else t.t++;
  });
  t.pct = t.gp ? (t.w + t.t / 2) / t.gp : 0;
  t.avg = t.gp ? t.marg / t.gp : 0;
  return t;
}

// Teams in the 4A-6A order: season percentage, head-to-head, 13-point margin.
// A tie nothing in the manual can break once the games are done goes to the KSHSAA's coin flip (Chuck,
// 2026-10-23): every team in it is marked, and its line in the bracket carries all of them ("AND / KMC").
// Only once each of them has played its last game: an exact tie with games left is just where things stand.
const bkSame = (a, b) => Math.abs(a - b) < 1e-9;
function bkLot(group, left){
  if (group.length < 2 || group.some(t => left(t).length)) return false;
  // A flip that leads into another tie (three level, the flip picks one, the other two are level again) is one
  // flip as far as the bracket goes: any of them can end up on any of those lines, so the groups join.
  const all = new Set(group); group.forEach(t => (t.lotWith || []).forEach(x => all.add(x)));
  const joined = [...all];
  joined.forEach(t => Object.assign(t, {lotWith:joined}));
  return true;
}
function bkOrder(teams){
  const byPct = {};
  teams.forEach(t => { (byPct[t.pct.toFixed(4)] = byPct[t.pct.toFixed(4)] || []).push(t); });
  const out = [];
  Object.keys(byPct).sort((a, b) => b - a).forEach(k => {
    const tied = byPct[k];
    if (tied.length === 1) return out.push(Object.assign(tied[0], {how:''}));
    out.push(...bkSettle(tied, {beat:'beat', lost:'lost', marg:t => t.avg, mhow:'13-point margin', left:t => t.left}));
  });
  return out;
}
// Teams level on percentage, sorted one place at a time the KSHSAA's way (Chuck, 2026-10-23: "follow the procedure";
// 2026-10-24, after the KSHSAA's own call: "WE WERE RIGHT. OSWATOMIE IS IN" — the manual's "begin again"):
//   1. everyone still level has played everyone else: the one with the most wins over the others takes the place;
//   2. otherwise the margin (13-point here, 21-point in a district): the best one takes it;
//   3. teams still level on the margin that have played each other: head-to-head among just them;
//   4. a coin flip.
// Whoever is left starts again at 1. So two teams that played are settled by that game (Hutchinson beat Maize South);
// two that didn't, level on the margin, flip (Andover, Kapaun); three level on everything flip for the top, and the
// other two go back to head-to-head, then the margin, then another flip. A flip with games still to play is only
// where things stand, so it reads as the margin until every one of them is done.
// Ties Chuck sends straight to the coin flip, head-to-head or not: "<season>|<class>|<schools>" (2026-10-23:
// "undo the head to head with maize south" — back to a coin flip).
const BK_FLIP_ONLY = new Set(['2026|5A|hutchinson,maize-south']);
function bkSettle(group, o){
  const k = t => canonSchool(t.name), out = [];
  const flipOnly = g => BK_FLIP_ONLY.has(`${BK_WEEK8_END.slice(0, 4)}|${bk.cls}|${g.map(k).sort().join(',')}`);
  const played = g => !flipOnly(g) && g.every(a => g.every(b => a === b || a[o.beat].has(k(b)) || a[o.lost].has(k(b))));
  const wins = (t, g) => g.filter(x => x !== t && t[o.beat].has(k(x))).length;
  const best = (g, f) => { const m = Math.max(...g.map(f)); return g.filter(t => bkSame(f(t), m)); };
  let rest = group.slice(), how = '';
  while (rest.length > 1){
    let pick = null;
    if (played(rest)){ const top = best(rest, t => wins(t, rest)); if (top.length === 1){ pick = top[0]; how = 'head-to-head'; } }
    if (!pick){
      const top = best(rest, o.marg);
      if (top.length === 1){ pick = top[0]; how = o.mhow; }
      else if (played(top)){ const t2 = best(top, t => wins(t, top)); if (t2.length === 1){ pick = t2[0]; how = 'head-to-head'; } }
      if (!pick){
        const done = !top.some(t => o.left(t).length), f = done ? flipOrder(top) : null;
        const won = f && top.filter(t => f.order.includes(k(t))).sort((a, b) => f.order.indexOf(k(a)) - f.order.indexOf(k(b)))[0];
        if (won){ pick = Object.assign(won, {flipKey:f.key}); how = 'coin flip'; }
        else {
          bkLot(top, o.left);
          // Not flipped yet: the line carries them all; the projection goes on to the season's record and margin.
          pick = top.slice().sort((a, b) => b.pct - a.pct || b.avg - a.avg || a.name.localeCompare(b.name))[0];
          how = done ? 'coin flip' : o.proj || o.mhow;
        }
      }
    }
    out.push(Object.assign(pick, {how})); rest = rest.filter(t => t !== pick);
  }
  return out.concat(rest.map(t => Object.assign(t, {how})));
}
// The last day of week 8: games after it don't count toward seeding (the manual's weeks 1-8).
const BK_WEEK8_END = '2026-10-24';
// Locked (Chuck, 2026-10-22): a team that stays exactly where it is whatever happens in the games still to play.
// val(t, w, l) is the number it's ranked by after w more wins and l more losses; games(t) the games that can change
// it; B names its head-to-head sets ('beat'/'lost', or 'dbeat'/'dlost' in a district). Teams whose best and worst
// can't reach this one's are always above or below it. The rest, and every game any of them has left, are played
// out every way: locked means each finishes on the same side of it every time. Level on percentage is settled by
// head-to-head when all the tied teams have played each other and it puts them in a clear order; otherwise it
// goes to a margin nobody can know yet, and the team isn't locked.
function bkLocks(teams, val, games, B = ['beat', 'lost']){
  const out = new Set(), key = t => canonSchool(t.name);
  const lo = t => val(t, 0, games(t).length), hi = t => val(t, games(t).length, 0);
  teams.forEach(x => {
    const near = teams.filter(y => y !== x && !(lo(y) > hi(x) || hi(y) < lo(x)));
    if (!near.length) return out.add(key(x));
    // Its record final, and every record it could be level with too: nothing left to play can move it (Chuck,
    // 2026-10-23: "all teams should be bold if their record is finalized"). A tie still to be broken is broken by
    // what's already happened — head-to-head, the margin, or the KSHSAA's coin flip.
    if (!games(x).length && near.every(y => !games(y).length)) return out.add(key(x));
    const who = [x, ...near], gm = new Map();
    who.forEach(t => games(t).forEach(g => gm.set(g.key, g)));
    const list = [...gm.keys()];
    if (list.length > 14) return;          // too many to play out: leave it unmarked
    const side = new Map();
    for (let m = 0; m < 1 << list.length; m++){
      // Bit i set: the first school in game i's key wins it, otherwise the second.
      const won = new Map(list.map((k, i) => { const p = k.split('|'); return [k, m >> i & 1 ? p[1] : p[2]]; }));
      const v = new Map(who.map(t => { const mine = games(t), w = mine.filter(g => won.get(g.key) === key(t)).length;
        return [t, val(t, w, mine.length - w).toFixed(6)]; }));
      const beats = (a, b) => a[B[0]].has(key(b)) || list.some(k => won.get(k) === key(a) && k.split('|').includes(key(b)));
      const tied = who.filter(t => v.get(t) === v.get(x));
      const clear = tied.every(a => tied.every(b => a === b || beats(a, b) || beats(b, a)));
      const h2h = t => tied.filter(o => o !== t && beats(t, o)).length;
      for (const y of near){
        let d;
        if (v.get(y) !== v.get(x)) d = Math.sign(v.get(y) - v.get(x));
        else { if (!clear || h2h(y) === h2h(x)) return; d = Math.sign(h2h(y) - h2h(x)); }
        if (!side.has(y)) side.set(y, d); else if (side.get(y) !== d) return;
      }
    }
    out.add(key(x));
  });
  return out;
}
// Out (Chuck, 2026-10-22): a district team that can't finish in the top `cut` (four go to the playoffs) however the
// games left go. Played out the same way as bkLocks: in every outcome at least `cut` teams finish ahead of it, a tie
// counting as ahead only when head-to-head puts them in front for certain — a tie that goes to margin could go its way.
function bkOut(teams, val, games, B, cut = 4){
  const out = new Set(), key = t => canonSchool(t.name);
  const lo = t => val(t, 0, games(t).length), hi = t => val(t, games(t).length, 0);
  teams.forEach(x => {
    const above = teams.filter(y => y !== x && lo(y) > hi(x)).length;
    if (above >= cut) return out.add(key(x));
    const near = teams.filter(y => y !== x && !(lo(y) > hi(x) || hi(y) < lo(x)));
    if (above + near.length < cut) return;
    const who = [x, ...near], gm = new Map();
    who.forEach(t => games(t).forEach(g => gm.set(g.key, g)));
    const list = [...gm.keys()];
    if (list.length > 14) return;
    for (let m = 0; m < 1 << list.length; m++){
      const won = new Map(list.map((k, i) => { const p = k.split('|'); return [k, m >> i & 1 ? p[1] : p[2]]; }));
      const v = new Map(who.map(t => { const mine = games(t), w = mine.filter(g => won.get(g.key) === key(t)).length;
        return [t, val(t, w, mine.length - w).toFixed(6)]; }));
      const beats = (a, b) => a[B[0]].has(key(b)) || list.some(k => won.get(k) === key(a) && k.split('|').includes(key(b)));
      const tied = who.filter(t => v.get(t) === v.get(x));
      const clear = tied.every(a => tied.every(b => a === b || beats(a, b) || beats(b, a)));
      const h2h = t => tied.filter(o => o !== t && beats(t, o)).length;
      const ahead = near.filter(y => v.get(y) !== v.get(x) ? +v.get(y) > +v.get(x) : clear && h2h(y) > h2h(x)).length;
      if (above + ahead < cut) return;      // this way it gets in
    }
    out.add(key(x));
  });
  return out;
}
// Season percentage after more results, and the district's (no district games yet is .500, as bkDistrict has it).
const bkPctAfter = (t, w, l) => { const n = t.gp + w + l; return n ? (t.w + w + t.t / 2) / n : 0; };
const bkDpctAfter = (t, w, l) => { const n = t.dgp + w + l; return n ? (t.dw + w + t.dt / 2) / n : .5; };
// The KSHSAA's own seeds, once a bracket is out: they stand over ours (Chuck, 2026-10-24: "we messed up in 5A fix it" —
// KSHSAA had Salina Central-Goddard 40-30, not 34-20, then fixed it: Andover Central 10, Goddard 11).
const BK_OFFICIAL = [
  'Andover, Kapaun Mt. Carmel, Hays, Bishop Carroll, Salina South, Eisenhower, Salina Central, Emporia, Hutchinson, Andover Central, Goddard, Maize South, Liberal, Valley Center, Newton, Wichita West',
  'Frontenac, Wellsville, Jefferson West, Hayden, Baldwin, Burlington, Nemaha Central, Columbus, Iola, Perry-Lecompton, Holton, Anderson County, Girard, Santa Fe Trail, Atchison, Osawatomie',
  'Andale, Holcomb, Hesston, Hoisington, Chapman, Hugoton, Wichita Collegiate, Pratt, Cheney, Goodland, Lyons, Concordia, Clay Center, Scott City, Wichita Trinity, Larned',
  // 5A East and 6A from the KSHSAA's posted brackets (2026-10-30): Blue Valley and Washington tie all the way down, and
  // with no official order here a tie could fall the other way and show playoff games nobody is playing.
  'De Soto, Spring Hill, Basehor-Linwood, Washington, Blue Valley, Piper, Seaman, St. James Academy, JC Harmon, Blue Valley North, Pittsburg, Leavenworth, Blue Valley Southwest, Shawnee Heights, Turner, Topeka West',
  'Mill Valley, Gardner Edgerton, Olathe Northwest, Lawrence, Olathe North, Olathe West, Shawnee Mission Northwest, Olathe South, Shawnee Mission North, BV Northwest, Shawnee Mission East, Wyandotte, Shawnee Mission South, BV West, Olathe East, Shawnee Mission West',
  'Derby, Maize, Manhattan, Wichita Northwest, Wichita Southeast, Garden City, Junction City, Lawrence Free State, Dodge City, Washburn Rural, Wichita East, Wichita Heights, Wichita South, Topeka High, Campus, Wichita North',
  // 4A, 2A and 1A too: outside the bracket page the coin flips aren't loaded, so a tie settled by one (Silver Lake and
  // Caney Valley) fell the other way on the scoreboards.
  'Bishop Miege, Louisburg, KC Sumner, Fort Scott, Eudora, Independence, Tonganoxie, Paola, St. Thomas Aquinas, Labette County, Ottawa, Chanute, Lansing, Schlagle, Bonner Springs, Field Kindley',
  'McPherson, Wamego, Buhler, Wellington, Ulysses, Great Bend, Rock Creek, Augusta, Rose Hill, Highland Park, Mulvane, Winfield, Arkansas City, Circle, Abilene, El Dorado',
  'Silver Lake, Caney Valley, Sabetha, Neodesha, Riverside, Osage City, Baxter Springs, Humboldt, Central Heights, Royal Valley, Riverton, Oskaloosa, Pleasant Ridge, Cherryvale, Jayhawk-Linn, West Franklin',
  'Chaparral, Beloit, Marysville, Garden Plain, Haven, Kingman, Riley County, Norton, Council Grove, Halstead, Phillipsburg, Cimarron, Douglass, Southeast of Saline, Southwestern Heights, Russell',
  "Jefferson County North, Rossville, Olpe, Centralia, McLouth, Valley Heights, St. Mary's Colgan, St. Marys, Onaga, Maur Hill-Mount, Wabaunsee, Uniontown, Jackson Heights, Northeast, Atchison County, Mission Valley",
  'Sterling, Thomas More Prep, Inman, Conway Springs, Smith Center, Hillsboro, Medicine Lodge, Belle Plaine, Moundridge, Plainville, Ellinwood, Sedgwick, Remington, Sacred Heart, Bluestem, Syracuse',
];
// Teams in the KSHSAA's order when one of their brackets covers them all; otherwise as they came.
function bkOfficial(teams){
  const ks = teams.map(t => canonSchool(t.name));
  // Read here, not when the page starts: school aliases load later, and St. James and Harmon go by them.
  const o = BK_OFFICIAL.map(l => l.split(', ').map(canonSchool)).find(l => l.every(k => ks.includes(k)));
  return o ? o.map(k => Object.assign(teams[ks.indexOf(k)], {lock:true})) : null;
}
// Seeds 1-16 in one section, by the manual's criteria in order.
function bkSeed(names){
  let all = bkOrder(names.map(bkTeam)), locks = bkLocks(all, bkPctAfter, t => t.left);
  const ks = bkOfficial(all); if (ks){ all = ks; ks.forEach(t => { if (t.lock) locks.add(canonSchool(t.name)); }); }
  return all.slice(0, 16).map((t, i) => Object.assign(t, {seed:i + 1, lock:locks.has(canonSchool(t.name))}));
}

// The regular season's final district standings, locked in place (Chuck, 2026-11-04: "you can lock their regular
// season standings/districts in place"), as the site had them when the season ended. A district in this list is read
// in this order whatever is entered for weeks 1-8 later, every place bold and everyone past the cut out.
// Corrected 2026-11-06 from the playoff games actually played: 8-Man II D4 had Linn 4th (at Lebo in week 9), not
// Frankfort; 6-Man D3 had Bucklin 5th and Deerfield 6th (Bucklin at Golden Plains, Deerfield at Cheylin).
const BK_DLOCK = {
  '3A':[
    ["Frontenac", "Columbus", "Iola", "Girard", "Parsons"],
    ["Wellsville", "Burlington", "Anderson County", "Osawatomie", "Prairie View"],
    ["Hayden", "Baldwin", "Perry-Lecompton", "Santa Fe Trail", "Bishop Ward"],
    ["Jefferson West", "Nemaha Central", "Holton", "Atchison", "Hiawatha"],
    ["Hesston", "Chapman", "Concordia", "Clay Center", "Smoky Valley"],
    ["Andale", "Wichita Collegiate", "Cheney", "Wichita Trinity", "Clearwater"],
    ["Hoisington", "Pratt", "Lyons", "Larned", "Nickerson"],
    ["Holcomb", "Hugoton", "Goodland", "Scott City", "Colby"]],
  '2A':[
    ["Caney Valley", "Baxter Springs", "Riverton", "Cherryvale", "Galena"],
    ["Neodesha", "Humboldt", "Central Heights", "Jayhawk-Linn", "Fredonia"],
    ["Silver Lake", "Osage City", "Oskaloosa", "West Franklin", "Maranatha"],
    ["Sabetha", "Riverside", "Royal Valley", "Pleasant Ridge", "Horton"],
    ["Marysville", "Riley County", "Council Grove", "Southeast of Saline", "Minneapolis"],
    ["Beloit", "Norton", "Phillipsburg", "Russell", "Ellsworth"],
    ["Garden Plain", "Haven", "Halstead", "Douglass", "Marion"],
    ["Chaparral", "Kingman", "Cimarron", "Southwestern Heights", "Lakin"]],
  '1A':[
    ["Olpe", "St Mary's Colgan", "Uniontown", "Northeast-Arma", "Eureka"],
    ["Rossville", "St Marys", "Wabaunsee", "Mission Valley"],
    ["Jefferson County North", "McLouth", "Maur Hill-Mount", "Atchison County", "Doniphan West"],
    ["Centralia", "Valley Heights", "Onaga", "Jackson Heights", "Valley Falls"],
    ["Inman", "Hillsboro", "Moundridge", "Remington", "Hutch Trinity"],
    ["Thomas More Prep", "Smith Center", "Plainville", "Sacred Heart", "Republic County"],
    ["Conway Springs", "Belle Plaine", "Sedgwick", "Bluestem"],
    ["Sterling", "Medicine Lodge", "Ellinwood", "Syracuse"]],
  '8M-I':[
    ["Oswego", "Yates Center", "Erie", "Southeast (Cherokee)", "West Elk"],
    ["Oxford", "South Sumner", "Central Burden", "Cedar Vale-Dexter", "Udall"],
    ["Chase County", "Lyndon", "Cair Paravel", "Pleasanton", "Northern Heights"],
    ["Clifton-Clyde", "Washington County", "Canton-Galva", "Solomon", "Herington"],
    ["Lincoln", "Ell-Saline", "WaKeeney-Trego", "Bennington", "Rock Hills"],
    ["Hoxie", "Hill City", "Decatur", "Rawlins County", "Oakley"],
    ["South Central", "Kiowa County", "Central Plains", "Spearville", "St John"],
    ["Wichita County", "Stanton County", "Elkhart", "South Gray", "Sublette"]],
  '8M-II':[
    ["Marmaton Valley", "Flinthills", "Madison", "Sedan", "Colony-Crest", "St Paul"],
    ["Cunningham", "Hutch Central Christian", "Attica-Argonia", "Norwich", "Pretty Prairie", "Fairfield"],
    ["Lebo", "Waverly", "Wakefield", "Hartford", "Goessel", "Rural Vista", "Burlingame"],
    ["Axtell", "Hanover", "Troy", "Linn", "Frankfort", "BV Randolph"],
    ["Hodgeman County", "Kinsley", "Meade", "Minneola", "Skyline", "Macksville"],
    ["Sylvan-Lucas Unified", "Little River", "Victoria", "Ellis", "Stafford", "La Crosse"],
    ["Osborne", "Thunder Ridge", "St John's", "Lakeside", "Pike Valley", "Stockton"],
    ["Quinter", "Wallace County", "Dighton", "Ness City", "St Francis", "Greeley County"]],
  '6M':[
    ["Peabody-Burns", "Centre", "Marais des Cygnes Valley", "Chetopa", "Elyria Christian", "Southern Coffey County", "Altoona-Midway"],
    ["Tescott", "Otis-Bison", "Logan", "Palco", "Pawnee Heights", "Chase", "Western Plains"],
    ["Ingalls", "South Barber", "Ashland", "Satanta", "Bucklin", "Deerfield", "Moscow"],
    ["Weskan", "Wheatland-Grinnell", "Cheylin", "Golden Plains", "Northern Valley", "Winona-Triplains", "Brewster"]]
};
// One district in place order (the criteria at the top). No district games yet reads as .500, as the league
// tables do. Past the margin the KSHSAA draws lots; before district play has settled much that's nearly everyone,
// so the projection goes on to the season's record and margin.
function bkDistrict(names, cut = 4){
  const inD = new Set(names.map(canonSchool));
  const teams = names.map(n => {
    const t = Object.assign(bkTeam(n), {dw:0, dl:0, dt:0, dgp:0, dmarg:0, dbeat:new Set(), dlost:new Set()});
    t.games.forEach(g => {
      const k = canonSchool(g.opp); if (!inD.has(k)) return;
      const cap = g.ot ? 1 : 21;
      t.dgp++; t.dmarg += g.ff ? Math.sign(g.mine - g.theirs) * cap : Math.max(-cap, Math.min(cap, g.mine - g.theirs));
      if (g.mine > g.theirs){ t.dw++; t.dbeat.add(k); } else if (g.mine < g.theirs){ t.dl++; t.dlost.add(k); } else t.dt++;
    });
    t.dpct = t.dgp ? (t.dw + t.dt / 2) / t.dgp : .5;
    t.dleft = t.left.filter(g => inD.has(canonSchool(g.opp)));   // district games still to play
    t.davg = t.dgp ? t.dmarg / t.dgp : 0;
    return t;
  });
  // The same procedure as the 4A-6A seeds (bkSettle), on district games and the 21-point margin.
  const settle = tied => bkSettle(tied, {beat:'dbeat', lost:'dlost', marg:t => t.davg, mhow:'21-point margin', proj:'season record', left:t => t.dleft})
    .map(t => Object.assign(t, {dhow:t.how}));
  const byPct = {};
  teams.forEach(t => { (byPct[t.dpct.toFixed(4)] = byPct[t.dpct.toFixed(4)] || []).push(t); });
  const out = [];
  Object.keys(byPct).sort((a, b) => b - a).forEach(p => {
    const g = byPct[p];
    if (g.length === 1) out.push(Object.assign(g[0], {dhow:''})); else out.push(...settle(g));
  });
  const locks = bkLocks(out, bkDpctAfter, t => t.dleft, ['dbeat', 'dlost']), gone = bkOut(out, bkDpctAfter, t => t.dleft, ['dbeat', 'dlost'], cut);
  // Every district game played: below the cut is out, unless a coin flip still to come could lift it over the line.
  if (out.every(t => !t.dleft.length)) out.forEach((t, i) => {
    const flipIn = t.lotWith && t.lotWith.some(x => out.indexOf(x) < cut);
    if (i >= cut && !flipIn) gone.add(canonSchool(t.name));
  });
  const fixed = (BK_DLOCK[bk.cls] || []).map(l => l.map(canonSchool)).find(l => l.length === out.length && out.every(t => l.includes(canonSchool(t.name))));
  if (fixed){
    out.sort((a, b) => fixed.indexOf(canonSchool(a.name)) - fixed.indexOf(canonSchool(b.name)));
    return out.map((t, i) => Object.assign(t, {place:i + 1, placeLock:true, elim:i >= cut, lotWith:null}));
  }
  return out.map((t, i) => Object.assign(t, {place:i + 1, placeLock:locks.has(canonSchool(t.name)), elim:gone.has(canonSchool(t.name))},
    t.lotWith ? {dhow:'coin flip'} : {}));
}
// 3A-1A: a half's four districts, already in place order, seeded 1-16 — a place at a time, by the 4A-6A order.
function bkDistrictSeeds(dists){
  const seeds = [];
  for (let p = 1; p <= 4; p++){
    // A seed is locked once every district's team at this place is, and the order among them can't change.
    const tier = dists.map(d => d[p - 1]).filter(Boolean);
    const locks = tier.length === dists.length && tier.every(t => t.placeLock) ? bkLocks(tier, bkPctAfter, t => t.left) : new Set();
    bkOrder(tier).forEach(t => seeds.push(Object.assign(t, {lock:locks.has(canonSchool(t.name))})));
  }
  // No district split: the 2026 3A bracket kept the straight order (5 Chapman v 12 Concordia, 8 Columbus v 9 Iola are
  // district rematches in week 9), though the manual's playoff information point 4 reads otherwise.
  return (bkOfficial(seeds) || seeds).map((t, i) => Object.assign(t, {seed:i + 1}));
}

// The admin can take back a settled flip from the standings (a tap on the wrong team).
const bkUndo = t => ui.admin && t.flipKey ? ` <button type="button" class="bk-undo" data-flip-key="${esc(t.flipKey)}">Undo</button>` : '';
// A district place shown short (Chuck, 2026-11-13: "Just have it D8-1"); the tag itself stays "D8 #1".
const bkTagTxt = tag => String(tag).replace(' #', '-');
const bkRec = t => `${t.w}-${t.l}${t.t ? `-${t.t}` : ''}`;
// The record now, playoff games and all: what a team's line in the bracket shows. The seeding tables keep bkRec.
// Regional on, a team's line shows the Overall record from its team page (Chuck, 2026-11-04); Week 9 keeps the
// regular-season record it was seeded on.
const bkRecNow = t => (shownRecord(t.name) || {}).rec || bkRec(t);
const bkMark = name => markFor({name, abbr:shortName(name), color:'#4A4B4D'}, 22);
// One team inside a bracket game. A seed with no games on file says so instead of pretending to a record.
function bkTeamRow(t, win){
  if (!t) return `<div class="bk-row empty"><span class="bk-seed"></span><span class="bk-nm">—</span></div>`;
  return `<div class="bk-row${win ? ' win' : ''}"><span class="bk-seed">${t.seed}</span>${bkMark(t.name)}
    <a class="bk-nm" href="?team=${encodeURIComponent(t.name)}" title="${esc(t.name)}">${esc(t.name)}</a>
    <span class="bk-rec">${t.gp ? esc(bkRec(t)) : '<i>no games</i>'}</span></div>`;
}
const bkGame = (a, b) => {
  const win = !a ? null : !b ? a : (a.seed <= b.seed ? a : b);   // the projection: the higher seed moves on
  return {a, b, win, html:`<div class="bk-game">${bkTeamRow(a, win === a)}${bkTeamRow(b, win === b)}</div>`};
};

// LOOK 2: the bracket. Each team its own pill, the pair joined by a connector into the next round.
function bkPill(t, r = 0){
  if (!t) return `<div class="bkp empty"><span class="bk-nm">—</span></div>`;
  // Going to a coin flip: this line belongs to any of them, so it carries them all.
  if (t.lotWith){
    const L = t.lotWith, recs = [...new Set(L.map(bkRec))];
    return `<div class="bkp lot" title="${esc(L.map(x => x.name).join(' or ') + ': KSHSAA coin flip')}"><span class="bk-seed${t.tag ? ' tag' : ''}">${t.tag ? bkTagTxt(t.tag) : t.seed}</span>${L.map(x => bkMark(x.name)).join('')}
      <span class="bk-nm">${L.map(x => ui.admin
        ? `<button type="button" class="bk-flipbtn" data-flip-key="${esc(flipKey(L))}" data-flip-win="${esc(canonSchool(x.name))}" data-flip-name="${esc(x.name)}" title="${esc(x.name)} won the flip">${esc(listAbbr(x.name) || shortName(x.name))}</button>`
        : esc(listAbbr(x.name) || shortName(x.name))).join(' / ')}</span>
      <span class="bk-rec">${recs.length === 1 ? esc(recs[0]) : ''}</span></div>`;
  }
  return `<div class="bkp"><span class="bk-seed${t.tag ? ' tag' : ''}">${t.tag ? bkTagTxt(t.tag) : t.seed}</span>${bkMark(t.name)}
    <a class="bk-nm${t.lock ? ' locked' : ''}" href="?team=${encodeURIComponent(t.name)}">${esc(t.name)}</a>
    <span class="bk-rec">${r ? esc(bkRecNow(t)) : t.gp ? esc(bkRec(t)) : '<i>no games</i>'}</span></div>`;
}
// A matchup opens its game, not the teams (Chuck, 2026-10-24: "make the bracket pairing go to the preview… They can go
// to the team profiles when they are in the preview"): the preview until there are stats, then the gamecast or box.
function bkPairHref(a, b){
  if (!a || !b || a.bye || b.bye || a.lotWith || b.lotWith) return '';
  const want = canonSchool(b.name), after = fromYmd(BK_WEEK8_END);
  const r = schoolRows(a.name).find(r => gameDay(r.x) > after && canonSchool(r.x.teams[r.opp].name) === want);
  if (!r) return '';
  const id = encodeURIComponent(r.x.id);
  return hasStats(r.x) ? `?game=${id}${r.x.box ? '&tab=box' : ''}` : `?preview=${id}`;
}
const bkPair = (a, b, html, cls = '') => { const h = bkPairHref(a, b);
  return `<div class="bkt-pair${cls}${h ? ' go' : ''}"${h ? ` data-bk-go="${esc(h)}" role="link" tabindex="0"` : ''}>${html}</div>`; };
document.addEventListener('click', e => {
  if (!ui.bracket || !e.target.closest || e.target.closest('[data-flip-key]')) return;
  const p = e.target.closest('[data-bk-go]'); if (!p) return;
  e.preventDefault(); location.href = p.dataset.bkGo;
});
function bkTreeHtml(seeds, side){
  const byNo = {}; seeds.forEach(t => { byNo[t.seed] = t; });
  const pairs = BK_PAIRS.map(([x, y]) => bkPair(byNo[x], byNo[y], bkPill(byNo[x]) + bkPill(byNo[y])));
  return `<div class="bkt"><h3>${side}</h3>
    <div class="bkt-cols"><div class="bkt-col"><span class="bkt-h">Week 9</span><div class="bkt-pairs">${pairs.join('')}</div></div></div></div>`;
}
// 8-player: the manual's own pairs, each team shown by its district place.
function bk8Tree(by, side, pairs = BK_8M){
  const team = slot => { if (!slot) return {bye:true}; const [d, p] = slot, t = by[d] && by[d][p - 1]; return t ? Object.assign(t, {tag:`D${d} #${p}`, lock:t.placeLock}) : null; };
  const pill = t => t && t.bye ? `<div class="bkp bye"><span class="bk-nm">Bye</span></div>` : bkPill(t);
  return `<div class="bkt"><h3>${side}</h3>
    <div class="bkt-cols"><div class="bkt-col"><span class="bkt-h">Week 9</span><div class="bkt-pairs">${pairs[side].map(([a, b]) => {
      const A = team(a), B = team(b); return bkPair(A, B, pill(A) + pill(B)); }).join('')}</div></div></div></div>`;
}
/* ---------- the whole bracket, on a desktop (Chuck, 2026-10-23: "a left and a right bracket when it's full on a
   desktop computer now that we're finalizing") ----------
   West on the left reading right, East on the right reading left: Week 9, Regional, Sectional, Sub-State, and State
   in the middle. Each side is its 16 lines in bracket order, so neighbouring pairs meet in the next round. A pair
   moves on only when its game is final on the site (played after week 8): the winner goes through, and both lines
   show that game's score. Until then the later rounds are open. A phone, or a narrower window, keeps the list. */
const BYE = {bye:true};
const bkSlots = (seeds) => { const byNo = {}; seeds.forEach(t => { byNo[t.seed] = t; }); return BK_PAIRS.flat().map(n => byNo[n] || null); };
const bk8Slots = (by, side, pairs) => pairs[side].flat().map(slot => {
  if (!slot) return BYE;
  const [d, p] = slot, t = by[d] && by[d][p - 1];
  return t ? Object.assign(t, {tag:`D${d} #${p}`, lock:t.placeLock}) : null;
});
// The playoff game between two teams, once it's final: who won, and each one's points.
function bkPlayed(a, b){
  if (!a || !b || a.bye || b.bye) return null;
  const want = canonSchool(b.name), after = fromYmd(BK_WEEK8_END);
  for (const r of schoolRows(a.name)){
    if (gameDay(r.x) <= after || canonSchool(r.x.teams[r.opp].name) !== want) continue;
    const f = finalOf(r.x); if (!f.fin || !f.score) continue;
    const pa = +f.score[r.side], pb = +f.score[r.opp];
    if (pa === pb) continue;
    return {win:pa > pb ? a : b, pts:new Map([[a, pa], [b, pb]])};
  }
  return null;
}
// One round's lines in, the next round's lines out (a bye goes straight through), with each game's result.
function bkAdvance(slots){
  const next = [], games = [];
  for (let i = 0; i < slots.length; i += 2){
    const a = slots[i], b = slots[i + 1];
    if (a && a.bye) { next.push(b || null); games.push(null); continue; }
    if (b && b.bye) { next.push(a || null); games.push(null); continue; }
    const g2 = bkPlayed(a, b); next.push(g2 ? g2.win : null); games.push(g2);
  }
  return {next, games};
}
/* ---------- playoff games on the team schedules (Chuck, 2026-10-24: "when there are playoff games, add them
   immediately to the team schedules" — "not the kshsaa brackets, our brackets") ----------
   Once the regular season is in, every matchup on our bracket with both teams known goes on both schedules: the
   better seed at home, on that round's Friday; State is on the 27th. Not yet played only — a final is a real game
   already. A game anyone enters, or KPreps lists, for the same two schools that week takes its place. */
const BK_ROUND_DAYS = ['2026-10-30', '2026-11-06', '2026-11-13', '2026-11-20', '2026-11-27'];
// State is Saturday the 28th except for the classes played Friday the 27th (Chuck, 2026-11-27: "all other games, except
// for 1A are on Saturday"; 2A and 4A were already played Friday).
const BK_STATE_FRI = new Set(['1A', '2A', '4A']);
const bkRoundDay = (cls, r) => r === 4 && !BK_STATE_FRI.has(cls) ? '2026-11-28' : BK_ROUND_DAYS[r];
// Title-game kickoffs (2026). Replaced each year; a class not listed shows its day only.
// A title game's kickoff, whoever made the game (Chuck, 2026-11-28: Carroll's was typed in as a plain score, with no
// time). The year's nine title games by their two schools; the bracket's own pairings come and go as it loads.
const BK_STATE_PAIRS = {2026:{'derby|mill-valley':'6A', 'bishop-carroll|blue-valley':'5A', 'bishop-miege|buhler':'4A',
  'andale|jefferson-west':'3A', 'marysville|silver-lake':'2A', 'rossville|sterling':'1A', 'lincoln|oswego':'8M-I',
  'hanover|little-river':'8M-II', 'tescott|weskan':'6M'}};
function titleTime(x){
  if (ST || !x || !x.teams || !x.teams.A || !x.teams.H || weekLabel(gameWeek(x)) !== 'State Championship') return '';
  const cls = (BK_STATE_PAIRS[gameDay(x).getFullYear()] || {})[[canonSchool(x.teams.A.name), canonSchool(x.teams.H.name)].sort().join('|')];
  return cls ? BK_STATE_TIME[cls] || '' : '';
}
const BK_STATE_TIME = {'6A':'1:00 PM', '5A':'6:00 PM', '3A':'12:00 PM', '8M-I':'7:00 PM', '8M-II':'11:00 AM', '6M':'3:00 PM'};
// Week 9 games on Thursday the 29th, by a school in them: KPreps' "Thursday Games" list, checked 2026-10-29 (52 games),
// and the two played away from either school.
const BK_THURSDAY = new Set(['Abilene', 'Altoona-Midway', 'Andover Central', 'Ashland', 'Attica-Argonia', 'Axtell', 'BV West', 'Beloit', 'Bennington', 'Bluestem', 'Caney Valley', 'Canton-Galva', 'Cedar Vale-Dexter', 'Central Burden', 'Central Plains', 'Centralia', 'Centre', 'Chase', 'Chase County', 'Cherryvale', 'Cheylin', 'Clifton-Clyde', 'Conway Springs', 'Cunningham', 'Decatur', 'Deerfield', 'Dighton', 'Elkhart', 'Ell-Saline', 'Ellis', 'Erie', 'Flinthills', 'Gardner Edgerton', 'Hanover', 'Hartford', 'Highland Park', 'Hill City', 'Hodgeman County', 'Hoxie', 'Hutch Central Christian', 'Jackson Heights', 'Jayhawk-Linn', 'Kiowa County', 'Lakeside', 'Lebo', 'Lincoln', 'Linn', 'Little River', 'Logan', 'Lyndon', 'Madison', 'Marais des Cygnes Valley', 'Marmaton Valley', 'Meade', 'Minneola', 'Moscow', 'Neodesha', 'Ness City', 'Northeast-Arma', 'Norwich', 'Olathe East', 'Olathe North', 'Olathe Northwest', 'Olpe', 'Osborne', 'Oswego', 'Otis-Bison', 'Oxford', 'Pleasant Ridge', 'Pleasanton', 'Quinter', 'Rawlins County', 'Remington', 'Rock Creek', 'Sabetha', 'Salina Central', 'Sedan', 'Silver Lake', 'Solomon', 'South Central', 'South Gray', 'South Sumner', 'Southeast (Cherokee)', 'Southern Coffey County', 'Southwestern Heights', 'Spearville', 'Spring Hill', 'St John\'s', 'Stanton County', 'Sylvan-Lucas Unified', 'Thomas More Prep', 'Thunder Ridge', 'Turner', 'WaKeeney-Trego', 'Wakefield', 'Wallace County', 'Wamego', 'West Franklin', 'Western Plains', 'Wheatland-Grinnell', 'Wichita County', 'Winona-Triplains', 'Wyandotte', 'Yates Center'].map(canonSchool));
const BK_SITES = {'olathe-north':'ODAC', 'olathe-northwest':'CBAC'};
// The same days and sites on KPreps' copy of a week-9 game (schedule.json lists them all on the Friday).
function bkWeek9Fix(x){
  if (!/^2026-10-(29|30)$/.test(x.date || '')) return x;
  const ks = [canonSchool(x.teams.A.name), canonSchool(x.teams.H.name)], site = ks.map(k => BK_SITES[k]).find(Boolean);
  x.date = ks.some(k => BK_THURSDAY.has(k)) ? '2026-10-29' : '2026-10-30';
  if (site) x.site = site;
  return x;
}
function bkSides(cls){
  if (!DISTRICTS[cls]){ const S = SECTIONS[cls]; return [bkSlots(bkSeed(S.East)), bkSlots(bkSeed(S.West))]; }
  const D = DISTRICTS[cls].map(names => bkDistrict(names, bkCut(cls)));
  if (cls.startsWith('8M') || cls === '6M'){
    const by = {}, pairs = cls === '6M' ? BK_6M : BK_8M; D.forEach((d, i) => { by[i + 1] = d; });
    return [bk8Slots(by, 'East', pairs), bk8Slots(by, 'West', pairs)];
  }
  return [bkSlots(bkDistrictSeeds(D.slice(0, 4))), bkSlots(bkDistrictSeeds(D.slice(4, 8)))];
}
// A playoff game's place in our bracket: {label: "Class 5A Playoffs · First Round", seed: school -> seed} (Chuck,
// 2026-10-24: "On week 9 and beyond, we need to see what round it is"). Null for a regular-season game.
const BK_ROUND_NAMES = ['First Round', 'Regional', 'Sectional', 'Sub-State', 'State Championship'];
function bkGameInfo(x){
  if (ST || !x || !x.teams || !x.teams.A || !x.teams.H || gameDay(x) <= fromYmd(BK_WEEK8_END)) return null;
  const pair = [canonSchool(x.teams.A.name), canonSchool(x.teams.H.name)].sort().join('|');
  // A title game is known from the year's list, not the pairings, which can be missing a class while the bracket loads.
  const tc = weekLabel(gameWeek(x)) === 'State Championship' && (BK_STATE_PAIRS[gameDay(x).getFullYear()] || {})[pair];
  const i = bkSched.info ? bkSched.info.get(pair) : null;
  if (tc && (!i || i.r !== 4)) return {label:`${bkLabel(tc)} Playoffs · ${BK_ROUND_NAMES[4]}`, seed:() => null};
  return i ? {label:`${bkLabel(i.cls)} Playoffs · ${BK_ROUND_NAMES[i.r]}`, seed:n => i.seed[canonSchool(n)] || null} : null;
}
function bkSchedRefresh(){
  if (ST) return false;
  const out = [], info = new Map();
  // Each playoff pairing's class, round and seeds, played or not, for the scoreboards (bkGameInfo).
  const note = (cls, r, a, b) => { if (a && b && !a.bye && !b.bye) info.set([canonSchool(a.name), canonSchool(b.name)].sort().join('|'),
    {cls, r, seed:{[canonSchool(a.name)]:a.tag ? null : a.seed, [canonSchool(b.name)]:b.tag ? null : b.seed}}); };
  if (allGames.idx && Date.now() >= fromYmd(BK_WEEK8_END).getTime()){
    const was = bk.cls;
    const rank = t => t.tag ? +t.tag.split('#')[1] : t.seed || 99;
    const team = name => { const t = findTeam(name); return {name, abbr:(t && t.abbr) || shortName(name), color:(t && t.color) || '#4A4B4D'}; };
    const add = (cls, r, a, b) => {
      if (!a || !b || a.bye || b.bye) return;   // past week 8 by the calendar: a week-1 game with no final on file doesn't hold it up
      const [H, A] = r < 4 && rank(b) < rank(a) ? [b, a] : [a, b];
      out.push(bkWeek9Fix({id:`bk26-${cls}-${r}-${canonSchool(A.name)}-${canonSchool(H.name)}`, kind:'score', sched:true, opp:true, file:true, playoff:true,
        created:0, updated:0, date:bkRoundDay(cls, r), ...(r === 4 && BK_STATE_TIME[cls] ? {time:BK_STATE_TIME[cls]} : {}), teams:{A:team(A.name), H:team(H.name)}, A:0, H:0, per:'pre', clk:''}));
    };
    try {
      BK_CLASSES.forEach(cls => {
        bk.cls = cls;
        const champs = bkSides(cls).map(slots => {
          let cur = slots;
          for (let r = 0; r < 4; r++){
            const {next, games} = bkAdvance(cur);
            for (let i = 0; i < cur.length; i += 2){ note(cls, r, cur[i], cur[i + 1]); if (!games[i / 2]) add(cls, r, cur[i], cur[i + 1]); }
            cur = next;
          }
          return cur[0] || null;
        });
        note(cls, 4, champs[0], champs[1]);
        if (champs[0] && champs[1] && !bkPlayed(champs[0], champs[1])) add(cls, 4, champs[0], champs[1]);
      });
    } catch (e) { console.warn('playoff schedule', e); }
    bk.cls = was;
  }
  bkSched.info = info;
  // The pairings count too: a title game typed in by hand takes its kickoff time from them (titleTime).
  const sig = out.map(x => x.id).sort().join() + '|' + info.size;
  if (sig === bkSched.sig) return false;
  bkSched.list = out; bkSched.sig = sig;
  // Boards drawn before the pairings were known (a title game's kickoff time comes from them) draw again.
  clearTimeout(bkSched.redraw);
  bkSched.redraw = setTimeout(() => { try { renderScores(); renderScoreboard(); renderHome(); } catch (e) {} }, 0);
  return true;
}
function bkLine(t, game, small, r = 0){
  if (t && t.bye) return `<div class="bkp bye"><span class="bk-nm">Bye</span></div>`;
  if (!t) return `<div class="bkp empty"><span class="bk-nm">&nbsp;</span></div>`;
  if (!small && !game) return bkPill(t, r);
  const won = game && game.win === t, lost = game && game.win !== t;
  // A short code in the narrow rounds: the school's own if it is one ("AND"), otherwise its initials ("ING", "PB").
  const code = n => { const a = listAbbr(n); return a && a.length <= 4 ? a : initialsOf(n).slice(0, 4); };
  const nm = small ? esc(code(t.name)) : esc(t.name);
  // Past week 9 the boxes are narrow: the logo and short name, no seed.
  return `<div class="bkp${small ? ' sm' : ''}${lost ? ' lost' : ''}">${small ? '' : `<span class="bk-seed${t.tag ? ' tag' : ''}">${t.tag ? bkTagTxt(t.tag) : t.seed}</span>`}${bkMark(t.name)}
    <a class="bk-nm${won ? ' locked' : ''}" href="?team=${encodeURIComponent(t.name)}" title="${esc(t.name)}">${nm}</a>
    <span class="bk-rec">${game ? `<b>${game.pts.get(t)}</b>` : small ? '' : r ? esc(bkRecNow(t)) : t.gp ? esc(bkRec(t)) : ''}</span></div>`;
}
const BK_CUP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 2h10v2h4v3a5 5 0 0 1-4.6 5A5 5 0 0 1 13 15.9V18h3v4H8v-4h3v-2.1A5 5 0 0 1 7.6 12 5 5 0 0 1 3 7V4h4V2zm0 4H5v1a3 3 0 0 0 2 2.8V6zm10 0v3.8A3 3 0 0 0 19 7V6h-2z"/></svg>';
function bkFullHtml(eastSlots, westSlots){
  const ROUNDS = ['Week 9', 'Regional', 'Sectional', 'Sub-State'];
  const side = slots => { const cols = []; let cur = slots;
    for (let r = 0; r < 4; r++){ const {next, games} = bkAdvance(cur); cols.push({slots:cur, games}); cur = next; }
    return {cols, champ:cur[0] || null}; };
  const E = side(eastSlots), W = side(westSlots);
  // The round being played is the wide one, with seeds and full names; the rest are narrow (Chuck, 2026-10-30: "after
  // the first round, shrink the first round and make the current round the primary round"). A round is done when
  // every pairing in it, both sides, has a final (a bye needs none).
  const done = c => c.games.every((gm, i) => gm || (c.slots[2 * i] || {}).bye || (c.slots[2 * i + 1] || {}).bye);
  // Past Sub-State, the title game is the round being played (cur 4): Sub-State goes narrow like every round before it
  // and State gets the full names (Chuck, 2026-11-20: "we did it for all the other rounds").
  let cur = 0; while (cur < 4 && done(W.cols[cur]) && done(E.cols[cur])) cur++;
  // A missing final early on (a week-9 score never typed in) doesn't hold the bracket back: the furthest round with a
  // final in it is at least the current one, or the next one once it's all played.
  const any = c => c.games.some(Boolean);
  for (let r = 3; r > cur; r--) if (any(W.cols[r]) || any(E.cols[r])){ cur = r < 3 && done(W.cols[r]) && done(E.cols[r]) ? r + 1 : r; break; }
  // Each column only as wide as what's in it, and the whole bracket centered (Chuck, 2026-11-13: the East side was
  // cut off, with open space in the middle): the columns sit together and the connectors keep their 20px gap.
  const width = r => r === cur ? 'minmax(min-content,220px)' : r < cur ? 'minmax(100px,106px)' : 'minmax(64px,84px)';   // a finished round has scores to fit
  const grid = [0, 1, 2, 3].map(width).join(' ') + (cur === 4 ? ' minmax(min-content,240px) ' : ' minmax(112px,140px) ') + [3, 2, 1, 0].map(width).join(' ');
  const col = (c, r, west) => `<div class="bkf-col${west ? ' w' : ''}${r === cur ? ' cur' : ''}"><span class="bkt-h">${ROUNDS[r]}</span><div class="bkf-pairs">${c.games.map((gm, i) =>
    bkPair(c.slots[2 * i], c.slots[2 * i + 1], bkLine(c.slots[2 * i], gm, r !== cur, r) + bkLine(c.slots[2 * i + 1], gm, r !== cur, r))).join('')}</div></div>`;
  // The title game stands out (Chuck, 2026-11-20: "need to highlight the state championship games"): gold, and named.
  const stLbl = '<div class="bk-st-lbl"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 2h10v2h4v3a5 5 0 0 1-4.6 5A5 5 0 0 1 13 15.9V18h3v4H8v-4h3v-2.1A5 5 0 0 1 7.6 12 5 5 0 0 1 3 7V4h4V2zm0 4H5v1a3 3 0 0 0 2 2.8V6zm10 0v3.8A3 3 0 0 0 19 7V6h-2z"/></svg>State Championship</div>';
  // The champion's line, once the title game is final, in gold with a trophy (Chuck, 2026-11-27: "we need to
  // highlight the champion in some way").
  const fin = bkPlayed(W.champ, E.champ);
  const stLine = t => { const h = bkLine(t, fin, cur !== 4, 4);
    return fin && t && fin.win === t ? h.replace('<div class="bkp', '<div class="bkp bk-champ').replace('<span class="bk-rec">', `<span class="bk-cup" title="State champion">${BK_CUP}</span><span class="bk-rec">`) : h; };
  const state = bkPair(W.champ, E.champ, stLbl + stLine(W.champ) + stLine(E.champ), ' st');
  // A phone (Chuck, 2026-10-25: "shrink it… so we can see multiple rounds at the same time"): each side's four rounds
  // across in small boxes, the logo and short name, then State under both.
  const mcol = (c, r) => `<div class="bkm-col"><span class="bkt-h">${ROUNDS[r]}</span><div class="bkm-pairs">${c.games.map((gm, i) =>
    bkPair(c.slots[2 * i], c.slots[2 * i + 1], bkLine(c.slots[2 * i], gm, true) + bkLine(c.slots[2 * i + 1], gm, true))).join('')}</div></div>`;
  const mside = (S, name) => `<div class="bkm-side"><h3>${name}</h3><div class="bkm-grid">${S.cols.map(mcol).join('')}</div></div>`;
  // West on the left, East on the right, the way they sit on a map (Chuck, 2026-10-26).
  return `<div class="bkf" style="grid-template-columns:${grid}">${W.cols.map((c, r) => col(c, r, false)).join('')}
    <div class="bkf-col st${cur === 4 ? ' cur' : ''}"><span class="bkt-h">State</span><div class="bkf-pairs">${state}</div></div>
    ${E.cols.map((c, r) => col(c, r, true)).reverse().join('')}</div>
    <div class="bkf-sides"><span>West</span><span>East</span></div>
    <div class="bkm">${mside(W, 'West')}<div class="bkm-side bkm-st"><h3>State</h3>${state}</div>${mside(E, 'East')}</div>`;   // State between the two sides, not under both (Chuck, 2026-11-20)
}
// A district's standings; the teams past fourth don't go on.
function bkDistrictHtml(d, teams){
  return `<div class="bk-list"><h3>District ${d}</h3>
    <div class="tbl-wrap"><table class="ctbl bks-tbl"><thead><tr>
      <th class="c-seed">#</th><th class="nm">TEAM</th><th class="num c-wl">DIST</th>
      <th class="num c-pct">W-L</th><th class="num c-marg">MARGIN</th><th class="nm c-tb">TIEBREAK</th></tr></thead>
    <tbody>${teams.map(t => `<tr${t.place > bkCut(bk.cls) ? ' class="out"' : ''}><td class="c-seed"><b>${t.place}</b></td>
      <td class="nm"><div class="cn-in">${bkMark(t.name)}<a class="tlink${t.placeLock ? ` locked${t.place === 1 && !t.lotWith ? ' dlock' : ''}` : ''}${t.elim ? ' elim' : ''}" href="?team=${encodeURIComponent(t.name)}">${esc(t.name)}</a></div></td>
      <td class="num c-wl">${t.dw}-${t.dl}${t.dt ? `-${t.dt}` : ''}</td>
      <td class="num c-pct">${t.gp ? esc(bkRec(t)) : '—'}</td>
      <td class="num c-marg">${t.dgp ? (t.davg > 0 ? '+' : '') + t.davg.toFixed(1) : '—'}</td>
      <td class="nm c-tb">${esc(t.dhow || '')}${bkUndo(t)}</td></tr>`).join('')}</tbody></table></div></div>`;
}
function bkListHtml(seeds, side){
  return `<div class="bk-list"><h3>${side}</h3>
    <div class="tbl-wrap"><table class="ctbl bks-tbl"><thead><tr>
      <th class="c-seed">SEED</th><th class="nm">TEAM</th><th class="num c-wl">W-L</th>
      <th class="num c-pct">PCT</th><th class="num c-marg">MARGIN</th><th class="nm c-tb">TIEBREAK</th></tr></thead>
    <tbody>${seeds.map(t => `<tr><td class="c-seed"><b>${t.seed}</b></td>
      <td class="nm"><div class="cn-in">${bkMark(t.name)}<a class="tlink${t.lock ? ' locked' : ''}" href="?team=${encodeURIComponent(t.name)}">${esc(t.name)}</a>${t.dtag ? `<span class="bk-dt">${esc(t.dtag)}</span>` : ''}</div></td>
      <td class="num c-wl">${t.gp ? esc(bkRec(t)) : '—'}</td>
      <td class="num c-pct">${t.gp ? t.pct.toFixed(3).replace(/^0/, '') : '—'}</td>
      <td class="num c-marg">${t.gp ? (t.avg > 0 ? '+' : '') + t.avg.toFixed(1) : '—'}</td>
      <td class="nm c-tb">${esc(t.how || '')}${bkUndo(t)}</td></tr>`).join('')}</tbody></table></div></div>`;
}

// What the marks mean (Chuck, 2026-10-23): bold everywhere; underline and strikethrough only where districts are.
// It sits atop the standings it explains (2026-10-24: "move this down here").
const bkLegend = (districts, outs = districts) => `<div class="bk-legend"><span><b class="lg-lock">Bold</b> Locked into its spot</span>${districts
  ? '<span><b class="lg-lock lg-win">Underlined</b> Clinched the district</span>' : ''}${outs ? '<span><b class="lg-out">Struck through</b> Eliminated</span>' : ''}</div>`;
function renderBracket(){
  if (!ui.bracket) return;
  const box = $('#board'), S = SECTIONS[bk.cls];
  // The 2026 Playoffs tab (Chuck, 2026-10-23): with the regular season done, the page is the playoff bracket.
  const title = `${BK_WEEK8_END.slice(0, 4)} ${bkLabel(bk.cls)} Playoffs`;
  document.title = `${title} · ${SITE_TITLE}`;
  const head = `<section class="bcard bhead"><div class="bhead-top"><h1>${title}</h1></div>
    <div class="tp-links">${BK_CLASSES.map(c => `<a class="h-btn${c === bk.cls ? ' on' : ''}" href="?bracket=${c}">${bkTab(c)}</a>`).join('')}</div></section>`;
  if ((!allGames.list || !flips.ready) && !allGames.err) return void (box.innerHTML = head + skelBracket());
  if (allGames.err) return void (box.innerHTML = head + `<section class="bcard"><p class="bempty">${esc(allGames.err)}</p></section>`);
  if (DISTRICTS[bk.cls]) return renderDistricts(box, head);
  const east = bkSeed(S.East), west = bkSeed(S.West);
  const body = `<div class="bk-wrap bkt-wrap has-full">${bkTreeHtml(east, 'East')}${bkTreeHtml(west, 'West')}</div>${bkFullHtml(bkSlots(east), bkSlots(west))}`;
  box.innerHTML = head
    + `<section class="bcard ccard">
        ${body}</section>`
    + `<section class="bcard ccard"><div class="ccard-hd"><h2>How they're seeded</h2></div>${bkLegend(false)}${bkListHtml(east, 'East')}${bkListHtml(west, 'West')}</section>`;
}
// 3A-1A and 8-player: the districts first, then the bracket they make.
function renderDistricts(box, head){
  const D = DISTRICTS[bk.cls].map((names, i) => bkDistrict(names, bkCut(bk.cls)).map(t => Object.assign(t, {dtag:`D${i + 1} #${t.place}`})));
  const eight = bk.cls.startsWith('8M') || bk.cls === '6M';
  let trees, seeded = '', full = '';
  if (eight){
    const by = {}; D.forEach((d, i) => { by[i + 1] = d; });
    const pairs = bk.cls === '6M' ? BK_6M : BK_8M;
    trees = bk8Tree(by, 'East', pairs) + bk8Tree(by, 'West', pairs);
    full = bkFullHtml(bk8Slots(by, 'East', pairs), bk8Slots(by, 'West', pairs));
  } else {
    const east = bkDistrictSeeds(D.slice(0, 4)), west = bkDistrictSeeds(D.slice(4, 8));
    trees = bkTreeHtml(east, 'East') + bkTreeHtml(west, 'West');
    full = bkFullHtml(bkSlots(east), bkSlots(west));
    seeded = `<section class="bcard ccard"><div class="ccard-hd"><h2>How they're seeded</h2></div>${bkListHtml(east, 'East')}${bkListHtml(west, 'West')}</section>`;
  }
  box.innerHTML = head
    + `<section class="bcard ccard">
        <div class="bk-wrap bkt-wrap has-full">${trees}</div>${full}</section>`
    + seeded
    + `<section class="bcard ccard"><div class="ccard-hd"><h2>District standings</h2></div>${bkLegend(true, bkCut(bk.cls) < 7)}${D.map((d, i) => bkDistrictHtml(i + 1, d)).join('')}</section>`;
}
/* ================================================================
   AVCTLstats.com's front page: the week's games, this season's
   leaders and the four divisions at a glance, each a door into its
   full page. Built on the pages it summarizes — the stats page's
   season numbers and the standings' records — so the three always
   agree. stats/KMR never opens it (its home is the tracker's guide).
   ================================================================ */
const avHome = {err:''};
// The leader boards, and the full table each one opens.
const AV_LEADS = [
  ['Passing Yards', 'passing', p => p.pa > 0, p => p.py],
  ['Rushing Yards', 'rushing', p => p.ru > 0, p => p.ry],
  ['Receiving Yards', 'receiving', p => p.re > 0, p => p.rey],
  ['Points', 'scoring', p => ptsOf(p) > 0, ptsOf]];

async function startAvHome(){
  ui.viewer = true; ui.avhome = true; document.body.classList.add('viewer', 'bpage');
  $('#board').hidden = false;
  document.title = SITE_NAME;
  loadLogos(); loadFiles(); loadStatsFile(); renderAvHome();
  try {
    const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-`;
    const [appM, fsM] = await Promise.all([import(base + 'app.js'), import(base + 'firestore.js')]);
    const fsdb = fsM.getFirestore(appM.initializeApp(firebaseConfig));
    scoresReady({fsM, fsdb});   // the week's scores strip, and every game for the standings
    loadStats({fsM, fsdb});     // the season's numbers, for the leaders
  } catch (e) { avHome.err = 'Can’t reach the games. Check your connection and reload.'; renderAvHome(); }
}

function renderAvHome(){
  if (!ui.avhome) return;
  const note = t => `<p class="bempty">${esc(t)}</p>`;

  // Leaders: the top five in each, from the same numbers as the stats pages.
  let leaders;
  if (avHome.err && !county.games) leaders = note(avHome.err);
  else if (!county.games) leaders = skelRows(5, 1);
  else {
    const {players} = countyStats(countyGames());
    leaders = `<div class="avh-grid">${AV_LEADS.map(([title, view, keep, val]) => {
      const top = players.filter(keep).sort((a, b) => val(b) - val(a) || a.name.localeCompare(b.name)).slice(0, 5);
      const rows = top.map((p, i) => `<li><span class="avh-rk">${i + 1}</span>${cMark(p.team)}
          <a class="avh-pl" href="${playerHref(p.name, p.team)}"><b>${esc(p.name)}</b><small>${esc(p.team)}</small></a><span class="avh-v">${val(p)}</span></li>`).join('');
      return `<section class="bcard avh-card"><div class="avh-hd"><h2>${title}</h2><a href="?avstats=${view}">All »</a></div>
        ${rows ? `<ol class="avh-list">${rows}</ol>` : note('No stats yet.')}</section>`;
    }).join('')}</div>`;
  }

  // The four divisions: league record first, then overall, the way the standings read.
  let divs;
  if (avHome.err && !allGames.list) divs = note(avHome.err);
  else if (!allGames.list) divs = skelRows(6, 2);
  else divs = `<div class="avh-grid">${AV_NAMES.map(d => `<section class="bcard avh-card"><div class="avh-hd"><h2>Division ${d}</h2><a href="?standings">Standings »</a></div>
      <table class="avh-st"><thead><tr><th></th><th>League</th><th>Overall</th></tr></thead><tbody>${standingsRows(d).map(o => {
        const rec = o.rec || {}, r = o.r;
        return `<tr><td>${cMark(o.name)}<a class="tlink" href="?team=${encodeURIComponent(o.name)}">${esc(o.name)}</a></td>
          <td>${avRec(r.dw, r.dl, r.dt)}</td><td>${esc(rec.rec || avRec(r.w, r.l, r.t))}</td></tr>`; }).join('')}</tbody></table></section>`).join('')}</div>`;

  const games = homeBoard(inAvctl);
  $('#board').innerHTML = (games ? `<div class="avh-wrap">${games}</div>` : '') + `<h2 class="avh-sec">Leaders</h2>` + leaders + `<h2 class="avh-sec">Standings</h2>` + divs;
}
/* ================================================================
   State › Playoff History: every Kansas playoff bracket, one year
   and one class at a time, drawn the way a bracket is drawn. The
   brackets come from playoffs/years/<year>.json, which
   .github/kp/playoffs.py writes from the same games as each school's
   own playoff history.

     ?brackets                      the latest year, its first class
     ?brackets=<year>&class=<c>     that year's bracket for that class
     ?brackets&view=streak|home|alltime|titles   the other views in the bar's Playoff History menu (Chuck, 2026-11-16), from
                                    playoffs/records.json: current playoff win streaks, current home
                                    playoff win streaks, and state titles (&class=<c> for one class)
   ================================================================ */
const PH_PAGE = PAGE_Q.has('brackets');
const ph = {index:null, year:'', cls:'', docs:{}, err:'', rec:null};
const PH_VIEWS = [['', 'Brackets'], ['streak', 'Playoff Win Streaks'], ['home', 'Home Playoff Win Streaks'], ['alltime', 'All-Time Playoff Win Streaks'], ['titles', 'State Championships']];
const PH_VIEW = (v => PH_VIEWS.some(x => x[0] === v) ? v : '')(PAGE_Q.get('view') || '');
const PH_ORDER = ['6A', '5A', '4A', '4A-I', '4A-II', '3A', '2A', '2-1A', '1A', '8M', '8M-I', '8M-II', '6M'];
const PH_LABEL = c => ({'8M':'8-Man', '8M-I':'8-Man I', '8M-II':'8-Man II', '6M':'6-Man'})[c] || `Class ${c}`;

async function startPlayoffHistory(){
  ui.viewer = true; ui.phist = true; document.body.classList.add('viewer', 'bpage');
  $('#board').hidden = false;
  loadLogos();
  renderPlayoffHistory();
  if (PH_VIEW){
    try {
      const r = await dataFetch(`${DATA}/playoffs/records.json`, {cache:'no-cache'});
      if (!r.ok) throw new Error(r.status);
      ph.rec = await r.json();
    } catch (e) { ph.err = 'Can’t load the playoff history. Reload to try again.'; }
    return renderPlayoffHistory();
  }
  try {
    const r = await dataFetch(`${DATA}/playoffs/years/index.json`, {cache:'no-cache'});
    if (!r.ok) throw new Error(r.status);
    ph.index = await r.json();
  } catch (e) { ph.err = 'Can’t load the playoff history. Reload to try again.'; return renderPlayoffHistory(); }
  const years = Object.keys(ph.index).sort((a, b) => b - a);
  const want = PAGE_Q.get('brackets');
  ph.year = years.includes(want) ? want : years[0];
  const classes = ph.index[ph.year] || [];
  const c = String(PAGE_Q.get('class') || '').toUpperCase();
  ph.cls = classes.includes(c) ? c : classes[0];
  renderPlayoffHistory();
  phLoad(ph.year);
}
function phLoad(y){
  if (ph.docs[y] !== undefined) return;
  ph.docs[y] = null;
  dataFetch(`${DATA}/playoffs/years/${y}.json`, {cache:'no-cache'}).then(r => r.ok ? r.json() : false)
    .then(d => { ph.docs[y] = d || false; renderPlayoffHistory(); }).catch(() => { ph.docs[y] = false; renderPlayoffHistory(); });
}

// One team's line in a game: its logo, its name (a link when the school has a page here) and its score.
function phTeam(t, won){
  if (!t) return '<div class="ph-t empty"></div>';
  const name = esc(t.n), nm = t.p ? `<a href="?team=${encodeURIComponent(t.n)}">${name}</a>` : name;
  // Its seed where the bracket was seeded (or its district, 1981 on), and in the first round an H for the team at home.
  return `<div class="ph-t${won ? ' won' : ''}">${t.sd ? `<i class="ph-sd">${t.sd}</i>` : ''}${t.dn ? `<i class="ph-dist">Dist. ${t.dn}</i>` : ''}${markFor({name:t.n, abbr:shortName(t.n), color:'#4A4B4D'}, 18)}<span class="ph-n">${nm}</span>${t.h ? '<i class="ph-home" title="Home">H</i>' : ''}<b>${t.s ?? '?'}</b></div>`;
}
// Each team where it sat in the bracket; w marks the bottom one as the winner; PEN a tie settled on penetrations.
const phGame = g => g ? `<div class="ph-g">${g.lbl ? `<div class="ph-lbl">${esc(g.lbl)}</div>` : ''}${phTeam(g.a, !g.w)}${phTeam(g.b, !!g.w)}${g.ot && g.ot !== 'PEN' ? '<i>OT</i>' : ''}${g.ot === 'PEN' ? '<div class="ph-at">Advanced on penetrations</div>' : ''}${g.at ? `<div class="ph-at">at ${esc(g.at)}</div>` : ''}</div>` : '';

// The bracket on a grid: one row for each first-round game, and each later game spanning the rows of the two that
// fed it, so it sits between them. Between the rounds, a connector joins each pair to the game they led to.
function phBracketHtml(B){
  const R = B.rounds.length, rows = B.rounds[0].games.length, cells = [];
  B.rounds.forEach((rd, r) => {
    const span = 2 ** r, col = r * 2 + 1;
    cells.push(`<div class="ph-h" style="grid-column:${col}">${esc(rd.name)}</div>`);
    rd.games.forEach((g, i) => {
      const row = `${i * span + 2} / span ${span}`;
      cells.push(`<div class="ph-cell" style="grid-column:${col};grid-row:${row}">${phGame(g)}</div>`);
      if (r && g){
        const a = B.rounds[r - 1].games[i * 2], b = B.rounds[r - 1].games[i * 2 + 1];
        const kind = a && b ? 'both' : a ? 'top' : b ? 'bot' : '';
        if (kind) cells.push(`<div class="ph-conn ${kind}" style="grid-column:${col - 1};grid-row:${row}"><i></i></div>`);
      }
    });
  });
  const fin = B.rounds[R - 1].games[0], champ = fin && (fin.w ? fin.b : fin.a);
  // The champion past the final, joined to it by a straight line.
  if (champ) cells.push(`<div class="ph-conn line" style="grid-column:${R * 2};grid-row:2 / span ${rows}"></div>`,
    `<div class="ph-h" style="grid-column:${R * 2 + 1}">Champion</div>`,
    `<div class="ph-cell ph-champ" style="grid-column:${R * 2 + 1};grid-row:2 / span ${rows}">${phTeam(Object.assign({}, champ, {s:'', h:0}), true)}</div>`);
  // a first column with district numbers in it is wider, so the names still fit
  const dist = B.rounds[0].games.some(g => g && (g.a.dn || g.b.dn));
  const cols = Array.from({length:R}, (_, r) => !r && dist ? 'minmax(240px,270px)' : 'minmax(190px,220px)').join(' 26px ') + (champ ? ' 26px minmax(160px,200px)' : '');
  return `<div class="ph-scroll"><div class="ph-grid" style="grid-template-columns:${cols};grid-template-rows:auto repeat(${rows}, minmax(64px, auto))">${cells.join('')}</div></div>`;
}

// The ranked lists: equal numbers share a rank.
function phRanked(rows, val, cols){
  const name = o => `<span class="ph-sch">${cMark(o.s)}${o.p === 0 ? esc(o.s) : `<a class="tlink" href="?team=${encodeURIComponent(o.s)}">${esc(o.s)}</a>`}</span>`;
  return `<div class="tbl-wrap"><table class="ctbl ph-rec"><thead><tr><th class="rk">#</th><th class="nm">School</th>${cols.map(c => `<th class="${c[2] || 'num'}">${c[0]}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(o => `<tr><td class="rk">${1 + rows.filter(x => val(x) > val(o)).length}</td><td class="nm">${name(o)}</td>${cols.map(c => `<td class="${c[2] || 'num'}">${c[1](o)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function phRecordsHtml(){
  const R = ph.rec, v = PH_VIEW;
  if (v === 'streak' || v === 'home' || v === 'alltime'){
    const rows = R[v] || [], at = (y, r) => y ? `${y} ${esc(r)}` : '';
    const opp = n => n ? ` vs ${esc(n)}` : '';
    const cols = [['Wins', o => o.w], ['Began', o => at(o.y, o.r), 'txt'], ['Last win', o => at(o.ly, o.lr), 'txt']];
    if (v === 'alltime') cols.push(['Ended', o => o.ey ? `${at(o.ey, o.er)}${opp(o.eo)}` : 'Active', 'txt']);
    return `<section class="bcard ccard"><div class="ccard-hd"><h2>${esc(PH_VIEWS.find(x => x[0] === v)[1])}</h2></div>${rows.length ? phRanked(rows.map(o => Object.assign({p:1}, o)), o => o.w, cols) : '<p class="bempty">None on file.</p>'}</section>`;
  }
  const c = ph.cls, all = R.titles || [];
  const rows = (c ? all.filter(o => o.c[c]).map(o => Object.assign({}, o, {t:o.c[c].length})) : all.slice()).sort((a, b) => b.t - a.t || a.s.localeCompare(b.s));
  const cols = c ? [['Titles', o => o.t], ['Years', o => o.c[c].join(', '), 'txt']]
    : [['Titles', o => o.t], ['By class', o => PH_ORDER.filter(k => o.c[k]).concat(Object.keys(o.c).filter(k => !PH_ORDER.includes(k))).map(k => `${esc(PH_LABEL(k).replace('Class ', ''))} (${o.c[k].length})`).join(' · '), 'txt'],
       ['Last', o => Math.max(...Object.values(o.c).flat())]];
  return `<section class="bcard ccard"><div class="ccard-hd"><h2>${c ? `${esc(PH_LABEL(c))} State Championships` : 'State Championships'}</h2></div>${phRanked(rows, o => o.t, cols)}</section>`;
}

function renderPlayoffHistory(){
  if (!ui.phist) return;
  if (PH_VIEW) return renderPlayoffRecords();
  const box = $('#board'), y = ph.year, c = ph.cls;
  document.title = `${y ? `${y} ${PH_LABEL(c)} ` : ''}Playoff History · ${SITE_TITLE}`;
  const years = ph.index ? Object.keys(ph.index).sort((a, b) => b - a) : [];
  const yearPick = years.length ? `<div class="tp-season"><label class="eyebrow" for="ph-year">Season</label>
      <select class="inp" id="ph-year">${years.map(v => `<option value="${v}"${v === y ? ' selected' : ''}>${v}</option>`).join('')}</select></div>` : '';
  const tabs = y && ph.index ? (ph.index[y] || []).map(k => `<a class="h-btn${k === c ? ' on' : ''}" href="?brackets=${y}&amp;class=${encodeURIComponent(k)}">${esc(PH_LABEL(k))}</a>`).join('') : '';
  const head = `<section class="bcard bhead"><div class="tp-h-row"><h1>Playoff History</h1>${yearPick}</div><div class="tp-links">${tabs}</div></section>`;
  if (ph.err) return void (box.innerHTML = head + `<section class="bcard"><p class="bempty">${esc(ph.err)}</p></section>`);
  const doc = y && ph.docs[y], B = doc && doc.classes && doc.classes[c];
  if (!B) return void (box.innerHTML = head + (doc === false ? '<section class="bcard"><p class="bempty">No bracket on file for this year.</p></section>' : skelRows(8, 2)));
  const extra = B.extra && B.extra.length ? `<section class="bcard"><h2 class="tp-h">Other games</h2><div class="tbl-x"><table class="tp-sched"><tbody>${B.extra.map(g =>
    `<tr><td class="wk">${esc(g.r)}</td><td>${phTeam(g.a, !g.w)}</td><td>${phTeam(g.b, !!g.w)}</td></tr>`).join('')}</tbody></table></div></section>` : '';
  const third = B.third && B.third.length ? `<div class="ph-third"><div class="ph-h">Third place</div>${B.third.map(phGame).join('')}</div>` : '';
  box.innerHTML = head + `<section class="bcard"><h2 class="tp-h">${y} ${esc(PH_LABEL(c))}</h2>${phBracketHtml(B)}${third}${B.note ? `<p class="ph-note">${esc(B.note)}</p>` : ''}</section>` + extra;
}

function renderPlayoffRecords(){
  const box = $('#board'), R = ph.rec, v = PH_VIEW;
  const title = PH_VIEWS.find(x => x[0] === v)[1];
  if (v === 'titles' && R){
    const have = new Set((R.titles || []).flatMap(o => Object.keys(o.c)));
    const c = String(PAGE_Q.get('class') || '').toUpperCase();
    ph.cls = have.has(c) ? c : '';
  } else ph.cls = '';
  document.title = `${ph.cls ? `${PH_LABEL(ph.cls)} ` : ''}${title} · Playoff History · ${SITE_TITLE}`;
  const tabs = v === 'titles' && R ? [['', 'All']].concat(PH_ORDER.filter(k => (R.titles || []).some(o => o.c[k])).map(k => [k, PH_LABEL(k)]))
    .map(([k, t]) => `<a class="h-btn${k === ph.cls ? ' on' : ''}" href="?brackets&amp;view=titles${k ? `&amp;class=${encodeURIComponent(k)}` : ''}">${esc(t)}</a>`).join('') : '';
  const head = `<section class="bcard bhead"><div class="tp-h-row"><h1>Playoff History</h1></div>${tabs ? `<div class="tp-links">${tabs}</div>` : ''}</section>`;
  if (ph.err) return void (box.innerHTML = head + `<section class="bcard"><p class="bempty">${esc(ph.err)}</p></section>`);
  box.innerHTML = head + (R ? phRecordsHtml() : skelRows(10, 3));
}

document.addEventListener('change', e => {
  if (!ui.phist || e.target.id !== 'ph-year') return;
  const y = e.target.value, classes = (ph.index && ph.index[y]) || [];
  location.href = `?brackets=${y}&class=${encodeURIComponent(classes.includes(ph.cls) ? ph.cls : classes[0] || '')}`;
});
/* ================================================================
   Matchup calculator (?matchup): pick any two schools, and the site plays
   the game 1,000 times (Chuck, 2026-10-23: "simulate 1,000 games between
   the two teams and provide an outcome much like our game predictor").

   Each game starts from the pregame page's own line (gameLine: the ratings,
   the Media Rankings, past meetings) and adds what a real Friday night adds.
   The margin swings the way the predictor's win chance does (a logistic with
   the same WIN_SCALE, so a 1,000-game run lands on the ring's number), and
   the total swings about as much as our totals miss by. A tie goes to
   overtime. Neutral field takes home field out: the line both ways, averaged.
   ================================================================ */
const MATCHUP_PAGE = PAGE_Q.has('matchup');
// plain: true runs the calculator without the private-school bump (muPlain). It was off for a day while Chuck looked
// at the numbers (2026-10-23); the bump is back, at 10%.
const mu = {a:PAGE_Q.get('a') || '', h:PAGE_Q.get('h') || '', neutral:PAGE_Q.get('n') === '1', sim:null, rankFor:'', plain:false};
const MU_GAMES = 1000;
// How far a total lands from the line's, one game to the next: our totals miss by about 13 points in 11-man,
// 15 in 8-man and 17 in 6-man on average (pb/30-pregame.js), which is a spread this wide.
const MU_TOTAL_SD = {'11-man':16, '8-man':18.5, '6-man':21};

function startMatchup(){
  ui.viewer = true; ui.matchup = true; document.body.classList.add('viewer', 'bpage');
  $('#board').hidden = false;
  document.title = `Matchup Calculator · ${SITE_TITLE}`;
  loadLogos(); loadRatings();
  renderMatchup();
  muTeamsChanged();
  viewerApi().then(api => scoresReady({fsM:api.fsM, fsdb:api.fsdb})).catch(() => {});   // the scores strip
  // The ratings and the school list arrive on their own; draw again once they're here.
  const wait = setInterval(() => { if (pre.rat && logoLib.list){ clearInterval(wait); muRun(); } }, 300);
}

// What a pick needs before its line is right: its past meetings, and its class's Media Rankings.
function muTeamsChanged(){
  [mu.a, mu.h].filter(Boolean).forEach(n => { loadHistory(n); loadMeetings(n); });
  const classes = [mu.a, mu.h].filter(Boolean).map(n => { const i = schoolInfo(n); return rankClassOf(n) || (i && RANK_CLASS[i[0]]); }).filter(Boolean);
  const want = classes.join('|');
  if (want && want !== mu.rankFor){
    mu.rankFor = want;
    loadRankings(classes).then(r => { pre.rank = r; muRun(); }).catch(() => {});
  }
}

// A seeded random number, so a run can be played again exactly; "Run again" draws a fresh seed.
function muRand(seed){
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
// The ratings with the private-school bump taken back out (Chuck, 2026-10-23: "remove the private school bump for a
// minute… see how different it is"). ratings.py lifts a bumped school's strength by `bump`, half on each side of the
// ball, so dividing it back out gives the fit's own numbers exactly.
let muPlainRat = null;
function muPlain(){
  if (muPlainRat && muPlainRat.src === pre.rat) return muPlainRat.rat;
  const rat = Object.assign({}, pre.rat, {teams:{}});
  Object.entries(pre.rat.teams).forEach(([k, t]) => {
    if (!t.bump) return void (rat.teams[k] = t);
    const lift = (t.off - t.def) * t.bump / (2 * (1 + t.bump));
    rat.teams[k] = Object.assign({}, t, {off:t.off - lift, def:t.def + lift, rating:(t.off - t.def) / (1 + t.bump), bump:0});
  });
  muPlainRat = {src:pre.rat, rat};
  return rat;
}
function muSimulate(A, H, neutral, seed, plain){
  if (plain){
    const keep = {rat:pre.rat, idx:pre.ratIdx};
    pre.rat = muPlain(); pre.ratIdx = {};
    try { return muSimulate(A, H, neutral, seed, false); } finally { pre.rat = keep.rat; pre.ratIdx = keep.idx; }
  }
  const year = new Date().getFullYear(), L = gameLine(A, H, year); if (!L) return null;
  let m = L.home - L.away, total = L.total;
  if (neutral){ const B = gameLine(H, A, year); if (B){ m = (m - (B.home - B.away)) / 2; total = (total + B.total) / 2; } }
  const grp = ratingOf(H).group, sc = WIN_SCALE[grp] || 9, sd = MU_TOTAL_SD[grp] || 16, rnd = muRand(seed);
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const pHome = 1 / (1 + Math.exp(-m / sc));
  const out = {A, H, neutral, line:m, games:MU_GAMES, w:{A:0, H:0}, pts:{A:0, H:0}, mov:{A:0, H:0}, big:{A:null, H:null}, close:0, rout:0, ot:0, scores:new Map()};
  const pts = v => { v = Math.max(0, Math.round(v)); return v === 1 ? 0 : v; };   // nobody scores exactly one
  for (let i = 0; i < MU_GAMES; i++){
    const u = Math.min(1 - 1e-9, Math.max(1e-9, rnd()));
    const marg = m + sc * Math.log(u / (1 - u)), tot = Math.max(6, total + sd * gauss());
    let h = pts((tot + marg) / 2), a = pts((tot - marg) / 2);
    if (h === a){ out.ot++; if (rnd() < pHome) h += 7; else a += 7; }
    const win = h > a ? 'H' : 'A', by = Math.abs(h - a);
    out.w[win]++; out.pts.H += h; out.pts.A += a; out.mov[win] += by;
    if (by <= 8) out.close++;
    if (by >= 21) out.rout++;
    const b = out.big[win]; if (!b || by > b.by) out.big[win] = {by, h, a};
    const k = `${a}-${h}`; out.scores.set(k, (out.scores.get(k) || 0) + 1);
  }
  return out;
}

function muRun(fresh){
  if (!ui.matchup) return;
  if (mu.a && mu.h && pre.rat && canonSchool(mu.a) !== canonSchool(mu.h)){
    if (fresh || !mu.seed) mu.seed = fresh ? (Math.random() * 4294967296) >>> 0 : muSeedOf(mu.a, mu.h, mu.neutral);
    mu.sim = muSimulate(mu.a, mu.h, mu.neutral, mu.seed, mu.plain);
  } else mu.sim = null;
  renderMatchup();
}
// The first run for a pair is always the same one, so a shared link shows what the person sharing it saw.
const muSeedOf = (a, h, n) => [...`${canonSchool(a)}|${canonSchool(h)}|${n ? 1 : 0}`].reduce((s, c) => Math.imul(s ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

function renderMatchup(){
  if (!ui.matchup) return;
  const box = $('#board'), keepFocus = document.activeElement && document.activeElement.classList.contains('sch-in') ? document.activeElement.id : null;
  const pick = (id, v, label) => schoolPicker(id, v, label).replace('class="inp sch-in"', 'class="inp sch-in" data-noadd="1"');
  const form = `<section class="bcard bhead"><div class="bhead-top"><h1>Matchup Calculator</h1></div>
    <div class="mu-form">
      <div class="fld"><label class="eyebrow" for="mu-a">Away</label>${pick('mu-a', mu.a, 'Away team')}</div>
      <button type="button" class="mu-swap" data-mu-swap aria-label="Switch home and away" title="Switch home and away"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 7h12m0 0-3-3m3 3-3 3M16 13H4m0 0 3-3m-3 3 3 3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      <div class="fld"><label class="eyebrow" for="mu-h">Home</label>${pick('mu-h', mu.h, 'Home team')}</div>
      <div class="mu-checks"><label class="mu-neutral"><input type="checkbox" id="mu-n"${mu.neutral ? ' checked' : ''}> Neutral field</label></div>
    </div></section>`;
  // Only the result card is drawn again while someone is typing in a box, so the box keeps its text and focus.
  const ringBox = $('#mu-ring'), howBox = $('#mu-how');
  if (ringBox && howBox && keepFocus){ ringBox.innerHTML = muResult('ring'); howBox.innerHTML = muResult('how'); return; }
  // On a computer three columns, the way a game's preview reads (Chuck, 2026-10-26: "bring these together on desktop"…
  // "put the percentages back in the middle. move the sim stats up"): how the games went; the percentages over the
  // last five games; past meetings and standings.
  const h = muHistory();
  box.innerHTML = form + `<div class="mu-grid"><div class="pg-col" id="mu-how">${muResult('how')}</div>
    <div class="pg-col"><div id="mu-ring">${muResult('ring')}</div>${h.mid}</div><div class="pg-col">${h.right}</div></div>`;
}
// The two schools' cards beside the result, the same as a game's preview: last five games, then past meetings and
// their AVCTL standings when they have one. No season leaders here (Chuck, 2026-10-26).
function muHistory(){
  if (!mu.a || !mu.h || canonSchool(mu.a) === canonSchool(mu.h) || !knownSchool(mu.a) || !knownSchool(mu.h)) return {mid:'', right:''};
  const team = name => ({name, abbr:listAbbr(name) || shortName(name), color:'#4A4B4D'});
  const c = pgCards({A:team(mu.a), H:team(mu.h)});
  return {mid:c.five, right:c.past + c.standings};
}
// part: 'ring' (the percentages), 'how' (how the games went), or both. A message (loading, no ratings) goes with the ring.
function muResult(part){
  const S = mu.sim;
  if (!mu.a || !mu.h || (part === 'how' && (!S || !pre.rat || canonSchool(mu.a) === canonSchool(mu.h)))) return '';
  if (canonSchool(mu.a) === canonSchool(mu.h)) return '<section class="bcard"><p class="bempty">Pick two different schools.</p></section>';
  if (!pre.rat) return skelRows(6, 3);
  if (!S) return `<section class="bcard"><p class="bempty">${!ratingOf(mu.a) || !ratingOf(mu.h) ? 'No ratings for one of these schools yet.' : 'These two don’t play the same game (11-man, 8-man, 6-man).'}</p></section>`;
  const A = S.A, H = S.H, n = S.games, pA = S.w.A / n, pH = S.w.H / n;
  const ab = name => listAbbr(name) || shortName(name), mark = (name, size) => markFor({name, abbr:ab(name), color:'#4A4B4D'}, size);
  const R = 70, C = 2 * Math.PI * R;
  const ring = `<svg class="pg-ring" viewBox="0 0 180 180" role="img" aria-label="${esc(A)} ${(pA * 100).toFixed(1)} percent, ${esc(H)} ${(pH * 100).toFixed(1)} percent">
      <circle cx="90" cy="90" r="${R}" fill="none" stroke="var(--mu-h)" stroke-width="16"/>
      <circle cx="90" cy="90" r="${R}" fill="none" stroke="var(--mu-a)" stroke-width="16" stroke-dasharray="${(pA * C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 90 90) scale(1 -1) translate(0 -180)"/>
    </svg>`;
  const avgA = S.pts.A / n, avgH = S.pts.H / n, fav = avgH >= avgA ? H : A, by = Math.abs(avgH - avgA);
  const movA = S.w.A ? S.mov.A / S.w.A : 0, movH = S.w.H ? S.mov.H / S.w.H : 0;
  const top = [...S.scores.entries()].sort((x, y) => y[1] - x[1])[0];
  const [ta, th] = top[0].split('-').map(Number);
  const pct = v => `${Math.round(v / n * 1000) / 10}%`;
  const row = (k, v) => `<div class="pg-info"><b>${k}</b><span>${v}</span></div>`;
  const big = s => { const b = S.big[s]; return b ? `${s === 'A' ? b.a : b.h}-${s === 'A' ? b.h : b.a}` : '—'; };
  const card = `<section class="bcard pg-card"><h2 class="pg-h">${n.toLocaleString()} games${S.neutral ? ' · neutral field' : ` · at ${esc(H)}`}</h2>
      <div class="pg-pred"><div class="pg-pct"><b>${(pA * 100).toFixed(1)}%</b><span>${esc(ab(A))}</span></div>
        <div class="pg-ringwrap">${ring}<div class="pg-marks">${mark(A, 34)}${mark(H, 34)}</div></div>
        <div class="pg-pct r"><b>${(pH * 100).toFixed(1)}%</b><span>${esc(ab(H))}</span></div></div>
      <div class="mu-avg"><span>${esc(A)} <b>${avgA.toFixed(1)}</b></span><span>${esc(H)} <b>${avgH.toFixed(1)}</b></span></div>
      <p class="mu-line">${by < .05 ? 'Dead even on average' : `${esc(fav)} by <b>${by.toFixed(1)}</b> on average`}</p>
    </section>`;
  const how = `<section class="bcard pg-card"><h2 class="pg-h">How the games went</h2>
      ${row(`${esc(A)} wins`, `${S.w.A.toLocaleString()} of ${n.toLocaleString()}${S.w.A ? `, by ${movA.toFixed(1)} on average` : ''}`)}
      ${row(`${esc(H)} wins`, `${S.w.H.toLocaleString()} of ${n.toLocaleString()}${S.w.H ? `, by ${movH.toFixed(1)} on average` : ''}`)}
      ${row('Most common score', `${esc(ta > th ? A : H)} ${Math.max(ta, th)}-${Math.min(ta, th)}`)}
      ${row('Decided by 8 or less', pct(S.close))}
      ${row('Won by 21 or more', pct(S.rout))}
      ${row('Overtime', pct(S.ot))}
      ${row(`Biggest ${esc(A)} win`, big('A'))}
      ${row(`Biggest ${esc(H)} win`, big('H'))}
      <div class="line" style="margin-top:12px"><button type="button" class="btn" data-mu-again>Run again</button></div>
    </section>`;
  return part === 'ring' ? card : part === 'how' ? how : card + how;
}

// A school picked in either box, the neutral box ticked, or Run again.
function muPicked(el){
  const v = el.value.trim();
  if (v && !knownSchool(v)) return;            // still typing, or a name we don't have
  const k = el.id === 'mu-a' ? 'a' : 'h';
  if (mu[k] === v) return;
  mu[k] = v; mu.seed = 0; muAddress(); muTeamsChanged(); muRun();
}
function muAddress(){
  const q = new URLSearchParams(); q.set('matchup', '');
  if (mu.a) q.set('a', mu.a); if (mu.h) q.set('h', mu.h); if (mu.neutral) q.set('n', '1');
  history.replaceState(null, '', `${location.pathname}?${q.toString().replace(/=(?=&|$)/g, '')}`);
}
document.addEventListener('input', e => { if (ui.matchup && (e.target.id === 'mu-a' || e.target.id === 'mu-h')) muPicked(e.target); });
document.addEventListener('change', e => {
  if (!ui.matchup) return;
  if (e.target.id === 'mu-n'){ mu.neutral = e.target.checked; mu.seed = 0; muAddress(); return muRun(); }
  if (e.target.id === 'mu-a' || e.target.id === 'mu-h') muPicked(e.target);
});
document.addEventListener('click', e => {
  if (!ui.matchup || !e.target.closest) return;
  if (e.target.closest('[data-mu-again]')) return muRun(true);
  // Home and away trade places (Chuck, 2026-10-23).
  if (e.target.closest('[data-mu-swap]')){ [mu.a, mu.h] = [mu.h, mu.a]; mu.seed = 0; muAddress(); muTeamsChanged(); muRun(); }
});
/* ================================================================
   The address bar follows the page.

   Every view already has an address that works when you type it —
   /g/<id>/?tab=box opens that game's box score, ?scores=<week> opens
   that week. What was missing is the other direction: clicking a tab
   changed the page and left the address behind, so copying the link
   from the browser sent people back to where you started.

   Now each view writes its own address as you reach it, and going back
   returns to the one before it.
   ================================================================ */

// The address for the view on screen, built from the same state that drew it.
function addressNow(){
  const p = location.pathname, q = new URLSearchParams(location.search);
  const set = (k, v) => { if (v == null || v === '') q.delete(k); else q.set(k, v); };
  // A game, whether it's the scorer's own page or a viewer's: which tab, and how the play-by-play is filtered.
  const onGame = p.startsWith('/g/') || q.has('game') || q.has('edit') || q.has('tracker') || q.has('gamecast');
  if (onGame){
    set('tab', ui.tab && ui.tab !== 'gamecast' ? ui.tab : null);
    set('plays', ui.tab === 'pbp' && ui.pbp && ui.pbp !== (ui.viewer ? 'scoring' : 'all') ? ui.pbp : null);
  }
  // The Game Tracker names the game it has open, so a refresh comes back to that game rather than the start screen
  // (Chuck, 2026-10-19). Not on the start screen, and not the sample.
  if (q.has('tracker') && !ui.viewer) set('id', !ui.start && g && !g.sample ? g.id : null);
  // "?tracker=&tab=box" is the same page as "?tracker&tab=box" and reads worse, so drop the empty values.
  const s = q.toString().replace(/=(?=&|$)/g, '');
  return `${p}${s ? '?' + s : ''}`;
}

// Arriving on one of these addresses: show what it asks for, before the first draw.
(function(){
  const q = new URLSearchParams(location.search), tab = q.get('tab'), plays = q.get('plays');
  if (['gamecast', 'box', 'pbp', 'team'].includes(tab)) ui.tab = tab;
  if (['all', 'scoring', 'drives'].includes(plays)) ui.pbp = plays;
})();

// Put it in the address bar. A view you'd want to come back from gets its own step in the history;
// a filter on the view you're already looking at just replaces it.
let addrLast = location.href;
function address(step){
  const url = addressNow();
  if (url === location.pathname + location.search) return;
  history[step ? 'pushState' : 'replaceState'](null, '', url);
  addrLast = location.href;
}

// Back and forward: the page is the same document, so nothing reloads — read the address and draw what it says.
addEventListener('popstate', () => {
  addrLast = location.href;
  const q = new URLSearchParams(location.search);
  const tab = q.get('tab'), plays = q.get('plays');
  let drew = false;
  if (['gamecast', 'box', 'pbp', 'team'].includes(tab || 'gamecast')){
    const want = tab || 'gamecast';
    if (ui.tab !== want){ ui.tab = want; drew = true; }
  }
  if (['all', 'scoring', 'drives'].includes(plays) && ui.pbp !== plays){ ui.pbp = plays; drew = true; }
  // A board address with no week on it means this week, so going back to it has to come back here.
  const wkAt = ['scores', 'avctl', 'state'].find(k => q.has(k));
  if (wkAt === 'state' && typeof board !== 'undefined' && (board.cls !== (q.get('class') || '') || board.lg !== (q.get('lg') || ''))){
    board.cls = q.get('class') || ''; board.lg = q.get('lg') || ''; board.seen = null;
    if (ui.week === (q.get(wkAt) || boardDefaultWeek()) && ui.board) return void renderScoreboard();
  }
  if (wkAt && typeof ui.week !== 'undefined'){
    const want = q.get(wkAt) || (typeof boardDefaultWeek === 'function' ? boardDefaultWeek() : weekKey(Date.now()));
    if (ui.week !== want){
      ui.week = want;
      if (typeof renderScores === 'function') renderScores();
      if (typeof renderScoreboard === 'function' && ui.board) return void renderScoreboard();
    }
  }
  const view = q.get('stats') || q.get('avstats') || q.get('statestats') || q.get('lgstats');
  if (view && typeof county !== 'undefined' && county.view !== view){
    county.view = view;
    if (typeof renderCounty === 'function') return void renderCounty();
  }
  if (drew && typeof renderView === 'function') renderView();
});
/* ---------- sample game: made-up teams and plays, typed in shorthand ---------- */
function sampleGame(){
  const A = {name:'North Eagles', mascot:'Eagles', abbr:'NOR', color:'#1F4E9C', roster:{7:'Cole Brandt', 22:'Mason Ortiz', 11:'Tyler Reyes', 84:'Jace Miller', 15:'Luke Dean', 54:'Gavin Hart', 24:'Eli Novak', 90:'Owen Pratt', 72:'Sam Keller'}};
  const H = {name:'South Rams', mascot:'Rams', abbr:'SOU', color:'#8A1C2B', roster:{3:'Brody Kemp', 28:'Isaiah Ford', 1:'Kade Sims', 80:'Nolan Beck', 19:'Ryan Kast', 44:'Drew Lang', 5:'Cam Ward', 97:'Trey Hale'}};
  const s = {id:'sample', sample:2, created:Date.now(), teams:{A, H}, set:{qtr:12, ot:10, firstKick:'H'}, plays:[], clk:{s:156, run:false, at:0}};
  const lines = [
    [720, 'N ball at N32 1-10'], [712, '22-5 @44'], [688, '7-11-14 @5'], [655, '22--2 @97'], [630, '7-inc-84 @5'],
    [624, '7-84-16 @44'], [590, '22-9 @44 @5'], [561, '7-3'], [535, '7-11-23-td'], [535, '15-xp'],
    [535, 'S ball at S20'], [520, '28-4 @54'], [489, '3-sack-7-90'], [470, 'to S'], [470, '3-1-9 @24'],
    [441, 'S punt'], [441, 'N ball at N39'], [418, '22-12 @5 pen N 10 hold 72 np'], [396, '7-int-5-12'],
    [396, 'S ball at N35'], [370, '28-7 @54'], [352, 'pen S 5 fs'], [350, '3-80-12 @24'], [318, '28-21-td'],
    [318, '3-1-no'], [318, 'N ball at N28'], [300, '22-6 @97'], [276, '7-11-31 @5'], [250, '22--1 @44'],
    [226, '7-inc'], [220, '7-84-8 @44'], [185, '15-fg'], [185, 'S ball at S26'], [171, '28-3 @90 @54']];
  const keep = g; g = s;
  try {
    for (const [clk, line] of lines){
      const r = parseQuick(line, replay(s).st);
      if (r && r.play) s.plays.push(JSON.parse(JSON.stringify({...r.play, clk})));
    }
  } finally { g = keep; }
  return s;
}

/* ---------- boot ---------- */
if (PREVIEW_ID) startPreview(PREVIEW_ID);   // ?preview=<id>: a game before kickoff
else if (HOME_PAGE) startHome();             // ?home: the front page, read-only
else if (AV_STAND) startStandings();    // ?standings: the AVCTL's four divisions
else if (LG_STAND) startStandings();    // ?league=<slug>: a league's standings (State › Leagues)
else if (BOARD) startScoreboard();      // ?scores: the week's scoreboard, read-only
else if (BRACKET_PAGE) startBracket();   // ?bracket=4A: bracketology
else if (MATCHUP_PAGE) startMatchup();   // ?matchup: the matchup calculator
else if (PH_PAGE) startPlayoffHistory();  // ?brackets=<year>&class=<c>: past playoff brackets
else if (PLAYER_PAGE) startPlayerPage();  // ?player=<name>&team=<school>: one player's own page
else if (COUNTY_PAGE) startCounty();    // ?stats: the county's season stats, read-only
else if (TEAM_PAGE) startTeamPage();    // ?teams, ?team=<name>: the schools, and each one's record and schedule
// ?edit=<id> is the scorer coming back to their own game, and wins over ?game= — the preview page forwards both.
else if (SCHOOL_CAST) startSchoolCast(SCHOOL_CAST);   // ?gamecast=<school>: that school's current game, for embedding
else if (LIVE_ID && !new URLSearchParams(location.search).has('edit')) startViewer(LIVE_ID); // a shared link: watch that game, read-only
else loadTracker(startTracker);   // the Game Tracker: its tools first, then the game

// The Game Tracker's tools come in their own file (build.py), so no fan's visit downloads them.
function loadTracker(then){
  if (typeof parseQuick === 'function') return then();
  const s = document.createElement('script');
  s.src = TRACKER_JS;
  s.onload = then;
  s.onerror = () => document.body.insertAdjacentHTML('afterbegin', '<p style="margin:0;padding:14px 16px;background:#FDECEC;color:#8A1C2B;font:600 15px/1.4 var(--sans)">The Game Tracker didn’t load. Check your signal, then reload the page.</p>');
  document.head.appendChild(s);
}
function startTracker(){
  // The account connection starts even if something below trips on this device's saved games: without it a phone
  // sees only what it has stored, never the account's games (Chuck, 2026-11-20).
  try {
    load();
    if (db.games.sample && db.games.sample.sample !== 2) db.games.sample = sampleGame();
    seedTeamLibrary();
    seedSchedule();         // the 2026 Butler County schedule, loaded once as scheduled games
    seedOppSchedule();      // and the schedules of the teams they play
    // ?edit=<id>, from the Edit button on a game's own page: open that game here, then tidy the address.
    const EDIT_ID = new URLSearchParams(location.search).get('edit');
    // ?tracker&id=<id>: the game the tracker had open, after a refresh.
    const TRACK_ID = new URLSearchParams(location.search).get('id'), back = !!(TRACK_ID && db.games[TRACK_ID]);
    g = (EDIT_ID && db.games[EDIT_ID]) || (back && db.games[TRACK_ID]) || db.games[db.cur] || Object.values(db.games)[0];
    if (EDIT_ID) history.replaceState(null, '', `${location.pathname}?tracker`);
    if (!g) g = sampleGame();
    // A game asked for by name (Edit, or a refresh of the one open) stays; otherwise the game last saved in the account
    // wins over whatever this device last had open (Chuck, 2026-11-20: it "tries to load an older game").
    // The address's game holds only on a refresh: a bookmark or a tab the phone brought back opens the latest instead.
    const reload = (() => { try { return performance.getEntriesByType('navigation')[0].type === 'reload'; } catch (e) { return false; } })();
    ui.pinned = EDIT_ID ? 'edit' : back && reload ? 'back' : '';
    newestOver();
    // No game under way (the last one is over, or there's only the sample or a box score): the start screen.
    ui.start = !EDIT_ID && !(back && g.id === TRACK_ID && Date.now() - (g.updated || 0) < 6 * 3600e3) && idleGame(g);
    setCurrent();
    refresh();
    if (EDIT_ID && db.games[EDIT_ID]){ if (g.box) boxPop(); }
    else if (EDIT_ID) sync.editId = EDIT_ID;   // not on this device yet: it opens when the account's games arrive
    // ?tracker&open=games (or setup, export, share): from the scorer's buttons on the other pages.
    const OPEN = new URLSearchParams(location.search).get('open');
    if (['games', 'setup', 'export', 'share', 'others'].includes(OPEN)){ history.replaceState(null, '', `${location.pathname}?tracker`); openDialog(OPEN); }
    // ?tracker&box=<game>: Paste box score, from a school's schedule or the scoreboard.
    const BOX_FROM = new URLSearchParams(location.search).get('box');
    if (BOX_FROM != null){ ui.boxFrom = BOX_FROM || null; ui.boxGame = null; history.replaceState(null, '', `${location.pathname}?tracker`); openDialog('box'); }
  } catch (e) { console.error(e); if (!g) g = sampleGame(); try { refresh(); } catch (e2) {} }
  finally { startSync(); }
}

startEmbed();   // ?embed=1: whatever page this is, it is inside someone else's

/* ---------- the offline cache ---------- */
// Keeps the last good copy of the page on the phone, so the tracker opens at a field with no signal. It is
// registered after the page has loaded so it never competes with it, and never on a page embedded in
// someone else's site. sw.js asks the network first, so a new build still wins whenever there is a signal.
if ('serviceWorker' in navigator && !EMBEDDED && window.isSecureContext){
  addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}
// A scorer's phone (games kept here, or signed in on the tracker) fetches the tracker's file on every page, so sw.js
// has this build's copy when the next game is at a field with no signal.
try {
  if (!EMBEDDED && (localStorage.getItem(STORE) || localStorage.getItem('pressbox.scorer')))
    addEventListener('load', () => setTimeout(() => fetch(TRACKER_JS).catch(() => {}), 2500));
} catch (e) {}
