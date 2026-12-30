// Logging in by voice, in all six app languages (Haryanvi is written like Hindi).
import assert from 'node:assert/strict';
import test from 'node:test';
import { findVehicle, mobileFrom, readDigits, spokenName, understandLogin } from '../shared/voiceIntent.js';
import { bestVoice } from '../farmer-portal/src/lib/listen.js';
import { LOGIN_LANGS, loginLine, spell } from '../farmer-portal/src/lib/loginWords.js';

const LANGS = ['en', 'hi', 'as', 'pa', 'ur', 'hr'];
const ANSWERS = {
  yes: { en: ['yes', 'I have an account', 'that is right', 'correct'], hi: ['हाँ', 'हाँ जी', 'मेरा खाता है', 'सही है', 'haan'], hr: ['हाँ', 'मेरा खाता सै', 'ठीक सै'], as: ['হয়', 'মোৰ একাউণ্ট আছে', 'ঠিক আছে'], pa: ['ਹਾਂ ਜੀ', 'ਮੇਰਾ ਖਾਤਾ ਹੈ', 'ਸਹੀ ਹੈ'], ur: ['ہاں', 'میرا اکاؤنٹ ہے', 'صحیح ہے'] },
  no: { en: ['no', 'I do not have an account', "I don't have one", 'that is not right', 'wrong'], hi: ['नहीं', 'मेरे पास खाता नहीं है', 'गलत है'], hr: ['कोनी', 'मेरा खाता कोनी'], as: ['নাই', 'মোৰ একাউণ্ট নাই', 'নহয়', 'ভুল'], pa: ['ਨਹੀਂ', 'ਮੇਰਾ ਖਾਤਾ ਨਹੀਂ ਹੈ', 'ਗਲਤ ਹੈ'], ur: ['نہیں', 'میرا اکاؤنٹ نہیں ہے', 'غلط ہے'] },
  fresh: { en: ['new account', 'I am new', 'register me'], hi: ['नया खाता', 'नया खाता बनाओ'], hr: ['नया खाता बणा दे'], as: ['নতুন একাউণ্ট', 'নতুন একাউণ্ট খোলক'], pa: ['ਨਵਾਂ ਖਾਤਾ'], ur: ['نیا اکاؤنٹ'] },
  quiet: { en: ['stop'], hi: ['बस', 'रुको'], hr: ['बस कर'], as: ['থামক'], pa: ['ਬੱਸ ਕਰੋ'], ur: ['بس کرو'] }
};
for (const [intent, byLang] of Object.entries(ANSWERS)) {
  test(`login by voice, in six languages: ${intent}`, () => {
    for (const lang of LANGS) for (const said of byLang[lang]) assert.equal(understandLogin(said).intent, intent, `${lang}: ${said}`);
  });
}
test('login by voice: the phone number, digit by digit', () => {
  for (const said of ['98765 43210', '+91 98765 43210', '09876543210', 'my number is nine eight seven six five four three two one zero', 'नौ आठ सात छह पाँच चार तीन दो एक शून्य', '৯৮৭৬৫৪৩২১০', 'ন আঠ সাত ছয় পাঁচ চাৰি তিনি দুই এক শূন্য', 'ਨੌਂ ਅੱਠ ਸੱਤ ਛੇ ਪੰਜ ਚਾਰ ਤਿੰਨ ਦੋ ਇੱਕ ਜ਼ੀਰੋ', 'نو آٹھ سات چھ پانچ چار تین دو ایک صفر']) assert.equal(mobileFrom(readDigits(said)), '9876543210', said);
  assert.equal(readDigits('nine double eight triple zero'), '988000');
  assert.equal(readDigits('nine ate for to'), '9842');
  for (const wrong of ['98765', '1234567890', '98765432101', '']) assert.equal(mobileFrom(readDigits(wrong)), '', wrong);
  assert.equal(spell('9876543210'), '9 8 7 6 5, 4 3 2 1 0');
});
test('login by voice: names, places and vehicles', () => {
  for (const [said, name] of [['my name is Khogen Bora', 'Khogen Bora'], ['मेरा नाम खगेन बोरा है', 'खगेन बोरा'], ['মোৰ নাম খগেন বৰা', 'খগেন বৰা'], ['ਮੇਰਾ ਨਾਮ ਗੁਰਪ੍ਰੀਤ ਸਿੰਘ ਹੈ', 'ਗੁਰਪ੍ਰੀਤ ਸਿੰਘ'], ['میرا نام احمد ہے', 'احمد'], ['আমার নাম রতন দাস', 'রতন দাস'], ['हमार नाम रामू यादव ह', 'रामू यादव'], ['Maya Das', 'Maya Das'], ['I live in Jorhat', 'Jorhat']]) assert.equal(spokenName(said), name);
  for (const [said, type] of [['छोटा ट्रक', 'Mini Truck / Tempo'], ['three wheeler', '3-Wheeler Cargo'], ['ট্ৰেক্টৰ', 'Tractor Trolley'], ['pickup', 'Pickup Van'], ['bicycle', '']]) assert.equal(findVehicle(said), type, said);
});
test('login by voice: every sentence exists in every language', () => {
  assert.deepEqual([...LOGIN_LANGS].sort(), [...LANGS, 'bn', 'bh'].sort());
  const keys = ['button', 'stop', 'listening', 'hello', 'hi', 'nice', 'changed', 'phone', 'more', 'phoneAgain', 'isIt', 'name', 'farm', 'place', 'right', 'secret', 'vehicle', 'which', 'plate', 'password', 'newPassword', 'enter', 'create', 'wait', 'welcome', 'again', 'type', 'bye', 'noMic', 'noHear'];
  const own = { en: /[a-z]/i, hi: /[\u0900-\u097F]/, hr: /[\u0900-\u097F]/, as: /[\u0980-\u09FF]/, pa: /[\u0A00-\u0A7F]/, ur: /[\u0600-\u06FF]/, bn: /[\u0980-\u09FF]/, bh: /[\u0900-\u097F]/ };
  for (const lang of LOGIN_LANGS) for (const key of keys) assert.match(loginLine(lang, key, { digits: '9', what: 'x', why: 'x' }), own[lang], `${lang} ${key}`);
});
test('voice: the most human voice of the phone is chosen', () => {
  const v = (name, lang) => ({ name, lang, voiceURI: name });
  assert.equal(bestVoice([v('eSpeak Hindi', 'hi-IN'), v('Lekha', 'hi-IN'), v('Google हिन्दी', 'hi-IN')], 'hi').name, 'Google हिन्दी');
  assert.equal(bestVoice([v('Lekha', 'hi-IN'), v('Lekha (Enhanced)', 'hi_IN')], 'hr').name, 'Lekha (Enhanced)');
  assert.equal(bestVoice([v('Google US English', 'en-US'), v('Rishi', 'en-IN')], 'en').name, 'Rishi', 'an Indian voice comes first');
  assert.equal(bestVoice([v('Piya', 'bn-IN')], 'as').name, 'Piya', 'Assamese text is read by a Bengali voice');
  assert.equal(bestVoice([v('Aslan', 'asx-XX'), v('Alex', 'en-US')], 'as'), null);
});
