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
