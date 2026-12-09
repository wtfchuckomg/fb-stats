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
