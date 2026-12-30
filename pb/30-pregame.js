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
