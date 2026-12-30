// The languages a farmer can choose. The app opens in English and changes by itself when it hears another one.
// Punjabi, Urdu and Haryanvi are still complete in the code. To bring one back, add it to this list.
export const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'hi', name: 'हिंदी' },
  { code: 'as', name: 'অসমীয়া' },
  { code: 'bn', name: 'বাংলা' },
  { code: 'bh', name: 'बिहारी (भोजपुरी)' }
];
const OFFERED = new Set(LANGUAGES.map((l) => l.code));
// Speakers of a hidden language understand Hindi best.
const NEAREST = { hr: 'hi', pa: 'hi', ur: 'hi' };
export const offered = (code) => (OFFERED.has(code) ? code : NEAREST[code] || 'en');
