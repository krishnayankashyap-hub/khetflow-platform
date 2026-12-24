import { VEHICLE_NAMES } from '../../../shared/highway.js';

export const vehicleWord = (type) => VEHICLE_NAMES[type] || 'truck';
// Which kind of vehicle has the sacks now, or comes for them.
export const vehicleOf = (o) => (o.relay ? (o.riderId === o.relay.second.riderId ? o.relay.second.vehicleType : o.relay.first.vehicleType) : o.vehicleType) || '';
