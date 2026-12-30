// Voice on the login page. The farmer answers simple questions and the form fills itself. Only the password is typed:
// spoken aloud, everyone nearby would hear it. Speech is heard by the phone's own free engine, so no login is needed.
import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { ownPlaces, searchPlaces } from '../../../shared/places.js';
import { placesBySound } from '../../../shared/spokenPlace.js';
import { detectLanguage, findVehicle, mobileFrom, readDigits, smallTalk, spokenName, understandLogin } from '../../../shared/voiceIntent.js';
import { auth } from '../firebase/config';
import { offered } from '../lib/languages';
import { browserSpeech, hasBrowserSpeech, speak, wakeVoice } from '../lib/listen';
import { loginLine, spell } from '../lib/loginWords';
import { keepVoice } from '../lib/voiceCarry';

const TRIES = 3;
// A phone listens in one language at a time. Until the farmer's language is known, a question that was not understood
// is asked again in the next of these.
const EARS = ['en', 'hi', 'as', 'bn'];
const TYPING_MS = 120_000;
const STOP = Symbol('stop');
const rest = (ms) => new Promise((r) => setTimeout(r, ms));

// form: what is filled in now. fill(part): changes it. submit(): logs in, gives '' or what went wrong.
// open(page): 'login' or 'register'. pickPlace(place): a place with its exact spot.
export default function LoginVoice({ lang, setLang, isLogin, form, fill, pickPlace, submit, open }) {
  const [phase, setPhase] = useState('idle');
  const [heard, setHeard] = useState('');
  const [line, setLine] = useState('');
  const session = useRef(null);
  const live = useRef(null);
  useEffect(() => { live.current = { isLogin, form, fill, pickPlace, submit, open }; });
  useEffect(() => {
    const hide = () => { if (document.hidden) session.current?.abort(); };
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      if (session.current && !session.current.signal.aborted && auth.currentUser) keepVoice(true);
      session.current?.abort();
    };
  }, []);

  const start = async () => {
    if (session.current) { session.current.abort(); return; }
    const stop = new AbortController();
    const { signal } = stop;
    session.current = stop;
    let spoken = lang;
    // English is only the start. The first words of the farmer show the language.
    let settled = lang !== 'en';
    const follow = (next) => { settled = true; if (next && next !== spoken) { spoken = next; setLang(next); return true; } return false; };
    wakeVoice();
    setHeard('');

    const say = async (key, vars, before = '') => {
      if (signal.aborted) throw STOP;
      const text = before + loginLine(spoken, key, vars);
      setLine(text);
      setPhase('speaking');
      await speak(text, spoken, signal);
      await rest(60);
      if (signal.aborted) throw STOP;
    };
    const listen = async (options) => {
      setPhase('listening');
      const said = await browserSpeech(spoken, signal, { onWords: setHeard, ...options });
      if (signal.aborted) throw STOP;
      return said;
    };
    // Asks until the answer makes sense. read(said) gives the answer, or null. After three tries the farmer types.
    const ask = async (key, vars, read, options) => {
      let before = options?.before || '';
      const ears = settled ? [] : [spoken, ...EARS.filter((e) => e !== spoken)];
      for (let n = 0; n < (settled ? TRIES : EARS.length); n++) {
        if (!settled && ears[n]) spoken = ears[n];
        await say(key, vars, before);
        const said = await listen(options);
        // The language is taken from the words. A name or a place alone does not change it.
        const language = said && detectLanguage(said, spoken);
        const changed = language ? follow(offered(language)) : false;
        // In a name or a place, a word such as "bus" is not a command, unless it stands alone.
        const r = options?.free && said.trim().includes(' ') ? { intent: 'free' } : understandLogin(said);
        if (r.intent === 'quiet') { await say('bye'); throw STOP; }
        if (r.intent === 'language') { follow(offered(r.lang)); before = `${loginLine(spoken, 'changed')} `; n = -1; continue; }
        const answer = said ? read(said, r) : null;
        if (answer !== null) { if (!settled && spoken !== lang) follow(spoken); return answer; }
        if (smallTalk(said)) { before = loginLine(spoken, 'hi'); continue; }
        before = said && !changed ? loginLine(spoken, 'again') : '';
      }
      if (!settled) spoken = lang;
      return null;
    };
    const quick = { decide: (w) => ['yes', 'no', 'fresh', 'language'].includes(understandLogin(w).intent), fits: (w) => understandLogin(w).intent !== 'unknown' };
    const yesNo = (key, vars) => ask(key, vars, (_, r) => (['yes', 'login'].includes(r.intent) ? true : r.intent === 'no' ? false : null), quick);
    // Waits, with the microphone off, until something is typed and the fingers rest.
    const typed = async (key, name, ready) => {
      const secret = name === 'password';
      const box = document.querySelector(`input[name="${name}"]`);
      box?.focus();
      box?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      await say(key);
      setPhase(secret ? 'typing' : 'waiting');
      const began = Date.now();
      let [last, at] = [live.current.form[name], Date.now()];
      while (Date.now() - began < TYPING_MS) {
        await rest(200);
        if (signal.aborted) throw STOP;
        const now = live.current.form[name];
        if (now !== last) { last = now; at = Date.now(); }
        if (ready(now) && Date.now() - at > 2500) return;
      }
      await say('bye');
      throw STOP;
    };
    // The farmer may also type an answer. Then the question counts as answered.
    const orType = async (answer, name, ready) => { if (answer === null) await typed('type', name, ready); return answer; };

    const phone = async () => {
      let digits = '';
      for (let n = 0; n < TRIES * 2; n++) {
        const said = await ask(digits ? 'more' : 'phone', { digits: spell(digits) }, (words) => (readDigits(words) || null), { fits: (w) => readDigits(w).length > 0, decide: (w) => Boolean(mobileFrom(digits + readDigits(w))) });
        if (said === null) break;
        // A farmer who starts again from the first digit is understood too.
        const whole = mobileFrom(digits + said) || mobileFrom(said);
        if (whole) {
          live.current.fill({ identifier: whole });
          if (await yesNo('isIt', { digits: spell(whole) })) return;
          live.current.fill({ identifier: '' });
          digits = '';
        } else if ((digits + said).length < 10) digits += said;
        else { digits = ''; await say('phoneAgain'); }
      }
      await typed('type', 'identifier', (v) => v.includes('@') || v.replace(/\D/g, '').length >= 10);
    };
    // The answer is shown in the form, so it is not read back. "No" means that the last answer was wrong: gives 'back'.
    const words = async (key, name, vars) => {
      const said = await orType(await ask(key, vars, (w) => (understandLogin(w).intent === 'no' && w.trim().split(' ').length < 3 ? 'back' : spokenName(w) || null), { free: true }), name, (v) => v.trim().length > 1);
      if (said && said !== 'back') live.current.fill({ [name]: said });
      return said;
    };
    const names = async () => {
      for (let n = 0; n < TRIES; n++) {
        const said = await words('name', 'farmerName');
        if (await words('farm', 'farmName', { name: (said && said !== 'back' ? said : live.current.form.farmerName).split(' ')[0] }) !== 'back') return;
      }
    };
    const place = async () => {
      for (let n = 0; n < TRIES; n++) {
        const said = await orType(await ask('place', {}, (w) => spokenName(w) || null, { free: true }), 'location', (v) => v.trim().length > 1);
        if (said === null) return;
        live.current.fill({ location: said, pin: null });
        setPhase('thinking');
        const list = await ownPlaces(said).catch(() => []).then((list) => (list.length ? list : placesBySound(said).catch(() => []))).then((list) => (list.length ? list : searchPlaces(said, { signal: AbortSignal.timeout(6000) }).catch(() => [])));
        if (signal.aborted) throw STOP;
        // Several villages sound alike, so the next one is offered too.
        for (const found of list.length ? list.slice(0, 3) : [null]) {
          if (await yesNo('right', { what: found?.text || said }) !== false) { if (found) live.current.pickPlace(found); return; }
        }
        live.current.fill({ location: '', pin: null });
      }
      await typed('type', 'location', (v) => v.trim().length > 1);
    };
    const vehicle = async () => {
      if (!(await yesNo('vehicle'))) { live.current.fill({ hasTransport: false }); return; }
      const type = await ask('which', {}, (w) => findVehicle(w) || null);
      if (!type) return;
      live.current.fill({ hasTransport: true, vehicleType: type });
      await rest(200);
      await typed('plate', 'vehiclePlate', (v) => v.trim().length > 3);
    };

    try {
      if (!hasBrowserSpeech()) { await say('noHear'); return; }
      let first = true;
      try { first = !window.localStorage.getItem('khetflow_farmer_lang'); } catch { /* private mode */ }
      if (!first) settled = true;
      let has = live.current.isLogin ? await ask('hello', {}, (_, r) => ({ yes: true, login: true, no: false, fresh: false }[r.intent] ?? null), quick) : false;
      if (has === null) has = true;
      if (has !== live.current.isLogin) { live.current.open(has ? 'login' : 'register'); await rest(250); }
      if (!has) await names();
      await phone();
      if (!has) { await place(); await vehicle(); }
      for (let n = 0; n < TRIES; n++) {
        await typed(has ? 'password' : 'newPassword', 'password', (v) => v.length >= 6);
        if (await yesNo(has ? 'enter' : 'create') === false) continue;
        setPhase('thinking');
        const why = await live.current.submit();
        if (!why) { keepVoice(true); return; }
        await say('wrong', { why });
        live.current.fill({ password: '' });
      }
      await say('bye');
    } catch (err) {
      if (err !== STOP && !signal.aborted) {
        const key = ['NotAllowedError', 'NotFoundError'].includes(err.name) ? 'noMic' : 'noHear';
        await say(key).catch(() => {});
      }
    } finally {
      if (session.current === stop) session.current = null;
      setPhase('idle');
      setHeard('');
      if (signal.aborted) setLine('');
    }
  };

  const active = phase !== 'idle';
  return (
    <div className="mb-4">
      <button type="button" onClick={start} aria-pressed={active} className={`w-full min-h-[52px] rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 border-2 transition-colors ${active ? 'bg-rose-50 border-rose-500 text-rose-700' : 'bg-emerald-50 border-emerald-600 text-emerald-800 hover:bg-emerald-100'}`}>
        {active ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-5 h-5" />}
        {loginLine(lang, active ? 'stop' : 'button')}
      </button>
      {(active || line) && (
        <div role="status" aria-live="polite" className="mt-2 rounded-xl bg-slate-900 text-white px-3.5 py-2.5 text-sm font-bold leading-snug">
          <p>{line}</p>
          {phase === 'typing' && <p className="text-amber-300 text-xs mt-1">{loginLine(lang, 'secret')}</p>}
          {phase === 'listening' && <p className="text-emerald-300 text-xs mt-1">{heard || loginLine(lang, 'listening')}</p>}
        </div>
      )}
    </div>
  );
}
