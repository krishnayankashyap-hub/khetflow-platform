import { BrowserRouter, Routes, Route, useNavigate, Navigate } from 'react-router-dom';
import { useState, useEffect, useRef, useMemo, useCallback, createContext, useContext } from 'react';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, setDoc, getDoc, collection, updateDoc, query, where, serverTimestamp, onSnapshot } from 'firebase/firestore';
import { auth, db } from './firebase/config';
import {
  estimateOrderLogistics,
  getQuickCoords,
  haversineKm,
  isValidCoords,
  normalizeCoords
} from '../../shared/geoRouting.js';
import { callApi, rupees, toMs, whenText } from '../../shared/api.js';
import { normalizeOrder, orderCode, ORDER_STATUS as S, paymentLabel, statusLabel } from '../../shared/orderRules.js';
import { fitsRun, unpackRoute } from '../../shared/milkRun.js';
import JobBell, { SoundButton } from './components/JobBell.jsx';
import { DeliverForm, PickupForm, TransferForm } from './components/HandoverForms.jsx';
import MilkRun from './components/MilkRun.jsx';
import { loadLeafletAssets, OSM_ATTRIBUTION, OSM_TILE_URL } from '../../shared/leaflet.js';
import { fitsVehicle, riderPay } from './lib/riderPay';
import { tx } from './lib/text';
import ProfileDialog from '../../shared/ui/ProfileDialog.jsx';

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

const getQuickOrderLogistics = (order) => {
  const farmAddress = order.farmAddress || order.items?.[0]?.farmLocation || 'Azara, Kamrup, Assam';
  const deliveryAddress = order.deliveryAddress || 'Guwahati Commercial Market, Assam';
  const originCoords = isValidCoords(order.farmCoords) ? normalizeCoords(order.farmCoords) : getQuickCoords(farmAddress);
  const destCoords = isValidCoords(order.destCoords) ? normalizeCoords(order.destCoords) : getQuickCoords(deliveryAddress);
  const quickKm = Number(order.distanceKm) > 0
    ? Number(order.distanceKm)
    : Number(Math.max(1.8, haversineKm(originCoords, destCoords) * 1.32).toFixed(1));
  const durationMin = Number(order.estimatedMinutes) > 0
    ? Number(order.estimatedMinutes)
    : Math.max(6, Math.round((quickKm / 26) * 60));
  return {
    originCoords,
    destCoords,
    geometry: [originCoords, destCoords],
    distanceKm: quickKm,
    durationMin,
    riderPayout: riderPay(order)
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
      map.setView([26.1445, 91.7362], 11);
    } else {
      dispatches.slice(0, 6).forEach((order) => {
        const info = orderLogisticsMap[order.id] || getQuickOrderLogistics(order);
        const pathPts = Array.isArray(info.geometry) && info.geometry.length >= 2
          ? info.geometry
          : [info.originCoords, info.destCoords];

        const line = window.L.polyline(pathPts, {
          color: order.status === S.READY ? '#0F766E' : '#2563EB',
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
            {isOnline ? (activeOrdersCount > 0 ? `${activeOrdersCount} job(s) for you` : 'Waiting for jobs') : 'You are offline'}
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

function ReportIssueModal({ user, orders, onClose }) {
  const { t } = useContext(LanguageContext);
  const [type, setType] = useState('breakdown');
  const [desc, setDesc] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [orderId, setOrderId] = useState('');
  const [mine, setMine] = useState([]);
  useEffect(() => onSnapshot(query(collection(db, 'complaints'), where('uid', '==', user.uid)), (s) => setMine(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt)).slice(0, 5)), () => {}), [user.uid]);

  const handleSubmit = async () => {
    if (desc.trim().length < 10) return notifyRider('Please describe the problem in a few more words.', 'error');
    setSubmitting(true);
    try {
      await callApi(auth, 'support', { action: 'create', category: type, description: desc.trim(), orderId });
      notifyRider('Sent to KhetFlow. The reply will appear here.');
      setDesc('');
    } catch (err) {
      notifyRider(err.message, 'error');
    }
    setSubmitting(false);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(4px)', zIndex: 11000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem' }}>
      <div className="dashboard-card" style={{ padding: '2rem', width: '100%', maxWidth: '420px', maxHeight: '90vh', overflowY: 'auto' }}>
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
        <div style={{ marginBottom: '1rem' }}>
          <label style={{ display: 'block', marginBottom: '0.45rem', fontSize: '0.8rem', fontWeight: '600', color: '#475569' }}>Order</label>
          <select className="form-input" value={orderId} onChange={(e) => setOrderId(e.target.value)}>
            <option value="">Not about an order</option>
            {orders.slice(0, 20).map((o) => <option key={o.id} value={o.id}>#{orderCode(o.id)} {o.businessName}</option>)}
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
        {mine.map((c) => (
          <div key={c.id} style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid #E2E8F0', fontSize: '0.88rem' }}>
            <b>{{ open: 'Open', in_progress: 'Being checked', resolved: 'Solved' }[c.status]}</b>, {whenText(c.createdAt)}<p style={{ margin: '0.25rem 0' }}>{c.description}</p>
            {c.messages.filter((m) => m.from === 'admin').map((m, k) => <p key={k} style={{ margin: '0.35rem 0 0', padding: '0.6rem 0.75rem', borderRadius: '10px', background: '#ECFDF5' }}><b>KhetFlow:</b> {m.text}</p>)}
          </div>
        ))}
      </div>
    </div>
  );
}

function EarningsModal({ orders, onClose }) {
  const { t } = useContext(LanguageContext);
  const history = orders.filter((o) => [S.DELIVERED, S.COMPLETED].includes(o.status)).sort((a, b) => toMs(b.updatedAt) - toMs(a.updatedAt));
  const totalSettled = history.filter((o) => o.status === S.COMPLETED).reduce((sum, o) => sum + riderPay(o), 0);

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(4px)', zIndex: 11000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem' }}>
      <div className="dashboard-card" style={{ padding: 0, width: '100%', maxWidth: '520px', maxHeight: '82vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1.25rem 1.5rem', borderBottom: '1px solid #E2E8F0', background: '#0F172A', color: '#FFFFFF' }}>
          <div>
            <h2 style={{ fontSize: '1.08rem', fontWeight: '700', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Briefcase size={18} color="#34D399" /> {t('earnings_history')}
            </h2>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.78rem', color: '#94A3B8' }}>
              {rupees(totalSettled)} earned from completed jobs
            </p>
          </div>
          <button onClick={onClose} style={{ background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: '8px', padding: '0.35rem', cursor: 'pointer', color: '#FFFFFF', display: 'flex' }}><X size={18} /></button>
        </div>
        <div style={{ overflowY: 'auto', flex: 1, padding: '1rem 1.25rem' }}>
          {history.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#64748B' }}>
              <Briefcase size={32} color="#CBD5E1" style={{ margin: '0 auto 0.75rem' }} />
              <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: '500' }}>No finished jobs yet.</p>
            </div>
          ) : (
            history.map(order => (
              <div key={order.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.95rem 0.5rem', borderBottom: '1px solid #F1F5F9' }}>
                <div>
                  <div style={{ fontWeight: '700', color: '#0F172A', fontSize: '0.9rem' }}>Dispatch #{order.id.substring(0, 8).toUpperCase()}</div>
                  <div style={{ fontSize: '0.78rem', color: '#64748B', marginTop: '0.2rem' }}>
                    {whenText(order.updatedAt || order.createdAt)}, {order.businessName}{order.status === S.DELIVERED && ' (waiting for the kitchen to confirm)'}
                  </div>
                </div>
                <div style={{ fontWeight: '700', color: '#15803D', background: '#F0FDF4', padding: '4px 10px', borderRadius: '8px', border: '1px solid #BBF7D0' }}>
                  {rupees(riderPay(order))}
                </div>
              </div>
            ))
          )}
        </div>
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
    if ([S.READY, S.ASSIGNED].includes(order.status)) return 1;
    if (order.status === S.PICKED_UP) return 2;
    if ([S.DELIVERED, S.COMPLETED].includes(order.status)) return 3;
    return 0;
  };

  const statusIndex = getStatusIndex();
  const progressPercent = statusIndex === 0 ? 10 : statusIndex === 1 ? 33 : statusIndex === 2 ? 66 : 100;
  const isFarmerDriving = order.selfDelivery;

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
              <p style={{ fontSize: '0.94rem', color: '#0F172A', fontWeight: '700', margin: 0 }}>{order.totalKg} kg, {order.items.map((i) => i.name).join(', ')}</p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{ padding: '0.65rem', background: '#F0FDF4', borderRadius: '10px', border: '1px solid #BBF7D0', color: '#16A34A' }}><ShieldCheck size={20} /></div>
            <div>
              <p style={{ fontSize: '0.7rem', color: '#64748B', fontWeight: '700', margin: '0 0 0.15rem 0', textTransform: 'uppercase' }}>Payment</p>
              <p style={{ fontSize: '0.94rem', color: '#0F172A', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.35rem', margin: 0 }}>
                {rupees(order.totalAmount)}, {paymentLabel(order.payment)}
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
  const { t, lang } = useContext(LanguageContext);
  const [user, setUser] = useState(null);
  const [riderData, setRiderData] = useState(null);
  const [orders, setOrders] = useState([]);
  const [openJobs, setOpenJobs] = useState([]);
  const [jobsReady, setJobsReady] = useState(false);
  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('pending');

  const [showReportModal, setShowReportModal] = useState(false);
  const [showEarningsModal, setShowEarningsModal] = useState(false);
  const [pickup, setPickup] = useState(null);
  const [delivery, setDelivery] = useState(null);
  const [showTransfer, setShowTransfer] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [trackingOrder, setTrackingOrder] = useState(null);
  const [orderLogisticsMap, setOrderLogisticsMap] = useState({});

  // A rider profile is made at sign-up. This covers accounts whose sign-up was interrupted.
  const ensureProfile = useCallback(async (currentUser) => {
    const ref = doc(db, 'riders', currentUser.uid);
    if ((await getDoc(ref)).exists()) return;
    await setDoc(ref, { riderName: currentUser.email?.split('@')[0] || 'Rider', email: currentUser.email || '', phone: '', vehicleType: 'tempo', vehicleNumber: '', userType: 'rider', totalDeliveries: 0, totalEarnings: 0, createdAt: serverTimestamp(), isOnline: true });
  }, []);

  useEffect(() => {
    let stops = [];
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      stops.forEach((stop) => stop());
      stops = [];
      setUser(u);
      if (u) {
        const failed = (what) => (err) => { console.error(what, err); notifyRider(`${what} could not be loaded. Please refresh.`, 'error'); };
        const rows = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const list = (snap) => rows(snap).map(normalizeOrder).sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
        await ensureProfile(u).catch(failed('Your profile'));
        stops = [
          onSnapshot(doc(db, 'riders', u.uid), (s) => setRiderData({ uid: u.uid, ...s.data() }), failed('Your profile')),
          onSnapshot(query(collection(db, 'orders'), where('riderId', '==', u.uid)), (s) => setOrders(list(s)), failed('Your jobs')),
          onSnapshot(query(collection(db, 'orders'), where('dispatch', '==', 'open')), (s) => { setOpenJobs(list(s).filter((o) => o.status === S.READY)); setJobsReady(true); }, failed('New jobs')),
          onSnapshot(query(collection(db, 'runs'), where('riderId', '==', u.uid)), (s) => setRuns(rows(s)), failed('Milk Runs'))
        ];
      }
      setLoading(false);
    });
    return () => { unsubscribe(); stops.forEach((stop) => stop()); };
  }, [ensureProfile]);

  const isOnline = riderData?.isOnline !== false;
  const currentRun = runs.find((r) => ['open', 'active'].includes(r.status));
  // With a Milk Run on, only loads that fit the route and free space are offered.
  const ringJobs = useMemo(() => {
    if (!isOnline || !riderData?.vehicleType) return [];
    const fits = openJobs.filter((o) => fitsVehicle(o, riderData));
    if (!currentRun) return fits;
    const run = { ...currentRun, route: unpackRoute(currentRun.routeText), loads: currentRun.loads || [] };
    return fits.filter((o) => fitsRun(run, { farmCoords: o.farmCoords, destCoords: o.destCoords, kg: o.totalKg }));
  }, [openJobs, riderData, currentRun, isOnline]);
  const visibleJobs = useMemo(() => [...orders, ...(isOnline ? openJobs.filter((o) => fitsVehicle(o, riderData)) : [])], [orders, openJobs, isOnline, riderData]);

  useEffect(() => {
    if (visibleJobs.length === 0) return;
    let cancelled = false;
    (async () => {
      const updates = {};
      for (const order of visibleJobs.filter((o) => ![S.COMPLETED, S.CANCELLED].includes(o.status)).slice(0, 12)) {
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
  }, [visibleJobs]);

  const toggleOnlineStatus = async () => {
    try {
      if (user) await updateDoc(doc(db, 'riders', user.uid), { isOnline: !isOnline });
    } catch {
      notifyRider('Could not change your status. Check your internet.', 'error');
    }
  };

  const openDirections = (origin, destination) => {
    window.open(`https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}`, '_blank');
  };
  const callNumber = (number) => {
    if (number) window.open(`tel:${number}`, '_self');
  };

  const [taking, setTaking] = useState('');
  const handleAcceptOrder = async (order) => {
    setTaking(order.id);
    try {
      await callApi(auth, 'orders', { action: 'rider_accept', orderId: order.id });
      notifyRider(`Job taken. Go to ${order.farmName}.`);
      setFilter('accepted');
    } catch (error) {
      notifyRider(error.message, 'error');
    }
    setTaking('');
  };
  const giveBack = async (order) => {
    if (!window.confirm('Give this job back? Another rider will be asked.')) return;
    try {
      await callApi(auth, 'orders', { action: 'rider_release', orderId: order.id, reason: 'Given back by the rider' });
      notifyRider('The job is open for other riders again.');
    } catch (error) {
      notifyRider(error.message, 'error');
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

  const inTab = { pending: (o) => o.status === S.READY && !o.riderId, accepted: (o) => o.status === S.ASSIGNED, picked: (o) => o.status === S.PICKED_UP, delivered: (o) => [S.DELIVERED, S.COMPLETED].includes(o.status) };
  const count = (tab) => visibleJobs.filter(inTab[tab]).length;
  const pendingCount = count('pending');
  const acceptedCount = count('accepted');
  const pickedCount = count('picked');
  const deliveredCount = count('delivered');
  const filteredOrders = filter === 'pooling' ? [] : visibleJobs.filter(inTab[filter]);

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

      {pickup && <PickupForm order={pickup} lang={lang} notify={notifyRider} onClose={() => setPickup(null)} onDone={() => { setPickup(null); if (filter !== 'pooling') setFilter('picked'); notifyRider('Picked up. Drive safely.'); }} />}
      {delivery && <DeliverForm order={delivery} lang={lang} notify={notifyRider} onClose={() => setDelivery(null)} onDone={() => { setDelivery(null); if (filter !== 'pooling') setFilter('delivered'); notifyRider('Delivered. You are paid when the kitchen confirms.'); }} />}
      {showTransfer && <TransferForm carrying={orders.filter(inTab.picked)} notify={notifyRider} onClose={() => setShowTransfer(false)} onDone={() => { setShowTransfer(false); setFilter('picked'); notifyRider('The goods are now with you.'); }} />}
      {showReportModal && <ReportIssueModal user={user} orders={orders} onClose={() => setShowReportModal(false)} />}
      {showProfile && (
        <ProfileDialog title={t('full_name')} profile={riderData} onClose={() => setShowProfile(false)}
          fields={[['riderName', t('full_name')], ['phone', t('phone')], ['vehicleType', t('vehicle_type'), '', ['bike', 'scooter', 'auto', 'tempo', 'van', 'car', 'truck', 'bus']], ['vehicleNumber', t('plate_no')], ['upiId', 'UPI ID', 'KhetFlow sends your payments here']]}
          onSave={(p) => updateDoc(doc(db, 'riders', user.uid), { ...p, vehicleNumber: p.vehicleNumber.toUpperCase() })} />
      )}
      {showEarningsModal && <EarningsModal orders={orders} onClose={() => setShowEarningsModal(false)} />}
      {!pickup && !delivery && <JobBell jobs={ringJobs} run={currentRun} ready={jobsReady && Boolean(riderData)} lang={lang} notify={notifyRider} onTaken={(o) => { notifyRider(`Job taken. Go to ${o.farmName}.`); setFilter(currentRun ? 'pooling' : 'accepted'); }} />}

      {/* Sticky Corporate Top Command Bar */}
      <header style={{
        position: 'sticky', top: 0, zIndex: 50,
        background: 'rgba(255, 255, 255, 0.92)', backdropFilter: 'blur(12px)',
        borderBottom: '1px solid #E2E8F0'
      }}>
        <div className="responsive-pad" style={{ maxWidth: '1080px', margin: '0 auto', padding: '0.7rem 1rem', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem' }}>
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
              <button
                type="button"
                onClick={toggleOnlineStatus}
                aria-pressed={isOnline}
                title={isOnline ? 'Tap to go offline' : 'Tap to go online'}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer',
                  padding: '2px 8px', borderRadius: '999px', marginTop: '0.2rem',
                  background: isOnline ? '#ECFDF5' : '#F1F5F9',
                  border: `1px solid ${isOnline ? '#A7F3D0' : '#CBD5E1'}`
                }}
              >
                <div style={{ width: '7px', height: '7px', borderRadius: '50%', background: isOnline ? '#10B981' : '#94A3B8' }}></div>
                <span style={{ color: isOnline ? '#059669' : '#64748B', fontSize: '0.7rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  {isOnline ? t('online') : t('offline')}
                </span>
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <SoundButton lang={lang} />
            <button onClick={() => setShowProfile(true)} className="btn-secondary" style={{ padding: '0.5rem 0.7rem' }} title="Profile" aria-label="Profile"><User size={17} color="#475569" /></button>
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
            <span style={{ fontSize: '0.8rem', color: '#475569', fontWeight: '700' }}>{tx(lang, 'cashDue')}</span>
            <div style={{ fontSize: '1.85rem', fontWeight: '800', color: riderData?.cashDue > 0 ? '#B45309' : '#0F172A', marginTop: '0.5rem' }}>{rupees(riderData?.cashDue)}</div>
            <div style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: '500', marginTop: '0.25rem' }}>Collected from kitchens for KhetFlow</div>
          </div>
        </div>

        <div style={{ marginBottom: '1.25rem', display: 'flex', justifyContent: 'flex-end' }}>
          <button onClick={() => setShowTransfer(true)} className="btn-secondary"><RefreshCw size={16} /> Hand over goods</button>
        </div>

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
            { key: 'pooling', label: t('tab_pool'), count: currentRun ? 1 : 0 }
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
            <MilkRun runs={runs} orders={orders} openJobs={openJobs} rider={riderData} lang={lang} notify={notifyRider} onSingleJobs={() => setFilter('pending')} onPickup={setPickup} onDeliver={setDelivery} />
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
                  {filter === 'pending' && isOnline && <p style={{ fontSize: '0.88rem', color: '#64748B', marginTop: '0.4rem' }}>New jobs appear and ring here. Going somewhere anyway? Open <b>{t('tab_pool')}</b> to find loads on your way.</p>}
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(420px, 1fr))', gap: '1.25rem' }} className="responsive-grid">
                  {filteredOrders.map((order) => {
                    const farmName = order.farmName || 'Farm';
                    const farmAddress = order.farmAddress || '';
                    const deliveryAddress = order.deliveryAddress || '';
                    const totalWeight = order.totalKg;
                    const logistics = orderLogisticsMap[order.id] || getQuickOrderLogistics(order);
                    const accentColor = order.status === S.READY ? '#B45309' : order.status === S.ASSIGNED ? '#2563EB' : order.status === S.PICKED_UP ? '#7C3AED' : '#047857';
                    const accentBg = order.status === S.READY ? '#FFFBEB' : order.status === S.ASSIGNED ? '#EFF6FF' : order.status === S.PICKED_UP ? '#F5F3FF' : '#ECFDF5';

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
                              {order.status === S.READY ? t('status_waiting') : order.status === S.ASSIGNED ? t('status_go_farm') : order.status === S.PICKED_UP ? t('status_on_way') : statusLabel(order.status)}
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
                            <span style={{ background: order.payment.method === 'cod' ? '#FFF7ED' : '#EFF6FF', padding: '4px 10px', borderRadius: '7px', fontSize: '0.78rem', color: order.payment.method === 'cod' ? '#C2410C' : '#1D4ED8', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                              <IndianRupee size={13} /> {order.payment.method === 'cod' && [S.READY, S.ASSIGNED, S.PICKED_UP].includes(order.status) ? `${tx(lang, 'collect')}: ${rupees(order.totalAmount)}` : paymentLabel(order.payment)}
                            </span>
                          </div>
                        </div>

                        <div>
                          {/* Navigation Actions */}
                          {[S.READY, S.ASSIGNED, S.PICKED_UP].includes(order.status) && (
                            <div className="responsive-btn-container" style={{ display: 'flex', gap: '0.65rem', marginBottom: '0.9rem', marginLeft: '0.4rem' }}>
                              <button onClick={() => setTrackingOrder(order)} className="btn-secondary responsive-btn" style={{ flex: 1, padding: '0.58rem', fontSize: '0.82rem' }}>
                                <Map size={14} color="#0F766E" /> See route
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
                                {tx(lang, 'pay')}
                              </p>
                              <p style={{ fontSize: '1.25rem', fontWeight: '800', color: '#15803D', margin: 0 }}>{rupees(riderPay(order))}</p>
                            </div>
                            {order.status === S.READY && <button disabled={taking === order.id} onClick={() => handleAcceptOrder(order)} className="btn-primary" style={{ padding: '0.62rem 1.25rem', fontSize: '0.9rem' }}>{t('btn_accept')}</button>}
                            {order.status === S.ASSIGNED && <div style={{ display: 'flex', gap: '0.5rem' }}><button onClick={() => giveBack(order)} className="btn-secondary" style={{ padding: '0.62rem 0.8rem', fontSize: '0.85rem' }}>Give back</button><button onClick={() => setPickup(order)} className="btn-primary" style={{ padding: '0.62rem 1.25rem', fontSize: '0.9rem' }}><QrCode size={15} /> {tx(lang, 'pickup')}</button></div>}
                            {order.status === S.PICKED_UP && <button onClick={() => setDelivery(order)} className="btn-primary" style={{ padding: '0.62rem 1.25rem', fontSize: '0.9rem' }}>{t('btn_finish')}</button>}
                            {order.status === S.COMPLETED && <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: '#166534', fontWeight: '700', fontSize: '0.88rem' }}><CheckCircle2 size={16} /> {statusLabel(order.status)}</span>}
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

