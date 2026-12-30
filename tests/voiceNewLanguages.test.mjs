// Bengali and Bihari commands, finding the language by itself, small talk, and places by their sound.
import assert from 'node:assert/strict';
import test from 'node:test';
import { detectLanguage, smallTalk, understand, understandLogin } from '../shared/voiceIntent.js';
import { placesBySound } from '../shared/spokenPlace.js';
import { tx } from '../farmer-portal/src/lib/text.js';
import { TALK, whyKey } from '../farmer-portal/src/lib/moreWords.js';
import { inHindiLetters } from '../farmer-portal/src/lib/listen.js';

const COMMANDS = {
  orders: { bn: ['আমার অর্ডার দেখাও', 'অর্ডার'], bh: ['हमार ऑर्डर देखाव', 'हमार ऑर्डर बताईं'] },
  earnings: { bn: ['আমার আয় কত', 'কত টাকা রোজগার হয়েছে'], bh: ['हमार कमाई केतना बा', 'पइसा केतना आइल'] },
  score: { bn: ['আমার স্কোর কত'], bh: ['हमार स्कोर केतना बा'] },
  transport: { bn: ['গাড়ি লাগবে'], bh: ['गाड़ी चाहीं'] },
  complaint: { bn: ['আমার একটা সমস্যা আছে'], bh: ['हमरा दिक्कत बा'] },
  scan: { bn: ['ক্যামেরা খোলো', 'স্ক্যান করুন'], bh: ['कैमरा खोलीं', 'स्कैन करीं'] },
  capture: { bn: ['ছবি তোলো', 'ফটো তুলুন'], bh: ['फोटो खींचीं', 'फोटो लीं'] },
  next: { bn: ['এগিয়ে যান', 'পাবলিশ'], bh: ['आगे बढ़ीं', 'पब्लिश करीं'] },
  close: { bn: ['বন্ধ করো', 'ফিরে যাও'], bh: ['बंद करीं', 'वापस जाईं'] },
  again: { bn: ['আবার করুন'], bh: ['फेर से करीं'] },
  done: { bn: ['শেষ'], bh: ['खतम'] },
  home: { bn: ['আমার ফসল দেখাও'], bh: ['हमार फसल देखाव'] },
  weather: { bn: ['আবহাওয়া কেমন'], bh: ['मौसम कइसन बा'] },
  quiet: { bn: ['থামো'], bh: ['बस'] },
  help: { bn: ['সাহায্য করো'], bh: ['मदद करीं'] },
  mark_ready: { bn: ['মাল তৈরি'], bh: ['माल तइयार बा'] },
  accept_order: { bn: ['অর্ডার গ্রহণ করো'], bh: ['ऑर्डर मंजूर करीं'] },
  reject_order: { bn: ['অর্ডার বাতিল করো'], bh: ['ऑर्डर मना कर दीं'] },
  yes: { bn: ['হ্যাঁ'], bh: ['हँ', 'ठीक बा'] },
  no: { bn: ['না'], bh: ['नाहीं', 'ना'] }
};
for (const [intent, byLang] of Object.entries(COMMANDS)) test(`voice command in Bengali and Bihari: ${intent}`, () => {
  for (const [lang, list] of Object.entries(byLang)) for (const said of list) assert.equal(understand(said, ['yes', 'no'].includes(intent) ? 'offer' : null).intent, intent, `${lang}: ${said}`);
});
test('voice: selling in Bengali and Bihari', () => {
  for (const said of ['আমি পেঁয়াজ বেচব', 'পেঁয়াজ বিক্রি করতে চাই', 'हमरा पियाज बेचे के बा', 'हम प्याज बेचब']) { const r = understand(said); assert.equal(r.intent, 'list', said); assert.equal(r.crop, 'Onion', said); }
  const r = understand('পঞ্চাশ কেজি আলু বিশ টাকায় বেচব');
  assert.deepEqual([r.crop, r.kg, r.price], ['Potato', 50, 20]);
  assert.equal(understand('পেঁয়াজের দাম কত').intent, 'mandi');
  assert.equal(understand('पियाज के दाम का बा').intent, 'mandi');
});
test('voice: finds the language by itself', () => {
  const said = { en: ['yes I have an account', 'sell onion', 'show my orders'], hi: ['mera khata hai', 'मुझे प्याज बेचना है', 'मेरे ऑर्डर दिखाओ'], as: ['মোৰ একাউণ্ট আছে', 'moi piyaj bechim', 'পিয়াজৰ দাম কিমান'], bn: ['আমার একাউন্ট আছে', 'ami bikri korbo', 'হ্যাঁ', 'আমি পেঁয়াজ বেচব'], bh: ['हमार खाता नइखे', 'hamar khata naikhe', 'हमरा पियाज बेचे के बा'] };
  for (const [lang, list] of Object.entries(said)) for (const s of list) for (const now of ['en', 'hi', 'bn']) assert.equal(detectLanguage(s, now), lang, `${s}, app in ${now}`);
  assert.equal(detectLanguage('namaste'), null, 'one shared word does not change the language');
  assert.equal(detectLanguage('9876543210', 'bn'), null);
});
test('voice: login answers in Bengali and Bihari', () => {
  for (const [intent, list] of Object.entries({ yes: ['amar account ache', 'mur account ase', 'mera khata hai', 'হ্যাঁ', 'আমার একাউন্ট আছে', 'ঠিক আছে', 'हँ', 'हमार खाता बा', 'ठीक बा'], no: ['না', 'আমার একাউন্ট নেই', 'ভুল', 'हमार खाता नइखे', 'ना', 'amar account nei', 'mur account nai', 'mera khata nahi hai', 'hamar khata naikhe'], fresh: ['notun account', 'নতুন একাউন্ট', 'नया खाता बनाईं'] })) for (const said of list) assert.equal(understandLogin(said).intent, intent, said);
});
test('voice: small talk gets a friendly answer', () => {
  for (const s of ['hello', 'namaste', 'नमस्ते', 'कैसे हो भाई', 'নমস্কাৰ', 'আপুনি কেনে আছে', 'কেমন আছেন', 'प्रणाम']) assert.equal(smallTalk(s), 'hello', s);
  for (const s of ['thank you', 'धन्यवाद', 'ধন্যবাদ']) assert.equal(smallTalk(s), 'thanks', s);
  for (const s of ['who are you', 'तुम्हारा नाम क्या है', 'তুমি কে', 'আপোনাৰ নাম কি']) assert.equal(smallTalk(s), 'who', s);
  assert.equal(smallTalk('my orders'), '');
});
test('voice: a yes after an offer, but a command stays a command', () => {
  assert.equal(understand('yes', 'offer').intent, 'yes');
  assert.equal(understand('ठीक है ऑर्डर दिखाओ', 'offer').intent, 'orders');
  assert.equal(understand('no', 'offer').intent, 'no');
});
test('voice: every spoken line exists in all five languages', () => {
  const keys = Object.keys(TALK.en);
  for (const lang of ['hi', 'as', 'bn', 'bh']) { assert.deepEqual(Object.keys(TALK[lang]), keys, lang); // "failed" only holds the reason, which has its own line in every language.
    for (const k of keys.filter((x) => x !== 'failed')) assert.notEqual(tx(lang, k), tx('en', k), `${lang} ${k}`); }
  for (const lang of Object.keys(TALK)) for (const [k, line] of Object.entries(TALK[lang])) if (!['sayHelp', 'sayLangs', 'sayWho'].includes(k)) assert.ok(line.length <= 62, `too long to say: ${lang} ${k}`);
  assert.equal(whyKey('The picture hardly moved. Walk slowly around'), 'whyMoved');
  assert.equal(whyKey('The camera is not ready yet.'), 'whyCamera');
  assert.equal(whyKey('Something odd'), 'whyScreen');
  assert.equal(whyKey('Only a closed sack can be seen. Open the sack, go closer and take the photo again.'), 'whySack');
  assert.equal(inHindiLetters('নমস্কাৰ'), 'नमस्कार');
});
test('places are found by their sound, in any script', async () => {
  const first = async (s) => (await placesBySound(s))[0]?.title;
  for (const [title, list] of [['Rangia', ['रंगिया', 'ৰঙিয়া']], ['Nalbari', ['नलबाड़ी', 'নলবাৰী']], ['Guwahati', ['गुवाहाटी', 'গুৱাহাটী', 'গুয়াহাটি', 'gauhati']], ['Tezpur', ['तेजपुर', 'তেজপুৰ', 'তেজপুর']], ['Dibrugarh', ['डिब्रूगढ़', 'ডিব্ৰুগড়']], ['Jorhat', ['যোৰহাট', 'जोरहाट गाँव में']], ['Barpeta', ['बरपेटा']]]) for (const s of list) assert.equal(await first(s), title, s);
  assert.equal(await first('Mumbai'), undefined);
});
