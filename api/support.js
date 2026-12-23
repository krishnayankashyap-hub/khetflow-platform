// Complaints from farmers, kitchens and riders.
import { anyRole, db, endpoint, photo, text, Timestamp, UserError } from './_lib/server.js';

const CATEGORIES = ['quality', 'quantity', 'late', 'payment', 'behaviour', 'breakdown', 'accident', 'shop_closed', 'wrong_location', 'app', 'other'];
const URGENT = ['accident', 'breakdown'];
const complaints = () => db().collection('complaints');

export default endpoint({
  create: async (user, body) => {
    const actor = await anyRole(user);
    const description = text(body.description, 1500);
    if (description.length < 10) throw new UserError('Please describe the problem in a few more words.');
    const category = CATEGORIES.includes(body.category) ? body.category : 'other';
    const open = await complaints().where('uid', '==', user.uid).get();
    if (open.docs.filter((d) => d.data().status !== 'resolved').length >= 10) throw new UserError('You have many open complaints. Please wait for a reply first.', 429);
    let orderId = '';
    if (body.orderId) {
      const snap = await db().collection('orders').doc(text(body.orderId, 60) || '-').get();
      const o = snap.data();
      if (!o || ![o.farmerId, o.businessId, o.riderId].includes(user.uid)) throw new UserError('This order was not found.', 404);
      orderId = snap.id;
      await snap.ref.update({ complaintOpen: true });
    }
    const ref = complaints().doc();
    await ref.set({
      uid: user.uid, role: actor.role, name: actor.name, phone: actor.profile.phone || '', category, description, orderId, photo: photo(body.photo),
      status: 'open', priority: URGENT.includes(category) ? 'urgent' : 'normal', messages: [], createdAt: Timestamp.now(), updatedAt: Timestamp.now()
    });
    return { complaintId: ref.id };
  },
  reply: async (user, body) => {
    const actor = await anyRole(user);
    const message = text(body.message, 1000);
    if (!message) throw new UserError('Please write a message.');
    const ref = complaints().doc(text(body.complaintId, 60) || '-');
    await db().runTransaction(async (tx) => {
      const c = (await tx.get(ref)).data();
      if (c?.uid !== user.uid) throw new UserError('Complaint not found.', 404);
      if (c.messages.length >= 50) throw new UserError('This conversation is full. Please open a new complaint.');
      tx.update(ref, { messages: [...c.messages, { from: actor.role, name: actor.name, text: message, at: Timestamp.now() }], status: c.status === 'resolved' ? 'open' : c.status, updatedAt: Timestamp.now() });
    });
    return {};
  }
});
