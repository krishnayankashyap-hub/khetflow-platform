import assert from 'node:assert/strict';
import test from 'node:test';
import { findCrop, guessLanguage, understand } from '../shared/voiceIntent.js';

const list = (crop, kg, price) => ({ intent: 'list', crop, kg, price });
const cases = [
  ['sell 50 kg onions at 12 rupees', list('Onion', 50, 12)],
  ['50 kilo pyaz 12 rupaye me bechna hai', list('Onion', 50, 12)],
  ['मुझे पचास किलो प्याज बारह रुपये में बेचना है', list('Onion', 50, 12)],
  ['मेरे पास दो सौ किलो आलू है, पंद्रह रुपये किलो', list('Potato', 200, 15)],
  ['মই ৫০ কেজি পিয়াজ ১২ টকাত বেচিব খোজোঁ', list('Onion', 50, 12)],
  ['মোৰ পঞ্চাশ কেজি আলু আছে, বেচিব বিচাৰো', list('Potato', 50, null)],
  ['ਮੈਂ ਪੰਜਾਹ ਕਿਲੋ ਟਮਾਟਰ ਵੀਹ ਰੁਪਏ ਵਿੱਚ ਵੇਚਣੇ ਹਨ', list('Tomato', 50, 20)],
  ['مجھے پچاس کلو ٹماٹر بیس روپے میں بیچنا ہے', list('Tomato', 50, 20)],
  ['two quintal potato at 14 rupees', list('Potato', 200, 14)],
  ['twenty five kg tomato', list('Tomato', 25, null)],
  ['sell my carrots', list('Carrot', null, null)],
  ['I have 100 kg cabbage for ₹15', list('Cabbage', 100, 15)],
  ['pyaz ka bhav kya hai', { intent: 'mandi', crop: 'Onion' }],
  ['change onion price to 25', { intent: 'change_price', crop: 'Onion', price: 25 }],
  ['टमाटर का भाव बीस रुपये कर दो', { intent: 'change_price', crop: 'Tomato', price: 20 }],
  ['accept the order', { intent: 'accept_order' }],
  ['ऑर्डर स्वीकार करो', { intent: 'accept_order' }],
  ['reject this order', { intent: 'reject_order' }],
  ['order is ready', { intent: 'mark_ready' }],
  ['माल तैयार है', { intent: 'mark_ready' }],
  ['show my orders', { intent: 'orders' }],
  ['मेरी कमाई कितनी है', { intent: 'earnings' }],
  ['মোৰ স্কোৰ কিমান', { intent: 'score' }],
  ['gaadi chahiye', { intent: 'transport' }],
  ['remove tomato', { intent: 'remove_listing', crop: 'Tomato' }],
  ['open camera', { intent: 'scan' }],
  ['तमातर का भाव क्या है?', { intent: 'mandi', crop: 'Tomato' }],
  ['मुझे पचास किलो प्याज बारेह रुपये किलो में बेचना है।', list('Onion', 50, 12)],
  ['मेरे पास दो क्विंतल आलू है।', list('Potato', 200, null)],
  ['do kilo pyaz bechna hai', list('Onion', 2, null)],
  ['50 kilo tamater 20 rupaye', list('Tomato', 50, 20)],
  ['मेरी गाड़ी में सामान है', { intent: 'transport' }],
  ['hello good morning', { intent: 'unknown' }],
  ['', { intent: 'nothing' }]
];
for (const [said, want] of cases) {
  test(`voice: ${said || '(silence)'}`, () => {
    const got = understand(said);
    for (const [k, v] of Object.entries(want)) assert.equal(got[k], v, `${k} in ${JSON.stringify(got)}`);
  });
}
test('voice: answers to follow-up questions', () => {
  assert.equal(understand('पचास', 'kg').kg, 50);
  assert.equal(understand('बीस रुपये', 'price').price, 20);
  assert.equal(understand('20', 'price').price, 20);
  assert.equal(understand('हाँ', 'confirm').intent, 'yes');
  assert.equal(understand('हाँ, डाल दो।', 'confirm').intent, 'yes');
  assert.equal(understand('दो', 'kg').kg, 2);
  assert.equal(understand('haan ji', 'confirm').intent, 'yes');
  assert.equal(understand('নহয়', 'confirm').intent, 'no');
  assert.equal(understand('nahi', 'confirm').intent, 'no');
  assert.equal(understand('no make it 30 rupees', 'confirm').price, 30);
  assert.equal(findCrop('canada value'), null);
  for (const other of ['mera maal taiyar hai', 'मेरी कमाई कितनी है', 'order dikhao', 'thank you very much', 'mujhe loan chahiye', 'गाड़ी भेजो']) assert.equal(findCrop(other), null, other);
  assert.equal(guessLanguage('মই আলু বেচিম'), 'as');
});
