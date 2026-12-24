// Lets admins teach the KhetFlow grader new crops. Farmers use it through api/scan.js.
import { addLessons, selfTest, teach } from './_lib/quality.js';
import { db, endpoint, log, requireRole, text, UserError } from './_lib/server.js';

export default endpoint({
  async selftest() {
    return selfTest();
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
