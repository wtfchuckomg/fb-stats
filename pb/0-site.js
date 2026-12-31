/* ================================================================
   Which site this build is. The same parts build two sites:
   football.pressrowlive.com (kmr) and AVCTLstats.com (avctl), the
   AVCTL's own fans-only site. build.py writes the site's name in for
   __SITE__. The AVCTL site keeps no games of its own: it reads the
   same database and the same nightly files as stats/KMR, so anything
   entered there shows up here too.
   ================================================================ */
const SITE = '__SITE__';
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
const TRACKER_JS = (ST ? '/' : '') + '__TRACKER__';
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
