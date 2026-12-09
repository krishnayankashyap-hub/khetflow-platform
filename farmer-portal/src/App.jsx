import { BrowserRouter, Routes, Route, useNavigate, Navigate } from 'react-router-dom';
import { useState, useEffect, useRef, useMemo, useCallback, createContext, useContext } from 'react';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, setDoc, getDoc, collection, getDocs, addDoc, deleteDoc, updateDoc, query, where, serverTimestamp, onSnapshot, orderBy, increment } from 'firebase/firestore';
import { auth, db } from './firebase/config';
import QRCode from 'react-qr-code';
import { 
  Leaf, Package, ShoppingBag, Clock, LogOut, Plus, Trash2, X, Download, 
  QrCode, ChevronRight, UploadCloud, TrendingUp, MapPin, Phone, User, 
  Zap, Check, IndianRupee, CloudRain, Sun, Wind, Droplets, Calendar, Globe,
  Camera, Aperture, Wand2, ScanLine, Settings, AlertCircle, CreditCard, Landmark,
  ShieldCheck, TrendingDown, Percent, Info, Sprout, Briefcase, MessageCircle, Send, HelpCircle, Bot, MessageSquare,
  Truck, Users, ArrowRight, Timer, Search, BarChart3, Map, Navigation, CheckCircle2, Mail, PackageCheck, ArrowLeft, Mic
} from 'lucide-react';
import FarmerVoiceAssistant from './components/FarmerVoiceAssistant.jsx';
import { estimateOrderLogistics, geocodeLocation } from '../../shared/geoRouting.js';

// ==================== 0. LANGUAGE SYSTEM ====================

const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'hi', name: 'हिंदी' },
  { code: 'as', name: 'অসমীয়া' },
  { code: 'pa', name: 'ਪੰਜਾਬੀ' },
  { code: 'ur', name: 'اردو' },
  { code: 'hr', name: 'हरियाणवी' }
];

const TRANSLATIONS = {
  en: {
    heroSubtitle: 'Turn "Imperfect" Produce into Perfect Profit',
    heroDesc: 'Sell Grade B & C produce that would otherwise go to waste. Zero waste, better income, happy planet.',
    startSelling: 'Start Selling Now',
    betterPrices: 'Better Prices',
    zeroWaste: 'Zero Waste',
    happyBuyers: 'Happy Buyers',
    brandDesc: 'Sell Grade B & C produce directly to commercial kitchens. Zero waste, transparent pricing, instant digital credit.',
    statIncome: 'FARMER INCOME',
    statZeroWaste: 'ZERO WASTE',
    statBuyers: 'HORECA BUYERS',
    welcomeBack: 'Welcome Back',
    joinKhetFlow: 'Create Account',
    loginDesc: 'Enter your details to access the marketplace',
    regDesc: 'Register your farm details to start earning',
    yourName: 'Your Name',
    farmName: 'Farm Name',
    email: 'Email Address',
    identifier: 'Email or Mobile Number',
    identifierPlaceholder: 'Email or 10-digit mobile',
    namePlaceholder: 'Ramesh Saikia',
    farmPlaceholder: 'Green Valley Farms',
    locationPlaceholder: 'City, District, State',
    phonePlaceholder: '10-digit mobile number',
    optionalPhone: 'Contact Mobile (For Rider Pickup)',
    password: 'Password / PIN',
    phone: 'Mobile Number',
    location: 'Farm Location',
    login: 'Login Securely',
    createAccount: 'Create Account',
    dontHaveAcc: 'New to KhetFlow?',
    alreadyHaveAcc: 'Already have an account?',
    createFarmerAcc: 'Create an account',
    loginHere: 'Log in here',
    ownTransport: 'I have my own transport vehicle',
    vehicleType: 'Vehicle Type',
    selectVehicle: 'Select vehicle',
    vehiclePlate: 'Vehicle Plate No.',
    vehiclePlatePlaceholder: 'e.g. AS-01-AB-1234',
    learnMore: 'How KhetFlow Works',
    invalidIdentifier: 'Please enter a valid 10-digit mobile number or email.',
    invalidCreds: 'Incorrect mobile/email or password.',
    alreadyRegistered: 'This account is already registered.',
    missingTransportDetails: 'Please select your vehicle type and enter its license plate number.',
    listings: 'My Produce',
    orders: 'Orders',
    payments: 'Earnings',
    active: 'Active',
    earned: 'Earned',
    pending: 'Pending',
    yourHarvest: 'Your Harvest',
    addProduct: 'Add Product',
    addNewListing: 'Add New Produce',
    prodName: 'Product Name',
    qty: 'Quantity (kg)',
    price: 'Price / kg (₹)',
    grade: 'Grade',
    desc: 'Description',
    publish: 'Publish Listing',
    noListings: 'No produce listed yet',
    createFirst: 'Add your first harvest',
    receivedOrders: 'Received Orders',
    paymentHistory: 'Payment History',
    farmerDash: 'Farmer Dashboard',
    aiScan: 'AI Magic Scan',
    scanProduce: 'Scan Produce',
    khetScore: 'Khet Score',
    creditHistory: 'Credit History',
    loanEligible: 'Loan Eligibility',
    scoreGood: 'Good',
    scoreLow: 'Needs Improv.',
    scoreExcellent: 'Excellent',
    buildScore: 'Sell more to improve score',
    transport: 'Transport Pooling',
    shareTruck: 'Share a Truck',
    availablePools: 'Available Trucks',
    joinPool: 'Join Pool',
    capacityLeft: 'Capacity Left',
    mandiRates: 'Market Rates',
    mandi: 'Mandi',
    searchCrop: 'Search crop...',
    priceTrend: 'Price Trend',
    confirmDeleteTitle: 'Remove Harvest Listing?',
    confirmDeleteDesc: 'This produce lot will be removed from the B2B marketplace.',
    cancel: 'Cancel',
    confirmDeleteBtn: 'Remove Listing'
  },
  hi: {
    heroSubtitle: 'अपूर्ण उपज को सही मुनाफे में बदलें',
    heroDesc: 'ग्रेड बी और सी उपज बेचें जो अन्यथा बर्बाद हो जाती। शून्य अपशिष्ट, बेहतर आय, खुशहाल ग्रह।',
    startSelling: 'अब बेचना शुरू करें',
    betterPrices: 'बेहतर कीमतें',
    zeroWaste: 'शून्य अपशिष्ट',
    happyBuyers: 'खुश खरीदार',
    brandDesc: 'ग्रेड B और C उपज सीधे कमर्शियल किचन को बेचें। शून्य बर्बादी, पारदर्शी भाव, और तुरंत डिजिटल क्रेडिट।',
    statIncome: 'किसान आय',
    statZeroWaste: 'शून्य बर्बादी',
    statBuyers: 'होटल खरीदार',
    welcomeBack: 'वापसी पर स्वागत है',
    joinKhetFlow: 'किसान खाता बनाएं',
    loginDesc: 'मार्केटप्लेस खोलने के लिए विवरण दर्ज करें',
    regDesc: 'कमाई शुरू करने के लिए अपने खेत की जानकारी भरें',
    yourName: 'आपका नाम',
    farmName: 'खेत का नाम',
    email: 'ईमेल पता',
    identifier: 'ईमेल या मोबाइल नंबर',
    identifierPlaceholder: 'ईमेल या 10 अंकों का मोबाइल',
    namePlaceholder: 'रमेश सैकिया',
    farmPlaceholder: 'ग्रीन वैली फार्म्स',
    locationPlaceholder: 'गांव / शहर, राज्य',
    phonePlaceholder: '10 अंकों का मोबाइल नंबर',
    optionalPhone: 'संपर्क मोबाइल (राइडर पिकअप हेतु)',
    password: 'पासवर्ड / पिन',
    phone: 'मोबाइल नंबर',
    location: 'खेत का स्थान',
    login: 'सुरक्षित लॉगिन',
    createAccount: 'खाता बनाएं',
    dontHaveAcc: 'नए किसान हैं?',
    alreadyHaveAcc: 'पहले से खाता है?',
    createFarmerAcc: 'खाता बनाएं',
    loginHere: 'यहाँ लॉगिन करें',
    ownTransport: 'मेरे पास अपना वाहन है',
    vehicleType: 'वाहन का प्रकार',
    selectVehicle: 'वाहन चुनें',
    vehiclePlate: 'गाड़ी नंबर',
    vehiclePlatePlaceholder: 'जैसे AS-01-AB-1234',
    learnMore: 'खेतफ्लो कैसे काम करता है',
    invalidIdentifier: 'कृपया सही ईमेल या 10 अंकों का मोबाइल नंबर डालें।',
    invalidCreds: 'मोबाइल/ईमेल या पासवर्ड गलत है।',
    alreadyRegistered: 'यह खाता पहले से पंजीकृत है।',
    missingTransportDetails: 'कृपया वाहन का प्रकार और गाड़ी नंबर दर्ज करें।',
    listings: 'मेरी उपज',
    orders: 'ऑर्डर',
    payments: 'कमाई',
    active: 'सक्रिय',
    earned: 'कमाई',
    pending: 'लंबित',
    yourHarvest: 'आपकी फसल',
    addProduct: 'उत्पाद जोड़ें',
    addNewListing: 'नई उपज जोड़ें',
    prodName: 'उत्पाद का नाम',
    qty: 'मात्रा (किग्रा)',
    price: 'कीमत / किग्रा (₹)',
    grade: 'ग्रेड',
    desc: 'विवरण',
    publish: 'लिस्टिंग प्रकाशित करें',
    noListings: 'अभी कोई उपज नहीं',
    createFirst: 'पहली फसल जोड़ें',
    receivedOrders: 'प्राप्त ऑर्डर',
    paymentHistory: 'भुगतान इतिहास',
    farmerDash: 'किसान डैशबोर्ड',
    aiScan: 'AI मैजिक स्कैन',
    scanProduce: 'फसल स्कैन करें',
    khetScore: 'खेत स्कोर',
    creditHistory: 'क्रेडिट इतिहास',
    loanEligible: 'ऋण पात्रता',
    scoreGood: 'अच्छा',
    scoreLow: 'सुधार की आवश्यकता',
    scoreExcellent: 'बहुत बढ़िया',
    buildScore: 'स्कोर बढ़ाने के लिए अधिक बेचें',
    transport: 'परिवहन',
    shareTruck: 'ट्रक साझा करें',
    availablePools: 'उपलब्ध ट्रक',
    joinPool: 'शामिल हों',
    capacityLeft: 'बची हुई क्षमता',
    mandiRates: 'बाज़ार भाव',
    mandi: 'मंडी',
    searchCrop: 'फसल खोजें...',
    priceTrend: 'कीमत रुझान',
    confirmDeleteTitle: 'लिस्टिंग हटाएं?',
    confirmDeleteDesc: 'यह फसल बाज़ार से हटा दी जाएगी।',
    cancel: 'रद्द करें',
    confirmDeleteBtn: 'हटाएं'
  },
  as: {
    heroSubtitle: 'অসম্পূৰ্ণ উৎপাদনক সঠিক লাভলৈ পৰিৱৰ্তন কৰক',
    heroDesc: 'গ্ৰেড বি আৰু চি সামগ্ৰী বিক্ৰী কৰক যি নহলে নষ্ট হৈ যাব। শূন্য আৱৰ্জনা, উন্নত আয়।',
    startSelling: 'এতিয়াই বিক্ৰী আৰম্ভ কৰক',
    betterPrices: 'উন্নত দাম',
    zeroWaste: 'শূন্য আৱৰ্জনা',
    happyBuyers: 'সুখী ক্ৰেতা',
    brandDesc: 'গ্ৰেড B আৰু C শস্য পোনপটীয়াকৈ হোটেল-ৰেস্তোৰাঁত বিক্ৰী কৰক। শূন্য অপচয়, ন্যায্য মূল্য, তাৎক্ষণিক ডিজিটেল ক্ৰেডিট।',
    statIncome: 'কৃষকৰ আয়',
    statZeroWaste: 'শূন্য অপচয়',
    statBuyers: 'গ্ৰাহক',
    welcomeBack: 'স্বাগতম',
    joinKhetFlow: 'একাউণ্ট সৃষ্টি কৰক',
    loginDesc: 'বজাৰত প্ৰৱেশ কৰিবলৈ আপোনাৰ তথ্য দিয়ক',
    regDesc: 'উপাৰ্জন আৰম্ভ কৰিবলৈ আপোনাৰ খেতিৰ বিৱৰণ দিয়ক',
    yourName: 'আপোনাৰ নাম',
    farmName: 'খেতিৰ নাম',
    email: 'ইমেইল ঠিকনা',
    identifier: 'ইমেইল বা ম’বাইল নম্বৰ',
    identifierPlaceholder: 'ইমেইল বা ১০ অংকৰ ম’বাইল',
    namePlaceholder: 'ৰমেশ শইকীয়া',
    farmPlaceholder: 'গ্ৰীণ ভেলী ফাৰ্ম',
    locationPlaceholder: 'চহৰ / জিলা, অসম',
    phonePlaceholder: '১০ অংকৰ ম’বাইল নম্বৰ',
    optionalPhone: 'যোগাযোগ নম্বৰ (পিকআপৰ বাবে)',
    password: 'পাছৱৰ্ড',
    phone: 'ম’বাইল নম্বৰ',
    location: 'খেতিৰ স্থান',
    login: 'লগ ইন',
    createAccount: 'একাউণ্ট সৃষ্টি কৰক',
    dontHaveAcc: 'নতুন ব্যৱহাৰকাৰী নেকি?',
    alreadyHaveAcc: 'ইতিমধ্যে একাউণ্ট আছে?',
    createFarmerAcc: 'কৃষক একাউণ্ট খোলক',
    loginHere: 'ইয়াত লগ ইন কৰক',
    ownTransport: 'মোৰ নিজা পৰিবহণ বাহন আছে',
    vehicleType: 'বাহনৰ প্ৰকাৰ',
    selectVehicle: 'বাহন বাছনি কৰক',
    vehiclePlate: 'বাহন নম্বৰ',
    vehiclePlatePlaceholder: 'যেনে AS-01-AB-1234',
    learnMore: 'KhetFlow কেনেকৈ কাম কৰে',
    invalidIdentifier: 'অনুগ্ৰহ কৰি বৈধ ইমেইল বা ১০ অংকৰ ম’বাইল দিয়ক।',
    invalidCreds: 'ম’বাইল/ইমেইল বা পাছৱৰ্ড ভুল হৈছে।',
    alreadyRegistered: 'এই একাউণ্টটো ইতিমধ্যে পঞ্জীয়ন কৰা হৈছে।',
    missingTransportDetails: 'অনুগ্ৰহ কৰি বাহনৰ প্ৰকাৰ আৰু প্লেট নম্বৰ দিয়ক।',
    listings: 'মোৰ শস্য',
    orders: 'অৰ্ডাৰ',
    payments: 'উপাৰ্জন',
    active: 'সক্ৰিয়',
    earned: 'উপাৰ্জন',
    pending: 'বাকী',
    yourHarvest: 'আপোনাৰ ফচল',
    addProduct: 'সামগ্ৰী যোগ কৰক',
    addNewListing: 'নতুন শস্য যোগ কৰক',
    prodName: 'সামগ্ৰীৰ নাম',
    qty: 'পৰিমাণ (কেজি)',
    price: 'দাম / কেজি (₹)',
    grade: 'গ্ৰেড',
    desc: 'বিৱৰণ',
    publish: 'প্ৰকাশ কৰক',
    noListings: 'কোনো তালিকা নাই',
    createFirst: 'প্ৰথম তালিকা সৃষ্টি কৰক',
    receivedOrders: 'প্ৰাপ্ত অৰ্ডাৰ',
    paymentHistory: 'পেমেন্টৰ ইতিহাস',
    farmerDash: 'কৃষক ডেশ্ববৰ্ড',
    aiScan: 'AI স্কেন',
    scanProduce: 'সামগ্ৰী স্কেন কৰক',
    khetScore: 'খেত স্কোৰ',
    creditHistory: 'ক্ৰেডিট ইতিহাস',
    loanEligible: 'ঋণৰ যোগ্যতা',
    scoreGood: 'ভাল',
    scoreLow: 'উন্নতিৰ প্ৰয়োজন',
    scoreExcellent: 'অতি উত্তম',
    buildScore: 'স্কোৰ বঢ়াবলৈ অধিক বিক্ৰী কৰক',
    transport: 'পৰিবহণ',
    shareTruck: 'ট্ৰাক ভাগ কৰক',
    availablePools: 'উপলব্ধ ট্ৰাক',
    joinPool: 'যোগদান কৰক',
    capacityLeft: 'বাকী থকা ক্ষমতা',
    mandiRates: 'বজাৰৰ দৰ',
    mandi: 'মাণ্ডি',
    searchCrop: 'শস্য বিচাৰক...',
    priceTrend: 'দৰৰ প্ৰৱণতা',
    confirmDeleteTitle: 'তালিকা মচিব নেকি?',
    confirmDeleteDesc: 'এই সামগ্ৰী বজাৰৰ পৰা আঁতৰোৱা হ’ব।',
    cancel: 'বাতিল',
    confirmDeleteBtn: 'আঁতৰাওক'
  },
  pa: {
    heroSubtitle: 'ਅਧੂਰੀ ਉਪਜ ਨੂੰ ਪੂਰੇ ਮੁਨਾਫੇ ਵਿੱਚ ਬਦਲੋ',
    heroDesc: 'ਗ੍ਰੇਡ ਬੀ ਅਤੇ ਸੀ ਉਪਜ ਵੇਚੋ ਜੋ ਨਹੀਂ ਤਾਂ ਵਿਅਰਥ ਜਾਵੇਗੀ। ਜ਼ੀਰੋ ਵੇਸਟ, ਬਿਹਤਰ ਆਮਦਨ।',
    startSelling: 'ਹੁਣੇ ਵੇਚਣਾ ਸ਼ੁਰੂ ਕਰੋ',
    betterPrices: 'ਵਧੀਆ ਕੀਮਤਾਂ',
    zeroWaste: 'ਜ਼ੀਰੋ ਵੇਸਟ',
    happyBuyers: 'ਖੁਸ਼ ਖਰੀਦਦਾਰ',
    brandDesc: 'ਗ੍ਰੇਡ B ਅਤੇ C ਉਪਜ ਸਿੱਧੇ ਵਪਾਰਕ ਰਸੋਈਆਂ ਨੂੰ ਵੇਚੋ। ਜ਼ੀਰੋ ਵੇਸਟ, ਪਾਰਦਰਸ਼ੀ ਕੀਮਤ, ਤੁਰੰਤ ਡਿਜੀਟਲ ਕ੍ਰੈਡਿਟ।',
    statIncome: 'ਕਿਸਾਨ ਆਮਦਨ',
    statZeroWaste: 'ਜ਼ੀਰੋ ਵੇਸਟ',
    statBuyers: 'ਖਰੀਦਦਾਰ',
    welcomeBack: 'ਜੀ ਆਇਆਂ ਨੂੰ',
    joinKhetFlow: 'ਖਾਤਾ ਬਣਾਓ',
    loginDesc: 'ਮਾਰਕੀਟਪਲੇਸ ਖੋਲ੍ਹਣ ਲਈ ਆਪਣੇ ਵੇਰਵੇ ਭਰੋ',
    regDesc: 'ਕਮਾਈ ਸ਼ੁਰੂ ਕਰਨ ਲਈ ਖੇਤ ਦੀ ਜਾਣਕਾਰੀ ਦਰਜ ਕਰੋ',
    yourName: 'ਤੁਹਾਡਾ ਨਾਮ',
    farmName: 'ਖੇਤ ਦਾ ਨਾਮ',
    email: 'ਈਮੇਲ ਪਤਾ',
    identifier: 'ਈਮੇਲ ਜਾਂ ਮੋਬਾਈਲ ਨੰਬਰ',
    identifierPlaceholder: 'ਈਮੇਲ ਜਾਂ 10-ਅੰਕੀ ਮੋਬਾਈਲ',
    namePlaceholder: 'ਰਮੇਸ਼ ਸੈਕੀਆ',
    farmPlaceholder: 'ਗ੍ਰੀਨ ਵੈਲੀ ਫਾਰਮ',
    locationPlaceholder: 'ਸ਼ਹਿਰ, ਜ਼ਿਲ੍ਹਾ, ਰਾਜ',
    phonePlaceholder: '10-ਅੰਕੀ ਮੋਬਾਈਲ ਨੰਬਰ',
    optionalPhone: 'ਸੰਪਰਕ ਮੋਬਾਈਲ (ਪਿਕਅੱਪ ਲਈ)',
    password: 'ਪਾਸਵਰਡ',
    phone: 'ਮੋਬਾਈਲ ਨੰਬਰ',
    location: 'ਖੇਤ ਦਾ ਟਿਕਾਣਾ',
    login: 'ਸੁਰੱਖਿਅਤ ਲੌਗਇਨ',
    createAccount: 'ਖਾਤਾ ਬਣਾਓ',
    dontHaveAcc: 'KhetFlow ਤੇ ਨਵੇਂ ਹੋ?',
    alreadyHaveAcc: 'ਪਹਿਲਾਂ ਹੀ ਖਾਤਾ ਹੈ?',
    createFarmerAcc: 'ਖਾਤਾ ਬਣਾਓ',
    loginHere: 'ਇੱਥੇ ਲੌਗਇਨ ਕਰੋ',
    ownTransport: 'ਮੇਰੇ ਕੋਲ ਆਪਣੀ ਢੋਆ-ਢੁਆਈ ਗੱਡੀ ਹੈ',
    vehicleType: 'ਵਾਹਨ ਦੀ ਕਿਸਮ',
    selectVehicle: 'ਵਾਹਨ ਚੁਣੋ',
    vehiclePlate: 'ਗੱਡੀ ਨੰਬਰ',
    vehiclePlatePlaceholder: 'ਜਿਵੇਂ PB-01-AB-1234',
    learnMore: 'KhetFlow ਕਿਵੇਂ ਕੰਮ ਕਰਦਾ ਹੈ',
    invalidIdentifier: 'ਕਿਰਪਾ ਕਰਕੇ ਸਹੀ ਈਮੇਲ ਜਾਂ 10-ਅੰਕੀ ਮੋਬਾਈਲ ਭਰੋ।',
    invalidCreds: 'ਈਮੇਲ/ਮੋਬਾਈਲ ਜਾਂ ਪਾਸਵਰਡ ਗਲਤ ਹੈ।',
    alreadyRegistered: 'ਇਹ ਖਾਤਾ ਪਹਿਲਾਂ ਹੀ ਰਜਿਸਟਰ ਹੈ।',
    missingTransportDetails: 'ਕਿਰਪਾ ਕਰਕੇ ਵਾਹਨ ਦੀ ਕਿਸਮ ਅਤੇ ਨੰਬਰ ਪਲੇਟ ਭਰੋ।',
    listings: 'ਮੇਰੀ ਉਪਜ',
    orders: 'ਆਰਡਰ',
    payments: 'ਕਮਾਈ',
    active: 'ਸਰਗਰਮ',
    earned: 'ਕਮਾਈ',
    pending: 'ਬਕਾਇਆ',
    yourHarvest: 'ਤੁਹਾਡੀ ਫਸਲ',
    addProduct: 'ਉਤਪਾਦ ਸ਼ਾਮਲ ਕਰੋ',
    addNewListing: 'ਨਵੀਂ ਉਪਜ ਸ਼ਾਮਲ ਕਰੋ',
    prodName: 'ਉਤਪਾਦ ਦਾ ਨਾਮ',
    qty: 'ਮਾਤਰਾ (ਕਿਲੋ)',
    price: 'ਕੀਮਤ / ਕਿਲੋ (₹)',
    grade: 'ਗ੍ਰੇਡ',
    desc: 'ਵੇਰਵਾ',
    publish: 'ਸੂਚੀ ਪ੍ਰਕਾਸ਼ਿਤ ਕਰੋ',
    noListings: 'ਅਜੇ ਕੋਈ ਸੂਚੀ ਨਹੀਂ',
    createFirst: 'ਪਹਿਲੀ ਸੂਚੀ ਬਣਾਓ',
    receivedOrders: 'ਪ੍ਰਾਪਤ ਆਰਡਰ',
    paymentHistory: 'ਭੁਗਤਾਨ ਇਤਿਹਾਸ',
    farmerDash: 'ਕਿਸਾਨ ਡੈਸ਼ਬੋਰਡ',
    aiScan: 'AI ਸਕੈਨ',
    scanProduce: 'ਉਪਜ ਸਕੈਨ ਕਰੋ',
    khetScore: 'ਖੇਤ ਸਕੋਰ',
    creditHistory: 'ਕ੍ਰੈਡਿਟ ਇਤਿਹਾਸ',
    loanEligible: 'ਕਰਜ਼ਾ ਯੋਗਤਾ',
    scoreGood: 'ਵਧੀਆ',
    scoreLow: 'ਸੁਧਾਰ ਦੀ ਲੋੜ',
    scoreExcellent: 'ਬਹੁਤ ਵਧੀਆ',
    buildScore: 'ਸਕੋਰ ਵਧਾਉਣ ਲਈ ਹੋਰ ਵੇਚੋ',
    transport: 'ਆਵਾਜਾਈ',
    shareTruck: 'ਟਰੱਕ ਸਾਂਝਾ ਕਰੋ',
    availablePools: 'ਉਪਲਬਧ ਟਰੱਕ',
    joinPool: 'ਸ਼ਾਮਲ ਹੋਵੋ',
    capacityLeft: 'ਬਾਕੀ ਸਮਰੱਥਾ',
    mandiRates: 'ਮੰਡੀ ਦੇ ਭਾਅ',
    mandi: 'ਮੰਡੀ',
    searchCrop: 'ਫਸਲ ਖੋਜੋ...',
    priceTrend: 'ਕੀਮਤ ਦਾ ਰੁਝਾਨ',
    confirmDeleteTitle: 'ਸੂਚੀ ਹਟਾਉਣੀ ਹੈ?',
    confirmDeleteDesc: 'ਇਹ ਉਤਪਾਦ ਮਾਰਕੀਟਪਲੇਸ ਤੋਂ ਹਟਾ ਦਿੱਤਾ ਜਾਵੇਗਾ।',
    cancel: 'ਰੱਦ ਕਰੋ',
    confirmDeleteBtn: 'ਹਟਾਓ'
  },
  ur: {
    heroSubtitle: 'نامکمل پیداوار کو مکمل منافع میں بدلیں',
    heroDesc: 'گریڈ بی اور سی کی پیداوار بیچیں جو ورنہ ضائع ہو جاتی۔ صفر فضلہ، بہتر آمدنی۔',
    startSelling: 'اب بیچنا شروع کریں',
    betterPrices: 'بہتر قیمتیں',
    zeroWaste: 'صفر فضلہ',
    happyBuyers: 'خوش خریدار',
    brandDesc: 'گریڈ B اور C پیداوار براہ راست کمرشل کچن کو بیچیں۔ صفر فضلہ، شفاف قیمت، فوری ڈیجیٹل کریڈٹ۔',
    statIncome: 'کسان کی آمدنی',
    statZeroWaste: 'صفر فضلہ',
    statBuyers: 'تجارتی خریدار',
    welcomeBack: 'خوش آمدید',
    joinKhetFlow: 'اکاؤنٹ بنائیں',
    loginDesc: 'مارکیٹ پلیس تک رسائی کے لیے تفصیلات درج کریں',
    regDesc: 'کمانا شروع کرنے کے لیے فارم کی تفصیلات درج کریں',
    yourName: 'آپ کا نام',
    farmName: 'کھیت کا نام',
    email: 'ای میل پتہ',
    identifier: 'ای میل یا موبائل نمبر',
    identifierPlaceholder: 'ای میل یا 10 ہندسوں کا نمبر',
    namePlaceholder: 'رمیش سائکیا',
    farmPlaceholder: 'گرین ویلی فارمز',
    locationPlaceholder: 'شہر، ضلع، ریاست',
    phonePlaceholder: '10 ہندسوں کا موبائل نمبر',
    optionalPhone: 'رابطہ نمبر (پک اپ کے لیے)',
    password: 'پاس ورڈ / پن',
    phone: 'موبائل نمبر',
    location: 'کھیت کا مقام',
    login: 'محفوظ لاگ ان',
    createAccount: 'اکاؤنٹ بنائیں',
    dontHaveAcc: 'KhetFlow پر نئے ہیں؟',
    alreadyHaveAcc: 'پہلے سے اکاؤنٹ ہے؟',
    createFarmerAcc: 'اکاؤنٹ بنائیں',
    loginHere: 'یہاں لاگ ان کریں',
    ownTransport: 'میرے پاس اپنی ٹرانسپورٹ گاڑی ہے',
    vehicleType: 'گاڑی کی قسم',
    selectVehicle: 'گاڑی منتخب کریں',
    vehiclePlate: 'گاڑی کا نمبر',
    vehiclePlatePlaceholder: 'مثلاً AS-01-AB-1234',
    learnMore: 'KhetFlow کیسے کام کرتا ہے',
    invalidIdentifier: 'درست ای میل یا 10 ہندسوں کا موبائل نمبر درج کریں۔',
    invalidCreds: 'موبائل/ای میل یا پاس ورڈ غلط ہے۔',
    alreadyRegistered: 'یہ اکاؤنٹ پہلے سے رجسٹرڈ ہے۔',
    missingTransportDetails: 'براہ کرم گاڑی کی قسم اور نمبر پلیٹ درج کریں۔',
    listings: 'میری پیداوار',
    orders: 'آرڈرز',
    payments: 'آمدنی',
    active: 'فعال',
    earned: 'کمایا',
    pending: 'زیر التوا',
    yourHarvest: 'آپ کی فصل',
    addProduct: 'پروڈکٹ شامل کریں',
    addNewListing: 'نئی پیداوار شامل کریں',
    prodName: 'پروڈکٹ کا نام',
    qty: 'مقدار (کلوگرام)',
    price: 'قیمت / کلوگرام (₹)',
    grade: 'گریڈ',
    desc: 'تفصیل',
    publish: 'فہرست شائع کریں',
    noListings: 'ابھی کوئی فہرست نہیں',
    createFirst: 'پہلی فہرست بنائیں',
    receivedOrders: 'موصولہ آرڈرز',
    paymentHistory: 'ادائیگی کی تاریخ',
    farmerDash: 'کسان ڈیش بورڈ',
    aiScan: 'AI اسکین',
    scanProduce: 'پیداوار اسکین کریں',
    khetScore: 'کھیت اسکور',
    creditHistory: 'کریڈٹ ہسٹری',
    loanEligible: 'قرض کی اہلیت',
    scoreGood: 'اچھا',
    scoreLow: 'بہتری کی ضرورت',
    scoreExcellent: 'بہترین',
    buildScore: 'اسکور بڑھانے کے لیے مزید بیچیں',
    transport: 'نقل و حمل',
    shareTruck: 'ٹرک شیئر کریں',
    availablePools: 'دستیاب ٹرک',
    joinPool: 'شامل ہوں',
    capacityLeft: 'باقی گنجائش',
    mandiRates: 'منڈی کے نرخ',
    mandi: 'منڈی',
    searchCrop: 'فصل تلاش کریں...',
    priceTrend: 'قیمت کا رجحان',
    confirmDeleteTitle: 'فہرست حذف کریں؟',
    confirmDeleteDesc: 'یہ فصل مارکیٹ پلیس سے ہٹا دی جائے گی۔',
    cancel: 'منسوخ',
    confirmDeleteBtn: 'حذف کریں'
  },
  hr: {
    heroSubtitle: 'हल्की फसल का भी बढ़िया मुनाफा कमाओ',
    heroDesc: 'B और C ग्रेड की फसल बेचो जो वैसे ही खराब हो जावे थी। ना बर्बादी, ज्यादा कमाई, खुशहाली।',
    startSelling: 'इब बेचना शुरू करो',
    betterPrices: 'बढ़िया भाव',
    zeroWaste: 'ना होवे बर्बादी',
    happyBuyers: 'राजी गाहक',
    brandDesc: 'B अर C ग्रेड फसल सीधी बड़े होटलां नै बेचो। ना कोई बर्बादी, पक्का मोल अर डिजिटल हिसाब।',
    statIncome: 'जमींदार कमाई',
    statZeroWaste: 'जीरो बर्बादी',
    statBuyers: 'बड़े गाहक',
    welcomeBack: 'राम राम जी',
    joinKhetFlow: 'नया खाता बणाओ',
    loginDesc: 'मंडी में जाण खातिर अपनी डिटेल भरो',
    regDesc: 'कमाई शुरू करण खातिर खेत की डिटेल भरो',
    yourName: 'थारा नाम',
    farmName: 'खेत का नाम',
    email: 'ईमेल',
    identifier: 'ईमेल या मोबाइल नंबर',
    identifierPlaceholder: 'ईमेल या 10 अंक का नंबर',
    namePlaceholder: 'रमेश सैकिया',
    farmPlaceholder: 'हरियाला फार्म',
    locationPlaceholder: 'गाम, जिला, राज्य',
    phonePlaceholder: '10 अंक का मोबाइल नंबर',
    optionalPhone: 'संपर्क नंबर (पिकअप खातिर)',
    password: 'पासवर्ड / पिन',
    phone: 'मोबाइल नंबर',
    location: 'खेत कित्त सै',
    login: 'पक्का लॉगिन',
    createAccount: 'खाता बणाओ',
    dontHaveAcc: 'खेतफ्लो पै नए हो?',
    alreadyHaveAcc: 'पहलां ई खाता सै?',
    createFarmerAcc: 'खाता बणाओ',
    loginHere: 'उरे लॉगिन करो',
    ownTransport: 'मेरे धोरे खुद की गाड़ी सै',
    vehicleType: 'गाड़ी किस्म',
    selectVehicle: 'गाड़ी चुनो',
    vehiclePlate: 'गाड़ी नंबर',
    vehiclePlatePlaceholder: 'जैसे HR-10-AB-1234',
    learnMore: 'खेतफ्लो कित्यूं काम करै',
    invalidIdentifier: 'सही ईमेल या 10 अंकां का मोबाइल नंबर लिखो।',
    invalidCreds: 'मोबाइल/ईमेल या पासवर्ड गलत सै।',
    alreadyRegistered: 'यो खाता पहलां ई बण्या होया सै।',
    missingTransportDetails: 'अपणी गाड़ी की किस्म अर नंबर प्लेट लिखो।',
    listings: 'मेरी फसल',
    orders: 'ऑर्डर',
    payments: 'कमाई',
    active: 'चालू',
    earned: 'कमाई',
    pending: 'रुक रया',
    yourHarvest: 'थारी फसल',
    addProduct: 'फसल जोड़ो',
    addNewListing: 'नई फसल चढ़ाओ',
    prodName: 'फसल का नाम',
    qty: 'वजन (किलो)',
    price: 'भाव / किलो (₹)',
    grade: 'ग्रेड',
    desc: 'ब्यौरा',
    publish: 'लिस्टिंग लगाओ',
    noListings: 'इब तक कोई फसल कोनी',
    createFirst: 'पहली फसल चढ़ाओ',
    receivedOrders: 'आये होये ऑर्डर',
    paymentHistory: 'लेन-देन का हिसाब',
    farmerDash: 'जमींदार डैशबोर्ड',
    aiScan: 'AI स्कैन',
    scanProduce: 'फसल देखो',
    khetScore: 'खेत स्कोर',
    creditHistory: 'उधारी खाता',
    loanEligible: 'लोन मिल सकै',
    scoreGood: 'बढ़िया',
    scoreLow: 'हल्का सै',
    scoreExcellent: 'कती ए जहर',
    buildScore: 'स्कोर बढ़ावण खातिर और बेचो',
    transport: 'ढुलाई',
    shareTruck: 'ट्रक साझा करो',
    availablePools: 'चालू ट्रक',
    joinPool: 'मिल के चलो',
    capacityLeft: 'जगह बची सै',
    mandiRates: 'मंडी का भाव',
    mandi: 'मंडी',
    searchCrop: 'फसल ढूंढो...',
    priceTrend: 'भाव का हाल',
    confirmDeleteTitle: 'लिस्टिंग हटाणी सै?',
    confirmDeleteDesc: 'या फसल मंडी तै हट ज्यागी।',
    cancel: 'रद्द करो',
    confirmDeleteBtn: 'हटाओ'
  }
};

const BOT_TRANSLATIONS = {
  en: {
    title: "KhetFlow Guide",
    welcome: "Hello! I'm here to help you get the most out of KhetFlow. What do you need help with today?",
    placeholder: "Type your question...",
    options: [
      { id: 'sell', text: "How to sell produce?" },
      { id: 'score', text: "What is KhetScore?" },
      { id: 'loan', text: "How to get a Loan?" },
      { id: 'payment', text: "Check Payment Status" },
      { id: 'support', text: "Contact Support" },
      { id: 'scan', text: "How to use AI Scan?" }
    ],
    answers: {
      sell: "To sell: Go to 'My Produce', click + 'Add', upload a photo or use AI Scan to set your Grade B/C price and publish.",
      score: "KhetScore is your digital credit profile starting at a 760 baseline. Each QR-verified delivery adds +25 pts, ₹1,000 earned adds +5 pts, and each unique crop adds +10 pts (up to 900).",
      loan: "Once your KhetScore reaches 650+, you unlock Loan Eligibility inside the Khet Score tab for partner bank micro-loans.",
      payment: "Payouts (90% net after 10% platform logistics fee) settle to Earned balance as soon as delivery is confirmed in the Earnings tab.",
      support: "For urgent issues, reach our farmer helpline at 1800-KHET-FLOW (1800-543-8356) between 8 AM and 8 PM.",
      scan: "Click 'AI Scan' on the dashboard and capture or upload a crop photo to segregate Grade B and Grade C weights automatically.",
      default: "Please pick one of the quick options below or contact our farmer helpline."
    }
  },
  hi: {
    title: "खेतफ्लो गाइड",
    welcome: "नमस्ते! मैं खेतफ्लो में आपकी मदद के लिए यहाँ हूँ। आज आपको क्या सहायता चाहिए?",
    placeholder: "अपना सवाल लिखें...",
    options: [
      { id: 'sell', text: "फसल कैसे बेचें?" },
      { id: 'score', text: "खेत स्कोर क्या है?" },
      { id: 'loan', text: "लोन कैसे मिलेगा?" },
      { id: 'payment', text: "भुगतान कैसे देखें?" },
      { id: 'support', text: "सहायता नंबर" },
      { id: 'scan', text: "AI स्कैन कैसे चलाएं?" }
    ],
    answers: {
      sell: "'मेरी उपज' टैब में '+ Add' दबाएं या AI स्कैन से ग्रेड B/C फसल की कीमत तय करके लिस्टिंग डालें।",
      score: "खेत स्कोर आपकी डिजिटल क्रेडिट साख है (बेसलाइन 760)। हर सफल QR डिलीवरी पर +25, हर ₹1,000 कमाई पर +5 और हर नई फसल पर +10 अंक जुड़ते हैं।",
      loan: "650+ खेत स्कोर होने पर 'खेत स्कोर' टैब में माइक्रो-लोन पात्रता खुल जाती है।",
      payment: "डिलीवरी की पुष्टि होते ही 90% राशि आपके 'कमाई' खाते में जुड़ जाती है।",
      support: "सुबह 8 से रात 8 बजे तक किसान हेल्पलाइन 1800-543-8356 पर कॉल करें।",
      scan: "डैशबोर्ड पर 'AI Scan' दबाकर फसल की फोटो लें, ग्रेड B और C अपने आप अलग हो जाएंगे।",
      default: "नीचे दिए गए विकल्प चुनें या हेल्पलाइन से संपर्क करें।"
    }
  },
  as: {
    title: "KhetFlow সহায়",
    welcome: "নমস্কাৰ! মই আপোনাক KhetFlow ব্যৱহাৰত সহায় কৰিবলৈ আছোঁ। কি সহায় লাগে কওক?",
    placeholder: "আপোনাৰ প্ৰশ্ন লিখক...",
    options: [
      { id: 'sell', text: "শস্য কেনেকৈ বিক্ৰী কৰিম?" },
      { id: 'score', text: "খেত স্কোৰ কি?" },
      { id: 'loan', text: "ঋণ কেনেকৈ পাম?" },
      { id: 'payment', text: "পেমেন্ট ক’ত চাম?" },
      { id: 'support', text: "সহায় নম্বৰ" },
      { id: 'scan', text: "AI স্কেন কেনেকৈ কৰিম?" }
    ],
    answers: {
      sell: "'মোৰ শস্য' টেবত '+ Add' বা AI স্কেন ব্যৱহাৰ কৰি গ্ৰেড B/C সামগ্ৰী প্ৰকাশ কৰক।",
      score: "খেত স্কোৰ ৭৬০ৰ পৰা আৰম্ভ হয়। প্ৰতিটো সফল ডেলিভাৰীত +২৫ পইণ্ট, ₹১,০০০ উপাৰ্জনত +৫ পইণ্ট যোগ হয়।",
      loan: "৬৫০+ স্কোৰ হ’লেই খেত স্কোৰ টেবত ঋণৰ সুবিধা মুকলি হয়।",
      payment: "ডেলিভাৰী নিশ্চিত হ’লেই 'উপাৰ্জন' টেবত ধন জমা দেখা পাব।",
      support: "সহায়ৰ বাবে পুৱা ৮-ৰ পৰা নিশা ৮ বজালৈ 1800-543-8356 নম্বৰত ফোন কৰক।",
      scan: "'AI Scan' বুটাম টিপি ফটো লওক, গ্ৰেড B আৰু C স্বয়ংক্ৰিয়ভাৱে পৃথক হ’ব।",
      default: "তলৰ যিকোনো এটা বিকল্প বাছনি কৰক।"
    }
  },
  pa: {
    title: "ਖੇਤਫਲੋ ਗਾਈਡ",
    welcome: "ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ! KhetFlow ਵਰਤਣ ਵਿੱਚ ਮੈਂ ਤੁਹਾਡੀ ਕਿਵੇਂ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ?",
    placeholder: "ਆਪਣਾ ਸਵਾਲ ਲਿਖੋ...",
    options: [
      { id: 'sell', text: "ਫਸਲ ਕਿਵੇਂ ਵੇਚੀਏ?" },
      { id: 'score', text: "ਖੇਤ ਸਕੋਰ ਕੀ ਹੈ?" },
      { id: 'loan', text: "ਕਰਜ਼ਾ ਕਿਵੇਂ ਮਿਲੇਗਾ?" },
      { id: 'payment', text: "ਭੁਗਤਾਨ ਸਥਿਤੀ" },
      { id: 'support', text: "ਸਹਾਇਤਾ ਨੰਬਰ" },
      { id: 'scan', text: "AI ਸਕੈਨ ਕਿਵੇਂ ਕਰੀਏ?" }
    ],
    answers: {
      sell: "'ਮੇਰੀ ਉਪਜ' ਵਿੱਚ '+ Add' ਦਬਾਓ ਜਾਂ AI ਸਕੈਨ ਨਾਲ ਗ੍ਰੇਡ B/C ਫਸਲ ਲਿਸਟ ਕਰੋ।",
      score: "ਖੇਤ ਸਕੋਰ 760 ਤੋਂ ਸ਼ੁਰੂ ਹੁੰਦਾ ਹੈ। ਹਰ ਸਫਲ ਡਿਲੀਵਰੀ +25 ਅੰਕ ਅਤੇ ਹਰ ₹1,000 ਕਮਾਈ +5 ਅੰਕ ਜੋੜਦੀ ਹੈ।",
      loan: "650+ ਸਕੋਰ ਤੇ ਖੇਤ ਸਕੋਰ ਟੈਬ ਵਿੱਚ ਮਾਈਕ੍ਰੋ-ਲੋਨ ਯੋਗਤਾ ਖੁੱਲ੍ਹਦੀ ਹੈ।",
      payment: "ਡਿਲੀਵਰੀ ਪੂਰੀ ਹੁੰਦੇ ਹੀ 'ਕਮਾਈ' ਟੈਬ ਵਿੱਚ ਰਕਮ ਜੁੜ ਜਾਂਦੀ ਹੈ।",
      support: "ਮਦਦ ਲਈ 1800-543-8356 ਤੇ ਸਵੇਰੇ 8 ਤੋਂ ਰਾਤ 8 ਵਜੇ ਤੱਕ ਕਾਲ ਕਰੋ।",
      scan: "ਡੈਸ਼ਬੋਰਡ ਤੇ 'AI Scan' ਦਬਾਓ ਅਤੇ ਫਸਲ ਦੀ ਫੋਟੋ ਲਓ।",
      default: "ਕਿਰਪਾ ਕਰਕੇ ਹੇਠਾਂ ਦਿੱਤੇ ਵਿਕਲਪਾਂ ਵਿੱਚੋਂ ਚੁਣੋ।"
    }
  },
  ur: {
    title: "کھیت فلو گائیڈ",
    welcome: "السلام علیکم! کھیت فلو استعمال کرنے میں آج میں آپ کی کیا مدد کر سکتا ہوں؟",
    placeholder: "اپنا سوال لکھیں...",
    options: [
      { id: 'sell', text: "فصل کیسے بیچیں؟" },
      { id: 'score', text: "کھیت اسکور کیا ہے؟" },
      { id: 'loan', text: "قرض کیسے ملے گا؟" },
      { id: 'payment', text: "ادائیگی دیکھیں" },
      { id: 'support', text: "مدد نمبر" },
      { id: 'scan', text: "AI اسکین کیسے کریں؟" }
    ],
    answers: {
      sell: "'میری پیداوار' میں جا کر '+ Add' دبائیں یا AI اسکین سے گریڈ B/C فصل شائع کریں۔",
      score: "کھیت اسکور 760 بیس لائن سے شروع ہوتا ہے۔ ہر کامیاب ڈلیوری پر +25 پوائنٹس ملتے ہیں۔",
      loan: "650+ اسکور مکمل ہونے پر کھیت اسکور ٹیب میں مائیکرو لون کھل جاتا ہے۔",
      payment: "ڈلیوری کی تصدیق کے بعد رقم 'آمدنی' ٹیب میں نظر آتی ہے۔",
      support: "مدد کے لیے 1800-543-8356 پر صبح 8 سے رات 8 بجے تک کال کریں۔",
      scan: "ڈیش بورڈ پر 'AI Scan' دبائیں اور فصل کی تصویر لیں۔",
      default: "براہ کرم نیچے دیے گئے اختیارات میں سے ایک منتخب کریں۔"
    }
  },
  hr: {
    title: "खेतफ्लो मदद",
    welcome: "राम राम जी! खेतफ्लो में बताओ आज थारी के मदद करां?",
    placeholder: "अपना सवाल लिखो...",
    options: [
      { id: 'sell', text: "फसल कित्यूं बेचां?" },
      { id: 'score', text: "खेत स्कोर के सै?" },
      { id: 'loan', text: "लोन कित्यूं मिलैगा?" },
      { id: 'payment', text: "रुपये कद आवैंगे?" },
      { id: 'support', text: "मदद नंबर" },
      { id: 'scan', text: "AI स्कैन कित्यूं चालै?" }
    ],
    answers: {
      sell: "'मेरी फसल' में '+ Add' दबाओ या AI स्कैन तै फोटो खींच के भाव तय करो।",
      score: "खेत स्कोर 760 तै शुरू होवै सै। हर पक्की डिलीवरी पै +25 नंबर जुड़ै सैं।",
      loan: "650+ स्कोर होते ए 'खेत स्कोर' टैब में लोन खुल ज्या सै।",
      payment: "डिलीवरी पक्की होते ए रुपये 'कमाई' टैब में दिख ज्यांगे।",
      support: "जरूरी मदद खातिर 1800-543-8356 पै सवेरे 8 तै रात 8 बजे तक फोन करो।",
      scan: "'AI Scan' दबा के फसल की फोटो खींचो, ग्रेड अपने आप बण ज्यागा।",
      default: "नीचे दिये ऑप्शन चुनो या हेल्पलाइन पै बात करो।"
    }
  }
};

// ==================== 1. CROP INTELLIGENCE & DYNAMIC PRICING ENGINE ====================

const CROP_CATEGORIES = {
  Vegetables: ['Tomato', 'Potato', 'Onion', 'Carrot', 'Cabbage', 'Cauliflower', 'Spinach', 'Brinjal', 'Okra', 'Peas', 'Bottle Gourd', 'Bitter Gourd', 'Capsicum', 'Chilli', 'Ginger', 'Garlic'],
  Fruits: ['Apple', 'Banana', 'Mango', 'Orange', 'Grapes', 'Papaya', 'Pomegranate', 'Guava', 'Watermelon', 'Muskmelon', 'Custard Apple', 'Pineapple', 'Strawberry'],
  Millets: ['Pearl Millet (Bajra)', 'Sorghum (Jowar)', 'Finger Millet (Ragi)', 'Foxtail Millet', 'Kodo Millet', 'Little Millet', 'Barnyard Millet', 'Proso Millet']
};

const MANDI_RATES = [
  { crop: 'Tomato', gradeA: 40, gradeB: 22, gradeC: 15, trend: 'up' },
  { crop: 'Onion', gradeA: 35, gradeB: 18, gradeC: 12, trend: 'down' },
  { crop: 'Potato', gradeA: 28, gradeB: 15, gradeC: 10, trend: 'stable' },
  { crop: 'Spinach', gradeA: 45, gradeB: 25, gradeC: 18, trend: 'up' },
  { crop: 'Carrot', gradeA: 50, gradeB: 30, gradeC: 20, trend: 'up' },
  { crop: 'Cauliflower', gradeA: 38, gradeB: 20, gradeC: 14, trend: 'down' },
  { crop: 'Okra', gradeA: 42, gradeB: 24, gradeC: 16, trend: 'stable' },
  { crop: 'Brinjal', gradeA: 30, gradeB: 16, gradeC: 10, trend: 'down' },
  { crop: 'Ginger', gradeA: 120, gradeB: 80, gradeC: 50, trend: 'up' },
  { crop: 'Garlic', gradeA: 140, gradeB: 95, gradeC: 65, trend: 'up' }
];

const CROP_INTELLIGENCE_DB = {
  tomato: { crop: 'Tomato', icon: '🍅', gradeA: 40, gradeB: 22, gradeC: 15, unitWeightKg: 0.09, shelfLifeDays: 5, trend: 'up', bestUseB: 'HORECA Salads & Chopping', bestUseC: 'Purees, Gravies & Ketchup' },
  onion: { crop: 'Onion', icon: '🧅', gradeA: 35, gradeB: 18, gradeC: 12, unitWeightKg: 0.12, shelfLifeDays: 21, trend: 'down', bestUseB: 'Restaurant Curries & Dicing', bestUseC: 'Onion Paste & Dehydrated Base' },
  potato: { crop: 'Potato', icon: '🥔', gradeA: 28, gradeB: 15, gradeC: 10, unitWeightKg: 0.14, shelfLifeDays: 30, trend: 'stable', bestUseB: 'Hotel Kitchens, Chips & Fries', bestUseC: 'Mashed Prep & Samosa Filling' },
  carrot: { crop: 'Carrot', icon: '🥕', gradeA: 50, gradeB: 30, gradeC: 20, unitWeightKg: 0.11, shelfLifeDays: 10, trend: 'up', bestUseB: 'Stir-Fry & Julienning', bestUseC: 'Juicing, Soups & Halwa' },
  cabbage: { crop: 'Cabbage', icon: '🥬', gradeA: 24, gradeB: 15, gradeC: 10, unitWeightKg: 0.65, shelfLifeDays: 12, trend: 'stable', bestUseB: 'Fast-Food Momos & Noodles', bestUseC: 'Bulk Institutional Sabzi' },
  cauliflower: { crop: 'Cauliflower', icon: '🥦', gradeA: 38, gradeB: 20, gradeC: 14, unitWeightKg: 0.55, shelfLifeDays: 7, trend: 'down', bestUseB: 'Catering Florets', bestUseC: 'Mixed Veg Gravy' },
  spinach: { crop: 'Spinach', icon: '🥬', gradeA: 45, gradeB: 25, gradeC: 18, unitWeightKg: 0.25, shelfLifeDays: 3, trend: 'up', bestUseB: 'Fresh Palak Paneer', bestUseC: 'Blanched Puree' },
  brinjal: { crop: 'Brinjal', icon: '🍆', gradeA: 30, gradeB: 16, gradeC: 10, unitWeightKg: 0.18, shelfLifeDays: 6, trend: 'down', bestUseB: 'Catering Curries', bestUseC: 'Baingan Bharta' },
  okra: { crop: 'Okra', icon: '🫑', gradeA: 42, gradeB: 24, gradeC: 16, unitWeightKg: 0.02, shelfLifeDays: 5, trend: 'stable', bestUseB: 'Hotel Bhindi Fry', bestUseC: 'Institutional Mess Sambar' },
  ginger: { crop: 'Ginger', icon: '🫚', gradeA: 120, gradeB: 80, gradeC: 50, unitWeightKg: 0.08, shelfLifeDays: 25, trend: 'up', bestUseB: 'Tea & Kitchen Slicing', bestUseC: 'Ginger-Garlic Paste' },
  garlic: { crop: 'Garlic', icon: '🧄', gradeA: 140, gradeB: 95, gradeC: 65, unitWeightKg: 0.05, shelfLifeDays: 30, trend: 'up', bestUseB: 'Peeled Clove Supply', bestUseC: 'Garlic Paste & Powder' },
  peas: { crop: 'Peas', icon: '🫛', gradeA: 65, gradeB: 42, gradeC: 28, unitWeightKg: 0.04, shelfLifeDays: 5, trend: 'up', bestUseB: 'Matar Paneer & Pulao', bestUseC: 'Frozen Commercial Mix' },
  capsicum: { crop: 'Capsicum', icon: '🫑', gradeA: 70, gradeB: 44, gradeC: 28, unitWeightKg: 0.15, shelfLifeDays: 7, trend: 'up', bestUseB: 'Indo-Chinese & Pizza', bestUseC: 'Relishes & Sauces' },
  chilli: { crop: 'Chilli', icon: '🌶️', gradeA: 80, gradeB: 52, gradeC: 35, unitWeightKg: 0.02, shelfLifeDays: 10, trend: 'stable', bestUseB: 'Tadka & Kitchen Spice', bestUseC: 'Chilli Paste & Pickle' },
  'bottle gourd': { crop: 'Bottle Gourd', icon: '🥒', gradeA: 26, gradeB: 16, gradeC: 10, unitWeightKg: 0.8, shelfLifeDays: 8, trend: 'stable', bestUseB: 'Institutional Hostel Curry', bestUseC: 'Juice & Halwa Prep' },
  'bitter gourd': { crop: 'Bitter Gourd', icon: '🥒', gradeA: 48, gradeB: 30, gradeC: 20, unitWeightKg: 0.12, shelfLifeDays: 6, trend: 'stable', bestUseB: 'Stuffed & Sautéed Dishes', bestUseC: 'Health Juice Processing' },
  apple: { crop: 'Apple', icon: '🍎', gradeA: 130, gradeB: 85, gradeC: 55, unitWeightKg: 0.16, shelfLifeDays: 20, trend: 'stable', bestUseB: 'Bakery Tarts & Salads', bestUseC: 'Cider, Jam & Juice' },
  banana: { crop: 'Banana', icon: '🍌', gradeA: 45, gradeB: 28, gradeC: 18, unitWeightKg: 0.14, shelfLifeDays: 4, trend: 'up', bestUseB: 'Hospitality Smoothies', bestUseC: 'Puree, Chips & Bakery' },
  mango: { crop: 'Mango', icon: '🥭', gradeA: 90, gradeB: 58, gradeC: 36, unitWeightKg: 0.25, shelfLifeDays: 6, trend: 'up', bestUseB: 'Hotel Desserts & Cubes', bestUseC: 'Pulp, Juice & Aamras' },
  orange: { crop: 'Orange', icon: '🍊', gradeA: 70, gradeB: 45, gradeC: 28, unitWeightKg: 0.15, shelfLifeDays: 12, trend: 'stable', bestUseB: 'Hotel Breakfast Juice', bestUseC: 'Squash & Concentrate' },
  grapes: { crop: 'Grapes', icon: '🍇', gradeA: 95, gradeB: 62, gradeC: 40, unitWeightKg: 0.5, shelfLifeDays: 6, trend: 'up', bestUseB: 'Buffet Fruit Salad', bestUseC: 'Juice & Raisin Drying' },
  papaya: { crop: 'Papaya', icon: '🍈', gradeA: 40, gradeB: 24, gradeC: 16, unitWeightKg: 1.1, shelfLifeDays: 5, trend: 'stable', bestUseB: 'Diced Fruit Cups', bestUseC: 'Smoothies & Chutneys' },
  pomegranate: { crop: 'Pomegranate', icon: '🍎', gradeA: 140, gradeB: 92, gradeC: 60, unitWeightKg: 0.25, shelfLifeDays: 15, trend: 'up', bestUseB: 'Aril Garnishing', bestUseC: 'Cold-Pressed Juice' },
  guava: { crop: 'Guava', icon: '🍐', gradeA: 55, gradeB: 35, gradeC: 22, unitWeightKg: 0.18, shelfLifeDays: 6, trend: 'stable', bestUseB: 'Fruit Platter Service', bestUseC: 'Guava Nectar & Jelly' },
  watermelon: { crop: 'Watermelon', icon: '🍉', gradeA: 26, gradeB: 16, gradeC: 11, unitWeightKg: 2.5, shelfLifeDays: 7, trend: 'up', bestUseB: 'Catering Melon Cubes', bestUseC: 'Fresh Kitchen Juice' },
  muskmelon: { crop: 'Muskmelon', icon: '🍈', gradeA: 36, gradeB: 22, gradeC: 15, unitWeightKg: 1.0, shelfLifeDays: 6, trend: 'stable', bestUseB: 'Hotel Fruit Buffet', bestUseC: 'Milkshakes & Smoothies' },
  pineapple: { crop: 'Pineapple', icon: '🍍', gradeA: 50, gradeB: 32, gradeC: 22, unitWeightKg: 1.3, shelfLifeDays: 8, trend: 'up', bestUseB: 'Pizza Toppings & Rings', bestUseC: 'Canned Crush & Juice' },
  strawberry: { crop: 'Strawberry', icon: '🍓', gradeA: 240, gradeB: 160, gradeC: 105, unitWeightKg: 0.2, shelfLifeDays: 3, trend: 'up', bestUseB: 'Pastry Decoration', bestUseC: 'Syrups, Jam & Ice Cream' },
  'custard apple': { crop: 'Custard Apple', icon: '🍏', gradeA: 90, gradeB: 58, gradeC: 38, unitWeightKg: 0.22, shelfLifeDays: 4, trend: 'stable', bestUseB: 'Sitaphal Cream Desserts', bestUseC: 'Frozen Pulp' },
  millet: { crop: 'Millet', icon: '🌾', gradeA: 58, gradeB: 42, gradeC: 30, unitWeightKg: 1.0, shelfLifeDays: 120, trend: 'up', bestUseB: 'Commercial Atta & Roti', bestUseC: 'Institutional Porridge & Feed' }
};

function getCropIcon(cropName = '') {
  const key = (cropName || '').trim().toLowerCase();
  if (CROP_INTELLIGENCE_DB[key]?.icon) return CROP_INTELLIGENCE_DB[key].icon;
  const partial = Object.keys(CROP_INTELLIGENCE_DB).find(k => key.includes(k) || k.includes(key));
  return partial ? CROP_INTELLIGENCE_DB[partial].icon : '🌾';
}

function compressImageToDataUrl(file, maxWidth = 800, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / (img.width || maxWidth));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round((img.width || maxWidth) * scale);
        canvas.height = Math.round((img.height || maxWidth) * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

const REGIONAL_MANDI_FACTORS = [
  { keywords: ['shillong', 'meghalaya', 'dhankhetti', 'laitumkhrah', 'umiam', 'khasi'], mandiName: 'Mawiong Regulated Market (Shillong)', factor: 1.12, baselineHoreca: 46 },
  { keywords: ['guwahati', 'bhetapara', 'beltola', 'khanapara', 'azara', 'kamrup', 'pamohi', 'assam', 'north'], mandiName: 'Pamohi & Beltola Mandi (Guwahati)', factor: 1.05, baselineHoreca: 58 },
  { keywords: ['jorhat', 'potiagaon', 'dibrugarh', 'tezpur'], mandiName: 'Jorhat Regulated Market (Assam)', factor: 1.02, baselineHoreca: 34 },
  { keywords: ['guntur', 'andhra'], mandiName: 'Guntur NTR Mandi (AP)', factor: 0.96, baselineHoreca: 49 },
  { keywords: ['chandigarh', 'punjab'], mandiName: 'Sector 26 Mandi (Chandigarh)', factor: 1.08, baselineHoreca: 52 }
];

function getCropIntel(cropName = '') {
  const key = (cropName || '').trim().toLowerCase();
  if (CROP_INTELLIGENCE_DB[key]) return CROP_INTELLIGENCE_DB[key];
  const partial = Object.keys(CROP_INTELLIGENCE_DB).find(k => key.includes(k) || k.includes(key));
  if (partial) return CROP_INTELLIGENCE_DB[partial];
  return { crop: cropName || 'Onion', gradeA: 35, gradeB: 25, gradeC: 15, unitWeightKg: 0.12, shelfLifeDays: 14, trend: 'up', bestUseB: 'Commercial Kitchen Chopping', bestUseC: 'Bulk Purees & Gravies' };
}

function getRegionalMandiProfile(locationStr = '') {
  const lower = (locationStr || '').toLowerCase();
  for (const reg of REGIONAL_MANDI_FACTORS) {
    if (reg.keywords.some(k => lower.includes(k))) return reg;
  }
  return { mandiName: 'Pamohi & Beltola Wholesale Mandi', factor: 1.05, baselineHoreca: 54 };
}

function getTimeOfDayPricingFactor(date = new Date()) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 11) return { label: 'Morning HORECA Restock Peak', multiplier: 1.05, badgeText: '+5% Morning Kitchen Surge' };
  if (hour >= 11 && hour < 16) return { label: 'Mid-Day Processor Window', multiplier: 1.02, badgeText: '+2% Standard B2B Demand' };
  if (hour >= 16 && hour < 21) return { label: 'Evening Dinner Prep Window', multiplier: 1.04, badgeText: '+4% Dinner Prep Surge' };
  return { label: 'Night Mandi Pre-Order Window', multiplier: 1.01, badgeText: '+1% Night Mandi Demand' };
}

async function generateSHA256Seal(payloadObj) {
  try {
    const data = new TextEncoder().encode(JSON.stringify(payloadObj));
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return '8f4b2e91c7d34a109e6b5c821d4f7a30c9e1b2d4f6a8c0e219384756a1b2c3d4';
  }
}

// ==================== 2. SURFACE TEXTURE, WRINKLE & PIT GRADE VERIFIER ====================
// Inspects the actual pixel patch around each item's (x, y) to accurately grade wrinkled/pitted/peeling items as Grade C

function analyzePatchTextureAndGrade(canvas, xPct, yPct, cropName = '', llmSuggestedGrade = 'B') {
  try {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const cx = Math.floor((xPct / 100) * W);
    const cy = Math.floor((yPct / 100) * H);
    const radius = Math.max(14, Math.floor(Math.min(W, H) * 0.045));

    const x0 = Math.max(0, cx - radius);
    const y0 = Math.max(0, cy - radius);
    const pw = Math.min(W - x0, radius * 2);
    const ph = Math.min(H - y0, radius * 2);
    if (pw < 6 || ph < 6) return { grade: llmSuggestedGrade, defect_tag: 'Cosmetic variance' };

    const data = ctx.getImageData(x0, y0, pw, ph).data;
    let lumValues = [];
    let satValues = [];
    let darkPitPixels = 0;
    let edgeRoughnessSum = 0;
    let totalPixels = 0;

    for (let y = 1; y < ph - 1; y++) {
      for (let x = 1; x < pw - 1; x++) {
        const idx = (y * pw + x) * 4;
        const r = data[idx], g = data[idx + 1], b = data[idx + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;

        lumValues.push(lum);
        satValues.push(sat);
        totalPixels++;

        // Compare with right and bottom neighbor to measure wrinkle/crevice micro-contrast
        const idxR = (y * pw + (x + 1)) * 4;
        const idxB = ((y + 1) * pw + x) * 4;
        const lumR = 0.299 * data[idxR] + 0.587 * data[idxR + 1] + 0.114 * data[idxR + 2];
        const lumB = 0.299 * data[idxB] + 0.587 * data[idxB + 1] + 0.114 * data[idxB + 2];
        const localGrad = Math.abs(lum - lumR) + Math.abs(lum - lumB);
        edgeRoughnessSum += localGrad;

        // Detect deep dark pits/eye cavities/blemishes inside the vegetable surface
        if (lum < 58 && localGrad > 14) {
          darkPitPixels++;
        }
      }
    }

    const meanLum = lumValues.reduce((a, b) => a + b, 0) / Math.max(1, totalPixels);
    const lumVariance = lumValues.reduce((acc, v) => acc + Math.pow(v - meanLum, 2), 0) / Math.max(1, totalPixels);
    const lumStdDev = Math.sqrt(lumVariance);
    const meanSat = satValues.reduce((a, b) => a + b, 0) / Math.max(1, totalPixels);
    const avgRoughness = edgeRoughnessSum / Math.max(1, totalPixels);
    const darkPitRatio = darkPitPixels / Math.max(1, totalPixels);

    const lowerCrop = (cropName || '').toLowerCase();

    // Potatoes: shriveled/wrinkled/pitted potatoes have high roughness (> 13.5), dark pits (> 0.04), or high shadow variance (stdDev > 32)
    if (lowerCrop.includes('potato')) {
      if (llmSuggestedGrade === 'C' || avgRoughness > 12.5 || darkPitRatio > 0.035 || lumStdDev > 30) {
        return {
          grade: 'C',
          defect_tag: 'Shriveled skin & surface pit (Grade C — Processing/Mash)'
        };
      }
      return {
        grade: 'B',
        defect_tag: 'Minor shape asymmetry (Grade B — Chopping/Fries)'
      };
    }

    // Onions: peeling/flaking dark outer skin or dull/pale blotches have high lumStdDev (> 38) or low saturation (< 0.34) or high roughness
    if (lowerCrop.includes('onion')) {
      if (llmSuggestedGrade === 'C' || lumStdDev > 38 || avgRoughness > 15.5 || meanSat < 0.33 || darkPitRatio > 0.06) {
        return {
          grade: 'C',
          defect_tag: 'Peeling outer skin & surface blemish (Grade C — Paste/Gravy)'
        };
      }
      return {
        grade: 'B',
        defect_tag: 'Firm bulb, minor size variance (Grade B — Dicing)'
      };
    }

    // General produce fallback
    if (llmSuggestedGrade === 'C' || avgRoughness > 15 || lumStdDev > 36 || darkPitRatio > 0.05) {
      return {
        grade: 'C',
        defect_tag: 'Heavy surface blemish / wrinkle (Grade C — Puree/Sauce)'
      };
    }

    return {
      grade: 'B',
      defect_tag: 'Cosmetic shape variance (Grade B — Kitchen Chopping)'
    };
  } catch {
    return { grade: llmSuggestedGrade, defect_tag: 'Cosmetic variance' };
  }
}

// Local Pixel-Cluster Detector (Backup if offline)
function detectProduceBlobsOnCanvas(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const imgData = ctx.getImageData(0, 0, W, H).data;

  const GRID_X = 48;
  const GRID_Y = 36;
  const cellW = W / GRID_X;
  const cellH = H / GRID_Y;
  const mask = Array.from({ length: GRID_Y }, () => Array(GRID_X).fill(null));

  for (let gy = 3; gy < GRID_Y - 3; gy++) {
    for (let gx = 3; gx < GRID_X - 3; gx++) {
      const px = Math.floor((gx + 0.5) * cellW);
      const py = Math.floor((gy + 0.5) * cellH);
      const idx = (py * W + px) * 4;
      const r = imgData[idx], g = imgData[idx + 1], b = imgData[idx + 2];
      const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
      const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      if (lum < 28 || (lum > 205 && sat < 0.22) || sat < 0.20) continue;
      if (b > r + 8 || (b > 110 && g > r)) continue;

      let cropType = null;
      if (r > 95 && r > g * 1.28 && b >= g * 0.72 && b < r * 0.88 && (r - g) > 22) cropType = 'Onion';
      else if (r > 135 && r > g * 1.45 && b < 85 && sat > 0.42) cropType = 'Tomato';
      else if (r > 120 && g > 90 && b < 90 && r > g && g > b && sat >= 0.22 && sat < 0.55) cropType = 'Potato';
      else if (g > 90 && g > r * 1.15 && g > b * 1.18 && sat > 0.25) cropType = 'Cabbage';

      if (cropType) mask[gy][gx] = { cropType };
    }
  }

  const visited = Array.from({ length: GRID_Y }, () => Array(GRID_X).fill(false));
  const rawBlobs = [];

  for (let gy = 0; gy < GRID_Y; gy++) {
    for (let gx = 0; gx < GRID_X; gx++) {
      if (!mask[gy][gx] || visited[gy][gx]) continue;
      const queue = [[gx, gy]];
      visited[gy][gx] = true;
      const cells = [];
      const cropCounts = {};

      while (queue.length > 0) {
        const [cx, cy] = queue.shift();
        const cell = mask[cy][cx];
        cells.push({ x: cx, y: cy });
        cropCounts[cell.cropType] = (cropCounts[cell.cropType] || 0) + 1;

        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = cx + dx, ny = cy + dy;
            if (nx >= 0 && nx < GRID_X && ny >= 0 && ny < GRID_Y && !visited[ny][nx] && mask[ny][nx]) {
              visited[ny][nx] = true;
              queue.push([nx, ny]);
            }
          }
        }
      }

      if (cells.length >= 2) {
        const sumX = cells.reduce((s, c) => s + c.x, 0);
        const sumY = cells.reduce((s, c) => s + c.y, 0);
        const topCrop = Object.entries(cropCounts).sort((a, b) => b[1] - a[1])[0][0];
        const xPct = Math.round(((sumX / cells.length + 0.5) / GRID_X) * 100);
        const yPct = Math.round(((sumY / cells.length + 0.5) / GRID_Y) * 100);
        const patchAudit = analyzePatchTextureAndGrade(canvas, xPct, yPct, topCrop, 'B');

        rawBlobs.push({
          x: xPct,
          y: yPct,
          cellCount: cells.length,
          crop_name: topCrop,
          grade: patchAudit.grade,
          defect_tag: patchAudit.defect_tag
        });
      }
    }
  }

  rawBlobs.sort((a, b) => b.cellCount - a.cellCount);
  if (rawBlobs.length === 0) {
    return [];
  }

  const largest = rawBlobs[0];
  return rawBlobs.filter(b => b.cellCount >= Math.max(2, largest.cellCount * 0.22)).slice(0, 24);
}

const LanguageContext = createContext();

function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try {
      const saved = window.localStorage.getItem('khetflow_farmer_lang');
      return saved && TRANSLATIONS[saved] ? saved : 'en';
    } catch {
      return 'en';
    }
  });

  const setLang = useCallback((nextLang) => {
    const valid = TRANSLATIONS[nextLang] ? nextLang : 'en';
    setLangState(valid);
    try {
      window.localStorage.setItem('khetflow_farmer_lang', valid);
    } catch {
      // Ignore private-mode storage blocks
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
  }, [lang]);

  const t = (key) => TRANSLATIONS[lang]?.[key] || TRANSLATIONS['en']?.[key] || key;
  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

function LanguageSelector({ className = "" }) {
  const { lang, setLang } = useContext(LanguageContext);
  return (
    <div className={`relative z-50 ${className}`}>
      <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-2 py-1 shadow-xs">
        <Globe className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
        <select 
          value={lang} 
          onChange={(e) => setLang(e.target.value)}
          className="bg-transparent border-none text-xs font-bold text-slate-700 outline-none cursor-pointer focus:ring-0 py-0 pl-0.5 pr-1"
        >
          {LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.name}</option>)}
        </select>
      </div>
    </div>
  );
}

function KhetFlowLoader() {
  const text1 = "KHETFLOW";
  const text2 = ".COM";
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 font-sans fixed inset-0 z-[100]">
      <div className="flex items-baseline">
        {text1.split('').map((char, i) => (
          <span key={`t1-${i}`} className="text-4xl md:text-6xl font-black text-emerald-600 opacity-0 animate-reveal" style={{ animationDelay: `${i * 0.05}s`, animationFillMode: 'forwards', animationDuration: '0.2s' }}>{char}</span>
        ))}
        {text2.split('').map((char, i) => (
          <span key={`t2-${i}`} className="text-sm md:text-2xl font-black text-emerald-500 opacity-0 animate-reveal ml-[1px]" style={{ animationDelay: `${(text1.length + i) * 0.05}s`, animationFillMode: 'forwards', animationDuration: '0.2s' }}>{char}</span>
        ))}
      </div>
      <style>{`@keyframes reveal { 0% { opacity: 0; transform: scale(0.9) translateY(8px); } 100% { opacity: 1; transform: scale(1) translateY(0); } } .animate-reveal { animation-name: reveal; }`}</style>
    </div>
  );
}

// --- Clean Corporate B2B Styling (Eliminates AI-Generated Glows & Fixes Mobile Density) ---
function AnimatedBackground() {
  useEffect(() => {
    const style = document.createElement('style');
    style.innerHTML = `
      body {
        background-color: #f8fafc !important;
        background-image: radial-gradient(#e2e8f0 1px, transparent 1px) !important;
        background-size: 20px 20px !important;
        color: #0f172a;
        -webkit-font-smoothing: antialiased;
      }

      /* Subtle Corporate Highlighter Accents */
      .hl-green {
        background-color: #d1fae5;
        color: #065f46;
        padding: 0.05em 0.35em;
        border-radius: 0.3em;
        font-weight: 800;
      }
      .hl-yellow {
        background-color: #fef3c7;
        color: #92400e;
        padding: 0.05em 0.35em;
        border-radius: 0.3em;
        font-weight: 800;
      }

      input, textarea, select {
        background-color: #ffffff !important;
        border: 1px solid #cbd5e1 !important;
        transition: border-color 0.15s ease, box-shadow 0.15s ease !important;
      }
      input:focus, textarea:focus, select:focus {
        border-color: #059669 !important;
        box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.12) !important;
      }
    `;
    document.head.appendChild(style);
    return () => document.head.removeChild(style);
  }, []);

  return null;
}

// --- Weather Widget Component (Compact on Mobile, Executive on Desktop) ---
function getClusterCoords(loc = '') {
  const lower = (loc || '').toLowerCase();
  if (lower.includes('shillong') || lower.includes('meghalaya')) return [25.5788, 91.8933];
  if (lower.includes('jorhat')) return [26.7509, 94.2037];
  if (lower.includes('chandigarh') || lower.includes('punjab')) return [30.7333, 76.7794];
  if (lower.includes('delhi') || lower.includes('haryana') || lower.includes('hisar')) return [28.6139, 77.209];
  return [26.1445, 91.7362];
}

function mapWeatherCode(code) {
  if (code === 0) return { label: 'Clear Sky', rain: false };
  if (code <= 3) return { label: 'Partly Cloudy', rain: false };
  if (code <= 48) return { label: 'Misty', rain: false };
  return { label: 'Rain Showers', rain: true };
}

function WeatherWidget({ location, isMobileBox }) {
  const [weather, setWeather] = useState({
    temp: 28,
    condition: 'Clear Sky',
    humidity: 64,
    wind: 10,
    forecast: [
      { day: 'Today', temp: 28, rain: false },
      { day: 'Tmrw', temp: 27, rain: true },
      { day: 'Next', temp: 29, rain: false }
    ]
  });

  useEffect(() => {
    let mounted = true;
    const [fallbackLat, fallbackLon] = getClusterCoords(location);

    const loadForecast = async (lat, lon) => {
      try {
        const res = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max&timezone=auto&forecast_days=4`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!mounted || !data.current) return;
        const currentMeta = mapWeatherCode(Number(data.current.weather_code ?? 1));
        const dailyTimes = data.daily?.time || [];
        const dailyTemps = data.daily?.temperature_2m_max || [];
        const dailyCodes = data.daily?.weather_code || [];
        const nextDays = [1, 2, 3].map((idx) => {
          const d = dailyTimes[idx] ? new Date(`${dailyTimes[idx]}T00:00:00`) : new Date(Date.now() + idx * 86400000);
          return {
            day: d.toLocaleDateString('en-US', { weekday: 'short' }),
            temp: Math.round(dailyTemps[idx] ?? data.current.temperature_2m ?? 28),
            rain: mapWeatherCode(Number(dailyCodes[idx] ?? 1)).rain
          };
        });
        setWeather({
          temp: Math.round(data.current.temperature_2m ?? 28),
          condition: currentMeta.label,
          humidity: Math.round(data.current.relative_humidity_2m ?? 64),
          wind: Math.round(data.current.wind_speed_10m ?? 10),
          forecast: nextDays
        });
      } catch (err) {
        console.debug('Live weather fetch skipped:', err?.message);
      }
    };

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => loadForecast(pos.coords.latitude, pos.coords.longitude),
        () => loadForecast(fallbackLat, fallbackLon),
        { timeout: 3500, maximumAge: 300000 }
      );
    } else {
      loadForecast(fallbackLat, fallbackLon);
    }

    return () => {
      mounted = false;
    };
  }, [location]);

  if (isMobileBox) {
    return (
      <div className="md:hidden col-span-1 bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-xs flex flex-col justify-between min-h-[68px]">
        <div className="flex items-center justify-between">
          <div className="w-5 h-5 bg-amber-50 rounded-md flex items-center justify-center text-amber-500">
            <Sun className="w-3.5 h-3.5" />
          </div>
          <span className="text-[9px] font-bold text-slate-400">{weather.humidity}% RH</span>
        </div>
        <div className="mt-1">
          <div className="text-base font-black text-slate-800 leading-none">{weather.temp}°C</div>
          <div className="text-slate-500 font-bold text-[9px] mt-0.5 truncate">{weather.condition}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="hidden md:flex bg-white border border-slate-200/80 rounded-3xl px-8 py-6 text-slate-800 shadow-xs mb-6 flex-row justify-between items-center gap-8">
      <div className="flex items-center gap-5">
        <div className="w-16 h-16 bg-amber-50/80 border border-amber-200/60 rounded-2xl flex items-center justify-center shrink-0">
          <Sun className="w-8 h-8 text-amber-500" />
        </div>
        <div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-4xl font-black tracking-tight text-slate-900">{weather.temp}°</span>
            <span className="text-lg font-bold text-slate-500">{weather.condition}</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-500 mt-1">
            <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
            <span className="font-bold text-sm">{location || 'GPS / Regional Cluster'}</span>
          </div>
        </div>
      </div>

      <div className="flex gap-8 divide-x divide-slate-200">
        <div className="flex flex-col items-center px-4">
          <Droplets className="w-5 h-5 text-blue-500 mb-1" />
          <span className="text-lg font-extrabold text-slate-800">{weather.humidity}%</span>
          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Humidity</span>
        </div>
        <div className="flex flex-col items-center px-4">
          <Wind className="w-5 h-5 text-emerald-500 mb-1" />
          <span className="text-lg font-extrabold text-slate-800">{weather.wind} km/h</span>
          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Wind</span>
        </div>
      </div>

      <div className="flex gap-3 bg-slate-50 border border-slate-200/60 p-2.5 rounded-2xl">
        {weather.forecast.map((day, i) => (
          <div key={i} className="flex flex-col items-center gap-1 w-14">
            <span className="text-[11px] font-bold text-slate-400">{day.day}</span>
            <div className="my-0.5">
              {day.rain ? <CloudRain className="w-5 h-5 text-blue-400" /> : <Sun className="w-5 h-5 text-amber-400" />}
            </div>
            <span className="font-extrabold text-slate-700 text-xs">{day.temp}°</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// --- Mandi Ticker Component ---
function MandiTicker() {
  const rates = MANDI_RATES;

  return (
    <div className="bg-slate-900 text-white py-1.5 overflow-hidden relative z-30">
      <div className="flex items-center gap-4 animate-[marquee_30s_linear_infinite] whitespace-nowrap px-4">
        <span className="text-[10px] md:text-xs font-extrabold text-emerald-400 uppercase tracking-wider flex items-center gap-1">
          <TrendingUp className="w-3.5 h-3.5" /> LIVE AGMARKNET MANDI:
        </span>
        {[...rates, ...rates].map((rate, i) => (
          <div key={i} className="flex items-center gap-2 text-[11px] md:text-xs px-3 border-r border-slate-700">
            <span className="font-bold text-white">{rate.crop}</span>
            <span className="text-slate-400">Gr A: ₹{rate.gradeA}</span>
            <span className="text-emerald-400 font-bold">Gr B: ₹{rate.gradeB}</span>
            <span className="text-amber-400 font-bold">Gr C: ₹{rate.gradeC}</span>
          </div>
        ))}
      </div>
      <style>{`@keyframes marquee { 0% { transform: translateX(0); } 100% { transform: translateX(-50%); } }`}</style>
    </div>
  );
}

// --- QR Code Modal ---
function QRCodeModal({ listing, order, onClose }) {
  const [sha256Hash, setSha256Hash] = useState(listing?.sha256Seal || order?.sha256Seal || '');
  const codeId = order ? `order-${order.id}` : listing.id;

  useEffect(() => {
    const existingSeal = listing?.sha256Seal || order?.sha256Seal;
    if (!existingSeal) {
      generateSHA256Seal(
        order
          ? { orderId: order.id, farmerId: order.farmerId, farmName: order.farmName }
          : { id: listing.id, name: listing.name, grade: listing.grade, qty: listing.quantity }
      ).then(setSha256Hash);
    }
  }, [listing, order]);

  const qrData = JSON.stringify(
    order
      ? {
          orderId: order.id,
          id: order.id,
          farmerId: order.farmerId || order.items?.[0]?.farmerId,
          farmerName: order.farmerName || order.items?.[0]?.farmerName || 'Verified Farmer',
          farmName: order.farmName || order.items?.[0]?.farmName || 'Verified Farm',
          businessName: order.businessName || 'HORECA Buyer',
          sha256Seal: sha256Hash,
          timestamp: new Date().toISOString()
        }
      : {
          id: listing.id,
          listingId: listing.id,
          name: listing.name,
          quantity: listing.quantity,
          price: listing.price,
          grade: listing.grade,
          farmerId: listing.farmerId,
          farmerName: listing.farmerName || 'Verified Farmer',
          farmName: listing.farmName || 'Verified Farm',
          farmLocation: listing.farmLocation || 'Verified Location',
          sha256Seal: sha256Hash,
          timestamp: new Date().toISOString()
        }
  );

  const downloadQR = () => {
    const svg = document.getElementById(`qr-${codeId}`);
    if (!svg) return;
    const svgData = new XMLSerializer().serializeToString(svg);
    const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.onload = () => {
      canvas.width = (img.width || 220) + 32;
      canvas.height = (img.height || 220) + 32;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 16, 16);
      URL.revokeObjectURL(url);
      const downloadLink = document.createElement('a');
      const fileLabel = (order ? `Order_${order.id.slice(0, 8)}` : listing.name).replace(/\s+/g, '_');
      downloadLink.download = `${fileLabel}_QR.png`;
      downloadLink.href = canvas.toDataURL('image/png');
      downloadLink.click();
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-sm md:max-w-md overflow-hidden flex flex-col">
        <div className="p-5 text-center border-b border-slate-100">
          <h2 className="text-lg md:text-xl font-black text-slate-900 flex items-center justify-center gap-2">
            <QrCode className="w-5 h-5 text-emerald-600" />
            {order ? 'Order Custody QR Seal' : 'SHA-256 Product Code'}
          </h2>
          <p className="text-slate-500 font-medium text-xs mt-0.5">
            {order ? 'Show this QR to rider or buyer for custody transfer' : 'Scan to verify authenticity & grade'}
          </p>
        </div>

        <div className="p-6 flex flex-col items-center">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 mb-5">
            <QRCode id={`qr-${codeId}`} value={qrData} size={180} level="H" style={{ height: "auto", maxWidth: "100%", width: "100%" }} />
          </div>

          <div className="w-full bg-slate-50 rounded-2xl p-4 mb-5 text-left border border-slate-200/80">
            <div className="grid grid-cols-2 gap-y-2 text-xs md:text-sm">
              {order ? (
                <>
                  <span className="text-slate-500 font-bold">Order ID:</span>
                  <span className="font-mono font-extrabold text-slate-900 text-right">#{order.id.slice(0, 8)}</span>
                  <span className="text-slate-500 font-bold">Buyer:</span>
                  <span className="font-extrabold text-slate-900 text-right truncate">{order.businessName || 'HORECA Buyer'}</span>
                  <span className="text-slate-500 font-bold">Status:</span>
                  <span className="font-extrabold text-emerald-700 text-right uppercase">{order.status}</span>
                </>
              ) : (
                <>
                  <span className="text-slate-500 font-bold">Product:</span>
                  <span className="font-extrabold text-slate-900 text-right">{listing.name}</span>
                  <span className="text-slate-500 font-bold">Grade:</span>
                  <span className="font-extrabold text-emerald-700 text-right">Grade {listing.grade}</span>
                  <span className="text-slate-500 font-bold">Quantity:</span>
                  <span className="font-extrabold text-slate-900 text-right">{listing.quantity} kg</span>
                  <span className="text-slate-500 font-bold">Farm:</span>
                  <span className="font-extrabold text-slate-900 text-right truncate">{listing.farmName || 'My Farm'}</span>
                </>
              )}
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-200 flex justify-between text-[11px] text-slate-500 font-bold">
              <span>SHA-256 SEAL</span>
              <span className="font-mono text-emerald-700">{sha256Hash ? `${sha256Hash.slice(0, 14)}...` : codeId.substring(0, 12)}</span>
            </div>
          </div>

          <div className="flex gap-3 w-full">
            <button onClick={downloadQR} className="flex-1 flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white py-3 px-4 rounded-xl font-bold transition-all text-sm">
              <Download className="w-4 h-4" /> Download
            </button>
            <button onClick={onClose} className="flex-1 flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 py-3 px-4 rounded-xl font-bold transition-all text-sm">
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ==================== 3. INTELLIGENT MULTI-FACTOR PRICE DISCOVERY MODAL ====================

function PriceDiscoveryModal({ listing, onClose, onConfirm, setListing, farmerLocation }) {
  const cropIntel = getCropIntel(listing.name);
  const initialProfile = getRegionalMandiProfile(farmerLocation || 'Guwahati, Assam');
  const [geoState, setGeoState] = useState({
    loading: Boolean(navigator.geolocation),
    detectedCity: farmerLocation || 'Guwahati, Assam',
    mandiName: initialProfile.mandiName,
    regionalFactor: initialProfile.factor,
    horecaCount: initialProfile.baselineHoreca,
    hospitalsAndHostels: 14
  });

  const timeFactorObj = getTimeOfDayPricingFactor(new Date());

  useEffect(() => {
    let isMounted = true;
    const fallbackProfile = getRegionalMandiProfile(farmerLocation || 'Guwahati, Assam');

    if (!navigator.geolocation) {
      return () => { isMounted = false; };
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        let cityLabel = farmerLocation || 'Regional Cluster';
        let profile = fallbackProfile;

        try {
          const nomRes = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=12`, { headers: { 'Accept-Language': 'en' } });
          if (nomRes.ok) {
            const nomData = await nomRes.json();
            const addr = nomData.address || {};
            const town = addr.suburb || addr.city || addr.town || addr.county || '';
            const state = addr.state || '';
            cityLabel = [town, state].filter(Boolean).join(', ') || cityLabel;
            profile = getRegionalMandiProfile(`${cityLabel} ${nomData.display_name || ''}`);
          }
        } catch (err) {
          console.debug('Reverse geocode fallback:', err?.message);
        }

        let horecaFound = profile.baselineHoreca;
        let instFound = 14;
        try {
          const overpassQuery = `[out:json][timeout:5];(node["amenity"~"restaurant|fast_food|cafe|hotel|hospital|college"](around:8000,${latitude},${longitude}););out count;`;
          const ovRes = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: overpassQuery });
          if (ovRes.ok) {
            const ovData = await ovRes.json();
            const totalNodes = parseInt(ovData?.elements?.[0]?.tags?.total || '0', 10);
            if (totalNodes > 5) {
              horecaFound = Math.min(260, Math.max(20, totalNodes));
              instFound = Math.max(5, Math.round(horecaFound * 0.22));
            }
          }
        } catch (err) {
          console.debug('Overpass HORECA count fallback:', err?.message);
        }

        if (isMounted) {
          setGeoState({
            loading: false,
            detectedCity: cityLabel,
            mandiName: profile.mandiName,
            regionalFactor: profile.factor,
            horecaCount: horecaFound,
            hospitalsAndHostels: instFound
          });
        }
      },
      () => {
        if (isMounted) {
          setGeoState({
            loading: false,
            detectedCity: farmerLocation || 'Guwahati, Assam',
            mandiName: fallbackProfile.mandiName,
            regionalFactor: fallbackProfile.factor,
            horecaCount: fallbackProfile.baselineHoreca,
            hospitalsAndHostels: 14
          });
        }
      },
      { timeout: 4000, maximumAge: 60000 }
    );

    return () => { isMounted = false; };
  }, [farmerLocation]);

  const regionalGradeA = Math.round(cropIntel.gradeA * geoState.regionalFactor);
  const horecaSurgePct = Math.min(9, Math.max(3, Math.round(geoState.horecaCount / 11)));
  const horecaMultiplier = 1 + (horecaSurgePct / 100);

  const dynamicGradeB = Math.max(8, Math.round(cropIntel.gradeB * geoState.regionalFactor * horecaMultiplier * timeFactorObj.multiplier));
  const dynamicGradeC = Math.max(5, Math.round(cropIntel.gradeC * geoState.regionalFactor * horecaMultiplier * timeFactorObj.multiplier));
  const marketRate = listing.grade === 'B' ? dynamicGradeB : dynamicGradeC;

  const hasCustomPrice = Boolean(listing.priceEditedByUser);
  useEffect(() => {
    if (!hasCustomPrice) {
      setListing(prev => (prev.priceEditedByUser ? prev : { ...prev, price: marketRate }));
    }
  }, [marketRate, hasCustomPrice, setListing]);

  const userPrice = parseFloat(listing.price) || marketRate;
  const middlemanPrice = Math.max(2, Math.floor(regionalGradeA * 0.28));
  const multiplier = (userPrice / middlemanPrice).toFixed(1);
  const buyerSavingsPct = Math.max(18, Math.round(((regionalGradeA - userPrice) / regionalGradeA) * 100));

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 md:p-4 animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden border border-slate-200">
        
        <div className="p-4 border-b border-slate-100 flex items-center gap-3 shrink-0 bg-white">
          <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-800">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex-1">
            <h2 className="text-base md:text-lg font-black text-slate-900 tracking-tight">Live Price Discovery</h2>
            <p className="text-slate-500 text-[11px] font-medium">Agmarknet Mandi + Location + Nearby HORECA Demand</p>
          </div>
          <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold px-2.5 py-1 rounded-full flex items-center gap-1">
            <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></span>Live
          </span>
        </div>

        <div className="p-4 overflow-y-auto space-y-3.5 bg-slate-50/70 flex-1">
          
          <div className="grid grid-cols-3 gap-2">
            <div className="bg-white border border-slate-200/80 rounded-xl p-2.5">
              <span className="text-[9px] font-extrabold text-slate-400 uppercase flex items-center gap-1"><MapPin className="w-3 h-3 text-emerald-600"/> Cluster</span>
              <p className="text-xs font-black text-slate-800 truncate mt-0.5">{geoState.detectedCity}</p>
              <p className="text-[9px] font-bold text-slate-500 truncate">{geoState.mandiName}</p>
            </div>
            <div className="bg-white border border-slate-200/80 rounded-xl p-2.5">
              <span className="text-[9px] font-extrabold text-slate-400 uppercase flex items-center gap-1"><ShoppingBag className="w-3 h-3 text-blue-600"/> HORECA Nearby</span>
              <p className="text-xs font-black text-slate-800 mt-0.5"><span className="hl-green">{geoState.horecaCount} Kitchens</span></p>
              <p className="text-[9px] font-bold text-emerald-700">+{horecaSurgePct}% Demand ({geoState.hospitalsAndHostels} Inst.)</p>
            </div>
            <div className="bg-white border border-slate-200/80 rounded-xl p-2.5">
              <span className="text-[9px] font-extrabold text-slate-400 uppercase flex items-center gap-1"><Clock className="w-3 h-3 text-amber-500"/> Time Pulse</span>
              <p className="text-xs font-black text-slate-800 mt-0.5">{new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
              <p className="text-[9px] font-bold text-amber-700 truncate">{timeFactorObj.badgeText}</p>
            </div>
          </div>

          <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 relative overflow-hidden">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-black text-slate-900 text-sm">
                  {listing.name || 'Produce'} — <span className="hl-green">Grade {listing.grade}</span> Reference Rate
                </h3>
                <div className="flex items-baseline gap-2.5 mt-1">
                  <span className="text-3xl font-black text-slate-900">₹{marketRate} <span className="text-sm font-bold text-slate-500">/ kg</span></span>
                  <span className="text-emerald-800 font-extrabold text-[11px] hl-yellow">▲ +{horecaSurgePct}% HORECA Surge</span>
                </div>
                <p className="text-[11px] font-bold text-slate-600 mt-1">
                  Commercial Fit: <strong>{listing.grade === 'B' ? cropIntel.bestUseB : cropIntel.bestUseC}</strong>
                </p>
              </div>

              <div className="flex flex-col gap-1 bg-white p-1 rounded-xl border border-emerald-200 shrink-0">
                <button
                  type="button"
                  onClick={() => setListing({ ...listing, grade: 'B', price: dynamicGradeB, priceEditedByUser: false })}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-all ${listing.grade === 'B' ? 'bg-emerald-600 text-white' : 'text-slate-600'}`}
                >
                  Gr B: ₹{dynamicGradeB}
                </button>
                <button
                  type="button"
                  onClick={() => setListing({ ...listing, grade: 'C', price: dynamicGradeC, priceEditedByUser: false })}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-all ${listing.grade === 'C' ? 'bg-amber-500 text-white' : 'text-slate-600'}`}
                >
                  Gr C: ₹{dynamicGradeC}
                </button>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-extrabold text-slate-800 text-xs md:text-sm flex items-center gap-1">Price Comparison <Info className="w-3.5 h-3.5 text-slate-400"/></h3>
              <span className="text-[11px] font-bold text-slate-700 hl-green">HORECA saves {buyerSavingsPct}%</span>
            </div>
            
            <div className="space-y-2.5">
              <div className="flex items-center gap-3">
                <span className="w-28 text-xs font-bold text-slate-500">Middleman</span>
                <div className="flex-1 h-4 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-rose-400 rounded-full" style={{ width: `${Math.min(100, Math.round((middlemanPrice / regionalGradeA) * 100))}%` }}></div>
                </div>
                <span className="w-10 text-right font-black text-slate-700 text-xs">₹{middlemanPrice}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="w-28 text-xs font-bold text-slate-500">Local Mandi (Gr A)</span>
                <div className="flex-1 h-4 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-amber-400 rounded-full w-full"></div>
                </div>
                <span className="w-10 text-right font-black text-slate-700 text-xs">₹{regionalGradeA}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="w-28 text-xs font-extrabold text-emerald-700">Your Ask Price</span>
                <div className="flex-1 h-4 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${Math.min(100, Math.round((userPrice / regionalGradeA) * 100))}%` }}></div>
                </div>
                <span className="w-10 text-right font-black text-emerald-700 text-xs">₹{userPrice}</span>
              </div>
            </div>

            <div className="mt-3.5 bg-slate-50 border border-slate-200/80 rounded-xl p-2.5 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-600 shrink-0" />
              <p className="text-xs text-slate-700 font-medium">
                You earn <span className="hl-green">{multiplier}x higher price</span> than distress dumping to middlemen.
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <div className="flex gap-3.5 items-center">
              <div className="w-20 h-20 rounded-xl overflow-hidden relative shrink-0 bg-slate-100 border border-slate-200">
                {listing.imagePreview ? (
                  <img src={listing.imagePreview} alt="Produce" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center"><Camera className="w-6 h-6 text-slate-300"/></div>
                )}
                <div className="absolute bottom-1 left-1 right-1 bg-white/95 px-1 py-0.5 rounded text-[8px] font-black text-slate-800 text-center">
                  Gr {listing.grade} • {listing.quantity || '0'} kg
                </div>
              </div>

              <div className="flex-1">
                <label className="text-xs font-bold text-emerald-700 flex items-center gap-1 mb-1"><Wand2 className="w-3.5 h-3.5"/> AI Suggested Price (Editable)</label>
                <div className="relative">
                  <input 
                    type="number" 
                    value={listing.price} 
                    onChange={(e) => setListing({...listing, price: e.target.value, priceEditedByUser: true})}
                    className="w-full bg-emerald-50/50 border border-emerald-300 rounded-xl px-3.5 py-2 outline-none text-xl font-black text-emerald-950"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-emerald-700 font-bold text-sm">/kg</span>
                </div>
                <p className="text-[10px] text-slate-500 font-bold mt-1">
                  Est. Batch Total: <strong className="text-slate-900">₹{Math.round((parseFloat(listing.quantity) || 0) * userPrice)}</strong>
                </p>
              </div>
            </div>
          </div>

        </div>

        <div className="p-4 bg-white border-t border-slate-100 shrink-0">
          <button 
            onClick={onConfirm} 
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl shadow-sm transition-colors active:scale-95 flex items-center justify-center gap-2 text-sm"
          >
            <UploadCloud className="w-4 h-4" />
            Publish Listing at ₹{userPrice}/kg
          </button>
        </div>

      </div>
    </div>
  );
}

// ==================== 4. QWEN 3.8-27B AI BATCH CAMERA MODAL (ACCURATE B vs C GRADING) ====================

function AICameraModal({ onClose, onComplete }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  const streamRef = useRef(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [reviewData, setReviewData] = useState(null);
  const [scanError, setScanError] = useState('');

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    try {
      stopCamera();
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }
      });
      streamRef.current = mediaStream;
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
    } catch (err) {
      console.warn("Camera access issue:", err);
    }
  }, [stopCamera]);

  useEffect(() => {
    startCamera();
    return () => stopCamera();
  }, [startCamera, stopCamera]);

  // Recomputes batch Grade B and Grade C counts directly from the verified item dots so they NEVER mismatch
  const buildSyncedBatchesFromItems = (itemsList) => {
    const map = {};
    itemsList.forEach(item => {
      const crop = item.crop_name || 'Onion';
      if (!map[crop]) {
        map[crop] = {
          crop_name: crop,
          grade_b_count: 0,
          grade_c_count: 0,
          defect_notes: '',
          isSelected: true
        };
      }
      if (item.grade === 'C') map[crop].grade_c_count += 1;
      else map[crop].grade_b_count += 1;
    });

    return Object.values(map).map(b => {
      if (b.grade_b_count > 0 && b.grade_c_count > 0) {
        b.defect_notes = `${b.grade_b_count} firm Grade B (chopping) + ${b.grade_c_count} blemished/wrinkled Grade C (puree/gravy)`;
      } else if (b.grade_c_count > 0) {
        b.defect_notes = `Surface wrinkling, pits, or peeling skin detected — Grade C (processing/mash fit)`;
      } else {
        b.defect_notes = `Firm texture with minor shape/size variance — Grade B (HORECA kitchen fit)`;
      }
      return b;
    });
  };

  const runVisionAuditOnCanvas = async (canvas) => {
    const base64Image = canvas.toDataURL('image/jpeg', 0.84);
    const localItems = detectProduceBlobsOnCanvas(canvas);

    try {
      const groqKey = import.meta.env.VITE_GROQ_API_KEY || '';
      if (!groqKey) throw new Error('No API key configured');

      const promptText = `You are an expert Indian mandi agricultural quality auditor. Analyze the produce in this image and classify every single item into Grade B or Grade C.
STRICT GRADING RUBRIC:
- Grade "B": Firm surface, intact skin, only minor shape/size asymmetry (good for restaurant chopping).
- Grade "C": Shriveled or wrinkled skin, deep surface pits/indentations/cracks, peeling/flaking outer layers, dark blemishes, or heavy deformation (good for mash/puree/paste).
CRITICAL RULES:
1. Inspect EACH visible item individually! If a potato is wrinkled, shriveled, or has a pit/crack, you MUST grade it "C" (NOT "B"). If an onion has peeling/frayed dark skin or flat deformation, grade it "C".
2. Count ONLY the actual vegetables visible. Never place coordinates on keyboards, desks, or background objects.
3. Return ONLY valid JSON with no markdown in this exact format:
{"items": [{"x": 48, "y": 33, "grade": "B", "crop_name": "Onion", "defect_tag": "Firm bulb, minor size variance"}, {"x": 58, "y": 42, "grade": "C", "crop_name": "Onion", "defect_tag": "Peeling outer skin"}, {"x": 50, "y": 54, "grade": "C", "crop_name": "Potato", "defect_tag": "Shriveled skin & surface pit"}]}`;

      let response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${groqKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: "qwen/qwen3.8-27b",
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: promptText },
                { type: "image_url", image_url: { url: base64Image } }
              ]
            }
          ],
          temperature: 0.1,
          max_tokens: 1200
        })
      });

      let data = await response.json();

      if (data.error) {
        response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${groqKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: "meta-llama/llama-4-scout-17b-16e-instruct",
            messages: [
              {
                role: "user",
                content: [
                  { type: "text", text: promptText },
                  { type: "image_url", image_url: { url: base64Image } }
                ]
              }
            ],
            temperature: 0.1,
            max_tokens: 1200
          })
        });
        data = await response.json();
      }

      if (data.error) throw new Error(data.error.message);

      let rawContent = data.choices[0].message.content;
      rawContent = rawContent.replace(/```json/g, '').replace(/```/g, '').trim();
      const firstBrace = rawContent.indexOf('{');
      const lastBrace = rawContent.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace !== -1) {
        rawContent = rawContent.slice(firstBrace, lastBrace + 1);
      }

      const resultObj = JSON.parse(rawContent);
      const rawItems = Array.isArray(resultObj.items) && resultObj.items.length > 0 ? resultObj.items : localItems;

      // Cross-verify every item's (x, y) patch on the canvas for wrinkles, pits, and skin peeling!
      const verifiedItems = rawItems.map(item => {
        const audit = analyzePatchTextureAndGrade(canvas, item.x, item.y, item.crop_name, item.grade || 'B');
        return {
          x: item.x,
          y: item.y,
          crop_name: item.crop_name || 'Onion',
          grade: audit.grade,
          defect_tag: item.defect_tag || audit.defect_tag
        };
      });

      const syncedBatches = buildSyncedBatchesFromItems(verifiedItems);

      setReviewData({
        image: base64Image,
        modelLabel: 'Qwen 3.8-27B Vision (Cloud)',
        batches: syncedBatches,
        items: verifiedItems,
        noAutoDetect: verifiedItems.length === 0
      });
      stopCamera();
    } catch (error) {
      console.warn("Using local pixel-texture vision audit:", error);
      const fallbackBatches = localItems.length > 0
        ? buildSyncedBatchesFromItems(localItems)
        : [{
            crop_name: 'Tomato',
            grade_b_count: 1,
            grade_c_count: 0,
            defect_notes: 'No produce cluster auto-detected — adjust crop/counts manually below.',
            isSelected: true
          }];
      setReviewData({
        image: base64Image,
        modelLabel: 'Local Surface Texture Audit',
        batches: fallbackBatches,
        items: localItems,
        noAutoDetect: localItems.length === 0
      });
      stopCamera();
    }
  };

  const captureBatchAndAnalyze = async () => {
    if (!videoRef.current || !canvasRef.current || isAnalyzing) return;
    setIsAnalyzing(true);

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const MAX_WIDTH = 1024;
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 480;
    const scale = MAX_WIDTH / vw;
    canvas.width = MAX_WIDTH;
    canvas.height = vh * scale;

    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    await runVisionAuditOnCanvas(canvas);
    setIsAnalyzing(false);
  };

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsAnalyzing(true);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = async () => {
        const canvas = canvasRef.current;
        const scale = Math.min(1, 1024 / img.width);
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        await runVisionAuditOnCanvas(canvas);
        setIsAnalyzing(false);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  // Interactive Dot Click: Tap any dot on the photo to flip its grade between B and C!
  const toggleItemDotGrade = (itemIdx) => {
    const updatedItems = reviewData.items.map((it, i) => {
      if (i !== itemIdx) return it;
      const nextGrade = it.grade === 'B' ? 'C' : 'B';
      return {
        ...it,
        grade: nextGrade,
        defect_tag: nextGrade === 'C' ? 'Surface blemish / wrinkle (Grade C)' : 'Firm cosmetic Grade B'
      };
    });
    const prevSelection = {};
    reviewData.batches.forEach(b => { prevSelection[b.crop_name] = b.isSelected; });
    const updatedBatches = buildSyncedBatchesFromItems(updatedItems).map(b => ({
      ...b,
      isSelected: prevSelection[b.crop_name] !== undefined ? prevSelection[b.crop_name] : true
    }));
    setReviewData({ ...reviewData, items: updatedItems, batches: updatedBatches });
  };

  const toggleBatchSelection = (index) => {
    const newBatches = [...reviewData.batches];
    newBatches[index].isSelected = !newBatches[index].isSelected;
    setReviewData({ ...reviewData, batches: newBatches });
  };

  const adjustCount = (idx, field, delta, e) => {
    e.stopPropagation();
    const newBatches = [...reviewData.batches];
    newBatches[idx][field] = Math.max(0, (parseInt(newBatches[idx][field]) || 0) + delta);
    setReviewData({ ...reviewData, batches: newBatches });
  };

  const handleConfirmAndList = () => {
    if (!reviewData) return;
    setScanError('');
    const selectedBatches = reviewData.batches.filter(b => b.isSelected);
    if (selectedBatches.length === 0) {
      setScanError("Please select at least one produce batch to list.");
      return;
    }

    const finalItemsToLog = [];
    selectedBatches.forEach(batch => {
      const bCount = parseInt(batch.grade_b_count) || 0;
      const cCount = parseInt(batch.grade_c_count) || 0;
      const unitKg = getCropIntel(batch.crop_name).unitWeightKg || 0.12;

      if (bCount > 0) finalItemsToLog.push({ name: batch.crop_name, grade: "B", count: bCount, weight: Number((bCount * unitKg).toFixed(2)), image: reviewData.image });
      if (cCount > 0) finalItemsToLog.push({ name: batch.crop_name, grade: "C", count: cCount, weight: Number((cCount * unitKg).toFixed(2)), image: reviewData.image });
    });

    if (finalItemsToLog.length === 0) {
      setScanError("Please ensure at least 1 Grade B or Grade C item count is set.");
      return;
    }

    onComplete(finalItemsToLog);
  };

  // VIEW 1: AR REVIEW SCREEN
  if (reviewData) {
    return (
      <div className="fixed inset-0 z-[150] bg-slate-950 flex flex-col animate-in fade-in">
        <div className="px-4 py-3 flex justify-between items-center bg-slate-900 text-white border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5">
            <Aperture className="w-5 h-5 text-emerald-400" />
            <div>
              <span className="font-extrabold tracking-wide text-sm md:text-base block leading-tight">AI Batch Audit</span>
              <span className="text-[10px] text-emerald-400 font-bold block">{reviewData.modelLabel || 'Qwen 3.8-27B Vision'} • Surface Texture Verified</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-3 text-xs font-bold bg-white/10 px-3 py-1 rounded-full">
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block"></span> Grade B (Firm)</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block"></span> Grade C (Wrinkled/Pitted)</span>
            </div>
            <button onClick={onClose} className="p-2 bg-white/10 rounded-full hover:bg-white/20 transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Image Container with Interactive Grade B (Green) & Grade C (Amber) Dots */}
        <div className="flex-1 relative overflow-hidden bg-slate-950 flex items-center justify-center p-3">
          <div className="relative inline-block max-w-2xl max-h-[50vh] rounded-2xl overflow-hidden shadow-2xl border border-white/15">
            <img src={reviewData.image} alt="Batch" className="block max-h-[50vh] w-auto h-auto object-contain" />
            
            {reviewData.items.map((item, idx) => (
              <div 
                key={idx}
                onClick={() => toggleItemDotGrade(idx)}
                title="Tap dot to toggle Grade B / C"
                className={`absolute w-5 h-5 md:w-6 md:h-6 rounded-full border-2 border-white shadow-[0_0_12px_rgba(0,0,0,0.9)] transform -translate-x-1/2 -translate-y-1/2 flex items-center justify-center group cursor-pointer transition-transform hover:scale-125 ${
                  item.grade === 'C' ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
                style={{ left: `${item.x}%`, top: `${item.y}%` }}
              >
                <span className="text-[9px] font-black text-white leading-none">{item.grade}</span>
                <div className={`absolute -top-8 left-1/2 -translate-x-1/2 text-white text-[10px] font-black px-2 py-0.5 rounded shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 ${
                  item.grade === 'C' ? 'bg-amber-600' : 'bg-emerald-600'
                }`}>
                  {item.crop_name} Gr-{item.grade}: {item.defect_tag || 'Tap to switch'}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Action Panel */}
        <div className="bg-white rounded-t-3xl p-4 md:p-6 shadow-2xl relative z-20 max-h-[48vh] overflow-y-auto">
          <div className="flex justify-between items-center mb-3 pb-2 border-b border-slate-100">
            <h3 className="text-base md:text-lg font-black text-slate-900">Select Produce to List</h3>
            <span className="text-[11px] font-bold text-slate-500 hl-yellow">Tap any dot on photo or +/- to adjust</span>
          </div>
          
            <div className="space-y-2.5 mb-4">
            {scanError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" /> {scanError}
              </div>
            )}
            {reviewData.noAutoDetect && (
              <div className="bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2">
                <Info className="w-4 h-4 shrink-0" /> Could not isolate produce contours automatically. Adjust crop name or counts below.
              </div>
            )}
            {reviewData.batches.map((batch, idx) => {
              const unitKg = getCropIntel(batch.crop_name).unitWeightKg || 0.12;
              const estKg = ((batch.grade_b_count + batch.grade_c_count) * unitKg).toFixed(2);
              return (
                <div 
                  key={idx} 
                  onClick={() => toggleBatchSelection(idx)}
                  className={`flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2.5 p-3 md:p-4 rounded-2xl border cursor-pointer transition-all ${
                    batch.isSelected ? 'bg-emerald-50/50 border-emerald-300 shadow-xs' : 'bg-slate-50 border-slate-200 opacity-60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-5 h-5 rounded flex items-center justify-center border transition-colors shrink-0 ${
                      batch.isSelected ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white border-slate-300'
                    }`}>
                      {batch.isSelected && <Check className="w-3.5 h-3.5" />}
                    </div>
                    <div>
                      <span className="font-black text-slate-900 text-sm md:text-base">{batch.crop_name}</span>
                      <span className="ml-2 text-xs font-bold text-slate-500">(~{estKg} kg est.)</span>
                      {batch.defect_notes && <p className="text-[11px] text-slate-600 font-medium mt-0.5">{batch.defect_notes}</p>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 self-end sm:self-center">
                    <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-xl border border-emerald-300">
                      <button type="button" onClick={(e) => adjustCount(idx, 'grade_b_count', -1, e)} className="w-5 h-5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-xs flex items-center justify-center">-</button>
                      <span className="text-sm font-black text-emerald-700 min-w-[16px] text-center">{batch.grade_b_count}</span>
                      <button type="button" onClick={(e) => adjustCount(idx, 'grade_b_count', 1, e)} className="w-5 h-5 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-black text-xs flex items-center justify-center">+</button>
                      <span className="text-[10px] font-extrabold text-emerald-700 ml-0.5">Gr B</span>
                    </div>

                    <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-xl border border-amber-300">
                      <button type="button" onClick={(e) => adjustCount(idx, 'grade_c_count', -1, e)} className="w-5 h-5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-xs flex items-center justify-center">-</button>
                      <span className="text-sm font-black text-amber-600 min-w-[16px] text-center">{batch.grade_c_count}</span>
                      <button type="button" onClick={(e) => adjustCount(idx, 'grade_c_count', 1, e)} className="w-5 h-5 rounded bg-amber-100 hover:bg-amber-200 text-amber-800 font-black text-xs flex items-center justify-center">+</button>
                      <span className="text-[10px] font-extrabold text-amber-700 ml-0.5">Gr C</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex gap-3">
            <button 
              onClick={() => { setReviewData(null); startCamera(); }}
              className="px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-black rounded-xl transition-colors active:scale-95 text-sm"
            >
              Retake
            </button>
            <button 
              onClick={handleConfirmAndList}
              className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-black py-3 rounded-xl shadow-sm transition-all active:scale-95 flex items-center justify-center gap-2 text-sm"
            >
              <CheckCircle2 className="w-4 h-4" /> List Selected
            </button>
          </div>
        </div>
      </div>
    );
  }

  // VIEW 2: CAMERA CAPTURE SCREEN
  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-black/95 backdrop-blur-xs animate-in fade-in">
      <div className="relative w-full h-[84vh] bg-black flex flex-col justify-center items-center overflow-hidden">
        
        <div className="absolute top-0 left-0 right-0 z-30 p-4 flex justify-between items-center bg-gradient-to-b from-black/80 to-transparent">
          <div className="flex items-center gap-2 bg-black/50 px-3.5 py-1.5 rounded-full border border-white/15">
            <Aperture className="w-4 h-4 text-emerald-400" />
            <span className="text-white font-bold tracking-wide text-xs">Qwen 3.8-27B Batch Scanner</span>
          </div>
          <button onClick={onClose} className="bg-black/50 p-2 rounded-full text-white border border-white/15">
            <X className="w-5 h-5" />
          </button>
        </div>

        <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 w-full h-full object-cover opacity-90" />
        <canvas ref={canvasRef} className="hidden" />
        <input ref={fileInputRef} type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />

        <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none p-6">
          <div className="relative w-full max-w-md aspect-[4/3] border-2 border-dashed border-white/50 rounded-2xl flex items-center justify-center bg-white/5">
            {isAnalyzing ? (
              <div className="flex flex-col items-center">
                <ScanLine className="w-10 h-10 text-emerald-400 mb-2 animate-pulse" />
                <span className="text-emerald-400 font-black text-xs uppercase tracking-widest text-center px-4">Auditing Surface & Grade...</span>
              </div>
            ) : (
              <span className="text-white/80 font-bold text-xs uppercase tracking-widest text-center px-4">
                Align produce inside frame
              </span>
            )}
          </div>
        </div>

        <div className="absolute bottom-8 left-0 right-0 flex items-center justify-center gap-5 z-40">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isAnalyzing}
            className="bg-white/20 hover:bg-white/30 backdrop-blur-xs text-white border border-white/30 px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5"
          >
            <UploadCloud className="w-4 h-4 text-emerald-300" /> Upload Photo
          </button>
          <button 
            onClick={captureBatchAndAnalyze}
            disabled={isAnalyzing}
            className={`w-18 h-18 rounded-full border-4 flex items-center justify-center transition-all ${isAnalyzing ? 'border-slate-500 bg-slate-600/50' : 'border-white bg-white/20 hover:bg-white/40 active:scale-95'}`}
          >
            <div className={`w-12 h-12 rounded-full ${isAnalyzing ? 'bg-slate-400' : 'bg-white'}`}></div>
          </button>
        </div>
      </div>

      <div className="flex-1 bg-white rounded-t-3xl p-4 flex flex-col justify-center items-center z-30 -mt-4">
        <h3 className="text-slate-900 font-black text-base md:text-lg mb-0.5">AI Mixed Batch Audit</h3>
        <p className="text-slate-500 font-medium text-xs text-center max-w-sm">Separates firm Grade B produce from wrinkled/pitted Grade C stock automatically.</p>
      </div>
    </div>
  );
}

// --- Supporting Modals ---
function TrackingListModal({ orders, onClose, onSelectOrder }) {
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-in fade-in">
      <div className="bg-white w-full max-w-lg rounded-3xl p-5 shadow-2xl border border-slate-200 max-h-[85vh] flex flex-col">
        <div className="flex justify-between items-center pb-3.5 border-b border-slate-100">
          <h3 className="text-lg font-black text-slate-900 flex items-center gap-2"> Select Order to Track</h3>
          <button onClick={onClose} className="p-1.5 hover:bg-slate-100 rounded-full text-slate-500"><X className="w-5 h-5" /></button>
        </div>
        <div className="py-3 overflow-y-auto space-y-2.5 flex-1">
          {orders.length === 0 ? (
            <p className="text-center text-slate-500 font-bold py-8 text-sm">No active orders to track yet.</p>
          ) : (
            orders.map((o) => (
              <div key={o.id} onClick={() => onSelectOrder(o)} className="p-3.5 rounded-2xl border border-slate-200 hover:border-emerald-500 cursor-pointer transition-all flex justify-between items-center">
                <div>
                  <p className="font-extrabold text-slate-900 text-sm">{o.businessName || 'Business Buyer'}</p>
                  <p className="text-xs font-bold text-slate-400">Order #{o.id.slice(0, 8)} • {o.deliveryAddress || 'Verified Hub'}</p>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">Track ➝</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function FarmerVerificationModal({ order, onClose, onVerify }) {
  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-in fade-in">
      <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-slate-200 text-center">
        <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-3 border border-emerald-200"><ShieldCheck className="w-7 h-7" /></div>
        <h3 className="text-lg font-black text-slate-900">Start Delivery (QC)</h3>
        <p className="text-xs font-bold text-slate-500 mt-1 mb-5">Confirm quality seal on crate for Order #{order.id.slice(0, 8)}.</p>
        <div className="flex gap-3">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-sm">Cancel</button>
          <button onClick={async () => { await updateDoc(doc(db, 'orders', order.id), { status: 'picked' }); onVerify(); }} className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white font-black text-sm">Confirm & Dispatch</button>
        </div>
      </div>
    </div>
  );
}

// --- LIVE TRACKING MAP MODAL (OSRM ROAD ROUTE) ---
function LiveTrackingModal({ order, onClose }) {
  const mapRef = useRef(null);
  const mapContainerRef = useRef(null);
  const layersRef = useRef([]);
  const [routeInfo, setRouteInfo] = useState(null);

  const progress = useMemo(() => {
    if (order.status === 'delivered') return 100;
    if (order.status === 'picked') return 65;
    if (order.status === 'accepted') return 35;
    return 15;
  }, [order.status]);

  useEffect(() => {
    let cancelled = false;
    estimateOrderLogistics(order).then((res) => {
      if (!cancelled) setRouteInfo(res);
    });
    return () => { cancelled = true; };
  }, [order]);

  useEffect(() => {
    let mounted = true;
    const initMap = () => {
      if (!mounted || mapRef.current || !mapContainerRef.current || !window.L) return;
      const map = window.L.map(mapContainerRef.current, { zoomControl: false }).setView([26.1445, 91.7362], 12);
      window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap' }).addTo(map);
      mapRef.current = map;
      setTimeout(() => { if (mapRef.current) mapRef.current.invalidateSize(); }, 250);
    };

    if (!window.L) {
      if (!document.getElementById('leaflet-css-cdn')) {
        const link = document.createElement('link');
        link.id = 'leaflet-css-cdn';
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(link);
      }
      const script = document.createElement('script');
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.onload = initMap;
      document.head.appendChild(script);
    } else {
      initMap();
    }

    return () => {
      mounted = false;
      if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !window.L || !routeInfo) return;

    layersRef.current.forEach((l) => map.removeLayer(l));
    layersRef.current = [];

    const pts = Array.isArray(routeInfo.geometry) && routeInfo.geometry.length >= 2
      ? routeInfo.geometry
      : [routeInfo.originCoords, routeInfo.destCoords];

    const line = window.L.polyline(pts, {
      color: '#059669',
      weight: 4.5,
      opacity: 0.92,
      lineCap: 'round',
      lineJoin: 'round',
      dashArray: routeInfo.source === 'estimate' ? '8, 8' : null
    }).addTo(map);

    const dotIcon = (color) => window.L.divIcon({
      html: `<div style="background: ${color}; width: 14px; height: 14px; border-radius: 50%; border: 2px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.3);"></div>`,
      className: '', iconSize: [14, 14], iconAnchor: [7, 7]
    });
    const om = window.L.marker(routeInfo.originCoords, { icon: dotIcon('#059669') })
      .addTo(map)
      .bindPopup(`<b>Farm Origin</b><br/>${order.farmAddress || order.farmName || ''}`);
    const dm = window.L.marker(routeInfo.destCoords, { icon: dotIcon('#2563eb') })
      .addTo(map)
      .bindPopup(`<b>Buyer Destination</b><br/>${order.deliveryAddress || ''}`);

    const idx = Math.min(pts.length - 1, Math.max(0, Math.round((pts.length - 1) * (progress / 100))));
    const truckPos = pts[idx];
    const truckIcon = window.L.divIcon({
      html: `<div style="background: white; border: 2px solid #059669; border-radius: 50%; width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; font-size: 18px; box-shadow: 0 3px 6px rgba(0,0,0,0.25);">🚚</div>`,
      className: '', iconSize: [36, 36], iconAnchor: [18, 18]
    });
    const tm = window.L.marker(truckPos, { icon: truckIcon }).addTo(map);
    layersRef.current.push(line, om, dm, tm);

    map.fitBounds(window.L.latLngBounds(pts), { padding: [36, 36], maxZoom: 14 });
  }, [routeInfo, progress, order.farmAddress, order.farmName, order.deliveryAddress]);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-3xl rounded-3xl overflow-hidden shadow-2xl flex flex-col border border-slate-200">
        <div className="p-4 md:p-5 bg-white border-b border-slate-100 flex justify-between items-center">
          <div>
            <h2 className="font-black flex items-center gap-2 text-base md:text-xl text-slate-900"> Live Order Tracking</h2>
            <p className="text-slate-500 font-bold text-xs mt-0.5">
              Order ID: #{order.id.slice(0, 8)} {routeInfo ? `• ${routeInfo.distanceKm} km (~${routeInfo.durationMin} min road route)` : ''}
            </p>
          </div>
          <button onClick={onClose} className="p-2 bg-slate-100 rounded-full hover:bg-slate-200 text-slate-600"><X className="w-4 h-4"/></button>
        </div>
        <div className="relative h-60 md:h-80 w-full bg-slate-100 border-y border-slate-200">
          <div ref={mapContainerRef} className="absolute inset-0 w-full h-full z-0"></div>
          <div className="absolute top-3 left-3 z-[400] bg-white text-emerald-700 font-extrabold text-[11px] px-3 py-1.5 rounded-full shadow-md border border-emerald-200 flex items-center gap-1.5">
            <span className="w-2 h-2 bg-emerald-500 rounded-full animate-ping"></span> Live GPS Active
          </div>
        </div>
        <div className="p-4 md:p-6 bg-white">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/60">
              <span className="block text-slate-400 font-bold text-[10px] uppercase mb-0.5">Buyer</span>
              <span className="font-extrabold text-slate-900 text-sm">{order.businessName || 'Business Client'}</span>
            </div>
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/60">
              <span className="block text-slate-400 font-bold text-[10px] uppercase mb-0.5">Address</span>
              <span className="font-extrabold text-slate-900 text-sm truncate block">{order.deliveryAddress || 'Verified Hub'}</span>
            </div>
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/60">
              <span className="block text-slate-400 font-bold text-[10px] uppercase mb-0.5">Net Payout</span>
              <span className="font-extrabold text-emerald-600 text-sm">₹{((order.items?.reduce((sum, item) => sum + (item.price * item.cartQuantity), 0) || 0) * 0.9).toFixed(0)}</span>
            </div>
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/60">
              <span className="block text-slate-400 font-bold text-[10px] uppercase mb-0.5">Status</span>
              <span className="font-extrabold text-slate-900 text-sm">{progress === 100 ? 'Delivered' : 'In Transit'}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// --- Chatbot Component ---
function Chatbot() {
  const { lang } = useContext(LanguageContext);
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef(null);
  const content = BOT_TRANSLATIONS[lang] || BOT_TRANSLATIONS['en'];
  const displayedMessages = useMemo(
    () => (messages.length > 0 ? messages : [{ type: 'bot', text: content.welcome }]),
    [messages, content.welcome]
  );

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [displayedMessages, isTyping]);

  const handleOptionClick = (option) => {
    setMessages(prev => [...prev, { type: 'user', text: option.text }]);
    setIsTyping(true);
    setTimeout(() => { setIsTyping(false); setMessages(prev => [...prev, { type: 'bot', text: content.answers[option.id] }]); }, 700);
  };

  const handleSend = () => {
    if (!inputText.trim()) return;
    setMessages(prev => [...prev, { type: 'user', text: inputText }]);
    const lowerInput = inputText.toLowerCase();
    setInputText("");
    setIsTyping(true);
    let responseId = 'default';
    if (lowerInput.includes('sell') || lowerInput.includes('bechna')) responseId = 'sell';
    else if (lowerInput.includes('score') || lowerInput.includes('credit')) responseId = 'score';
    else if (lowerInput.includes('loan') || lowerInput.includes('money')) responseId = 'loan';
    else if (lowerInput.includes('pay') || lowerInput.includes('status')) responseId = 'payment';
    else if (lowerInput.includes('support') || lowerInput.includes('help')) responseId = 'support';
    else if (lowerInput.includes('scan') || lowerInput.includes('camera')) responseId = 'scan';
    setTimeout(() => { setIsTyping(false); setMessages(prev => [...prev, { type: 'bot', text: content.answers[responseId] }]); }, 800);
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end pointer-events-none">
      <div className={`pointer-events-auto bg-white rounded-3xl shadow-2xl border border-slate-200 w-[90vw] md:w-96 h-[450px] mb-3 flex flex-col overflow-hidden transition-all duration-200 origin-bottom-right ${isOpen ? 'scale-100 opacity-100' : 'scale-0 opacity-0'}`}>
        <div className="bg-slate-900 p-3.5 flex justify-between items-center text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-emerald-500/20 rounded-full flex items-center justify-center border border-emerald-400/30"><Bot className="w-4 h-4 text-emerald-400" /></div>
            <div>
              <h3 className="font-extrabold text-sm">{content.title}</h3>
              <span className="text-[10px] text-emerald-400 flex items-center gap-1 font-bold"><span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse"></span> Online</span>
            </div>
          </div>
          <button onClick={() => setIsOpen(false)} className="p-1.5 rounded-full text-slate-400 hover:text-white"><X className="w-4 h-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
          {displayedMessages.map((msg, idx) => (
            <div key={idx} className={`flex ${msg.type === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[82%] rounded-2xl p-3 text-xs font-semibold leading-relaxed ${msg.type === 'user' ? 'bg-emerald-600 text-white rounded-br-none' : 'bg-slate-100 text-slate-800 rounded-bl-none'}`}>{msg.text}</div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>
        <div className="px-3 py-2 bg-slate-50 border-t border-slate-100 overflow-x-auto whitespace-nowrap">
          <div className="flex gap-1.5">
            {content.options.map(opt => (
              <button key={opt.id} onClick={() => handleOptionClick(opt)} className="px-2.5 py-1 bg-white text-emerald-700 text-[11px] font-bold rounded-full border border-slate-200 hover:bg-emerald-50">{opt.text}</button>
            ))}
          </div>
        </div>
        <div className="p-2.5 bg-white border-t border-slate-100 flex gap-2 items-center">
          <input type="text" value={inputText} onChange={(e) => setInputText(e.target.value)} onKeyPress={(e) => e.key === 'Enter' && handleSend()} placeholder={content.placeholder} className="flex-1 rounded-xl px-3 py-2 text-xs outline-none font-bold text-slate-800" />
          <button onClick={handleSend} disabled={!inputText.trim() || isTyping} className="bg-emerald-600 hover:bg-emerald-700 text-white p-2 rounded-xl"><Send className="w-4 h-4" /></button>
        </div>
      </div>
      <button onClick={() => setIsOpen(!isOpen)} className="pointer-events-auto bg-slate-900 text-white p-3.5 rounded-full shadow-lg hover:bg-black transition-all">
        {isOpen ? <X className="w-5 h-5" /> : <Bot className="w-5 h-5 text-emerald-400" />}
      </button>
    </div>
  );
}

// --- Custom UI Components ---
function PremiumButton({ children, onClick, variant = 'primary', loading = false, disabled = false, fullWidth = false, size = 'md', icon, style = {}, ...props }) {
  const variants = {
    primary: { background: '#059669', color: 'white', border: 'none' },
    success: { background: '#059669', color: 'white', border: 'none' },
    danger: { background: '#ef4444', color: 'white', border: 'none' },
    ghost: { background: 'transparent', border: '1px solid #cbd5e1', color: '#334155' },
    outline: { background: 'transparent', border: '2px solid #059669', color: '#059669' }
  };
  const sizes = { sm: { padding: '0.5rem 1rem', fontSize: '0.875rem' }, md: { padding: '0.7rem 1.4rem', fontSize: '0.9rem' }, lg: { padding: '0.8rem 1.75rem', fontSize: '0.95rem' } };
  return (
    <button onClick={onClick} disabled={disabled || loading} className={`flex items-center justify-center gap-2 rounded-xl font-bold transition-all ${disabled || loading ? 'opacity-60 cursor-not-allowed' : 'hover:shadow-sm active:scale-[0.99]'}`} style={{ ...variants[variant], ...sizes[size], width: fullWidth ? '100%' : 'auto', ...style }} {...props}>
      {loading ? 'Processing...' : <>{icon && <span>{icon}</span>}<span>{children}</span></>}
    </button>
  );
}

function PremiumInput({ label, error, icon, helperText, ...props }) {
  return (
    <div className="w-full space-y-1">
      {label && <label className="block text-xs font-bold text-slate-700">{label}</label>}
      <div className="relative flex items-center">
        {icon && <div className="absolute left-3.5 text-slate-400 z-10">{icon}</div>}
        <input {...props} className={`w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 ${icon ? 'pl-10' : ''} outline-none font-medium text-slate-800 placeholder:text-slate-400 text-sm`} />
      </div>
      {error && <p className="text-xs font-bold text-rose-500 mt-1">{error}</p>}
      {helperText && !error && <p className="text-xs font-bold text-slate-400 mt-1">{helperText}</p>}
    </div>
  );
}

// --- Landing Page ---
function FarmerLanding() {
  const navigate = useNavigate();
  const { t } = useContext(LanguageContext);
  return (
    <div className="min-h-screen flex flex-col relative overflow-hidden font-sans">
      <AnimatedBackground />
      <header className="relative z-50 w-full max-w-5xl mx-auto px-4 pt-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-emerald-600 rounded-lg flex items-center justify-center text-white shadow-xs">
            <Leaf className="w-4 h-4" />
          </div>
          <span className="font-black text-slate-900 text-sm tracking-tight">KhetFlow Farmer</span>
        </div>
        <div className="flex items-center gap-2">
          <LanguageSelector />
          <button
            onClick={() => navigate('/login')}
            className="text-xs font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg hover:bg-emerald-100 transition-colors"
          >
            {t('loginHere')}
          </button>
        </div>
      </header>
      <div className="relative z-10 flex-1 w-full max-w-5xl mx-auto px-4 py-12 flex flex-col items-center justify-center text-center">
        <div className="w-20 h-20 md:w-28 md:h-28 mb-6 bg-white border border-slate-200 rounded-3xl flex items-center justify-center shadow-sm">
          <Leaf className="w-10 h-10 md:w-14 md:h-14 text-emerald-600" strokeWidth={2} />
        </div>
        <h1 className="text-3xl md:text-6xl font-black tracking-tight mb-3 text-slate-900">
          KhetFlow <span className="text-emerald-600">Farmer</span>
        </h1>
        <p className="text-base md:text-xl text-slate-600 font-bold mb-3">{t('heroSubtitle')}</p>
        <p className="text-sm md:text-base text-slate-500 font-medium mb-8 max-w-xl mx-auto">{t('heroDesc')}</p>
        <button onClick={() => navigate('/login')} className="bg-emerald-600 text-white text-base md:text-lg font-extrabold py-3.5 px-8 rounded-xl shadow-md hover:bg-emerald-700 transition-all flex items-center gap-2">
          <span>{t('startSelling')}</span>
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}

// --- Auth Page ---
function AuthPage({ isLogin }) {
  const navigate = useNavigate();
  const { t } = useContext(LanguageContext);
  const [form, setForm] = useState({
    identifier: '',
    password: '',
    farmerName: '',
    farmName: '',
    phone: '',
    location: '',
    hasTransport: false,
    vehicleType: '',
    vehiclePlate: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      let loginEmail = form.identifier.trim();
      const isEmailLogin = loginEmail.includes('@');
      let phoneDigits = '';

      if (!isEmailLogin) {
        phoneDigits = loginEmail.replace(/[^0-9]/g, '');
        if (phoneDigits.length < 10) throw new Error(t('invalidIdentifier'));
        loginEmail = `${phoneDigits}@farmer.khetflow.com`;
      } else {
        phoneDigits = form.phone.replace(/[^0-9]/g, '');
      }

      if (isLogin) {
        await signInWithEmailAndPassword(auth, loginEmail, form.password);
        navigate('/dashboard');
      } else {
        if (form.hasTransport && (!form.vehicleType || !form.vehiclePlate.trim())) {
          throw new Error(t('missingTransportDetails'));
        }
        const userCred = await createUserWithEmailAndPassword(auth, loginEmail, form.password);
        await setDoc(doc(db, 'farmers', userCred.user.uid), {
          farmerName: form.farmerName.trim(),
          farmName: form.farmName.trim(),
          email: loginEmail,
          phone: phoneDigits || '',
          farmerPhone: phoneDigits || '',
          location: form.location.trim(),
          userType: 'farmer',
          hasTransport: form.hasTransport,
          vehicleType: form.hasTransport ? form.vehicleType : '',
          vehiclePlate: form.hasTransport ? form.vehiclePlate.trim().toUpperCase() : '',
          totalEarnings: 0,
          pendingEarnings: 0,
          khetScore: 760,
          createdAt: serverTimestamp()
        });
        navigate('/dashboard');
      }
    } catch (err) {
      let errorMsg = (err.message || '').replace('Firebase: ', '').replace('auth/', '');
      if (errorMsg.includes('invalid-credential')) errorMsg = t('invalidCreds');
      if (errorMsg.includes('email-already-in-use')) errorMsg = t('alreadyRegistered');
      setError(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col relative font-sans">
      <AnimatedBackground />
      <header className="relative z-50 w-full max-w-5xl mx-auto px-4 pt-4 pb-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate('/welcome')}
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-600 hover:text-emerald-700 bg-white/90 border border-slate-200 px-3 py-1.5 rounded-lg transition-colors"
        >
          <Leaf className="w-3.5 h-3.5 text-emerald-600" />
          <span>{t('learnMore')}</span>
        </button>
        <LanguageSelector />
      </header>
      <div className="flex-1 flex items-center justify-center px-4 py-4 md:p-8 relative z-10">
        <div className="w-full max-w-5xl mx-auto flex flex-col lg:flex-row gap-6 lg:gap-16 items-center justify-center">
          <div className="w-full lg:w-1/2 flex flex-col items-center lg:items-start text-center lg:text-left order-1">
            <div className="w-11 h-11 mb-3 bg-emerald-600 rounded-xl flex items-center justify-center shadow-sm"><Leaf className="w-5 h-5 text-white" /></div>
            <h1 className="text-2xl sm:text-3xl md:text-5xl font-black text-slate-900 mb-2">KhetFlow <span className="text-emerald-600">Farmer</span></h1>
            <p className="text-xs md:text-base text-slate-500 font-medium mb-4 lg:mb-6 max-w-md leading-relaxed">{t('brandDesc')}</p>
            <div className="grid grid-cols-3 gap-2 sm:gap-3 w-full max-w-md">
              {[
                { label: t('statIncome'), value: '+30%', icon: <IndianRupee className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> },
                { label: t('statZeroWaste'), value: '100%', icon: <Leaf className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> },
                { label: t('statBuyers'), value: '1.2k+', icon: <ShoppingBag className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> }
              ].map((stat, i) => (
                <div key={i} className="bg-white rounded-xl sm:rounded-2xl p-2.5 sm:p-4 text-center border border-slate-200/80 flex flex-col items-center">
                  <div className="mb-1 text-slate-400">{stat.icon}</div>
                  <div className="text-sm sm:text-lg font-black text-emerald-600 mb-0.5">{stat.value}</div>
                  <div className="text-slate-500 font-bold text-[8px] sm:text-[9px] uppercase tracking-wide">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="w-full max-w-md lg:w-1/2 flex justify-center order-2">
            <div className="bg-white rounded-3xl shadow-lg border border-slate-200/90 p-5 sm:p-6 md:p-8 w-full">
              <div className="mb-5 text-center">
                <h2 className="text-xl md:text-2xl font-black text-slate-900 mb-1">{isLogin ? t('welcomeBack') : t('joinKhetFlow')}</h2>
                <p className="text-slate-500 font-medium text-xs">{isLogin ? t('loginDesc') : t('regDesc')}</p>
              </div>
              {error && <div className="bg-rose-50 border border-rose-200 text-rose-600 px-3.5 py-2.5 rounded-xl mb-4 flex items-center gap-2 text-xs font-bold"><AlertCircle className="w-4 h-4 shrink-0" />{error}</div>}
              <form onSubmit={handleSubmit} className="space-y-3.5">
                {!isLogin && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <PremiumInput label={t('yourName')} name="farmerName" placeholder={t('namePlaceholder')} value={form.farmerName} onChange={(e) => setForm({...form, farmerName: e.target.value})} required />
                    <PremiumInput label={t('farmName')} name="farmName" placeholder={t('farmPlaceholder')} value={form.farmName} onChange={(e) => setForm({...form, farmName: e.target.value})} required />
                  </div>
                )}
                <PremiumInput label={t('identifier')} name="identifier" type="text" placeholder={t('identifierPlaceholder')} icon={<Mail className="w-4 h-4" />} value={form.identifier} onChange={(e) => setForm({...form, identifier: e.target.value})} required />
                {!isLogin && form.identifier.includes('@') && (
                  <PremiumInput label={t('optionalPhone')} name="phone" type="tel" placeholder={t('phonePlaceholder')} icon={<Phone className="w-4 h-4" />} value={form.phone} onChange={(e) => setForm({...form, phone: e.target.value})} required />
                )}
                <PremiumInput label={t('password')} name="password" type="password" placeholder="••••••••" icon={<ShieldCheck className="w-4 h-4" />} value={form.password} onChange={(e) => setForm({...form, password: e.target.value})} required />
                {!isLogin && (
                  <div className="space-y-3">
                    <PremiumInput label={t('location')} name="location" type="text" placeholder={t('locationPlaceholder')} icon={<MapPin className="w-4 h-4" />} value={form.location} onChange={(e) => setForm({...form, location: e.target.value})} required />
                    <label className="flex items-center gap-2.5 text-xs text-slate-700 font-bold cursor-pointer">
                      <input type="checkbox" checked={form.hasTransport} onChange={(e) => setForm({...form, hasTransport: e.target.checked})} className="w-4 h-4 text-emerald-600 rounded border-slate-300 accent-emerald-600" />
                      {t('ownTransport')}
                    </label>
                    {form.hasTransport && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-emerald-50/50 border border-emerald-200 rounded-2xl">
                        <div className="w-full space-y-1">
                          <label className="block text-xs font-bold text-slate-700">{t('vehicleType')}</label>
                          <select
                            value={form.vehicleType}
                            onChange={(e) => setForm({ ...form, vehicleType: e.target.value })}
                            required
                            className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold text-slate-800 text-xs"
                          >
                            <option value="">{t('selectVehicle')}</option>
                            <option value="Mini Truck / Tempo">Mini Truck / Tempo</option>
                            <option value="Pickup Van">Pickup Van</option>
                            <option value="3-Wheeler Cargo">3-Wheeler Cargo</option>
                            <option value="Tractor Trolley">Tractor Trolley</option>
                          </select>
                        </div>
                        <PremiumInput
                          label={t('vehiclePlate')}
                          name="vehiclePlate"
                          type="text"
                          placeholder={t('vehiclePlatePlaceholder')}
                          value={form.vehiclePlate}
                          onChange={(e) => setForm({ ...form, vehiclePlate: e.target.value })}
                          required
                        />
                      </div>
                    )}
                  </div>
                )}
                <PremiumButton type="submit" loading={loading} fullWidth size="lg">{isLogin ? t('login') : t('createAccount')}</PremiumButton>
              </form>
              <div className="mt-5 text-center text-xs text-slate-500 font-medium">
                {isLogin ? t('dontHaveAcc') : t('alreadyHaveAcc')}{' '}
                <button type="button" onClick={() => { navigate(isLogin ? '/register' : '/login'); setError(''); }} className="text-emerald-600 font-bold hover:text-emerald-700">{isLogin ? t('createFarmerAcc') : t('loginHere')}</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProtectedRoute({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => { setUser(u); setLoading(false); });
    return unsubscribe;
  }, []);
  if (loading) return <KhetFlowLoader />;
  return user ? children : <Navigate to="/login" />;
}

// ==================== 5. MAIN DASHBOARD (CORPORATE B2B UI + COMPACT MOBILE MARKETPLACE) ====================

function Dashboard() {
  const navigate = useNavigate();
  const { t, lang, setLang } = useContext(LanguageContext);
  const [user, setUser] = useState(null);
  const [farmerData, setFarmerData] = useState(null);
  const [view, setView] = useState('listings');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [showPriceDiscovery, setShowPriceDiscovery] = useState(false);
  
  const [uploading, setUploading] = useState(false);
  const [isAutoFilled, setIsAutoFilled] = useState(false);
  const [selectedListing, setSelectedListing] = useState(null);
  
  const [scannedItems, setScannedItems] = useState([]);
  const [showBatchSummary, setShowBatchSummary] = useState(false);

  const handleCameraComplete = (batchesToList) => {
    setShowCameraModal(false);
    if (batchesToList && batchesToList.length > 0) {
      setScannedItems(batchesToList);
      setShowBatchSummary(true);
    }
  };

  const [listings, setListings] = useState([]);
  const [orders, setOrders] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  
  const [showQRModal, setShowQRModal] = useState(false);
  const [selectedOrderForQR, setSelectedOrderForQR] = useState(null);
  const [totalEarnings, setTotalEarnings] = useState(0);
  const [pendingEarnings, setPendingEarnings] = useState(0);
  const [activeCategory, setActiveCategory] = useState('Vegetables');
  const [khetScore, setKhetScore] = useState(760);
  const [toastMsg, setToastMsg] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const showNotice = useCallback((text, type = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(prev => (prev?.text === text ? null : prev)), 3600);
  }, []);
  
  const [transportPools, setTransportPools] = useState([]);
  const [joinId, setJoinId] = useState(null);
  const [joinWeight, setJoinWeight] = useState('');
  const [pickupLocation, setPickupLocation] = useState('');

  const [showVerificationModal, setShowVerificationModal] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);

  const [trackingOrder, setTrackingOrder] = useState(null);
  const [showTrackingList, setShowTrackingList] = useState(false);

  const mandiRates = MANDI_RATES;
  const [searchTerm, setSearchTerm] = useState('');

  const [newListing, setNewListing] = useState({
    name: '',
    quantity: '',
    price: '',
    grade: 'B',
    description: '',
    imageFile: null,
    imagePreview: null,
    isFlashSale: false,
    flashSaleDiscount: 0,
    flashSaleEndTime: ''
  });

  const calculateEarnings = useCallback(async (uid, preloadedOrders = null) => {
    try {
      const allOrders = preloadedOrders || (await getDocs(collection(db, 'orders'))).docs.map(d => ({ id: d.id, ...d.data() }));
      let delivered = 0, pending = 0, deliveredCount = 0;
      const uniqueCrops = new Set();

      allOrders.forEach(order => {
        if (order.items) {
          const farmerItems = order.items.filter(item => item.farmerId === uid);
          if (farmerItems.length === 0) return;
          const orderTotal = farmerItems.reduce((sum, item) => sum + (item.price * item.cartQuantity), 0);
          const farmerEarning = orderTotal * 0.9;
          farmerItems.forEach(item => uniqueCrops.add(item.name));

          if (order.status === 'delivered') {
            delivered += farmerEarning;
            deliveredCount++;
          } else if (order.status === 'pending' || order.status === 'accepted' || order.status === 'picked') {
            pending += farmerEarning;
          }
        }
      });

      setTotalEarnings(delivered);
      setPendingEarnings(pending);

      // Matches KhetScore breakdown UI: 760 baseline +25/delivery (cap 80) +5/₹1000 (cap 35) +10/crop (cap 25), max 900
      const reliability = Math.min(deliveredCount * 25, 80);
      const volumeBonus = Math.min(Math.floor(delivered / 1000) * 5, 35);
      const diversity = Math.min(uniqueCrops.size * 10, 25);
      const finalScore = Math.min(900, Math.floor(760 + reliability + volumeBonus + diversity));
      setKhetScore(finalScore);

      await setDoc(doc(db, 'farmers', uid), { totalEarnings: delivered, pendingEarnings: pending, khetScore: finalScore }, { merge: true });
    } catch (error) {
      console.error('Error calculating earnings:', error);
    }
  }, []);

  const fetchFarmerData = useCallback(async (uid) => {
    try {
      const docSnap = await getDoc(doc(db, 'farmers', uid));
      if (docSnap.exists()) {
        const data = docSnap.data();
        setFarmerData(data);
        if (data.khetScore) setKhetScore(data.khetScore);
      }
    } catch (error) {
      console.error('Error fetching farmer data:', error);
    }
  }, []);

  const fetchListings = useCallback(async (uid) => {
    try {
      const q = query(collection(db, 'listings'), where('farmerId', '==', uid));
      const snapshot = await getDocs(q);
      setListings(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (error) {
      console.error('Error fetching listings:', error);
    }
  }, []);

  const fetchOrders = useCallback(async (uid) => {
    try {
      const ordersSnapshot = await getDocs(collection(db, 'orders'));
      const allOrders = ordersSnapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      const farmerOrders = allOrders.filter(order => order.items && order.items.some(item => item.farmerId === uid));
      setOrders(farmerOrders.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)));

      const deliveredOrders = farmerOrders.filter(order => order.status === 'delivered');
      const txns = deliveredOrders.map(order => {
        const farmerItems = order.items.filter(item => item.farmerId === uid);
        const orderTotal = farmerItems.reduce((sum, item) => sum + (item.price * item.cartQuantity), 0);
        return {
          id: `TXN-${order.id.substring(0, 6).toUpperCase()}`,
          orderId: order.id,
          date: order.createdAt?.toDate ? order.createdAt.toDate().toLocaleDateString() : new Date().toLocaleDateString(),
          amount: (orderTotal * 0.9).toFixed(2),
          status: 'Completed',
          items: farmerItems.length
        };
      });
      setTransactions(txns);
      await calculateEarnings(uid, allOrders);
    } catch (error) {
      console.error('Error fetching orders:', error);
    }
  }, [calculateEarnings]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      if (u) {
        setUser(u);
        Promise.all([
          fetchFarmerData(u.uid),
          fetchListings(u.uid),
          fetchOrders(u.uid)
        ]);
      } else {
        setUser(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, [fetchFarmerData, fetchListings, fetchOrders]);

  useEffect(() => {
    const q = query(collection(db, 'transport_pools'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      setTransportPools(data);
    });
    return () => unsubscribe();
  }, []);

  const markReadyForPickup = async (orderId) => {
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        readyForPickup: true,
        readyAt: serverTimestamp(),
        farmerSelfDelivery: farmerData?.hasTransport || false,
        farmerPhone: farmerData?.farmerPhone || farmerData?.phone || ''
      });
      showNotice('Order marked Ready for Pickup!', 'success');
      await fetchOrders(user.uid);
    } catch (error) {
      showNotice('Error: ' + error.message, 'error');
    }
  };

  const handleStartDelivery = (order) => {
    setSelectedOrder(order);
    setShowVerificationModal(true);
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5000000) {
      showNotice('Image too large! Please choose an image smaller than 5MB.', 'error');
      return;
    }
    try {
      const compressed = await compressImageToDataUrl(file, 800, 0.78);
      setNewListing(prev => ({ ...prev, imageFile: file, imagePreview: compressed }));
    } catch (err) {
      showNotice(err.message || 'Could not process image.', 'error');
    }
  };

  const handleAddListing = (e) => {
    e.preventDefault();
    let currentPrice = newListing.price;
    if (!currentPrice) {
      const matchedCrop = getCropIntel(newListing.name);
      currentPrice = newListing.grade === 'B' ? matchedCrop.gradeB : matchedCrop.gradeC;
    }
    setNewListing({ ...newListing, price: currentPrice });
    setShowPriceDiscovery(true);
  };

  const executeAddListing = async () => {
    setUploading(true);
    try {
      const parsedPrice = parseFloat(newListing.price);
      const parsedQty = parseFloat(newListing.quantity);
      const finalPrice = newListing.isFlashSale
        ? parsedPrice * (1 - parseFloat(newListing.flashSaleDiscount) / 100)
        : parsedPrice;

      const sha256Seal = await generateSHA256Seal({ farmerId: user.uid, name: newListing.name, grade: newListing.grade, price: finalPrice, ts: Date.now() });

      const listing = {
        farmerId: user.uid,
        farmerName: farmerData?.farmerName || user.displayName || 'Verified Farmer',
        farmName: farmerData?.farmName || 'My Farm',
        farmLocation: farmerData?.location || 'Location not specified',
        farmerPhone: farmerData?.farmerPhone || farmerData?.phone || '',
        name: newListing.name,
        quantity: parsedQty,
        initialQuantity: parsedQty,
        price: finalPrice,
        originalPrice: parsedPrice,
        grade: newListing.grade,
        sha256Seal,
        image: newListing.imagePreview || '',
        icon: getCropIcon(newListing.name),
        description: newListing.description,
        savings: newListing.grade === 'B' ? '40-50%' : '50-60%',
        status: 'active',
        isFlashSale: newListing.isFlashSale,
        flashSaleDiscount: newListing.isFlashSale ? parseFloat(newListing.flashSaleDiscount) : 0,
        flashSaleEndTime: newListing.isFlashSale ? newListing.flashSaleEndTime : null,
        createdAt: serverTimestamp(),
        hasTrackingCode: true
      };

      await addDoc(collection(db, 'listings'), listing);
      showNotice('Produce listing published to marketplace!', 'success');
      setNewListing({ name: '', quantity: '', price: '', grade: 'B', description: '', imageFile: null, imagePreview: null, isFlashSale: false, flashSaleDiscount: 0, flashSaleEndTime: '', priceEditedByUser: false });
      setShowPriceDiscovery(false);
      setShowAddForm(false);
      await fetchListings(user.uid);
      if (scannedItems.length > 0) setShowBatchSummary(true);
    } catch (error) {
      showNotice('Error listing product: ' + error.message, 'error');
    } finally {
      setUploading(false);
    }
  };

  const confirmDeleteListing = async () => {
    if (!confirmDeleteId) return;
    try {
      await deleteDoc(doc(db, 'listings', confirmDeleteId));
      setConfirmDeleteId(null);
      showNotice('Listing removed.', 'success');
      await fetchListings(user.uid);
    } catch (error) {
      showNotice('Error deleting listing: ' + error.message, 'error');
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    navigate('/login');
  };

  const handleJoinPool = async (pool) => {
    if (!joinWeight || !pickupLocation) {
      showNotice('Please provide both weight and pickup location on the highway.', 'error');
      return;
    }
    const weight = parseInt(joinWeight, 10);
    if (!weight || weight <= 0) {
      showNotice('Enter a valid cargo weight in kg.', 'error');
      return;
    }
    if (pool.filledCapacity + weight > pool.totalCapacity) {
      showNotice(`Exceeds capacity! Only ${pool.totalCapacity - pool.filledCapacity}kg space left.`, 'error');
      return;
    }
    try {
      const pickupCoords = await geocodeLocation(pickupLocation.trim());
      const isFull = (pool.filledCapacity + weight) >= pool.totalCapacity;
      await updateDoc(doc(db, 'transport_pools', pool.id), {
        filledCapacity: increment(weight),
        farmerCount: increment(1),
        status: isFull ? 'full' : 'open'
      });
      await addDoc(collection(db, `transport_pools/${pool.id}/joiners`), {
        riderId: user.uid,
        riderName: farmerData?.farmerName || 'Farmer',
        farmerPhone: farmerData?.farmerPhone || farmerData?.phone || '',
        weightAdded: weight,
        pickupLocation: pickupLocation,
        pickupCoords,
        type: 'farmer',
        timestamp: serverTimestamp()
      });
      setJoinId(null);
      setJoinWeight('');
      setPickupLocation('');
      showNotice('Successfully reserved space on this Milk-Run truck!', 'success');
    } catch (err) {
      showNotice(err.message, 'error');
    }
  };

  if (loading) return <KhetFlowLoader />;

  return (
    <div className="min-h-screen bg-transparent pb-20 font-sans">
      <AnimatedBackground />

      {toastMsg && (
        <div className={`fixed top-4 right-4 z-[220] px-4 py-3 rounded-2xl shadow-xl border text-xs font-extrabold flex items-center gap-2.5 animate-in fade-in ${
          toastMsg.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-slate-900 border-slate-800 text-white'
        }`}>
          {toastMsg.type === 'error' ? <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
          <span>{toastMsg.text}</span>
          <button onClick={() => setToastMsg(null)} className="ml-2 opacity-70 hover:opacity-100"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {confirmDeleteId && (
        <div className="fixed inset-0 z-[210] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-5 text-center">
            <div className="w-11 h-11 rounded-full bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto mb-3"><Trash2 className="w-5 h-5" /></div>
            <h3 className="text-base font-black text-slate-900 mb-1">{t('confirmDeleteTitle')}</h3>
            <p className="text-xs font-medium text-slate-500 mb-5">{t('confirmDeleteDesc')}</p>
            <div className="flex gap-2.5">
              <button onClick={() => setConfirmDeleteId(null)} className="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs hover:bg-slate-200">{t('cancel')}</button>
              <button onClick={confirmDeleteListing} className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white font-bold text-xs hover:bg-rose-700">{t('confirmDeleteBtn')}</button>
            </div>
          </div>
        </div>
      )}

      {(showQRModal && (selectedListing || selectedOrderForQR)) && (
        <QRCodeModal
          listing={selectedListing}
          order={selectedOrderForQR}
          onClose={() => { setShowQRModal(false); setSelectedListing(null); setSelectedOrderForQR(null); }}
        />
      )}

      {showPriceDiscovery && (
        <PriceDiscoveryModal 
          listing={newListing} 
          setListing={setNewListing} 
          onClose={() => setShowPriceDiscovery(false)} 
          onConfirm={executeAddListing} 
          farmerLocation={farmerData?.location}
        />
      )}

      {showVerificationModal && selectedOrder && (
        <FarmerVerificationModal
          order={selectedOrder}
          onClose={() => { setShowVerificationModal(false); setSelectedOrder(null); }}
          onVerify={async () => {
            showNotice('Quality verified! Order is now In Transit.', 'success');
            setShowVerificationModal(false);
            setSelectedOrder(null);
            await fetchOrders(user.uid);
          }}
        />
      )}

      {showTrackingList && (
        <TrackingListModal
          orders={orders}
          onClose={() => setShowTrackingList(false)}
          onSelectOrder={(order) => { setShowTrackingList(false); setTrackingOrder(order); }}
        />
      )}

      {trackingOrder && (
        <LiveTrackingModal order={trackingOrder} onClose={() => setTrackingOrder(null)} />
      )}

      {/* Top Sticky Corporate Navbar */}
      <div className="sticky top-0 z-40 bg-white border-b border-slate-200/90 shadow-xs print:hidden">
        <MandiTicker />
        <div className="max-w-7xl mx-auto px-2.5 md:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row justify-between items-center py-1.5 md:py-0 md:h-16 gap-1.5 md:gap-4">
            
            <div className="w-full md:w-auto flex justify-between items-center shrink-0">
              <div className="flex items-center gap-2 shrink-0">
                <div className="w-8 h-8 md:w-10 md:h-10 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-center text-emerald-600">
                  <Leaf className="w-4 h-4 md:w-5 md:h-5" />
                </div>
                <div>
                  <h1 className="text-xs md:text-sm font-black text-slate-900 leading-tight truncate max-w-[140px] md:max-w-[180px]">
                    {farmerData?.farmName || 'My Farm'}
                  </h1>
                  <p className="text-[9px] md:text-[11px] text-slate-500 font-bold leading-none">{t('farmerDash')}</p>
                </div>
              </div>

              <div className="flex md:hidden items-center gap-1.5 shrink-0">
                <LanguageSelector />
                <button onClick={handleLogout} className="p-1.5 bg-slate-100 rounded-lg text-slate-500 hover:text-rose-600">
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex-1 flex justify-start md:justify-center w-full overflow-x-auto scrollbar-none py-0.5">
              <div className="flex bg-slate-100 border border-slate-200/70 p-1 rounded-xl min-w-max gap-0.5 md:gap-1">
                <button onClick={() => setView('listings')} className={`flex items-center gap-1.5 px-2.5 py-1.5 md:px-3 lg:px-3.5 rounded-lg text-[11px] lg:text-xs font-extrabold transition-all whitespace-nowrap ${view === 'listings' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>
                  <Package className="w-3.5 h-3.5" /> {t('listings')}
                </button>
                <button onClick={() => setView('orders')} className={`flex items-center gap-1.5 px-2.5 py-1.5 md:px-3 lg:px-3.5 rounded-lg text-[11px] lg:text-xs font-extrabold transition-all whitespace-nowrap relative ${view === 'orders' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>
                  <ShoppingBag className="w-3.5 h-3.5" /> {t('orders')}
                  {orders.filter(o => o.status === 'pending' && !o.readyForPickup).length > 0 && (
                    <span className="ml-1 px-1.5 bg-rose-500 text-white text-[9px] rounded-full">{orders.filter(o => o.status === 'pending' && !o.readyForPickup).length}</span>
                  )}
                </button>
                <button onClick={() => setView('transactions')} className={`flex items-center gap-1.5 px-2.5 py-1.5 md:px-3 lg:px-3.5 rounded-lg text-[11px] lg:text-xs font-extrabold transition-all whitespace-nowrap ${view === 'transactions' ? 'bg-white text-amber-600 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>
                  <IndianRupee className="w-3.5 h-3.5" /> {t('payments')}
                </button>
                <button onClick={() => setView('mandi')} className={`flex items-center gap-1.5 px-2.5 py-1.5 md:px-3 lg:px-3.5 rounded-lg text-[11px] lg:text-xs font-extrabold transition-all whitespace-nowrap ${view === 'mandi' ? 'bg-white text-indigo-600 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>
                  <BarChart3 className="w-3.5 h-3.5" /> {t('mandi')}
                </button>
                <button onClick={() => setView('khetscore')} className={`flex items-center gap-1.5 px-2.5 py-1.5 md:px-3 lg:px-3.5 rounded-lg text-[11px] lg:text-xs font-extrabold transition-all whitespace-nowrap ${view === 'khetscore' ? 'bg-white text-purple-600 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>
                  <CreditCard className="w-3.5 h-3.5" /> {t('khetScore')}
                </button>
                <button onClick={() => setView('transport')} className={`flex items-center gap-1.5 px-2.5 py-1.5 md:px-3 lg:px-3.5 rounded-lg text-[11px] lg:text-xs font-extrabold transition-all whitespace-nowrap ${view === 'transport' ? 'bg-white text-orange-600 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>
                  <Truck className="w-3.5 h-3.5" /> {t('transport')}
                </button>
              </div>
            </div>

            <div className="hidden md:flex items-center gap-2 shrink-0">
              <LanguageSelector />
              <button onClick={handleLogout} className="p-2 bg-slate-100 rounded-xl text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition-all" title="Logout">
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-2.5 md:px-6 lg:px-8 py-3 md:py-6">
        {view !== 'khetscore' && (
          <div className="hidden md:block">
            <WeatherWidget location={farmerData?.location} isMobileBox={false} />
          </div>
        )}

        {/* --- MANDI RATES TAB --- */}
        {view === 'mandi' && (
          <div className="animate-in fade-in duration-300 space-y-4">
            <div className="flex flex-col md:flex-row justify-between items-center gap-3 bg-white border border-slate-200/80 p-4 md:p-6 rounded-2xl shadow-xs">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg md:text-2xl font-black text-slate-900">{t('mandiRates')}</h2>
                  <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                    <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></span>Live Agmarknet
                  </span>
                </div>
                <p className="text-slate-500 font-medium text-xs md:text-sm mt-0.5">Compare Grade A wholesale mandi rates with <span className="hl-green">Grade B/C B2B rates</span>.</p>
              </div>
              <div className="relative w-full md:w-64">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input type="text" placeholder={t('searchCrop')} className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-800 text-xs md:text-sm" onChange={(e) => setSearchTerm(e.target.value.toLowerCase())} />
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left min-w-[480px]">
                  <thead className="bg-slate-50 border-b border-slate-200/70 text-slate-500 text-[11px] uppercase font-extrabold">
                    <tr>
                      <th className="px-4 py-3.5 md:px-6">Crop (Live)</th>
                      <th className="px-4 py-3.5 md:px-6">Agmarknet (Gr A)</th>
                      <th className="px-4 py-3.5 md:px-6 text-emerald-700">Grade B (Est.)</th>
                      <th className="px-4 py-3.5 md:px-6 text-amber-700">Grade C (Est.)</th>
                      <th className="px-4 py-3.5 md:px-6">Trend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs md:text-sm">
                    {mandiRates.filter(r => r.crop.toLowerCase().includes(searchTerm)).map((rate, i) => (
                      <tr key={i} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3.5 md:px-6 font-extrabold text-slate-900">{rate.crop}</td>
                        <td className="px-4 py-3.5 md:px-6 font-bold text-slate-500">₹{rate.gradeA}/kg</td>
                        <td className="px-4 py-3.5 md:px-6 font-extrabold text-emerald-700"><span className="hl-green">₹{rate.gradeB}/kg</span></td>
                        <td className="px-4 py-3.5 md:px-6 font-extrabold text-amber-700"><span className="hl-yellow">₹{rate.gradeC}/kg</span></td>
                        <td className="px-4 py-3.5 md:px-6">
                          {rate.trend === 'up' && <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md flex items-center gap-1 text-[11px] font-bold w-fit"><TrendingUp className="w-3 h-3" /> Up</span>}
                          {rate.trend === 'down' && <span className="text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md flex items-center gap-1 text-[11px] font-bold w-fit"><TrendingDown className="w-3 h-3" /> Down</span>}
                          {rate.trend === 'stable' && <span className="text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md flex items-center gap-1 text-[11px] font-bold w-fit"><ArrowRight className="w-3 h-3" /> Stable</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* --- KHETSCORE CERTIFICATE UI --- */}
        {view === 'khetscore' && (
          <div className="animate-in fade-in duration-300 space-y-5">
            
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-white border border-slate-200/80 p-4 md:p-6 rounded-2xl shadow-xs print:hidden gap-3">
              <div>
                <h2 className="text-lg md:text-2xl font-black text-slate-900">KhetScore Profile ⭐️</h2>
                <p className="text-slate-500 font-medium mt-0.5 text-xs md:text-sm">Your bank-grade agricultural credit certificate & explainable score breakdown.</p>
              </div>
              <button onClick={() => window.print()} className="bg-slate-900 text-white px-4 py-2.5 rounded-xl font-bold shadow-xs flex items-center gap-2 hover:bg-black transition-all text-xs md:text-sm">
                <Download className="w-4 h-4" /> Download PDF
              </button>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-5 md:p-10 relative overflow-hidden" id="khetscore-certificate">
              <div className="absolute inset-0 flex items-center justify-center opacity-[0.025] pointer-events-none">
                <Landmark className="w-64 h-64 md:w-96 md:h-96" />
              </div>

              <div className="flex justify-between items-start border-b-2 border-slate-900 pb-4 mb-6 md:mb-8 relative z-10">
                <div>
                  <h1 className="text-xl md:text-3xl font-black text-slate-900 tracking-tight uppercase">KHETFLOW</h1>
                  <p className="text-[10px] md:text-xs font-extrabold text-slate-500 tracking-widest uppercase mt-0.5">Verified Financial Trust Report</p>
                </div>
                <div className="text-right">
                  <p className="text-[9px] md:text-[10px] font-bold text-slate-400 uppercase">Report Date</p>
                  <p className="text-xs md:text-sm font-extrabold text-slate-900">{new Date().toLocaleDateString()}</p>
                  <p className="text-[9px] md:text-[11px] font-mono font-bold text-slate-400 mt-0.5">ID: KF-{user?.uid.substring(0,8).toUpperCase()}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8 relative z-10">
                <div className="space-y-4">
                  <div>
                    <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider mb-0.5">Entity Name</p>
                    <p className="text-base md:text-xl font-black text-slate-900">{farmerData?.farmerName || user?.displayName || 'Verified Farmer'}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider mb-0.5">Business / Farm</p>
                    <p className="text-sm md:text-base font-extrabold text-slate-700">{farmerData?.farmName || 'My Farm'}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider mb-0.5">Registered Location</p>
                    <p className="text-xs md:text-sm font-extrabold text-slate-700">{farmerData?.location || 'Location not specified'}</p>
                  </div>
                  
                  <div className="p-3.5 md:p-4 rounded-2xl border border-emerald-200 bg-emerald-50/50">
                    <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider mb-1">Risk Assessment</p>
                    {khetScore >= 750 ? (
                      <p className="text-sm md:text-base font-black text-emerald-700 uppercase flex items-center gap-1.5"><Check className="w-4 h-4"/> <span className="hl-green">Low Risk (Prime Micro-Loan Eligible)</span></p>
                    ) : khetScore >= 600 ? (
                      <p className="text-sm md:text-base font-black text-amber-600 uppercase flex items-center gap-1.5"><AlertCircle className="w-4 h-4"/> Moderate Risk</p>
                    ) : (
                      <p className="text-sm md:text-base font-black text-rose-600 uppercase flex items-center gap-1.5"><X className="w-4 h-4"/> High Risk</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-center justify-center p-5 md:p-6 border border-slate-200/80 rounded-2xl bg-slate-50/60 relative">
                  <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider absolute top-4 left-5">KhetScore</p>
                  <div className="w-36 h-36 md:w-44 md:h-44 relative mt-2">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                      <circle cx="60" cy="60" r="50" stroke="#e2e8f0" strokeWidth="12" fill="none" />
                      <circle 
                        cx="60" cy="60" r="50" 
                        stroke={khetScore >= 750 ? '#059669' : khetScore >= 600 ? '#d97706' : '#e11d48'} 
                        strokeWidth="12" 
                        fill="none" 
                        strokeDasharray="314" 
                        strokeDashoffset={314 - (314 * (Math.min(900, khetScore) / 900))} 
                        strokeLinecap="round"
                        className="transition-all duration-1000 ease-out"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-3xl md:text-4xl font-black text-slate-900 tracking-tight">{khetScore}</span>
                      <span className="text-[9px] md:text-[10px] font-extrabold text-slate-400 uppercase mt-0.5">Out of 900</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mb-8 relative z-10">
                <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider border-b border-slate-200 pb-2.5 mb-4">Key Financial Factors</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="p-3.5 md:p-4 border border-slate-200/80 rounded-xl bg-white">
                    <p className="text-[9px] md:text-[10px] font-extrabold text-slate-400 uppercase mb-1">Total Deliveries</p>
                    <p className="text-lg md:text-xl font-black text-slate-900">{orders.filter(o => o.status === 'delivered').length}</p>
                  </div>
                  <div className="p-3.5 md:p-4 border border-slate-200/80 rounded-xl bg-white">
                    <p className="text-[9px] md:text-[10px] font-extrabold text-slate-400 uppercase mb-1">Platform Revenue</p>
                    <p className="text-lg md:text-xl font-black text-emerald-700 truncate">₹{totalEarnings.toFixed(0)}</p>
                  </div>
                  <div className="p-3.5 md:p-4 border border-slate-200/80 rounded-xl bg-white">
                    <p className="text-[9px] md:text-[10px] font-extrabold text-slate-400 uppercase mb-1">Reject / Defect Rate</p>
                    <p className="text-lg md:text-xl font-black text-emerald-600">0.0%</p>
                  </div>
                  <div className="p-3.5 md:p-4 border border-slate-200/80 rounded-xl bg-white">
                    <p className="text-[9px] md:text-[10px] font-extrabold text-slate-400 uppercase mb-1">Loan Eligibility</p>
                    <p className="text-lg md:text-xl font-black text-slate-900"><span className="hl-green">{khetScore >= 650 ? 'Eligible' : 'Building'}</span></p>
                  </div>
                </div>
              </div>

              <div className="flex justify-between items-end pt-5 border-t-2 border-slate-900 relative z-10">
                <div className="flex flex-col gap-1">
                  <div className="flex gap-[2px] h-8 items-end opacity-80">
                    {[...Array(34)].map((_, i) => (
                      <div key={i} className="bg-slate-900" style={{ width: `${(i % 3) + 2}px`, height: `${i % 2 === 0 ? '100%' : '70%'}` }}></div>
                    ))}
                  </div>
                  <p className="text-[8px] md:text-[9px] font-mono font-bold text-slate-500 tracking-widest">{user?.uid}</p>
                </div>
                <div className="text-right flex flex-col items-end">
                  <div className="w-14 h-14 md:w-16 md:h-16 border-2 border-emerald-600 rounded-full flex items-center justify-center rotate-[-10deg] mb-1.5 bg-emerald-50/50">
                    <span className="text-[8px] md:text-[9px] font-black text-emerald-700 uppercase text-center leading-tight">Verified<br/>Asset</span>
                  </div>
                  <p className="text-[9px] md:text-[10px] font-extrabold text-slate-400 uppercase">Authorized by KhetFlow</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 print:hidden">
              <div className="bg-white border border-slate-200/80 p-5 md:p-6 rounded-2xl shadow-xs">
                <h3 className="text-base md:text-lg font-black mb-3 flex items-center gap-2 text-slate-900">
                  <Zap className="w-4 h-4 text-amber-500" />
                  Unlock Financial Power
                </h3>
                <p className="text-slate-600 font-medium text-xs leading-relaxed mb-4">
                  Your main income comes from Grade A produce. KhetFlow turns your Grade B & C surplus into <span className="hl-green">verified digital cash flow</span>, building a credit history (KhetScore) that partner banks trust for micro-loans.
                </p>
                <div className="space-y-2.5">
                  <div className={`p-3.5 rounded-xl border transition-colors ${khetScore >= 650 ? 'bg-emerald-50/40 border-emerald-200' : 'bg-slate-50 border-slate-200 opacity-70'}`}>
                    <div className="flex items-start gap-3">
                      <div className={`mt-0.5 p-1 rounded-full shrink-0 ${khetScore >= 650 ? 'bg-emerald-600' : 'bg-slate-300'}`}>
                        <Check className="w-3 h-3 text-white" />
                      </div>
                      <div>
                        <h4 className="font-extrabold text-xs md:text-sm text-slate-900">Instant Micro-Loans (Up to ₹50,000)</h4>
                        <p className="text-[11px] font-medium text-slate-500 mt-0.5">Buy seeds & fertilizer now, repay seamlessly after harvest.</p>
                      </div>
                    </div>
                  </div>
                  <div className={`p-3.5 rounded-xl border transition-colors ${khetScore >= 750 ? 'bg-emerald-50/40 border-emerald-200' : 'bg-slate-50 border-slate-200 opacity-70'}`}>
                    <div className="flex items-start gap-3">
                      <div className={`mt-0.5 p-1 rounded-full shrink-0 ${khetScore >= 750 ? 'bg-emerald-600' : 'bg-slate-300'}`}>
                        <Check className="w-3 h-3 text-white" />
                      </div>
                      <div>
                        <h4 className="font-extrabold text-xs md:text-sm text-slate-900">Zero-Deductible Crop Insurance</h4>
                        <p className="text-[11px] font-medium text-slate-500 mt-0.5">Priority weather & flood protection unlocked at 750+ KhetScore.</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white p-5 md:p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-center">
                <h3 className="text-base md:text-lg font-black text-slate-900 mb-4 flex items-center gap-2">
                  <Info className="w-4 h-4 text-blue-600" />
                  How KhetScore is Calculated
                </h3>
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200/60">
                    <span className="font-bold text-xs text-slate-700">Verified Identity & Farm Baseline</span>
                    <span className="font-black text-xs text-slate-900">760 pts</span>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-emerald-50/60 rounded-xl border border-emerald-200/60">
                    <div>
                      <span className="font-extrabold text-xs text-emerald-950 block">Reliability Bonus</span>
                      <span className="text-[10px] font-medium text-emerald-700">Per successful QR-verified delivery</span>
                    </div>
                    <span className="font-black text-xs text-emerald-700 hl-green">+25 pts</span>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-blue-50/60 rounded-xl border border-blue-200/60">
                    <div>
                      <span className="font-extrabold text-xs text-blue-950 block">Volume Bonus</span>
                      <span className="text-[10px] font-medium text-blue-700">For every ₹1,000 earned on platform</span>
                    </div>
                    <span className="font-black text-xs text-blue-700">+5 pts</span>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-purple-50/60 rounded-xl border border-purple-200/60">
                    <div>
                      <span className="font-extrabold text-xs text-purple-950 block">Crop Diversity Bonus</span>
                      <span className="text-[10px] font-medium text-purple-700">Per unique crop category supplied</span>
                    </div>
                    <span className="font-black text-xs text-purple-700">+10 pts</span>
                  </div>
                </div>
              </div>
            </div>

          </div>
        )}

        {/* --- MY PRODUCE (LISTINGS) TAB: ULTRA-COMPACT 3x2 MOBILE STATS + 2-COLUMN MARKETPLACE --- */}
        {view === 'listings' && (
          <div className="animate-in fade-in duration-300">
            
            {/* 6 COMPACT STAT BOXES: 3x2 grid on mobile (no scrolling needed!), 5 columns on desktop */}
            <div className="grid grid-cols-3 md:grid-cols-5 gap-2 md:gap-4 mb-3.5 md:mb-6">
              <WeatherWidget location={farmerData?.location} isMobileBox={true} />

              {/* KhetScore Card with Restored Semi-Circle Gauge Ring */}
              <div 
                onClick={() => setView('khetscore')}
                className="col-span-1 bg-white p-2.5 md:p-5 rounded-xl md:rounded-2xl border border-slate-200/80 text-slate-800 shadow-xs hover:border-purple-300 transition-all cursor-pointer flex flex-col items-center justify-center min-h-[68px] md:min-h-[130px]"
              >
                <div className="w-12 h-6 md:w-20 md:h-10 overflow-hidden relative mb-0.5 md:mb-1.5">
                  <div className="w-12 h-12 md:w-20 md:h-20 rounded-full border-[4px] md:border-[6px] border-slate-100 border-b-transparent border-l-transparent absolute top-0 left-0 rotate-45"></div>
                  <div 
                    className="w-12 h-12 md:w-20 md:h-20 rounded-full border-[4px] md:border-[6px] border-purple-500 border-b-transparent border-l-transparent absolute top-0 left-0 transition-all duration-1000"
                    style={{ transform: `rotate(${45 + (Math.min(900, khetScore) / 900) * 180}deg)` }}
                  ></div>
                </div>
                <div className="text-center">
                  <span className="text-base md:text-2xl font-black text-slate-900 block leading-none">{khetScore}</span>
                  <span className="text-[8px] md:text-[10px] uppercase tracking-wider font-extrabold text-purple-600 mt-0.5 block">Score</span>
                </div>
              </div>

              <div className="col-span-1 bg-white p-2.5 md:p-5 rounded-xl md:rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between min-h-[68px] md:min-h-[130px]">
                <div className="w-5 h-5 md:w-9 md:h-9 bg-emerald-50 rounded-lg flex items-center justify-center text-emerald-600">
                  <Package className="w-3.5 h-3.5 md:w-4 md:h-4" />
                </div>
                <div className="mt-1">
                  <div className="text-base md:text-2xl font-black text-slate-900 leading-none">{listings.length}</div>
                  <div className="text-slate-500 font-bold text-[9px] md:text-xs mt-0.5">Active</div>
                </div>
              </div>

              <div className="col-span-1 bg-white p-2.5 md:p-5 rounded-xl md:rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between min-h-[68px] md:min-h-[130px]">
                <div className="w-5 h-5 md:w-9 md:h-9 bg-emerald-50 rounded-lg flex items-center justify-center text-emerald-600">
                  <IndianRupee className="w-3.5 h-3.5 md:w-4 md:h-4" />
                </div>
                <div className="mt-1">
                  <div className="text-base md:text-2xl font-black text-slate-900 leading-none truncate"><span className="hl-green">₹{totalEarnings.toFixed(0)}</span></div>
                  <div className="text-slate-500 font-bold text-[9px] md:text-xs mt-0.5">Earned</div>
                </div>
              </div>

              <div className="col-span-1 bg-white p-2.5 md:p-5 rounded-xl md:rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between min-h-[68px] md:min-h-[130px]">
                <div className="w-5 h-5 md:w-9 md:h-9 bg-amber-50 rounded-lg flex items-center justify-center text-amber-500">
                  <Clock className="w-3.5 h-3.5 md:w-4 md:h-4" />
                </div>
                <div className="mt-1">
                  <div className="text-base md:text-2xl font-black text-slate-900 leading-none truncate">₹{pendingEarnings.toFixed(0)}</div>
                  <div className="text-slate-500 font-bold text-[9px] md:text-xs mt-0.5">Pending</div>
                </div>
              </div>

              <div className="col-span-1 bg-white p-2.5 md:p-5 rounded-xl md:rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between min-h-[68px] md:min-h-[130px]">
                <div className="w-5 h-5 md:w-9 md:h-9 bg-blue-50 rounded-lg flex items-center justify-center text-blue-600">
                  <TrendingUp className="w-3.5 h-3.5 md:w-4 md:h-4" />
                </div>
                <div className="mt-1">
                  <div className="text-base md:text-2xl font-black text-slate-900 leading-none">{orders.length}</div>
                  <div className="text-slate-500 font-bold text-[9px] md:text-xs mt-0.5">Orders</div>
                </div>
              </div>
            </div>

            {/* Compact Corporate Action Bar */}
            {!showAddForm && (
              <div className="flex flex-row justify-between items-center gap-2 mb-3.5 md:mb-6 bg-white border border-slate-200/80 px-3 py-2.5 md:px-5 md:py-3.5 rounded-xl md:rounded-2xl shadow-xs">
                <h2 className="text-sm md:text-xl font-black text-slate-900 shrink-0">{t('yourHarvest')}</h2>
                <div className="flex items-center gap-1.5 md:gap-2.5">
                  <button onClick={() => setShowTrackingList(true)} className="bg-white border border-slate-200 text-slate-700 px-2.5 py-1.5 md:px-4 md:py-2 rounded-lg md:rounded-xl font-bold hover:bg-slate-50 transition-all flex items-center gap-1 text-[11px] md:text-xs">
                    <span className="hidden sm:inline">Track Orders</span>
                    <span className="sm:hidden">Track</span>
                  </button>
                  <button onClick={() => { setScannedItems([]); setShowCameraModal(true); }} className="bg-emerald-600 text-white px-2.5 py-1.5 md:px-4 md:py-2 rounded-lg md:rounded-xl font-bold shadow-xs hover:bg-emerald-700 transition-all flex items-center gap-1 text-[11px] md:text-xs">
                    <ScanLine className="w-3.5 h-3.5" />
                    <span>AI Scan</span>
                  </button>
                  <button onClick={() => { setIsAutoFilled(false); setShowAddForm(true); }} className="bg-slate-900 text-white px-2.5 py-1.5 md:px-4 md:py-2 rounded-lg md:rounded-xl font-bold shadow-xs hover:bg-black transition-all flex items-center gap-1 text-[11px] md:text-xs">
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              </div>
            )}

            {showAddForm && (
              <div className="bg-white border border-slate-200 rounded-2xl md:rounded-3xl p-4 md:p-7 shadow-md mb-6 animate-in slide-in-from-top-2 duration-200">
                <div className="flex justify-between items-center mb-4">
                  <div>
                    <h2 className="text-base md:text-xl font-black text-slate-900">{t('addNewListing')}</h2>
                    <p className="text-slate-500 font-medium text-xs">Details about your imperfect produce</p>
                  </div>
                  <button onClick={() => { setShowAddForm(false); if (scannedItems.length > 0) setShowBatchSummary(true); }} className="p-1.5 bg-slate-100 rounded-full hover:bg-slate-200 text-slate-500">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleAddListing} className="grid grid-cols-1 lg:grid-cols-2 gap-5 md:gap-8">
                  <div>
                    <label className="block w-full h-48 md:h-64 relative border-2 border-dashed border-slate-300 rounded-2xl hover:border-emerald-500 transition-colors cursor-pointer bg-slate-50 overflow-hidden">
                      <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                      {newListing.imagePreview ? (
                        <img src={newListing.imagePreview} alt="Preview" className="w-full h-full object-cover" />
                      ) : (
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400">
                          <UploadCloud className="w-8 h-8 text-emerald-600 mb-1.5" />
                          <span className="font-bold text-slate-600 text-xs md:text-sm">Tap to upload photo</span>
                        </div>
                      )}
                    </label>
                  </div>

                  <div className="space-y-3.5">
                    {!isAutoFilled && (
                      <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/70 space-y-2">
                        <label className="text-[10px] font-extrabold text-slate-500 uppercase">Quick Select</label>
                        <div className="flex gap-1.5 p-1 bg-white rounded-lg border border-slate-200 overflow-x-auto">
                          {Object.keys(CROP_CATEGORIES).map((cat) => (
                            <button key={cat} type="button" onClick={() => setActiveCategory(cat)} className={`flex-1 py-1 px-2.5 rounded-md text-[11px] font-bold transition-all ${activeCategory === cat ? 'bg-slate-900 text-white' : 'text-slate-500'}`}>{cat}</button>
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                          {CROP_CATEGORIES[activeCategory].map((crop) => (
                            <button key={crop} type="button" onClick={() => setNewListing({ ...newListing, name: crop })} className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition-all ${newListing.name === crop ? 'bg-emerald-50 text-emerald-700 border-emerald-400' : 'bg-white text-slate-600 border-slate-200'}`}>{crop}</button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">{t('prodName')}</label>
                      <input type="text" className="w-full rounded-xl px-3.5 py-2.5 font-bold text-slate-900 text-xs md:text-sm" placeholder="e.g. Onion" value={newListing.name} onChange={(e) => setNewListing({...newListing, name: e.target.value})} required />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1">{t('qty')}</label>
                        <input type="number" step="0.01" className="w-full rounded-xl px-3.5 py-2.5 font-bold text-slate-900 text-xs md:text-sm" placeholder="0.0" value={newListing.quantity} onChange={(e) => setNewListing({...newListing, quantity: e.target.value})} required />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1">{t('price')}</label>
                        <input type="number" className="w-full rounded-xl px-3.5 py-2.5 font-bold text-slate-900 text-xs md:text-sm" placeholder="Auto AI Price" value={newListing.price} onChange={(e) => setNewListing({...newListing, price: e.target.value})} />
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">{t('grade')}</label>
                      <div className="grid grid-cols-2 gap-2.5">
                        {['B', 'C'].map((g) => (
                          <button key={g} type="button" onClick={() => setNewListing({...newListing, grade: g})} className={`py-2.5 rounded-xl border font-extrabold text-xs md:text-sm transition-all ${newListing.grade === g ? 'bg-emerald-50 border-emerald-500 text-emerald-700' : 'bg-white border-slate-200 text-slate-600'}`}>Grade {g}</button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">{t('desc')}</label>
                      <textarea className="w-full rounded-xl px-3.5 py-2 h-16 resize-none font-medium text-slate-800 text-xs md:text-sm" placeholder="Describe the imperfections..." value={newListing.description} onChange={(e) => setNewListing({...newListing, description: e.target.value})} required />
                    </div>

                    <button type="submit" disabled={uploading} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl shadow-xs transition-all text-xs md:text-sm">
                      {uploading ? 'Processing...' : 'Review Live Price & List'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* 2-COLUMN MOBILE MARKETPLACE GRID (Matches Screenshot 2 Desktop & Compact Mobile E-Commerce Cards) */}
            {listings.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center shadow-xs">
                <Package className="w-12 h-12 text-slate-300 mx-auto mb-2.5" />
                <h3 className="text-base md:text-lg font-black text-slate-900 mb-1">{t('noListings')}</h3>
                <p className="text-slate-500 font-medium mb-4 max-w-xs mx-auto text-xs">Start adding your harvest to reach HORECA buyers instantly.</p>
                <button onClick={() => { setIsAutoFilled(false); setShowAddForm(true); }} className="bg-emerald-600 text-white px-5 py-2.5 rounded-xl font-bold text-xs">{t('createFirst')}</button>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 md:gap-5">
                {listings.map((listing) => (
                  <div key={listing.id} className="bg-white rounded-2xl md:rounded-3xl border border-slate-200/80 shadow-xs hover:shadow-md transition-all overflow-hidden flex flex-col h-full">
                    <div className="relative h-28 sm:h-36 md:h-48 bg-slate-100 p-1.5 md:p-2">
                      <div className="w-full h-full rounded-xl md:rounded-2xl overflow-hidden relative">
                        <div className={`absolute top-1.5 right-1.5 md:top-2.5 md:right-2.5 z-10 text-[9px] md:text-[11px] font-black px-2 py-0.5 md:px-2.5 md:py-1 rounded-full shadow-xs border ${
                          listing.grade === 'C' ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-white/95 text-slate-900 border-white'
                        }`}>
                          Grade {listing.grade}
                        </div>
                        {listing.image && (listing.image.startsWith('data:') || listing.image.startsWith('http') || listing.image.startsWith('/')) ? (
                          <img src={listing.image} alt={listing.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-3xl bg-white">🌾</div>
                        )}
                        <div className="absolute bottom-1.5 left-1.5 md:bottom-2.5 md:left-2.5 bg-slate-900/90 text-white px-2 py-0.5 md:px-3 md:py-1 rounded-md md:rounded-lg text-[10px] md:text-xs font-extrabold">
                          ₹{listing.price} <span className="text-slate-300 text-[8px] md:text-[10px] font-normal">/kg</span>
                        </div>
                      </div>
                    </div>

                    <div className="p-2.5 md:p-4 flex-1 flex flex-col">
                      <h3 className="font-extrabold text-slate-900 text-xs sm:text-sm md:text-base leading-tight truncate">{listing.name}</h3>
                      <p className="text-slate-500 font-medium text-[10px] md:text-xs mt-0.5 mb-2.5 md:mb-3.5 line-clamp-2 flex-1 leading-snug">{listing.description}</p>
                      
                      {/* Stock progress bar */}
                      <div className="flex items-center gap-2 mb-2.5 md:mb-3.5 bg-slate-50 px-2 py-1.5 rounded-lg border border-slate-100">
                        <div className="h-1.5 flex-1 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-500 rounded-full transition-all"
                            style={{ width: `${Math.min(100, Math.max(8, Math.round((Number(listing.quantity || 0) / Math.max(1, Number(listing.initialQuantity || listing.quantity || 1))) * 100)))}%` }}
                          ></div>
                        </div>
                        <span className="text-[9px] md:text-[11px] font-extrabold text-slate-700 whitespace-nowrap">{listing.quantity} kg left</span>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 md:gap-2 mt-auto">
                        <button onClick={() => { setSelectedListing(listing); setSelectedOrderForQR(null); setShowQRModal(true); }} className="flex items-center justify-center gap-1 py-1.5 md:py-2 rounded-lg border border-slate-200 text-slate-700 font-bold text-[10px] md:text-xs hover:bg-slate-50">
                          <QrCode className="w-3 h-3 md:w-3.5 md:h-3.5" /> Code
                        </button>
                        <button onClick={() => setConfirmDeleteId(listing.id)} className="flex items-center justify-center gap-1 py-1.5 md:py-2 rounded-lg bg-rose-50 text-rose-600 font-bold text-[10px] md:text-xs hover:bg-rose-100">
                          <Trash2 className="w-3 h-3 md:w-3.5 md:h-3.5" /> Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* --- ORDERS TAB --- */}
        {view === 'orders' && (
          <div className="animate-in fade-in duration-300">
            <div className="flex items-center gap-2.5 mb-4 bg-white border border-slate-200/80 px-4 py-3 rounded-2xl shadow-xs w-fit">
              <h2 className="text-sm md:text-xl font-black text-slate-900">{t('receivedOrders')}</h2>
              <span className="bg-blue-50 text-blue-700 border border-blue-200 text-xs px-2.5 py-0.5 rounded-full font-extrabold">{orders.length}</span>
            </div>
            {orders.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center shadow-xs">
                <ShoppingBag className="w-12 h-12 text-blue-300 mx-auto mb-2.5" />
                <h3 className="text-base md:text-lg font-black text-slate-900 mb-1">No orders yet</h3>
                <p className="text-slate-500 font-medium text-xs">Wait for businesses to discover your quality produce.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 md:gap-5">
                {orders.map((order) => {
                  const farmerItems = order.items?.filter(item => item.farmerId === user.uid) || [];
                  const orderTotal = farmerItems.reduce((sum, item) => sum + (item.price * item.cartQuantity), 0);
                  const farmerEarning = (orderTotal * 0.9).toFixed(2);
                  return (
                    <div key={order.id} className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 md:p-5 flex flex-col">
                      <div className="flex justify-between items-start mb-3 pb-3 border-b border-slate-100">
                        <div>
                          <p className="text-[10px] text-slate-400 font-mono font-bold">#{order.id.substring(0, 8)}</p>
                          <h3 className="font-black text-slate-900 text-sm md:text-base">{order.businessName || 'Business Buyer'}</h3>
                        </div>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border uppercase ${
                          order.status === 'delivered'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : order.status === 'picked'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : order.status === 'accepted'
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}>
                          {order.status === 'accepted'
                            ? 'Rider Assigned'
                            : order.status === 'picked'
                              ? 'In Transit'
                              : order.status === 'delivered'
                                ? 'Delivered'
                                : order.readyForPickup
                                  ? 'Ready for Pickup'
                                  : 'Pending Prep'}
                        </span>
                      </div>
                      <div className="space-y-1.5 mb-3 bg-slate-50 rounded-xl p-2.5">
                        {farmerItems.map((item, i) => (
                          <div key={i} className="flex justify-between text-xs font-bold text-slate-700">
                            <span>{item.name} × {item.cartQuantity}kg</span>
                            <span className="font-black">₹{item.price * item.cartQuantity}</span>
                          </div>
                        ))}
                      </div>
                      <div className="flex justify-between items-center mb-3 bg-emerald-50/50 p-3 rounded-xl border border-emerald-100">
                        <span className="font-bold text-slate-700 text-xs">Net Earnings</span>
                        <span className="text-base md:text-lg font-black text-emerald-700 hl-green">₹{farmerEarning}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 mb-2">
                        <button onClick={() => setTrackingOrder(order)} className="bg-white border border-slate-200 text-slate-700 font-bold py-2 rounded-xl hover:bg-slate-50 text-xs flex items-center justify-center gap-1">
                          <Map className="w-3.5 h-3.5 text-emerald-600" /> Track Map
                        </button>
                        <button onClick={() => { setSelectedOrderForQR(order); setSelectedListing(null); setShowQRModal(true); }} className="bg-white border border-slate-200 text-slate-700 font-bold py-2 rounded-xl hover:bg-slate-50 text-xs flex items-center justify-center gap-1">
                          <QrCode className="w-3.5 h-3.5 text-blue-600" /> Order QR
                        </button>
                      </div>
                      {order.status === 'pending' && !order.readyForPickup && (
                        <button onClick={() => markReadyForPickup(order.id)} className="w-full bg-slate-900 text-white font-bold py-2.5 rounded-xl text-xs">
                          {farmerData?.hasTransport ? 'Pack Order' : 'Mark Ready for Pickup'}
                        </button>
                      )}
                      {order.readyForPickup && order.status === 'pending' && farmerData?.hasTransport && (
                        <button onClick={() => handleStartDelivery(order)} className="w-full bg-blue-600 text-white font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5">
                          <ScanLine className="w-3.5 h-3.5" /> Start Delivery (QC)
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* --- TRANSACTIONS TAB --- */}
        {view === 'transactions' && (
          <div className="animate-in fade-in duration-300">
            <div className="flex items-center gap-2.5 mb-4 bg-white border border-slate-200/80 px-4 py-3 rounded-2xl shadow-xs w-fit">
              <h2 className="text-sm md:text-xl font-black text-slate-900">{t('paymentHistory')}</h2>
              <span className="bg-amber-50 text-amber-700 border border-amber-200 text-xs px-2.5 py-0.5 rounded-full font-extrabold">{transactions.length}</span>
            </div>
            {transactions.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center shadow-xs">
                <IndianRupee className="w-12 h-12 text-amber-400 mx-auto mb-2.5" />
                <h3 className="text-base md:text-lg font-black text-slate-900 mb-1">No transactions yet</h3>
                <p className="text-slate-500 font-medium text-xs">Complete deliveries to see your payments here.</p>
              </div>
            ) : (
              <div className="bg-white rounded-2xl shadow-xs border border-slate-200/80 overflow-x-auto">
                <table className="w-full text-left min-w-[420px]">
                  <thead className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-extrabold text-slate-400 uppercase">
                    <tr>
                      <th className="px-4 py-3.5 md:px-6">Transaction ID</th>
                      <th className="px-4 py-3.5 md:px-6">Date</th>
                      <th className="px-4 py-3.5 md:px-6">Status</th>
                      <th className="px-4 py-3.5 md:px-6 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs md:text-sm">
                    {transactions.map((txn, i) => (
                      <tr key={i}>
                        <td className="px-4 py-3.5 md:px-6 font-mono font-bold text-slate-600">{txn.id}</td>
                        <td className="px-4 py-3.5 md:px-6 font-bold text-slate-700">{txn.date}</td>
                        <td className="px-4 py-3.5 md:px-6"><span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[11px]">Settled</span></td>
                        <td className="px-4 py-3.5 md:px-6 text-right font-black text-emerald-700"><span className="hl-green">+₹{txn.amount}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* --- TRANSPORT POOLING TAB --- */}
        {view === 'transport' && (
          <div className="animate-in fade-in duration-300">
            <div className="flex justify-between items-center bg-white border border-slate-200/80 px-4 py-3 rounded-2xl shadow-xs mb-4">
              <h2 className="text-sm md:text-xl font-black text-slate-900 flex items-center gap-2">
                {t('availablePools')}
                <span className="bg-orange-50 text-orange-700 border border-orange-200 text-[10px] px-2.5 py-0.5 rounded-full font-black uppercase">Live Milk-Run</span>
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {transportPools.length === 0 ? (
                <div className="col-span-full bg-white border border-slate-200/80 rounded-2xl p-10 text-center shadow-xs">
                  <Truck className="w-12 h-12 text-slate-300 mx-auto mb-2.5" />
                  <h3 className="font-black text-base md:text-lg text-slate-900">No trucks available right now</h3>
                  <p className="text-slate-500 font-medium mt-0.5 text-xs">Check back when a Milk-Run driver creates a route.</p>
                </div>
              ) : (
                transportPools.map((truck) => {
                  const percent = Math.min(100, (truck.filledCapacity / truck.totalCapacity) * 100);
                  const isFull = truck.status === 'full';
                  return (
                    <div key={truck.id} className="bg-white border border-slate-200/80 rounded-2xl p-4 md:p-5 shadow-xs flex flex-col justify-between">
                      <div>
                        <div className="flex justify-between items-start mb-3">
                          <div>
                            <h4 className="font-extrabold text-slate-900 text-sm md:text-base">{truck.origin} ➝ {truck.destination}</h4>
                            <span className="text-xs text-slate-500 font-bold block mt-0.5">Driver: {truck.driverName}</span>
                          </div>
                          <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase ${isFull ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-700'}`}>{isFull ? 'Full' : 'Open'}</span>
                        </div>
                        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 mb-3">
                          <div className="flex justify-between text-xs font-bold text-slate-600 mb-1">
                            <span>Capacity Filled</span>
                            <span>{truck.filledCapacity}/{truck.totalCapacity} kg</span>
                          </div>
                          <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                            <div className="h-full bg-orange-500 rounded-full" style={{ width: `${percent}%` }}></div>
                          </div>
                        </div>
                      </div>
                      {!isFull && (
                        joinId === truck.id ? (
                          <div className="space-y-2">
                            <input type="text" placeholder="Pickup Location (e.g. NH37 Gate)" value={pickupLocation} onChange={e => setPickupLocation(e.target.value)} className="w-full px-3 py-2 rounded-xl border text-xs font-bold" />
                            <div className="flex gap-2">
                              <input type="number" placeholder="kg" value={joinWeight} onChange={e => setJoinWeight(e.target.value)} className="w-20 px-2.5 py-2 rounded-xl border text-xs font-bold text-center" />
                              <button onClick={() => handleJoinPool(truck)} className="flex-1 bg-orange-600 text-white font-bold rounded-xl text-xs py-2">Confirm</button>
                              <button onClick={() => setJoinId(null)} className="px-2.5 bg-slate-100 text-slate-500 rounded-xl text-xs font-bold">✕</button>
                            </div>
                          </div>
                        ) : (
                          <button onClick={() => setJoinId(truck.id)} className="w-full bg-orange-50 border border-orange-200 text-orange-700 font-bold py-2 rounded-xl hover:bg-orange-100 text-xs">{t('joinPool')}</button>
                        )
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {showCameraModal && (
        <AICameraModal onClose={() => setShowCameraModal(false)} onComplete={handleCameraComplete} />
      )}

      {/* --- BATCH SUMMARY POPUP --- */}
      {showBatchSummary && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white w-full max-w-md rounded-3xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
            <div className="p-5 pb-3.5 text-center border-b border-slate-100">
              <div className="w-12 h-12 bg-emerald-50 border border-emerald-200 rounded-full flex items-center justify-center mx-auto mb-2.5">
                <PackageCheck className="w-6 h-6 text-emerald-600" />
              </div>
              <h2 className="text-lg font-black text-slate-900">Segregation Complete</h2>
              <p className="text-slate-500 font-medium text-xs mt-0.5">Pending batches: {scannedItems.length}</p>
            </div>

            <div className="p-4 bg-slate-50 space-y-2.5 overflow-y-auto flex-1">
              {scannedItems.map((batch, index) => (
                <div key={index} className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col gap-2.5">
                  <div className="flex justify-between items-center">
                    <div>
                      <h4 className="font-black text-base text-slate-900">
                        {batch.name} <span className={batch.grade === 'B' ? 'hl-green' : 'hl-yellow'}>Gr {batch.grade}</span>
                      </h4>
                      <span className="text-xs font-bold text-slate-400">{batch.count} item(s) verified</span>
                    </div>
                    <div className="text-right">
                      <p className="font-black text-lg text-slate-900">{batch.weight.toFixed(2)} kg</p>
                      <p className="text-slate-400 text-[10px] font-bold uppercase">Est. Weight</p>
                    </div>
                  </div>
                  
                  <button 
                    onClick={() => {
                      const intel = getCropIntel(batch.name);
                      setNewListing(prev => ({
                        ...prev,
                        name: batch.name,
                        grade: batch.grade,
                        quantity: batch.weight.toFixed(2),
                        price: batch.grade === 'B' ? intel.gradeB : intel.gradeC,
                        description: batch.grade === 'C'
                          ? `AI Verified Grade C Batch — Ideal for purees, gravies & commercial processing.`
                          : `AI Verified Grade B Batch — Firm quality, ideal for commercial kitchen chopping.`,
                        imagePreview: batch.image
                      }));
                      setScannedItems(scannedItems.filter((_, i) => i !== index));
                      setShowBatchSummary(false);
                      setIsAutoFilled(true);
                      setShowAddForm(true);
                      setShowPriceDiscovery(true);
                    }}
                    className="w-full bg-emerald-600 text-white py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider hover:bg-emerald-700 transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> Check Live Price & List
                  </button>
                </div>
              ))}
            </div>

            <div className="p-3.5 pt-2">
              <button onClick={() => { setShowBatchSummary(false); setScannedItems([]); }} className="w-full text-slate-400 font-bold text-xs uppercase tracking-wider py-2 hover:text-slate-600">
                Close & Discard Remaining
              </button>
            </div>
          </div>
        </div>
      )}

      <Chatbot />
      <FarmerVoiceAssistant
        setView={setView}
        khetScore={khetScore}
        totalEarnings={totalEarnings}
        pendingEarnings={pendingEarnings}
        transportPools={transportPools}
        orders={orders}
        setNewListing={setNewListing}
        setShowAddForm={setShowAddForm}
        setIsAutoFilled={setIsAutoFilled}
        onOpenScan={() => { setScannedItems([]); setShowCameraModal(true); }}
        lang={lang}
        setLang={setLang}
      />
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/welcome" element={<FarmerLanding />} />
          <Route path="/login" element={<AuthPage isLogin={true} />} />
          <Route path="/register" element={<AuthPage isLogin={false} />} />
          <Route path="/dashboard" element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          } />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </LanguageProvider>
  );
}
