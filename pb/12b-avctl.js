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
