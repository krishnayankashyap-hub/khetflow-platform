// Every spoken command in all six app languages (Haryanvi is written like Hindi).
import assert from 'node:assert/strict';
import test from 'node:test';
import { canActNow, understand } from '../shared/voiceIntent.js';

const COMMANDS = {
  orders: { en: ['show my orders', 'orders'], hi: ['मेरे ऑर्डर दिखाओ', 'ऑर्डर'], hr: ['मेरे ऑर्डर दिखा दे'], as: ['মোৰ অৰ্ডাৰ দেখুৱাওক', 'অৰ্ডাৰ'], pa: ['ਮੇਰੇ ਆਰਡਰ ਦਿਖਾਓ', 'ਆਰਡਰ'], ur: ['میرے آرڈر دکھاؤ', 'آرڈر'] },
  earnings: { en: ['how much did i earn', 'my earnings'], hi: ['मेरी कमाई बताओ', 'पैसा कितना आया'], hr: ['मेरी कमाई कितणी सै'], as: ['মোৰ উপাৰ্জন কিমান'], pa: ['ਮੇਰੀ ਕਮਾਈ ਦੱਸੋ'], ur: ['میری کمائی بتاؤ'] },
  score: { en: ['my score', 'can i get a loan'], hi: ['मेरा स्कोर क्या है'], hr: ['मेरा स्कोर बता'], as: ['মোৰ স্কোৰ কিমান'], pa: ['ਮੇਰਾ ਸਕੋਰ ਦੱਸੋ'], ur: ['میرا اسکور بتاؤ'] },
  transport: { en: ['i need a truck'], hi: ['गाड़ी चाहिए'], hr: ['ट्रक चाहिए'], as: ['গাড়ী লাগে'], pa: ['ਗੱਡੀ ਚਾਹੀਦੀ ਹੈ'], ur: ['گاڑی چاہیے'] },
  complaint: { en: ['i have a problem'], hi: ['मुझे शिकायत करनी है'], hr: ['मन्नै दिक्कत सै'], as: ['মোৰ এটা অভিযোগ আছে'], pa: ['ਮੇਰੀ ਸ਼ਿਕਾਇਤ ਹੈ'], ur: ['مجھے شکایت ہے'] },
  scan: { en: ['open the camera', 'scan my crop'], hi: ['कैमरा खोलो', 'फसल स्कैन करो'], hr: ['कैमरा खोल दे'], as: ['কেমেৰা খোলক', 'স্কেন কৰক'], pa: ['ਕੈਮਰਾ ਖੋਲ੍ਹੋ', 'ਸਕੈਨ ਕਰੋ'], ur: ['کیمرہ کھولو', 'اسکین کرو'] },
  capture: { en: ['take the photo', 'click photo'], hi: ['फोटो लो', 'फोटो खींचो'], hr: ['फोटो खींच ले'], as: ['ফটো তোলক'], pa: ['ਫੋਟੋ ਖਿੱਚੋ'], ur: ['تصویر لو', 'فوٹو کھینچو'] },
  heap: { en: ['big heap'], hi: ['बड़ा ढेर'], hr: ['ढेरी सै'], as: ['ডাঙৰ দ’ম'], pa: ['ਵੱਡਾ ਢੇਰ'], ur: ['بڑا ڈھیر'] },
  next: { en: ['next', 'publish it'], hi: ['आगे बढ़ो', 'पब्लिश करो'], hr: ['आगे चाल'], as: ['আগলৈ যাওক', 'প্ৰকাশ কৰক'], pa: ['ਅੱਗੇ ਜਾਓ'], ur: ['آگے جاؤ', 'شائع کرو'] },
  close: { en: ['go back', 'close this', 'band karo'], hi: ['बंद करो', 'वापस जाओ'], hr: ['पीछे चाल'], as: ['বন্ধ কৰক', 'পিছলৈ যাওক'], pa: ['ਬੰਦ ਕਰੋ', 'ਵਾਪਸ ਜਾਓ'], ur: ['بند کرو', 'واپس جاؤ'] },
  again: { en: ['take it again', 'retake'], hi: ['दोबारा करो', 'फिर से'], hr: ['दुबारा कर'], as: ['আকৌ কৰক'], pa: ['ਦੁਬਾਰਾ ਕਰੋ'], ur: ['دوبارہ کرو'] },
  done: { en: ['finished', 'the heap is finished'], hi: ['खत्म', 'ढेर खत्म हो गया'], hr: ['ढेरी खत्म होगी'], as: ['শেষ হ’ল'], pa: ['ਢੇਰ ਖਤਮ ਹੋ ਗਿਆ'], ur: ['ڈھیر ختم ہو گیا'] },
  home: { en: ['go home', 'show my produce'], hi: ['मेरी फसल दिखाओ'], hr: ['मेरी फसल दिखा'], as: ['মোৰ শস্য দেখুৱাওক'], pa: ['ਮੇਰੀ ਫਸਲ ਦਿਖਾਓ'], ur: ['میری فصل دکھاؤ'] },
  weather: { en: ['how is the weather'], hi: ['मौसम कैसा है'], hr: ['मौसम कैसा सै'], as: ['বতৰ কেনেকুৱা'], pa: ['ਮੌਸਮ ਕਿਵੇਂ ਹੈ'], ur: ['موسم کیسا ہے'] },
  quiet: { en: ['stop listening', 'stop'], hi: ['बस', 'रुको'], hr: ['बस कर'], as: ['থামক'], pa: ['ਬੱਸ ਕਰੋ'], ur: ['بس کرو'] },
  help: { en: ['help me'], hi: ['मदद करो'], hr: ['मदद कर दे'], as: ['সহায় কৰক'], pa: ['ਮਦਦ ਕਰੋ'], ur: ['مدد کرو'] },
  accept_order: { en: ['accept the order'], hi: ['ऑर्डर मंजूर करो'], hr: ['ऑर्डर मंजूर कर दे'], as: ['অৰ্ডাৰ গ্ৰহণ কৰক'], pa: ['ਆਰਡਰ ਮਨਜ਼ੂਰ ਕਰੋ'], ur: ['آرڈر قبول کرو'] },
  reject_order: { en: ['reject the order'], hi: ['ऑर्डर मना कर दो'], hr: ['ऑर्डर मना कर दे'], as: ['অৰ্ডাৰ নাকচ কৰক'], pa: ['ਆਰਡਰ ਰੱਦ ਕਰੋ'], ur: ['آرڈر مسترد کرو'] },
  mark_ready: { en: ['order is ready'], hi: ['माल तैयार है'], hr: ['माल तैयार सै'], as: ['মাল সাজু আছে'], pa: ['ਮਾਲ ਤਿਆਰ ਹੈ'], ur: ['مال تیار ہے'] }
};
for (const [intent, byLang] of Object.entries(COMMANDS)) {
  test(`voice command in six languages: ${intent}`, () => {
    assert.deepEqual(Object.keys(byLang), ['en', 'hi', 'hr', 'as', 'pa', 'ur']);
    for (const [lang, list] of Object.entries(byLang)) for (const said of list) assert.equal(understand(said).intent, intent, `${lang}: ${said}`);
  });
}
test('voice: commands about one crop, in six languages', () => {
  const same = (list, want) => list.forEach((said) => { const got = understand(said); for (const [k, v] of Object.entries(want)) assert.equal(got[k], v, `${said}: ${JSON.stringify(got)}`); });
  same(['sell 50 kg onion at 20 rupees', 'पचास किलो प्याज बीस रुपये में बेचो', 'पचास किलो प्याज बीस रुपये म्हं बेच दे', 'পঞ্চাশ কেজি পিয়াজ বিশ টকাত বেচক', 'ਪੰਜਾਹ ਕਿਲੋ ਪਿਆਜ਼ ਵੀਹ ਰੁਪਏ ਵਿੱਚ ਵੇਚੋ', 'پچاس کلو پیاز بیس روپے میں بیچو'], { intent: 'list', crop: 'Onion', kg: 50, price: 20 });
  same(['onion price', 'प्याज का भाव क्या है', 'পিয়াজৰ দাম কিমান', 'ਪਿਆਜ਼ ਦਾ ਭਾਅ ਕੀ ਹੈ', 'پیاز کا بھاؤ کیا ہے'], { intent: 'mandi', crop: 'Onion' });
  same(['pause onion', 'प्याज रोक दो', 'পিয়াজ বন্ধ কৰক', 'ਪਿਆਜ਼ ਰੋਕ ਦਿਓ', 'پیاز روک دو'], { intent: 'pause_listing', crop: 'Onion' });
  same(['resume onion', 'प्याज फिर चालू करो', 'পিয়াজ আকৌ আৰম্ভ কৰক', 'ਪਿਆਜ਼ ਚਾਲੂ ਕਰੋ', 'پیاز چالو کرو'], { intent: 'resume_listing', crop: 'Onion' });
  same(['remove onion', 'प्याज हटा दो', 'পিয়াজ আঁতৰাওক', 'ਪਿਆਜ਼ ਹਟਾ ਦਿਓ', 'پیاز ہٹا دو'], { intent: 'remove_listing', crop: 'Onion' });
});
test('voice: changes the language by name', () => {
  for (const [said, lang] of [['speak hindi', 'hi'], ['हिंदी में बोलो', 'hi'], ['अंग्रेजी में बोलो', 'en'], ['অসমীয়াত কওক', 'as'], ['ਪੰਜਾਬੀ ਵਿੱਚ ਬੋਲੋ', 'pa'], ['اردو میں بولو', 'ur'], ['हरियाणवी में बोलो', 'hr'], ['assamese', 'as']]) assert.deepEqual(understand(said), { intent: 'language', lang }, said);
});
test('voice: weight and price while the price screen is open', () => {
  const sheet = (said) => understand(said, 'sheet');
  assert.equal(sheet('50 kilo').kg, 50); assert.equal(sheet('50 kilo').price, null);
  assert.equal(sheet('पचास किलो').kg, 50);
  assert.equal(sheet('price 22').price, 22);
  assert.equal(sheet('बाईस रुपये').price, 22);
  assert.equal(sheet('২৫ টকা').price, 25);
  assert.equal(sheet('publish').intent, 'next');
  assert.equal(sheet('हाँ डाल दो').intent, 'next');
  assert.equal(sheet('नहीं').intent, 'no');
  assert.equal(sheet('मेरे ऑर्डर दिखाओ').intent, 'orders', 'other commands still work');
});
test('voice: talk that is not a command does nothing', () => {
  for (const said of ['hello good morning', 'how are you brother', 'आज बहुत गर्मी है', 'thank you very much', 'चाय पियोगे', 'আপোনাৰ নাম কি', 'ਤੁਸੀਂ ਕਿਵੇਂ ਹੋ', 'come here brother', 'खाना खा लिया क्या', 'घर चलो', 'بچے کہاں ہیں', 'ਰੋਟੀ ਖਾ ਲਈ', 'মই ভাত খাম']) assert.equal(understand(said).intent, 'unknown', `${said}: ${JSON.stringify(understand(said))}`);
});
test('voice: never acts early when the sentence could still change', () => {
  for (const said of ['sell onion', 'reject the order', 'accept the order', 'remove onion', 'onion price 20']) assert.equal(canActNow(understand(said)), false, said);
  for (const said of ['orders', 'take the photo', 'बंद करो']) assert.equal(canActNow(understand(said)), true, said);
});
test('voice: a misheard keyword still works', () => {
  for (const [said, intent] of [['मेरी ओर्दर दिखाओ', 'orders'], ['কেমরা', 'scan'], ['ट्रांस्पोर्ट', 'transport'], ['पबलिश', 'next']]) assert.equal(understand(said).intent, intent, said);
});
