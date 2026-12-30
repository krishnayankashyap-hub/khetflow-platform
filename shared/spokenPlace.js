// Finds a place of Assam by its sound. Speech gives "जोरहाट", "যোৰহাট" or "جورہاٹ", but the list of places has "Jorhat".
// Every script is turned into simple Latin letters, and names that sound nearly the same are compared.
const CONSONANTS = 'k k g g ng c c j j n t t d d n t t d d n n p p b b m y r r l l l b s s s h'.split(' ');
const VOWELS = { 0x05: 'a', 0x06: 'a', 0x07: 'i', 0x08: 'i', 0x09: 'u', 0x0a: 'u', 0x0b: 'ri', 0x0d: 'e', 0x0e: 'e', 0x0f: 'e', 0x10: 'ai', 0x11: 'o', 0x12: 'o', 0x13: 'o', 0x14: 'au' };
const SIGNS = { 0x3e: 'a', 0x3f: 'i', 0x40: 'i', 0x41: 'u', 0x42: 'u', 0x43: 'ri', 0x45: 'e', 0x46: 'e', 0x47: 'e', 0x48: 'ai', 0x49: 'o', 0x4a: 'o', 0x4b: 'o', 0x4c: 'au' };
const URDU = { ا: 'a', آ: 'a', ب: 'b', پ: 'p', ت: 't', ٹ: 't', ث: 's', ج: 'j', چ: 'c', ح: 'h', خ: 'k', د: 'd', ڈ: 'd', ذ: 'j', ر: 'r', ڑ: 'r', ز: 'j', س: 's', ش: 's', ص: 's', ط: 't', ع: 'a', غ: 'g', ف: 'p', ق: 'k', ک: 'k', گ: 'g', ل: 'l', م: 'm', ن: 'n', ں: 'n', و: 'o', ہ: 'h', ھ: '', ی: 'i', ے: 'e', ئ: '', ء: '' };

function toLatin(text) {
  let out = '';
  // Bengali and Assamese write the letter for "rh" with a dot. Taken apart, only the plain letter is left.
  for (const ch of text.normalize('NFD').toLowerCase()) {
    const code = ch.codePointAt(0);
    if (code >= 0x900 && code < 0xa80) {
      const at = code % 0x80;
      const bengali = code >= 0x980 && code < 0xa00;
      // A dot under the letter: "d" becomes "r", and in Bengali "j" becomes "y".
      if (at === 0x3c) { out = out.replace(/da$/, 'ra').replace(/ja$/, bengali ? 'ya' : 'ja'); continue; }
      if (bengali && at === 0x2f) { out += 'ja'; continue; }
      // Taken apart, the Bengali "o" is an "e" and an "a" around the letter.
      if (bengali && at === 0x3e && out.endsWith('e')) { out = `${out.slice(0, -1)}o`; continue; }
      if (ch === 'ৰ') out += 'ra';
      else if (ch === 'ৱ') out += 'ba';
      else if (at >= 0x15 && at <= 0x39) out += `${CONSONANTS[at - 0x15]}a`;
      else if (VOWELS[at]) out += VOWELS[at];
      else if (SIGNS[at]) out = out.replace(/a$/, '') + SIGNS[at];
      else if (at === 0x4d) out = out.replace(/a$/, '');
      else if (at === 0x01 || at === 0x02 || (at === 0x70 && code >= 0xa00)) out += 'n';
      else if (/\s/.test(ch)) out += ' ';
    } else out += URDU[ch] ?? ch;
  }
  return out;
}

// "Guwahati", "Gauhati" and "গুৱাহাটী" become nearly the same letters.
export function placeSound(text) {
  return toLatin(text).replace(/[^a-z ]+/g, '').replace(/ch|c/g, 's').replace(/([kgtdbjsp])h/g, '$1').replace(/ph|f/g, 'p').replace(/[vw]/g, 'b').replace(/z/g, 'j').replace(/x/g, 's').replace(/q/g, 'k')
    .replace(/\by/g, 'j').replace(/y/g, 'i').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/([a-z])\1+/g, '$1').split(' ').map((w) => (w.length > 2 ? w.replace(/a$/, '') : w)).join(' ').replace(/ +/g, ' ').trim().replace(/^g(a|o|au)hati$/, 'gubahati');
}

// How many letters have to change. Vowels are heard less clearly, so they count half.
function difference(a, b, limit) {
  const cost = (ch) => (/[aeiou]/.test(ch) ? 0.5 : 1);
  let row = [0];
  for (let j = 1; j <= b.length; j++) row[j] = row[j - 1] + cost(b[j - 1]);
  for (let i = 1; i <= a.length; i++) {
    const next = [row[0] + cost(a[i - 1])];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + cost(a[i - 1]), next[j - 1] + cost(b[j - 1]), row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : Math.max(cost(a[i - 1]), cost(b[j - 1]))));
    if (Math.min(...next) > limit) return Infinity;
    row = next;
  }
  return row[b.length];
}

const EXTRA = new Set('village gaon town city district assam in i live गांव गाँव गाम गाँवे शहर जिला असम में मे से के का है হয় গাঁও গাঁৱত গাঁৱৰ চহৰ চহৰত জিলা অসম গ্রাম গ্রামে গ্রামের শহর শহরে আসাম জেলা ਪਿੰਡ ਸ਼ਹਿਰ ਵਿੱਚ گاؤں شہر میں'.split(' ').map((w) => w.normalize('NFC')));
let book = null;
const openBook = () => (book ||= import('./assamPlaces.js').then((m) => m.default.map(([title, lat, lon, kind, area]) => ({ title, lat, lon, area, village: kind === 'p', sound: placeSound(title) }))).catch((err) => { book = null; throw err; }));

export async function placesBySound(spoken, howMany = 3) {
  const words = placeSound(String(spoken).normalize('NFC').toLowerCase().split(/[\s,।.]+/).filter((w, i, all) => all.length === 1 || !EXTRA.has(w)).join(' '));
  if (words.length < 3) return [];
  const limit = words.length < 5 ? 0.5 : words.length < 8 ? 1.5 : 2;
  const found = [];
  for (const p of await openBook()) {
    if (Math.abs(p.sound.length - words.length) > 3 || p.sound[0] !== words[0]) continue;
    const far = difference(words, p.sound, limit);
    if (far > limit) continue;
    // A town that gives its district the name comes before a small place with the same name.
    found.push({ p, points: far + (p.village ? 0 : 0.8) - (p.area === p.title ? 0.4 : 0) });
  }
  const seen = new Set();
  return found.sort((a, b) => a.points - b.points).filter(({ p }) => { const key = `${p.title}|${p.area}`; return !seen.has(key) && seen.add(key); }).slice(0, howMany).map(({ p }) => {
    const sub = [p.area, 'Assam'].filter(Boolean).join(', ');
    return { title: p.title, sub, text: `${p.title}, ${sub}`.slice(0, 118), coords: [p.lat, p.lon], kind: 'place' };
  });
}
