// Hands-free voice: one tap turns it on. Then it keeps listening, acts on keywords, and speaks back,
// until the farmer says stop, taps again, or is silent for a while.
import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { callApi } from '../../../shared/api.js';
import { canActNow, detectLanguage, smallTalk, understand } from '../../../shared/voiceIntent.js';
import { auth } from '../firebase/config';
import { browserSpeech, hasBrowserSpeech, openMic, recordSentence, speak, wakeVoice } from '../lib/listen';
import { loginLine } from '../lib/loginWords';
import { offered } from '../lib/languages';
import { whyKey } from '../lib/moreWords';
import { cropIn, tx } from '../lib/text';
import { takeVoice } from '../lib/voiceCarry';
import { useScreenOpen, voiceScreen } from '../lib/voiceScreen';

const SILENT_MS = 90_000;
// On a selling screen the farmer hears once more what to do, when nothing was said for this long.
const REMIND_MS = 15_000;
// A second guess of the phone is used only for things that do no harm: opening a page, or the scan.
const harmless = (r) => canActNow(r) || ['list', 'mandi'].includes(r.intent);
const rest = (ms) => new Promise((r) => setTimeout(r, ms));

export default function FarmerVoiceAssistant({ lang, setLang, actions, info }) {
  const [phase, setPhase] = useState('idle');
  const [heard, setHeard] = useState('');
  const [reply, setReply] = useState('');
  const [level, setLevel] = useState(0);
  const screenOpen = useScreenOpen();
  const session = useRef(null);
  const live = useRef({ actions, info });
  useEffect(() => { live.current = { actions, info }; });
  useEffect(() => () => session.current?.abort(), []);
  useEffect(() => { window.speechSynthesis?.getVoices(); }, []);
  // The microphone never stays on in the background.
  useEffect(() => {
    const hide = () => { if (document.hidden) session.current?.abort(); };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);

  const start = async (welcome = false) => {
    if (session.current) { session.current.abort(); return; }
    if (!welcome) wakeVoice();
    const stop = new AbortController();
    const { signal } = stop;
    session.current = stop;
    let mic = null;
    let spoken = lang;
    // How many sentences in a row made no sense, and what the app has just offered: { yes, crop, last }.
    let lost = 0;
    let offer = null;
    let reminded = false;
    // English is only the start. Until a sentence shows the farmer's language, the server listens first, because it finds the language by itself.
    let settled = lang !== 'en';
    // Set when the phone could not make sense of a sentence: perhaps another language was spoken.
    let puzzled = false;
    // The phone's own engine is free and quick. Assamese is better on the server, so that is tried first there.
    const broken = { phone: !hasBrowserSpeech(), server: !(navigator.mediaDevices?.getUserMedia && window.MediaRecorder) };
    setHeard('');
    setReply('');

    const say = (key, vars) => tell(tx(spoken, key, vars));
    const tell = async (line) => {
      setReply(line);
      setPhase('speaking');
      await speak(line, spoken, signal);
      // A short pause, so that it does not hear itself.
      await rest(60);
    };

    const why = (message) => (spoken === 'en' ? message : tx(spoken, whyKey(message)));
    const speakNow = (next) => { settled = true; if (next && next !== spoken) { spoken = next; setLang(next); } };

    const byPhone = async (expect) => {
      // A phone lets only one listener use the microphone.
      mic?.close();
      mic = null;
      setPhase('listening');
      // An answer such as yes or no is never taken from a second guess.
      const fits = (words, first) => { const r = understand(words, expect); return first ? r.intent !== 'unknown' : expect === 'sheet' ? r.intent === 'fill' : (!expect || expect === 'offer') && harmless(r); };
      const said = await browserSpeech(spoken, signal, { onWords: setHeard, decide: (words) => (!expect || expect === 'offer') && canActNow(understand(words)), fits });
      if (!said) return { intent: 'nothing' };
      const result = understand(said, expect);
      const language = detectLanguage(said, spoken);
      if (language && offered(language) !== spoken) speakNow(offered(language));
      if (smallTalk(said) && result.intent === 'unknown') return { ...result, said };
      if (result.intent !== 'unknown' || said.split(' ').length < 3) return result;
      // No keyword matched: a language model reads the sentence, if it is free right now.
      setPhase('thinking');
      return callApi(auth, 'voice', { action: 'think', said, expect }).then((r) => r.result).catch(() => result).then((r) => { puzzled = r.intent === 'unknown'; return r; });
    };
    const byServer = async (expect) => {
      setPhase('listening');
      mic ||= await openMic();
      const audio = await recordSentence(mic, { onLevel: setLevel, signal });
      if (!audio || signal.aborted) return { intent: 'nothing' };
      setPhase('thinking');
      const r = await callApi(auth, 'voice', { action: 'hear', audio, lang: spoken, expect });
      if (r.said) setHeard(r.said);
      // The app follows the farmer's language as soon as the words show it.
      const language = r.said && detectLanguage(r.said, spoken);
      if (language) speakNow(offered(language));
      return { ...r.result, said: r.said };
    };

    // One sentence. If one way of listening fails, the other one takes over.
    const listen = async (expect = null) => {
      const order = spoken === 'as' || puzzled || !settled ? ['server', 'phone'] : ['phone', 'server'];
      puzzled = false;
      let problem = null;
      for (const way of order) {
        if (signal.aborted) return { intent: 'stop' };
        if (broken[way]) continue;
        try {
          const r = await (way === 'phone' ? byPhone(expect) : byServer(expect));
          return signal.aborted ? { intent: 'stop' } : r;
        } catch (err) {
          if (err.name === 'NotAllowedError' || err.name === 'NotFoundError') throw err;
          broken[way] = true;
          problem = err;
        }
      }
      // Technical details mean nothing to a farmer; messages from our own server have a code.
      throw problem?.code && problem.code !== 'no-engine' ? problem : new Error(tx(spoken, 'notHeard'));
    };
    // Waits for an answer to a question.
    const answer = async (expect) => {
      const r = await listen(expect);
      return ['quiet', 'close'].includes(r.intent) ? { intent: 'no' } : r;
    };

    const isYes = async () => (await answer('confirm')).intent === 'yes';

    // Says what was done, in one short line, and listens again.
    const done = async (key, vars) => { offer = { last: true }; await say(key, vars); };
    const ask = async (key, vars, yes, extra = {}) => { offer = { yes, ...extra }; await say(key, vars); };
    const words = ({ key, vars = {} }) => say(key, { ...vars, ...(vars.crop ? { crop: cropIn(spoken, vars.crop) } : {}), ...(vars.why !== undefined ? { why: why(vars.why) } : {}) });
    // What to do on the screen that is open now.
    const guide = () => { const line = voiceScreen()?.guide?.(); return line ? words(line) : undefined; };
    const settle = async (ms = 6000) => {
      await rest(350);
      for (let t = 0; t < ms && !signal.aborted && voiceScreen()?.busy; t += 150) await rest(150);
    };

    // Nothing is sold without a scan, so selling opens the camera. A crop that was named is already chosen there.
    const sell = async (r) => {
      offer = null;
      live.current.actions.scan();
      await settle();
      if (r.crop) await voiceScreen()?.crop?.(r);
      const weight = r.sackKg > 0 ? r : r.kg > 0 && r.kg <= 100 && !r.sacks ? { kg: r.kg } : null;
      if (weight) { await rest(120); await voiceScreen()?.fill?.(weight); }
      await rest(150);
      return guide();
    };

    // Commands for the screen that is open now, such as the scanner or the price.
    const onScreen = async (screen, r) => {
      if (r.intent === 'help') { await guide(); return true; }
      const no = screen.no ? 'no' : screen.done ? 'done' : 'close';
      const act = { capture: 'capture', scan: 'capture', again: 'again', next: 'next', yes: 'next', mark_ready: 'next', close: 'close', no, heap: 'heap', few: 'few', fill: 'fill', done: 'done' }[r.intent] || (r.intent === 'list' ? (r.crop ? 'crop' : 'next') : '');
      if (!act || !screen[act]) return false;
      if (['capture', 'next'].includes(act)) {
        if (screen.before) await say(screen.before); else if (act === 'capture' && !screen.next) await say('sayPhoto');
        setPhase('thinking');
      }
      const line = await screen[act](r);
      if (signal.aborted) return true;
      if (line?.more) { await done(line.key, { ...line.vars, crop: cropIn(spoken, line.vars.crop) }); return true; }
      // The price screen has just opened: it tells the fair price itself.
      if (line?.key === 'sayPrice') { await settle(); await guide(); return true; }
      if (line) await words(line);
      return true;
    };

    const obey = async (r) => {
      const { actions: a, info: i } = live.current;
      const name = r.crop && cropIn(spoken, r.crop);
      const accept = async (o) => { await a.order(o, 'farmer_accept'); return say('accepted'); };
      switch (r.intent) {
        case 'list': case 'fill': return sell(r);
        case 'accept_order': { const o = i.firstOrder('placed'); return o ? accept(o) : done('noOrder'); }
        case 'reject_order': { const o = i.firstOrder('placed'); if (!o) return done('noOrder'); await say('sureReject', { name: o.businessName }); if (!(await isYes())) return done('stopped'); await a.order(o, 'farmer_reject'); return done('rejected'); }
        case 'mark_ready': { const o = i.firstOrder('confirmed'); if (!o) return done('noOrder'); await a.order(o, 'mark_ready'); return done('readied'); }
        case 'remove_listing': { const l = i.listing(r.crop); if (!l) return done('noListing', { crop: name }); await say('sureRemove', { crop: name }); if (!(await isYes())) return done('stopped'); await a.removeListing(l); return done('removed', { crop: name }); }
        case 'change_price': { const l = i.listing(r.crop); if (!l) return done('noListing', { crop: name }); await a.setPrice(l, r.price); return done('priceSet', { crop: name, price: r.price }); }
        case 'orders': {
          a.go('orders');
          const o = i.firstOrder('placed');
          if (!o) return done('sayOrders', { n: i.activeOrders });
          await say('sayOrders', { n: i.activeOrders });
          return ask('askAccept', { name: o.businessName }, () => accept(o));
        }
        case 'earnings': a.go('transactions'); return done('sayEarn', { earned: Math.round(i.earned), pending: Math.round(i.pending) });
        case 'score': a.go('khetscore'); return done('sayScore', { score: i.score });
        case 'mandi': {
          a.go('mandi');
          if (!r.crop) return done('sayRates');
          await say('sayMandi', { crop: name, price: i.mandi(r.crop) });
          return ask('askSell', { crop: name }, () => sell({ crop: r.crop }), { crop: r.crop });
        }
        case 'transport': a.go('transport'); return done('sayTrucks');
        case 'complaint': a.go('support'); return say('saySupport');
        case 'pause_listing': case 'resume_listing': { const l = i.listing(r.crop, r.intent === 'resume_listing'); if (!l) return done('noListing', { crop: name }); await a.showListing(l, r.intent === 'resume_listing'); return done(r.intent === 'resume_listing' ? 'sayResumed' : 'sayPaused', { crop: name }); }
        case 'home': a.go('listings'); return done('sayHome');
        case 'weather': { a.go('listings'); const w = i.weather(); return w ? done('sayWeather', { temp: w.temp, rain: tx(spoken, w.rain ? 'rainYes' : 'rainNo') }) : done('sayHome'); }
        case 'language': if (offered(r.lang) !== r.lang) return say('sayLangs'); speakNow(r.lang); return done('sayLang');
        case 'help': return say('sayHelp');
        case 'scan': case 'capture': case 'heap': case 'few': return sell({});
        case 'close': a.go('listings'); return done('sayHome');
        case 'no': return done('stopped');
        default: {
          const chat = smallTalk(r.said);
          if (chat) { offer = { last: true }; return say({ hello: 'sayHi', thanks: 'sayThanks', who: 'sayWho' }[chat], { name: i.name }); }
          lost += 1;
          // On a selling screen the useful answer is what to do there.
          if (voiceScreen()?.guide?.()) return guide();
          return say(lost % 2 ? 'unsure1' : 'unsure2');
        }
      }
    };

    try {
      await (welcome ? tell(loginLine(spoken, 'welcome')) : say('onNow'));
      let lastSpoke = Date.now();
      while (!signal.aborted) {
        const screen = voiceScreen();
        // Every selling screen asks a question, so a plain yes or no counts there.
        const r = await listen(screen?.fill ? 'sheet' : screen || offer ? 'offer' : null);
        if (r.intent === 'stop') break;
        if (r.intent === 'nothing') {
          if (Date.now() - lastSpoke > SILENT_MS) { await say('ended'); break; }
          if (!reminded && screen?.guide?.() && Date.now() - lastSpoke > REMIND_MS) { reminded = true; await guide(); }
          continue;
        }
        lastSpoke = Date.now();
        reminded = false;
        if (r.intent !== 'unknown') lost = 0;
        if (r.intent === 'quiet') { await say('ended'); break; }
        const was = offer;
        offer = null;
        try {
          if (screen && await onScreen(voiceScreen() || {}, r)) { /* done on that screen */ }
          else if (r.intent === 'yes' && was?.yes) await was.yes();
          // "What next?" and the answer is no: the farmer has finished.
          else if (r.intent === 'no' && was?.last) { await say('ended'); break; }
          else if (r.intent === 'no' && was) { offer = { last: true }; await say('sayNext'); }
          else if (r.intent === 'yes') { offer = { last: true }; await say('sayNext'); }
          else await obey(r.intent === 'list' && !r.crop && was?.crop ? { ...r, crop: was.crop } : r);
        } catch (err) {
          if (!signal.aborted) await say('failed', { why: why(err.message) });
        }
        lastSpoke = Date.now();
      }
    } catch (err) {
      if (!signal.aborted) {
        const denied = err.name === 'NotAllowedError' || err.name === 'NotFoundError';
        await say(denied ? 'noMic' : 'failed', { why: why(err.message) });
      }
    } finally {
      mic?.close();
      session.current = null;
      setLevel(0);
      setPhase('idle');
      setHeard('');
      if (signal.aborted) setReply('');
      else setTimeout(() => { if (!session.current) setReply(''); }, 4000);
    }
  };

  // Voice was on at the login page, so it goes on here.
  const latestStart = useRef(start);
  useEffect(() => { latestStart.current = start; });
  useEffect(() => {
    const timer = setTimeout(() => { if (takeVoice()) latestStart.current(true); }, 700);
    return () => clearTimeout(timer);
  }, []);

  const active = phase !== 'idle';
  if (!active && screenOpen && !reply) return null;
  // Over the scanner or the price it moves to the top, so that it never covers a button.
  return (
    <div className={`fixed flex items-start gap-2 pointer-events-none ${screenOpen ? 'top-2 right-16 left-20 z-[230] flex-row-reverse' : 'float-up left-4 right-20 z-50 items-end'}`}>
      <button type="button" onClick={() => start()} aria-pressed={active} aria-label={tx(lang, active ? 'silence' : 'tapSpeak')} title={tx(lang, active ? 'silence' : 'tapSpeak')} className={`pointer-events-auto shrink-0 w-11 h-11 rounded-full shadow-lg grid place-items-center text-white transition-colors ${active ? 'bg-rose-600' : 'bg-emerald-700 hover:bg-emerald-800'}`} style={phase === 'listening' ? { boxShadow: `0 0 0 ${4 + level * 8}px rgba(16,185,129,.35)` } : undefined}>
        {active ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-5 h-5" />}
      </button>
      {(active || reply) && (
        <div role="status" aria-live="polite" className="bg-slate-900/95 text-white rounded-xl px-3 py-2 shadow-lg max-w-xs min-w-0">
          {heard && <p className="text-[11px] font-medium text-slate-300 truncate">{heard}</p>}
          {phase === 'listening' || phase === 'thinking' ? <p className="text-xs font-bold text-emerald-300">{tx(lang, phase)}</p> : <p className="text-xs font-bold leading-snug">{reply}</p>}
        </div>
      )}
    </div>
  );
}
