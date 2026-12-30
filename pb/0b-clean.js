/* ================================================================
   Bad language (Chuck, 2026-12-30): starred out as it's typed and
   again as it's saved, so none of it reaches anyone else.
   Whole words only, so Hancock, Dickson and Scunthorpe are safe, and
   a word that can be somebody's last name is never on the list: Dick,
   Cock, Cox, Butts, Weiner, Hooker, Gay, Dyke, Coon, Prick, Hoe,
   Boner, Kuntz, Fuchs, Phuc, Bich, Cumming, Crapp, Hell, Ball.
   ================================================================ */
const BAD_END = '(?:s|es|ed|er|ers|in|ing|y)?';
const BAD_WORDS = new RegExp('^(?:' + [
  '(?:mother|mutha|mofo)*f+u+c+k+\\w*', '\\w*(?:mother|bull|clust\\w*|dumb|un)f+u+c+k+\\w*', 'f+c+k+' + BAD_END, 'f+u+k+(?:ed|er|ers|in|ing)', 'p+h+u+c+k+' + BAD_END, 'mofos?', 'stfu', 'gtfo', 'milfs?',
  '(?:bull|horse|dip|dumb|ape|bat|chicken)?s+h+i+t+(?:s|ty|tier|tiest|ted|ting|ter|ters|head|heads|hole|holes|face|bag|bags|show|show\\w*)?',
  '(?:dumb|jack|smart|fat|bad|hard|lard|kick|half|wise)?a+s+s+(?:hole|holes|wipe|wipes|hat|hats|clown|clowns|face)', '(?:dumb|jack|smart|fat|bad|lard)a+s+s+(?:es)?', 'a+s+s+(?:es)?',
  '(?:son\\w*)?b+i+t+c+h+(?:es|ed|in|ing|y|ass)?', 'b+i+a+t+c+h+(?:es)?', 'c+u+n+t+(?:s|y)?', 'twats?', 'p+u+s+s+(?:y|ies)', 'c+o+c+k+s+u+c+k\\w*', 'd+i+c+k+(?:head|heads|wad|wads|less|face|sucker|suckers)', 'cum(?:shot|shots|dump\\w*|slut\\w*)',
  'b+a+s+t+a+r+d+s?', 'w+h+o+r+e+s?', 's+l+u+t+(?:s|ty)?', 'd+o+u+c+h+e+(?:s|bag|bags)?', 'w+a+n+k+(?:er|ers|ing)', 'j+a+c+k+o+f+f', 'jerkoffs?', 'blowjobs?', 'handjobs?', 'rimjobs?', 'dildos?', 'penis(?:es)?', 'vaginas?', 't+i+t+(?:s|ties)', 'boob(?:s|ies)', 'jizz\\w*', 'porn\\w*', 'rapists?', 'raped?', 'p+i+s+s+(?:ed|es|ing|er)?', '(?:god)?d+a+m+n+(?:ed|it)?', 'goddam', 'crap(?:py)?',
  'n+i+g+g+(?:a+|a+s|a+z|e+r+|e+r+s|uh)', 'fag(?:s|got|gots|gy)?', 'k+y+k+e+s?', 'wetbacks?', 'beaners?', 'chinks?', 'trann(?:y|ies)', 'retard(?:s|ed)?', 'towelheads?', 'ragheads?'
].join('|') + ')$');
const BAD_SPACED = /(^|[^\p{L}\d])(f[\s._*-]+u[\s._*-]+c[\s._*-]+k|s[\s._*-]+h[\s._*-]+i[\s._*-]+t|c[\s._*-]+u[\s._*-]+n[\s._*-]+t|n[\s._*-]+i[\s._*-]+g[\s._*-]+g[\s._*-]+[ea][\s._*-]*r?)(?![\p{L}\d])/giu;
// f*ck, sh!t, b1tch, a$$: signs and digits read as letters only inside a word, never at its end, so "SH17" stays a yard line.
const BAD_SIGNS = {'@':'a', '$':'s', '!':'i', '|':'i', '1':'i', '0':'o', '3':'e'};
function badWord(w){
  const s = w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (BAD_WORDS.test(s)) return true;
  if (/^(?:f[*#@!]+(?:c?k)\w*|s[*#]+i?t|sh[*#]+t?|b[*#]+(?:t?ch)\w*|c[*#]+nt|n[*#]+(?:ger|ga)s?|a\$\$(?:hole)?)$/.test(s)) return true;
  if (!/[@$!|103]/.test(s) || !/[a-z].*[a-z]/.test(s)) return false;
  const t = s.replace(/^[!|]+|[!|]+$/g, '').replace(/[@$]|(?<=[a-z@$])[!|103](?=[a-z@$])/g, c => BAD_SIGNS[c]);
  return /^[a-z]+$/.test(t) && BAD_WORDS.test(t);
}
const stars = w => '*'.repeat([...w].length);
const cleanText = s => String(s).replace(BAD_SPACED, (m, a, w) => a + stars(w)).replace(/[\p{L}\d@$!|*#]+/gu, (w, i, all) => w.length > 2 && badWord(w) && !(/^ass$/i.test(w) && /^['’]t/i.test(all.slice(i + 3))) ? stars(w) : w);
// Every piece of text inside a record. The game itself travels as text in `json`, so that is opened and closed again.
function cleanDeep(v, k){
  if (typeof v === 'string'){
    if (k === 'json' && /^[{[]/.test(v)){ try { const o = JSON.parse(v), c = cleanDeep(o); return c === o ? v : JSON.stringify(c); } catch (e) { return v; } }
    return k === 'id' || k === 'owner' || k === 'logo' ? v : cleanText(v);
  }
  if (!v || typeof v !== 'object' || (!Array.isArray(v) && Object.getPrototypeOf(v) !== Object.prototype)) return v;
  let out = v;
  for (const q of Object.keys(v)){ const n = cleanDeep(v[q], q), nq = Array.isArray(v) ? q : cleanText(q);
    if (n !== v[q] || nq !== q){ if (out === v) out = Array.isArray(v) ? [...v] : {...v}; if (nq !== q) delete out[q]; out[nq] = n; } }
  return out;
}
const cleanRec = o => o.kind === 'user' ? o : cleanDeep(o);
// Typed text is cleaned the moment it's entered (Enter, a button, or leaving the box), before anything reads it.
function cleanBoxes(){
  let hit = false;
  document.querySelectorAll('input:not([type]),input[type="text"],textarea').forEach(b => { if (b.readOnly || !b.value) return; const c = cleanText(b.value); if (c !== b.value){ b.value = c; hit = true; b.dispatchEvent(new Event('input', {bubbles:true})); } });
  if (hit && typeof toast === 'function') toast('Bad language was taken out');
}
addEventListener('click', cleanBoxes, true);
addEventListener('change', cleanBoxes, true);
addEventListener('keydown', e => { if (e.key === 'Enter') cleanBoxes(); }, true);
