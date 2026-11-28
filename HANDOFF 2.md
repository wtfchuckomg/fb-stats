# Handoff — Kansas Media Stats / Press Box

Written 2026-09-26. Everything described here is **pushed and live** unless it says otherwise.

## What this is

**Press Box** is a play-by-play and stats tracker for Kansas high school football, at
**stats.kansasmediarankings.com** (repo `wtfchuckomg/fb-stats`, working copy `~/Desktop/fb stats/github`).
A scorer types each play in shorthand or plain English; the engine replays the whole game from those plays,
so the gamecast, box score, drive chart, player stats and records are all worked out rather than stored.

A second site, **avctlstats.com** (`~/Desktop/avctl-stats`), is built from the same parts for AVCTL fans only
and reads this site's data.

### How it builds

`python3 build.py` glues `pb/*` into a single `index.html` — **both sites** — and stamps `sw.js`.
`PARTS_JS` in build.py is the authoritative order, and every part shares one script scope, so a name
declared twice at the top level takes the whole page down (build.py checks for that).

**After any change under `pb/`, build and push BOTH repos.** The AVCTL site ships the same `index.html`.

## Where the work stands

Nothing is half-finished in the tree. `git status` is clean apart from untracked junk (`.DS_Store`,
`.claude/`, and a pile of `meetings/* 2.json` duplicates that predate this session). Nothing is unpushed.

Three things are **researched or offered but not built** — see Next steps.

## Files changed this session

| File | What changed |
|---|---|
| `pb/3-engine.js` | `fumbleOut()`, `fumbleTwice()`, kickoff-out-of-bounds penalty |
| `pb/4b-quick.js` | `readTail()` for fumble clauses, lateral+fumble, kickoff yards vs return yards |
| `pb/4c-voice.js` | **new** — voice entry, phones only |
| `pb/sw.js` | **new** — offline cache (build.py stamps `__BUILD__` and writes it to both sites) |
| `pb/38-address.js` | **new** — the address bar follows the page |
| `pb/36-turbo.js` | TurboStats import: fumbles, field goals, returns, overtime, tries, score check |
| `pb/8-sync.js` | failed saves are retried (`sync.failed`, `retryFailed()`) |
| `pb/28-schools.js` | school picker works on touch |
| `pb/13-scores.js`, `pb/5-views.js` | record boxes removed from Setup and quick score |
| `pb/1-head.html`, `pb/1d-skins.html` | nothing floats any more |
| `pb/7-sample.js` | registers the service worker |
| `build.py` | builds `sw.js`; part order for the new files |
| `pb/12c-leagues.js` | the four Butler County leagues |
| `.github/kp/leagues.py` | keeps a county school's league whatever its class |

## What changed, in order

1. **Fumble out of bounds beyond a goal line** — `22--5 fum tb`. Touchback through their end zone, safety out
   of your own. It used to award a touchdown.
2. **Two fumbles on one play** — `10-1 fum N rec to N34 fum S34 rec at N35`. The first recovery is a waypoint.
3. **Fumble after a lateral** — was being dropped in silence; the lateral branch never called `withFum`.
4. **School picker on touch** — picking is done on pointerup, not on a click a phone may never send.
5. **Voice entry** (`pb/4c-voice.js`) — a mic on the entry box, phones only. `voiceText()` turns spoken
   numbers into digits; nothing is recorded until Record is pressed.
6. **Offline cache** (`pb/sw.js`) — the app opens at a field with no signal. Network-first with a 3s timeout,
   and the page is revalidated every load so a new build always wins.
7. **TurboStats import** — Augusta at Winfield came in 20-14 against their 21-29. Four faults: fumbles never
   read, returns dropped when a drive summary sat between, no field-goal branch, and overtime never said who
   had the ball first. Now imports exact with nothing skipped.
8. **Imports go live automatically**, and a save that fails is retried when the signal returns.
9. **The address bar follows the page** — `/g/<id>/?tab=box`, `?scores=<week>`, and Back works.
10. **Records are no longer typed in** — they come from the season's results.
11. **Kickoff out of bounds counts as a 5-yard penalty** on the kicking team, however the ball is taken.
12. **Nothing floats** — the menu bar and scoreboard scroll with the page.
13. **The four Butler County leagues** now have pages: the Tri-Valley (Bluestem), the Central Plains
    (Douglass), the Heart of America (Remington) and the South Central Border (Flinthills), which is 8-man.
    `.github/kp/leagues.py` prints the same 15-row table now — it keeps a league holding one of those four
    whatever its class, which means reading KPreps' 8-man pages too, and it takes the "(8-Man)" off a name
    KPreps tags only to tell its own two same-named pages apart.

14. **Topeka High's logo** — the Trojan was already in `logos/` as `Topeka.png`, but the entry was named
    "Topeka" while every source writes "Topeka High". Renamed the entry (alias "Topeka"), which kept the
    key `topeka-high`, so nothing had to be re-filed. "Topeka Seaman" and "Topeka Highland Park" got aliases too.
15. **Space starts and stops the clock** on desktop, when the scorer isn't typing a play (`pb/5-views.js`).
    Chuck confirmed it works.

## Failed attempts — do not repeat

- **`pb/39-rosters.js` (deleted).** I built a shared-roster system without checking: `pb/24-rosters.js`
  already does it. `shareRoster()` publishes each saved roster publicly, `bestRoster()` picks the fullest
  copy across all scorers, `fillSetupRoster()` fills the box automatically. **Rosters are already shared
  across accounts.** The `/rosters` block added to `firestore.rules` was removed with it — nothing needs
  publishing in the Firebase console.
- **`position: static` for the unpinned bars.** `z-index` does nothing on a static box, so the nav lost its
  stacking and the Butler County menu opened *behind* the page. Use `position: relative` — it stays in the
  flow (so it scrolls away) and keeps the stacking.
- **`src` in `saveSetup()`.** Removing the record boxes left the save reading `src`, which only exists in
  `dlgSetup`. Every **Start game** threw before creating the game, so the button did nothing at all. Fixed,
  but it was live for a while.
- **Weighting strength of schedule into the point spread** (earlier in the session). A naive backtest said
  93%; honest leave-one-out said it made the predictor *worse* (75.1% → 72.4%). Thrown away. Only trust
  leave-one-out or walk-forward here.

## Next steps

Nothing open.

## Standing rules

- Push **both** repos after any `pb/` change.
- Verify on the live site with real data, never a harness screenshot presented as his.
- **Click the control you touched before pushing** — three breakages this session came from not doing that.
- KPreps first for schedules and alignments. X and Bound are off limits.
- NFHS over NCAA when they disagree.
