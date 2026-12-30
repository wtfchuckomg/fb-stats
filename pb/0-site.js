/* ================================================================
   Which site this build is. The same parts build two sites:
   stats.kansasmediarankings.com (kmr) and AVCTLstats.com (avctl), the
   AVCTL's own fans-only site. build.py writes the site's name in for
   __SITE__. The AVCTL site keeps no games of its own: it reads the
   same database and the same nightly files as stats/KMR, so anything
   entered there shows up here too.
   ================================================================ */
const SITE = '__SITE__';
const SITE_AV = SITE === 'avctl';
// The scorer's tools (shorthand, voice, imports, the spreadsheet) are a file of their own, named by build.py.
const TRACKER_JS = '__TRACKER__';
const SITE_NAME = SITE_AV ? 'Ark Valley Chisholm Trail League statistics and leaders' : 'Kansas Media Stats';
const SITE_TITLE = SITE_AV ? 'AVCTL Stats' : 'Kansas Media Stats';   // after the page's own name in a tab's title
// Where the nightly files (season.json, stats.json, schedules, logos, game snapshots) live: stats/KMR builds
// them, so the AVCTL site reads them from there.
const DATA = SITE_AV ? 'https://stats.kansasmediarankings.com' : '';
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
