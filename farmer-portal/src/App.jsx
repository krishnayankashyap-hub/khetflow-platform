import { BrowserRouter, Routes, Route, useNavigate, Navigate } from 'react-router-dom';
import { useState, useEffect, useRef, useMemo, useCallback, createContext, useContext } from 'react';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc, collection, addDoc, updateDoc, query, where, serverTimestamp, onSnapshot } from 'firebase/firestore';
import { auth, db } from './firebase/config';
import QRCode from 'react-qr-code';
import {
  AlertCircle, BarChart3, Bot, Check, CheckCircle2, ChevronDown, ChevronRight, CloudRain, CreditCard, Download, Droplets, Globe, HelpCircle, IndianRupee, Info, Landmark, LogOut, Mail, MapPin, Menu, Package, Phone, QrCode, ScanLine, Search, Send, ShieldCheck, ShoppingBag, Sprout, Sun, Trash2, TrendingUp, Truck, Wind, X, Zap
} from 'lucide-react';
import FarmerVoiceAssistant from './components/FarmerVoiceAssistant.jsx';
import Home from './components/Home.jsx';
import ProduceScanner from './components/ProduceScanner.jsx';
import SellForm from './components/SellForm.jsx';
import Mark from '../../shared/ui/Mark.jsx';
import OrderBell, { SoundButton } from './components/OrderBell.jsx';
import OrdersPanel from './components/OrdersPanel.jsx';
import PriceDiscovery from './components/PriceDiscovery.jsx';
import SupportPanel from './components/SupportPanel.jsx';
import TrucksPanel from './components/TrucksPanel.jsx';
import { KHETSCORE_START, LOAN_SCORE, INSURANCE_SCORE } from './lib/khetScore';
import { suggestedPrice } from './lib/price';
import { cropIn, tx } from './lib/text';
import ProfileDialog from '../../shared/ui/ProfileDialog.jsx';
import { callApi, fetchMandi, rupees, toMs } from '../../shared/api.js';
import { cropInfo as getCropIntel, cropKey, TICKER_CROPS } from '../../shared/cropData.js';
import { fetchRoadRoute, unpackRoute } from '../../shared/geoRouting.js';
import TripMap from '../../shared/ui/TripMap.jsx';
import useTruck from '../../shared/ui/useTruck.js';
import { mandiBadge } from '../../shared/mandiBadge.js';
import { farmerEarning, gradeText, isActiveOrder, isListingLive, normalizeOrder, ORDER_STATUS, statusLabel, USUAL_SACK_KG } from '../../shared/orderRules.js';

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
    brandDesc: 'Hotels and restaurants near you need Grade B and C vegetables for chopping, gravy and puree. Sell to them directly, by the sack.',
    statIncome: 'FARMER INCOME',
    statZeroWaste: 'ZERO WASTE',
    statLanguages: 'LANGUAGES',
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
    login: 'Log in',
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
    brandDesc: 'पास के होटल और रेस्टोरेंट को काटने, ग्रेवी और प्यूरी के लिए ग्रेड B और C सब्ज़ी चाहिए। उन्हें सीधे बोरी में बेचें।',
    statIncome: 'किसान आय',
    statZeroWaste: 'शून्य बर्बादी',
    statLanguages: 'भाषाएं',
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
    login: 'लॉग इन',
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
    brandDesc: 'ওচৰৰ হোটেল আৰু ৰেষ্টুৰেণ্টক গ্ৰেড B আৰু C পাচলি লাগে। তেওঁলোকক পোনে পোনে বস্তাত বেচক।',
    statIncome: 'কৃষকৰ আয়',
    statZeroWaste: 'শূন্য অপচয়',
    statLanguages: 'ভাষা',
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
    brandDesc: 'ਨੇੜਲੇ ਹੋਟਲਾਂ ਤੇ ਰੈਸਟੋਰੈਂਟਾਂ ਨੂੰ ਗਰੇਡ B ਤੇ C ਸਬਜ਼ੀ ਚਾਹੀਦੀ ਹੈ। ਉਨ੍ਹਾਂ ਨੂੰ ਸਿੱਧਾ ਬੋਰੀ ਵਿੱਚ ਵੇਚੋ।',
    statIncome: 'ਕਿਸਾਨ ਆਮਦਨ',
    statZeroWaste: 'ਜ਼ੀਰੋ ਵੇਸਟ',
    statLanguages: 'ਭਾਸ਼ਾਵਾਂ',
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
    login: 'ਲਾਗ ਇਨ',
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
    brandDesc: 'قریبی ہوٹلوں اور ریستورانوں کو گریڈ B اور C سبزی چاہیے۔ انہیں براہ راست بوری میں بیچیں۔',
    statIncome: 'کسان کی آمدنی',
    statZeroWaste: 'صفر فضلہ',
    statLanguages: 'زبانیں',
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
    login: 'لاگ ان',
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
    brandDesc: 'धोरै के होटल अर रेस्टोरेंट नै ग्रेड B अर C सब्जी चाहिए। उननै सीधा बोरी म्हं बेचो।',
    statIncome: 'जमींदार कमाई',
    statZeroWaste: 'जीरो बर्बादी',
    statLanguages: 'भाषा',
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
    login: 'लॉग इन',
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
      score: "KhetScore is your digital credit profile starting at 300. Each completed delivery adds +25 pts, ₹1,000 earned adds +5 pts, and each unique crop adds +10 pts (up to 900).",
      loan: "Loans are planned but not open yet, because no bank partner is connected. A KhetScore of 650 or more will help when they start.",
      payment: "Payouts (90% net after 10% platform logistics fee) settle to Earned balance as soon as delivery is confirmed in the Earnings tab.",
      support: "Open the 'Support' tab and choose 'Report a problem'. KhetFlow replies there.",
      scan: "Click 'AI Scan' on the dashboard and take or upload a photo. It marks each piece Grade B, Grade C or Reject. For a large pile, choose 'Big heap' and take 3 to 5 photos.",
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
      score: "खेत स्कोर आपकी डिजिटल क्रेडिट साख है (शुरुआत 300 से)। हर सफल QR डिलीवरी पर +25, हर ₹1,000 कमाई पर +5 और हर नई फसल पर +10 अंक जुड़ते हैं।",
      loan: "लोन की सुविधा अभी शुरू नहीं हुई है, क्योंकि कोई बैंक अभी जुड़ा नहीं है। शुरू होने पर 650 या ज़्यादा खेत स्कोर काम आएगा।",
      payment: "डिलीवरी की पुष्टि होते ही 90% राशि आपके 'कमाई' खाते में जुड़ जाती है।",
      support: "'सहायता' टैब खोलकर अपनी समस्या लिखें। खेतफ्लो वहीं जवाब देगा।",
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
      score: "খেত স্কোৰ ৩০০ৰ পৰা আৰম্ভ হয়। প্ৰতিটো সফল ডেলিভাৰীত +২৫ পইণ্ট, ₹১,০০০ উপাৰ্জনত +৫ পইণ্ট যোগ হয়।",
      loan: "ঋণৰ সুবিধা এতিয়াও আৰম্ভ হোৱা নাই, কাৰণ কোনো বেংক সংযুক্ত হোৱা নাই। আৰম্ভ হ'লে ৬৫০ বা অধিক খেত স্কোৰে সহায় কৰিব।",
      payment: "ডেলিভাৰী নিশ্চিত হ’লেই 'উপাৰ্জন' টেবত ধন জমা দেখা পাব।",
      support: "'সহায়' টেব খুলি আপোনাৰ সমস্যা লিখক। খেতফ্ল'ই তাতেই উত্তৰ দিব।",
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
      score: "ਖੇਤ ਸਕੋਰ 300 ਤੋਂ ਸ਼ੁਰੂ ਹੁੰਦਾ ਹੈ। ਹਰ ਸਫਲ ਡਿਲੀਵਰੀ +25 ਅੰਕ ਅਤੇ ਹਰ ₹1,000 ਕਮਾਈ +5 ਅੰਕ ਜੋੜਦੀ ਹੈ।",
      loan: "ਲੋਨ ਦੀ ਸਹੂਲਤ ਅਜੇ ਸ਼ੁਰੂ ਨਹੀਂ ਹੋਈ, ਕਿਉਂਕਿ ਕੋਈ ਬੈਂਕ ਅਜੇ ਜੁੜਿਆ ਨਹੀਂ। ਸ਼ੁਰੂ ਹੋਣ ਤੇ 650 ਜਾਂ ਵੱਧ ਸਕੋਰ ਕੰਮ ਆਵੇਗਾ।",
      payment: "ਡਿਲੀਵਰੀ ਪੂਰੀ ਹੁੰਦੇ ਹੀ 'ਕਮਾਈ' ਟੈਬ ਵਿੱਚ ਰਕਮ ਜੁੜ ਜਾਂਦੀ ਹੈ।",
      support: "'ਸਹਾਇਤਾ' ਟੈਬ ਖੋਲ੍ਹ ਕੇ ਆਪਣੀ ਸਮੱਸਿਆ ਲਿਖੋ। ਖੇਤਫਲੋ ਉੱਥੇ ਹੀ ਜਵਾਬ ਦੇਵੇਗਾ।",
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
      score: "کھیت اسکور 300 سے شروع ہوتا ہے۔ ہر کامیاب ڈلیوری پر +25 پوائنٹس ملتے ہیں۔",
      loan: "قرض کی سہولت ابھی شروع نہیں ہوئی کیونکہ کوئی بینک ابھی جڑا نہیں ہے۔ شروع ہونے پر 650 یا زیادہ اسکور کام آئے گا۔",
      payment: "ڈلیوری کی تصدیق کے بعد رقم 'آمدنی' ٹیب میں نظر آتی ہے۔",
      support: "'مدد' ٹیب کھول کر اپنا مسئلہ لکھیں۔ کھیت فلو وہیں جواب دے گا۔",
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
      score: "खेत स्कोर 300 तै शुरू होवै सै। हर पक्की डिलीवरी पै +25 नंबर जुड़ै सैं।",
      loan: "लोन की सुविधा इब तक शुरू कोनी हुई, क्यूंके कोई बैंक जुड़्या कोनी। शुरू होण पै 650 तै ऊपर का स्कोर काम आवैगा।",
      payment: "डिलीवरी पक्की होते ए रुपये 'कमाई' टैब में दिख ज्यांगे।",
      support: "'सहायता' टैब खोलके अपणी समस्या लिखो। खेतफ्लो ओड़ै जवाब देगा।",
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

async function generateSHA256Seal(payloadObj) {
  const data = new TextEncoder().encode(JSON.stringify(payloadObj));
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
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

function LanguageSelector() {
  const { lang, setLang } = useContext(LanguageContext);
  return (
    <label className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg pl-2 min-h-[40px] shadow-sm">
      <Globe className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
      <select aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value)} className="border-0 bg-transparent text-xs font-bold text-slate-700 cursor-pointer min-h-[38px] pr-1 max-w-[104px] md:!text-xs">{LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}</select>
    </label>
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

// --- Weather ---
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

// The last forecast shown, for the voice assistant.
const latestWeather = { now: null };

// The forecast for the farm, from Open-Meteo.
function useWeather(location) {
  const [weather, setWeather] = useState(null);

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
            temp: Math.round(dailyTemps[idx] ?? data.current.temperature_2m),
            rain: mapWeatherCode(Number(dailyCodes[idx] ?? 1)).rain
          };
        });
        latestWeather.now = { temp: Math.round(data.current.temperature_2m), rain: nextDays.some((d) => d.rain) };
        setWeather({
          temp: Math.round(data.current.temperature_2m),
          condition: currentMeta.label,
          humidity: Math.round(data.current.relative_humidity_2m),
          wind: Math.round(data.current.wind_speed_10m),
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

  return weather && { ...weather, rain: weather.forecast.some((d) => d.rain) };
}

function WeatherWidget({ weather, location }) {
  if (!weather) return null;
  return (
    <div className="hidden md:flex bg-white border border-slate-200/80 rounded-3xl px-7 py-4 text-slate-800 shadow-sm mb-5 flex-row justify-between items-center gap-8">
      <div className="flex items-center gap-5">
        <div className="w-12 h-12 bg-amber-50/80 border border-amber-200/60 rounded-2xl flex items-center justify-center shrink-0">
          <Sun className="w-6 h-6 text-amber-500" />
        </div>
        <div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-3xl font-black tracking-tight text-slate-900">{weather.temp}°</span>
            <span className="text-lg font-bold text-slate-500">{weather.condition}</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-500 mt-1">
            <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
            <span className="font-bold text-sm">{location || 'Your farm'}</span>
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
function MandiTicker({ mandi }) {
  if (!mandi) return null;
  const badge = mandiBadge(mandi);
  const rates = mandi.rates.filter((r) => (badge.live ? r.official : TICKER_CROPS.includes(r.key)));
  return (
    <div className="bg-slate-900 text-white py-1.5 overflow-hidden relative z-30">
      <div className="flex items-center gap-4 animate-[marquee_40s_linear_infinite] whitespace-nowrap px-4 w-max">
        {[0, 1].map((copy) => (
          <div key={copy} className="flex items-center" aria-hidden={copy === 1}>
            <span className={`text-xs font-extrabold flex items-center gap-1 pr-3 ${badge.live ? 'text-emerald-400' : 'text-amber-300'}`}><TrendingUp className="w-3.5 h-3.5" /> {badge.label}</span>
            {rates.map((rate) => (
              <div key={rate.key} className="flex items-center gap-2 text-xs px-3 border-r border-slate-700">
                <span className="font-bold text-white">{rate.crop}</span>
                <span className="text-slate-300">Mandi ₹{rate.gradeA}</span>
                <span className="text-emerald-400 font-bold">B ₹{rate.gradeB}</span>
                <span className="text-amber-400 font-bold">C ₹{rate.gradeC}</span>
              </div>
            ))}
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
  const [pickupCode, setPickupCode] = useState('');
  const orderId = order?.id;
  useEffect(() => (orderId ? onSnapshot(doc(db, 'orders', orderId, 'codes', 'farmer'), (s) => setPickupCode(s.data()?.code || ''), () => {}) : undefined), [orderId]);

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
          pickupCode,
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
                  <span className="font-extrabold text-emerald-700 text-right uppercase">{statusLabel(order.status)}</span>
                </>
              ) : (
                <>
                  <span className="text-slate-500 font-bold">Product:</span>
                  <span className="font-extrabold text-slate-900 text-right">{listing.name}</span>
                  <span className="text-slate-500 font-bold">Grade:</span>
                  <span className="font-extrabold text-emerald-700 text-right">{gradeText(listing)}</span>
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

// --- Supporting Modals ---
const FIRESTORE = { doc, onSnapshot };
// Where one order is: the real road, and the truck itself while the driver's phone shares its place.
function LiveTrackingModal({ order, onClose }) {
  const [road, setRoad] = useState(() => (order.routeText ? unpackRoute(order.routeText) : []));
  useEffect(() => {
    if (order.routeText || !order.farmCoords || !order.destCoords) return undefined;
    let on = true;
    fetchRoadRoute([order.farmCoords, order.destCoords]).then((r) => on && r.source === 'osrm' && setRoad(r.geometry)).catch(() => {});
    return () => { on = false; };
  }, [order]);
  const moving = [ORDER_STATUS.ASSIGNED, ORDER_STATUS.PICKED_UP].includes(order.status) && !order.selfDelivery;
  const truck = useTruck({ firestore: FIRESTORE, db, riderId: order.riderId, orderId: order.id, on: moving });
  const soon = truck && !truck.old && truck.minutes !== null ? truck.minutes : null;
  const place = order.status === ORDER_STATUS.ASSIGNED ? 'your farm' : 'the kitchen';
  return (
    <div className="sheet-veil">
      <div className="sheet !w-[min(760px,100%)] space-y-4" role="dialog" aria-modal="true" aria-label="Order on the map">
        <div className="flex justify-between items-start gap-4"><div><h2 className="text-lg md:text-xl font-black text-slate-900">{moving ? (soon === null ? `The driver is on the way to ${place}` : soon < 2 ? `The driver is reaching ${place}` : `The driver reaches ${place} in ${soon} min`) : statusLabel(order.status)}</h2><p className="text-sm font-medium text-slate-500">{order.businessName}, {order.distanceKm} km by road</p></div><button type="button" className="round" aria-label="Close" onClick={onClose}><X className="w-5 h-5" /></button></div>
        {order.farmCoords && order.destCoords ? <TripMap road={road} start={order.farmCoords} end={order.destCoords} height="min(52dvh, 420px)" trucks={truck ? [{ id: order.riderId, coords: truck.coords, old: truck.old, title: order.riderName }] : []} note={moving && !truck ? 'The driver has not shared a location yet' : truck?.old ? 'The driver’s phone is out of reach' : ''} /> : <p className="text-slate-600">This order was made in the old app, so it has no map.</p>}
        {order.riderName && <p className="text-slate-600">Driver: <b className="font-semibold text-slate-900">{order.riderName}</b></p>}
      </div>
    </div>
  );
}

function TrackingListModal({ orders, onClose, onSelectOrder }) {
  return (
    <div className="sheet-veil">
      <div className="sheet flex flex-col">
        <div className="flex justify-between items-center pb-3.5 border-b border-slate-100">
          <h3 className="text-lg font-black text-slate-900 flex items-center gap-2"> Select Order to Track</h3>
          <button onClick={onClose} className="round"><X className="w-5 h-5" /></button>
        </div>
        <div className="py-3 overflow-y-auto space-y-2.5 flex-1">
          {orders.length === 0 ? (
            <p className="text-center text-slate-500 font-bold py-8 text-sm">No active orders to track yet.</p>
          ) : (
            orders.map((o) => (
              <button type="button" key={o.id} onClick={() => onSelectOrder(o)} className="w-full text-left p-3.5 rounded-2xl border border-slate-200 hover:border-emerald-500 cursor-pointer transition-all flex justify-between items-center">
                <div>
                  <p className="font-extrabold text-slate-900 text-sm">{o.businessName || 'Business Buyer'}</p>
                  <p className="text-xs font-bold text-slate-400">#{o.id.slice(0, 8).toUpperCase()}, {o.deliveryAddress}</p>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">{statusLabel(o.status)}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// --- Chatbot ---
function Chatbot({ isOpen, setIsOpen }) {
  const { lang } = useContext(LanguageContext);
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
    <div className="fixed float-up right-4 z-50 flex flex-col items-end pointer-events-none">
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
      <button onClick={() => setIsOpen(!isOpen)} className="hidden md:block pointer-events-auto bg-slate-900 text-white p-3.5 rounded-full shadow-lg hover:bg-black transition-all">
        {isOpen ? <X className="w-5 h-5" /> : <Bot className="w-5 h-5 text-emerald-400" />}
      </button>
    </div>
  );
}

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
      <header className="relative z-50 w-full max-w-5xl mx-auto px-4 pt-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Mark size={28} />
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
          <Mark size={52} />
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
  const { t, lang } = useContext(LanguageContext);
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
          khetScore: KHETSCORE_START,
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
      <header className="relative z-50 w-full max-w-5xl mx-auto px-4 pt-4 pb-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate('/welcome')}
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-600 hover:text-emerald-700 bg-white/90 border border-slate-200 px-3 py-1.5 rounded-lg transition-colors"
        >
          <Mark size={16} />
          <span>{t('learnMore')}</span>
        </button>
        <LanguageSelector />
      </header>
      <div className="flex-1 flex items-center justify-center px-4 py-4 md:p-8 relative z-10">
        <div className="w-full max-w-5xl mx-auto flex flex-col lg:flex-row gap-6 lg:gap-16 items-center justify-center">
          <div className="w-full lg:w-1/2 flex flex-col items-center lg:items-start text-center lg:text-left order-1">
            <h1 className="text-2xl sm:text-3xl md:text-5xl font-black text-slate-900 mb-2 flex flex-wrap items-center gap-2 lg:gap-x-3"><Mark size={44} />KhetFlow <span className="text-emerald-600">Farmer</span></h1>
            <p className="text-sm md:text-base text-slate-500 font-medium mb-4 lg:mb-6 max-w-md leading-relaxed">{t('brandDesc')}</p>
            <div className="grid grid-cols-3 gap-2 sm:gap-3 w-full max-w-md">
              {[
                { label: tx(lang, 'extraIncome'), value: '+30-40%', icon: <IndianRupee className="w-4 h-4" /> },
                { label: tx(lang, 'scoreGrows'), value: t('khetScore'), icon: <TrendingUp className="w-4 h-4" /> },
                { label: t('statLanguages'), value: String(LANGUAGES.length), icon: <Globe className="w-4 h-4" /> }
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

// What the farmer is about to sell: sacks, and the weight of one sack.
const EMPTY_LOT = { name: '', sacks: '', sackKg: USUAL_SACK_KG, price: '', grade: 'B', description: '', imagePreview: null, priceEditedByUser: false, heapPass: '', heapSacks: 0, mix: null };

const WIDE = window.matchMedia('(min-width: 768px)').matches;
const PAGES = [['listings', Package], ['orders', ShoppingBag], ['transactions', IndianRupee], ['mandi', BarChart3], ['khetscore', CreditCard], ['transport', Truck], ['support', HelpCircle]];

function Dashboard() {
  const navigate = useNavigate();
  const { t, lang, setLang } = useContext(LanguageContext);
  const [user, setUser] = useState(null);
  const [farmerData, setFarmerData] = useState(null);
  const [view, setView] = useState('listings');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [showPriceDiscovery, setShowPriceDiscovery] = useState(false);
  const [mandi, setMandi] = useState(null);
  const [reportOrder, setReportOrder] = useState('');
  const [editing, setEditing] = useState(null);
  const [showProfile, setShowProfile] = useState(false);
  
  const [uploading, setUploading] = useState(false);
  const [isAutoFilled, setIsAutoFilled] = useState(false);
  const [selectedListing, setSelectedListing] = useState(null);
  
  const [scannedItems, setScannedItems] = useState([]);

  const [listings, setListings] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  
  const [showQRModal, setShowQRModal] = useState(false);
  const [selectedOrderForQR, setSelectedOrderForQR] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const showNotice = useCallback((text, type = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(prev => (prev?.text === text ? null : prev)), 3600);
  }, []);
  
  const [trackingOrder, setTrackingOrder] = useState(null);
  const [showTrackingList, setShowTrackingList] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [allRates, setAllRates] = useState(false);

  const [newListing, setNewListing] = useState(EMPTY_LOT);
  const [scanHeap, setScanHeap] = useState(false);

  // Everything on screen follows the database live. Money and score are only read, never written here.
  useEffect(() => {
    let stops = [];
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      stops.forEach((stop) => stop());
      stops = [];
      setUser(u);
      if (u) {
        const failed = (what) => (err) => { console.error(what, err); showNotice(`${what} could not be loaded. Please refresh.`, 'error'); };
        const rows = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
        stops = [
          onSnapshot(doc(db, 'farmers', u.uid), (s) => setFarmerData(s.data() || null), failed('Your profile')),
          onSnapshot(query(collection(db, 'listings'), where('farmerId', '==', u.uid)), (s) => setListings(rows(s).filter((l) => l.status !== 'removed')), failed('Your produce')),
          onSnapshot(query(collection(db, 'orders'), where('farmerId', '==', u.uid)), (s) => setOrders(rows(s).map(normalizeOrder)), failed('Your orders'))
        ];
      }
      setLoading(false);
    });
    return () => { unsubscribe(); stops.forEach((stop) => stop()); };
  }, [showNotice]);

  const farmPlace = farmerData?.location;
  const weather = useWeather(farmPlace);
  useEffect(() => {
    const load = () => fetchMandi(farmPlace).then(setMandi).catch(() => {});
    load();
    const id = setInterval(load, 30 * 60_000);
    return () => clearInterval(id);
  }, [farmPlace]);

  const khetScore = farmerData?.khetScore ?? KHETSCORE_START;
  const completedOrders = orders.filter((o) => o.status === ORDER_STATUS.COMPLETED);
  const totalEarnings = completedOrders.reduce((sum, o) => sum + farmerEarning(o), 0);
  const pendingEarnings = orders.filter((o) => isActiveOrder(o) && o.status !== ORDER_STATUS.AWAITING_PAYMENT).reduce((sum, o) => sum + farmerEarning(o), 0);
  const transactions = completedOrders.map((o) => ({ id: `TXN-${o.id.substring(0, 6).toUpperCase()}`, date: new Date(toMs(o.updatedAt) || toMs(o.createdAt)).toLocaleDateString('en-IN'), amount: farmerEarning(o).toFixed(2) }));
  const ratings = orders.filter((o) => o.rating);
  const liveListings = listings.filter(isListingLive);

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
    if (!newListing.price) setNewListing({ ...newListing, price: suggestedPrice(mandi, newListing.name, newListing.grade), priceEditedByUser: false });
    else setNewListing({ ...newListing, priceEditedByUser: true });
    setShowPriceDiscovery(true);
  };

  // Used by the form and by voice.
  const publishListing = async ({ name, sacks, sackKg, price, grade, description = '', image = '', heapPass = '', heapSacks = 0, mix = null }) => {
    const size = Math.round(Number(sackKg));
    const count = Math.round(Number(sacks));
    const kg = count * size;
    const finalPrice = Math.round(Number(price) * 100) / 100;
    if (!(count >= 1)) throw new Error('Please say how many sacks you have.');
    if (!(size >= 1 && size <= 100)) throw new Error('One sack can hold 1 to 100 kg.');
    if (kg > 50000) throw new Error('One listing can hold up to 50,000 kg.');
    if (!(finalPrice > 0) || finalPrice > 5000) throw new Error('Please enter a price between ₹1 and ₹5,000 per kg.');
    if (!farmerData?.location) throw new Error('Please add your farm address first.');
    if (heapPass && count > heapSacks) throw new Error(`Your Heap Pass covers ${heapSacks} sacks.`);
    const crop = getCropIntel(name);
    const sha256Seal = await generateSHA256Seal({ farmerId: user.uid, name, grade, price: finalPrice, ts: Date.now() });
    const lot = {
      farmerId: user.uid,
      farmerName: farmerData.farmerName || '',
      farmName: farmerData.farmName || 'Farm',
      farmLocation: farmerData.location,
      name: String(name).trim().slice(0, 60),
      quantity: kg,
      initialQuantity: kg,
      price: finalPrice,
      originalPrice: finalPrice,
      grade: grade === 'C' ? 'C' : 'B',
      sha256Seal,
      image,
      description: description.trim().slice(0, 600) || (grade === 'C' ? crop.bestUseC : crop.bestUseB),
      status: 'active',
      sackKg: size,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      ...(heapPass ? { heapPass, mix } : {})
    };
    if (!heapPass) return void await addDoc(collection(db, 'listings'), lot);
    // A Heap Pass has one fixed place in the market, so the same heap cannot be listed twice.
    const ref = doc(db, 'listings', `${heapPass}-S`);
    if ((await getDoc(ref)).exists()) throw new Error('This heap is already listed.');
    await setDoc(ref, lot);
  };

  const executeAddListing = async () => {
    setUploading(true);
    try {
      await publishListing({ ...newListing, image: newListing.imagePreview || '' });
      showNotice('Your produce is now on sale.', 'success');
      setShowPriceDiscovery(false);
      setShowAddForm(false);
      // A scan can give Grade B and Grade C sacks. The next one follows by itself.
      if (scannedItems.length > 0) openLots(scannedItems); else setNewListing(EMPTY_LOT);
    } catch (error) {
      showNotice(error.code === 'permission-denied' ? 'This listing was refused. Your account may be paused. Please contact support.' : error.message, 'error');
    } finally {
      setUploading(false);
    }
  };

  const changeListing = async (listing, change, done) => {
    try {
      await updateDoc(doc(db, 'listings', listing.id), { ...change, updatedAt: serverTimestamp() });
      if (done) showNotice(done, 'success');
    } catch (error) {
      showNotice(error.code === 'permission-denied' ? 'This change is not allowed. KhetFlow support can help.' : error.message, 'error');
      throw error;
    }
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    const value = Number(editing.value);
    try {
      if (editing.kind === 'price') {
        if (!(value > 0 && value <= 5000)) throw new Error('Please enter a price between ₹1 and ₹5,000 per kg.');
        await changeListing(editing.listing, { price: value, originalPrice: value }, 'Price changed.');
      } else {
        await callApi(auth, 'orders', { action: 'restock', listingId: editing.listing.id, kg: value * (editing.listing.sackKg || 1) });
        showNotice('Stock added.', 'success');
      }
      setEditing(null);
    } catch (error) {
      if (error.code !== 'permission-denied') showNotice(error.message, 'error');
    }
  };

  const confirmDeleteListing = async () => {
    if (!confirmDeleteId) return;
    try {
      // Kept as "removed" so that orders already made from it still have their details.
      await updateDoc(doc(db, 'listings', confirmDeleteId), { status: 'removed', updatedAt: serverTimestamp() });
      setConfirmDeleteId(null);
      showNotice('Listing removed.', 'success');
    } catch (error) {
      showNotice('Error deleting listing: ' + error.message, 'error');
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    navigate('/login');
  };

  const newOrders = orders.filter((o) => ['placed', 'confirmed'].includes(o.status)).length;
  const openLots = ([lot, ...rest]) => {
    setNewListing({
      ...EMPTY_LOT, name: lot.name, grade: lot.grade, sacks: String(lot.sacks), sackKg: lot.sackKg, price: suggestedPrice(mandi, lot.name, lot.grade),
      heapPass: lot.heapPass || '', heapSacks: lot.heapPass ? lot.sacks : 0, mix: lot.mix || null, imagePreview: lot.image,
      description: lot.mix ? `Sold in sacks of ${lot.sackKg} kg, not sorted. Heap Pass: ${gradeText(lot)}, checked from ${lot.sacksChecked} random sacks.` : `Grade ${lot.grade} from a photo check. ${lot.grade === 'C' ? 'For purees, gravies and processing.' : 'Firm, for kitchen chopping.'}`
    });
    setScannedItems(rest);
    setIsAutoFilled(true);
    setShowPriceDiscovery(true);
  };
  const openScanner = (heap = false) => { setScannedItems([]); setScanHeap(heap); setShowCameraModal(true); };
  const openForm = () => { setIsAutoFilled(false); setNewListing(EMPTY_LOT); setShowCameraModal(false); setView('listings'); setShowAddForm(true); };

  const voiceActions = {
    go: (next) => { setShowCameraModal(false); setShowPriceDiscovery(false); setShowAddForm(false); setView(next); window.scrollTo({ top: 0 }); },
    showListing: (l, on) => changeListing(l, { status: on ? 'active' : 'paused' }),
    scan: () => openScanner(),
    publish: (d) => publishListing({ name: d.crop, sacks: d.sacks, sackKg: d.sackKg, price: d.price, grade: d.grade }),
    order: (o, action) => callApi(auth, 'orders', { action, orderId: o.id }),
    removeListing: (l) => changeListing(l, { status: 'removed' }),
    setPrice: (l, price) => changeListing(l, { price, originalPrice: price })
  };
  const voiceInfo = {
    advice: (crop, grade) => suggestedPrice(mandi, crop, grade),
    firstOrder: (status) => orders.filter((o) => o.status === status).at(-1),
    listing: (crop, hidden = false) => (hidden ? listings.find((l) => l.status === 'paused' && cropKey(l.name) === cropKey(crop)) : liveListings.find((l) => cropKey(l.name) === cropKey(crop))),
    weather: () => latestWeather.now,
    mandi: (crop) => mandi?.rates.find((r) => r.key === cropKey(crop))?.gradeA ?? getCropIntel(crop).gradeA,
    activeOrders: orders.filter(isActiveOrder).length, earned: totalEarnings, pending: pendingEarnings, score: khetScore
  };

  const rates = (mandi?.rates || []).filter((r) => r.crop.toLowerCase().includes(searchTerm)).sort((a, b) => Number(b.official) - Number(a.official));
  const pageName = (id) => (id === 'support' ? tx(lang, 'support') : t({ transactions: 'payments', khetscore: 'khetScore' }[id] || id));
  if (loading) return <KhetFlowLoader />;

  return (
    <div className="min-h-dvh phone-room md:pb-16 font-sans">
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
        <PriceDiscovery lang={lang} listing={newListing} setListing={setNewListing} mandi={mandi} location={farmerData?.location} locked={isAutoFilled} busy={uploading} onClose={() => setShowPriceDiscovery(false)} onConfirm={executeAddListing} />
      )}

      {editing && (
        <div className="fixed inset-0 z-[210] flex items-center justify-center bg-slate-900/60 p-4">
          <form onSubmit={saveEdit} className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-4">
            <h3 className="text-lg font-black text-slate-900">{tx(lang, editing.kind === 'price' ? 'changePrice' : 'restock')}: {editing.listing.name}</h3>
            <label className="block"><span className="kl">{editing.kind === 'price' ? t('price') : editing.listing.sackKg ? `${tx(lang, 'howMany')} (${editing.listing.sackKg} kg)` : t('qty')}</span><input autoFocus type="number" min={editing.kind === 'price' ? 0.5 : 1} step={editing.kind === 'price' ? 0.5 : 1} required value={editing.value} onChange={(e) => setEditing({ ...editing, value: e.target.value })} className="ki font-bold !text-2xl" /></label>
            {editing.kind === 'price' && editing.listing.sackKg > 0 && Number(editing.value) > 0 && <p className="text-slate-600 num">{rupees(Math.round(editing.value * editing.listing.sackKg))} {tx(lang, 'perSack', { n: editing.listing.sackKg })}</p>}
            <div className="flex gap-2.5"><button type="button" onClick={() => setEditing(null)} className="flex-1 py-3 rounded-xl bg-slate-100 font-bold">{t('cancel')}</button><button className="flex-1 py-3 rounded-xl bg-emerald-600 text-white font-extrabold">OK</button></div>
          </form>
        </div>
      )}

      <OrderBell orders={orders} lang={lang} notify={showNotice} />
      {showProfile && (
        <ProfileDialog title={farmerData?.farmName || t('farmName')} profile={farmerData} onClose={() => setShowProfile(false)}
          fields={[['farmerName', t('yourName')], ['farmName', t('farmName')], ['phone', t('phone')], ['location', t('location'), 'Include the area and city, for example: Azara, Guwahati'], ['upiId', 'UPI ID', 'KhetFlow sends your payments here']]}
          onSave={(p) => updateDoc(doc(db, 'farmers', user.uid), { ...p, farmerPhone: p.phone })} />
      )}

      {trackingOrder && (
        <LiveTrackingModal order={orders.find((o) => o.id === trackingOrder.id) || trackingOrder} onClose={() => setTrackingOrder(null)} />
      )}

      {showTrackingList && <TrackingListModal orders={orders.filter(isActiveOrder)} onClose={() => setShowTrackingList(false)} onSelectOrder={(o) => { setShowTrackingList(false); setTrackingOrder(o); }} />}

      <header className="sticky top-0 z-40 bg-white border-b border-slate-200/90 shadow-sm print:hidden">
        <MandiTicker mandi={mandi} />
        <div className="max-w-7xl mx-auto px-3 md:px-6 lg:px-8 h-14 md:h-16 flex items-center justify-between gap-3">
          <button type="button" onClick={() => setShowProfile(true)} title={t('farmName')} className="flex items-center gap-2.5 min-w-0 text-left rounded-xl hover:bg-slate-50">
            <span className="w-10 h-10 shrink-0 bg-emerald-50 border border-emerald-200 rounded-xl grid place-items-center"><Mark size={22} /></span>
            <span className="min-w-0"><b className="block text-sm font-black text-slate-900 leading-tight truncate max-w-[180px]">{farmerData?.farmName || 'My Farm'}</b><span className="block text-[11px] text-slate-500 font-bold leading-tight">{t('farmerDash')}</span></span>
          </button>
          <nav aria-label="Main" className="hidden md:flex bg-slate-100 border border-slate-200/70 p-1 rounded-xl gap-0.5 overflow-x-auto scrollbar-none">
            {PAGES.map(([id, Icon]) => <button key={id} type="button" aria-current={view === id ? 'page' : undefined} onClick={() => voiceActions.go(id)} className={`flex items-center gap-1.5 px-2.5 lg:px-3 min-h-[34px] rounded-lg text-xs font-extrabold transition-all whitespace-nowrap ${view === id ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}><Icon className="w-3.5 h-3.5" /> {pageName(id)}{id === 'orders' && newOrders > 0 && <span className="px-1.5 bg-rose-600 text-white text-[11px] rounded-full">{newOrders}</span>}</button>)}
          </nav>
          <div className="flex items-center gap-1.5 md:gap-2 shrink-0"><SoundButton lang={lang} compact /><LanguageSelector /><button type="button" onClick={handleLogout} aria-label={tx(lang, 'logout')} title={tx(lang, 'logout')} className="hidden md:grid w-10 h-10 place-items-center bg-slate-100 rounded-xl text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition-colors"><LogOut className="w-4 h-4" /></button></div>
        </div>
      </header>

      <main className="relative max-w-7xl mx-auto px-3 md:px-6 lg:px-8 py-3 md:py-6">
        {view === 'listings' && <>
          <WeatherWidget weather={weather} location={farmerData?.location} />
          <Home lang={lang} t={t} weather={weather} listings={listings} orders={orders} earned={totalEarnings} pending={pendingEarnings} score={khetScore} onScan={() => openScanner()} onHand={openForm} onTrack={() => setShowTrackingList(true)} go={voiceActions.go}
            lotActions={(l) => ({
              onPrice: () => setEditing({ kind: 'price', listing: l, value: l.price }), onStock: () => setEditing({ kind: 'stock', listing: l, value: l.sackKg ? 1 : 50 }), onToggle: () => changeListing(l, { status: l.status === 'active' ? 'paused' : 'active' }).catch(() => {}),
              onCode: () => { setSelectedListing(l); setSelectedOrderForQR(null); setShowQRModal(true); }, onRemove: () => setConfirmDeleteId(l.id)
            })}>
            {showAddForm && <SellForm lang={lang} t={t} crops={CROP_CATEGORIES} listing={newListing} setListing={setNewListing} onPhoto={handleImageUpload} onSubmit={handleAddListing} busy={uploading} onClose={() => setShowAddForm(false)} />}
          </Home>
        </>}

        {/* --- MANDI RATES TAB --- */}
        {view === 'mandi' && (
          <div className="animate-in fade-in duration-300 space-y-4">
            <div className="flex flex-col md:flex-row justify-between items-center gap-3 bg-white border border-slate-200/80 p-4 md:p-6 rounded-2xl shadow-sm">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg md:text-2xl font-black text-slate-900">{t('mandiRates')}</h2>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${mandiBadge(mandi).live ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>{mandiBadge(mandi).label}</span>
                </div>
                <p className="text-slate-500 font-medium text-xs md:text-sm mt-0.5">{mandiBadge(mandi).detail}. Prices are per kg. Grade B and C are KhetFlow suggestions.</p>
              </div>
              <div className="relative w-full md:w-64">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input type="text" placeholder={t('searchCrop')} className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-800 text-xs md:text-sm" onChange={(e) => setSearchTerm(e.target.value.toLowerCase())} />
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200/70 text-slate-500 text-[11px] uppercase font-extrabold">
                    <tr>
                      <th className="px-3 py-2.5 md:px-6">Crop</th>
                      <th className="px-3 py-2.5 md:px-6">Mandi</th>
                      <th className="px-3 py-2.5 md:px-6 text-emerald-700">Grade B</th>
                      <th className="px-3 py-2.5 md:px-6 text-amber-700">Grade C</th>
                      <th className="hidden md:table-cell px-3 py-2.5 md:px-6">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs md:text-sm">
                    {rates.slice(0, allRates || searchTerm ? undefined : 9).map((rate) => (
                      <tr key={rate.key} className="hover:bg-slate-50/70 transition-colors num">
                        <td className="px-3 py-2.5 md:px-6 font-extrabold text-slate-900">{cropIn(lang, rate.crop)}</td>
                        <td className="px-3 py-2.5 md:px-6 font-bold text-slate-500">₹{rate.gradeA}</td>
                        <td className="px-3 py-2.5 md:px-6"><span className="hl-green">₹{rate.gradeB}</span></td>
                        <td className="px-3 py-2.5 md:px-6"><span className="hl-yellow">₹{rate.gradeC}</span></td>
                        <td className="hidden md:table-cell px-3 py-2.5 md:px-6 text-xs font-medium text-slate-500">{rate.official ? `Agmarknet, ${rate.market}, ${rate.date}` : 'KhetFlow reference'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!allRates && !searchTerm && rates.length > 9 && <button type="button" onClick={() => setAllRates(true)} className="w-full min-h-[44px] border-t border-slate-100 text-sm font-bold text-emerald-700 hover:bg-emerald-50">{tx(lang, 'seeAll')} ({rates.length})</button>}
            </div>
          </div>
        )}

        {/* --- KHETSCORE CERTIFICATE UI --- */}
        {view === 'khetscore' && (
          <div className="animate-in fade-in duration-300 space-y-3 md:space-y-5">
            
            <div className="flex justify-between items-center bg-white border border-slate-200/80 p-3.5 md:p-6 rounded-2xl shadow-sm print:hidden gap-3">
              <div>
                <h2 className="text-lg md:text-2xl font-black text-slate-900">KhetScore</h2>
                <p className="text-slate-500 font-medium mt-0.5 text-xs md:text-sm">A score from your completed KhetFlow sales. It is not a bank credit score.</p>
              </div>
              <button onClick={() => window.print()} className="bg-slate-900 text-white px-4 py-2.5 rounded-xl font-bold shadow-sm flex items-center gap-2 hover:bg-black transition-all text-xs md:text-sm">
                <Download className="w-4 h-4" /> PDF
              </button>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-4 md:p-10 relative overflow-hidden" id="khetscore-certificate">
              <div className="absolute inset-0 flex items-center justify-center opacity-[0.025] pointer-events-none">
                <Landmark className="w-64 h-64 md:w-96 md:h-96" />
              </div>

              <div className="flex justify-between items-start border-b-2 border-slate-900 pb-3 mb-4 md:mb-8 relative z-10">
                <div>
                  <h1 className="text-xl md:text-3xl font-black text-slate-900 tracking-tight uppercase">KHETFLOW</h1>
                  <p className="text-[10px] md:text-xs font-extrabold text-slate-500 tracking-widest uppercase mt-0.5">Sales Record</p>
                </div>
                <div className="text-right">
                  <p className="text-[9px] md:text-[10px] font-bold text-slate-400 uppercase">Report Date</p>
                  <p className="text-xs md:text-sm font-extrabold text-slate-900">{new Date().toLocaleDateString()}</p>
                  <p className="text-[9px] md:text-[11px] font-mono font-bold text-slate-400 mt-0.5">ID: KF-{user?.uid.substring(0,8).toUpperCase()}</p>
                </div>
              </div>

              <div className="grid grid-cols-[1fr_auto] md:grid-cols-2 gap-3 md:gap-6 mb-4 md:mb-8 relative z-10">
                <div className="space-y-2 md:space-y-4 min-w-0">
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
                  
                  <div className="inline-block md:block px-3 py-2 md:p-4 rounded-xl md:rounded-2xl border border-emerald-200 bg-emerald-50/50">
                    <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider mb-1">Sales record</p>
                    {khetScore >= INSURANCE_SCORE ? (
                      <p className="text-sm md:text-base font-black text-emerald-700 uppercase flex items-center gap-1.5"><Check className="w-4 h-4"/> <span className="hl-green">Strong</span></p>
                    ) : khetScore >= 600 ? (
                      <p className="text-sm md:text-base font-black text-amber-600 uppercase flex items-center gap-1.5"><AlertCircle className="w-4 h-4"/> Growing</p>
                    ) : (
                      <p className="text-sm md:text-base font-black text-slate-600 uppercase flex items-center gap-1.5"><Sprout className="w-4 h-4"/> Just started</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-center justify-center p-2.5 md:p-6 border border-slate-200/80 rounded-2xl bg-slate-50/60 relative self-center">
                  <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider md:absolute top-4 left-5">KhetScore</p>
                  <div className="w-28 h-28 md:w-44 md:h-44 relative mt-1 md:mt-2">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                      <circle cx="60" cy="60" r="50" stroke="#e2e8f0" strokeWidth="12" fill="none" />
                      <circle 
                        cx="60" cy="60" r="50" 
                        stroke={khetScore >= INSURANCE_SCORE ? '#059669' : khetScore >= 600 ? '#d97706' : '#e11d48'} 
                        strokeWidth="12" 
                        fill="none" 
                        strokeDasharray="314" 
                        strokeDashoffset={314 - (314 * (Math.min(900, khetScore) / 900))} 
                        strokeLinecap="round"
                        className="transition-all duration-1000 ease-out"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-2xl md:text-4xl font-black text-slate-900 tracking-tight num">{khetScore}</span>
                      <span className="text-[9px] md:text-[10px] font-extrabold text-slate-400 uppercase mt-0.5">Out of 900</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="md:mb-8 relative z-10">
                <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider border-b border-slate-200 pb-2 mb-2.5 md:mb-4">Key factors</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3">
                  <div className="px-3 py-2 md:p-4 border border-slate-200/80 rounded-xl bg-white">
                    <p className="text-[9px] md:text-[10px] font-extrabold text-slate-400 uppercase mb-1">Total Deliveries</p>
                    <p className="text-lg md:text-xl font-black text-slate-900">{completedOrders.length}</p>
                  </div>
                  <div className="px-3 py-2 md:p-4 border border-slate-200/80 rounded-xl bg-white">
                    <p className="text-[9px] md:text-[10px] font-extrabold text-slate-400 uppercase mb-1">Platform Revenue</p>
                    <p className="text-lg md:text-xl font-black text-emerald-700 truncate">₹{totalEarnings.toFixed(0)}</p>
                  </div>
                  <div className="px-3 py-2 md:p-4 border border-slate-200/80 rounded-xl bg-white">
                    <p className="text-[9px] md:text-[10px] font-extrabold text-slate-400 uppercase mb-1">Kitchen rating</p>
                    <p className="text-lg md:text-xl font-black text-emerald-700">{ratings.length ? `${(ratings.reduce((s, o) => s + o.rating, 0) / ratings.length).toFixed(1)} of 5` : 'None yet'}</p>
                  </div>
                  <div className="px-3 py-2 md:p-4 border border-slate-200/80 rounded-xl bg-white">
                    <p className="text-[9px] md:text-[10px] font-extrabold text-slate-400 uppercase mb-1">Loan target ({LOAN_SCORE})</p>
                    <p className="text-lg md:text-xl font-black text-slate-900"><span className="hl-green">{khetScore >= LOAN_SCORE ? 'Target reached' : 'Building'}</span></p>
                  </div>
                </div>
              </div>

              <div className="hidden md:flex print:flex justify-between items-end pt-5 border-t-2 border-slate-900 relative z-10">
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
                    <span className="text-[8px] md:text-[9px] font-black text-emerald-700 uppercase text-center leading-tight">KhetFlow<br/>Record</span>
                  </div>
                  <p className="text-[9px] md:text-[10px] font-extrabold text-slate-400 uppercase">Authorized by KhetFlow</p>
                </div>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-3 md:gap-6 print:hidden items-start">
              <details open={WIDE} className="fold bg-white border border-slate-200/80 p-4 md:p-6 rounded-2xl shadow-sm">
                <summary className="text-sm md:text-lg font-black flex items-center gap-2 text-slate-900">
                  <Zap className="w-4 h-4 text-amber-500" />
                  What your score can open later<ChevronDown className="turn w-4 h-4 ml-auto text-slate-400 transition-transform" />
                </summary>
                <p className="text-slate-600 font-medium text-xs leading-relaxed mt-3 mb-4">
                  Every completed sale raises your KhetScore. We plan to offer the services below with partner banks and insurers. <b>No partner is connected yet</b>, so nothing here is a loan or insurance offer.
                </p>
                <div className="space-y-2.5">
                  <div className={`p-3.5 rounded-xl border transition-colors ${khetScore >= LOAN_SCORE ? 'bg-emerald-50/40 border-emerald-200' : 'bg-slate-50 border-slate-200 opacity-70'}`}>
                    <div className="flex items-start gap-3">
                      <div className={`mt-0.5 p-1 rounded-full shrink-0 ${khetScore >= LOAN_SCORE ? 'bg-emerald-600' : 'bg-slate-300'}`}>
                        <Check className="w-3 h-3 text-white" />
                      </div>
                      <div>
                        <h4 className="font-extrabold text-xs md:text-sm text-slate-900">Small loans (planned)</h4>
                        <p className="text-[11px] font-medium text-slate-500 mt-0.5">Planned for scores of 650 and above.</p>
                      </div>
                    </div>
                  </div>
                  <div className={`p-3.5 rounded-xl border transition-colors ${khetScore >= INSURANCE_SCORE ? 'bg-emerald-50/40 border-emerald-200' : 'bg-slate-50 border-slate-200 opacity-70'}`}>
                    <div className="flex items-start gap-3">
                      <div className={`mt-0.5 p-1 rounded-full shrink-0 ${khetScore >= INSURANCE_SCORE ? 'bg-emerald-600' : 'bg-slate-300'}`}>
                        <Check className="w-3 h-3 text-white" />
                      </div>
                      <div>
                        <h4 className="font-extrabold text-xs md:text-sm text-slate-900">Crop insurance (planned)</h4>
                        <p className="text-[11px] font-medium text-slate-500 mt-0.5">Planned for scores of 750 and above.</p>
                      </div>
                    </div>
                  </div>
                </div>
              </details>

              <details open={WIDE} className="fold bg-white p-4 md:p-6 rounded-2xl border border-slate-200/80 shadow-sm">
                <summary className="text-sm md:text-lg font-black text-slate-900 flex items-center gap-2">
                  <Info className="w-4 h-4 text-blue-600" />
                  How the score is made<ChevronDown className="turn w-4 h-4 ml-auto text-slate-400 transition-transform" />
                </summary>
                <div className="space-y-2 mt-3">
                  <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200/60">
                    <span className="font-bold text-xs text-slate-700">Starting score</span>
                    <span className="font-black text-xs text-slate-900">{KHETSCORE_START} pts</span>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-emerald-50/60 rounded-xl border border-emerald-200/60">
                    <div>
                      <span className="font-extrabold text-xs text-emerald-950 block">Reliability Bonus</span>
                      <span className="text-[10px] font-medium text-emerald-700">Per completed delivery (up to 300)</span>
                    </div>
                    <span className="font-black text-xs text-emerald-700 hl-green">+25 pts</span>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-blue-50/60 rounded-xl border border-blue-200/60">
                    <div>
                      <span className="font-extrabold text-xs text-blue-950 block">Volume Bonus</span>
                      <span className="text-[10px] font-medium text-blue-700">For every ₹1,000 earned (up to 200)</span>
                    </div>
                    <span className="font-black text-xs text-blue-700">+5 pts</span>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-purple-50/60 rounded-xl border border-purple-200/60">
                    <div>
                      <span className="font-extrabold text-xs text-purple-950 block">Crop Diversity Bonus</span>
                      <span className="text-[10px] font-medium text-purple-700">Per different crop delivered (up to 100)</span>
                    </div>
                    <span className="font-black text-xs text-purple-700">+10 pts</span>
                  </div>
                </div>
              </details>
            </div>

          </div>
        )}

        {/* --- ORDERS TAB --- */}
        {view === 'orders' && (
          <OrdersPanel orders={orders} farmer={farmerData} lang={lang} notify={showNotice} onTrack={setTrackingOrder}
            onQr={(order) => { setSelectedOrderForQR(order); setSelectedListing(null); setShowQRModal(true); }}
            onReport={(id) => { setReportOrder(id); setView('support'); }} />
        )}

        {/* --- TRANSACTIONS TAB --- */}
        {view === 'transactions' && (
          <div className="animate-in fade-in duration-300">
            <div className="flex items-center gap-2.5 mb-4 bg-white border border-slate-200/80 px-4 py-3 rounded-2xl shadow-sm w-fit">
              <h2 className="text-sm md:text-xl font-black text-slate-900">{t('paymentHistory')}</h2>
              <span className="bg-amber-50 text-amber-700 border border-amber-200 text-xs px-2.5 py-0.5 rounded-full font-extrabold">{transactions.length}</span>
            </div>
            {transactions.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center shadow-sm">
                <IndianRupee className="w-12 h-12 text-amber-400 mx-auto mb-2.5" />
                <h3 className="text-base md:text-lg font-black text-slate-900 mb-1">No transactions yet</h3>
                <p className="text-slate-500 font-medium text-xs">Complete deliveries to see your payments here.</p>
              </div>
            ) : (
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-extrabold text-slate-400 uppercase">
                    <tr>
                      <th className="px-4 py-3.5 md:px-6">Transaction ID</th>
                      <th className="px-4 py-3.5 md:px-6">Date</th>
                      <th className="hidden md:table-cell px-4 py-3.5 md:px-6">Status</th>
                      <th className="px-4 py-3.5 md:px-6 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs md:text-sm">
                    {transactions.map((txn, i) => (
                      <tr key={i}>
                        <td className="px-4 py-3.5 md:px-6 font-mono font-bold text-slate-600">{txn.id}</td>
                        <td className="px-4 py-3.5 md:px-6 font-bold text-slate-700">{txn.date}</td>
                        <td className="hidden md:table-cell px-4 py-3.5 md:px-6"><span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[11px]">Completed</span></td>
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
        {view === 'transport' && <TrucksPanel place={farmerData?.location} lang={lang} />}
        {view === 'support' && user && <SupportPanel uid={user.uid} orders={orders} orderId={reportOrder} setOrderId={setReportOrder} lang={lang} notify={showNotice} />}
      </main>

      {showCameraModal && (
        <ProduceScanner lang={lang} wholeHeap={scanHeap} onClose={() => setShowCameraModal(false)} onManual={openForm} onComplete={(lots) => { setShowCameraModal(false); openLots(lots); }} />
      )}

      {/* On phones the main pages are at the bottom, where the thumb is. */}
      <nav className="phone-bar md:hidden" aria-label="Main">
        {[['listings', t('listings'), Package, 0], ['orders', t('orders'), ShoppingBag, newOrders], ['scan', tx(lang, 'scan'), ScanLine, 0], ['transactions', t('payments'), IndianRupee, 0], ['more', tx(lang, 'more'), Menu, 0]].map(([id, label, Icon, n]) => (
          <button key={id} type="button" className={id === 'scan' ? 'scan' : ''} aria-current={view === id || (id === 'more' && ['mandi', 'khetscore', 'transport', 'support'].includes(view)) ? 'page' : undefined}
            onClick={() => { if (id === 'scan') voiceActions.scan(); else if (id === 'more') setShowMore(true); else voiceActions.go(id); }}>
            <i><Icon size={id === 'scan' ? 23 : 20} aria-hidden="true" /></i><span>{label}</span>{n > 0 && <b>{n}</b>}
          </button>
        ))}
      </nav>
      {showMore && (
        <div className="phone-veil md:hidden" onMouseDown={(e) => e.target === e.currentTarget && setShowMore(false)}>
          <div className="phone-sheet" role="dialog" aria-modal="true" aria-label={tx(lang, 'more')}>
            <div className="flex justify-between items-center mb-3"><h2 className="text-lg font-black text-slate-900">{farmerData?.farmName || tx(lang, 'more')}</h2><button type="button" aria-label="Close" onClick={() => setShowMore(false)} className="w-11 h-11 grid place-items-center rounded-xl bg-slate-100 text-slate-600"><X className="w-5 h-5" /></button></div>
            {[['mandi', t('mandi'), BarChart3], ['khetscore', t('khetScore'), CreditCard], ['transport', t('transport'), Truck], ['support', tx(lang, 'support'), HelpCircle]].map(([id, label, Icon]) => <button key={id} type="button" className="item" onClick={() => { setShowMore(false); voiceActions.go(id); }}><Icon className="w-5 h-5 text-emerald-700" /> {label}</button>)}
            <button type="button" className="item" onClick={() => { setShowMore(false); setChatOpen(true); }}><Bot className="w-5 h-5 text-emerald-700" /> {tx(lang, 'askHelp')}</button>
            <button type="button" className="item out" onClick={handleLogout}><LogOut className="w-5 h-5" /> {tx(lang, 'logout')}</button>
          </div>
        </div>
      )}

      <Chatbot isOpen={chatOpen} setIsOpen={setChatOpen} />
      <FarmerVoiceAssistant lang={lang} setLang={setLang} actions={voiceActions} info={voiceInfo} />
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
