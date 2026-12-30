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
