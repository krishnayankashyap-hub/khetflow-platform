import { riderEarning } from '../../../shared/orderRules.js';

// Riders are paid for the full trip even when the kitchen paid a shared-truck price.
export const riderPay = (o) => riderEarning({ deliveryFee: o.soloFee ?? o.deliveryFee });
export const MAX_KG = { bike: 60, scooter: 60, auto: 500, tempo: 1500, van: 1500, car: 300, truck: 15000, bus: 3000 };
export const fitsVehicle = (o, rider) => o.totalKg <= (MAX_KG[rider?.vehicleType] || 15000);
export const VEHICLES = [['tempo', 'Tempo'], ['van', 'Pickup van'], ['truck', 'Truck'], ['auto', 'Cargo auto'], ['car', 'Car'], ['bus', 'Bus'], ['bike', 'Motorbike'], ['scooter', 'Scooter']];
