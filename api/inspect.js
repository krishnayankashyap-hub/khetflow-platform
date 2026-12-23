// The KhetFlow grader: checks single pieces for farmers, and lets admins teach it new crops.
import { addLessons, inspect, knownCrops, selfTest, teach } from './_lib/quality.js';
import { db, endpoint, log, requireRole, spendDailyAllowance, text, UserError } from './_lib/server.js';

const DAILY_LIMIT = 150;

export default endpoint({
  async selftest() {
    return selfTest();
  },
  async crops() {
    return { crops: await knownCrops() };
  },
  async check(user, { pieces }) {
    await requireRole(user, 'farmer');
    if (!Array.isArray(pieces) || !pieces.length || pieces.length > 24) throw new UserError('Send 1 to 24 pieces at a time.');
    await spendDailyAllowance(user.uid, 'inspect', DAILY_LIMIT);
    return { checks: await inspect(pieces.map((p) => ({ crop: text(p?.crop, 40), image: p?.image }))) };
  },
  async add_lessons(user, { crop, label, images }) {
    const admin = await requireRole(user, 'admin');
    return addLessons(admin, text(crop, 40), label, images);
  },
  async teach(user, { crop }) {
    const admin = await requireRole(user, 'admin');
    const out = await teach(admin, text(crop, 40));
    await log(admin, 'teach_grader', out.crop, { live: out.live, rightWhenSure: `${Math.round(out.result.sure * 100)}%` });
    return out;
  },
  async delete_lesson(user, { id }) {
    await requireRole(user, 'admin');
    if (!/^[\w-]{1,80}$/.test(String(id))) throw new UserError('Photo not found.', 404);
    await db().collection('grader_lessons').doc(String(id)).delete();
    return {};
  }
}, { open: ['selftest'] });
