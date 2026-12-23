import { BrowserRouter, Routes, Route, useNavigate, Navigate } from 'react-router-dom';
import { useState, useEffect, useRef, useMemo, useCallback, createContext, useContext } from 'react';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, setDoc, getDoc, collection, getDocs, updateDoc, addDoc, query, where, serverTimestamp, increment, onSnapshot, orderBy, arrayUnion, runTransaction } from 'firebase/firestore';
import { auth, db } from './firebase/config';
import { Html5QrcodeScanner } from 'html5-qrcode';
import {
  geocodeLocation,
  fetchRoadRoute,
  calculateDeliveryFee,
  calculateRiderPayout,
  calculatePoolExtraPayout,
  optimizeStopSequence,
  estimateOrderLogistics,
  getQuickCoords,
  haversineKm,
  isValidCoords,
  normalizeCoords
} from '../../shared/geoRouting.js';
import { compressImageFile } from '../../shared/imageTools.js';

// Order records are limited to 1 MB in Firestore, so evidence photos are kept small.
const MAX_CARGO_PHOTOS = 4;
const EVIDENCE_PHOTO = { maxSide: 900, quality: 0.7, maxChars: 110000 };

const riderToastListeners = new Set();
const notifyRider = (message, type = 'success') => {
  riderToastListeners.forEach(fn => fn({ id: `${Date.now()}-${Math.random()}`, message, type }));
};
import { 
  Leaf, Package, ShoppingBag, Clock, LogOut, Plus, Trash2, X, Download, 
  QrCode, ChevronRight, UploadCloud, TrendingUp, MapPin, Phone, User, 
  Zap, Check, IndianRupee, CloudRain, Sun, Wind, Droplets, Calendar, Globe,
  Camera, Aperture, Wand2, ScanLine, Settings, AlertCircle, CreditCard, Landmark,
  ShieldCheck, TrendingDown, Percent, Info, Sprout, Briefcase, MessageCircle, Send, HelpCircle, Bot, MessageSquare,
  Truck, Users, ArrowRight, Timer, Search, BarChart3, Map, Navigation, CheckCircle2, MessageCircle as ChatIcon, Bell, ArrowLeft,
  Star, Thermometer, Bug, Tag, Box, Layers, Crosshair, RefreshCw
} from 'lucide-react';

// ==========================================
// 0. LANGUAGE & TRANSLATIONS
// ==========================================
const LanguageContext = createContext();

const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'hi', name: 'हिन्दी' },
  { code: 'as', name: 'অসমীয়া' },
  { code: 'pa', name: 'ਪੰਜਾਬੀ' },
  { code: 'ur', name: 'اردو' },
  { code: 'hr', name: 'हरियाणवी' }
];

const TRANSLATIONS = {
  en: {
    app_name: "KhetFlow Logistics",
    welcome: "Welcome Back",
    become_rider: "Join Logistics Fleet",
    login_subtitle: "Access your fleet dispatch & routing console",
    register_subtitle: "Register your commercial or last-mile vehicle",
    login: "Log In",
    register: "Register",
    login_console_cta: "Log In to Console",
    home_btn: "Home",
    create_account: "Create Fleet Account",
    dont_have_account: "Don't have an account?",
    already_have_account: "Already have an account?",
    full_name: "Full Name",
    phone: "Contact Phone (10-digit)",
    identifier_placeholder: "Email or 10-digit Mobile",
    password_placeholder: "Password (min 6 chars)",
    vehicle_type: "Vehicle Type",
    plate_no: "License Plate No.",
    authenticating: "Authenticating...",
    hero_title_pre: "Asset-Light Fleet Dispatch for ",
    hero_title_hl: "Bharat's Supply Chain",
    hero_desc: "Connect directly with verified farms and commercial HORECA kitchens. Execute QR-verified handoffs, pool nearby pickups via Milk Runs, and unlock assured settlements.",
    pillar_1_label: "90% Driver Share",
    pillar_1_val: "Assured Payouts",
    pillar_1_desc: "Transparent per-dispatch & shared Milk-Run earnings ledger.",
    pillar_2_label: "GIS Corridor Routing",
    pillar_2_val: "Smart Milk Runs",
    pillar_2_desc: "Automatically pool Grade B/C pickups along active transit routes.",
    pillar_3_label: "Zero-Dispute Custody",
    pillar_3_val: "SHA-256 QR Seals",
    pillar_3_desc: "8-point mobile cargo inspection & instant digital handoffs.",
    milkrun_title: "The \"Milk Run\" Advantage",
    milkrun_sub: "Pooling Spare Payload • Zero Empty Backhauls",
    milkrun_copy: "Got a half-empty tempo, van, or truck? KhetFlow's Milk Run engine pools Grade B & C farm lots along your transit corridor—filling spare payload, cutting fuel overhead, and multiplying trip earnings.",
    veh_bike: "Bike",
    veh_scooter: "Scooter",
    veh_auto: "Auto",
    veh_tempo: "Tempo",
    veh_van: "Van",
    veh_car: "Car",
    veh_truck: "Truck",
    veh_bus: "Bus",
    online: "Active",
    offline: "Offline",
    total_earnings: "TOTAL EARNINGS",
    deliveries: "DELIVERIES",
    rating: "FLEET RATING",
    logout: "Sign Out",
    report_issue: "Report Issue",
    tab_new: "Pending",
    tab_farm: "Pickup",
    tab_drop: "In Transit",
    tab_done: "Completed",
    tab_pool: "Milk Run",
    status_waiting: "AWAITING RIDER",
    status_go_farm: "PROCEED TO FARM",
    status_on_way: "IN TRANSIT",
    status_completed: "DELIVERED",
    btn_accept: "Accept Dispatch",
    btn_verify: "Verify Cargo",
    btn_finish: "Complete Delivery",
    btn_cancel: "Cancel",
    btn_submit: "Submit Request",
    quality_check: "Cargo Quality Inspection",
    confirm_delivery: "Confirm Delivery & Payment",
    upload_proof: "Upload Proof of Delivery/Payment",
    earnings_history: "Transaction Ledger",
    report_title: "Logistics Support",
    issue_type: "Incident Category",
    desc: "Incident Details",
    alert_offline: "Your status is currently set to Offline. Switch to Active to receive live dispatches.",
    no_orders: "No active dispatches in this queue.",
    fastest_growing: "Enterprise Agri-Logistics Network",
    pool_title: "Transport Pooling (Milk Run)",
    create_pool: "Create Route",
    join_pool: "Join Route",
    capacity: "Capacity",
    filled: "Utilized",
    farmers_joined: "Nodes Joined",
    route: "Transit Route",
    status_full: "AT CAPACITY",
    status_open: "ACCEPTING CARGO",
    btn_create_route: "Initialize Milk-Run Route",
    btn_add_goods: "Add Cargo",
    departure_time: "Scheduled Departure",
    btn_receive_cargo: "Execute Custody Transfer"
  },
  hi: {
    app_name: "खेतफ्लो लॉजिस्टिक्स",
    welcome: "वापसी पर स्वागत है",
    become_rider: "फ्लीट पार्टनर बनें",
    login_subtitle: "अपना डिस्पैच और रूट कंसोल खोलें",
    register_subtitle: "अपना वाणिज्यिक या डिलीवरी वाहन पंजीकृत करें",
    login: "लॉगिन",
    register: "रजिस्टर करें",
    login_console_cta: "कंसोल में लॉगिन करें",
    home_btn: "होम",
    create_account: "फ्लीट खाता बनाएं",
    dont_have_account: "खाता नहीं है?",
    already_have_account: "पहले से खाता है?",
    full_name: "पूरा नाम",
    phone: "फ़ोन नंबर (10 अंक)",
    identifier_placeholder: "ईमेल या 10 अंकों का मोबाइल",
    password_placeholder: "पासवर्ड (कम से कम 6 अक्षर)",
    vehicle_type: "वाहन का प्रकार",
    plate_no: "गाड़ी नंबर प्लेट",
    authenticating: "सत्यापन हो रहा है...",
    hero_title_pre: "भारत की कृषि सप्लाई चेन के लिए ",
    hero_title_hl: "स्मार्ट फ्लीट डिस्पैच",
    hero_desc: "सत्यापित खेतों और कमर्शियल किचन से सीधे जुड़ें। QR कोड द्वारा सुरक्षित हैंडऑफ़ करें, मिल्क रन से खाली जगह भरें और निश्चित भुगतान पाएं।",
    pillar_1_label: "90% ड्राइवर हिस्सा",
    pillar_1_val: "पक्का भुगतान",
    pillar_1_desc: "हर डिलीवरी और मिल्क-रन रूट की पारदर्शी कमाई।",
    pillar_2_label: "स्मार्ट रूट मैप",
    pillar_2_val: "मिल्क रन पूलिंग",
    pillar_2_desc: "रास्ते में पड़ने वाले खेतों से ग्रेड B/C उपज अपने आप जोड़ें।",
    pillar_3_label: "सुरक्षित हैंडओवर",
    pillar_3_val: "SHA-256 QR सील",
    pillar_3_desc: "8-बिंदु गुणवत्ता जांच और तुरंत डिजिटल सत्यापन।",
    milkrun_title: "'मिल्क रन' का फायदा",
    milkrun_sub: "अतिरिक्त लोड भरें • खाली वापसी बंद",
    milkrun_copy: "क्या आपका ट्रक, वैन या टेम्पो आधा खाली है? खेतफ्लो का स्मार्ट मिल्क-रन सिस्टम रास्ते के खेतों से ग्रेड B/C माल जोड़कर ईंधन बचाता है और प्रति ट्रिप कमाई बढ़ाता है।",
    veh_bike: "बाइक (Bike)",
    veh_scooter: "स्कूटर (Scooter)",
    veh_auto: "ऑटो (Auto)",
    veh_tempo: "टेम्पो (Tempo)",
    veh_van: "वैन (Van)",
    veh_car: "कार (Car)",
    veh_truck: "ट्रक (Truck)",
    veh_bus: "बस (Bus)",
    online: "सक्रिय",
    offline: "ऑफलाइन",
    total_earnings: "कुल कमाई",
    deliveries: "डिलीवरी",
    rating: "फ्लीट रेटिंग",
    logout: "लॉगआउट",
    report_issue: "समस्या बताएं",
    tab_new: "नए ऑर्डर",
    tab_farm: "पिकअप",
    tab_drop: "रास्ते में",
    tab_done: "पूर्ण",
    tab_pool: "मिल्क रन",
    status_waiting: "राइडर का इंतज़ार",
    status_go_farm: "फार्म पर जाएं",
    status_on_way: "रास्ते में है",
    status_completed: "डिलीवर हुआ",
    btn_accept: "स्वीकार करें",
    btn_verify: "सत्यापित करें",
    btn_finish: "डिलीवरी पूरी करें",
    btn_cancel: "रद्द करें",
    btn_submit: "जमा करें",
    quality_check: "माल गुणवत्ता जांच",
    confirm_delivery: "डिलीवरी और भुगतान पुष्टि",
    upload_proof: "भुगतान/डिलीवरी फोटो अपलोड करें",
    earnings_history: "लेन-देन इतिहास",
    report_title: "लॉजिस्टिक्स सहायता",
    issue_type: "समस्या श्रेणी",
    desc: "समस्या का विवरण",
    alert_offline: "आप अभी ऑफलाइन हैं। लाइव ऑर्डर पाने के लिए सक्रिय (Active) पर स्विच करें।",
    no_orders: "इस कतार में कोई सक्रिय ऑर्डर नहीं है।",
    fastest_growing: "एग्री-लॉजिस्टिक्स डिलीवरी नेटवर्क",
    pool_title: "परिवहन पूलिंग (मिल्क रन)",
    create_pool: "रूट बनाएं",
    join_pool: "रूट में जुड़ें",
    capacity: "क्षमता",
    filled: "भरा हुआ",
    farmers_joined: "जुड़े नोड्स",
    route: "ट्रांज़िट रूट",
    status_full: "पूर्ण क्षमता",
    status_open: "लोड उपलब्ध",
    btn_create_route: "मिल्क-रन रूट शुरू करें",
    btn_add_goods: "सामान जोड़ें",
    departure_time: "प्रस्थान समय",
    btn_receive_cargo: "कस्टडी ट्रांसफर करें"
  },
  as: {
    app_name: "KhetFlow লজিষ্টিকছ",
    welcome: "স্বাগতম",
    become_rider: "ডেলিভাৰী পাৰ্টনাৰ হওক",
    login_subtitle: "ডিচপেচ আৰু ৰুট কনচোলত প্ৰৱেশ কৰক",
    register_subtitle: "আপোনাৰ বাহন পঞ্জীয়ন কৰক",
    login: "লগ ইন",
    register: "পঞ্জীয়ন",
    login_console_cta: "কনচোলত লগ ইন কৰক",
    home_btn: "হোম",
    create_account: "একাউণ্ট সৃষ্টি কৰক",
    dont_have_account: "একাউণ্ট নাই নেকি?",
    already_have_account: "ইতিমধ্যে একাউণ্ট আছে?",
    full_name: "সম্পূৰ্ণ নাম",
    phone: "ম’বাইল নম্বৰ",
    identifier_placeholder: "ইমেইল বা ১০ অংকৰ ফোন",
    password_placeholder: "পাছৱৰ্ড (ন্যূনতম ৬ আখৰ)",
    vehicle_type: "বাহনৰ প্ৰকাৰ",
    plate_no: "গাড়ী নম্বৰ প্লেট",
    authenticating: "সত্যাপন হৈ আছে...",
    hero_title_pre: "ভাৰতৰ কৃষি যোগান শৃংখলাৰ বাবে ",
    hero_title_hl: "স্মাৰ্ট ফ্লীট ডিচপেচ",
    hero_desc: "খেতিপথাৰ আৰু বাণিজ্যিক হোটেল-ৰেস্তোৰাঁৰ সৈতে পোনপটীয়াকৈ সংযুক্ত হওক। QR দ্বাৰা সুৰক্ষিত কাস্টডি আৰু মিল্ক-ৰান উপাৰ্জন পাওক।",
    pillar_1_label: "৯০% ড্ৰাইভাৰ অংশ",
    pillar_1_val: "নিশ্চিত পেমেন্ট",
    pillar_1_desc: "প্ৰতিটো ট্ৰিপ আৰু মিল্ক-ৰান উপাৰ্জনৰ স্বচ্ছ হিচাপ।",
    pillar_2_label: "GIS ৰুট মেপ",
    pillar_2_val: "স্মাৰ্ট মিল্ক-ৰান",
    pillar_2_desc: "যাত্ৰাপথত থকা খেতিৰ পৰা গ্ৰেড B/C সামগ্ৰী একত্ৰিত কৰক।",
    pillar_3_label: "সুৰক্ষিত কাস্টডি",
    pillar_3_val: "SHA-256 QR ছীল",
    pillar_3_desc: "৮-বিন্দু গুণগত মান পৰীক্ষা আৰু ডিজিটেল হেণ্ডঅ’ভাৰ।",
    milkrun_title: "'মিল্ক-ৰান'ৰ সুবিধা",
    milkrun_sub: "খালী গাড়ী পূৰাওক • অতিৰিক্ত আয় কৰক",
    milkrun_copy: "আপোনাৰ টেম্পো বা ট্ৰাক আধা খালী নেকি? পথৰ কাষৰ খেতিয়কৰ সামগ্ৰী সংগ্ৰহ কৰি ইন্ধন বচাওক আৰু অধিক লাভ অৰ্জন কৰক।",
    veh_bike: "বাইক (Bike)",
    veh_scooter: "স্কুটাৰ (Scooter)",
    veh_auto: "অ’টো (Auto)",
    veh_tempo: "টেম্পো (Tempo)",
    veh_van: "ভান (Van)",
    veh_car: "গাড়ী (Car)",
    veh_truck: "ট্ৰাক (Truck)",
    veh_bus: "বাছ (Bus)",
    online: "সক্ৰিয়",
    offline: "অফলাইন",
    total_earnings: "মুঠ উপাৰ্জন",
    deliveries: "ডেলিভাৰী",
    rating: "ৰেটিং",
    logout: "লগ আউট",
    report_issue: "সমস্যা জনাওক",
    tab_new: "নতুন",
    tab_farm: "পিকআপ",
    tab_drop: "যাত্ৰাত",
    tab_done: "সম্পূৰ্ণ",
    tab_pool: "মিল্ক ৰান",
    status_waiting: "ৰাইডাৰৰ বাবে অপেক্ষা",
    status_go_farm: "খেতিলৈ যাওক",
    status_on_way: "পথত আছে",
    status_completed: "ডেলিভাৰী সম্পূৰ্ণ",
    btn_accept: "গ্ৰহণ কৰক",
    btn_verify: "সত্যাপন কৰক",
    btn_finish: "ডেলিভাৰী সম্পূৰ্ণ কৰক",
    btn_cancel: "বাতিল",
    btn_submit: "দাখিল কৰক",
    quality_check: "সামগ্ৰী গুণগত পৰীক্ষা",
    confirm_delivery: "ডেলিভাৰী নিশ্চিত কৰক",
    upload_proof: "পেমেন্ট ফটো আপলোড কৰক",
    earnings_history: "লেনদেনৰ হিচাপ",
    report_title: "লজিষ্টিকছ সহায়",
    issue_type: "সমস্যাৰ ধৰণ",
    desc: "বিৱৰণ",
    alert_offline: "আপুনি বৰ্তমান অফলাইন আছে। অৰ্ডাৰ পাবলৈ অনলাইন হওক।",
    no_orders: "কোনো সক্ৰিয় অৰ্ডাৰ নাই।",
    fastest_growing: "ভাৰতীয় কৃষি-পৰিবহণ নেটৱৰ্ক",
    pool_title: "পৰিবহণ পূলিং (মিল্ক ৰান)",
    create_pool: "ৰুট বনাওক",
    join_pool: "যোগদান কৰক",
    capacity: "ক্ষমতা",
    filled: "ভৰ্তি",
    farmers_joined: "সংযুক্ত",
    route: "পথ",
    status_full: "পূৰ্ণ",
    status_open: "খোলা আছে",
    btn_create_route: "ৰুট আৰম্ভ কৰক",
    btn_add_goods: "বস্তু যোগ কৰক",
    departure_time: "প্ৰস্থানৰ সময়",
    btn_receive_cargo: "কাস্টডি গ্ৰহণ কৰক"
  },
  pa: {
    app_name: "ਖੇਤਫਲੋ ਲੌਜਿਸਟਿਕਸ",
    welcome: "ਜੀ ਆਇਆਂ ਨੂੰ",
    become_rider: "ਫਲੀਟ ਪਾਰਟਨਰ ਬਣੋ",
    login_subtitle: "ਡਿਸਪੈਚ ਅਤੇ ਰੂਟ ਕੰਸੋਲ ਖੋਲ੍ਹੋ",
    register_subtitle: "ਆਪਣਾ ਵਾਹਨ ਰਜਿਸਟਰ ਕਰੋ",
    login: "ਲੌਗਇਨ",
    register: "ਰਜਿਸਟਰ",
    login_console_cta: "ਕੰਸੋਲ ਵਿੱਚ ਲੌਗਇਨ ਕਰੋ",
    home_btn: "ਹੋਮ",
    create_account: "ਫਲੀਟ ਖਾਤਾ ਬਣਾਓ",
    dont_have_account: "ਖਾਤਾ ਨਹੀਂ ਹੈ?",
    already_have_account: "ਪਹਿਲਾਂ ਹੀ ਖਾਤਾ ਹੈ?",
    full_name: "ਪੂਰਾ ਨਾਮ",
    phone: "ਮੋਬਾਈਲ ਨੰਬਰ",
    identifier_placeholder: "ਈਮੇਲ ਜਾਂ 10-ਅੰਕੀ ਮੋਬਾਈਲ",
    password_placeholder: "ਪਾਸਵਰਡ (ਘੱਟੋ-ਘੱਟ 6 ਅੱਖਰ)",
    vehicle_type: "ਵਾਹਨ ਦੀ ਕਿਸਮ",
    plate_no: "ਨੰਬਰ ਪਲੇਟ",
    authenticating: "ਤਸਦੀਕ ਹੋ ਰਹੀ ਹੈ...",
    hero_title_pre: "ਭਾਰਤ ਦੀ ਸਪਲਾਈ ਚੇਨ ਲਈ ",
    hero_title_hl: "ਸਮਾਰਟ ਫਲੀਟ ਡਿਸਪੈਚ",
    hero_desc: "ਖੇਤਾਂ ਅਤੇ ਵਪਾਰਕ ਰਸੋਈਆਂ ਨਾਲ ਸਿੱਧੇ ਜੁੜੋ। QR ਤਸਦੀਕ, ਮਿਲਕ-ਰਨ ਪੂਲਿੰਗ ਅਤੇ ਪੱਕੀ ਕਮਾਈ ਪ੍ਰਾਪਤ ਕਰੋ।",
    pillar_1_label: "90% ਡਰਾਈਵਰ ਹਿੱਸਾ",
    pillar_1_val: "ਪੱਕੀ ਅਦਾਇਗੀ",
    pillar_1_desc: "ਹਰ ਡਿਲੀਵਰੀ ਅਤੇ ਮਿਲਕ-ਰਨ ਦੀ ਪਾਰਦਰਸ਼ੀ ਕਮਾਈ।",
    pillar_2_label: "GIS ਰੂਟਿੰਗ",
    pillar_2_val: "ਸਮਾਰਟ ਮਿਲਕ-ਰਨ",
    pillar_2_desc: "ਰੂਟ ਦੇ ਨਾਲ ਲੱਗਦੇ ਖੇਤਾਂ ਤੋਂ ਮਾਲ ਇਕੱਠਾ ਕਰੋ।",
    pillar_3_label: "ਸੁਰੱਖਿਅਤ ਹੈਂਡਆਫ",
    pillar_3_val: "SHA-256 QR ਸੀਲ",
    pillar_3_desc: "8-ਪੁਆਇੰਟ ਜਾਂਚ ਅਤੇ ਤੁਰੰਤ ਡਿਜੀਟਲ ਸਪੁਰਦਗੀ।",
    milkrun_title: "ਮਿਲਕ-ਰਨ ਦਾ ਫਾਇਦਾ",
    milkrun_sub: "ਖਾਲੀ ਸਮਰੱਥਾ ਭਰੋ • ਵੱਧ ਕਮਾਓ",
    milkrun_copy: "ਕੀ ਤੁਹਾਡਾ ਟੈਂਪੋ ਜਾਂ ਟਰੱਕ ਅੱਧਾ ਖਾਲੀ ਹੈ? ਖੇਤਫਲੋ ਮਿਲਕ-ਰਨ ਰਾਹੀਂ ਰਸਤੇ ਦੇ ਖੇਤਾਂ ਤੋਂ ਮਾਲ ਜੋੜੋ ਅਤੇ ਈਂਧਣ ਬਚਾਓ।",
    veh_bike: "ਬਾਈਕ (Bike)",
    veh_scooter: "ਸਕੂਟਰ (Scooter)",
    veh_auto: "ਆਟੋ (Auto)",
    veh_tempo: "ਟੈਂਪੋ (Tempo)",
    veh_van: "ਵੈਨ (Van)",
    veh_car: "ਕਾਰ (Car)",
    veh_truck: "ਟਰੱਕ (Truck)",
    veh_bus: "ਬੱਸ (Bus)",
    online: "ਸਰਗਰਮ",
    offline: "ਆਫਲਾਈਨ",
    total_earnings: "ਕੁੱਲ ਕਮਾਈ",
    deliveries: "ਡਿਲੀਵਰੀ",
    rating: "ਰੇਟਿੰਗ",
    logout: "ਲੌਗਆਉਟ",
    report_issue: "ਸਮੱਸਿਆ ਦੱਸੋ",
    tab_new: "ਨਵੇਂ",
    tab_farm: "ਪਿਕਅੱਪ",
    tab_drop: "ਰਸਤੇ ਵਿੱਚ",
    tab_done: "ਮੁਕੰਮਲ",
    tab_pool: "ਮਿਲਕ ਰਨ",
    status_waiting: "ਉਡੀਕ ਵਿੱਚ",
    status_go_farm: "ਖੇਤ ਵੱਲ ਜਾਓ",
    status_on_way: "ਰਸਤੇ ਵਿੱਚ",
    status_completed: "ਡਿਲੀਵਰ ਹੋਇਆ",
    btn_accept: "ਸਵੀਕਾਰ ਕਰੋ",
    btn_verify: "ਤਸਦੀਕ ਕਰੋ",
    btn_finish: "ਡਿਲੀਵਰੀ ਪੂਰੀ ਕਰੋ",
    btn_cancel: "ਰੱਦ ਕਰੋ",
    btn_submit: "ਜਮ੍ਹਾਂ ਕਰੋ",
    quality_check: "ਗੁਣਵੱਤਾ ਜਾਂਚ",
    confirm_delivery: "ਡਿਲੀਵਰੀ ਪੁਸ਼ਟੀ",
    upload_proof: "ਭੁਗਤਾਨ ਸਬੂਤ ਅਪਲੋਡ ਕਰੋ",
    earnings_history: "ਕਮਾਈ ਦਾ ਵੇਰਵਾ",
    report_title: "ਲੌਜਿਸਟਿਕਸ ਸਹਾਇਤਾ",
    issue_type: "ਸਮੱਸਿਆ ਦੀ ਕਿਸਮ",
    desc: "ਵੇਰਵਾ",
    alert_offline: "ਤੁਸੀਂ ਆਫਲਾਈਨ ਹੋ। ਆਰਡਰ ਲੈਣ ਲਈ ਸਰਗਰਮ ਹੋਵੋ।",
    no_orders: "ਇਸ ਕਤਾਰ ਵਿੱਚ ਕੋਈ ਆਰਡਰ ਨਹੀਂ ਹੈ।",
    fastest_growing: "ਐਗਰੀ-ਲੌਜਿਸਟਿਕਸ ਨੈੱਟਵਰਕ",
    pool_title: "ਟਰਾਂਸਪੋਰਟ ਪੂਲਿੰਗ (ਮਿਲਕ ਰਨ)",
    create_pool: "ਰੂਟ ਬਣਾਓ",
    join_pool: "ਸ਼ਾਮਲ ਹੋਵੋ",
    capacity: "ਸਮਰੱਥਾ",
    filled: "ਭਰਿਆ",
    farmers_joined: "ਜੁੜੇ ਹੋਏ",
    route: "ਰੂਟ",
    status_full: "ਭਰਪੂਰ",
    status_open: "ਖੁੱਲ੍ਹਾ",
    btn_create_route: "ਰੂਟ ਸ਼ੁਰੂ ਕਰੋ",
    btn_add_goods: "ਮਾਲ ਜੋੜੋ",
    departure_time: "ਰਵਾਨਗੀ ਦਾ ਸਮਾਂ",
    btn_receive_cargo: "ਕਸਟਡੀ ਟ੍ਰਾਂਸਫਰ ਕਰੋ"
  },
  ur: {
    app_name: "کھیت فلو لاجسٹکس",
    welcome: "خوش آمدید",
    become_rider: "فلیٹ پارٹنر بنیں",
    login_subtitle: "اپنے ڈسپیچ اور روٹ کنسول تک رسائی حاصل کریں",
    register_subtitle: "اپنی کمرشل یا ڈلیوری گاڑی رجسٹر کریں",
    login: "لاگ ان",
    register: "رجسٹر",
    login_console_cta: "کنسول میں لاگ ان کریں",
    home_btn: "ہوم",
    create_account: "فلیٹ اکاؤنٹ بنائیں",
    dont_have_account: "اکاؤنٹ نہیں ہے؟",
    already_have_account: "پہلے سے اکاؤنٹ ہے؟",
    full_name: "پورا نام",
    phone: "فون نمبر (10 ہندسے)",
    identifier_placeholder: "ای میل یا 10 ہندسوں کا نمبر",
    password_placeholder: "پاس ورڈ (کم از کم 6 حروف)",
    vehicle_type: "گاڑی کی قسم",
    plate_no: "نمبر پلیٹ",
    authenticating: "تصدیق ہو رہی ہے...",
    hero_title_pre: "بھارت کی زرعی سپلائی چین کے لیے ",
    hero_title_hl: "اسمارٹ فلیٹ ڈسپیچ",
    hero_desc: "تصدیق شدہ کھیتوں اور کمرشل کچن سے براہ راست جڑیں۔ محفوظ QR ہینڈ آف کریں اور یقینی ادائیگی پائیں۔",
    pillar_1_label: "90% ڈرائیور حصہ",
    pillar_1_val: "یقینی ادائیگیاں",
    pillar_1_desc: "ہر ڈلیوری اور ملک رن کا شفاف ریکارڈ۔",
    pillar_2_label: "اسمارٹ روٹنگ",
    pillar_2_val: "ملک رن پولنگ",
    pillar_2_desc: "راستے کے کھیتوں سے پیداوار خودکار شامل کریں۔",
    pillar_3_label: "محفوظ منتقلی",
    pillar_3_val: "SHA-256 QR سیل",
    pillar_3_desc: "8 نکاتی کوالٹی چیک اور فوری ڈیجیٹل تصدیق۔",
    milkrun_title: "ملک رن کا فائدہ",
    milkrun_sub: "خالی جگہ بھریں • منافع بڑھائیں",
    milkrun_copy: "کیا آپ کا ٹرک یا ٹیمپو آدھا خالی ہے؟ کھیت فلو کے ذریعے راستے کے کھیتوں کا سامان شامل کر کے کمائی بڑھائیں۔",
    veh_bike: "بائیک (Bike)",
    veh_scooter: "اسکوٹر (Scooter)",
    veh_auto: "آٹو (Auto)",
    veh_tempo: "ٹیمپو (Tempo)",
    veh_van: "وین (Van)",
    veh_car: "کار (Car)",
    veh_truck: "ٹرک (Truck)",
    veh_bus: "بس (Bus)",
    online: "فعال",
    offline: "آف لائن",
    total_earnings: "کل کمائی",
    deliveries: "ڈلیوریز",
    rating: "فلیٹ ریٹنگ",
    logout: "لاگ آؤٹ",
    report_issue: "مسئلہ رپورٹ کریں",
    tab_new: "نئے",
    tab_farm: "پک اپ",
    tab_drop: "راستے میں",
    tab_done: "مکمل",
    tab_pool: "ملک رن",
    status_waiting: "منتظر",
    status_go_farm: "کھیت جائیں",
    status_on_way: "راستے میں",
    status_completed: "مکمل",
    btn_accept: "قبول کریں",
    btn_verify: "تصدیق کریں",
    btn_finish: "ڈلیوری مکمل کریں",
    btn_cancel: "منسوخ",
    btn_submit: "جمع کروائیں",
    quality_check: "کوالٹی چیک",
    confirm_delivery: "ڈلیوری اور ادائیگی کی تصدیق",
    upload_proof: "ادائیگی کا ثبوت اپ لوڈ کریں",
    earnings_history: "کمائی کا ریکارڈ",
    report_title: "لاجسٹکس سپورٹ",
    issue_type: "مسئلے کی قسم",
    desc: "تفصیلات",
    alert_offline: "آپ آف لائن ہیں۔ آرڈرز کے لیے آن لائن ہوں۔",
    no_orders: "کوئی فعال آرڈر موجود نہیں ہے۔",
    fastest_growing: "انٹرپرائز ایگری لاجسٹکس نیٹ ورک",
    pool_title: "ٹرانسپورٹ پولنگ (ملک رن)",
    create_pool: "روٹ بنائیں",
    join_pool: "شامل ہوں",
    capacity: "گنجائش",
    filled: "بھرا ہوا",
    farmers_joined: "شامل",
    route: "راستہ",
    status_full: "مکمل",
    status_open: "کھلا",
    btn_create_route: "روٹ شروع کریں",
    btn_add_goods: "سامان شامل کریں",
    departure_time: "روانگی کا وقت",
    btn_receive_cargo: "حوالگی مکمل کریں"
  },
  hr: {
    app_name: "खेतफ्लो लॉजिस्टिक्स",
    welcome: "राम राम जी",
    become_rider: "फ्लीट पार्टनर बणो",
    login_subtitle: "अपणा ऑर्डर और रूट कंसोल खोलो",
    register_subtitle: "अपणी गाड़ी या टेम्पो दर्ज करो",
    login: "लॉगिन",
    register: "रजिस्टर",
    login_console_cta: "कंसोल में जाओ",
    home_btn: "होम",
    create_account: "खाता बणाओ",
    dont_have_account: "खाता कोनी के?",
    already_have_account: "पहलां ई खाता सै?",
    full_name: "पूरा नाम",
    phone: "मोबाइल नंबर (10 अंक)",
    identifier_placeholder: "ईमेल या 10 अंक का नंबर",
    password_placeholder: "पासवर्ड (कम से कम 6 अक्षर)",
    vehicle_type: "गाड़ी किस्म",
    plate_no: "गाड़ी नंबर",
    authenticating: "जांच चाल रई सै...",
    hero_title_pre: "भारत की मंडी सप्लाई खातिर ",
    hero_title_hl: "स्मार्ट गाड़ी डिस्पैच",
    hero_desc: "सीधा खेतां अर बड़े होटलां तै जुड़ो। QR तै पक्की जांच करो, मिल्क-रन में खाली जगह भरो अर सीधा पक्का मुनाफा कमाओ।",
    pillar_1_label: "90% ड्राइवर हिस्सा",
    pillar_1_val: "पक्की कमाई",
    pillar_1_desc: "हर चक्कर अर मिल्क-रन का साफ हिसाब।",
    pillar_2_label: "स्मार्ट नक्शा",
    pillar_2_val: "मिल्क रन",
    pillar_2_desc: "रास्ते के खेतां का माल एक साथ लोड करो।",
    pillar_3_label: "पक्की जांच",
    pillar_3_val: "SHA-256 QR सील",
    pillar_3_desc: "8 तरह की जांच अर तुरंत डिजिटल हिसाब।",
    milkrun_title: "मिल्क-रन का फायदा",
    milkrun_sub: "खाली गाड़ी भरो • फालतू कमाओ",
    milkrun_copy: "जे थारा टेम्पो या ट्रक आधा खाली सै, तो रास्ते के खेतां तै फसल लोड करो अर तेल बचा के डबल कमाई करो।",
    veh_bike: "बाइक (Bike)",
    veh_scooter: "स्कूटर (Scooter)",
    veh_auto: "ऑटो (Auto)",
    veh_tempo: "टेम्पो (Tempo)",
    veh_van: "वैन (Van)",
    veh_car: "कार (Car)",
    veh_truck: "ट्रक (Truck)",
    veh_bus: "बस (Bus)",
    online: "चालू",
    offline: "बंद",
    total_earnings: "कुल कमाई",
    deliveries: "चक्कर",
    rating: "रेटिंग",
    logout: "बाहर निकलो",
    report_issue: "दिक्कत बताओ",
    tab_new: "नए ऑर्डर",
    tab_farm: "खेत जाओ",
    tab_drop: "रास्ते में",
    tab_done: "पूरे होये",
    tab_pool: "मिल्क रन",
    status_waiting: "गाड़ी का इंतज़ार",
    status_go_farm: "खेत पै चलो",
    status_on_way: "रास्ते में सै",
    status_completed: "पहुंच गया",
    btn_accept: "मंजूर करो",
    btn_verify: "माल जांचो",
    btn_finish: "काम पूरा करो",
    btn_cancel: "रद्द करो",
    btn_submit: "भेजो",
    quality_check: "माल की जांच",
    confirm_delivery: "डिलीवरी पक्की करो",
    upload_proof: "पैसे की फोटो लगाओ",
    earnings_history: "कमाई का खाता",
    report_title: "मदद केंद्र",
    issue_type: "दिक्कत किस्म",
    desc: "पूरी बात लिखो",
    alert_offline: "थाम अभी बंद (Offline) हो। नए ऑर्डर खातिर चालू करो।",
    no_orders: "इब कोई ऑर्डर कोनी।",
    fastest_growing: "किसान-व्यापारी डिलीवरी नेटवर्क",
    pool_title: "गाड़ी साझा (मिल्क रन)",
    create_pool: "रूट बणाओ",
    join_pool: "साथ जुड़ो",
    capacity: "वजन जगह",
    filled: "भरा",
    farmers_joined: "साथी जुड़े",
    route: "रास्ता",
    status_full: "फुल होग्या",
    status_open: "जगह खाली सै",
    btn_create_route: "नया रूट बणाओ",
    btn_add_goods: "माल जोड़ो",
    departure_time: "चलने का टेम",
    btn_receive_cargo: "माल संभालो"
  }
};

// Free, reliable, zero-API-key OpenStreetMap tile loader
const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

const loadLeafletAssets = (onReady) => {
  if (window.L) {
    onReady();
    return;
  }
  if (!document.getElementById('leaflet-css-cdn')) {
    const link = document.createElement('link');
    link.id = 'leaflet-css-cdn';
    link.rel = 'stylesheet';
    link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    document.head.appendChild(link);
  }
  const existingScript = document.getElementById('leaflet-js-cdn');
  if (existingScript) {
    existingScript.addEventListener('load', onReady);
  } else {
    const script = document.createElement('script');
    script.id = 'leaflet-js-cdn';
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.onload = onReady;
    document.head.appendChild(script);
  }
};

// Real coordinate & distance metric helper (falls back to corridor geodesic when pool lacks saved OSRM km)
const getPoolMetrics = (pool, joinersCount = null) => {
  const stops = Math.max(2, (joinersCount ?? (pool.farmerCount || 0)) + 2);
  let distanceKm = Number(pool.distanceKm) || 0;
  if (distanceKm <= 0) {
    const origin = isValidCoords(pool.originCoords) ? normalizeCoords(pool.originCoords) : getQuickCoords(pool.origin);
    const dest = isValidCoords(pool.destCoords) ? normalizeCoords(pool.destCoords) : getQuickCoords(pool.destination);
    distanceKm = Number(Math.max(1.8, haversineKm(origin, dest) * 1.32).toFixed(1));
  }
  const durationMin = Number(pool.durationMin) > 0 ? Number(pool.durationMin) : Math.max(6, Math.round((distanceKm / 26) * 60));
  const estExtra = Number(pool.estExtra) > 0
    ? Number(pool.estExtra)
    : calculatePoolExtraPayout(distanceKm, pool.filledCapacity || 0, joinersCount ?? (pool.farmerCount || 0));
  return { stops, distanceKm, durationMin, estExtra };
};

const getQuickOrderLogistics = (order) => {
  const farmAddress = order.farmAddress || order.items?.[0]?.farmLocation || 'Azara, Kamrup, Assam';
  const deliveryAddress = order.deliveryAddress || 'Guwahati Commercial Market, Assam';
  const weightKg = Number(order.totalItems)
    || (order.items || []).reduce((sum, item) => sum + (Number(item.cartQuantity) || Number(item.quantity) || 1), 0)
    || 10;
  const originCoords = isValidCoords(order.farmCoords) ? normalizeCoords(order.farmCoords) : getQuickCoords(farmAddress);
  const destCoords = isValidCoords(order.destCoords) ? normalizeCoords(order.destCoords) : getQuickCoords(deliveryAddress);
  const quickKm = Number(order.distanceKm) > 0
    ? Number(order.distanceKm)
    : Number(Math.max(1.8, haversineKm(originCoords, destCoords) * 1.32).toFixed(1));
  const durationMin = Number(order.estimatedMinutes) > 0
    ? Number(order.estimatedMinutes)
    : Math.max(6, Math.round((quickKm / 26) * 60));
  const hasDistanceFee = Number(order.distanceKm) > 0 && Number(order.deliveryFee) > 0;
  const isSettled = order.status === 'delivered' && Number(order.deliveryFee) > 0;
  const deliveryFee = (hasDistanceFee || isSettled)
    ? Number(order.deliveryFee)
    : calculateDeliveryFee(quickKm, weightKg);

  return {
    originCoords,
    destCoords,
    geometry: [originCoords, destCoords],
    distanceKm: quickKm,
    durationMin,
    deliveryFee,
    riderPayout: calculateRiderPayout(deliveryFee),
    weightKg
  };
};

// ==========================================
// 1. CORPORATE DESIGN SYSTEM & MOBILE CSS
// ==========================================
function AnimatedBackground() {
  return (
    <>
      <div style={{
        position: 'fixed',
        inset: 0,
        background: 'radial-gradient(circle at 12% 8%, rgba(15, 118, 110, 0.06) 0%, transparent 40%), radial-gradient(circle at 88% 18%, rgba(22, 163, 74, 0.05) 0%, transparent 38%), #F4F7FA',
        zIndex: -1
      }}></div>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');

        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes pulseRing {
          0% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.45); }
          70% { box-shadow: 0 0 0 10px rgba(16, 185, 129, 0); }
          100% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0); }
        }

        ::-webkit-scrollbar { width: 6px; height: 6px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: #CBD5E1; border-radius: 10px; }
        ::-webkit-scrollbar-thumb:hover { background: #94A3B8; }

        * { box-sizing: border-box; }
        body {
          font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
          color: #0F172A;
          margin: 0;
          padding: 0;
          -webkit-font-smoothing: antialiased;
          background: #F4F7FA;
        }

        /* Subtle corporate map styling on OpenStreetMap tiles */
        .corporate-map .leaflet-tile-pane {
          filter: saturate(0.82) contrast(1.03) brightness(1.01);
        }
        .leaflet-control-attribution {
          font-size: 10px !important;
          background: rgba(255,255,255,0.85) !important;
          backdrop-filter: blur(4px);
          border-top-left-radius: 6px;
        }

        .tab-btn {
          position: relative;
          padding: 0.9rem 1.25rem;
          font-weight: 600;
          color: #64748B;
          border-bottom: 2px solid transparent;
          transition: all 0.2s ease;
          cursor: pointer;
          font-size: 0.9rem;
          user-select: none;
        }
        .tab-btn.active {
          color: #0F766E;
          border-bottom: 2px solid #0F766E;
          font-weight: 700;
          background: rgba(15, 118, 110, 0.03);
        }
        .tab-btn:hover:not(.active) {
          color: #0F172A;
          background: #F8FAFC;
        }

        .dashboard-card {
          background: #FFFFFF;
          border: 1px solid #E2E8F0;
          border-radius: 16px;
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 12px rgba(15, 23, 42, 0.03);
          transition: box-shadow 0.2s ease, transform 0.2s ease, border-color 0.2s ease;
        }
        .dashboard-card:hover {
          box-shadow: 0 6px 20px rgba(15, 23, 42, 0.07);
          border-color: #CBD5E1;
        }

        .stat-card-interactive {
          cursor: pointer;
        }
        .stat-card-interactive:hover {
          transform: translateY(-2px);
        }

        .form-input {
          width: 100%;
          padding: 0.78rem 1rem;
          border-radius: 10px;
          border: 1px solid #CBD5E1;
          background: #FFFFFF;
          color: #0F172A;
          font-size: 0.92rem;
          font-weight: 500;
          outline: none;
          transition: all 0.2s ease;
          box-sizing: border-box;
        }
        .form-input::placeholder { color: #94A3B8; font-weight: 400; }
        .form-input:focus {
          border-color: #0F766E;
          box-shadow: 0 0 0 3px rgba(15, 118, 110, 0.14);
        }

        .btn-primary {
          background: linear-gradient(135deg, #0F766E 0%, #15803D 100%);
          color: #FFFFFF;
          padding: 0.75rem 1.4rem;
          border-radius: 10px;
          border: none;
          font-weight: 600;
          font-size: 0.9rem;
          letter-spacing: -0.01em;
          cursor: pointer;
          transition: all 0.2s ease;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 0.5rem;
          box-shadow: 0 2px 6px rgba(15, 118, 110, 0.24);
        }
        .btn-primary:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 6px 14px rgba(15, 118, 110, 0.3);
          filter: brightness(1.04);
        }
        .btn-primary:active:not(:disabled) { transform: translateY(0); }
        .btn-primary:disabled {
          background: #94A3B8;
          box-shadow: none;
          cursor: not-allowed;
        }

        .btn-secondary {
          background: #FFFFFF;
          color: #1E293B;
          padding: 0.75rem 1.4rem;
          border-radius: 10px;
          border: 1px solid #CBD5E1;
          font-weight: 600;
          font-size: 0.9rem;
          cursor: pointer;
          transition: all 0.2s ease;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 0.5rem;
        }
        .btn-secondary:hover:not(:disabled) {
          background: #F8FAFC;
          border-color: #94A3B8;
          color: #0F172A;
        }
        .btn-secondary:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .corp-pill {
          display: inline-flex;
          align-items: center;
          gap: 0.35rem;
          padding: 0.28rem 0.7rem;
          border-radius: 999px;
          font-size: 0.72rem;
          font-weight: 700;
          letter-spacing: 0.04em;
          text-transform: uppercase;
        }

        .dashboard-layout-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 1.5rem;
        }
        .kpi-grid {
          display: grid;
          grid-template-columns: 1.45fr 1fr 1fr;
          gap: 1rem;
        }

        /* --- RESPONSIVE MOBILE OPTIMIZATIONS --- */
        @media (max-width: 768px) {
          .responsive-pad { padding: 0.9rem !important; }
          .dashboard-card { border-radius: 14px !important; }
          .kpi-grid { grid-template-columns: 1fr 1fr !important; }
          .kpi-earnings-card { grid-column: 1 / -1 !important; }
          .responsive-grid { grid-template-columns: 1fr !important; }

          .landing-nav { padding: 0.75rem 1rem !important; }
          .landing-container { padding: 1rem !important; padding-top: 4.5rem !important; }
          .landing-badge { margin-bottom: 0.75rem !important; font-size: 0.7rem !important; padding: 0.3rem 0.65rem !important; }
          .responsive-text { font-size: 2rem !important; line-height: 1.12 !important; margin-bottom: 0.5rem !important; }
          .responsive-sub { font-size: 0.9rem !important; margin-bottom: 1.5rem !important; line-height: 1.45 !important; }

          .landing-features {
            grid-template-columns: 1fr !important;
            gap: 0.75rem !important;
            margin-bottom: 1.5rem !important;
          }
          .feature-card { padding: 1.15rem !important; }

          .milk-run-banner { padding: 1.35rem !important; gap: 1rem !important; margin-bottom: 1.75rem !important; border-radius: 16px !important; }
          .milk-run-header h3 { font-size: 1.25rem !important; }
          .milk-run-header p { font-size: 0.85rem !important; }
          .milk-run-grid { grid-template-columns: 1fr !important; gap: 0.75rem !important; }
          .milk-run-card { padding: 1rem !important; }
          .milk-run-card p { font-size: 0.85rem !important; line-height: 1.5 !important; }

          .responsive-btn-container { flex-direction: row !important; gap: 0.5rem !important; flex-wrap: wrap !important; }
          .responsive-btn { min-width: 0 !important; flex: 1; padding: 0.7rem 0.6rem !important; font-size: 0.84rem !important; }

          .auth-card { padding: 1.5rem !important; }
          .auth-header { margin-bottom: 1.25rem !important; }
          .form-input { padding: 0.68rem 0.85rem !important; font-size: 0.88rem !important; }
          .hide-mobile { display: none !important; }
        }
      `}</style>
    </>
  );
}

// ==========================================
// 1.5 REAL RIDER HOME MAP COMPONENT (FIXED OSM + LIVE DISPATCHES)
// ==========================================
function RiderHomeMap({ isOnline, activeOrdersCount = 0, dispatches = [], orderLogisticsMap = {} }) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const dispatchLayersRef = useRef([]);
  const hasCenteredRef = useRef(false);
  const [location, setLocation] = useState([26.1445, 91.7362]);
  const [gpsStatus, setGpsStatus] = useState('Guwahati Dispatch Corridor');
  const [gpsToast, setGpsToast] = useState(null);

  const requestLocation = useCallback((manualTrigger = false) => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const nextCoords = [position.coords.latitude, position.coords.longitude];
          setLocation(nextCoords);
          setGpsStatus('Live GPS Locked');
          setGpsToast(null);
          if (mapRef.current) {
            mapRef.current.flyTo(nextCoords, 13, { duration: 0.7 });
            hasCenteredRef.current = true;
          }
        },
        () => {
          setGpsStatus('Guwahati Logistics Zone');
          if (manualTrigger) {
            setGpsToast('Centered on Guwahati Hub');
            setTimeout(() => setGpsToast(null), 2600);
          }
          if (manualTrigger && mapRef.current) {
            mapRef.current.flyTo([26.1445, 91.7362], 12, { duration: 0.6 });
          }
        },
        { enableHighAccuracy: true, timeout: 4500 }
      );
    }
  }, []);

  useEffect(() => {
    requestLocation(false);
  }, [requestLocation]);

  useEffect(() => {
    let isMounted = true;
    const initMap = () => {
      if (!isMounted || mapRef.current || !mapContainerRef.current || !window.L) return;

      const map = window.L.map(mapContainerRef.current, {
        zoomControl: false,
        scrollWheelZoom: false
      }).setView([26.1445, 91.7362], 12);

      window.L.tileLayer(OSM_TILE_URL, {
        attribution: OSM_ATTRIBUTION,
        maxZoom: 19
      }).addTo(map);

      window.L.control.zoom({ position: 'bottomright' }).addTo(map);

      const userIcon = window.L.divIcon({
        html: `<div style="background:#10B981;width:18px;height:18px;border-radius:50%;border:3px solid #FFFFFF;animation:pulseRing 2s infinite;box-shadow:0 2px 6px rgba(0,0,0,0.3);"></div>`,
        className: '',
        iconSize: [18, 18],
        iconAnchor: [9, 9]
      });

      markerRef.current = window.L.marker([26.1445, 91.7362], { icon: userIcon })
        .addTo(map)
        .bindPopup('<b>Your Fleet Vehicle</b>');

      mapRef.current = map;
      setTimeout(() => {
        if (mapRef.current) mapRef.current.invalidateSize();
      }, 250);
    };

    loadLeafletAssets(initMap);

    return () => {
      isMounted = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current || !window.L) return;
    const map = mapRef.current;

    dispatchLayersRef.current.forEach((layer) => map.removeLayer(layer));
    dispatchLayersRef.current = [];

    const boundsPoints = [];
    if (dispatches.length === 0) {
      const hubs = [
        { coords: [26.1246, 91.6152], title: 'Azara Farm Cluster' },
        { coords: [26.1538, 91.6626], title: 'Jalukbari Cross-Dock' },
        { coords: [26.1610, 91.7730], title: 'GS Road HORECA Zone' }
      ];
      hubs.forEach((hub) => {
        const hubIcon = window.L.divIcon({
          html: `<div style="background:#0F172A;color:#FFF;width:24px;height:24px;border-radius:8px;border:2px solid #FFF;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;box-shadow:0 3px 8px rgba(15,23,42,0.25);">K</div>`,
          className: '',
          iconSize: [24, 24],
          iconAnchor: [12, 12]
        });
        const m = window.L.marker(hub.coords, { icon: hubIcon }).addTo(map).bindPopup(`<b>${hub.title}</b>`);
        dispatchLayersRef.current.push(m);
        boundsPoints.push(hub.coords);
      });
    } else {
      dispatches.slice(0, 6).forEach((order) => {
        const info = orderLogisticsMap[order.id] || getQuickOrderLogistics(order);
        const pathPts = Array.isArray(info.geometry) && info.geometry.length >= 2
          ? info.geometry
          : [info.originCoords, info.destCoords];

        const line = window.L.polyline(pathPts, {
          color: order.status === 'pending' ? '#0F766E' : '#2563EB',
          weight: 3.5,
          opacity: 0.72
        }).addTo(map);
        dispatchLayersRef.current.push(line);

        const pickupIcon = window.L.divIcon({
          html: `<div style="background:#0F172A;color:#FFF;width:22px;height:22px;border-radius:50%;border:2px solid #FFF;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;box-shadow:0 2px 6px rgba(15,23,42,0.3);">P</div>`,
          className: '',
          iconSize: [22, 22],
          iconAnchor: [11, 11]
        });
        const dropIcon = window.L.divIcon({
          html: `<div style="background:#16A34A;color:#FFF;width:22px;height:22px;border-radius:50%;border:2px solid #FFF;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;box-shadow:0 2px 6px rgba(15,23,42,0.3);">D</div>`,
          className: '',
          iconSize: [22, 22],
          iconAnchor: [11, 11]
        });

        const ref = order.id.substring(0, 6).toUpperCase();
        const pm = window.L.marker(info.originCoords, { icon: pickupIcon })
          .addTo(map)
          .bindPopup(`<b>Pickup #${ref}</b><br/>${order.farmAddress || order.farmName || 'Origin'}<br/>${info.distanceKm} km • ₹${info.riderPayout} payout`);
        const dm = window.L.marker(info.destCoords, { icon: dropIcon })
          .addTo(map)
          .bindPopup(`<b>Drop-Off #${ref}</b><br/>${order.deliveryAddress || order.businessName || 'Destination'}`);
        dispatchLayersRef.current.push(pm, dm);
        boundsPoints.push(info.originCoords, info.destCoords);
      });
    }

    if (boundsPoints.length >= 2) {
      map.fitBounds(window.L.latLngBounds(boundsPoints), {
        paddingTopLeft: [40, 65],
        paddingBottomRight: [40, 30],
        maxZoom: 13
      });
    }
  }, [dispatches, orderLogisticsMap]);

  useEffect(() => {
    if (mapRef.current && markerRef.current && window.L) {
      if (!hasCenteredRef.current) {
        mapRef.current.setView(location, 12);
        hasCenteredRef.current = true;
      }
      markerRef.current.setLatLng(location);
    }
  }, [location]);

  useEffect(() => {
    if (markerRef.current && window.L) {
      const userIcon = window.L.divIcon({
        html: `<div style="background:${isOnline ? '#10B981' : '#64748B'};width:18px;height:18px;border-radius:50%;border:3px solid #FFFFFF;animation:${isOnline ? 'pulseRing 2s infinite' : 'none'};box-shadow:0 2px 6px rgba(0,0,0,0.3);"></div>`,
        className: '',
        iconSize: [18, 18],
        iconAnchor: [9, 9]
      });
      markerRef.current.setIcon(userIcon);
    }
  }, [isOnline]);

  return (
    <div className="dashboard-card corporate-map" style={{ padding: 0, overflow: 'hidden', height: '310px', position: 'relative', marginBottom: '1.5rem', zIndex: 10 }}>
      <div ref={mapContainerRef} style={{ width: '100%', height: '100%', zIndex: 1, position: 'absolute', inset: 0 }}></div>

      {/* Top Left Telemetry Pill */}
      <div style={{
        position: 'absolute', top: '0.9rem', left: '0.9rem', zIndex: 400,
        background: 'rgba(255, 255, 255, 0.95)', backdropFilter: 'blur(8px)',
        padding: '0.55rem 0.95rem', borderRadius: '10px',
        boxShadow: '0 4px 12px rgba(15, 23, 42, 0.1)', border: '1px solid #E2E8F0',
        display: 'flex', alignItems: 'center', gap: '0.6rem'
      }}>
        <div style={{
          width: '9px', height: '9px', borderRadius: '50%',
          background: isOnline ? '#10B981' : '#94A3B8',
          animation: isOnline ? 'pulseRing 2s infinite' : 'none'
        }}></div>
        <div>
          <div style={{ fontWeight: '700', fontSize: '0.82rem', color: '#0F172A', lineHeight: 1.2 }}>
            {isOnline ? (activeOrdersCount > 0 ? `${activeOrdersCount} Active Dispatches Nearby` : 'Radar Active • Scanning Zone') : 'Fleet Unit Offline'}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#64748B', fontWeight: '500' }}>{gpsStatus}</div>
        </div>
      </div>

      {/* Top Right Recenter Button */}
      <button
        type="button"
        onClick={() => requestLocation(true)}
        title="Recenter to Live GPS"
        style={{
          position: 'absolute', top: '0.9rem', right: '0.9rem', zIndex: 400,
          background: 'rgba(255, 255, 255, 0.95)', backdropFilter: 'blur(8px)',
          border: '1px solid #E2E8F0', borderRadius: '10px', padding: '0.55rem 0.8rem',
          display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer',
          boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)', color: '#0F766E', fontWeight: '600', fontSize: '0.78rem'
        }}
      >
        <Crosshair size={15} /> Recenter
      </button>

      {gpsToast && (
        <div style={{
          position: 'absolute', bottom: '0.9rem', left: '0.9rem', zIndex: 400,
          background: 'rgba(15, 23, 42, 0.9)', color: '#F8FAFC',
          padding: '0.4rem 0.75rem', borderRadius: '8px', fontSize: '0.73rem',
          fontWeight: '600', boxShadow: '0 4px 12px rgba(15, 23, 42, 0.2)'
        }}>
          {gpsToast}
        </div>
      )}
    </div>
  );
}

// ==========================================
// 2. POOLING COMPONENT (FULLY WORKABLE)
// ==========================================
function TransportPooling({ user, riderData }) {
  const { t } = useContext(LanguageContext);
  const [pools, setPools] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [joinId, setJoinId] = useState(null);
  const [poolTab, setPoolTab] = useState('available');
  const [activeRun, setActiveRun] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [joinedIdsLocal, setJoinedIdsLocal] = useState([]);
  const [statusBanner, setStatusBanner] = useState(null);

  const [newPool, setNewPool] = useState({ origin: '', destination: '', capacity: '', departureTime: '' });
  const [joinWeight, setJoinWeight] = useState('');
  const [pickupLocation, setPickupLocation] = useState('');
  const [poolRouteMap, setPoolRouteMap] = useState({});

  useEffect(() => {
    const q = query(collection(db, 'transport_pools'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() }));
      setPools(data);
    }, (err) => {
      console.error('Transport pools listener error:', err);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (pools.length === 0) return;
    let cancelled = false;
    (async () => {
      const resolved = {};
      for (const pool of pools.slice(0, 12)) {
        try {
          const originCoords = isValidCoords(pool.originCoords)
            ? normalizeCoords(pool.originCoords)
            : await geocodeLocation(pool.origin || 'Azara, Kamrup, Assam');
          const destCoords = isValidCoords(pool.destCoords)
            ? normalizeCoords(pool.destCoords)
            : await geocodeLocation(pool.destination || 'GS Road, Guwahati, Assam');
          const route = Number(pool.distanceKm) > 0
            ? { distanceKm: Number(pool.distanceKm), durationMin: Number(pool.durationMin) || Math.max(6, Math.round((Number(pool.distanceKm) / 26) * 60)) }
            : await fetchRoadRoute([originCoords, destCoords]);
          const estExtra = Number(pool.estExtra) > 0
            ? Number(pool.estExtra)
            : calculatePoolExtraPayout(route.distanceKm, pool.filledCapacity || 0, pool.farmerCount || 0);
          resolved[pool.id] = {
            distanceKm: route.distanceKm,
            durationMin: route.durationMin,
            estExtra,
            originCoords,
            destCoords
          };
        } catch {
          // Keep quick geodesic fallback
        }
      }
      if (!cancelled && Object.keys(resolved).length > 0) {
        setPoolRouteMap((prev) => ({ ...prev, ...resolved }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pools]);

  const showToast = (msg, type = 'success') => {
    setStatusBanner({ msg, type });
    setTimeout(() => setStatusBanner(null), 4000);
  };

  const handleCreatePool = async (e) => {
    e.preventDefault();
    if (!newPool.origin || !newPool.destination || !newPool.capacity || !newPool.departureTime) return;
    setSubmitting(true);
    try {
      const originText = newPool.origin.trim();
      const destText = newPool.destination.trim();
      const [originCoords, destCoords] = await Promise.all([
        geocodeLocation(originText),
        geocodeLocation(destText)
      ]);
      const route = await fetchRoadRoute([originCoords, destCoords]);
      const estExtra = calculatePoolExtraPayout(route.distanceKm, 0, 0);

      await addDoc(collection(db, 'transport_pools'), {
        origin: originText,
        destination: destText,
        originCoords,
        destCoords,
        distanceKm: route.distanceKm,
        durationMin: route.durationMin,
        estExtra,
        totalCapacity: parseInt(newPool.capacity, 10),
        filledCapacity: 0,
        departureTime: newPool.departureTime,
        farmerCount: 0,
        status: 'open',
        createdBy: user.uid,
        joinedRiders: [user.uid],
        driverName: riderData?.riderName || 'Fleet Partner',
        vehicleType: riderData?.vehicleType || 'tempo',
        vehicleNumber: riderData?.vehicleNumber || '',
        createdAt: serverTimestamp()
      });
      setShowCreate(false);
      setNewPool({ origin: '', destination: '', capacity: '', departureTime: '' });
      setPoolTab('my_pools');
      showToast(`Milk-Run route published (${route.distanceKm} km verified corridor).`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinPool = async (pool) => {
    if (!joinWeight || !pickupLocation.trim()) {
      showToast('Please enter both cargo weight (kg) and your pickup point.', 'error');
      return;
    }
    const weight = parseInt(joinWeight, 10);
    if (isNaN(weight) || weight <= 0) {
      showToast('Enter a valid positive weight in kg.', 'error');
      return;
    }
    const remaining = (pool.totalCapacity || 0) - (pool.filledCapacity || 0);
    if (weight > remaining) {
      showToast(`Exceeds capacity! Only ${remaining} kg remaining on this route.`, 'error');
      return;
    }

    setSubmitting(true);
    try {
      const pickupText = pickupLocation.trim();
      const pickupCoords = await geocodeLocation(pickupText);
      const nextFilled = (pool.filledCapacity || 0) + weight;
      const nextJoiners = (pool.farmerCount || 0) + 1;
      const isFull = nextFilled >= (pool.totalCapacity || 0);
      const baseMetrics = poolRouteMap[pool.id] || getPoolMetrics(pool);
      const nextExtra = calculatePoolExtraPayout(baseMetrics.distanceKm, nextFilled, nextJoiners);

      await updateDoc(doc(db, 'transport_pools', pool.id), {
        filledCapacity: increment(weight),
        farmerCount: increment(1),
        status: isFull ? 'full' : 'open',
        estExtra: nextExtra,
        joinedRiders: arrayUnion(user.uid)
      });

      await addDoc(collection(db, `transport_pools/${pool.id}/joiners`), {
        riderId: user.uid,
        riderName: riderData?.riderName || 'Rider',
        riderPhone: riderData?.phone || '',
        weightAdded: weight,
        pickupLocation: pickupText,
        pickupCoords,
        timestamp: serverTimestamp()
      });

      setJoinedIdsLocal(prev => [...new Set([...prev, pool.id])]);
      setJoinId(null);
      setJoinWeight('');
      setPickupLocation('');
      setPoolTab('my_pools');
      showToast(`Joined Pool #${pool.id.substring(0, 8).toUpperCase()} (+${weight} kg reserved).`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const ActiveRunView = ({ pool, onClose }) => {
    const mapContainerRef = useRef(null);
    const mapRef = useRef(null);
    const routeHaloRef = useRef(null);
    const routeLayerRef = useRef(null);
    const markersRef = useRef([]);
    const [joiners, setJoiners] = useState([]);
    const [currentStopIdx, setCurrentStopIdx] = useState(() => Number(pool.completedStopsCount) || 0);
    const [optimizedFlag, setOptimizedFlag] = useState(false);

    const cachedPoolInfo = poolRouteMap[pool.id];
    const [endpointCoords, setEndpointCoords] = useState(() => ({
      origin: isValidCoords(pool.originCoords)
        ? normalizeCoords(pool.originCoords)
        : (cachedPoolInfo?.originCoords || getQuickCoords(pool.origin || 'Azara')),
      dest: isValidCoords(pool.destCoords)
        ? normalizeCoords(pool.destCoords)
        : (cachedPoolInfo?.destCoords || getQuickCoords(pool.destination || 'GS Road Guwahati'))
    }));
    const [joinerCoordsMap, setJoinerCoordsMap] = useState({});
    const [roadRoute, setRoadRoute] = useState(null);

    const fallbackMetrics = getPoolMetrics(pool, joiners.length);

    useEffect(() => {
      const q = query(collection(db, `transport_pools/${pool.id}/joiners`), orderBy('timestamp', 'asc'));
      const unsub = onSnapshot(q, (snap) => {
        setJoiners(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      });
      return () => unsub();
    }, [pool.id]);

    // Geocode origin, destination, and joiner waypoints via OSM Nominatim
    useEffect(() => {
      let cancelled = false;
      (async () => {
        const [originCoords, destCoords] = await Promise.all([
          isValidCoords(pool.originCoords) ? Promise.resolve(normalizeCoords(pool.originCoords)) : geocodeLocation(pool.origin || 'Azara Hub'),
          isValidCoords(pool.destCoords) ? Promise.resolve(normalizeCoords(pool.destCoords)) : geocodeLocation(pool.destination || 'GS Road Guwahati')
        ]);
        const jMap = {};
        for (const j of joiners) {
          jMap[j.id] = isValidCoords(j.pickupCoords)
            ? normalizeCoords(j.pickupCoords)
            : await geocodeLocation(j.pickupLocation || pool.origin || 'Guwahati');
        }
        if (!cancelled) {
          setEndpointCoords({ origin: originCoords, dest: destCoords });
          setJoinerCoordsMap(jMap);
        }
      })();
      return () => { cancelled = true; };
    }, [pool.origin, pool.destination, pool.originCoords, pool.destCoords, joiners]);

    const stops = useMemo(() => {
      const originPoint = endpointCoords.origin;
      const destPoint = endpointCoords.dest;

      const intermediate = joiners.map((j, idx) => ({
        name: j.pickupLocation || `Collection Node #${idx + 2}`,
        contact: j.riderName || 'Partner Node',
        address: j.pickupLocation || 'Route Pickup Point',
        weight: `${j.weightAdded || 0} kg`,
        coords: joinerCoordsMap[j.id] || getQuickCoords(j.pickupLocation || pool.origin),
        phone: j.riderPhone || j.farmerPhone || ''
      }));

      const orderedMiddle = optimizedFlag
        ? optimizeStopSequence(originPoint, intermediate, destPoint)
        : intermediate;

      const totalDistanceKm = roadRoute?.distanceKm || fallbackMetrics.distanceKm;
      const legs = roadRoute?.legs || [];
      let cumulativeKm = 0;

      const middleWithDistances = orderedMiddle.map((item, idx) => {
        const legKm = legs[idx]?.distanceKm ?? Number((totalDistanceKm / (orderedMiddle.length + 1)).toFixed(1));
        cumulativeKm += legKm;
        return {
          ...item,
          distance: `${cumulativeKm.toFixed(1)} km from origin`
        };
      });

      return [
        {
          name: pool.origin || 'Origin Pickup',
          contact: pool.driverName || 'Fleet Driver',
          address: pool.origin || 'Dispatch Origin',
          weight: `${pool.filledCapacity || 0} kg`,
          coords: originPoint,
          distance: 'Corridor Start',
          phone: pool.driverPhone || riderData?.phone || ''
        },
        ...middleWithDistances,
        {
          name: pool.destination || 'Destination Hub',
          contact: 'Receiving Buyer Hub',
          address: pool.destination || 'Drop-Off Destination',
          weight: `Total ${pool.filledCapacity || 0} kg`,
          coords: destPoint,
          distance: `${totalDistanceKm} km total road route`,
          phone: pool.driverPhone || riderData?.phone || ''
        }
      ];
    }, [pool.origin, pool.destination, pool.driverName, pool.driverPhone, pool.filledCapacity, joiners, endpointCoords, joinerCoordsMap, roadRoute, fallbackMetrics.distanceKm, optimizedFlag]);

    // Fetch genuine OSRM road-following geometry across all stops
    useEffect(() => {
      let cancelled = false;
      const waypointCoords = stops.map((s) => s.coords);
      fetchRoadRoute(waypointCoords).then((result) => {
        if (!cancelled) setRoadRoute(result);
      });
      return () => { cancelled = true; };
    }, [stops]);

    const displayDistanceKm = roadRoute?.distanceKm || fallbackMetrics.distanceKm;
    const displayDurationMin = roadRoute?.durationMin || fallbackMetrics.durationMin;
    const displayEstExtra = calculatePoolExtraPayout(displayDistanceKm, pool.filledCapacity || 0, joiners.length);
    const currentStop = stops[Math.min(currentStopIdx, stops.length - 1)];
    const isFinished = currentStopIdx >= stops.length;

    const getRouteBounds = useCallback(() => {
      const pts = (roadRoute?.geometry?.length >= 2) ? roadRoute.geometry : stops.map(s => s.coords);
      return window.L.latLngBounds([...pts, ...stops.map(s => s.coords)]);
    }, [roadRoute, stops]);

    const renderMapRoute = useCallback((map) => {
      if (!map || !window.L) return;
      if (routeHaloRef.current) map.removeLayer(routeHaloRef.current);
      if (routeLayerRef.current) map.removeLayer(routeLayerRef.current);
      markersRef.current.forEach(m => map.removeLayer(m));
      markersRef.current = [];

      const lineCoords = (roadRoute?.geometry?.length >= 2) ? roadRoute.geometry : stops.map(s => s.coords);
      routeHaloRef.current = window.L.polyline(lineCoords, {
        color: '#0F172A',
        weight: 8,
        opacity: 0.16,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(map);

      routeLayerRef.current = window.L.polyline(lineCoords, {
        color: '#0F766E',
        weight: 4.5,
        opacity: 0.95,
        lineCap: 'round',
        lineJoin: 'round',
        dashArray: roadRoute?.source === 'estimate' ? '8, 6' : null
      }).addTo(map);

      stops.forEach((stop, i) => {
        const isDone = i < currentStopIdx;
        const isNext = i === currentStopIdx;
        const bg = isDone ? '#94A3B8' : isNext ? '#0F766E' : '#16A34A';
        const icon = window.L.divIcon({
          html: `<div style="background:${bg};width:28px;height:28px;border-radius:50%;border:3px solid #FFFFFF;display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-weight:800;font-size:12px;box-shadow:0 3px 10px rgba(15,23,42,0.3);">${isDone ? '✓' : i + 1}</div>`,
          className: '',
          iconSize: [28, 28],
          iconAnchor: [14, 14]
        });
        const marker = window.L.marker(stop.coords, { icon })
          .addTo(map)
          .bindPopup(`<b>Stop ${i + 1}: ${stop.name}</b><br/>${stop.contact} • ${stop.weight}`);
        markersRef.current.push(marker);
      });

      map.fitBounds(getRouteBounds(), {
        paddingTopLeft: [48, 128],
        paddingBottomRight: [48, 285],
        maxZoom: 14
      });
    }, [stops, roadRoute, currentStopIdx, getRouteBounds]);

    useEffect(() => {
      let isMounted = true;
      const initMap = () => {
        if (!isMounted || mapRef.current || !mapContainerRef.current || !window.L) return;
        const map = window.L.map(mapContainerRef.current, { zoomControl: false }).setView([26.1500, 91.7400], 12);

        window.L.tileLayer(OSM_TILE_URL, {
          attribution: OSM_ATTRIBUTION,
          maxZoom: 19
        }).addTo(map);

        mapRef.current = map;
        setTimeout(() => { if (mapRef.current) mapRef.current.invalidateSize(); }, 250);
      };

      loadLeafletAssets(initMap);

      return () => {
        isMounted = false;
        if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }
      };
    }, []);

    useEffect(() => {
      if (mapRef.current) renderMapRoute(mapRef.current);
    }, [renderMapRoute]);

    const handleConfirmStop = async () => {
      const nextIdx = currentStopIdx + 1;
      setCurrentStopIdx(nextIdx);
      try {
        await updateDoc(doc(db, 'transport_pools', pool.id), {
          completedStopsCount: nextIdx,
          runCompleted: nextIdx >= stops.length,
          ...(nextIdx >= stops.length ? { status: 'completed' } : {})
        });
      } catch (err) {
        console.debug('Stop sync note:', err?.message);
      }
    };

    const handleCenterMap = () => {
      if (mapRef.current && window.L) {
        mapRef.current.fitBounds(getRouteBounds(), {
          paddingTopLeft: [48, 128],
          paddingBottomRight: [48, 285],
          maxZoom: 14
        });
      }
    };

    const handleNavigateExternal = () => {
      const dest = currentStop.coords.join(',');
      window.open(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`, '_blank');
    };

    return (
      <div className="corporate-map" style={{ position: 'fixed', inset: 0, background: '#F4F7FA', zIndex: 10000, display: 'flex', flexDirection: 'column' }}>
        {/* Executive Top Bar */}
        <div style={{ background: 'linear-gradient(135deg, #0F172A 0%, #0F766E 100%)', padding: '1rem 1.5rem', color: '#FFFFFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 500, boxShadow: '0 4px 12px rgba(15,23,42,0.18)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <button onClick={onClose} style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)', color: '#FFFFFF', cursor: 'pointer', padding: '0.45rem', borderRadius: '8px', display: 'flex', alignItems: 'center' }}>
              <ArrowLeft size={20} />
            </button>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '700' }}>Active Milk-Run Dispatch</h3>
              <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.78rem', opacity: 0.85 }}>
                Pool #{pool.id.substring(0, 8).toUpperCase()} • {pool.origin || 'Origin'} → {pool.destination || 'Destination'}
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span className="corp-pill" style={{ background: 'rgba(16,185,129,0.2)', color: '#A7F3D0', border: '1px solid rgba(16,185,129,0.35)' }}>
              Stop {Math.min(currentStopIdx + 1, stops.length)} / {stops.length}
            </span>
          </div>
        </div>

        {/* Map Canvas + Overlays */}
        <div style={{ position: 'relative', flex: 1, display: 'flex', flexDirection: 'column', minHeight: '420px' }}>
          <div ref={mapContainerRef} style={{ position: 'absolute', inset: 0, zIndex: 1, minHeight: '100%' }}></div>

          {/* Route Summary Banner */}
          <div style={{
            position: 'absolute', top: '1rem', left: '1rem', right: '1rem', maxWidth: '640px', margin: '0 auto',
            background: 'rgba(255,255,255,0.96)', backdropFilter: 'blur(8px)', borderRadius: '14px',
            padding: '1rem 1.25rem', boxShadow: '0 8px 24px rgba(15,23,42,0.12)', border: '1px solid #E2E8F0', zIndex: 450
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
              <div>
                <h4 style={{ margin: 0, fontSize: '0.96rem', color: '#0F172A', fontWeight: '700' }}>
                  {pool.origin || 'Azara'} → {pool.destination || 'Guwahati Market'}
                </h4>
                <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.82rem', color: '#475569', fontWeight: '500' }}>
                  {stops.length} Stops • {displayDistanceKm} km (~{displayDurationMin} min) • Est. Extra ₹{displayEstExtra}
                </p>
              </div>
              <span className="corp-pill" style={{ background: '#ECFDF5', color: '#059669', border: '1px solid #A7F3D0' }}>
                {optimizedFlag ? 'Route Optimized' : roadRoute?.source === 'osrm' ? 'Road Route' : 'Active'}
              </span>
            </div>
          </div>

          {/* Unified Bottom Dock: Map Controls + Next Stop Card (zero marker overlap) */}
          <div style={{
            position: 'absolute', bottom: '1rem', left: '1rem', right: '1rem', maxWidth: '640px', margin: '0 auto',
            display: 'flex', flexDirection: 'column', gap: '0.6rem', zIndex: 450, pointerEvents: 'none'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => setOptimizedFlag(prev => !prev)}
                className="btn-secondary"
                style={{ pointerEvents: 'auto', padding: '0.52rem 0.95rem', fontSize: '0.82rem', boxShadow: '0 4px 12px rgba(15,23,42,0.12)' }}
              >
                <RefreshCw size={14} /> {optimizedFlag ? 'Reset Stop Order' : 'Re-optimize Route'}
              </button>
              <button
                type="button"
                onClick={handleCenterMap}
                className="btn-secondary"
                title="Center Map on Route"
                style={{ pointerEvents: 'auto', width: '40px', height: '40px', padding: 0, borderRadius: '50%', boxShadow: '0 4px 12px rgba(15,23,42,0.12)' }}
              >
                <Crosshair size={18} color="#0F766E" />
              </button>
            </div>

            <div style={{
              pointerEvents: 'auto', background: '#FFFFFF', borderRadius: '16px', padding: '1.2rem',
              boxShadow: '0 12px 32px rgba(15,23,42,0.16)', border: '1px solid #E2E8F0'
            }}>
              {isFinished ? (
                <div style={{ textAlign: 'center', padding: '0.5rem 0' }}>
                  <CheckCircle2 size={32} color="#16A34A" style={{ margin: '0 auto 0.5rem' }} />
                  <h4 style={{ margin: '0 0 0.25rem 0', fontSize: '1.05rem', color: '#0F172A' }}>Milk-Run Completed!</h4>
                  <p style={{ margin: '0 0 1rem 0', fontSize: '0.85rem', color: '#64748B' }}>All {stops.length} stops verified. Extra payout ₹{displayEstExtra} queued.</p>
                  <button onClick={onClose} className="btn-primary" style={{ width: '100%' }}>Return to Fleet Console</button>
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <p style={{ margin: 0, fontWeight: '700', fontSize: '0.75rem', color: '#0F766E', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                      {currentStopIdx === stops.length - 1 ? 'Final Drop-Off Hub' : `Next Pickup Stop (${currentStopIdx + 1} of ${stops.length})`}
                    </p>
                    <span style={{ fontSize: '0.78rem', fontWeight: '600', color: '#475569', background: '#F1F5F9', padding: '2px 8px', borderRadius: '6px' }}>
                      {currentStop.weight}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
                    <div style={{ display: 'flex', gap: '0.75rem' }}>
                      <div style={{ width: '28px', height: '28px', background: '#0F766E', borderRadius: '50%', color: 'white', fontSize: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '800', flexShrink: 0 }}>
                        {currentStopIdx + 1}
                      </div>
                      <div>
                        <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: '700', color: '#0F172A' }}>{currentStop.name}</h4>
                        <p style={{ margin: '0.2rem 0', fontSize: '0.82rem', color: '#64748B' }}>{currentStop.contact} • {currentStop.address}</p>
                        <p style={{ margin: 0, fontSize: '0.8rem', fontWeight: '600', color: '#0F766E' }}>{currentStop.distance}</p>
                      </div>
                    </div>
                    {currentStop.phone && (
                      <a
                        href={`tel:${currentStop.phone}`}
                        style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', color: '#15803D', padding: '0.55rem', borderRadius: '10px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}
                        title="Call Contact"
                      >
                        <Phone size={18} />
                      </a>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem' }}>
                    <button type="button" onClick={handleNavigateExternal} className="btn-secondary" style={{ flex: 1, padding: '0.65rem 1rem', fontSize: '0.86rem' }}>
                      <Navigation size={15} /> Google Maps
                    </button>
                    <button type="button" onClick={handleConfirmStop} className="btn-primary" style={{ flex: 1.3, padding: '0.65rem 1rem', fontSize: '0.86rem' }}>
                      <Check size={16} /> {currentStopIdx === stops.length - 1 ? 'Complete Run' : 'Confirm Stop'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const myPools = pools.filter(p =>
    p.createdBy === user?.uid ||
    (Array.isArray(p.joinedRiders) && p.joinedRiders.includes(user?.uid)) ||
    joinedIdsLocal.includes(p.id)
  );
  const availablePools = pools.filter(p => p.status !== 'full');
  const visiblePools = poolTab === 'available' ? availablePools : myPools;

  return (
    <div className="dashboard-card" style={{ padding: 0, overflow: 'hidden' }}>
      {activeRun && <ActiveRunView pool={activeRun} onClose={() => setActiveRun(null)} />}

      {/* Corporate Header */}
      <div style={{
        background: 'linear-gradient(135deg, #0F172A 0%, #0F766E 100%)',
        padding: '1.5rem 1.75rem', color: '#FFFFFF',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem'
      }}>
        <div>
          <span className="corp-pill" style={{ background: 'rgba(255,255,255,0.12)', color: '#A7F3D0', marginBottom: '0.5rem' }}>
            <Layers size={12} /> Shared Corridor Logistics
          </span>
          <h2 style={{ fontSize: '1.3rem', fontWeight: '800', margin: 0, letterSpacing: '-0.02em' }}>{t('pool_title')}</h2>
          <p style={{ fontSize: '0.85rem', margin: '0.25rem 0 0 0', opacity: 0.85 }}>Pool multi-farm pickups along one route & maximize per-trip earnings</p>
        </div>
        <button
          type="button"
          onClick={() => { setPoolTab('available'); setShowCreate(prev => !prev); }}
          style={{
            background: '#FFFFFF', color: '#0F766E', border: 'none', borderRadius: '10px',
            padding: '0.65rem 1.1rem', fontWeight: '700', fontSize: '0.85rem', cursor: 'pointer',
            display: 'inline-flex', alignItems: 'center', gap: '0.4rem', boxShadow: '0 4px 12px rgba(0,0,0,0.15)'
          }}
        >
          <Plus size={16} /> {showCreate ? 'Close Form' : t('create_pool')}
        </button>
      </div>

      {/* Sub-Tabs */}
      <div style={{ display: 'flex', borderBottom: '1px solid #E2E8F0', background: '#FFFFFF' }}>
        <div onClick={() => setPoolTab('available')} className={`tab-btn ${poolTab === 'available' ? 'active' : ''}`} style={{ flex: 1, textAlign: 'center' }}>
          Available Pools ({availablePools.length})
        </div>
        <div onClick={() => setPoolTab('my_pools')} className={`tab-btn ${poolTab === 'my_pools' ? 'active' : ''}`} style={{ flex: 1, textAlign: 'center' }}>
          My Active Runs ({myPools.length})
        </div>
      </div>

      <div style={{ padding: '1.5rem' }}>
        {/* Inline Toast Banner */}
        {statusBanner && (
          <div style={{
            padding: '0.85rem 1rem', borderRadius: '10px', marginBottom: '1.25rem',
            background: statusBanner.type === 'error' ? '#FEF2F2' : '#ECFDF5',
            border: `1px solid ${statusBanner.type === 'error' ? '#FECACA' : '#A7F3D0'}`,
            color: statusBanner.type === 'error' ? '#B91C1C' : '#065F46',
            fontSize: '0.86rem', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '0.5rem'
          }}>
            {statusBanner.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
            {statusBanner.msg}
          </div>
        )}

        {/* Create Route Form */}
        {showCreate && (
          <div style={{ background: '#F8FAFC', padding: '1.5rem', borderRadius: '14px', marginBottom: '1.5rem', border: '1px solid #CBD5E1' }}>
            <h3 style={{ marginTop: 0, marginBottom: '1rem', color: '#0F172A', fontSize: '1rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Truck size={18} color="#0F766E" /> {t('btn_create_route')}
            </h3>
            <form onSubmit={handleCreatePool} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div className="responsive-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.9rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '600', color: '#475569', marginBottom: '0.35rem' }}>ORIGIN HUB</label>
                  <input className="form-input" placeholder="e.g. Azara / Jorhat Mandi" value={newPool.origin} onChange={e => setNewPool({ ...newPool, origin: e.target.value })} required />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '600', color: '#475569', marginBottom: '0.35rem' }}>DESTINATION MARKET</label>
                  <input className="form-input" placeholder="e.g. Guwahati Fancy Bazar" value={newPool.destination} onChange={e => setNewPool({ ...newPool, destination: e.target.value })} required />
                </div>
              </div>
              <div className="responsive-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.9rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '600', color: '#475569', marginBottom: '0.35rem' }}>TOTAL CARGO CAPACITY (KG)</label>
                  <input className="form-input" type="number" min="20" placeholder="e.g. 500" value={newPool.capacity} onChange={e => setNewPool({ ...newPool, capacity: e.target.value })} required />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '600', color: '#475569', marginBottom: '0.35rem' }}>{t('departure_time').toUpperCase()}</label>
                  <input className="form-input" type="datetime-local" value={newPool.departureTime} onChange={e => setNewPool({ ...newPool, departureTime: e.target.value })} required />
                </div>
              </div>
              <div className="responsive-btn-container" style={{ display: 'flex', gap: '0.75rem', marginTop: '0.25rem' }}>
                <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary responsive-btn" style={{ flex: 1 }}>Cancel</button>
                <button type="submit" disabled={submitting} className="btn-primary responsive-btn" style={{ flex: 2 }}>
                  {submitting ? 'Publishing...' : 'Publish Milk-Run Route'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Pool List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
          {visiblePools.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '3rem 1.5rem', background: '#F8FAFC', borderRadius: '14px', border: '1px dashed #CBD5E1' }}>
              <Truck size={40} color="#94A3B8" style={{ margin: '0 auto 0.75rem' }} />
              <p style={{ margin: '0 0 0.4rem 0', fontWeight: '700', color: '#0F172A', fontSize: '0.98rem' }}>
                {poolTab === 'my_pools' ? 'You have not joined or created any Milk-Run routes yet.' : 'No open Milk-Run pools right now.'}
              </p>
              <p style={{ margin: '0 0 1.25rem 0', color: '#64748B', fontSize: '0.84rem' }}>
                {poolTab === 'my_pools' ? 'Switch to Available Pools to join an active corridor or create your own route.' : 'Initialize a new route to start pooling nearby farm harvests.'}
              </p>
              <button
                type="button"
                onClick={() => poolTab === 'my_pools' ? setPoolTab('available') : setShowCreate(true)}
                className="btn-primary"
              >
                {poolTab === 'my_pools' ? 'Browse Available Pools' : '+ Initialize First Route'}
              </button>
            </div>
          ) : (
            visiblePools.map((pool, index) => {
              const totalCap = Math.max(1, pool.totalCapacity || 100);
              const filledCap = Math.min(totalCap, pool.filledCapacity || 0);
              const fillPct = Math.round((filledCap / totalCap) * 100);
              const remainingCap = Math.max(0, totalCap - filledCap);
              const isFull = pool.status === 'full' || remainingCap === 0;
              const isJoinedByMe =
                pool.createdBy === user?.uid ||
                (Array.isArray(pool.joinedRiders) && pool.joinedRiders.includes(user?.uid)) ||
                joinedIdsLocal.includes(pool.id);
              const fallbackMetrics = getPoolMetrics(pool);
              const resolvedPoolInfo = poolRouteMap[pool.id];
              const metrics = {
                stops: fallbackMetrics.stops,
                distanceKm: resolvedPoolInfo?.distanceKm || fallbackMetrics.distanceKm,
                durationMin: resolvedPoolInfo?.durationMin || fallbackMetrics.durationMin,
                estExtra: resolvedPoolInfo?.estExtra || fallbackMetrics.estExtra
              };

              return (
                <div key={pool.id} style={{
                  background: '#FFFFFF', borderRadius: '14px', padding: '1.35rem',
                  border: index === 0 && poolTab === 'available' ? '1.5px solid #0F766E' : '1px solid #E2E8F0',
                  boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)', position: 'relative'
                }}>
                  {/* Badges Row */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      {index === 0 && poolTab === 'available' && (
                        <span className="corp-pill" style={{ background: '#F0FDFA', color: '#0F766E', border: '1px solid #99F6E4' }}>
                          <Bell size={11} /> Recommended Route
                        </span>
                      )}
                      <span className="corp-pill" style={{ background: '#F1F5F9', color: '#475569' }}>
                        #{pool.id.substring(0, 8).toUpperCase()}
                      </span>
                      <span className="corp-pill" style={{
                        background: isFull ? '#FEF2F2' : '#ECFDF5',
                        color: isFull ? '#DC2626' : '#059669'
                      }}>
                        {isFull ? t('status_full') : t('status_open')}
                      </span>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: '600', display: 'block', textTransform: 'uppercase' }}>Est. Extra Payout</span>
                      <span style={{ fontSize: '1.15rem', fontWeight: '800', color: '#15803D' }}>₹{metrics.estExtra}</span>
                    </div>
                  </div>

                  {/* Route Title & Meta */}
                  <div style={{ marginBottom: '1rem' }}>
                    <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '700', color: '#0F172A', display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <span>{pool.origin || 'Azara Hub'}</span>
                      <ArrowRight size={16} color="#0F766E" />
                      <span>{pool.destination || 'Guwahati Market'}</span>
                    </h4>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', marginTop: '0.4rem', fontSize: '0.8rem', color: '#64748B', fontWeight: '500' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}><User size={13} /> {pool.driverName || 'Fleet Partner'} ({(pool.vehicleType || 'tempo').toUpperCase()})</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}><MapPin size={13} /> {metrics.stops} Stops • {metrics.distanceKm} km (~{metrics.durationMin} min)</span>
                      {pool.departureTime && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}><Clock size={13} /> {new Date(pool.departureTime).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span>
                      )}
                    </div>
                  </div>

                  {/* Visual Route Nodes */}
                  <div style={{ position: 'relative', height: '30px', margin: '0.75rem 0 1rem' }}>
                    <div style={{ position: 'absolute', top: '50%', left: '3%', right: '3%', borderTop: '2px dashed #0F766E', opacity: 0.5, transform: 'translateY(-50%)' }}></div>
                    {['3%', '35%', '67%', '97%'].map((pos, idx) => (
                      <div key={pos} style={{
                        position: 'absolute', top: '50%', left: pos, transform: 'translate(-50%, -50%)',
                        width: idx === 3 ? '14px' : '11px', height: idx === 3 ? '14px' : '11px',
                        borderRadius: '50%', background: idx === 3 ? '#16A34A' : '#0F766E',
                        border: '2px solid #FFFFFF', boxShadow: '0 0 0 1.5px #0F766E', zIndex: 2
                      }}></div>
                    ))}
                  </div>

                  {/* Capacity Bar */}
                  <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '0.75rem 0.9rem', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: '600', marginBottom: '0.4rem' }}>
                      <span style={{ color: '#334155' }}>Cargo Utilization: {filledCap} / {totalCap} kg ({fillPct}%)</span>
                      <span style={{ color: remainingCap > 0 ? '#0F766E' : '#DC2626' }}>{remainingCap} kg available</span>
                    </div>
                    <div style={{ height: '7px', background: '#E2E8F0', borderRadius: '999px', overflow: 'hidden' }}>
                      <div style={{
                        width: `${fillPct}%`, height: '100%',
                        background: fillPct >= 90 ? '#DC2626' : 'linear-gradient(90deg, #0F766E, #16A34A)',
                        borderRadius: '999px', transition: 'width 0.4s ease'
                      }}></div>
                    </div>
                  </div>

                  {/* Actions */}
                  {joinId === pool.id ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', background: '#F8FAFC', padding: '1rem', borderRadius: '10px', border: '1px solid #CBD5E1' }}>
                      <input
                        className="form-input"
                        type="text"
                        placeholder="Pickup Location along corridor (e.g. NH-37 Azara Gate)"
                        value={pickupLocation}
                        onChange={e => setPickupLocation(e.target.value)}
                      />
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <input
                          className="form-input"
                          type="number"
                          min="1"
                          max={remainingCap}
                          placeholder={`Weight (max ${remainingCap} kg)`}
                          autoFocus
                          value={joinWeight}
                          onChange={e => setJoinWeight(e.target.value)}
                          style={{ flex: 1 }}
                        />
                        <button type="button" disabled={submitting} onClick={() => handleJoinPool(pool)} className="btn-primary" style={{ padding: '0.65rem 1.25rem' }}>
                          {submitting ? '...' : 'Confirm'}
                        </button>
                        <button type="button" onClick={() => { setJoinId(null); setPickupLocation(''); setJoinWeight(''); }} className="btn-secondary" style={{ padding: '0 0.85rem' }}>
                          <X size={16} />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="responsive-btn-container" style={{ display: 'flex', gap: '0.75rem' }}>
                      {poolTab === 'available' && !isFull && (
                        <button
                          type="button"
                          onClick={() => setJoinId(pool.id)}
                          className="btn-primary responsive-btn"
                          style={{ flex: 1.4 }}
                        >
                          <Plus size={16} /> {isJoinedByMe ? 'Add More Cargo' : 'Join Milk-Run Pool'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveRun(pool)}
                        className={poolTab === 'my_pools' || isJoinedByMe ? 'btn-primary responsive-btn' : 'btn-secondary responsive-btn'}
                        style={{ flex: 1 }}
                      >
                        <Navigation size={15} /> Open Live Route Map
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* How It Works */}
        {poolTab === 'available' && (
          <div style={{ marginTop: '1.75rem', padding: '1.15rem 1.25rem', background: '#F8FAFC', borderRadius: '12px', border: '1px solid #E2E8F0' }}>
            <h4 style={{ margin: '0 0 0.85rem 0', color: '#0F172A', fontSize: '0.88rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Milk-Run Protocol</h4>
            <div className="responsive-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.82rem', color: '#334155', fontWeight: '500' }}>
                <MapPin size={16} color="#0F766E" style={{ flexShrink: 0 }} /> Pool nearby farm stops along one corridor
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.82rem', color: '#334155', fontWeight: '500' }}>
                <Navigation size={16} color="#0F766E" style={{ flexShrink: 0 }} /> Follow the AI-optimized live OpenStreetMap route
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.82rem', color: '#334155', fontWeight: '500' }}>
                <IndianRupee size={16} color="#0F766E" style={{ flexShrink: 0 }} /> Cut empty miles & multiply payout per trip
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ==========================================
// 3. MODALS
// ==========================================
function LanguageToggle({ style }) {
  const { lang, setLang } = useContext(LanguageContext);
  return (
    <div
      className="lang-toggle-btn"
      style={{
        background: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '10px', padding: '0.4rem 0.65rem',
        fontSize: '0.82rem', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '6px',
        boxShadow: '0 1px 2px rgba(15,23,42,0.04)', color: '#1E293B', ...style
      }}
    >
      <Globe size={14} color="#0F766E" />
      <select
        aria-label="Language"
        value={lang}
        onChange={(e) => setLang(e.target.value)}
        style={{ background: 'transparent', border: 'none', fontSize: '0.8rem', fontWeight: '700', color: '#1E293B', outline: 'none', cursor: 'pointer' }}
      >
        {LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.name}</option>)}
      </select>
    </div>
  );
}

function ReportIssueModal({ user, onClose }) {
  const { t } = useContext(LanguageContext);
  const [type, setType] = useState('breakdown');
  const [desc, setDesc] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!desc.trim()) return notifyRider('Please describe the issue before submitting.', 'error');
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'issues'), {
        riderId: user.uid,
        type,
        description: desc.trim(),
        status: 'open',
        timestamp: serverTimestamp()
      });
      notifyRider('Issue reported. Fleet Operations Support will contact you shortly.');
      onClose();
    } catch (err) {
      notifyRider(err.message, 'error');
    }
    setSubmitting(false);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(4px)', zIndex: 11000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem' }}>
      <div className="dashboard-card" style={{ padding: '2rem', width: '100%', maxWidth: '420px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#0F172A' }}>
            <AlertCircle size={20} color="#DC2626" /> {t('report_title')}
          </h2>
          <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#64748B', cursor: 'pointer' }}><X size={20} /></button>
        </div>
        <div style={{ marginBottom: '1rem' }}>
          <label style={{ display: 'block', marginBottom: '0.45rem', fontSize: '0.8rem', fontWeight: '600', color: '#475569', textTransform: 'uppercase' }}>{t('issue_type')}</label>
          <select className="form-input" value={type} onChange={e => setType(e.target.value)}>
            <option value="breakdown">Vehicle Breakdown</option>
            <option value="accident">Road Incident / Accident</option>
            <option value="shop_closed">Farm / Commercial Kitchen Closed</option>
            <option value="wrong_location">Incorrect Coordinates / Address</option>
            <option value="other">Other Operational Issue</option>
          </select>
        </div>
        <div style={{ marginBottom: '1.5rem' }}>
          <label style={{ display: 'block', marginBottom: '0.45rem', fontSize: '0.8rem', fontWeight: '600', color: '#475569', textTransform: 'uppercase' }}>{t('desc')}</label>
          <textarea className="form-input" placeholder="Provide brief incident details for rapid dispatch support..." value={desc} onChange={e => setDesc(e.target.value)} rows="4" style={{ resize: 'none' }} />
        </div>
        <div className="responsive-btn-container" style={{ display: 'flex', gap: '0.75rem' }}>
          <button className="btn-secondary responsive-btn" onClick={onClose} style={{ flex: 1 }}>{t('btn_cancel')}</button>
          <button className="btn-primary responsive-btn" onClick={handleSubmit} disabled={submitting} style={{ flex: 1.2, background: '#DC2626', boxShadow: 'none' }}>{submitting ? 'Sending...' : t('btn_submit')}</button>
        </div>
      </div>
    </div>
  );
}

function EarningsModal({ orders, orderLogisticsMap = {}, onClose }) {
  const { t } = useContext(LanguageContext);
  const history = orders
    .filter(o => o.status === 'delivered')
    .sort((a, b) => (b.deliveredAt?.seconds || 0) - (a.deliveredAt?.seconds || 0));

  const getSettledPayout = (order) => {
    if (Number(order.deliveryFee) > 0) return calculateRiderPayout(order.deliveryFee);
    return (orderLogisticsMap[order.id] || getQuickOrderLogistics(order)).riderPayout;
  };

  const totalSettled = history.reduce((sum, o) => sum + getSettledPayout(o), 0);

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(4px)', zIndex: 11000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem' }}>
      <div className="dashboard-card" style={{ padding: 0, width: '100%', maxWidth: '520px', maxHeight: '82vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1.25rem 1.5rem', borderBottom: '1px solid #E2E8F0', background: '#0F172A', color: '#FFFFFF' }}>
          <div>
            <h2 style={{ fontSize: '1.08rem', fontWeight: '700', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Briefcase size={18} color="#34D399" /> {t('earnings_history')}
            </h2>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.78rem', color: '#94A3B8' }}>
              {history.length} settled dispatches • ₹{totalSettled} verified payouts
            </p>
          </div>
          <button onClick={onClose} style={{ background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: '8px', padding: '0.35rem', cursor: 'pointer', color: '#FFFFFF', display: 'flex' }}><X size={18} /></button>
        </div>
        <div style={{ overflowY: 'auto', flex: 1, padding: '1rem 1.25rem' }}>
          {history.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#64748B' }}>
              <Briefcase size={32} color="#CBD5E1" style={{ margin: '0 auto 0.75rem' }} />
              <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: '500' }}>No completed settlements yet.</p>
            </div>
          ) : (
            history.map(order => (
              <div key={order.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.95rem 0.5rem', borderBottom: '1px solid #F1F5F9' }}>
                <div>
                  <div style={{ fontWeight: '700', color: '#0F172A', fontSize: '0.9rem' }}>Dispatch #{order.id.substring(0, 8).toUpperCase()}</div>
                  <div style={{ fontSize: '0.78rem', color: '#64748B', marginTop: '0.2rem' }}>
                    {order.deliveredAt ? new Date(order.deliveredAt.seconds * 1000).toLocaleDateString() : 'Settled'} • {order.businessName || 'HORECA Buyer'}
                  </div>
                </div>
                <div style={{ fontWeight: '700', color: '#15803D', background: '#F0FDF4', padding: '4px 10px', borderRadius: '8px', border: '1px solid #BBF7D0' }}>
                  + ₹{getSettledPayout(order)}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function DeliveryPaymentModal({ order, resolvedLogistics, onClose, onConfirm }) {
  const { t } = useContext(LanguageContext);
  const [paymentPhoto, setPaymentPhoto] = useState(null);
  const [isUploading, setIsUploading] = useState(false);

  const logistics = resolvedLogistics || getQuickOrderLogistics(order);
  const riderEarnings = logistics.riderPayout;
  const isCOD = order.paymentMethod === 'cod' || order.paymentMethod === 'pay_on_delivery';

  const handlePhotoCapture = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setPaymentPhoto(await compressImageFile(file, EVIDENCE_PHOTO));
    } catch (err) {
      notifyRider(err.message, 'error');
    }
  };

  const handleSubmit = async () => {
    if (isCOD && !paymentPhoto) {
      notifyRider('Pay on Delivery requires uploading a Cash/UPI payment receipt photo.', 'error');
      return;
    }
    setIsUploading(true);
    await onConfirm(paymentPhoto, riderEarnings);
    setIsUploading(false);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(4px)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem' }}>
      <div className="dashboard-card responsive-pad" style={{ padding: '2rem', maxWidth: '500px', width: '100%', maxHeight: '90vh', overflowY: 'auto' }}>
        <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
          <div style={{ width: '52px', height: '52px', background: '#ECFDF5', borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 0.9rem', border: '1px solid #A7F3D0' }}>
            <CheckCircle2 size={26} color="#059669" />
          </div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: '700', color: '#0F172A', margin: 0 }}>{t('confirm_delivery')}</h2>
          <p style={{ color: '#64748B', marginTop: '0.4rem', fontSize: '0.88rem' }}>Verify buyer drop-off to release instant settlement.</p>
        </div>

        <div style={{ background: 'linear-gradient(135deg, #0F172A 0%, #0F766E 100%)', padding: '1.4rem', borderRadius: '14px', marginBottom: '1.5rem', textAlign: 'center', color: '#FFFFFF' }}>
          <p style={{ color: '#A7F3D0', marginBottom: '0.25rem', fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Net Rider Settlement</p>
          <p style={{ fontSize: '2.4rem', fontWeight: '800', margin: 0, letterSpacing: '-0.02em' }}>₹{riderEarnings}</p>
          <p style={{ fontSize: '0.78rem', color: '#CBD5E1', marginTop: '0.35rem', marginBottom: 0 }}>90% Driver Share • Base Fare + Corridor Bonus</p>
        </div>

        {isCOD ? (
          <div style={{ marginBottom: '1.75rem' }}>
            <div style={{ background: '#FFF7ED', border: '1px solid #FED7AA', padding: '0.95rem 1rem', borderRadius: '10px', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
              <IndianRupee size={20} color="#C2410C" />
              <div style={{ flex: 1 }}>
                <p style={{ color: '#9A3412', fontWeight: '700', fontSize: '0.92rem', margin: 0 }}>Collect Payment: ₹{order.totalAmount}</p>
                <p style={{ fontSize: '0.78rem', color: '#C2410C', margin: '0.15rem 0 0 0' }}>Customer settles via Cash or UPI at drop-off</p>
              </div>
            </div>
            <label style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '1.75rem', border: '1.5px dashed #CBD5E1', borderRadius: '12px', cursor: 'pointer', background: paymentPhoto ? '#F0FDF4' : '#F8FAFC', transition: 'all 0.2s' }}>
              <Camera size={24} color="#0F766E" style={{ marginBottom: '0.5rem' }} />
              <span style={{ color: '#334155', fontWeight: '600', fontSize: '0.88rem' }}>{paymentPhoto ? 'Payment Proof Attached' : t('upload_proof')}</span>
              <input type="file" accept="image/*" capture="environment" onChange={handlePhotoCapture} style={{ display: 'none' }} />
            </label>
            {paymentPhoto && <img src={paymentPhoto} alt="Proof" style={{ width: '100%', height: '150px', objectFit: 'cover', marginTop: '1rem', borderRadius: '10px', border: '1px solid #E2E8F0' }} />}
          </div>
        ) : (
          <div style={{ marginBottom: '1.75rem', padding: '1rem', background: '#EFF6FF', borderRadius: '10px', border: '1px solid #BFDBFE', display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <CreditCard size={20} color="#2563EB" />
            <div style={{ textAlign: 'left' }}>
              <p style={{ color: '#1E3A8A', fontWeight: '700', fontSize: '0.9rem', margin: 0 }}>Pre-Paid Escrow Order</p>
              <p style={{ color: '#3B82F6', fontSize: '0.8rem', margin: '0.15rem 0 0 0' }}>Do not collect cash. Handover cargo to buyer directly.</p>
            </div>
          </div>
        )}

        <div className="responsive-btn-container" style={{ display: 'flex', gap: '0.85rem' }}>
          <button onClick={onClose} className="btn-secondary responsive-btn" style={{ flex: 1 }}>{t('btn_cancel')}</button>
          <button onClick={handleSubmit} disabled={isUploading || (isCOD && !paymentPhoto)} className="btn-primary responsive-btn" style={{ flex: 1.5 }}>{isUploading ? 'Settling...' : t('btn_finish')}</button>
        </div>
      </div>
    </div>
  );
}

// ==========================================
// 4. QR SCANNER + VERIFICATION MODAL
// ==========================================
function VerificationModal({ order, onClose, onVerify, riderData }) {
  const { t } = useContext(LanguageContext);
  const [scannedData, setScannedData] = useState(null);
  const [manualSealInput, setManualSealInput] = useState('');

  const [checklist, setChecklist] = useState({
    freshness: false, packaging: false, quantity: false, noticeable_damage: false,
    temperature_check: false, color_check: false, no_pests: false, labeling_correct: false
  });

  const [photos, setPhotos] = useState([]);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    let scanner = null;

    const initScanner = () => {
      const element = document.getElementById('qr-reader');
      if (element && !scanner) {
        scanner = new Html5QrcodeScanner('qr-reader', {
          fps: 10,
          qrbox: { width: 250, height: 250 },
          aspectRatio: 1.0,
          supportedScanTypes: [0, 1]
        }, false);

        scanner.render(
          (decodedText) => {
            try {
              const data = JSON.parse(decodedText);
              const expectedFarm = (order.farmName || order.items?.[0]?.farmName || '').toLowerCase();
              const matchesOrder =
                data.orderId === order.id ||
                data.id === order.id ||
                (order.farmerId && data.farmerId === order.farmerId) ||
                (expectedFarm && data.farmName && data.farmName.toLowerCase() === expectedFarm) ||
                (order.items || []).some(it => it.id === data.id || it.listingId === data.listingId);

              if (!matchesOrder) {
                notifyRider('Scanned QR code belongs to a different farm or order.', 'error');
                return;
              }
              setScannedData(data);
              scanner.clear().catch(() => {});
              notifyRider('Farm QR custody seal verified.');
            } catch {
              notifyRider('Invalid QR code format! Must be a KhetFlow JSON seal.', 'error');
            }
          },
          () => {}
        );
      }
    };

    const timer = setTimeout(initScanner, 200);

    return () => {
      clearTimeout(timer);
      if (scanner) {
        scanner.clear().catch(err => console.error('Scanner cleanup error', err));
      }
    };
  }, [order]);

  const handleManualVerification = (e) => {
    e.preventDefault();
    const cleaned = manualSealInput.trim().toLowerCase();
    if (!cleaned) {
      notifyRider('Enter the Order ID or SHA-256 seal prefix from the crate label.', 'error');
      return;
    }
    const validSeals = [
      order.sha256Seal,
      ...(order.items || []).map(it => it.sha256Seal)
    ].filter(Boolean).map(s => s.toLowerCase());

    const isMatch =
      cleaned === order.id.toLowerCase() ||
      cleaned === order.id.slice(0, 8).toLowerCase() ||
      validSeals.some(s => s.startsWith(cleaned) && cleaned.length >= 8);

    if (!isMatch) {
      notifyRider('Entered code does not match this dispatch seal.', 'error');
      return;
    }

    const firstItem = order?.items?.[0] || {};
    setScannedData({
      orderId: order.id,
      id: firstItem.id || order.id,
      name: firstItem.name || 'Verified Produce',
      farmName: order.farmName || firstItem.farmName || 'Verified Farm',
      grade: firstItem.grade || 'B',
      quantity: firstItem.cartQuantity || firstItem.quantity || order.totalItems || 0,
      sha256Seal: firstItem.sha256Seal || order.sha256Seal || ''
    });
    notifyRider('Crate reference matched.');
  };

  const handlePhotoCapture = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (photos.length + files.length > MAX_CARGO_PHOTOS) {
      notifyRider(`You can add up to ${MAX_CARGO_PHOTOS} photos.`, 'error');
    }
    try {
      const added = await Promise.all(files.slice(0, MAX_CARGO_PHOTOS - photos.length).map((file) => compressImageFile(file, EVIDENCE_PHOTO)));
      setPhotos(prev => [...prev, ...added].slice(0, MAX_CARGO_PHOTOS));
    } catch (err) {
      notifyRider(err.message, 'error');
    }
  };

  const handleVerify = async () => {
    if (!scannedData) { notifyRider('Please scan or verify the crate QR code first.', 'error'); return; }
    if (!Object.values(checklist).every(v => v)) { notifyRider('Please complete the entire 8-point quality checklist.', 'error'); return; }
    if (photos.length === 0) { notifyRider('Please capture at least one inspection photo.', 'error'); return; }

    try {
      await addDoc(collection(db, 'verifications'), {
        orderId: order.id,
        riderId: riderData.uid,
        riderName: riderData.riderName,
        scannedProduct: scannedData,
        checklist: checklist,
        photos: photos,
        notes: notes,
        timestamp: serverTimestamp(),
        status: 'verified'
      });

      await updateDoc(doc(db, 'orders', order.id), {
        status: 'picked',
        verificationCompleted: true,
        verificationPhotos: photos,
        verificationNotes: notes,
        updatedAt: serverTimestamp()
      });

      notifyRider('Quality inspection verified — cargo is In Transit.');
      onVerify();
    } catch (error) {
      notifyRider('Error verifying cargo: ' + error.message, 'error');
    }
  };

  const checkListConfig = [
    { key: 'freshness', label: 'Freshness Check', icon: <Leaf size={16} /> },
    { key: 'packaging', label: 'Packaging Secure', icon: <Box size={16} /> },
    { key: 'quantity', label: 'Weight Verified', icon: <MapPin size={16} /> },
    { key: 'noticeable_damage', label: 'No Damage', icon: <Search size={16} /> },
    { key: 'temperature_check', label: 'Temperature', icon: <Thermometer size={16} /> },
    { key: 'color_check', label: 'Color Natural', icon: <Sun size={16} /> },
    { key: 'no_pests', label: 'No Pests', icon: <Bug size={16} /> },
    { key: 'labeling_correct', label: 'Labels OK', icon: <Tag size={16} /> }
  ];

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000, padding: '1.5rem' }}>
      <div className="dashboard-card" style={{ padding: '0', maxWidth: '620px', width: '100%', maxHeight: '90vh', overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'sticky', top: 0, background: '#FFFFFF', zIndex: 10 }}>
          <div>
            <h2 style={{ fontSize: '1.15rem', fontWeight: '700', color: '#0F172A', margin: 0 }}>{t('quality_check')}</h2>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.82rem', color: '#64748B' }}>SHA-256 Crate Verification & Custody Check</p>
          </div>
          <button onClick={onClose} style={{ background: '#F1F5F9', border: 'none', borderRadius: '8px', padding: '0.35rem', color: '#475569', cursor: 'pointer', display: 'flex' }}><X size={18} /></button>
        </div>

        <div style={{ padding: '1.5rem' }}>
          {!scannedData ? (
            <div style={{ textAlign: 'center', padding: '1.75rem', background: '#F8FAFC', borderRadius: '14px', border: '1.5px dashed #CBD5E1' }}>
              <QrCode size={36} color="#0F766E" style={{ margin: '0 auto 0.75rem' }} />
              <h3 style={{ fontSize: '1rem', marginBottom: '0.4rem', fontWeight: '700', color: '#0F172A' }}>Step 1: Scan Farm SHA-256 QR</h3>
              <p style={{ color: '#64748B', marginBottom: '1.1rem', fontSize: '0.84rem' }}>Align camera with the sealed crate label</p>
              <div id="qr-reader" style={{ borderRadius: '10px', margin: '0 auto', maxWidth: '300px', overflow: 'hidden' }}></div>
              <form onSubmit={handleManualVerification} style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem', maxWidth: '320px', marginLeft: 'auto', marginRight: 'auto' }}>
                <input
                  type="text"
                  className="form-input"
                  placeholder={`Enter #${order.id.slice(0, 8).toUpperCase()} or SHA seal`}
                  value={manualSealInput}
                  onChange={(e) => setManualSealInput(e.target.value)}
                  style={{ fontSize: '0.78rem', padding: '0.55rem 0.7rem' }}
                />
                <button type="submit" className="btn-secondary" style={{ whiteSpace: 'nowrap', padding: '0.55rem 0.85rem', fontSize: '0.78rem' }}>
                  Verify Code
                </button>
              </form>
            </div>
          ) : (
            <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: '12px', padding: '1.25rem', marginBottom: '1.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                <CheckCircle2 size={22} color="#16A34A" />
                <div>
                  <h3 style={{ fontSize: '0.95rem', fontWeight: '700', color: '#0F172A', margin: 0 }}>Farm Batch Cryptographically Verified</h3>
                  <p style={{ margin: 0, fontSize: '0.8rem', color: '#15803D', fontWeight: '500' }}>{scannedData.farmName}</p>
                </div>
              </div>
              <div className="responsive-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem', fontSize: '0.85rem' }}>
                <div style={{ background: 'white', padding: '0.75rem', borderRadius: '8px', border: '1px solid #DCFCE7' }}>
                  <span style={{ color: '#64748B', display: 'block', fontSize: '0.72rem', fontWeight: '600', marginBottom: '0.2rem' }}>COMMODITY</span>
                  <span style={{ fontWeight: '700', color: '#0F172A' }}>{scannedData.name}</span>
                </div>
                <div style={{ background: 'white', padding: '0.75rem', borderRadius: '8px', border: '1px solid #DCFCE7' }}>
                  <span style={{ color: '#64748B', display: 'block', fontSize: '0.72rem', fontWeight: '600', marginBottom: '0.2rem' }}>GRADE</span>
                  <span style={{ fontWeight: '700', color: '#0F172A' }}>Grade {scannedData.grade}</span>
                </div>
                <div style={{ background: 'white', padding: '0.75rem', borderRadius: '8px', border: '1px solid #DCFCE7' }}>
                  <span style={{ color: '#64748B', display: 'block', fontSize: '0.72rem', fontWeight: '600', marginBottom: '0.2rem' }}>WEIGHT</span>
                  <span style={{ fontWeight: '700', color: '#0F172A' }}>{scannedData.quantity} kg</span>
                </div>
              </div>
            </div>
          )}

          {scannedData && (
            <div style={{ marginBottom: '1.75rem' }}>
              <h3 style={{ fontSize: '0.95rem', marginBottom: '0.9rem', fontWeight: '700', color: '#0F172A' }}>Step 2: 8-Point Quality Inspection</h3>
              <div className="responsive-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: '0.65rem' }}>
                {checkListConfig.map((item) => (
                  <label key={item.key} style={{
                    display: 'flex', alignItems: 'center', padding: '0.7rem 0.8rem',
                    background: checklist[item.key] ? '#F0FDF4' : '#FFFFFF',
                    borderRadius: '10px', cursor: 'pointer',
                    border: checklist[item.key] ? '1px solid #86EFAC' : '1px solid #E2E8F0',
                    transition: 'all 0.2s', userSelect: 'none'
                  }}>
                    <input type="checkbox" checked={checklist[item.key]} onChange={(e) => setChecklist({ ...checklist, [item.key]: e.target.checked })} style={{ width: '16px', height: '16px', marginRight: '0.65rem', cursor: 'pointer', accentColor: '#16A34A' }} />
                    <span style={{ color: checklist[item.key] ? '#16A34A' : '#64748B', marginRight: '0.45rem', display: 'flex', alignItems: 'center' }}>{item.icon}</span>
                    <span style={{ fontSize: '0.84rem', fontWeight: '600', color: checklist[item.key] ? '#15803D' : '#334155' }}>{item.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {scannedData && (
            <div style={{ marginBottom: '1.5rem' }}>
              <h3 style={{ fontSize: '0.95rem', marginBottom: '0.75rem', fontWeight: '700', color: '#0F172A' }}>Step 3: Photographic Evidence</h3>
              <label style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '1.35rem', border: '1.5px dashed #CBD5E1', borderRadius: '10px', cursor: 'pointer', background: '#F8FAFC' }}>
                <Camera size={22} color="#0F766E" style={{ marginBottom: '0.4rem' }} />
                <span style={{ color: '#0F766E', fontWeight: '600', fontSize: '0.88rem' }}>Capture Verification Photos</span>
                <input type="file" accept="image/*" multiple capture="environment" onChange={handlePhotoCapture} style={{ display: 'none' }} />
              </label>
              {photos.length > 0 && (
                <div style={{ display: 'flex', gap: '0.65rem', marginTop: '0.85rem', overflowX: 'auto', paddingBottom: '0.25rem' }}>
                  {photos.map((photo, i) => (
                    <img key={i} src={photo} alt={`Evidence ${i}`} style={{ width: '62px', height: '62px', objectFit: 'cover', borderRadius: '8px', border: '1px solid #CBD5E1', flexShrink: 0 }} />
                  ))}
                </div>
              )}
            </div>
          )}

          {scannedData && (
            <div>
              <textarea className="form-input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Add internal logistics inspection notes (optional)..." rows="2" style={{ resize: 'none' }} />
            </div>
          )}
        </div>

        {scannedData && (
          <div style={{ padding: '1.25rem 1.5rem', borderTop: '1px solid #E2E8F0', background: '#F8FAFC', position: 'sticky', bottom: 0 }}>
            <button onClick={handleVerify} disabled={!Object.values(checklist).every(v => v) || photos.length === 0} className="btn-primary" style={{ width: '100%' }}>
              {Object.values(checklist).every(v => v) && photos.length > 0 ? 'Confirm Custody Transfer' : 'Complete Checklist & Photo to Continue'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// --- HANDSHAKE MODAL FOR TRUCK / MIDDLE-MILE DRIVERS ---
function HandshakeModal({ user, riderData, onClose, onConfirm }) {
  const [scannedData, setScannedData] = useState(null);
  const [manualOrderId, setManualOrderId] = useState('');
  const [isTransferring, setIsTransferring] = useState(false);

  useEffect(() => {
    let scanner = null;
    const initScanner = () => {
      const element = document.getElementById('handshake-qr-reader');
      if (element && !scanner) {
        element.innerHTML = '';
        scanner = new Html5QrcodeScanner('handshake-qr-reader', {
          fps: 10,
          qrbox: { width: 250, height: 250 },
          aspectRatio: 1.0,
          supportedScanTypes: [0, 1]
        }, false);
        scanner.render(
          (decodedText) => {
            try {
              const data = JSON.parse(decodedText);
              setScannedData(data);
              scanner.clear().catch(() => {});
            } catch {
              notifyRider('Invalid QR format! Must be a KhetFlow standard QR.', 'error');
            }
          },
          () => {}
        );
      }
    };
    const timer = setTimeout(initScanner, 250);
    return () => {
      clearTimeout(timer);
      if (scanner) scanner.clear().catch(err => console.error(err));
    };
  }, []);

  const handleManualLookup = async (e) => {
    e.preventDefault();
    const cleaned = manualOrderId.trim();
    if (!cleaned) {
      notifyRider('Enter the Order ID or QR code reference to transfer custody.', 'error');
      return;
    }
    try {
      const q = query(collection(db, 'orders'), where('status', '==', 'picked'));
      const snap = await getDocs(q);
      const match = snap.docs.find(d => d.id === cleaned || d.id.toLowerCase().startsWith(cleaned.toLowerCase()));
      if (!match) {
        notifyRider('No active In-Transit ("picked") order matched that reference.', 'error');
        return;
      }
      const oData = match.data();
      const firstItem = oData.items?.[0] || {};
      setScannedData({
        orderId: match.id,
        farmName: oData.farmName || firstItem.farmName || 'Verified Farm',
        farmerId: oData.farmerId || firstItem.farmerId || '',
        name: firstItem.name || 'Produce Cargo',
        quantity: oData.totalItems || firstItem.cartQuantity || 0
      });
    } catch (err) {
      notifyRider('Lookup failed: ' + err.message, 'error');
    }
  };

  const handleConfirm = async () => {
    if (!scannedData) return;
    setIsTransferring(true);
    try {
      await addDoc(collection(db, 'transfers'), {
        middleMileRiderId: user.uid,
        middleMileRiderName: riderData.riderName,
        scannedData: scannedData,
        timestamp: serverTimestamp()
      });

      const targetOrderId = scannedData.orderId || scannedData.id;
      let foundOrder = false;

      if (targetOrderId) {
        const directRef = doc(db, 'orders', targetOrderId);
        const directSnap = await getDoc(directRef);
        if (directSnap.exists() && directSnap.data().status === 'picked') {
          await updateDoc(directRef, {
            riderId: user.uid,
            riderName: riderData.riderName,
            riderPhone: riderData.phone || '',
            vehicleType: riderData.vehicleType || 'truck',
            transferredAt: serverTimestamp()
          });
          foundOrder = true;
        }
      }

      if (!foundOrder) {
        const q = query(collection(db, 'orders'), where('status', '==', 'picked'));
        const snapshot = await getDocs(q);
        for (const document of snapshot.docs) {
          const oData = document.data();
          const matchesFarmer =
            (scannedData.farmerId && (oData.farmerId === scannedData.farmerId || (oData.items && oData.items.some(i => i.farmerId === scannedData.farmerId)))) ||
            (scannedData.farmName && oData.farmName === scannedData.farmName);
          if (matchesFarmer) {
            await updateDoc(doc(db, 'orders', document.id), {
              riderId: user.uid,
              riderName: riderData.riderName,
              riderPhone: riderData.phone || '',
              vehicleType: riderData.vehicleType || 'truck',
              transferredAt: serverTimestamp()
            });
            foundOrder = true;
            if (targetOrderId) break;
          }
        }
      }

      if (!foundOrder) {
        notifyRider('No active In-Transit order matched this QR seal.', 'error');
        setIsTransferring(false);
        return;
      }

      notifyRider('Custody transferred successfully.');
      onConfirm();
    } catch (err) {
      notifyRider('Error transferring custody: ' + err.message, 'error');
    }
    setIsTransferring(false);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000, padding: '1.5rem' }}>
      <div className="dashboard-card" style={{ padding: '0', maxWidth: '500px', width: '100%', maxHeight: '90vh', overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'sticky', top: 0, background: '#FFFFFF', zIndex: 10 }}>
          <div>
            <h2 style={{ fontSize: '1.15rem', fontWeight: '700', color: '#0F172A', margin: 0 }}>Middle-Mile Custody Handoff</h2>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.82rem', color: '#64748B' }}>Scan crate QR to assume transit custody</p>
          </div>
          <button onClick={onClose} style={{ background: '#F1F5F9', border: 'none', borderRadius: '8px', padding: '0.35rem', color: '#475569', cursor: 'pointer', display: 'flex' }}><X size={18} /></button>
        </div>

        <div style={{ padding: '1.5rem' }}>
          {!scannedData ? (
            <div style={{ textAlign: 'center', padding: '1.75rem', background: '#F8FAFC', borderRadius: '14px', border: '1.5px dashed #CBD5E1' }}>
              <QrCode size={36} color="#0F766E" style={{ margin: '0 auto 0.75rem' }} />
              <h3 style={{ fontSize: '1rem', marginBottom: '0.4rem', fontWeight: '700', color: '#0F172A' }}>Scan Handoff QR</h3>
              <p style={{ color: '#64748B', marginBottom: '1.1rem', fontSize: '0.84rem' }}>Scan the Order QR seal from the farmer or first-mile partner</p>
              <div id="handshake-qr-reader" style={{ borderRadius: '10px', margin: '0 auto', maxWidth: '300px', overflow: 'hidden' }}></div>
              <form onSubmit={handleManualLookup} style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem', maxWidth: '320px', marginLeft: 'auto', marginRight: 'auto' }}>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Enter In-Transit Order ID"
                  value={manualOrderId}
                  onChange={(e) => setManualOrderId(e.target.value)}
                  style={{ fontSize: '0.78rem', padding: '0.55rem 0.7rem' }}
                />
                <button type="submit" className="btn-secondary" style={{ whiteSpace: 'nowrap', padding: '0.55rem 0.85rem', fontSize: '0.78rem' }}>
                  Find Order
                </button>
              </form>
            </div>
          ) : (
            <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: '12px', padding: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                <CheckCircle2 size={22} color="#16A34A" />
                <div>
                  <h3 style={{ fontSize: '0.95rem', fontWeight: '700', color: '#0F172A', margin: 0 }}>Cargo Verified</h3>
                  <p style={{ margin: 0, fontSize: '0.8rem', color: '#15803D' }}>Ready for middle-mile custody transfer</p>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '0.6rem', fontSize: '0.85rem' }}>
                <div style={{ background: 'white', padding: '0.75rem', borderRadius: '8px', border: '1px solid #DCFCE7' }}>
                  <span style={{ color: '#64748B', display: 'block', fontSize: '0.72rem', fontWeight: '700', marginBottom: '0.2rem' }}>ORIGIN FARM</span>
                  <span style={{ fontWeight: '700', color: '#0F172A' }}>{scannedData.farmName || 'Unknown Farm'}</span>
                </div>
                <div style={{ background: 'white', padding: '0.75rem', borderRadius: '8px', border: '1px solid #DCFCE7', display: 'flex', justifyContent: 'space-between' }}>
                  <div>
                    <span style={{ color: '#64748B', display: 'block', fontSize: '0.72rem', fontWeight: '700', marginBottom: '0.2rem' }}>COMMODITY</span>
                    <span style={{ fontWeight: '700', color: '#0F172A' }}>{scannedData.name}</span>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span style={{ color: '#64748B', display: 'block', fontSize: '0.72rem', fontWeight: '700', marginBottom: '0.2rem' }}>WEIGHT</span>
                    <span style={{ fontWeight: '700', color: '#0F172A' }}>{scannedData.quantity} kg</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {scannedData && (
          <div style={{ padding: '1.25rem 1.5rem', borderTop: '1px solid #E2E8F0', background: '#F8FAFC', position: 'sticky', bottom: 0 }}>
            <button onClick={handleConfirm} disabled={isTransferring} className="btn-primary" style={{ width: '100%' }}>
              {isTransferring ? 'Transferring Custody...' : 'Confirm Custody Transfer'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// --- LIVE TRACKING MAP MODAL (FIXED OSM + OSRM ROAD ROUTE) ---
function LiveTrackingModal({ order, logisticsInfo, onClose }) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const layersRef = useRef([]);
  const [routeMeta, setRouteMeta] = useState(() => logisticsInfo || getQuickOrderLogistics(order));

  const getStatusIndex = () => {
    if (order.status === 'pending' && !order.readyForPickup) return 0;
    if (order.status === 'pending' && order.readyForPickup) return 1;
    if (order.status === 'accepted') return 1;
    if (order.status === 'picked') return 2;
    if (order.status === 'delivered') return 3;
    return 0;
  };

  const statusIndex = getStatusIndex();
  const progressPercent = statusIndex === 0 ? 10 : statusIndex === 1 ? 33 : statusIndex === 2 ? 66 : 100;
  const isFarmerDriving = order.farmerSelfDelivery;

  useEffect(() => {
    let cancelled = false;
    estimateOrderLogistics(order).then((res) => {
      if (!cancelled) setRouteMeta(res);
    });
    return () => { cancelled = true; };
  }, [order]);

  useEffect(() => {
    let isMounted = true;
    const initMap = () => {
      if (!isMounted || mapRef.current || !mapContainerRef.current || !window.L) return;

      const map = window.L.map(mapContainerRef.current, { zoomControl: false }).setView([26.1500, 91.7400], 12);

      window.L.tileLayer(OSM_TILE_URL, {
        attribution: OSM_ATTRIBUTION,
        maxZoom: 19
      }).addTo(map);

      window.L.control.zoom({ position: 'topright' }).addTo(map);
      mapRef.current = map;
      setTimeout(() => { if (mapRef.current) mapRef.current.invalidateSize(); }, 250);
    };

    loadLeafletAssets(initMap);

    return () => {
      isMounted = false;
      if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !window.L) return;

    layersRef.current.forEach((l) => map.removeLayer(l));
    layersRef.current = [];

    const pts = Array.isArray(routeMeta?.geometry) && routeMeta.geometry.length >= 2
      ? routeMeta.geometry
      : [routeMeta.originCoords, routeMeta.destCoords];

    const halo = window.L.polyline(pts, {
      color: '#0F172A',
      weight: 7,
      opacity: 0.14,
      lineCap: 'round',
      lineJoin: 'round'
    }).addTo(map);
    const roadLine = window.L.polyline(pts, {
      color: '#0F766E',
      weight: 4.5,
      opacity: 0.94,
      lineCap: 'round',
      lineJoin: 'round',
      dashArray: routeMeta?.source === 'estimate' ? '8, 6' : null
    }).addTo(map);
    layersRef.current.push(halo, roadLine);

    const originIcon = window.L.divIcon({
      html: `<div style="background:#2563EB;width:16px;height:16px;border-radius:50%;border:3px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.3);"></div>`,
      className: '', iconSize: [16, 16], iconAnchor: [8, 8]
    });
    const om = window.L.marker(routeMeta.originCoords, { icon: originIcon })
      .addTo(map)
      .bindPopup(`<b>Pickup:</b> ${order.farmName || 'Farm Origin'}<br/>${order.farmAddress || ''}`);

    const destIcon = window.L.divIcon({
      html: `<div style="background:#16A34A;width:16px;height:16px;border-radius:50%;border:3px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.3);"></div>`,
      className: '', iconSize: [16, 16], iconAnchor: [8, 8]
    });
    const dm = window.L.marker(routeMeta.destCoords, { icon: destIcon })
      .addTo(map)
      .bindPopup(`<b>Drop-Off:</b> ${order.businessName || 'HORECA Buyer'}<br/>${order.deliveryAddress || ''}`);

    const vertexIdx = Math.min(pts.length - 1, Math.max(0, Math.round((pts.length - 1) * (progressPercent / 100))));
    const truckPos = pts[vertexIdx];
    const truckIcon = window.L.divIcon({
      html: `<div style="background:#0F172A;border:2.5px solid #34D399;border-radius:50%;width:34px;height:34px;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(15,23,42,0.35);"><span style="font-size:15px;">${isFarmerDriving ? '🧑' : '🚛'}</span></div>`,
      className: '', iconSize: [34, 34], iconAnchor: [17, 17]
    });
    const tm = window.L.marker(truckPos, { icon: truckIcon }).addTo(map);
    layersRef.current.push(om, dm, tm);

    map.fitBounds(window.L.latLngBounds(pts), {
      paddingTopLeft: [44, 44],
      paddingBottomRight: [44, 150],
      maxZoom: 14
    });
  }, [routeMeta, progressPercent, isFarmerDriving, order.farmName, order.farmAddress, order.businessName, order.deliveryAddress]);

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.72)', backdropFilter: 'blur(6px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 20000, padding: '1.25rem'
    }}>
      <div className="dashboard-card corporate-map" style={{ maxWidth: '820px', width: '100%', overflow: 'hidden', display: 'flex', flexDirection: 'column', padding: 0 }}>
        <div style={{ padding: '1.2rem 1.5rem', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#0F172A', color: '#FFFFFF' }}>
          <div>
            <h2 style={{ fontSize: '1.1rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
              Live Dispatch Telemetry
            </h2>
            <p style={{ color: '#94A3B8', fontSize: '0.8rem', margin: '0.2rem 0 0 0' }}>
              Ref: #{order.id.substring(0, 8).toUpperCase()} • {routeMeta.distanceKm} km (~{routeMeta.durationMin} min road route) • Payout ₹{routeMeta.riderPayout}
            </p>
          </div>
          <button onClick={onClose} style={{ background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: '8px', padding: '0.35rem', color: '#FFFFFF', cursor: 'pointer', display: 'flex' }}><X size={18} /></button>
        </div>

        <div style={{ position: 'relative', width: '100%', height: '380px', background: '#E2E8F0', overflow: 'hidden' }}>
          <div ref={mapContainerRef} style={{ position: 'absolute', inset: 0, zIndex: 1, minHeight: '100%' }}></div>

          <div style={{ position: 'absolute', bottom: '1rem', left: '1rem', right: '1rem', zIndex: 450, background: 'rgba(255,255,255,0.96)', backdropFilter: 'blur(8px)', borderRadius: '14px', padding: '1.25rem 1.5rem 2rem', boxShadow: '0 8px 24px rgba(15,23,42,0.12)', border: '1px solid #E2E8F0' }}>
            <div style={{ position: 'relative', width: '100%', height: '12px' }}>
              <div style={{ position: 'absolute', top: '50%', left: 0, right: 0, borderTop: '3px dashed #CBD5E1', transform: 'translateY(-50%)' }}></div>
              <div style={{ position: 'absolute', top: '50%', left: 0, height: '4px', width: `${progressPercent}%`, background: 'linear-gradient(90deg, #0F766E, #16A34A)', borderRadius: '4px', transform: 'translateY(-50%)', transition: 'width 1s ease' }}></div>

              {[0, 33, 66, 100].map((pos) => (
                <div key={pos} style={{ position: 'absolute', top: '50%', left: `${pos}%`, transform: 'translate(-50%, -50%)', width: '13px', height: '13px', borderRadius: '50%', background: progressPercent >= pos ? '#0F766E' : '#FFFFFF', border: `2.5px solid ${progressPercent >= pos ? '#0F766E' : '#CBD5E1'}` }}></div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.75rem', fontSize: '0.7rem', fontWeight: '700', color: '#334155', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
              <span>Dispatched</span>
              <span>At Farm</span>
              <span>In Transit</span>
              <span>Delivered</span>
            </div>
          </div>
        </div>

        <div style={{ padding: '1.25rem 1.5rem', background: '#FFFFFF', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1.25rem', borderTop: '1px solid #E2E8F0' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{ padding: '0.65rem', background: '#F0FDFA', borderRadius: '10px', border: '1px solid #CCFBF1', color: '#0F766E' }}><Package size={20} /></div>
            <div>
              <p style={{ fontSize: '0.7rem', color: '#64748B', fontWeight: '700', margin: '0 0 0.15rem 0', textTransform: 'uppercase' }}>Cargo Load</p>
              <p style={{ fontSize: '0.94rem', color: '#0F172A', fontWeight: '700', margin: 0 }}>{order.totalItems || order.items?.reduce((acc, i) => acc + (i.cartQuantity || 1), 0) || 15} kg Grade B/C Produce</p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{ padding: '0.65rem', background: '#F0FDF4', borderRadius: '10px', border: '1px solid #BBF7D0', color: '#16A34A' }}><ShieldCheck size={20} /></div>
            <div>
              <p style={{ fontSize: '0.7rem', color: '#64748B', fontWeight: '700', margin: '0 0 0.15rem 0', textTransform: 'uppercase' }}>Escrow Telemetry</p>
              <p style={{ fontSize: '0.94rem', color: '#0F172A', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.35rem', margin: 0 }}>
                <CheckCircle2 size={16} color="#16A34A" /> SHA-256 Network Tracked
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ==========================================
// 5. LANDING PAGE (CORPORATE ENTERPRISE UI)
// ==========================================
function RiderLanding() {
  const navigate = useNavigate();
  const { t } = useContext(LanguageContext);

  return (
    <div style={{ minHeight: '100vh', position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      <AnimatedBackground />

      {/* Corporate Navbar */}
      <header className="landing-nav" style={{
        position: 'sticky', top: 0, zIndex: 30,
        background: 'rgba(255, 255, 255, 0.88)', backdropFilter: 'blur(12px)',
        borderBottom: '1px solid #E2E8F0', padding: '0.9rem 2rem'
      }}>
        <div style={{ maxWidth: '1120px', margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'linear-gradient(135deg, #0F766E, #16A34A)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF', boxShadow: '0 2px 8px rgba(15,118,110,0.28)' }}>
              <Truck size={19} />
            </div>
            <div>
              <span style={{ fontWeight: '800', fontSize: '1.05rem', color: '#0F172A', letterSpacing: '-0.02em' }}>KhetFlow</span>
              <span style={{ fontWeight: '700', fontSize: '1.05rem', color: '#0F766E', marginLeft: '0.25rem' }}>Logistics</span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <LanguageToggle />
            <button onClick={() => navigate('/login')} className="btn-secondary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.8rem' }}>{t('login')}</button>
            <button onClick={() => navigate('/register')} className="btn-primary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.8rem' }}>{t('register')}</button>
          </div>
        </div>
      </header>

      {/* Main Hero */}
      <main className="landing-container" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '3rem 1.5rem 4rem' }}>
        <div style={{ maxWidth: '1060px', width: '100%', textAlign: 'center', position: 'relative', zIndex: 10 }}>
          <div className="landing-badge" style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
            background: '#FFFFFF', padding: '0.45rem 1rem', borderRadius: '999px',
            border: '1px solid #CBD5E1', marginBottom: '1.5rem', color: '#0F766E',
            fontSize: '0.78rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.06em',
            boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)'
          }}>
            <Zap size={14} color="#16A34A" /> {t('fastest_growing')}
          </div>

          <h1 className="responsive-text" style={{
            fontSize: 'clamp(2.4rem, 5vw, 3.85rem)', fontWeight: '800', marginBottom: '1rem',
            color: '#0F172A', letterSpacing: '-0.03em', lineHeight: 1.12
          }}>
            {t('hero_title_pre')}<span style={{ color: '#0F766E' }}>{t('hero_title_hl')}</span>
          </h1>

          <p className="responsive-sub" style={{
            fontSize: '1.08rem', color: '#475569', margin: '0 auto 2.25rem',
            maxWidth: '660px', lineHeight: 1.65, fontWeight: '400'
          }}>
            {t('hero_desc')}
          </p>

          <div className="responsive-btn-container" style={{ display: 'flex', gap: '0.85rem', justifyContent: 'center', flexWrap: 'wrap', marginBottom: '3rem' }}>
            <button onClick={() => navigate('/login')} className="btn-primary responsive-btn" style={{ minWidth: '190px', padding: '0.88rem 1.75rem', fontSize: '0.95rem' }}>
              {t('login_console_cta')} <ArrowRight size={16} />
            </button>
            <button onClick={() => navigate('/register')} className="btn-secondary responsive-btn" style={{ minWidth: '190px', padding: '0.88rem 1.75rem', fontSize: '0.95rem' }}>
              {t('become_rider')}
            </button>
          </div>

          {/* 3 Enterprise Feature Pillars */}
          <div className="landing-features" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.25rem', marginBottom: '2.5rem' }}>
            {[
              { label: t('pillar_1_label'), value: t('pillar_1_val'), icon: <IndianRupee size={22} color="#15803D" />, bg: '#F0FDF4', desc: t('pillar_1_desc') },
              { label: t('pillar_2_label'), value: t('pillar_2_val'), icon: <Map size={22} color="#0F766E" />, bg: '#F0FDFA', desc: t('pillar_2_desc') },
              { label: t('pillar_3_label'), value: t('pillar_3_val'), icon: <ShieldCheck size={22} color="#2563EB" />, bg: '#EFF6FF', desc: t('pillar_3_desc') }
            ].map((stat, i) => (
              <div key={i} className="dashboard-card feature-card" style={{ padding: '1.6rem', textAlign: 'left' }}>
                <div className="feature-icon-wrapper" style={{ width: '44px', height: '44px', borderRadius: '12px', background: stat.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem' }}>
                  {stat.icon}
                </div>
                <div className="feature-val" style={{ fontSize: '1.15rem', fontWeight: '700', color: '#0F172A', marginBottom: '0.2rem' }}>{stat.value}</div>
                <div className="feature-lbl" style={{ color: '#0F766E', fontSize: '0.8rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.45rem' }}>{stat.label}</div>
                <div className="feature-desc" style={{ color: '#64748B', fontSize: '0.85rem', lineHeight: 1.5 }}>{stat.desc}</div>
              </div>
            ))}
          </div>

          {/* MILK RUN ADVANTAGE BANNER */}
          <div className="milk-run-banner" style={{
            background: 'linear-gradient(135deg, #0F172A 0%, #115E59 100%)',
            borderRadius: '20px', padding: '2.5rem', textAlign: 'left', color: 'white',
            display: 'flex', flexDirection: 'column', gap: '1.75rem',
            boxShadow: '0 20px 40px -12px rgba(15, 23, 42, 0.3)', position: 'relative', overflow: 'hidden'
          }}>
            <div style={{ position: 'absolute', top: '-90px', right: '-90px', width: '280px', height: '280px', background: 'rgba(52, 211, 153, 0.14)', borderRadius: '50%', filter: 'blur(45px)', pointerEvents: 'none' }}></div>

            <div className="milk-run-header" style={{ display: 'flex', alignItems: 'center', gap: '1rem', position: 'relative', zIndex: 10 }}>
              <div className="milk-run-icon-bg" style={{ background: 'rgba(255,255,255,0.1)', padding: '0.85rem', borderRadius: '14px', border: '1px solid rgba(255,255,255,0.18)' }}>
                <Layers size={28} color="#34D399" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.65rem', fontWeight: '800', letterSpacing: '-0.02em' }}>{t('milkrun_title')}</h3>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.98rem', color: '#A7F3D0', fontWeight: '600' }}>{t('milkrun_sub')}</p>
              </div>
            </div>

            <div className="milk-run-card" style={{ background: 'rgba(255,255,255,0.06)', padding: '1.35rem', borderRadius: '14px', border: '1px solid rgba(255,255,255,0.12)', position: 'relative', zIndex: 10 }}>
              <p style={{ margin: 0, fontSize: '0.98rem', lineHeight: 1.65, color: '#F1F5F9', fontWeight: '400' }}>
                {t('milkrun_copy')}
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

// ==========================================
// 6. AUTH (CORPORATE ENTERPRISE UI)
// ==========================================
function AuthPage({ isLogin }) {
  const navigate = useNavigate();
  const { t } = useContext(LanguageContext);
  const [form, setForm] = useState({ identifier: '', password: '', riderName: '', phone: '', vehicleType: 'tempo', vehicleNumber: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    const rawId = (form.identifier || '').trim();
    const digitsOnly = rawId.replace(/[^0-9]/g, '');
    const isPhoneIdentifier = !rawId.includes('@') && digitsOnly.length === 10;
    let emailToUse = rawId;

    if (isPhoneIdentifier) {
      emailToUse = `${digitsOnly}@rider.khetflow.com`;
    } else if (!/\S+@\S+\.\S+/.test(emailToUse)) {
      setError('Please enter a valid email address or 10-digit mobile number.');
      setLoading(false);
      return;
    }

    try {
      if (isLogin) {
        await signInWithEmailAndPassword(auth, emailToUse, form.password);
        navigate('/dashboard');
      } else {
        const riderPhone = isPhoneIdentifier ? digitsOnly : form.phone.replace(/[^0-9]/g, '');
        if (!isPhoneIdentifier && riderPhone.length < 10) {
          setError('Please provide a 10-digit contact phone number.');
          setLoading(false);
          return;
        }
        const userCred = await createUserWithEmailAndPassword(auth, emailToUse, form.password);
        await setDoc(doc(db, 'riders', userCred.user.uid), {
          riderName: form.riderName.trim() || 'KhetFlow Logistics Partner',
          email: emailToUse,
          phone: riderPhone,
          vehicleType: form.vehicleType || 'tempo',
          vehicleNumber: form.vehicleNumber.trim().toUpperCase(),
          userType: 'rider',
          totalDeliveries: 0,
          totalEarnings: 0,
          rating: 5.0,
          createdAt: serverTimestamp(),
          isOnline: true
        });
        navigate('/dashboard');
      }
    } catch (err) {
      setError((err.message || '').replace('Firebase: ', '').replace('auth/', ''));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="responsive-pad" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '1rem 1.5rem 2rem', position: 'relative' }}>
      <AnimatedBackground />

      <div style={{ width: '100%', maxWidth: '460px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', position: 'relative', zIndex: 20 }}>
        <button onClick={() => navigate('/')} className="btn-secondary" style={{ padding: '0.45rem 0.85rem', fontSize: '0.82rem' }}>
          <ArrowLeft size={14} /> {t('home_btn')}
        </button>
        <LanguageToggle />
      </div>

      <div className="dashboard-card auth-card" style={{ padding: '2.25rem', maxWidth: '460px', width: '100%', position: 'relative', zIndex: 10 }}>
        <div className="auth-header" style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
          <div style={{ width: '58px', height: '58px', margin: '0 auto 1rem', background: 'linear-gradient(135deg, #0F172A, #0F766E)', borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 18px rgba(15,118,110,0.22)' }}>
            <Truck size={28} color="#FFFFFF" />
          </div>
          <h1 style={{ fontSize: '1.45rem', fontWeight: '800', marginBottom: '0.35rem', color: '#0F172A', letterSpacing: '-0.02em' }}>{isLogin ? t('welcome') : t('become_rider')}</h1>
          <p style={{ color: '#64748B', fontSize: '0.88rem', margin: 0 }}>{isLogin ? t('login_subtitle') : t('register_subtitle')}</p>
        </div>

        {error && (
          <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', padding: '0.8rem', borderRadius: '10px', marginBottom: '1.25rem', fontSize: '0.84rem', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <AlertCircle size={16} /> {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          {!isLogin && (
            <input className="form-input" type="text" placeholder={t('full_name')} value={form.riderName} onChange={(e) => setForm({ ...form, riderName: e.target.value })} required />
          )}
          <input className="form-input" type="text" placeholder={t('identifier_placeholder')} value={form.identifier} onChange={(e) => setForm({ ...form, identifier: e.target.value })} required />
          {!isLogin && form.identifier.includes('@') && (
            <input className="form-input" type="tel" placeholder={t('phone')} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
          )}
          <input className="form-input" type="password" placeholder={t('password_placeholder')} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
          {!isLogin && (
            <div className="responsive-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
              <select className="form-input" value={form.vehicleType} onChange={(e) => setForm({ ...form, vehicleType: e.target.value })} style={{ cursor: 'pointer' }}>
                <option value="bike">{t('veh_bike')}</option>
                <option value="scooter">{t('veh_scooter')}</option>
                <option value="auto">{t('veh_auto')}</option>
                <option value="tempo">{t('veh_tempo')}</option>
                <option value="van">{t('veh_van')}</option>
                <option value="car">{t('veh_car')}</option>
                <option value="truck">{t('veh_truck')}</option>
                <option value="bus">{t('veh_bus')}</option>
              </select>
              <input className="form-input" type="text" placeholder={t('plate_no')} value={form.vehicleNumber} onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value })} required />
            </div>
          )}
          <button type="submit" disabled={loading} className="btn-primary" style={{ width: '100%', marginTop: '0.5rem', padding: '0.85rem' }}>
            {loading ? t('authenticating') : (isLogin ? t('login') : t('create_account'))}
          </button>
        </form>

        <div className="auth-footer" style={{ textAlign: 'center', marginTop: '1.5rem', paddingTop: '1.25rem', borderTop: '1px solid #E2E8F0' }}>
          <p style={{ fontSize: '0.85rem', color: '#64748B', margin: 0 }}>
            {isLogin ? t('dont_have_account') + ' ' : t('already_have_account') + ' '}
            <button type="button" onClick={() => navigate(isLogin ? '/register' : '/login')} style={{ background: 'none', border: 'none', padding: 0, color: '#0F766E', fontWeight: '700', cursor: 'pointer', fontSize: '0.85rem' }}>
              {isLogin ? t('register') : t('login')}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}

function ProtectedRoute({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F4F7FA' }}>
        <div style={{ width: '36px', height: '36px', border: '3px solid #CBD5E1', borderTopColor: '#0F766E', borderRadius: '50%', animation: 'spin 0.9s linear infinite' }}></div>
      </div>
    );
  }
  return user ? children : <Navigate to="/login" />;
}

// ==========================================
// 7. ENTERPRISE FLEET DASHBOARD
// ==========================================
function Dashboard() {
  const navigate = useNavigate();
  const { t } = useContext(LanguageContext);
  const [user, setUser] = useState(null);
  const [riderData, setRiderData] = useState(null);
  const [orders, setOrders] = useState([]);
  const [poolsCount, setPoolsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('pending');
  const [isOnline, setIsOnline] = useState(true);

  const [showReportModal, setShowReportModal] = useState(false);
  const [showEarningsModal, setShowEarningsModal] = useState(false);
  const [showVerificationModal, setShowVerificationModal] = useState(false);
  const [showDeliveryModal, setShowDeliveryModal] = useState(false);
  const [showHandshakeModal, setShowHandshakeModal] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [trackingOrder, setTrackingOrder] = useState(null);
  const [orderLogisticsMap, setOrderLogisticsMap] = useState({});

  const fetchRiderData = useCallback(async (currentUser) => {
    try {
      const docRef = doc(db, 'riders', currentUser.uid);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const data = docSnap.data();
        setRiderData({ uid: currentUser.uid, ...data });
        setIsOnline(data.isOnline !== false);
      } else {
        const defaultData = {
          riderName: currentUser.displayName || currentUser.email?.split('@')[0] || 'Rider',
          email: currentUser.email,
          phone: '',
          vehicleType: 'tempo',
          vehicleNumber: '',
          userType: 'rider',
          totalDeliveries: 0,
          totalEarnings: 0,
          rating: 5.0,
          createdAt: serverTimestamp(),
          isOnline: true
        };
        await setDoc(docRef, defaultData);
        setRiderData({ uid: currentUser.uid, ...defaultData });
      }
    } catch (error) {
      console.error('Error fetching rider data:', error);
    }
  }, []);

  useEffect(() => {
    let ordersUnsubscribe;
    let poolsUnsubscribe;

    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      if (u) {
        setUser(u);
        await fetchRiderData(u);

        const q = query(collection(db, 'orders'), where('status', 'in', ['pending', 'accepted', 'picked', 'delivered']));
        ordersUnsubscribe = onSnapshot(q, (snapshot) => {
          const data = snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() }));
          setOrders(data);
        });

        const pq = query(collection(db, 'transport_pools'));
        poolsUnsubscribe = onSnapshot(pq, (snapshot) => {
          setPoolsCount(snapshot.docs.filter(d => d.data().status !== 'full').length);
        });
      }
      setLoading(false);
    });

    return () => {
      unsubscribe();
      if (ordersUnsubscribe) ordersUnsubscribe();
      if (poolsUnsubscribe) poolsUnsubscribe();
    };
  }, [fetchRiderData]);

  useEffect(() => {
    if (orders.length === 0) return;
    let cancelled = false;
    (async () => {
      const updates = {};
      for (const order of orders.slice(0, 25)) {
        try {
          updates[order.id] = await estimateOrderLogistics(order);
        } catch {
          updates[order.id] = getQuickOrderLogistics(order);
        }
      }
      if (!cancelled && Object.keys(updates).length > 0) {
        setOrderLogisticsMap((prev) => ({ ...prev, ...updates }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orders]);

  const toggleOnlineStatus = async () => {
    const newState = !isOnline;
    setIsOnline(newState);
    try {
      if (user) await updateDoc(doc(db, 'riders', user.uid), { isOnline: newState });
    } catch {
      setIsOnline(!newState);
    }
  };

  const openDirections = (origin, destination) => {
    window.open(`https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}`, '_blank');
  };
  const callNumber = (number) => {
    if (number) window.open(`tel:${number}`, '_self');
  };

  const handleAcceptOrder = async (order) => {
    try {
      const resolved = orderLogisticsMap[order.id] || await estimateOrderLogistics(order);
      await runTransaction(db, async (transaction) => {
        const orderRef = doc(db, 'orders', order.id);
        const orderSnap = await transaction.get(orderRef);
        if (!orderSnap.exists()) throw new Error('Dispatch order not found.');
        if (orderSnap.data().status !== 'pending') {
          throw new Error('This dispatch was already claimed by another rider.');
        }
        const snapData = orderSnap.data();
        transaction.update(orderRef, {
          status: 'accepted',
          riderId: user.uid,
          riderName: riderData?.riderName || 'KhetFlow Rider',
          riderPhone: riderData?.phone || '',
          acceptedAt: serverTimestamp(),
          ...(Number(snapData.distanceKm) > 0
            ? {}
            : {
                distanceKm: resolved.distanceKm,
                estimatedMinutes: resolved.durationMin,
                farmCoords: resolved.originCoords,
                destCoords: resolved.destCoords,
                deliveryFee: resolved.deliveryFee
              })
        });
      });
      notifyRider(`Dispatch accepted (${resolved.distanceKm} km • ₹${resolved.riderPayout} payout) — proceed to farm pickup.`);
      setFilter('accepted');
    } catch (error) {
      notifyRider(error.message || 'Could not accept dispatch.', 'error');
    }
  };

  const handleVerifyPickup = (order) => {
    if (!riderData) {
      notifyRider('Rider profile still loading. Please wait a moment.', 'error');
      return;
    }
    setSelectedOrder(order);
    setShowVerificationModal(true);
  };

  const handleDeliverOrder = (order) => {
    setSelectedOrder(order);
    setShowDeliveryModal(true);
  };

  const handleDeliveryComplete = async (paymentPhoto, earnings) => {
    try {
      await updateDoc(doc(db, 'orders', selectedOrder.id), {
        status: 'delivered',
        paymentStatus: 'paid',
        paymentProof: paymentPhoto || null,
        deliveredAt: serverTimestamp()
      });
      await updateDoc(doc(db, 'riders', user.uid), {
        totalEarnings: increment(earnings),
        totalDeliveries: increment(1)
      });
      setRiderData(prev => ({
        ...prev,
        totalEarnings: (prev.totalEarnings || 0) + earnings,
        totalDeliveries: (prev.totalDeliveries || 0) + 1
      }));
      setShowDeliveryModal(false);
      setSelectedOrder(null);
      notifyRider('Delivery completed and earnings credited.');
      setFilter('delivered');
    } catch (e) {
      notifyRider(e.message, 'error');
    }
  };

  const handleLogout = async () => { await signOut(auth); navigate('/'); };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F4F7FA' }}>
        <div style={{ width: '36px', height: '36px', border: '3px solid #CBD5E1', borderTopColor: '#0F766E', borderRadius: '50%', animation: 'spin 0.9s linear infinite' }}></div>
      </div>
    );
  }

  const isMiddleMileVehicle = riderData?.vehicleType === 'truck' || riderData?.vehicleType === 'bus';

  const pendingCount = isOnline ? orders.filter(o => o.status === 'pending' && o.readyForPickup === true && !o.farmerSelfDelivery && !isMiddleMileVehicle).length : 0;
  const acceptedCount = orders.filter(o => o.status === 'accepted' && o.riderId === user?.uid).length;
  const pickedCount = orders.filter(o => o.status === 'picked' && o.riderId === user?.uid).length;
  const deliveredCount = orders.filter(o => o.status === 'delivered' && o.riderId === user?.uid).length;

  const filteredOrders = orders.filter(order => {
    if (filter === 'pooling') return false;
    if (isMiddleMileVehicle && filter === 'pending') return false;
    if (!isOnline && filter === 'pending') return false;

    if (filter === 'pending') {
      if (order.status !== 'pending') return false;
      if (order.readyForPickup !== true) return false;
      if (order.farmerSelfDelivery === true) return false;
      return true;
    }

    if (filter === 'accepted') return order.status === 'accepted' && order.riderId === user.uid;
    if (filter === 'picked') return order.status === 'picked' && order.riderId === user.uid;
    if (filter === 'delivered') return order.status === 'delivered' && order.riderId === user.uid;
    return false;
  });

  return (
    <div style={{ minHeight: '100vh', paddingBottom: '80px' }}>
      <AnimatedBackground />

      {/* --- ALL MODALS --- */}
      {trackingOrder && (
        <LiveTrackingModal
          order={trackingOrder}
          logisticsInfo={orderLogisticsMap[trackingOrder.id] || getQuickOrderLogistics(trackingOrder)}
          onClose={() => setTrackingOrder(null)}
        />
      )}

      {showVerificationModal && selectedOrder && riderData && (
        <VerificationModal
          order={selectedOrder}
          riderData={riderData}
          onClose={() => { setShowVerificationModal(false); setSelectedOrder(null); }}
          onVerify={async () => {
            setShowVerificationModal(false);
            setSelectedOrder(null);
            setFilter('picked');
          }}
        />
      )}

      {showDeliveryModal && selectedOrder && (
        <DeliveryPaymentModal
          order={selectedOrder}
          resolvedLogistics={orderLogisticsMap[selectedOrder.id] || getQuickOrderLogistics(selectedOrder)}
          onClose={() => { setShowDeliveryModal(false); setSelectedOrder(null); }}
          onConfirm={handleDeliveryComplete}
        />
      )}
      {showReportModal && <ReportIssueModal user={user} onClose={() => setShowReportModal(false)} />}
      {showEarningsModal && <EarningsModal orders={orders.filter(o => o.riderId === user.uid)} orderLogisticsMap={orderLogisticsMap} onClose={() => setShowEarningsModal(false)} />}

      {showHandshakeModal && riderData && (
        <HandshakeModal
          user={user}
          riderData={riderData}
          onClose={() => setShowHandshakeModal(false)}
          onConfirm={async () => {
            setShowHandshakeModal(false);
            setFilter('picked');
          }}
        />
      )}

      {/* Sticky Corporate Top Command Bar */}
      <header style={{
        position: 'sticky', top: 0, zIndex: 50,
        background: 'rgba(255, 255, 255, 0.92)', backdropFilter: 'blur(12px)',
        borderBottom: '1px solid #E2E8F0'
      }}>
        <div className="responsive-pad" style={{ maxWidth: '1080px', margin: '0 auto', padding: '0.85rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{
              width: '44px', height: '44px', borderRadius: '12px',
              background: 'linear-gradient(135deg, #0F172A, #0F766E)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF',
              boxShadow: '0 4px 10px rgba(15, 118, 110, 0.25)'
            }}>
              {riderData?.vehicleType === 'truck' || riderData?.vehicleType === 'bus' ? <Truck size={22} /> : riderData?.vehicleType === 'van' || riderData?.vehicleType === 'tempo' ? <Box size={22} /> : <Zap size={22} />}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h1 style={{ fontSize: '1.05rem', fontWeight: '800', margin: 0, color: '#0F172A', letterSpacing: '-0.02em' }}>
                  {riderData?.riderName || 'Fleet Partner'}
                </h1>
                <span className="hide-mobile" style={{ fontSize: '0.7rem', fontWeight: '700', color: '#475569', background: '#F1F5F9', padding: '2px 7px', borderRadius: '6px', textTransform: 'uppercase' }}>
                  {riderData?.vehicleType || 'Fleet'} {riderData?.vehicleNumber ? `• ${riderData.vehicleNumber}` : ''}
                </span>
              </div>
              <div
                onClick={toggleOnlineStatus}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer',
                  padding: '2px 8px', borderRadius: '999px', marginTop: '0.2rem',
                  background: isOnline ? '#ECFDF5' : '#F1F5F9',
                  border: `1px solid ${isOnline ? '#A7F3D0' : '#CBD5E1'}`
                }}
              >
                <div style={{ width: '7px', height: '7px', borderRadius: '50%', background: isOnline ? '#10B981' : '#94A3B8' }}></div>
                <span style={{ color: isOnline ? '#059669' : '#64748B', fontSize: '0.7rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  {isOnline ? `${t('online')} • Tap to Pause` : `${t('offline')} • Tap to Go Active`}
                </span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button onClick={() => setShowReportModal(true)} className="btn-secondary" style={{ padding: '0.5rem 0.7rem' }} title={t('report_issue')}>
              <AlertCircle size={17} color="#64748B" />
            </button>
            <LanguageToggle />
            <button onClick={handleLogout} className="btn-secondary" style={{ padding: '0.5rem 0.7rem', borderColor: '#FECACA', background: '#FEF2F2' }} title={t('logout')}>
              <LogOut size={17} color="#DC2626" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <div className="responsive-pad" style={{ maxWidth: '1080px', margin: '0 auto', padding: '1.5rem' }}>

        {/* Executive KPI Strip */}
        <div className="kpi-grid" style={{ marginBottom: '1.5rem' }}>
          <div
            onClick={() => setShowEarningsModal(true)}
            className="dashboard-card stat-card-interactive kpi-earnings-card"
            style={{
              background: 'linear-gradient(135deg, #0F172A 0%, #0F766E 100%)',
              padding: '1.4rem 1.6rem', border: 'none', color: '#FFFFFF',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center'
            }}
          >
            <div>
              <p style={{ fontSize: '0.72rem', color: '#A7F3D0', margin: '0 0 0.35rem 0', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                {t('total_earnings')}
              </p>
              <h2 style={{ fontSize: '2.1rem', fontWeight: '800', lineHeight: 1, margin: 0, letterSpacing: '-0.02em' }}>
                ₹{riderData?.totalEarnings || 0}
              </h2>
              <p style={{ margin: '0.45rem 0 0 0', fontSize: '0.75rem', color: '#CBD5E1', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                View Transaction Ledger <ChevronRight size={13} />
              </p>
            </div>
            <div style={{ background: 'rgba(255,255,255,0.12)', padding: '0.75rem', borderRadius: '14px', border: '1px solid rgba(255,255,255,0.18)' }}>
              <IndianRupee size={26} color="#34D399" />
            </div>
          </div>

          <div className="dashboard-card" style={{ padding: '1.35rem 1.5rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{t('deliveries')}</span>
              <div style={{ padding: '0.4rem', borderRadius: '8px', background: '#F0FDFA', color: '#0F766E' }}><Package size={18} /></div>
            </div>
            <div style={{ fontSize: '1.85rem', fontWeight: '800', color: '#0F172A', marginTop: '0.5rem' }}>{riderData?.totalDeliveries || 0}</div>
            <div style={{ fontSize: '0.75rem', color: '#16A34A', fontWeight: '600', marginTop: '0.25rem' }}>{acceptedCount + pickedCount} active in queue</div>
          </div>

          <div className="dashboard-card" style={{ padding: '1.35rem 1.5rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{t('rating')}</span>
              <div style={{ padding: '0.4rem', borderRadius: '8px', background: '#FFFBEB', color: '#D97706' }}><Star size={18} /></div>
            </div>
            <div style={{ fontSize: '1.85rem', fontWeight: '800', color: '#0F172A', marginTop: '0.5rem' }}>{Number(riderData?.rating || 5.0).toFixed(1)}</div>
            <div style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: '500', marginTop: '0.25rem' }}>Verified Fleet Tier</div>
          </div>
        </div>

        {/* Middle-Mile Custody Handoff Button */}
        {isMiddleMileVehicle && (
          <div style={{ marginBottom: '1.25rem', display: 'flex', justifyContent: 'flex-end' }}>
            <button onClick={() => setShowHandshakeModal(true)} className="btn-primary">
              <QrCode size={17} /> {t('btn_receive_cargo') || 'Execute Custody Transfer'}
            </button>
          </div>
        )}

        {/* Navigation Pill Bar */}
        <div style={{
          display: 'flex', gap: '0.55rem', marginBottom: '1.5rem',
          overflowX: 'auto', paddingBottom: '0.35rem', scrollbarWidth: 'none'
        }}>
          {[
            { key: 'pending', label: t('tab_new'), count: pendingCount },
            { key: 'accepted', label: t('tab_farm'), count: acceptedCount },
            { key: 'picked', label: t('tab_drop'), count: pickedCount },
            { key: 'delivered', label: t('tab_done'), count: deliveredCount },
            { key: 'pooling', label: t('tab_pool'), count: poolsCount }
          ].map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setFilter(tab.key)}
                style={{
                  background: active ? '#0F172A' : '#FFFFFF',
                  border: active ? '1px solid #0F172A' : '1px solid #E2E8F0',
                  color: active ? '#FFFFFF' : '#475569',
                  padding: '0.65rem 1.2rem', borderRadius: '999px',
                  fontWeight: '700', fontSize: '0.84rem', cursor: 'pointer',
                  transition: 'all 0.2s', whiteSpace: 'nowrap',
                  display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
                  boxShadow: active ? '0 4px 12px rgba(15,23,42,0.16)' : '0 1px 2px rgba(15,23,42,0.03)'
                }}
              >
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span style={{
                    fontSize: '0.7rem', padding: '2px 7px', borderRadius: '999px',
                    background: active ? '#0F766E' : '#F1F5F9',
                    color: active ? '#FFFFFF' : '#0F172A', fontWeight: '800'
                  }}>
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Live Fleet Dispatch Map (Shown on Dispatch Tabs) */}
        {filter !== 'pooling' && (
          <RiderHomeMap
            isOnline={isOnline}
            activeOrdersCount={pendingCount + acceptedCount + pickedCount}
            dispatches={filteredOrders}
            orderLogisticsMap={orderLogisticsMap}
          />
        )}

        {/* Main Workspace Content */}
        <div>
          {filter === 'pooling' ? (
            <TransportPooling user={user} riderData={riderData} />
          ) : (
            <>
              {filter === 'pending' && !isOnline && (
                <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', padding: '1rem 1.25rem', borderRadius: '12px', marginBottom: '1.25rem', textAlign: 'center', fontSize: '0.9rem', fontWeight: '600', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                  <AlertCircle size={18} /> {t('alert_offline')}
                </div>
              )}

              {filteredOrders.length === 0 ? (
                <div className="dashboard-card" style={{ textAlign: 'center', padding: '3.5rem 2rem', borderStyle: 'dashed' }}>
                  <Package size={44} color="#CBD5E1" style={{ margin: '0 auto 0.85rem' }} />
                  <p style={{ fontSize: '0.98rem', color: '#334155', fontWeight: '700', margin: 0 }}>{t('no_orders')}</p>
                  {filter === 'pending' && isMiddleMileVehicle ? (
                    <p style={{ fontSize: '0.84rem', color: '#64748B', marginTop: '0.45rem' }}>
                      Large-capacity vehicles operate via Corridor Milk Runs. Open the <b>Milk Run</b> tab to initialize or manage shared routes.
                    </p>
                  ) : (
                    <p style={{ fontSize: '0.84rem', color: '#94A3B8', marginTop: '0.4rem' }}>
                      New dispatches will appear automatically in real time.
                    </p>
                  )}
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(420px, 1fr))', gap: '1.25rem' }} className="responsive-grid">
                  {filteredOrders.map((order) => {
                    const farmName = order.farmName || order.items?.[0]?.farmName || 'Azara Valley Farm';
                    const farmAddress = order.farmAddress || order.items?.[0]?.farmLocation || 'Azara, Kamrup, Assam';
                    const deliveryAddress = order.deliveryAddress || 'Guwahati Commercial Market, Assam';
                    const totalWeight = order.totalItems || order.items?.reduce((sum, item) => sum + (Number(item.cartQuantity) || Number(item.quantity) || 1), 0) || 15;
                    const logistics = orderLogisticsMap[order.id] || getQuickOrderLogistics(order);
                    const accentColor = order.status === 'pending' ? '#D97706' : order.status === 'accepted' ? '#2563EB' : order.status === 'picked' ? '#7C3AED' : '#059669';
                    const accentBg = order.status === 'pending' ? '#FFFBEB' : order.status === 'accepted' ? '#EFF6FF' : order.status === 'picked' ? '#F5F3FF' : '#ECFDF5';

                    return (
                      <div key={order.id} className="dashboard-card" style={{ padding: '1.4rem', position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                        <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '4px', background: accentColor }}></div>

                        <div>
                          {/* Header Row */}
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.15rem', paddingLeft: '0.4rem' }}>
                            <span style={{ background: '#F8FAFC', padding: '4px 9px', borderRadius: '7px', fontSize: '0.75rem', fontWeight: '700', color: '#475569', border: '1px solid #E2E8F0' }}>
                              Ref: #{order.id.substring(0, 8).toUpperCase()}
                            </span>
                            <span className="corp-pill" style={{ background: accentBg, color: accentColor }}>
                              {order.status === 'pending' && t('status_waiting')}
                              {order.status === 'accepted' && t('status_go_farm')}
                              {order.status === 'picked' && t('status_on_way')}
                              {order.status === 'delivered' && t('status_completed')}
                            </span>
                          </div>

                          {/* Route Timeline */}
                          <div style={{ paddingLeft: '0.4rem', position: 'relative', marginBottom: '1.25rem' }}>
                            <div style={{ position: 'absolute', left: '0.72rem', top: '14px', bottom: '26px', borderLeft: '2px dashed #CBD5E1', zIndex: 0 }}></div>

                            <div style={{ display: 'flex', gap: '0.9rem', marginBottom: '1rem', position: 'relative', zIndex: 1 }}>
                              <div style={{ width: '11px', height: '11px', background: '#2563EB', borderRadius: '50%', marginTop: '5px', border: '2px solid white', boxShadow: '0 0 0 1.5px #2563EB', flexShrink: 0 }}></div>
                              <div style={{ flex: 1 }}>
                                <p style={{ fontSize: '0.68rem', color: '#64748B', fontWeight: '700', margin: '0 0 2px 0', letterSpacing: '0.06em' }}>ORIGIN PICKUP</p>
                                <p style={{ fontSize: '0.95rem', fontWeight: '700', color: '#0F172A', margin: 0 }}>{farmName}</p>
                                <p style={{ fontSize: '0.82rem', color: '#475569', margin: '0.15rem 0 0 0' }}>{farmAddress}</p>
                              </div>
                              {order.farmerPhone && (
                                <button onClick={() => callNumber(order.farmerPhone)} className="btn-secondary" style={{ padding: '0.4rem', borderRadius: '8px', height: '32px' }} title="Call Farmer">
                                  <Phone size={14} color="#0F766E" />
                                </button>
                              )}
                            </div>

                            <div style={{ display: 'flex', gap: '0.9rem', position: 'relative', zIndex: 1 }}>
                              <div style={{ width: '11px', height: '11px', background: '#10B981', borderRadius: '50%', marginTop: '5px', border: '2px solid white', boxShadow: '0 0 0 1.5px #10B981', flexShrink: 0 }}></div>
                              <div style={{ flex: 1 }}>
                                <p style={{ fontSize: '0.68rem', color: '#64748B', fontWeight: '700', margin: '0 0 2px 0', letterSpacing: '0.06em' }}>HORECA DESTINATION</p>
                                <p style={{ fontSize: '0.95rem', fontWeight: '700', color: '#0F172A', margin: 0 }}>{order.businessName || 'Commercial Kitchen Buyer'}</p>
                                <p style={{ fontSize: '0.82rem', color: '#475569', margin: '0.15rem 0 0 0' }}>{deliveryAddress}</p>
                              </div>
                              {order.businessPhone && (
                                <button onClick={() => callNumber(order.businessPhone)} className="btn-secondary" style={{ padding: '0.4rem', borderRadius: '8px', height: '32px' }} title="Call Buyer">
                                  <Phone size={14} color="#0F766E" />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Metadata Chips */}
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', paddingLeft: '0.4rem', marginBottom: '1.2rem' }}>
                            <span style={{ background: '#F0FDFA', border: '1px solid #CCFBF1', padding: '4px 10px', borderRadius: '7px', fontSize: '0.78rem', color: '#0F766E', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                              <Navigation size={12} color="#0F766E" /> {logistics.distanceKm} km • ~{logistics.durationMin} min
                            </span>
                            <span style={{ background: '#F1F5F9', padding: '4px 10px', borderRadius: '7px', fontSize: '0.78rem', color: '#334155', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                              <Package size={13} color="#0F766E" /> {totalWeight} kg
                            </span>
                            <span style={{ background: order.paymentMethod === 'cod' ? '#FFF7ED' : '#EFF6FF', padding: '4px 10px', borderRadius: '7px', fontSize: '0.78rem', color: order.paymentMethod === 'cod' ? '#C2410C' : '#1D4ED8', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                              <IndianRupee size={13} /> {order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Pre-Paid Escrow'}
                            </span>
                          </div>
                        </div>

                        <div>
                          {/* Navigation Actions */}
                          {(order.status === 'pending' || order.status === 'accepted' || order.status === 'picked') && (
                            <div className="responsive-btn-container" style={{ display: 'flex', gap: '0.65rem', marginBottom: '0.9rem', marginLeft: '0.4rem' }}>
                              <button onClick={() => setTrackingOrder(order)} className="btn-secondary responsive-btn" style={{ flex: 1, padding: '0.58rem', fontSize: '0.82rem' }}>
                                <Map size={14} color="#0F766E" /> {order.status === 'pending' ? 'Preview Route' : 'Internal Tracker'}
                              </button>
                              <button onClick={() => openDirections(farmAddress, deliveryAddress)} className="btn-secondary responsive-btn" style={{ flex: 1, borderColor: '#BFDBFE', color: '#2563EB', background: '#EFF6FF', padding: '0.58rem', fontSize: '0.82rem' }}>
                                <Navigation size={15} /> Google Maps
                              </button>
                            </div>
                          )}

                          {/* Payout & Primary CTA */}
                          <div style={{ background: '#F8FAFC', padding: '0.9rem 1rem', borderRadius: '12px', border: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginLeft: '0.4rem', gap: '0.75rem' }}>
                            <div>
                              <p style={{ fontSize: '0.68rem', color: '#64748B', fontWeight: '700', margin: '0 0 2px 0', letterSpacing: '0.05em' }}>
                                RIDER PAYOUT ({logistics.distanceKm} KM)
                              </p>
                              <p style={{ fontSize: '1.25rem', fontWeight: '800', color: '#15803D', margin: 0 }}>₹{logistics.riderPayout}</p>
                            </div>
                            {order.status === 'pending' && <button onClick={() => handleAcceptOrder(order)} className="btn-primary" style={{ padding: '0.62rem 1.25rem', fontSize: '0.85rem' }}>{t('btn_accept')}</button>}
                            {order.status === 'accepted' && <button onClick={() => handleVerifyPickup(order)} className="btn-primary" style={{ padding: '0.62rem 1.25rem', fontSize: '0.85rem' }}><QrCode size={15} /> {t('btn_verify')}</button>}
                            {order.status === 'picked' && <button onClick={() => handleDeliverOrder(order)} className="btn-primary" style={{ padding: '0.62rem 1.25rem', fontSize: '0.85rem' }}>{t('btn_finish')}</button>}
                            {order.status === 'delivered' && (
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: '#15803D', fontWeight: '700', fontSize: '0.86rem', background: '#F0FDF4', padding: '5px 10px', borderRadius: '8px', border: '1px solid #BBF7D0' }}>
                                <CheckCircle2 size={16} /> Settled
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function RiderToastContainer() {
  const [toasts, setToasts] = useState([]);
  useEffect(() => {
    const listener = (item) => {
      setToasts(prev => [...prev, item]);
      setTimeout(() => setToasts(prev => prev.filter(t => t.id !== item.id)), 3800);
    };
    riderToastListeners.add(listener);
    return () => { riderToastListeners.delete(listener); };
  }, []);

  if (toasts.length === 0) return null;
  return (
    <div style={{ position: 'fixed', top: '1rem', right: '1rem', zIndex: 25000, display: 'flex', flexDirection: 'column', gap: '0.5rem', maxWidth: '340px' }}>
      {toasts.map(item => (
        <div key={item.id} style={{
          background: item.type === 'error' ? '#FEF2F2' : '#0F172A',
          color: item.type === 'error' ? '#991B1B' : '#FFFFFF',
          border: `1px solid ${item.type === 'error' ? '#FECACA' : '#334155'}`,
          padding: '0.75rem 1rem',
          borderRadius: '12px',
          fontSize: '0.82rem',
          fontWeight: '700',
          boxShadow: '0 10px 25px rgba(15,23,42,0.2)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem'
        }}>
          {item.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} color="#10B981" />}
          <span style={{ flex: 1 }}>{item.message}</span>
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const [lang, setLangState] = useState(() => {
    try {
      const saved = window.localStorage.getItem('khetflow_rider_lang');
      return saved && TRANSLATIONS[saved] ? saved : 'en';
    } catch {
      return 'en';
    }
  });

  const setLang = useCallback((nextLang) => {
    const valid = TRANSLATIONS[nextLang] ? nextLang : 'en';
    setLangState(valid);
    try {
      window.localStorage.setItem('khetflow_rider_lang', valid);
    } catch {
      // Ignore private browsing storage restrictions
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
  }, [lang]);

  const t = (key) => TRANSLATIONS[lang]?.[key] || TRANSLATIONS['en']?.[key] || key;

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      <RiderToastContainer />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RiderLanding />} />
          <Route path="/login" element={<AuthPage isLogin={true} />} />
          <Route path="/register" element={<AuthPage isLogin={false} />} />
          <Route path="/console" element={<Navigate to="/login" replace />} />
          <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </LanguageContext.Provider>
  );
}

