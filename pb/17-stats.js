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

