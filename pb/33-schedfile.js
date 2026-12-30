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
