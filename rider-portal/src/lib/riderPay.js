import { busGoodsKg } from '../../../shared/highway.js';
import { payFor, riderEarning } from '../../../shared/orderRules.js';

// Drivers get 90% of what the kitchen paid. When two drivers share a trip, each sees their own part.
export const riderPay = (o, uid = o.riderId) => (o.relay ? payFor(o, uid) : riderEarning(o));
const MAX_KG = { bike: 60, scooter: 60, auto: 500, tempo: 1500, van: 1500, car: 300, truck: 15000 };
export const maxKg = (rider) => (rider?.vehicleType === 'bus' ? rider.busGoodsKg || busGoodsKg(10_000) : MAX_KG[rider?.vehicleType] || 15000);
// A bus never leaves the main road, so it only gets sacks that wait at a highway stop.
export const fitsVehicle = (o, rider) => o.totalKg <= maxKg(rider) && (rider?.vehicleType !== 'bus' || Boolean(o.highway));
export const busReady = (rider) => rider?.vehicleType !== 'bus' || (rider.busCheck === 'ok' && rider.busNumber === rider.vehicleNumber);
export const VEHICLES = [['tempo', 'Tempo'], ['van', 'Pickup van'], ['truck', 'Truck'], ['bus', 'Bus'], ['auto', 'Cargo auto'], ['car', 'Car'], ['bike', 'Motorbike'], ['scooter', 'Scooter']];
