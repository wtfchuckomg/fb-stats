#!/usr/bin/env python3
"""The nightly rebuild, 3 a.m. Kansas time (.github/workflows/nightly.yml).

Opens the live site in a headless Chrome and lets the site's own code do the work, so every final, record and
player stat comes out exactly as the site works them out (they're replayed from the plays, in JavaScript):

  season.json  every shared game boiled down: teams, score, final or not (team pages, standings, scoreboards)
  stats.json   the numbers from every game with stats (the stats pages)
  g/<id>/      each game's preview page and score card, for links posted on social media
  embed/       the WordPress links, including one for each game with a gamecast

The site reads the database for anything saved after these files were written, so they're never wrong, only
slower to load the longer they go without a rebuild. One read of the shared games a night.

    python3 .github/nightly.py              needs: pip install playwright Pillow, and Chrome
"""
import json, os, subprocess, sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
SITE = os.environ.get('SITE', 'https://football.pressrowlive.com')
sys.path.insert(0, str(REPO / '.github'))

# Runs inside the site's page. ?gamecast= is the page that sets up the database through viewerApi() and nothing
# heavier, so asking viewerApi() again here gets the same connection.
BUILD = r"""
async () => {
  const {fsM, fsdb} = await viewerApi();
  // The logo library knows each school's own name ("Haysville Campus" is Campus): wait for it, up to 15 seconds.
  if (!logoLib.list){ loadLogos(); await new Promise(res => { const t0 = Date.now(), t = setInterval(() => {
    if (logoLib.list || Date.now() - t0 > 15000){ clearInterval(t); res(); } }, 100); }); }
  const started = Date.now();
  const snap = await fsM.getDocs(fsM.query(fsM.collection(fsdb, 'pressbox'), fsM.where('public', '==', true)));
  const list = [];
  snap.forEach(d => {
    const v = d.data(); if (!v || v.deleted || !v.json || v.st) return;   // st: another state's game (/mo/ …), not Kansas's
    try { const x = JSON.parse(v.json); if (x && x.teams && x.teams.A && x.teams.H) list.push(Object.assign(x, {id:d.id})); } catch (e) {}
  });
  const side = T => ({name:T.name, abbr:T.abbr || '', color:T.color || '', mascot:T.mascot || '', rec:T.rec || '', hrec:T.hrec || ''});
  const tracked = x => x.kind !== 'score' && (!!(x.plays && x.plays.length) || !!x.box);
  // the players each game knows, for a school's roster card: names only
  const playersOf = x => {
    const out = {a:[], h:[]};
    try {
      if (x.box){ const b = boxData(x); if (b){ out.a = Object.keys(b.pl.A || {}).filter(n => n !== 'team'); out.h = Object.keys(b.pl.H || {}).filter(n => n !== 'team'); } }
      else if (x.plays && x.plays.length){ const r = replay(x);
        ['A', 'H'].forEach(s => { const roster = x.teams[s].roster || {};
          out[s === 'A' ? 'a' : 'h'] = Object.values(r.S.pl[s] || {}).filter(p => p.n !== 'team').map(p => playerName(rosterGet(roster, p.n, s)) || ('#' + p.n)); }); }
    } catch (e) {}
    return out;
  };
  const season = [], stats = [], cards = [], broken = [];
  list.forEach(x => {
    try {
      const f = finalOf(x);
      const e = {id:x.id, wk:gameWeek(x), date:x.date || '', kind:x.kind || '', a:side(x.teams.A), h:side(x.teams.H),
        fin:!!f.fin, live:!!f.live, status:f.status || '', q:f.q || 0, A:f.score.A, H:f.score.H,
        stats:tracked(x), box:!!x.box, updated:x.updated || 0};
      if (x.opp) e.opp = 1; if (x.sched) e.sched = 1; if (x.per) e.per = x.per; if (x.clk) e.clk = x.clk; if (x.time) e.time = x.time;
      if (e.stats){ const p = playersOf(x); if (p.a.length || p.h.length) e.pl = p; }
      season.push(e);
      if (tracked(x)){
        const n = gameNumbers(x);
        if (n){ const s = {id:x.id, wk:gameWeek(x), date:x.date || '', updated:x.updated || 0, numbers:n}; if (x.opp) s.opp = 1; stats.push(s); }
        const c = shareCard(x); cards.push({id:x.id, t:c.t, s:c.s});
      }
    } catch (err) { broken.push(x.id + ': ' + err.message); }
  });
  // Every player the stats know, with his jersey number from the rosters scorers have shared: one page and one
  // link card each (players.py).
  const rosters = {}, rosterNames = {};
  const rs = await fsM.getDocs(fsM.query(fsM.collection(fsdb, 'pressbox'), fsM.where('public', '==', true), fsM.where('kind', '==', 'roster')));
  // The admin's copies first: any admin edit overrides anything (Chuck, 2026-10-07), so his numbers are the ones kept.
  [...rs.docs].sort((a, b) => (b.data().owner === ADMIN_UID) - (a.data().owner === ADMIN_UID)).forEach(d => {
    const v = d.data(); if (!v || v.deleted || !v.json) return;
    try {
      const r = JSON.parse(v.json), k = canonSchool(r.name), cur = rosters[k] || (rosters[k] = {});
      const book = rosterNames[r.name] || (rosterNames[r.name] = []);
      Object.entries(r.roster || {}).forEach(([no, nm]) => {
        const full = playerName(nm), n = full.toLowerCase();
        if (n && !cur[n]) cur[n] = String(no).split('/')[0];
        if (full && !book.includes(full)) book.push(full);
      });
    } catch (e) {}
  });
  // The same short-name rule the stats pages use, so "Smith" gets Jason Smith's page and not one of his own.
  rosterBook.map = new Map(Object.entries(rosterNames));
  const played = playedNames(stats);
  const P_KEYS = ['pc', 'pa', 'py', 'ptd', 'ru', 'ry', 'rtd', 're', 'rey', 'retd'];
  const pmap = {};
  stats.forEach(s => ['A', 'H'].forEach(side => {
    const sd = s.numbers[side];
    (sd.pl || []).forEach(row => {
      const nm = fullNameOf(sd.name, row.name, played.get(canonSchool(sd.name)));
      if (!nm || nm.startsWith('#') || nm === 'TEAM') return;
      const k = canonSchool(sd.name), key = k + '|' + nm.toLowerCase();
      const p = pmap[key] || (pmap[key] = Object.assign({name:nm, team:schoolName(sd.name), no:(rosters[k] || {})[nm.toLowerCase()] || ''},
        Object.fromEntries(P_KEYS.map(x => [x, 0]))));
      P_KEYS.forEach(x => { p[x] += +row[x] || 0; });
    });
  }));
  return {built:started, season, stats, cards, players:Object.values(pmap), rosters:rosterNames, broken, read:snap.size};
}
"""

# Every playoff game played so far on our own brackets (pb/35-bracket.js), for the schools' playoff histories: the same
# walk bkSchedRefresh() makes, each final in KPreps' bracket shape with the home team as a.
PLAYOFFS = """
() => {
  const NAMES = ['Round 1', 'Regional', 'Sectional', 'Sub-State', 'State'], out = [], was = bk.cls, after = fromYmd(BK_WEEK8_END);
  const one = (cls, r, a, b) => {
    if (!a || !b || a.bye || b.bye) return;
    const want = canonSchool(b.name);
    for (const row of schoolRows(a.name)){
      if (gameDay(row.x) <= after || canonSchool(row.x.teams[row.opp].name) !== want) continue;
      const f = finalOf(row.x); if (!f.fin || !f.score) continue;
      const pa = +f.score[row.side], pb = +f.score[row.opp]; if (pa === pb) continue;
      const aH = row.side === 'H', ot = row.x.per === 'fot' || /OT/.test(f.status || '') || (f.q || 0) > 4;
      out.push({y:2026, c:cls, rd:r + 1, rn:NAMES[r], a:aH ? a.name : b.name, ap:aH ? pa : pb, b:aH ? b.name : a.name, bp:aH ? pb : pa,
        ot:!!ot, ...(row.x.per === 'ff' || (Math.min(pa, pb) === 0 && Math.max(pa, pb) <= 2) ? {ff:true} : {}), ...(row.x.site ? {at:row.x.site} : {})});
      return;
    }
  };
  try {
    for (const cls of BK_CLASSES){
      bk.cls = cls;
      const champs = bkSides(cls).map(slots => {
        let cur = slots;
        for (let r = 0; r < 4; r++){ for (let i = 0; i < cur.length; i += 2) one(cls, r, cur[i], cur[i + 1]); cur = bkAdvance(cur).next; }
        return cur[0] || null;
      });
      one(cls, 4, champs[0], champs[1]);
    }
  } finally { bk.cls = was; }
  return out;
}
"""


def site_playoffs(page):
    """kp/playoffs-site.json from the live brackets, then every school's playoff history rebuilt from it (Chuck,
    2026-11-15). The games arrive a few at a time, so it reads until two looks agree, and never keeps fewer games
    than the file already has."""
    import time
    page.goto(f'{SITE}/?bracket=6A', wait_until='domcontentloaded', timeout=60000)
    page.wait_for_function("typeof bkSides === 'function' && typeof allGames === 'object' && allGames.idx", timeout=90000)
    got, last = [], -1
    for _ in range(12):
        time.sleep(5)
        got = page.evaluate(PLAYOFFS)
        if len(got) == last: break
        last = len(got)
    f = REPO / '.github' / 'kp' / 'playoffs-site.json'
    old = json.loads(f.read_text()) if f.exists() else []
    if len(got) < len(old):
        print(f'playoffs: only {len(got)} games came back (the file has {len(old)}); kept the file')
        return
    f.write_text(json.dumps(got, separators=(',', ':'), ensure_ascii=False))
    subprocess.run([sys.executable, str(REPO / '.github' / 'kp' / 'playoffs.py')], check=True)
    print(f'playoffs: {len(got)} games this season')


def main():
    from playwright.sync_api import sync_playwright
    if '--playoffs' in sys.argv:   # only the playoff histories
        with sync_playwright() as p:
            browser = p.chromium.launch(channel=os.environ.get('CHROME_CHANNEL', 'chrome'))
            site_playoffs(browser.new_page())
            browser.close()
        return
    with sync_playwright() as p:
        browser = p.chromium.launch(channel=os.environ.get('CHROME_CHANNEL', 'chrome'))
        page = browser.new_page()
        page.goto(f'{SITE}/?gamecast=nightly-rebuild&embed=1', wait_until='domcontentloaded', timeout=60000)
        page.wait_for_function("typeof viewerApi === 'function' && typeof gameNumbers === 'function'", timeout=60000)
        out = page.evaluate(BUILD)
        try:
            site_playoffs(page)
        except Exception as e:   # a bad night here never costs the rebuild
            print('playoffs: not rebuilt:', e)
        browser.close()

    for b in out['broken']: print('could not read', b)
    old = json.loads((REPO / 'season.json').read_text()).get('games', []) if (REPO / 'season.json').exists() else []
    # A thin answer is far more likely a hiccup than half the season vanishing: keep yesterday's files instead.
    if len(out['season']) < max(10, int(len(old) * 0.8)):
        sys.exit(f"Only {len(out['season'])} games came back (the files have {len(old)}). Nothing changed.")
    compact = lambda o: json.dumps(o, separators=(',', ':'), ensure_ascii=False)
    (REPO / 'season.json').write_text(compact({'built': out['built'], 'games': out['season']}))
    (REPO / 'stats.json').write_text(compact({'built': out['built'], 'games': out['stats']}))
    # Every school's roster names, for reading a box score's short names ("Smith", "J. Smith") on the stats pages.
    (REPO / 'rosters.json').write_text(compact({'built': out['built'], 'schools': out.get('rosters') or {}}))
    print(f"read {out['read']} shared documents: {len(out['season'])} games, {len(out['stats'])} with stats")

    import previews
    previews.build((c['id'], c['t'], c['s']) for c in out['cards'])
    import players
    players.build(out.get('players') or [])
    # The week ahead: a link card for every game that hasn't kicked off. Games already played come down.
    import pregames
    from datetime import date, timedelta
    today = date.today()
    pregames.build([str(today + timedelta(days=i)) for i in range(8)])
    subprocess.run([sys.executable, str(REPO / '.github' / 'embeds.py')], check=True)


if __name__ == '__main__':
    main()
