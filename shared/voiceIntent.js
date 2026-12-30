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
  yes: /^(yes|yeah|ok|okay|sure|confirm|haan?|han|ha|ji|theek|thik|hoi|hobo|हाँ|हां|हा|जी|ठीक|सही|হয়|হয়|হ'ব|হব|হ্যাঁ|ঠিক|ਹਾਂ|ਠੀਕ|ہاں|جی|ٹھیک|हँ|हं|ह|ठीके|जरूर|আচ্ছা|হ্যা|হাঁ)(?=$|[^\p{L}\p{M}])/u,
  no: /^(no|nope|cancel|stop|nahi|nahin|nai|mat|naa|नहीं|नही|ना|मत|रद्द|নহয়|নালাগে|নাই|না|বাতিল|ਨਹੀਂ|ਨਾ|نہیں|نہ|नइखे|नाहीं|ना|নেই|নয়|চাই না|লাগবে না)(?=$|[^\p{L}\p{M}])/u,
  sell: has('sell selling list listing bech bikri bechibo bechim daal बेच बिक्री लिस्ट डाल বেচ বিক্ৰী বিক্রি ਵੇਚ بیچ لسٹ बेचे बेचब বেচব বেচতে'),
  ask: has('what how kya kitna kitne kiman kot क्या कितन कैसा কিমান কত কি ਕੀ ਕਿੰਨ کیا کتن show dikhao दिखा দেখুৱা ਦਿਖਾ دکھا केतना কেমন কোথায়'),
  change: has('change set update badal kar(o|do)? बदल कर सलाও সলনি ਬਦਲ بدل बदलीं বদলা'),
  price: has('price rate bhav bhaav daam dor mandi market भाव दाम रेट मंडी बाजार দাম দৰ দর বজাৰ বাজার মণ্ডি ਭਾਅ ਰੇਟ ਮੰਡੀ بھاؤ دام ریٹ منڈی'),
  accept: has('accept manjoor manzoor lelo स्वीकार मंजूर मंज़ूर গ্ৰহণ গ্রহণ ਮਨਜ਼ੂਰ منظور قبول নিয়ে নাও নিয়ে নিন নিন'),
  reject: has('reject refuse mana अस्वीकार मना নাকচ ਰੱਦ مسترد ফিরিয়ে ফেরত বাতিল'),
  ready: has('ready packed taiyar taiyaar tayar pack तैयार पैक সাজু প্ৰস্তুত প্রস্তুত ਤਿਆਰ تیار तइयार তৈরি রেডি'),
  remove: has('remove delete hata हटा मिटा আঁতৰ মচি মুছে ਹਟਾ ہٹا हटाव সরিয়ে সরাও সরান'),
  order: has('order orders ऑर्डर आर्डर অৰ্ডাৰ অর্ডার ਆਰਡਰ آرڈر'),
  earnings: has('earn earning earnings income money payment kamai paisa upojon कमाई पैसा पैसे पेमेंट আয় উপাৰ্জন পইচা টাকাপয়সা ਕਮਾਈ ਪੈਸੇ کمائی پیسے पइसा टাকাপয়সা রোজগার উপার্জন টাকা'),
  score: has('score khetscore loan credit karz स्कोर लोन कर्ज স্ক\'ৰ স্কোৰ স্কোর ঋণ ਸਕੋਰ ਲੋਨ اسکور قرض'),
  truck: has('truck tempo transport vehicle gaadi gadi milk ट्रक गाड़ी टेंपो टेम्पो ট্ৰাক ট্রাক গাড়ী গাড়ি ਟਰੱਕ ਗੱਡੀ ٹرک گاڑی'),
  scan: has('scan camera photo स्कैन कैमरा फोटो স্কেন কেমেৰা ফটো ਸਕੈਨ ਕੈਮਰਾ اسکین کیمرہ ক্যামেরা স্ক্যান'),
  complaint: has('complaint complain problem shikayat dikkat शिकायत दिक्कत समस्या অভিযোগ সমস্যা ਸ਼ਿਕਾਇਤ شکایت दिक्कति অসুবিধা নালিশ'),
  help: has('help madad मदद সহায় সাহায্য ਮਦਦ مدد')
};
// Keywords that move around the app. Short words must match whole, so that they do not fire inside other words.
const whole = (words) => new RegExp(`(^|[^\\p{L}\\p{M}])(${words.replace(/ /g, '|')})(?=$|[^\\p{L}\\p{M}])`, 'u');
const NAV = {
  quiet: whole('stop bas bus ruko chup quiet sleep बस रुको रुक चुप থওক ৰখক ৰওক থামক মনে ਬੱਸ ਰੁਕੋ ਰੁਕ ਚੁੱਪ بس رکو رک چپ थाम থামো থামুন চুপ'),
  close: whole('close back exit band bandh wapas vapas peeche piche बंद बन्द वापस वापिस पीछे পিছলৈ উভতি বন্ধ ਬੰਦ ਵਾਪਸ ਪਿੱਛੇ بند واپس پیچھے पाछे बन ফিরে পেছনে'),
  next: whole('next publish submit continue aage aagey आगे पब्लिश जमा আগলৈ প্ৰকাশ আগবাঢ়ক পাব্লিচ ਅੱਗੇ ਪਬਲਿਸ਼ آگے شائع پبلش आगा এগিয়ে এগোও এগোন পরের পাবলিশ প্রকাশ পরবর্তী'),
  again: whole('again retake dobara dubara phirse दोबारा दुबारा फिर আকৌ পুনৰ ਦੁਬਾਰਾ ਫਿਰ ਮੁੜ دوبارہ پھر फेर फेरू আবার'),
  done: whole('finish finished done khatam khatm खत्म ख़त्म पूरा শেষ হ\'ল ਖ਼ਤਮ ਖਤਮ ਪੂਰਾ ختم پورا खतम ख़तम'),
  heap: whole('heap pile dher dheri ढेर ढेरी দ\'ম দম ঢেৰ দ’ম ਢੇਰ ڈھیر ঢিপি গাদা'),
  few: whole('few items thode थोड़े थोड़ा অলপ কেইটামান ਥੋੜ੍ਹੇ ਥੋੜੇ تھوڑے'),
  photo: has('photo picture tasveer tasvir फोटो फ़ोटो तस्वीर ফটো ছবি ਫੋਟੋ ਤਸਵੀਰ فوٹو تصویر'),
  take: whole('take click capture lo le lelo kheecho khicho khencho लो ले लें लीजिए खींचो खींच खींचें क्लिक खिंचो তোলক তোলা লওক ল\'ব ਖਿੱਚੋ ਖਿੱਚ ਲਓ ਲਵੋ لو لیں کھینچو کھینچیں کلک लीं खींचीं তোলো তুলুন তোল তোলেন'),
  home: has('home dashboard produce harvest crops fasal upaj listings फसल उपज होम माल শস্য খেতি উৎপাদন হোম ਫਸਲ ਉਪਜ ਹੋਮ فصل پیداوار ہوم ফসল'),
  pause: has('pause hold rok रोक বন্ধ ৰখা ਰੋਕ روک'),
  resume: has('resume start chalu चालू शुरू আৰম্ভ চলাওক ਚਾਲੂ ਸ਼ੁਰੂ چالو شروع'),
  weather: has('weather mausam barish rain मौसम बारिश বতৰ বৰষুণ ਮੌਸਮ ਮੀਂਹ ਬਾਰਿਸ਼ موسم بارش मउसम बरखा আবহাওয়া বৃষ্টি')
};
const LANGUAGE_NAMES = [[/bhojpuri|bihari|भोजपुरी|बिहारी|ভোজপুৰী|ভোজপুরি|বিহাৰী|বিহারি/, 'bh'], [/bengali|bangla|बंगाली|बांग्ला|बंगला|বাংলা|বাঙালি|বাঙালী|বঙালী/, 'bn'], [/haryanvi|हरियाणवी|হাৰিয়ানভী|ਹਰਿਆਣਵੀ|ہریانوی/, 'hr'], [/hindi|हिंदी|हिन्दी|হিন্দী|হিন্দি|ਹਿੰਦੀ|ہندی/, 'hi'], [/english|angrezi|अंग्रेज़ी|अंग्रेजी|इंग्लिश|ইংৰাজী|ইংৰেজী|ਅੰਗਰੇਜ਼ੀ|انگریزی|انگلش/, 'en'], [/assamese|ax[ao]miya|asamiya|असमिया|অসমীয়া|অসমিয়া|ਅਸਾਮੀ|آسامی/, 'as'], [/punjabi|panjabi|पंजाबी|পাঞ্জাবী|ਪੰਜਾਬੀ|پنجابی/, 'pa'], [/urdu|उर्दू|উৰ্দু|ਉਰਦੂ|اردو/, 'ur']];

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
  // The app has just offered something, such as "shall I accept it?". A command still counts as a command.
  if (expect === 'offer') {
    const r = understand(speech);
    return r.intent === 'unknown' && !hasNumber && !crop && WORDS.yes.test(s) ? { intent: 'yes' } : r;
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

// Which language is spoken? Everyday words decide. English speech engines write the other languages in English letters,
// so those spellings are here too. Words that belong to only one language count double.
const TELLS = {
  en: ['my i the have want sell show open price please what is and account order number yes am'],
  hi: ['mera meri mere mujhe hai hain nahi nahin kya kitna kitne kitni bechna chahiye haan karo dikhao batao kholo bolo aap hoon मेरा मेरी मेरे मुझे है हैं नहीं क्या कितना कितने कितनी बेचना चाहिए हाँ हां करो दिखाओ बताओ खोलो आप हूँ हूं', 'बेचना'],
  bh: ['ba हम के', 'hamar hamaar humar hamra bani baani rauwa raua rauaa naikhe kaisan bechab batav dekhav baate khatir हमार हमरा बा बानी रउआ रउवा राउर नइखे कइसन कइसे बेचब बेचे बताव बताईं देखाव देखाईं बाटे बाटी बड़ुए खातिर कवन केतना'],
  as: ['ase asey nai apuni', 'mur moi moy nohoi kiman bechim bechibo khujo khuju dekhuwaok khulok asene toka মোৰ মোর মই কিমান বেচিম বেচিব আছোঁ নালাগে নহয় আপোনাৰ কওক খোলক দেখুৱাওক বিলাহী পিয়াজ'],
  bn: ['ache nei', 'amar ami apni amake koto bikri korbo korun dekhao dekhan kholo bolun hyan আমার আমি আমাকে আপনি আপনার কত করব করবো করুন দেখান দেখাও বিক্রি হ্যাঁ নেই খুলুন খোলো বলুন চাই টাকায় পেঁয়াজ দিন']
};
const TELL = Object.fromEntries(Object.entries(TELLS).map(([lang, [one, two = '']]) => [lang, new Map([...one.split(' ').map((w) => [w, 1]), ...two.split(' ').filter(Boolean).map((w) => [w, 2])].map(([w, n]) => [w.normalize('NFC'), n]))]));

// Gives a language, or null when the words do not tell.
export function detectLanguage(speech, now = 'en') {
  const s = normalizeSpeech(speech);
  const words = s.split(' ').filter(Boolean);
  const points = Object.fromEntries(Object.entries(TELL).map(([lang, map]) => [lang, words.reduce((sum, w) => sum + (map.get(w) || 0), 0)]));
  // These two letters exist only in Assamese.
  if (/[ৰৱ]/.test(s)) points.as += 3;
  const [best, score] = Object.entries(points).sort((a, b) => b[1] - a[1] || Number(b[0] === now) - Number(a[0] === now))[0];
  if (score > 0) return best;
  if (/[\u0980-\u09FF]/.test(s)) return ['as', 'bn'].includes(now) ? now : null;
  if (/[\u0900-\u097F\u0600-\u06FF\u0A00-\u0A7F]/.test(s)) return ['hi', 'bh', 'hr'].includes(now) ? now : 'hi';
  return null;
}

export function guessLanguage(textIn = '', fallback = 'en') {
  const found = detectLanguage(textIn, fallback);
  // Haryanvi is written like Hindi.
  if (found) return found === 'hi' && fallback === 'hr' ? 'hr' : found;
  return /[\u0980-\u09FF]/.test(textIn) ? 'as' : fallback;
}

const AT_ONCE = new Set(['orders', 'earnings', 'score', 'transport', 'complaint', 'scan', 'capture', 'home', 'weather', 'quiet', 'close', 'next', 'again', 'heap', 'few', 'language', 'done']);
export const canActNow = (result) => AT_ONCE.has(result.intent);

// Friendly talk that is not a command. Gives hello, thanks, who, or ''.
const CHAT = [
  ['thanks', /thank|shukriya|dhanyava?a?d|dhonnobad|धन्यवाद|शुक्रिया|ধন্যবাদ|ধন্যবাদ|ਧੰਨਵਾਦ|شکریہ/],
  ['who', /who are you|your name|what can you do|what are you|कौन हो|कौन हैं|कौन है तू|नाम क्या है|क्या नाम है|क्या कर सकते|के हईं|के हव|राउर नाम|का कर सक|আপুনি কোন|তুমি কোন|আপোনাৰ নাম|তোমাৰ নাম|কি কৰিব পাৰ|আপনি কে|তুমি কে|আপনার নাম|তোমার নাম|কী করতে পার|কি করতে পার/],
  ['hello', /^(hello|hi|hey)( |$)|good (morning|evening|afternoon)|how are you|namaste|namask|pranam|नमस्ते|नमस्कार|प्रणाम|राम राम|हेलो|हैलो|कैसे हो|कैसे हैं|कैसा है तू|क्या हाल|का हाल|कइसन बानी|नोमोस्कार|নমস্কাৰ|নমস্কার|হেল্ল|হ্যালো|হেলো|কেনে আছ|কেমন আছ|কি খবৰ|কি খবর|ਸਤ ਸ੍ਰੀ|ਕੀ ਹਾਲ|سلام|نمستے|کیا حال/]
].map(([name, re]) => [name, new RegExp(re.source.normalize('NFC'), 'u')]);
export const smallTalk = (speech) => { const s = normalizeSpeech(speech); return CHAT.find(([, re]) => re.test(s))?.[0] || ''; };

// ---------- Logging in by voice ----------
const ZERO = new Set('zero oh shunya sunya shunyo sifar शून्य जीरो ज़ीरो शुन्य শূন্য শুন্য জিৰো জিরো ਜ਼ੀਰੋ ਜੀਰੋ ਸਿਫਰ ਸਿਫ਼ਰ زیرو صفر'.split(' ').map((w) => w.normalize('NFC')));
// English digits are often written as the word that sounds the same.
const SAME_SOUND = { won: 1, to: 2, too: 2, tree: 3, for: 4, fore: 4, ate: 8 };
const TWICE = new Map(Object.entries({ 2: 'double dabal डबल ডাবল ডবল ਡਬਲ ڈبل', 3: 'triple tripal ट्रिपल ট্ৰিপল ট্রিপল ਟ੍ਰਿਪਲ ٹرپل' }).flatMap(([n, words]) => words.split(' ').map((w) => [w.normalize('NFC'), Number(n)])));

// The digits of a phone number, in the order they were said: "98765 43210", "nine eight double seven", "नौ आठ सात".
export function readDigits(speech) {
  let out = '';
  let times = 1;
  for (const w of normalizeSpeech(speech).split(' ')) {
    if (TWICE.has(w)) { times = TWICE.get(w); continue; }
    const value = /^\d+$/.test(w) ? w : ZERO.has(w) ? '0' : String(WORD_VALUE.get(w) ?? SAME_SOUND[w] ?? '');
    if (value) out += value[0].repeat(times - 1) + value;
    times = 1;
  }
  return out;
}
// An Indian mobile number has 10 digits. +91 or 0 in front is left out.
export const mobileFrom = (digits) => { const d = digits.replace(/^(?:0?91|0)(?=[6-9]\d{9}$)/, ''); return /^[6-9]\d{9}$/.test(d) ? d : ''; };

const LOGIN = {
  fresh: has('natun nutan new register signup create first pehli pehla nayi naya notun नया नयी नई पहली पहला रजिस्टर নতুন প্ৰথম প্রথম ৰেজিষ্টাৰ রেজিস্টার ਨਵਾਂ ਨਵੀਂ ਪਹਿਲੀ ਰਜਿਸਟਰ نیا نئی پہلی رجسٹر'),
  login: has('login log signin sign already old purana लॉगिन लॉग लोगिन पुराना पहले লগ লগইন পুৰণি আগৰে পুরনো ਲਾਗਇਨ ਲੌਗਇਨ ਲਾਗ ਪੁਰਾਣਾ ਪਹਿਲਾਂ لاگ پرانا پہلے')
};
const NOT = whole("नइखे नाहीं not don't dont without nahi nahin nehi nai nei naai noy nohoi naikhe naikhey koni kono नहीं नही नई कोनी নাই নহয় নাইকিয়া নেই ਨਹੀਂ ਨਹੀ نہیں نہی".normalize('NFC'));
const RIGHT = has('right correct sahi bilkul thik theek सही बिल्कुल बिलकुल ठीक শুদ্ধ ঠিক সঠিক ਸਹੀ ਬਿਲਕੁਲ ਠੀਕ صحیح بالکل ٹھیک');
const WRONG = has('wrong galat bhul गलत ग़लत ভুল ਗਲਤ ਗ਼ਲਤ غلط');
// Answers on the login page: yes, no, new account, log in, another language, or stop.
export function understandLogin(speech) {
  const s = normalizeSpeech(speech);
  if (!s) return { intent: 'nothing' };
  const named = s.split(' ').length <= 5 && LANGUAGE_NAMES.find(([re]) => re.test(s))?.[1];
  if (named) return { intent: 'language', lang: named };
  if (s.split(' ').length <= 3 && (NAV.quiet.test(s) || NAV.close.test(s))) return { intent: 'quiet' };
  if (LOGIN.fresh.test(s)) return { intent: 'fresh' };
  // "I do not have an account": the no can stand anywhere in the sentence.
  if (WORDS.no.test(s) || NOT.test(s) || WRONG.test(s)) return { intent: 'no' };
  if (LOGIN.login.test(s)) return { intent: 'login' };
  if (WORDS.yes.test(s) || RIGHT.test(s)) return { intent: 'yes' };
  // "I have one", "there is one": a yes in the languages of the app.
  if (/(^| )(have|है|हैं|सै|बा|बाटे|আছে|ਹੈ|ہے|hai|ase|asey|ache|achhe|ba|hoy|hyan|haa)( |$)/u.test(s)) return { intent: 'yes' };
  return { intent: 'unknown' };
}

// "My name is Khogen Bora" gives "Khogen Bora".
const TALK = /^(?:(?:my|the)(?: farm)?(?: name)?(?: is)?|i am|i live in|(?:mera|mere|meri)(?: naam| khet| gaon)?(?: ka naam)?|(?:मेरा|मेरे|मेरी|म्हारा)(?: नाम| खेत| गांव| गाँव)?(?: का नाम)?|(?:amar|mur|hamar)(?: naam| nam)|(?:हमार|हमरा)(?: नाम| खेत| गाँव| गांव)?(?: के नाम)?|(?:আমার|আমাদের)(?: নাম| খামারের নাম| খামার| গ্রামের নাম| গ্রাম| বাড়ি)?|(?:মোৰ|আমাৰ)(?: নাম| খেতিৰ নাম| পামৰ নাম| পাম| গাওঁ)?|(?:ਮੇਰਾ|ਮੇਰੇ|ਮੇਰੀ)(?: ਨਾਮ| ਨਾਂ| ਖੇਤ| ਪਿੰਡ)?(?: ਦਾ ਨਾਮ| ਦਾ ਨਾਂ)?|(?:میرا|میرے|میری)(?: نام| کھیت| گاؤں)?(?: کا نام)?)(?= )/iu;
const TAIL = /(?:^| )(?:hai|है|हैं|सै|हूँ|हूं|बा|ह|हवे|ਹੈ|ہے)$/iu;
export function spokenName(speech) {
  const s = String(speech || '').normalize('NFC').replace(/[।,!?;:"()|.]/g, ' ').replace(/\s+/g, ' ').trim();
  const name = s.replace(TALK, '').trim().replace(TAIL, '').trim();
  return (name || '').slice(0, 60).replace(/^\p{Ll}/u, (c) => c.toUpperCase());
}

const VEHICLES = [['Tractor Trolley', has('tractor trolley ट्रैक्टर ट्रॉली ট্ৰেক্টৰ ট্রাক্টর ਟਰੈਕਟਰ ٹریکٹر')], ['Pickup Van', has('pickup pick van पिकअप वैन পিকআপ ভেন ਪਿਕਅੱਪ ਵੈਨ پک وین')], ['3-Wheeler Cargo', has('three wheeler auto rickshaw teen थ्री तीन ऑटो থ্ৰী তিনি অটো ਥ੍ਰੀ ਤਿੰਨ ਆਟੋ تھری تین آٹو')], ['Mini Truck / Tempo', has('mini truck tempo chota मिनी ट्रक टेंपो टेम्पो छोटा মিনি ট্ৰাক টেম্পো ਮਿਨੀ ਟਰੱਕ ਟੈਂਪੋ منی ٹرک ٹیمپو')]];
export const findVehicle = (speech) => VEHICLES.find(([, re]) => re.test(normalizeSpeech(speech)))?.[0] || '';
