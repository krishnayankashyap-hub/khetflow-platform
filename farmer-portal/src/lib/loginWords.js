// What the voice helper says on the login page, in every app language.
const W = {
  en: {
    button: 'Speak to log in', stop: 'Stop voice', listening: 'Listening… speak now',
    hello: 'Welcome to KhetFlow. Speak in your own language. Do you already have an account? Say yes, or say new account.', hi: 'Hello, good to hear you. ', nice: 'Nice to meet you, {name}. ',
    changed: 'Okay, I will speak English.',
    phone: 'Say your mobile number, one digit at a time.', more: 'I have {digits}. Say the rest.', phoneAgain: 'That is not a full mobile number. Please say all 10 digits again.',
    isIt: 'Your number is {digits}. Is that right?', name: 'What is your name?', farm: 'What is the name of your farm?', place: 'Which village or town is your farm in?',
    right: '{what}. Is that right?', vehicle: 'Do you have your own vehicle for goods? Say yes or no.', which: 'Which one: small truck, pickup, three wheeler or tractor?', plate: 'Now type the number of the vehicle.',
    password: 'Now type your password. Do not say it aloud.', newPassword: 'Now type a new password with at least 6 letters or numbers. Do not say it aloud. Remember it.',
    enter: 'Shall I log you in? Say yes.', create: 'Shall I make your account? Say yes.', wait: 'One moment.',
    welcome: 'You are in. You can say: sell onion, my orders, my earnings, or market price. What shall I do?',
    again: 'I did not understand. ', type: 'Please type it here. I am waiting.', bye: 'Okay. Tap the button when you need me.', wrong: 'That did not work. {why}',
    noMic: 'Please allow the microphone. You can also type here.', noHear: 'This phone cannot hear speech here. Please type. In Chrome it works.'
  },
  hi: {
    button: 'बोलकर लॉग इन करें', stop: 'आवाज़ बंद करें', listening: 'सुन रहा हूँ… बोलिए',
    hello: 'खेतफ्लो में आपका स्वागत है। क्या आपका खाता पहले से है? हाँ बोलिए, या नया खाता बोलिए।', hi: 'नमस्ते, आपकी आवाज़ सुनकर अच्छा लगा। ', nice: '{name} जी, आपसे मिलकर अच्छा लगा। ',
    changed: 'ठीक है, अब मैं हिंदी में बोलूँगा।',
    phone: 'अपना मोबाइल नंबर बोलिए, एक एक अंक।', more: '{digits} मिला। बाकी अंक बोलिए।', phoneAgain: 'यह पूरा मोबाइल नंबर नहीं है। दसों अंक फिर से बोलिए।',
    isIt: 'आपका नंबर है {digits}। क्या यह सही है?', name: 'आपका नाम क्या है?', farm: 'आपके खेत का नाम क्या है?', place: 'आपका खेत किस गाँव या शहर में है?',
    right: '{what}। क्या यह सही है?', vehicle: 'क्या माल ले जाने के लिए आपकी अपनी गाड़ी है? हाँ या नहीं बोलिए।', which: 'कौन सी गाड़ी है: छोटा ट्रक, पिकअप, तीन पहिया या ट्रैक्टर?', plate: 'अब गाड़ी का नंबर लिखिए।',
    password: 'अब अपना पासवर्ड लिखिए। इसे ज़ोर से मत बोलिए।', newPassword: 'अब नया पासवर्ड लिखिए, कम से कम छह अक्षर या अंक। इसे ज़ोर से मत बोलिए। इसे याद रखिए।',
    enter: 'क्या मैं लॉग इन कर दूँ? हाँ बोलिए।', create: 'क्या मैं आपका खाता बना दूँ? हाँ बोलिए।', wait: 'एक पल रुकिए।',
    welcome: 'आप अंदर आ गए। आप बोल सकते हैं: प्याज बेचना है, मेरे ऑर्डर, मेरी कमाई, या मंडी का भाव। क्या करूँ?',
    again: 'मैं समझ नहीं पाया। ', type: 'कृपया यहाँ लिखिए। मैं रुका हूँ।', bye: 'ठीक है। ज़रूरत हो तो बटन दबाइए।', wrong: 'यह नहीं हो पाया। {why}',
    noMic: 'माइक की अनुमति दीजिए। आप यहाँ लिख भी सकते हैं।', noHear: 'यह फ़ोन यहाँ आवाज़ नहीं सुन सकता। कृपया लिखिए। क्रोम में यह चलता है।'
  },
  as: {
    button: 'কৈ লগ ইন কৰক', stop: 'মাত বন্ধ কৰক', listening: 'শুনি আছোঁ… কওক',
    hello: 'খেতফ্লোলৈ আপোনাক স্বাগতম। আপোনাৰ একাউণ্ট আগৰে পৰা আছে নেকি? হয় বুলি কওক, বা নতুন একাউণ্ট বুলি কওক।', hi: 'নমস্কাৰ, আপোনাৰ মাত শুনি ভাল লাগিল। ', nice: '{name}, আপোনাক লগ পাই ভাল লাগিল। ',
    changed: 'ঠিক আছে, এতিয়া মই অসমীয়াত ক’ম।',
    phone: 'আপোনাৰ মোবাইল নম্বৰটো কওক, এটা এটাকৈ।', more: '{digits} পালোঁ। বাকীখিনি কওক।', phoneAgain: 'এইটো সম্পূৰ্ণ মোবাইল নম্বৰ নহয়। দহোটা সংখ্যা আকৌ কওক।',
    isIt: 'আপোনাৰ নম্বৰ {digits}। ঠিক আছেনে?', name: 'আপোনাৰ নাম কি?', farm: 'আপোনাৰ পামৰ নাম কি?', place: 'আপোনাৰ পাম কোনখন গাঁও বা চহৰত?',
    right: '{what}। ঠিক আছেনে?', vehicle: 'মাল নিবলৈ আপোনাৰ নিজৰ গাড়ী আছেনে? হয় বা নাই কওক।', which: 'কোনখন গাড়ী: সৰু ট্ৰাক, পিকআপ, তিনি চকীয়া নে ট্ৰেক্টৰ?', plate: 'এতিয়া গাড়ীৰ নম্বৰটো লিখক।',
    password: 'এতিয়া আপোনাৰ পাছৱৰ্ড লিখক। ডাঙৰকৈ নক’ব।', newPassword: 'এতিয়া এটা নতুন পাছৱৰ্ড লিখক, কমেও ছয়টা আখৰ বা সংখ্যা। ডাঙৰকৈ নক’ব। মনত ৰাখিব।',
    enter: 'মই লগ ইন কৰি দিম নেকি? হয় বুলি কওক।', create: 'মই আপোনাৰ একাউণ্ট খুলি দিম নেকি? হয় বুলি কওক।', wait: 'অলপ ৰ’ব।',
    welcome: 'আপুনি সোমাল। আপুনি ক’ব পাৰে: পিয়াজ বেচিম, মোৰ অৰ্ডাৰ, মোৰ উপাৰ্জন, বা বজাৰৰ দৰ। কি কৰিম?',
    again: 'মই বুজি নাপালোঁ। ', type: 'অনুগ্ৰহ কৰি ইয়াত লিখক। মই ৰৈ আছোঁ।', bye: 'ঠিক আছে। লাগিলে বুটামটো টিপক।', wrong: 'এইটো নহ’ল। {why}',
    noMic: 'মাইকৰ অনুমতি দিয়ক। আপুনি ইয়াত লিখিবও পাৰে।', noHear: 'এই ফোনে ইয়াত মাত শুনিব নোৱাৰে। অনুগ্ৰহ কৰি লিখক। ক্ৰমত এইটো চলে।'
  },
  pa: {
    button: 'ਬੋਲ ਕੇ ਲਾਗ ਇਨ ਕਰੋ', stop: 'ਆਵਾਜ਼ ਬੰਦ ਕਰੋ', listening: 'ਸੁਣ ਰਿਹਾ ਹਾਂ… ਬੋਲੋ',
    hello: 'ਖੇਤਫਲੋ ਵਿੱਚ ਤੁਹਾਡਾ ਸੁਆਗਤ ਹੈ। ਕੀ ਤੁਹਾਡਾ ਖਾਤਾ ਪਹਿਲਾਂ ਤੋਂ ਹੈ? ਹਾਂ ਬੋਲੋ, ਜਾਂ ਨਵਾਂ ਖਾਤਾ ਬੋਲੋ।', hi: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ ਜੀ। ', nice: '{name} ਜੀ, ਤੁਹਾਨੂੰ ਮਿਲ ਕੇ ਚੰਗਾ ਲੱਗਾ। ',
    changed: 'ਠੀਕ ਹੈ, ਹੁਣ ਮੈਂ ਪੰਜਾਬੀ ਵਿੱਚ ਬੋਲਾਂਗਾ।',
    phone: 'ਆਪਣਾ ਮੋਬਾਈਲ ਨੰਬਰ ਬੋਲੋ, ਇੱਕ ਇੱਕ ਅੰਕ।', more: '{digits} ਮਿਲਿਆ। ਬਾਕੀ ਅੰਕ ਬੋਲੋ।', phoneAgain: 'ਇਹ ਪੂਰਾ ਮੋਬਾਈਲ ਨੰਬਰ ਨਹੀਂ ਹੈ। ਦਸ ਅੰਕ ਫਿਰ ਬੋਲੋ।',
    isIt: 'ਤੁਹਾਡਾ ਨੰਬਰ ਹੈ {digits}। ਕੀ ਇਹ ਸਹੀ ਹੈ?', name: 'ਤੁਹਾਡਾ ਨਾਮ ਕੀ ਹੈ?', farm: 'ਤੁਹਾਡੇ ਖੇਤ ਦਾ ਨਾਮ ਕੀ ਹੈ?', place: 'ਤੁਹਾਡਾ ਖੇਤ ਕਿਸ ਪਿੰਡ ਜਾਂ ਸ਼ਹਿਰ ਵਿੱਚ ਹੈ?',
    right: '{what}। ਕੀ ਇਹ ਸਹੀ ਹੈ?', vehicle: 'ਕੀ ਮਾਲ ਲਿਜਾਣ ਲਈ ਤੁਹਾਡੀ ਆਪਣੀ ਗੱਡੀ ਹੈ? ਹਾਂ ਜਾਂ ਨਹੀਂ ਬੋਲੋ।', which: 'ਕਿਹੜੀ ਗੱਡੀ ਹੈ: ਛੋਟਾ ਟਰੱਕ, ਪਿਕਅੱਪ, ਤਿੰਨ ਪਹੀਆ ਜਾਂ ਟਰੈਕਟਰ?', plate: 'ਹੁਣ ਗੱਡੀ ਦਾ ਨੰਬਰ ਲਿਖੋ।',
    password: 'ਹੁਣ ਆਪਣਾ ਪਾਸਵਰਡ ਲਿਖੋ। ਇਸਨੂੰ ਉੱਚੀ ਨਾ ਬੋਲੋ।', newPassword: 'ਹੁਣ ਨਵਾਂ ਪਾਸਵਰਡ ਲਿਖੋ, ਘੱਟੋ ਘੱਟ ਛੇ ਅੱਖਰ ਜਾਂ ਅੰਕ। ਇਸਨੂੰ ਉੱਚੀ ਨਾ ਬੋਲੋ। ਇਸਨੂੰ ਯਾਦ ਰੱਖੋ।',
    enter: 'ਕੀ ਮੈਂ ਲਾਗ ਇਨ ਕਰ ਦਿਆਂ? ਹਾਂ ਬੋਲੋ।', create: 'ਕੀ ਮੈਂ ਤੁਹਾਡਾ ਖਾਤਾ ਬਣਾ ਦਿਆਂ? ਹਾਂ ਬੋਲੋ।', wait: 'ਇੱਕ ਪਲ ਰੁਕੋ।',
    welcome: 'ਤੁਸੀਂ ਅੰਦਰ ਆ ਗਏ। ਤੁਸੀਂ ਬੋਲ ਸਕਦੇ ਹੋ: ਪਿਆਜ਼ ਵੇਚਣਾ ਹੈ, ਮੇਰੇ ਆਰਡਰ, ਮੇਰੀ ਕਮਾਈ, ਜਾਂ ਮੰਡੀ ਦਾ ਭਾਅ। ਕੀ ਕਰਾਂ?',
    again: 'ਮੈਂ ਸਮਝ ਨਹੀਂ ਸਕਿਆ। ', type: 'ਕਿਰਪਾ ਕਰਕੇ ਇੱਥੇ ਲਿਖੋ। ਮੈਂ ਰੁਕਿਆ ਹਾਂ।', bye: 'ਠੀਕ ਹੈ। ਲੋੜ ਹੋਵੇ ਤਾਂ ਬਟਨ ਦਬਾਓ।', wrong: 'ਇਹ ਨਹੀਂ ਹੋ ਸਕਿਆ। {why}',
    noMic: 'ਮਾਈਕ ਦੀ ਇਜਾਜ਼ਤ ਦਿਓ। ਤੁਸੀਂ ਇੱਥੇ ਲਿਖ ਵੀ ਸਕਦੇ ਹੋ।', noHear: 'ਇਹ ਫ਼ੋਨ ਇੱਥੇ ਆਵਾਜ਼ ਨਹੀਂ ਸੁਣ ਸਕਦਾ। ਕਿਰਪਾ ਕਰਕੇ ਲਿਖੋ। ਕਰੋਮ ਵਿੱਚ ਇਹ ਚੱਲਦਾ ਹੈ।'
  },
  ur: {
    button: 'بول کر لاگ ان کریں', stop: 'آواز بند کریں', listening: 'سن رہا ہوں… بولیں',
    hello: 'کھیت فلو میں خوش آمدید۔ کیا آپ کا اکاؤنٹ پہلے سے ہے؟ ہاں بولیں، یا نیا اکاؤنٹ بولیں۔', hi: 'السلام علیکم۔ ', nice: '{name}، آپ سے مل کر خوشی ہوئی۔ ',
    changed: 'ٹھیک ہے، اب میں اردو میں بولوں گا۔',
    phone: 'اپنا موبائل نمبر بولیں، ایک ایک ہندسہ۔', more: '{digits} ملا۔ باقی ہندسے بولیں۔', phoneAgain: 'یہ پورا موبائل نمبر نہیں ہے۔ دس ہندسے پھر سے بولیں۔',
    isIt: 'آپ کا نمبر ہے {digits}۔ کیا یہ صحیح ہے؟', name: 'آپ کا نام کیا ہے؟', farm: 'آپ کے کھیت کا نام کیا ہے؟', place: 'آپ کا کھیت کس گاؤں یا شہر میں ہے؟',
    right: '{what}۔ کیا یہ صحیح ہے؟', vehicle: 'کیا مال لے جانے کے لیے آپ کی اپنی گاڑی ہے؟ ہاں یا نہیں بولیں۔', which: 'کون سی گاڑی ہے: چھوٹا ٹرک، پک اپ، تین پہیہ یا ٹریکٹر؟', plate: 'اب گاڑی کا نمبر لکھیں۔',
    password: 'اب اپنا پاس ورڈ لکھیں۔ اسے اونچا نہ بولیں۔', newPassword: 'اب نیا پاس ورڈ لکھیں، کم از کم چھ حروف یا ہندسے۔ اسے اونچا نہ بولیں۔ اسے یاد رکھیں۔',
    enter: 'کیا میں لاگ ان کر دوں؟ ہاں بولیں۔', create: 'کیا میں آپ کا اکاؤنٹ بنا دوں؟ ہاں بولیں۔', wait: 'ایک لمحہ رکیں۔',
    welcome: 'آپ اندر آ گئے۔ آپ بول سکتے ہیں: پیاز بیچنا ہے، میرے آرڈر، میری کمائی، یا منڈی کا بھاؤ۔ کیا کروں؟',
    again: 'میں سمجھ نہیں پایا۔ ', type: 'براہ کرم یہاں لکھیں۔ میں رکا ہوں۔', bye: 'ٹھیک ہے۔ ضرورت ہو تو بٹن دبائیں۔', wrong: 'یہ نہیں ہو سکا۔ {why}',
    noMic: 'مائیک کی اجازت دیں۔ آپ یہاں لکھ بھی سکتے ہیں۔', noHear: 'یہ فون یہاں آواز نہیں سن سکتا۔ براہ کرم لکھیں۔ کروم میں یہ چلتا ہے۔'
  },
  bn: {
    button: 'বলে লগ ইন করুন', stop: 'কথা বন্ধ করুন', listening: 'শুনছি… বলুন',
    hello: 'খেতফ্লোতে আপনাকে স্বাগতম। আপনার কি আগে থেকে অ্যাকাউন্ট আছে? হ্যাঁ বলুন, বা নতুন অ্যাকাউন্ট বলুন।', hi: 'নমস্কার, আপনার গলা শুনে ভালো লাগল। ', nice: '{name}, আপনার সাথে আলাপ করে ভালো লাগল। ',
    changed: 'ঠিক আছে, এবার আমি বাংলায় বলব।',
    phone: 'আপনার মোবাইল নম্বর বলুন, একটা একটা করে।', more: '{digits} পেলাম। বাকিটা বলুন।', phoneAgain: 'এটা পুরো মোবাইল নম্বর নয়। দশটা সংখ্যা আবার বলুন।',
    isIt: 'আপনার নম্বর {digits}। এটা কি ঠিক?', name: 'আপনার নাম কী?', farm: 'আপনার খামারের নাম কী?', place: 'আপনার খামার কোন গ্রাম বা শহরে?',
    right: '{what}। এটা কি ঠিক?', vehicle: 'মাল নেওয়ার জন্য আপনার নিজের গাড়ি আছে? হ্যাঁ বা না বলুন।', which: 'কোন গাড়ি: ছোট ট্রাক, পিকআপ, তিন চাকা না ট্রাক্টর?', plate: 'এবার গাড়ির নম্বর লিখুন।',
    password: 'এবার আপনার পাসওয়ার্ড লিখুন। জোরে বলবেন না।', newPassword: 'এবার একটা নতুন পাসওয়ার্ড লিখুন, অন্তত ছয়টা অক্ষর বা সংখ্যা। জোরে বলবেন না। মনে রাখবেন।',
    enter: 'আমি কি লগ ইন করে দেব? হ্যাঁ বলুন।', create: 'আমি কি আপনার অ্যাকাউন্ট খুলে দেব? হ্যাঁ বলুন।', wait: 'একটু দাঁড়ান।',
    welcome: 'আপনি ভেতরে এসে গেছেন। আপনি বলতে পারেন: পেঁয়াজ বেচব, আমার অর্ডার, আমার আয়, বা বাজারের দাম। কী করব?',
    again: 'বুঝতে পারিনি। ', type: 'দয়া করে এখানে লিখুন। আমি অপেক্ষা করছি।', bye: 'ঠিক আছে। দরকার হলে বোতাম টিপুন।', wrong: 'এটা হলো না। {why}',
    noMic: 'মাইকের অনুমতি দিন। আপনি এখানে লিখতেও পারেন।', noHear: 'এই ফোন এখানে কথা শুনতে পারে না। দয়া করে লিখুন। ক্রোমে এটা চলে।'
  },
  bh: {
    button: 'बोल के लॉग इन करीं', stop: 'आवाज बंद करीं', listening: 'सुनत बानी… बोलीं',
    hello: 'खेतफ्लो में राउर स्वागत बा। का राउर खाता पहिले से बा? हँ बोलीं, चाहे नया खाता बोलीं।', hi: 'प्रणाम, राउर आवाज सुन के नीक लागल। ', nice: '{name} जी, रउआ से मिल के नीक लागल। ',
    changed: 'ठीक बा, अब हम भोजपुरी में बोलब।',
    phone: 'आपन मोबाइल नंबर बोलीं, एक एक अंक।', more: '{digits} मिलल। बाकी अंक बोलीं।', phoneAgain: 'ई पूरा मोबाइल नंबर नइखे। दसो अंक फेर से बोलीं।',
    isIt: 'राउर नंबर बा {digits}। ई सही बा?', name: 'राउर नाम का ह?', farm: 'राउर खेत के नाम का ह?', place: 'राउर खेत कवना गाँव चाहे शहर में बा?',
    right: '{what}। ई सही बा?', vehicle: 'माल ले जाए खातिर राउर आपन गाड़ी बा? हँ चाहे ना बोलीं।', which: 'कवन गाड़ी बा: छोटा ट्रक, पिकअप, तीन पहिया चाहे ट्रैक्टर?', plate: 'अब गाड़ी के नंबर लिखीं।',
    password: 'अब आपन पासवर्ड लिखीं। एकरा जोर से मत बोलीं।', newPassword: 'अब नया पासवर्ड लिखीं, कम से कम छह अक्षर चाहे अंक। जोर से मत बोलीं। याद रखीं।',
    enter: 'हम लॉग इन कर दीं? हँ बोलीं।', create: 'हम राउर खाता बना दीं? हँ बोलीं।', wait: 'तनी रुकीं।',
    welcome: 'रउआ भीतर आ गइनी। रउआ बोल सकीले: पियाज बेचे के बा, हमार ऑर्डर, हमार कमाई, चाहे मंडी के दाम। का करीं?',
    again: 'हम समझ ना पवनी। ', type: 'इहाँ लिखीं। हम रुकल बानी।', bye: 'ठीक बा। जरूरत पड़े त बटन दबाईं।', wrong: 'ई ना हो पावल। {why}',
    noMic: 'माइक के अनुमति दीं। रउआ इहाँ लिख भी सकीले।', noHear: 'ई फोन इहाँ आवाज ना सुन सकेला। लिखीं। क्रोम में ई चलेला।'
  }
};
// Said short, like a person on the phone. The screen shows the rest.
const SHORT = {
  en: { hello: 'Welcome! Do you have an account?', hi: 'Hello! ', changed: 'Okay.', phone: 'Your mobile number?', more: 'And the rest?', phoneAgain: 'I need all 10 digits.', isIt: '{digits}. Right?', name: 'What is your name?', farm: '{name}, what is your farm called?', place: 'Which village?', right: '{what}. Right?', vehicle: 'Do you have your own vehicle?', which: 'Truck, pickup, three wheeler or tractor?', plate: 'Type the vehicle number.', password: 'Now type your password.', newPassword: 'Now type a new password.', secret: 'At least 6 letters or numbers. Do not say it aloud.', enter: 'Log you in?', create: 'Make your account?', welcome: 'You are in. What shall I do?', again: 'Sorry? ', type: 'Please type it.', bye: 'Okay.', wrong: '{why}' },
  hi: { hello: 'नमस्ते! क्या आपका खाता है?', hi: 'नमस्ते! ', changed: 'ठीक है।', phone: 'आपका मोबाइल नंबर?', more: 'और आगे?', phoneAgain: 'पूरे दस अंक बोलिए।', isIt: '{digits}। सही है?', name: 'आपका नाम?', farm: '{name} जी, खेत का नाम?', place: 'कौन सा गाँव?', right: '{what}। सही है?', vehicle: 'आपकी अपनी गाड़ी है?', which: 'ट्रक, पिकअप, तीन पहिया या ट्रैक्टर?', plate: 'गाड़ी का नंबर लिखिए।', password: 'अब पासवर्ड लिखिए।', newPassword: 'अब नया पासवर्ड लिखिए।', secret: 'कम से कम 6 अक्षर या अंक। ज़ोर से मत बोलिए।', enter: 'लॉग इन कर दूँ?', create: 'खाता बना दूँ?', welcome: 'हो गया। बोलिए, क्या करूँ?', again: 'जी? ', type: 'यहाँ लिख दीजिए।', bye: 'ठीक है।', wrong: '{why}' },
  as: { hello: 'নমস্কাৰ! আপোনাৰ একাউণ্ট আছেনে?', hi: 'নমস্কাৰ! ', changed: 'ঠিক আছে।', phone: 'আপোনাৰ মোবাইল নম্বৰ?', more: 'আৰু বাকীখিনি?', phoneAgain: 'দহোটা সংখ্যা কওক।', isIt: '{digits}। ঠিক আছে?', name: 'আপোনাৰ নাম?', farm: '{name}, পামৰ নাম কি?', place: 'কোনখন গাঁও?', right: '{what}। ঠিক আছে?', vehicle: 'নিজৰ গাড়ী আছেনে?', which: 'ট্ৰাক, পিকআপ, তিনি চকীয়া নে ট্ৰেক্টৰ?', plate: 'গাড়ীৰ নম্বৰ লিখক।', password: 'এতিয়া পাছৱৰ্ড লিখক।', newPassword: 'এতিয়া নতুন পাছৱৰ্ড লিখক।', secret: 'কমেও ৬টা আখৰ বা সংখ্যা। ডাঙৰকৈ নক’ব।', enter: 'লগ ইন কৰোঁ?', create: 'একাউণ্ট খুলোঁ?', welcome: 'হ’ল। কওক, কি কৰিম?', again: 'আকৌ কওক? ', type: 'ইয়াত লিখি দিয়ক।', bye: 'ঠিক আছে।', wrong: '{why}' },
  bn: { hello: 'নমস্কার! আপনার অ্যাকাউন্ট আছে?', hi: 'নমস্কার! ', changed: 'ঠিক আছে।', phone: 'আপনার মোবাইল নম্বর?', more: 'আর বাকিটা?', phoneAgain: 'পুরো দশটা সংখ্যা বলুন।', isIt: '{digits}। ঠিক আছে?', name: 'আপনার নাম?', farm: '{name}, খামারের নাম কী?', place: 'কোন গ্রাম?', right: '{what}। ঠিক আছে?', vehicle: 'নিজের গাড়ি আছে?', which: 'ট্রাক, পিকআপ, তিন চাকা না ট্রাক্টর?', plate: 'গাড়ির নম্বর লিখুন।', password: 'এবার পাসওয়ার্ড লিখুন।', newPassword: 'এবার নতুন পাসওয়ার্ড লিখুন।', secret: 'অন্তত ৬টা অক্ষর বা সংখ্যা। জোরে বলবেন না।', enter: 'লগ ইন করি?', create: 'অ্যাকাউন্ট খুলি?', welcome: 'হয়ে গেছে। বলুন, কী করব?', again: 'আরেকবার? ', type: 'এখানে লিখে দিন।', bye: 'ঠিক আছে।', wrong: '{why}' },
  bh: { hello: 'प्रणाम! राउर खाता बा?', hi: 'प्रणाम! ', changed: 'ठीक बा।', phone: 'राउर मोबाइल नंबर?', more: 'आ आगे?', phoneAgain: 'पूरा दस अंक बोलीं।', isIt: '{digits}। सही बा?', name: 'राउर नाम?', farm: '{name} जी, खेत के नाम?', place: 'कवन गाँव?', right: '{what}। सही बा?', vehicle: 'राउर आपन गाड़ी बा?', which: 'ट्रक, पिकअप, तीन पहिया चाहे ट्रैक्टर?', plate: 'गाड़ी के नंबर लिखीं।', password: 'अब पासवर्ड लिखीं।', newPassword: 'अब नया पासवर्ड लिखीं।', secret: 'कम से कम 6 अक्षर चाहे अंक। जोर से मत बोलीं।', enter: 'लॉग इन कर दीं?', create: 'खाता बना दीं?', welcome: 'हो गइल। बोलीं, का करीं?', again: 'फेर से? ', type: 'इहाँ लिख दीं।', bye: 'ठीक बा।', wrong: '{why}' }
};
Object.entries(SHORT).forEach(([lang, lines]) => Object.assign(W[lang], lines));
// Haryanvi speakers hear the Hindi lines, with a few everyday words changed.
W.pa.secret = 'ਘੱਟੋ ਘੱਟ 6 ਅੱਖਰ ਜਾਂ ਅੰਕ। ਉੱਚੀ ਨਾ ਬੋਲੋ।';
W.ur.secret = 'کم از کم 6 حروف یا ہندسے۔ اونچا نہ بولیں۔';
W.hr = { ...W.hi, name: 'थारा नाम?', farm: '{name} जी, खेत का नाम?', place: 'किस गाम?' };

export const LOGIN_LANGS = Object.keys(W);
export const loginLine = (lang, key, vars = {}) => (W[lang]?.[key] ?? W.en[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
// "98765 43210" is read one digit at a time.
export const spell = (digits) => digits.replace(/(\d{5})(?=\d)/g, '$1,').split('').join(' ').replace(/ ,/g, ',');
