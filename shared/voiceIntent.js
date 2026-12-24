// Understands what a farmer says in English, Hindi, Haryanvi, Assamese, Bengali, Punjabi or Urdu.
// It never invents a quantity or price: anything not heard is returned as null so the app can ask.

const DIGIT_SETS = ['०१२३४५६७८९', '০১২৩৪৫৬৭৮৯', '੦੧੨੩੪੫੬੭੮੯', '۰۱۲۳۴۵۶۷۸۹', '٠١٢٣٤٥٦٧٨٩'];

const NUMBER_WORDS = {
  1: 'one ek एक এক ইক ਇੱਕ ایک', 2: 'two do दो দুই দুটা ਦੋ دو', 3: 'three teen तीन তিনি তিন ਤਿੰਨ تین', 4: 'four char chaar चार চাৰি চার ਚਾਰ چار',
  5: 'five paanch panch पांच पाँच পাঁচ ਪੰਜ پانچ', 6: 'six chhe chah छह छः छे ছয় ਛੇ چھ', 7: 'seven saat सात সাত ਸੱਤ سات', 8: 'eight aath आठ আঠ আট ਅੱਠ آٹھ',
  9: 'nine nau नौ ন নয় ਨੌਂ نو', 10: 'ten das दस দহ দশ ਦਸ دس', 11: 'eleven gyarah ग्यारह এঘাৰ এগারো ਗਿਆਰਾਂ گیارہ', 12: 'twelve barah बारह বাৰ বারো ਬਾਰਾਂ بارہ',
  13: 'thirteen terah तेरह তেৰ তেরো تیرہ', 14: 'fourteen chaudah चौदह চৈধ্য চৌদ্দ چودہ', 15: 'fifteen pandrah पंद्रह पन्द्रह পোন্ধৰ পনেরো ਪੰਦਰਾਂ پندرہ',
  16: 'sixteen solah सोलह ষোল্ল ষোলো سولہ', 17: 'seventeen satrah सत्रह সোতৰ সতেরো سترہ', 18: 'eighteen atharah अठारह ওঠৰ আঠারো ਅਠਾਰਾਂ اٹھارہ', 19: 'nineteen unnis उन्नीस ঊনৈশ উনিশ انیس',
  20: 'twenty bees बीस বিশ কুৰি কুড়ি ਵੀਹ بیس', 22: 'bais बाईस बाइस বাইশ بائیس', 24: 'chaubis चौबीस চৌবিশ چوبیس', 25: 'pachchis pachis पच्चीस পঁচিশ ਪੱਚੀ پچیس',
  28: 'atthais अट्ठाईस আঠাইশ', 30: 'thirty tees तीस ত্ৰিশ ত্রিশ ਤੀਹ تیس', 35: 'paintis पैंतीस পঁয়ত্ৰিশ', 40: 'forty chalis चालीस চল্লিশ ਚਾਲੀ چالیس', 45: 'paintalis पैंतालीस',
  50: 'fifty pachas pachaas पचास পঞ্চাশ ਪੰਜਾਹ پچاس', 60: 'sixty saath साठ ষাঠি ষাট ਸੱਠ ساٹھ', 70: 'seventy sattar सत्तर সত্তৰ সত্তর ਸੱਤਰ ستر', 75: 'pachattar पचहत्तर',
  80: 'eighty assi अस्सी আশী আশি ਅੱਸੀ اسی', 90: 'ninety nabbe नब्बे নব্বৈ নব্বই ਨੱਬੇ نوے', 150: 'dedhsau डेढ़सौ'
};
const WORD_VALUE = new Map(Object.entries(NUMBER_WORDS).flatMap(([n, words]) => words.split(' ').map((w) => [w, Number(n)])));
const HUNDRED = new Set('hundred sau सौ एकसौ শ শত এশ একশ ਸੌ سو'.split(' '));
const THOUSAND = new Set('thousand hazar hazaar हजार हज़ार হাজাৰ হাজার ਹਜ਼ਾਰ ہزار'.split(' '));
const TENS = new Set([20, 30, 40, 50, 60, 70, 80, 90]);

const UNIT_KG = [
  [/^(kg|kgs|kilo|kilos|kilogram|kilograms|किलो|किलोग्राम|केजी|किग्रा|কেজি|কিলো|কিলোগ্ৰাম|কিলোগ্রাম|ਕਿਲੋ|کلو|کیلو)/, 1],
  [/^(quintal|quintals|kuintal|क्विंटल|कुंतल|কুইণ্টল|কুইন্টাল|ਕੁਇੰਟਲ|کوئنٹل)/, 100],
  [/^(ton|tons|tonne|tonnes|टन|টন|ਟਨ|ٹن)$/, 1000]
];
const SACK = /^(sack|sacks|bag|bags|bori|boriya|boriyan|boriyaan|bora|bore|katta|katte|basta|बोरी|बोरियाँ|बोरियां|बोरिया|बोरा|बोरे|कट्टा|कट्टे|बैग|বস্তা|বস্তাত|বেগ|ব্যাগ|ਬੋਰੀ|ਬੋਰੀਆਂ|ਬੋਰੇ|ਬੈਗ|بوری|بوریاں|بورے|بیگ)/;
const MONEY = /^(rs|₹|rupee|rupees|rupaye|rupaya|rupiya|rupay|rupees?\/kg|taka|toka|tokat|रुपये|रुपए|रुपया|रुपयों|रू|रु|টকা|টকাত|টকাৰ|টাকা|টাকায়|ਰੁਪਏ|ਰੁਪਏ|ਰੁਪਈਏ|روپے|روپیہ)/;

const CROPS = {
  Onion: 'onion onions pyaz pyaaz piaz piyaj kanda प्याज प्याज़ कांदा পিয়াজ পিঁয়াজ পেঁয়াজ পিয়াজ ਪਿਆਜ਼ ਪਿਆਜ ਗੰਢੇ پیاز',
  Tomato: 'tomato tomatoes tamatar bilahi टमाटर বিলাহী টমেটো টমাটো ਟਮਾਟਰ ٹماٹر',
  Potato: 'potato potatoes aloo aaloo aalu alu आलू बटाटा আলু ਆਲੂ آلو',
  'Bitter Gourd': 'karela bittergourd करेला তিতাকেৰেলা কেৰেলা করলা ਕਰੇਲਾ کریلا', 'Bottle Gourd': 'lauki ghiya bottlegourd लौकी घीया জাতিলাও লাও লাউ ਲੌਕੀ ਘੀਆ لوکی',
  Ginger: 'ginger adrak ada अदरक আদা ਅਦਰਕ ادرک', Garlic: 'garlic lahsun lehsun nohoru लहसुन নহৰু ৰসুন রসুন ਲਸਣ لہسن',
  Carrot: 'carrot carrots gajar गाजर গাজৰ গাজর ਗਾਜਰ گاجر', Cauliflower: 'cauliflower gobhi gobi phoolgobhi fulkobi फूलगोभी गोभी ফুলকবি ফুলকপি ਗੋਭੀ گوبھی',
  Cabbage: 'cabbage pattagobhi bandhgobhi bondhakobi पत्तागोभी बंदगोभी বন্ধাকবি বাঁধাকপি ਬੰਦਗੋਭੀ', Spinach: 'spinach palak paleng पालक পালেং পালং ਪਾਲਕ پالک',
  Brinjal: 'brinjal eggplant baingan bengena बैंगन बैगन বেঙেনা বেগুন ਬੈਂਗਣ بینگن', Okra: 'okra ladyfinger bhindi भिंडी ভেণ্ডি ঢেঁড়স ਭਿੰਡੀ بھنڈی',
  Chilli: 'chilli chili mirch mirchi jolokia मिर्च जलकीয়া জলকীয়া মৰিচ মরিচ ਮਿਰਚ مرچ', Peas: 'peas matar मटर মটৰ মটর ਮਟਰ مٹر', Capsicum: 'capsicum shimlamirch शिमलामिर्च কেপচিকাম ਸ਼ਿਮਲਾਮਿਰਚ',
  Banana: 'banana bananas kela kol केला কল কলা ਕੇਲਾ کیلا', Mango: 'mango mangoes aam आम আম ਅੰਬ آم', Papaya: 'papaya papita omita पपीता অমিতা পেঁপে ਪਪੀਤਾ پپیتا',
  Pineapple: 'pineapple ananas अनानास আনাৰস আনারস ਅਨਾਨਾਸ انناس', Orange: 'orange oranges santra komola संतरा কমলা ਸੰਤਰਾ سنترہ', Guava: 'guava amrud amrood अमरूद মধুৰীআম পেয়ারা ਅਮਰੂਦ امرود', Apple: 'apple apples seb सेब আপেল ਸੇਬ سیب'
};
const TWO_WORD_CROPS = [[/bitter gourd|कड़वा करेला/, 'Bitter Gourd'], [/bottle gourd/, 'Bottle Gourd'], [/lady ?finger/, 'Okra'], [/(patta|band|bandh) gobhi|पत्ता गोभी|बंद गोभी|ਬੰਦ ਗੋਭੀ/, 'Cabbage'], [/shimla mirch|शिमला मिर्च/, 'Capsicum'], [/(green|hari|हरी) (chill?i|mirch|मिर्च)/, 'Chilli']];

const has = (words) => new RegExp(`(^|[^\\p{L}\\p{M}])(${words.replace(/ /g, '|')})`, 'u');
const WORDS = {
  yes: /^(yes|yeah|ok|okay|sure|confirm|haan?|han|ha|ji|theek|thik|hoi|hobo|हाँ|हां|हा|जी|ठीक|सही|হয়|হয়|হ'ব|হব|হ্যাঁ|ঠিক|ਹਾਂ|ਠੀਕ|ہاں|جی|ٹھیک)(?=$|[^\p{L}\p{M}])/u,
  no: /^(no|nope|cancel|stop|nahi|nahin|nai|mat|naa|नहीं|नही|ना|मत|रद्द|নহয়|নালাগে|নাই|না|বাতিল|ਨਹੀਂ|ਨਾ|نہیں|نہ)(?=$|[^\p{L}\p{M}])/u,
  sell: has('sell selling list listing bech bikri bechibo bechim daal बेच बिक्री लिस्ट डाल বেচ বিক্ৰী বিক্রি ਵੇਚ بیچ لسٹ'),
  ask: has('what how kya kitna kitne kiman kot क्या कितन कैसा কিমান কত কি ਕੀ ਕਿੰਨ کیا کتن show dikhao दिखा দেখুৱা ਦਿਖਾ دکھا'),
  change: has('change set update badal kar(o|do)? बदल कर सलाও সলনি ਬਦਲ بدل'),
  price: has('price rate bhav bhaav daam dor mandi market भाव दाम रेट मंडी बाजार দাম দৰ দর বজাৰ বাজার মণ্ডি ਭਾਅ ਰੇਟ ਮੰਡੀ بھاؤ دام ریٹ منڈی'),
  accept: has('accept manjoor manzoor lelo स्वीकार मंजूर मंज़ूर গ্ৰহণ গ্রহণ ਮਨਜ਼ੂਰ منظور قبول'),
  reject: has('reject refuse mana अस्वीकार मना নাকচ ਰੱਦ مسترد'),
  ready: has('ready packed taiyar taiyaar tayar pack तैयार पैक সাজু প্ৰস্তুত প্রস্তুত ਤਿਆਰ تیار'),
  remove: has('remove delete hata हटा मिटा আঁতৰ মচি মুছে ਹਟਾ ہٹا'),
  order: has('order orders ऑर्डर आर्डर অৰ্ডাৰ অর্ডার ਆਰਡਰ آرڈر'),
  earnings: has('earn earning earnings income money payment kamai paisa upojon कमाई पैसा पैसे पेमेंट আয় উপাৰ্জন পইচা টাকাপয়সা ਕਮਾਈ ਪੈਸੇ کمائی پیسے'),
  score: has('score khetscore loan credit karz स्कोर लोन कर्ज স্ক\'ৰ স্কোৰ স্কোর ঋণ ਸਕੋਰ ਲੋਨ اسکور قرض'),
  truck: has('truck tempo transport vehicle gaadi gadi milk ट्रक गाड़ी टेंपो टेम्पो ট্ৰাক ট্রাক গাড়ী গাড়ি ਟਰੱਕ ਗੱਡੀ ٹرک گاڑی'),
  scan: has('scan camera photo स्कैन कैमरा फोटो স্কেন কেমেৰা ফটো ਸਕੈਨ ਕੈਮਰਾ اسکین کیمرہ'),
  complaint: has('complaint complain problem shikayat dikkat शिकायत दिक्कत समस्या অভিযোগ সমস্যা ਸ਼ਿਕਾਇਤ شکایت'),
  help: has('help madad मदद সহায় সাহায্য ਮਦਦ مدد')
};
// Keywords that move around the app. Short words must match whole, so that they do not fire inside other words.
const whole = (words) => new RegExp(`(^|[^\\p{L}\\p{M}])(${words.replace(/ /g, '|')})(?=$|[^\\p{L}\\p{M}])`, 'u');
const NAV = {
  quiet: whole('stop bas bus ruko chup quiet sleep बस रुको रुक चुप থওক ৰখক ৰওক থামক মনে ਬੱਸ ਰੁਕੋ ਰੁਕ ਚੁੱਪ بس رکو رک چپ'),
  close: whole('close back exit band bandh wapas vapas peeche piche बंद बन्द वापस वापिस पीछे পিছলৈ উভতি বন্ধ ਬੰਦ ਵਾਪਸ ਪਿੱਛੇ بند واپس پیچھے'),
  next: whole('next publish submit continue aage aagey आगे पब्लिश जमा আগলৈ প্ৰকাশ আগবাঢ়ক পাব্লিচ ਅੱਗੇ ਪਬਲਿਸ਼ آگے شائع پبلش'),
  again: whole('again retake dobara dubara phirse दोबारा दुबारा फिर আকৌ পুনৰ ਦੁਬਾਰਾ ਫਿਰ ਮੁੜ دوبارہ پھر'),
  done: whole('finish finished done khatam khatm खत्म ख़त्म पूरा শেষ হ\'ল ਖ਼ਤਮ ਖਤਮ ਪੂਰਾ ختم پورا'),
  heap: whole('heap pile dher dheri ढेर ढेरी দ\'ম দম ঢেৰ দ’ম ਢੇਰ ڈھیر'),
  few: whole('few items thode थोड़े थोड़ा অলপ কেইটামান ਥੋੜ੍ਹੇ ਥੋੜੇ تھوڑے'),
  photo: has('photo picture tasveer tasvir फोटो फ़ोटो तस्वीर ফটো ছবি ਫੋਟੋ ਤਸਵੀਰ فوٹو تصویر'),
  take: whole('take click capture lo le lelo kheecho khicho khencho लो ले लें लीजिए खींचो खींच खींचें क्लिक खिंचो তোলক তোলা লওক ল\'ব ਖਿੱਚੋ ਖਿੱਚ ਲਓ ਲਵੋ لو لیں کھینچو کھینچیں کلک'),
  home: has('home dashboard produce harvest crops fasal upaj listings फसल उपज होम माल শস্য খেতি উৎপাদন হোম ਫਸਲ ਉਪਜ ਹੋਮ فصل پیداوار ہوم'),
  pause: has('pause hold rok रोक বন্ধ ৰখা ਰੋਕ روک'),
  resume: has('resume start chalu चालू शुरू আৰম্ভ চলাওক ਚਾਲੂ ਸ਼ੁਰੂ چالو شروع'),
  weather: has('weather mausam barish rain मौसम बारिश বতৰ বৰষুণ ਮੌਸਮ ਮੀਂਹ ਬਾਰਿਸ਼ موسم بارش')
};
const LANGUAGE_NAMES = [[/haryanvi|हरियाणवी|হাৰিয়ানভী|ਹਰਿਆਣਵੀ|ہریانوی/, 'hr'], [/hindi|हिंदी|हिन्दी|হিন্দী|হিন্দি|ਹਿੰਦੀ|ہندی/, 'hi'], [/english|angrezi|अंग्रेज़ी|अंग्रेजी|इंग्लिश|ইংৰাজী|ইংৰেজী|ਅੰਗਰੇਜ਼ੀ|انگریزی|انگلش/, 'en'], [/assamese|ax[ao]miya|asamiya|असमिया|অসমীয়া|অসমিয়া|ਅਸਾਮੀ|آسامی/, 'as'], [/punjabi|panjabi|पंजाबी|পাঞ্জাবী|ਪੰਜਾਬੀ|پنجابی/, 'pa'], [/urdu|उर्दू|উৰ্দু|ਉਰਦੂ|اردو/, 'ur']];

export function normalizeSpeech(input = '') {
  let out = String(input).normalize('NFC').toLowerCase();
  DIGIT_SETS.forEach((set) => { out = out.replace(new RegExp(`[${set}]`, 'g'), (d) => String(set.indexOf(d))); });
  return out.replace(/(\d),(?=\d{2,3}\b)/g, '$1').replace(/(\d)([^\d\s.])/gu, '$1 $2').replace(/₹/g, ' ₹ ').replace(/[।,!?;:"()|]/g, ' ').replace(/\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
}

const unitOf = (word) => UNIT_KG.find(([re]) => re.test(word)) || ([soundOf('क्विंटल'), soundOf('kuintal')].includes(soundOf(word)) ? UNIT_KG[1] : null);

// One wrong, missing or extra letter.
function nearlySame(a, b) {
  if (a[0] !== b[0] || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1);
}

// "do" also means "give" in Hindi: "daal do" is not the number two.
const GIVE = new Set(['do', 'दो', 'ਦੋ', 'دو']);

// Turns "pachas", "do sau", "twenty five" into numbers, keeping the other words in place.
function toTokens(textIn) {
  const words = textIn.split(' ').filter(Boolean);
  const out = [];
  words.forEach((w, i) => {
    const prev = out[out.length - 1];
    const joined = typeof prev === 'number';
    if (/^\d+(\.\d+)?$/.test(w)) return out.push(Number(w));
    if (HUNDRED.has(w)) return joined && prev < 100 ? (out[out.length - 1] = prev * 100) : out.push(100);
    if (THOUSAND.has(w)) return joined ? (out[out.length - 1] = prev * 1000) : out.push(1000);
    if (GIVE.has(w) && i > 0 && i === words.length - 1) return out.push(w);
    let v = WORD_VALUE.get(w);
    const next = words[i + 1];
    // A misheard number is accepted only right before "kilo" or "rupees".
    if (v === undefined && w.length >= 4 && next && (unitOf(next) || MONEY.test(next))) {
      const close = [...new Set([...WORD_VALUE].filter(([k]) => k.length >= 4 && nearlySame(w, k)).map(([, n]) => n))];
      if (close.length === 1) [v] = close;
    }
    if (v === undefined) return out.push(w);
    if (joined && ((TENS.has(prev) && v < 10 && /^[a-z]/.test(w)) || (prev >= 100 && prev % 100 === 0 && v < 100))) return (out[out.length - 1] = prev + v);
    return out.push(v);
  });
  return out;
}

// Speech is often spelled slightly wrong ("तमातर" for "टमाटर"), so words are also compared by sound:
// only consonants, with similar ones treated as the same. Indian scripts share one layout in Unicode.
const SOUNDS = 'kkggnccjjnttddnttddnnppbbmyrrlllbsssh';
const LATIN = { kh: 'k', gh: 'g', ch: 'c', jh: 'j', th: 't', dh: 'd', ph: 'p', bh: 'b', sh: 's', z: 'j', f: 'p', v: 'b', w: 'b', q: 'k', x: 'k' };
export function soundOf(word) {
  let out = '';
  for (const ch of word.normalize('NFD').replace(/kh|gh|ch|jh|th|dh|ph|bh|sh|[zfvwqx]/g, (m) => LATIN[m])) {
    const code = ch.codePointAt(0);
    const at = code >= 0x900 && code < 0xA80 ? (code % 0x80) - 0x15 : -1;
    const sound = at >= 0 && at < SOUNDS.length ? SOUNDS[at] : /[b-df-hj-np-tv-z]/.test(ch) ? ch : ch === 'ৰ' ? 'r' : ch === 'ৱ' ? 'b' : '';
    if (sound && sound !== out.at(-1)) out += sound;
  }
  return out;
}

// Last chance for a misheard command, such as "ओर्दर" for "ऑर्डर". Only long, distinct words are used.
const BY_SOUND = Object.entries({
  orders: 'order ऑर्डर অৰ্ডাৰ ਆਰਡਰ', scan: 'camera कैमरा স্কেন কেমেৰা ਕੈਮਰਾ', transport: 'transport ट्रक ट्रांसपोर्ट ট্ৰাক ਟਰੱਕ', complaint: 'complaint शिकायत অভিযোগ ਸ਼ਿਕਾਇਤ',
  earnings: 'earnings উপাৰ্জন', score: 'score स्कोर স্কোৰ ਸਕੋਰ', next: 'publish पब्लिश পাব্লিচ ਪਬਲਿਸ਼'
}).flatMap(([intent, words]) => words.split(' ').map((w) => [soundOf(w), intent])).filter(([sound]) => sound.length >= 3);
const misheard = (s) => BY_SOUND.find(([sound]) => s.split(' ').some((w) => soundOf(w) === sound))?.[1];

export function findCrop(speech) {
  const s = normalizeSpeech(speech);
  const two = TWO_WORD_CROPS.find(([re]) => re.test(s));
  if (two) return two[1];
  const words = s.split(' ');
  for (const [name, list] of Object.entries(CROPS)) {
    if (list.split(' ').some((c) => words.some((w) => (/^[a-z]+$/.test(c) || c.length < 3 ? w === c : w.startsWith(c.normalize('NFC')))))) return name;
  }
  // "band" (close) sounds like "bhindi" (okra), so command words never count as a crop by sound.
  const command = (w) => ['quiet', 'close', 'next', 'again', 'heap', 'take', 'done'].some((k) => NAV[k].test(w));
  const heard = words.map((w) => (/^\d/.test(w) || WORD_VALUE.has(w) || command(w) ? '' : soundOf(w))).filter((w) => w.length >= 3);
  const byCrop = Object.entries(CROPS).find(([, list]) => list.split(' ').some((c) => heard.includes(soundOf(c)) && soundOf(c).length >= 3));
  return byCrop ? byCrop[0] : null;
}

function readAmounts(tokens) {
  let kg = null;
  let price = null;
  let sacks = null;
  const loose = [];
  tokens.forEach((t, i) => {
    if (typeof t !== 'number') return;
    const next = tokens[i + 1];
    const prev = tokens[i - 1];
    const unit = typeof next === 'string' && unitOf(next);
    if (sacks === null && typeof next === 'string' && SACK.test(next)) sacks = t;
    else if (unit && kg === null) kg = t * unit[1];
    else if ((typeof next === 'string' && MONEY.test(next)) || (typeof prev === 'string' && (MONEY.test(prev) || prev === 'at' || prev === '@'))) price ??= t;
    else loose.push(t);
  });
  // "5 sacks of 40 kilos" names the size of one sack. Without a number of sacks, kilos mean the whole weight.
  return sacks !== null && kg !== null ? { sacks, sackKg: kg, kg: sacks * kg, price, loose } : { sacks, sackKg: null, kg, price, loose };
}

const readGrade = (s) => (/(grade|ग्रेड|গ্ৰেড|গ্রেড|ਗਰੇਡ|گریڈ) ?(c|सी|ছি|সি|ਸੀ|سی)(?=$|\s)/.test(s) ? 'C' : /(grade|ग्रेड|গ্ৰেড|গ্রেড|ਗਰੇਡ|گریڈ) ?(b|बी|বি|ਬੀ|بی)(?=$|\s)/.test(s) ? 'B' : null);

// expect tells what the app just asked: 'crop', 'kg', 'price', 'confirm' or null.
// 'sheet' means that a screen with a weight and a price is open.
export function understand(speech, expect = null) {
  const s = normalizeSpeech(speech);
  if (!s) return { intent: 'nothing' };
  const tokens = toTokens(s);
  const crop = findCrop(s);
  const { kg, price, loose, sacks, sackKg } = readAmounts(tokens);
  const slots = { crop, kg, price, grade: readGrade(s), ...(sacks !== null ? { sacks, ...(sackKg ? { sackKg } : {}) } : {}) };
  const hasNumber = kg !== null || price !== null || sacks !== null || loose.length > 0;

  const wordCount = s.split(' ').length;
  const language = !hasNumber && !crop && wordCount <= 7 && LANGUAGE_NAMES.find(([re]) => re.test(s))?.[1];
  if (language) return { intent: 'language', lang: language };
  if (!expect || expect === 'sheet') {
    if (NAV.photo.test(s) && NAV.take.test(s)) return { intent: 'capture' };
    if (wordCount <= 4 && !hasNumber && !crop) {
      if (NAV.quiet.test(s)) return { intent: 'quiet' };
      if (NAV.close.test(s)) return { intent: 'close' };
      if (NAV.done.test(s) && !WORDS.order.test(s)) return { intent: 'done' };
      if (NAV.next.test(s)) return { intent: 'next' };
      if (NAV.heap.test(s)) return { intent: 'heap' };
      if (NAV.few.test(s)) return { intent: 'few' };
      if (NAV.again.test(s)) return { intent: 'again' };
    }
  }
  if (expect === 'sheet') {
    if (hasNumber && !crop) return { intent: 'fill', ...slots, price: price ?? (kg === null && sacks === null ? loose[0] : null) };
    if (WORDS.no.test(s) && !crop) return { intent: 'no' };
    if ((WORDS.yes.test(s) || WORDS.sell.test(s)) && !crop) return { intent: 'next' };
    return understand(speech);
  }

  if (['confirm', 'price'].includes(expect) && !hasNumber) {
    if (WORDS.no.test(s)) return { intent: 'no' };
    if (WORDS.yes.test(s) || WORDS.accept.test(s)) return { intent: 'yes' };
  }
  if (WORDS.no.test(s) && !hasNumber && !crop && s.split(' ').length <= 3) return { intent: 'no' };
  if (expect === 'sacks' && sacks === null && kg === null && loose.length) return { intent: 'fill', ...slots, sacks: loose[0], price: price ?? loose[1] ?? null };
  if (expect === 'kg' && kg === null && loose.length) return { intent: 'fill', ...slots, kg: loose[0], price: price ?? loose[1] ?? null };
  if (expect === 'price' && price === null && (loose.length || kg !== null)) return { intent: 'fill', ...slots, kg: loose.length ? kg : null, price: loose[0] ?? kg };
  if (expect && (crop || hasNumber) && !WORDS.ask.test(s)) return { intent: 'fill', ...slots };

  if (WORDS.reject.test(s) && WORDS.order.test(s)) return { intent: 'reject_order' };
  if (WORDS.accept.test(s) && WORDS.order.test(s)) return { intent: 'accept_order' };
  if (WORDS.ready.test(s) && !hasNumber) return { intent: 'mark_ready' };
  if (WORDS.remove.test(s) && crop) return { intent: 'remove_listing', crop };
  if (crop && !hasNumber && !WORDS.sell.test(s) && !WORDS.ask.test(s) && NAV.pause.test(s)) return { intent: 'pause_listing', crop };
  if (crop && !hasNumber && !WORDS.sell.test(s) && !WORDS.price.test(s) && (NAV.resume.test(s) || NAV.again.test(s))) return { intent: 'resume_listing', crop };
  if (crop && WORDS.price.test(s) && kg === null && !WORDS.sell.test(s)) {
    const value = price ?? loose[0] ?? null;
    return value !== null && !WORDS.ask.test(s) ? { intent: 'change_price', crop, price: value } : { intent: 'mandi', crop };
  }
  if (crop && (WORDS.sell.test(s) || hasNumber)) {
    if (sacks !== null) return { intent: 'list', ...slots, price: price ?? loose[0] ?? null };
    return { intent: 'list', ...slots, kg: kg ?? loose[0] ?? null, price: price ?? (kg === null ? loose[1] : loose[0]) ?? null };
  }
  if (WORDS.score.test(s)) return { intent: 'score' };
  if (WORDS.complaint.test(s)) return { intent: 'complaint' };
  if (WORDS.truck.test(s)) return { intent: 'transport' };
  if (WORDS.scan.test(s)) return { intent: 'scan' };
  if (WORDS.order.test(s)) return { intent: 'orders' };
  if (WORDS.price.test(s)) return { intent: 'mandi', crop };
  if (WORDS.earnings.test(s)) return { intent: 'earnings' };
  if (NAV.weather.test(s)) return { intent: 'weather' };
  if (WORDS.sell.test(s)) return { intent: 'list', ...slots };
  if (NAV.home.test(s) && !crop) return { intent: 'home' };
  if (WORDS.help.test(s)) return { intent: 'help' };
  if (crop) return { intent: 'list', ...slots };
  return { intent: (s.split(' ').length <= 5 && misheard(s)) || 'unknown' };
}

export function guessLanguage(textIn = '', fallback = 'en') {
  if (/[ৰৱ]/.test(textIn)) return 'as';
  if (/[\u0980-\u09FF]/.test(textIn)) return 'as';
  if (/[\u0A00-\u0A7F]/.test(textIn)) return 'pa';
  if (/[\u0600-\u06FF]/.test(textIn)) return 'ur';
  if (/[\u0900-\u097F]/.test(textIn)) return fallback === 'hr' ? 'hr' : 'hi';
  if (/\b(hai|mera|mere|bechna|kilo|rupaye|karo|kya|kitna|dikhao|chahiye)\b/i.test(textIn)) return fallback === 'hr' ? 'hr' : 'hi';
  if (/\b(mur|moi|bechibo|khujo|kiman|asene|toka)\b/i.test(textIn)) return 'as';
  return /[a-z]/i.test(textIn) ? 'en' : fallback;
}

// These need nothing more, so the app can act as soon as the keyword is heard, before the sentence ends.
const AT_ONCE = new Set(['orders', 'earnings', 'score', 'transport', 'complaint', 'scan', 'capture', 'home', 'weather', 'quiet', 'close', 'next', 'again', 'heap', 'few', 'language', 'done']);
export const canActNow = (result) => AT_ONCE.has(result.intent);
