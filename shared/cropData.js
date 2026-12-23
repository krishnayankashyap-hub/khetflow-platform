// Reference data for each crop. Prices here are KhetFlow's own reference rates (Rs per kg), used only
// when no official Agmarknet price is available, and they are always labelled as reference rates.
export const CROP_DATA = {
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

const DEFAULT_CROP = { crop: '', icon: '🌾', gradeA: 35, gradeB: 25, gradeC: 15, unitWeightKg: 0.12, shelfLifeDays: 14, trend: 'stable', bestUseB: 'Kitchen chopping', bestUseC: 'Purees and gravies' };

export function cropKey(name = '') {
  const key = String(name).trim().toLowerCase();
  if (!key) return '';
  if (CROP_DATA[key]) return key;
  return Object.keys(CROP_DATA).filter((k) => key.includes(k)).sort((a, b) => b.length - a.length)[0] || '';
}

export const cropInfo = (name = '') => CROP_DATA[cropKey(name)] || { ...DEFAULT_CROP, crop: name };
export const TICKER_CROPS = ['tomato', 'onion', 'potato', 'spinach', 'carrot', 'cauliflower', 'okra', 'brinjal', 'ginger', 'garlic'];

// Names used by Agmarknet for the crops KhetFlow sells.
const AGMARKNET_NAMES = {
  tomato: /^tomato/i, onion: /^onion(?! green)/i, potato: /^potato/i, carrot: /^carrot/i, cabbage: /^cabbage/i,
  cauliflower: /^cauliflower/i, spinach: /^spinach/i, brinjal: /^brinjal/i, okra: /^(bhindi|okra)/i,
  ginger: /^ginger\s*\(green\)/i, garlic: /^garlic/i, peas: /^(green peas|peas wet)/i, capsicum: /^capsicum/i,
  chilli: /^green chilli/i, 'bottle gourd': /^bottle gourd/i, 'bitter gourd': /^bitter gourd/i, apple: /^apple/i,
  banana: /^banana(?! - green)/i, mango: /^mango(?! \(raw)/i, orange: /^orange/i, grapes: /^grapes/i, papaya: /^papaya(?! \(raw)/i,
  pomegranate: /^pomegranate/i, guava: /^guava/i, watermelon: /^water melon/i, muskmelon: /^karbuja/i, pineapple: /^pineapple/i
};

export const agmarknetCropKey = (commodity = '') => Object.keys(AGMARKNET_NAMES).find((k) => AGMARKNET_NAMES[k].test(commodity.trim())) || '';
