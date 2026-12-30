/* ================================================================
   School logos, borrowed from the Pick 'ems library on the same
   domain (picks.kansasmediarankings.com/logos/teams.json). A school
   with no logo there gets a monogram in its own team color.
   ================================================================ */
// This site's own logos folder first (football.pressrowlive.com/logos), then the Pick 'ems library for the rest.
const LOGO_SRC = ST ? [{base:`/${SITE_ST}/logos/`, list:ST.schools.map(s => ({name:s.n, slug:s.n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''), file:s.l || '', mascot:s.m || '', aliases:s.a || [], color:(s.col || [])[0] || ''}))}] : [{base:DATA ? `${DATA}/logos/` : 'logos/', list:[]}, {base:'https://picks.kansasmediarankings.com/logos/', list:[]}];
const logoLib = {list:ST ? LOGO_SRC[0].list : null, busy:false};   // list: every school from both, for the school-name suggestions
const logoSlug = s => String(s || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
function loadLogos(){
  if (logoLib.list || logoLib.busy || typeof fetch !== 'function') return;
  logoLib.busy = true;
  // Check for a newer list every time (a changed school name or logo shows right away, not after the browser's cache).
  Promise.all(LOGO_SRC.map(src => fetch(src.base + 'teams.json', {cache:'no-cache'}).then(r => r.ok ? r.json() : []).catch(() => [])
    .then(list => { src.list = Array.isArray(list) ? list : []; })))
    .then(() => {
      logoLib.list = LOGO_SRC.flatMap(src => src.list);
      // Two names for one school only merge once the library is here, so anything already filed under the
      // other name has to be filed again — or a school's page finds none of its own games.
      schoolIdx = null;          // keyed by canonical name as well, so it is built again
      // Box scores read before the list came in couldn't tell "Ark City" is Arkansas City: read them again
      // (Chuck, 2026-10-19: every Ark City player was listed under Eisenhower).
      boxCache.clear();
      if (allGames.list) indexGames();
      if (g && R) refresh(); else { renderScoreboard(); renderCounty(); renderTeamPage(); renderStandings(); renderAvHome(); }
    });
}
/* ---------- the school list, for picking a school instead of typing one ----------
   Every school the logo library knows, so a game can't be started against a school that doesn't exist (a typo
   leaves a game with no logo, no roster and its own row in the stats). The list is fetched at runtime, so when
   it hasn't arrived — a cold load on a bad connection — fall back to the schools saved on this device plus
   whatever the game already says, rather than showing an empty list nobody can get past. */
// What this site calls a school, whatever a paste or a paper called it: "Haysville Campus" is Campus.
const schoolName = n => {
  const k = canonSchool(n), t = (logoLib.list || []).find(v => logoSlug(v.name) === k);
  return t ? t.name : n;
};
function schoolList(...keep){
  // This site's own list (logos/teams.json) as the admin keeps it — not the Pick 'Em library, which carries
  // schools that don't belong in these pickers — plus the schools this scorer added or saved as teams.
  const own = typeof schoolsAll === 'function' ? schoolsAll() : (LOGO_SRC[0].list || []).map(t => t.name).filter(Boolean);
  const extra = [...(typeof mySchoolNames === 'function' ? mySchoolNames() : []), ...(typeof savedTeams === 'function' ? savedTeams() : []).map(t => t.name)];
  const byKey = new Map();
  [...own, ...extra, ...keep.filter(Boolean)].forEach(n => { const k = canonSchool(n); if (k && !byKey.has(k)) byKey.set(k, n); });   // one row per school
  return [...byKey.values()].sort((a, b) => a.localeCompare(b));
}
// A school's short name: the admin's own (Schools window), then logos/teams.json ("ArkC" for Arkansas City).
function listAbbr(name){
  const own = typeof schoolAbbr === 'function' ? schoolAbbr(name) : '';
  if (own) return own;
  const k = logoSlug(name);
  const hit = (logoLib.list || []).find(t => t.abbr && (logoSlug(t.name) === k || t.slug === k || (t.aliases || []).some(a => logoSlug(a) === k)));
  return hit ? hit.abbr : '';
}
// A school's color, for a state whose list carries them.
function listColor(name){
  const k = canonSchool(name), hit = ST && k && (logoLib.list || []).find(t => t.color && logoSlug(t.name) === k);
  return hit ? hit.color : '';
}
// A school's mascot from logos/teams.json (.github/kp/mascots.py fills it from KPreps): "Jaguars" for Mill Valley.
function listMascot(name){
  const k = logoSlug(name);
  const hit = (logoLib.list || []).find(t => t.mascot && (logoSlug(t.name) === k || t.slug === k || (t.aliases || []).some(a => logoSlug(a) === k)));
  return hit ? hit.mascot : '';
}
// A school picker: type to find a school on the list, or add one that isn't (pb/28-schools.js does the rest).
function schoolPicker(id, value, label){
  return `<div class="sch-pick"><input class="inp sch-in" id="${esc(id)}" value="${esc(value || '')}" placeholder="${esc(label)}" aria-label="${esc(label)}"
    role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${esc(id)}-sug" autocomplete="off" autocapitalize="words" spellcheck="false">
    <div class="sch-sug" id="${esc(id)}-sug" role="listbox" hidden></div></div>`;
}

// Every place a school's logo might be, best first: the logo map (checked ahead of time across the three sites),
// then the logo lists, then, for a school neither knows, its own name in this site's logos folder. An address
// that failed to load once is skipped from then on.
const LOGO_MISS = new Set(), LOGO_GUESS = new Set();
const STATS_LOGOS = 'https://football.pressrowlive.com/logos/';
function logoUrls(team){
  if (!team) return [];
  const keys = [logoSlug(team.name), logoSlug(team.abbr)].filter(Boolean), out = [];
  if (!ST) keys.forEach(k => { if (LOGO_MAP[k]) out.push(LOGO_MAP[k]); });
  if (logoLib.list){
    const want = new Set(keys);
    LOGO_SRC.forEach(src => {
      const hit = src.list.find(t => t.file && (want.has(t.slug) || want.has(logoSlug(t.name)) || (t.aliases || []).some(a => want.has(logoSlug(a)))));
      if (hit) out.push(src.base + encodeURIComponent(hit.file));   // some file names have spaces
    });
  }
  if (!out.length && team.name && !ST){
    const guesses = [STATS_LOGOS + encodeURIComponent(String(team.name).trim()) + '.png', STATS_LOGOS + logoSlug(team.name) + '.png'];
    guesses.forEach(u => LOGO_GUESS.add(u)); out.push(...guesses);
  }
  return [...new Set(out)].filter(u => !LOGO_MISS.has(u));
}
// A logo that won't load gives way to the next place it might be, then to the monogram: never a broken image.
function logoMiss(img){
  LOGO_MISS.add(img.getAttribute('src'));
  const rest = (img.dataset.alts || '').split('|').filter(u => u && !LOGO_MISS.has(u));
  if (rest.length){ img.dataset.alts = rest.slice(1).join('|'); img.src = rest[0]; }
  else { img.nextElementSibling.hidden = false; img.remove(); }
}
const logoUrl = team => logoUrls(team)[0] || '';
// This site's own logos have a small copy in logos/sm (.github/logos_sm.py), for anything shown 56 pixels or less.
const smallLogo = u => String(u).replace(/^((?:https:\/\/(?:football\.pressrowlive|stats\.kansasmediarankings)\.com\/)?logos\/)(?!sm\/)([^/]+\.png)$/i, '$1sm/$2');
/* ---------- dark mode: team colors and logos too dark for a dark card (as on basketball) ---------- */
function colorLab(c){
  const m = /^#?([0-9a-f]{6})$/i.exec(String(c || '')); if (!m) return null;
  const n = parseInt(m[1], 16), f = u => (u /= 255) > 0.04045 ? ((u + 0.055) / 1.055) ** 2.4 : u / 12.92;
  const r = f(n >> 16 & 255), gn = f(n >> 8 & 255), b = f(n & 255), h = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const x = h((r * .4124 + gn * .3576 + b * .1805) / .95047), y = h(r * .2126 + gn * .7152 + b * .0722), z = h((r * .0193 + gn * .1192 + b * .9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const colorGap = (a, b) => { const A = colorLab(a), B = colorLab(b); return A && B ? Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) : 99; };
const lum = c => { const L = colorLab(c); return L ? L[0] : 50; };
function lift(c){
  if (!darkNow() || lum(c) >= 45) return c;
  const n = parseInt(String(c).replace('#', ''), 16), p = [n >> 16 & 255, n >> 8 & 255, n & 255]; if (Math.max(...p) - Math.min(...p) < 24) return '#8C939D';
  // the same hue at a lighter shade; deep blues lean off purple, the way they look on a dark screen
  const [r, gn, b] = p.map(v => v / 255), M = Math.max(r, gn, b), m = Math.min(r, gn, b), D = M - m; let H = 60 * (M === r ? ((gn - b) / D + 6) % 6 : M === gn ? (b - r) / D + 2 : (r - gn) / D + 4); if (H > 222 && H < 255) H = 220;
  const Sx = Math.min(.8, Math.max(.45, D / (1 - Math.abs(M + m - 1)))), hx = l => { const a = Sx * Math.min(l, 1 - l), f = n => { const k = (n + H / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };
  for (let l = .3; l < .85; l += .02) if (lum(hx(l)) >= 52) return hx(l); return c;
}
// A game's two colors on the dark card: when they come out alike, the visitors' goes light.
const liftPair = (a, h) => { const A = lift(a), H = lift(h); return {A:darkNow() && colorGap(A, H) < 25 ? '#E8EAED' : A, H}; };
const DARK_LOGOS = new Set(["Andover Central.png", "BV West.png", "Berean.png", "Bishop Miege.png", "Bishop Seabury.png", "Bishop Ward.png", "Bluestem.png", "Burlingame.png", "Campus.png", "Central Plains.png", "Chase.png", "Cheney.png", "Concordia.png", "Conway Springs.png", "Derby.png", "El Dorado.png", "Emporia.png", "Fairfield.png", "Frontenac.png", "Goodland.png", "Great Bend.png", "Halstead.png", "Harmon.png", "Haven.png", "Horton.png", "Iola.png", "JC Harmon.png", "Jackson Heights.png", "KShelmet.png", "La Crosse.png", "Lansing.png", "Lawrence Free State.png", "Logan-Rogersville-2.png", "Lyons.png", "Manhattan.png", "Marais des Cygnes Valley.png", "Marion.png", "Minneapolis.png", "Minneola.png", "Moundridge.png", "Ness City.png", "Oakley.png", "Olathe Northwest.png", "Olathe South.png", "Oskaloosa.png", "Paola.png", "Peabody-Burns.png", "Phillipsburg.png", "Piper.png", "Pittsburg.png", "Rock Hills.png", "Rural Vista.png", "Sabetha.png", "Sacred Heart.png", "Salina Central.png", "Shawnee Mission Northwest.png", "Shawnee Mission South.png", "Silver Lake.png", "Smoky Valley.png", "South Haven.png", "South Sumner County.png", "South Sumner.png", "Southeast (Wichita).png", "Southern Cloud.png", "St John's.png", "St Mary's Colgan.png", "St Paul.png", "St Thomas Aquinas.png", "St Xavier.png", "Stafford.png", "Sunrise Christian.png", "Tescott.png", "Union.png", "Victoria.png", "Wellsville.png", "Weskan.png", "Wheatland-Grinnell.png", "Wichita County.png", "Wichita East.png", "Wichita Heights.png", "Wichita Independent.png", "Wichita West.png", "a-m-consolidated.png", "abbott.png", "abernathy.png", "abilene-hawks.png", "abundant-life-christian.png", "ackerly-sands.png", "ada.png", "adams-city.png", "adams.png", "adrian.png", "alamosa.png", "all-saints-episcopal-school.png", "all-saints.png", "allen.png", "alpha-omega-academy.png", "alpine.png", "amherst.png", "anderson-shiro.png", "andress.png", "angleton.png", "anna.png", "anselmo-merna.png", "aquilla.png", "arapaho-butler.png", "arapahoe.png", "arlington-newman-international-academy.png", "aspermont.png", "atonement-academy.png", "aubrey.png", "auburn.png", "aurora-central.png", "aurora.png", "austin-waldorf.png", "austin.png", "avinger.png", "balmorhea.png", "barnsdall.png", "bartlesville.png", "basalt.png", "battle.png", "baytown-lee.png", "bear-creek.png", "beatrice.png", "bellevue-west.png", "bellville-faith-academy.png", "belton.png", "ben-bolt-palito-blano.png", "benavides.png", "bennington.png", "berryhill.png", "big-bend.png", "big-pasture.png", "big-spring.png", "bigtyme-prep-academy.png", "bishop-gorman.png", "bixby.png", "black helmet.png", "blair.png", "blanchard.png", "blue-springs.png", "blum.png", "boerne-champion.png", "boise-city.png", "boles.png", "bonham.png", "borger.png", "boswell.png", "bourbon.png", "bowlegs.png", "boyd.png", "boys-ranch.png", "brackenridge.png", "brashear.png", "brazoswood.png", "bristow.png", "bronte.png", "brooks-academy-of-science-engineering.png", "brownsboro.png", "brownsville-porter.png", "brownsville-veterans-memorial.png", "brownwood.png", "bryson.png", "buckholts.png", "buffalo.png", "bunker.png", "burges.png", "burlington.png", "burwell.png", "byng.png", "bynum.png", "caddo.png", "calallen.png", "calhoun.png", "callisburg.png", "calvin.png", "cambridge.png", "cameron-yoe.png", "cameron.png", "canadian.png", "caney-creek.png", "caney-valley.png", "canon-city.png", "canton.png", "canutillo.png", "capital-city.png", "cardinal-ritter.png", "carroll.png", "cashion.png", "catoosa.png", "cedar-park.png", "cedar-ridge.png", "cedaredge.png", "celeste.png", "center.png", "central-catholic.png", "central-heights.png", "central-springfield.png", "chambers-wheeler-central.png", "chamois.png", "charleston.png", "chavez.png", "cheraw.png", "cheyenne-mountain.png", "chickasha.png", "chico.png", "chisholm-trail-academy.png", "christian-heritage.png", "churchill.png", "cimarron.png", "cinco-ranch.png", "cisco.png", "city-view.png", "clayton.png", "clear-brook.png", "clear-falls.png", "clear-lake-christian-academy.png", "cleburne.png", "clemens.png", "cleveland.png", "clifton.png", "clopton.png", "coal-ridge.png", "cody-kilgore.png", "coleman.png", "colleyville-heritage.png", "collinsville.png", "colorado-academy.png", "colorado.png", "columbine.png", "comstock.png", "concordia-omaha.png", "conifer.png", "connally.png", "conroe.png", "cordell.png", "corpus-christi-wings-homeschool.png", "cotulla.png", "covenant-academy.png", "covenant-classical.png", "crandall.png", "crawford.png", "crest-ridge.png", "crested-butte.png", "crofton.png", "cross-plains.png", "crossroads.png", "crowder.png", "cuba.png", "cy-fair.png", "cypress-christian.png", "cypress-creek.png", "cypress-springs.png", "d-evelyn.png", "dalhart.png", "dallardsville-big-sandy.png", "dallas-lutheran.png", "danbury.png", "dawson.png", "de-beque.png", "dekalb.png", "dekaney.png", "delta.png", "deshler.png", "desoto.png", "detroit.png", "devine.png", "dexter.png", "dibble.png", "dickson.png", "dolores.png", "dora.png", "douglas-county.png", "dripping-springs.png", "dunbar.png", "dynamic-prep.png", "eads.png", "eagle-christian-academy.png", "east-bernard.png", "east-chambers.png", "eastside-early-college.png", "ector.png", "edinburg-north.png", "edinburg.png", "edmond-north.png", "edmond-santa-fe.png", "edna.png", "eisenhower.png", "el-paso-austin.png", "el-paso-del-valle.png", "el-paso-franklin.png", "el-reno.png", "elbert.png", "elk-city.png", "elkhorn.png", "elmore-city-pernell.png", "emerson.png", "episcopal.png", "erick.png", "eugene.png", "eula.png", "euless-trinity.png", "eureka.png", "everman.png", "fabens.png", "fairview.png", "falls-city.png", "fannindel.png", "farmington.png", "farwell.png", "fatima.png", "fayetteville.png", "ferris.png", "fillmore-central.png", "flagler.png", "flatonia.png", "fleming.png", "floresville.png", "follett.png", "ford.png", "forney.png", "forsyth.png", "fort-bend-hightower.png", "fort-bend-kempner.png", "fort-morgan.png", "fort-worth-country-day.png", "fort-worth-harvest-christian.png", "fort-worth-young-men-s-leadership-academy.png", "fossil-ridge.png", "fountain-valley.png", "fox-tech.png", "foyil.png", "fredericktown.png", "freer.png", "friendswood.png", "frisco-liberty.png", "frisco-panther-creek.png", "front-range-baptist.png", "ft-zumwalt-east.png", "ft-zumwalt-north.png", "ganado.png", "garrison.png", "gary.png", "gateway.png", "george-west.png", "giddings.png", "gilpin-county.png", "glencoe.png", "glenn.png", "glenwood-springs.png", "godley.png", "goliad.png", "gore.png", "grace-community.png", "grand-junction.png", "grandview.png", "granite.png", "grape-creek.png", "grayson-christian.png", "greeley-central.png", "green-mountain.png", "greenhill.png", "greenville.png", "grundy-county.png", "gruver.png", "guthrie.png", "hale-center.png", "hallsville.png", "hanna.png", "hannibal.png", "happy.png", "harmony.png", "harper.png", "harrah.png", "harrison.png", "hart.png", "hartington-newcastle.png", "hastings.png", "hawkins.png", "hawley.png", "haworth.png", "hay-springs.png", "hays.png", "hebbronville.png", "hebron.png", "hedley.png", "henrietta-midway.png", "henryetta.png", "herculaneum.png", "heritage-hall.png", "hershey.png", "hi-line.png", "hidalgo-early-college.png", "high-island.png", "hill-country-christian-school-of-austin.png", "hill-country-christian.png", "hill.png", "hobart.png", "holden.png", "holland.png", "holmes.png", "hondo.png", "horizon.png", "houston-austin.png", "houston-king.png", "houston-lamar.png", "houston-nimitz.png", "houston-northside.png", "huckabay.png", "hudson.png", "hulbert.png", "humble.png", "humboldt-table-rock-steinauer.png", "hyannis.png", "idalia.png", "indiahoma.png", "indianola.png", "iredell.png", "james-irwin.png", "jarrell.png", "jasper.png", "jay.png", "jayton.png", "jenks.png", "joaquin.png", "john-cooper.png", "john-marshall.png", "johnson-city-lbj.png", "johnson-county-central.png", "jordan.png", "joshua-christian-academy.png", "kansas.png", "keller.png", "kellyville.png", "kenesaw.png", "kennett.png", "kent-denver.png", "keota.png", "kerens.png", "keys.png", "killeen.png", "kim-branson.png", "kingdom-collegiate-academy.png", "kingwood.png", "kinta.png", "kiowa.png", "kipp-sunnyside.png", "klein-collins.png", "klein-oak.png", "klondike.png", "knob-noster.png", "kress.png", "la-pryor.png", "la-vega.png", "ladue-horton-watkins.png", "lafayette-wildwood.png", "lake-travis.png", "lamar-consolidated.png", "langham-creek.png", "lasara.png", "latta.png", "lawrence-nelson.png", "leander-founders-classical-academy.png", "leander.png", "lee-s-summit-north.png", "lee-s-summit-west.png", "leedey.png", "leflore.png", "legacy-prep-christian-academy.png", "leggett.png", "lehman.png", "leopold.png", "lesterville.png", "levelland.png", "leverett-s-chapel.png", "lewisville.png", "lexington.png", "leyton.png", "liberty-christian.png", "liberty-eylau.png", "liberty-wentzville.png", "liberty.png", "life-oak-cliff.png", "lift-for-life-academy-charter.png", "littleton.png", "lockhart.png", "logos-prep-academy.png", "lometa.png", "london.png", "lone-grove.png", "lone-star-north.png", "lone-star.png", "lone-wolf.png", "long-creek.png", "longmont.png", "loomis.png", "lourdes-central-catholic.png", "lovelady.png", "lucas-christian-academy.png", "lueders-avoca.png", "lufkin.png", "lutheran-north.png", "lutheran-st-charles.png", "lutheran.png", "lyons-decatur-northeast.png", "lyons.png", "magnolia-west.png", "malcolm.png", "malden.png", "mansfield-timberview.png", "manvel.png", "marble-falls.png", "marfa.png", "marietta.png", "mason.png", "mathis.png", "maud.png", "mcalester.png", "mcauley-catholic.png", "mccluer-north.png", "mccollum.png", "mccool-junction.png", "mckinney-boyd.png", "mckinney-christian-academy.png", "mckinney-north.png", "mcleod.png", "mcloud.png", "mcneil.png", "medicine-valley.png", "medina-valley.png", "meeker.png", "mehlville.png", "metro.png", "mexia.png", "miami.png", "midland-legacy.png", "midland.png", "midwest-city.png", "milano.png", "milburn.png", "mile-high-academy.png", "miller-career-academy.png", "miller.png", "minden.png", "mineola.png", "missouri-military-academy.png", "monroe-city.png", "monte-vista.png", "montezuma-cortez.png", "montrose.png", "mooreland.png", "moran.png", "morgan.png", "morris.png", "morton.png", "moulton.png", "mount-pleasant-chapel-hill.png", "mountain-grove.png", "mountain-view.png", "mt-vernon.png", "muenster.png", "mullen.png", "mumford.png", "navarro.png", "navasota.png", "nebraska-city.png", "neligh-oakdale.png", "new-braunfels-christian-academy.png", "new-braunfels.png", "new-diana.png", "new-home.png", "newcastle.png", "ninnekah.png", "niobrara-verdigre.png", "norborne.png", "nordheim.png", "norman.png", "north-central.png", "north-crowley.png", "north-shore.png", "northbrook.png", "northeast-nodaway.png", "northridge.png", "notre-dame-catholic.png", "nueces-canyon.png", "oak-ridge.png", "oakridge.png", "odessa.png", "okay.png", "okemah.png", "oklahoma-bible.png", "oklahoma-christian-school.png", "oklahoma-school-for-the-deaf.png", "olney.png", "omaha-central.png", "omaha-christian.png", "omaha-mercy.png", "onalaska.png", "ore-city.png", "osage.png", "owensville.png", "paetow.png", "pagosa-springs.png", "paint-creek.png", "paint-rock.png", "palisade.png", "palmview.png", "palmyra.png", "palo-duro.png", "pampa.png", "panhandle.png", "pantego-christian.png", "papillion-la-vista.png", "paradise.png", "park-hill-south.png", "parkview-christian.png", "paschal.png", "pattonville.png", "paxton.png", "pearland.png", "perkins-county.png", "permian.png", "perryville.png", "petrolia.png", "pharr-san-juan-alamo-memorial.png", "pharr-san-juan-alamo-north.png", "pierce.png", "pikes-peak-christian.png", "pine-creek.png", "pittsburg.png", "plainview-osmond.png", "plano-east.png", "platte-canyon.png", "platte-county.png", "pleasant-hill.png", "pleasant-hope.png", "pocola.png", "polo.png", "ponderosa.png", "poplar-bluff.png", "porter-consolidated.png", "porum.png", "poteet.png", "pottsboro.png", "prairie.png", "premont.png", "preston.png", "priddy.png", "princeton.png", "pueblo-central.png", "pueblo-south.png", "purcell.png", "quest-forward.png", "rangely.png", "rangeview.png", "raymond-central.png", "raymore-peculiar.png", "raytown-south.png", "red-oak.png", "redwater.png", "reedy.png", "regent-prep.png", "regents-academy.png", "regents.png", "resurrection-christian.png", "rice.png", "richmond.png", "ridge-point.png", "riesel.png", "rockport-fulton.png", "rocksprings.png", "rogers.png", "roma.png", "roosevelt.png", "round-rock.png", "round-top-carmine.png", "rouse.png", "royse-city.png", "rye.png", "sachse.png", "salida.png", "salina.png", "san-antonio-christian.png", "san-antonio-marshall.png", "san-antonio-southwest.png", "san-augustine.png", "san-marcos-baptist-academy.png", "san-marcos.png", "sand-creek.png", "sand-springs.png", "sandhills-valley.png", "sandy-creek.png", "sangre-de-cristo.png", "savannah.png", "savoy.png", "saxony-lutheran.png", "scarborough.png", "schertz-john-paul-ii.png", "seckman.png", "sequoyah-tahlequah.png", "seward.png", "shallowater.png", "sharyland.png", "sheridan.png", "shining-mountain.png", "sidney.png", "sierra-blanca.png", "sierra-grande.png", "sierra.png", "silo.png", "silverton.png", "simla.png", "sinton.png", "slocum.png", "smithson-valley.png", "snook.png", "sonora.png", "soroco.png", "south-hills.png", "south-iron.png", "southcrest-christian.png", "southern-valley.png", "southern.png", "southwest-christian.png", "southwest-legacy.png", "spruce.png", "st-augustine.png", "st-john-xxiii.png", "st-mark-s.png", "st-mary-s.png", "st-michael-s.png", "st-thomas-episcopal.png", "staley.png", "stamford.png", "standley-lake.png", "stargate-school.png", "stephenville-faith.png", "stephenville.png", "stigler.png", "stillwater.png", "stony-point.png", "stratford.png", "stratton.png", "stroud.png", "sulphur-springs.png", "summer-creek.png", "taloga.png", "taylor.png", "telluride.png", "texas-school-for-the-deaf.png", "texas-wind.png", "the-classical-academy.png", "the-colony.png", "the-vanguard-school.png", "the-woodlands-christian-academy.png", "thomas-maclaren.png", "throckmorton.png", "timpson.png", "tmi-episcopal.png", "tolar.png", "tonkawa.png", "travis.png", "trent.png", "trenton.png", "trinity-christian-academy.png", "trinity-christian-leadership.png", "trinity-school-of-texas.png", "tulia.png", "tulsa-central.png", "tushka.png", "tyler-legacy.png", "tyler-street-christian-academy.png", "tyrone.png", "ume-preparatory-academy.png", "union-city.png", "valentine.png", "valley-mills.png", "valley-park.png", "valley.png", "van-horn.png", "vandegrift.png", "vanguard-classical.png", "vashon.png", "vela.png", "verdigris.png", "veritas-academy.png", "vernon.png", "versailles.png", "victoria-faith-academy.png", "waelder.png", "wall.png", "walthill.png", "washington.png", "waskom.png", "watauga-harvest-christian.png", "waukomis.png", "waurika.png", "waynoka.png", "weatherford-christian.png", "weatherford.png", "weleetka.png", "weslaco-east.png", "west-hardin.png", "west-holt.png", "west-orange-stark.png", "west-platte.png", "west-point-beemer.png", "west-sabine.png", "westlake-academy.png", "westminster-christian-academy.png", "westminster.png", "wetumka.png", "wewoka.png", "white-deer.png", "whitehouse.png", "whitharral.png", "wiggins.png", "wilburton.png", "willis.png", "wilson.png", "wimberley.png", "windsor-imperial.png", "windsor.png", "windthorst.png", "winfield.png", "wink.png", "winnsboro.png", "wisdom.png", "wolfe-city.png", "wood-river.png", "woodland-park.png", "woodland.png", "woodlands-college-park.png", "woodson.png", "woodville.png", "woodward.png", "wynot.png"]);   // logos dark enough to sink into a dark card
// Dark or light changed: the styles turn over by themselves; only what the script colors from a team's color is drawn again.
function redrawAll(){ if (typeof g !== 'undefined' && g && R) refresh(); else if (PAGE_Q.has('preview')) renderPreview(); }
document.addEventListener('click', e => {
  if (!(e.target.closest && e.target.closest('#lookbtn'))) return;
  const t = darkNow() ? 'light' : 'dark'; try { localStorage.setItem('pressbox.look', t); } catch (x) {}
  setTheme(t); redrawAll();
});

function teamMark(s, size){ return markFor(g.teams[s], size); }
// Any team's mark, for places that show other games (the scoreboard).
function markFor(t, size){
  let [url, ...alts] = logoUrls(t);
  // The small copy first, and the full logo behind it if the copy isn't there yet.
  // Not for a school with no logo on file, whose addresses are only guesses at its name: a guess is enough misses.
  if (url && size <= 56 && !LOGO_GUESS.has(url)){ const sm = smallLogo(url); if (sm !== url){ alts.unshift(url); url = sm; } }
  const txt = String(t.abbr || t.name || '?').slice(0, size >= 40 ? 4 : 3);
  const fs = Math.max(8, Math.round(size * (txt.length > 3 ? .28 : .36)));
  const mono = hide => `<span class="tmono" aria-hidden="true"${hide ? ' hidden' : ''} style="--tc:${esc(t.color)};width:${size}px;height:${size}px;font-size:${fs}px">${esc(txt)}</span>`;
  if (!url) return mono(false);
  // Only when it's near the screen: the week strip carries every game in the state (300+ logos) and shows five.
  return `<img class="tlogo${DARK_LOGOS.has(decodeURIComponent(url.split('?')[0].split('/').pop())) ? ' lo' : ''}" loading="lazy" decoding="async" src="${esc(url)}" data-alts="${esc(alts.join('|'))}" alt="" width="${size}" height="${size}" style="width:${size}px;height:${size}px"`
    + ` onerror="logoMiss(this)">${mono(true)}`;
}
