// Hands-free voice: one tap turns it on. Then it keeps listening, acts on keywords, and speaks back,
// until the farmer says stop, taps again, or is silent for a while.
import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { callApi } from '../../../shared/api.js';
import { canActNow, understand } from '../../../shared/voiceIntent.js';
import { auth } from '../firebase/config';
import { browserSpeech, hasBrowserSpeech, openMic, recordSentence, speak } from '../lib/listen';
import { cropIn, tx } from '../lib/text';
import { useScreenOpen, voiceScreen } from '../lib/voiceScreen';

const SILENT_MS = 90_000;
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

  const start = async () => {
    if (session.current) { session.current.abort(); return; }
    const stop = new AbortController();
    const { signal } = stop;
    session.current = stop;
    let mic = null;
    let spoken = lang;
    let hinted = false;
    // Set when the phone could not make sense of a sentence: perhaps another language was spoken.
    let puzzled = false;
    // The phone's own engine is free and quick. Assamese is better on the server, so that is tried first there.
    const broken = { phone: !hasBrowserSpeech(), server: !(navigator.mediaDevices?.getUserMedia && window.MediaRecorder) };
    setHeard('');
    setReply('');

    const say = async (key, vars) => {
      const line = tx(spoken, key, vars);
      setReply(line);
      setPhase('speaking');
      await speak(line, spoken, signal);
      // A short pause, so that it does not hear itself.
      await rest(250);
    };

    const byPhone = async (expect) => {
      // A phone lets only one listener use the microphone.
      mic?.close();
      mic = null;
      setPhase('listening');
      const said = await browserSpeech(spoken, signal, { onWords: setHeard, decide: (words) => !expect && canActNow(understand(words)) });
      if (!said) return { intent: 'nothing' };
      const result = understand(said, expect);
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
      // The server recognises the language, so the app follows the farmer.
      if (!expect && r.result.intent !== 'unknown' && r.said.split(' ').length > 2 && r.lang !== spoken) { spoken = r.lang; setLang(r.lang); }
      return r.result;
    };

    // One sentence. If one way of listening fails, the other one takes over.
    const listen = async (expect = null) => {
      const order = spoken === 'as' || puzzled ? ['server', 'phone'] : ['phone', 'server'];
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

    // Nothing is sold without a scan, so selling opens the camera. A crop that was named is already chosen there.
    const sell = async (r) => {
      live.current.actions.scan();
      await rest(700);
      if (r.crop) await voiceScreen()?.crop?.(r);
      if (r.sackKg > 0) await voiceScreen()?.fill?.(r);
      return say(r.crop ? 'sayStartHeap' : 'sayHeap');
    };

    // Commands for the screen that is open now, such as the scanner or the price.
    const onScreen = async (screen, r) => {
      const act = { capture: 'capture', scan: 'capture', again: 'again', next: 'next', yes: 'next', close: 'close', no: 'close', heap: 'heap', few: 'few', fill: 'fill', done: 'done' }[r.intent] || (r.intent === 'list' ? (r.crop ? 'crop' : 'next') : '');
      if (!act || !screen[act]) return false;
      if (act === 'capture' && !screen.next) await say('sayPhoto');
      if (['capture', 'next'].includes(act)) setPhase('thinking');
      const line = await screen[act](r);
      if (line && !signal.aborted) await say(line.key, { ...line.vars, ...(line.vars?.crop ? { crop: cropIn(spoken, line.vars.crop) } : {}) });
      return true;
    };

    const obey = async (r) => {
      const { actions: a, info: i } = live.current;
      const name = r.crop && cropIn(spoken, r.crop);
      switch (r.intent) {
        case 'list': case 'fill': return sell(r);
        case 'accept_order': { const o = i.firstOrder('placed'); if (!o) return say('noOrder'); await a.order(o, 'farmer_accept'); return say('accepted'); }
        case 'reject_order': { const o = i.firstOrder('placed'); if (!o) return say('noOrder'); await say('sureReject', { name: o.businessName }); if (!(await isYes())) return say('stopped'); await a.order(o, 'farmer_reject'); return say('rejected'); }
        case 'mark_ready': { const o = i.firstOrder('confirmed'); if (!o) return say('noOrder'); await a.order(o, 'mark_ready'); return say('readied'); }
        case 'remove_listing': { const l = i.listing(r.crop); if (!l) return say('noListing', { crop: name }); await say('sureRemove', { crop: name }); if (!(await isYes())) return say('stopped'); await a.removeListing(l); return say('removed', { crop: name }); }
        case 'change_price': { const l = i.listing(r.crop); if (!l) return say('noListing', { crop: name }); await a.setPrice(l, r.price); return say('priceSet', { crop: name, price: r.price }); }
        case 'orders': a.go('orders'); return say('sayOrders', { n: i.activeOrders });
        case 'earnings': a.go('transactions'); return say('sayEarn', { earned: Math.round(i.earned), pending: Math.round(i.pending) });
        case 'score': a.go('khetscore'); return say('sayScore', { score: i.score });
        case 'mandi': a.go('mandi'); return r.crop ? say('sayMandi', { crop: name, price: i.mandi(r.crop) }) : say('sayRates');
        case 'transport': a.go('transport'); return say('sayTrucks');
        case 'complaint': a.go('support'); return say('saySupport');
        case 'pause_listing': case 'resume_listing': { const l = i.listing(r.crop, r.intent === 'resume_listing'); if (!l) return say('noListing', { crop: name }); await a.showListing(l, r.intent === 'resume_listing'); return say(r.intent === 'resume_listing' ? 'sayResumed' : 'sayPaused', { crop: name }); }
        case 'home': a.go('listings'); return say('sayHome');
        case 'weather': { a.go('listings'); const w = i.weather(); return w ? say('sayWeather', { temp: w.temp, rain: tx(spoken, w.rain ? 'rainYes' : 'rainNo') }) : say('sayHome'); }
        case 'language': spoken = r.lang; setLang(r.lang); return say('sayLang');
        case 'help': return say('sayHelp');
        case 'scan': case 'capture': case 'heap': case 'few': a.scan(); return say('sayHeap');
        case 'close': a.go('listings'); return say('sayHome');
        case 'no': return say('stopped');
        // Talk that is not a command gets one short hint, and after that it is ignored.
        default: if (hinted) return undefined; hinted = true; return say('notKnown');
      }
    };

    try {
      await say('onNow');
      let lastSpoke = Date.now();
      while (!signal.aborted) {
        const screen = voiceScreen();
        const r = await listen(screen?.fill ? 'sheet' : null);
        if (r.intent === 'stop') break;
        if (r.intent === 'nothing') {
          if (Date.now() - lastSpoke > SILENT_MS) { await say('ended'); break; }
          continue;
        }
        lastSpoke = Date.now();
        if (r.intent === 'quiet') { await say('ended'); break; }
        try {
          if (!(screen && await onScreen(voiceScreen() || {}, r))) await obey(r);
        } catch (err) {
          if (!signal.aborted) await say('failed', { why: err.message });
        }
        lastSpoke = Date.now();
      }
    } catch (err) {
      if (!signal.aborted) {
        const denied = err.name === 'NotAllowedError' || err.name === 'NotFoundError';
        await say(denied ? 'noMic' : 'failed', { why: err.message });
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

  const active = phase !== 'idle';
  if (!active && screenOpen && !reply) return null;
  // Over the scanner or the price it moves to the top, so that it never covers a button.
  return (
    <div className={`fixed flex items-start gap-2 pointer-events-none ${screenOpen ? 'top-2 right-16 left-20 z-[230] flex-row-reverse' : 'float-up left-4 right-20 z-50 items-end'}`}>
      <button type="button" onClick={start} aria-pressed={active} aria-label={tx(lang, active ? 'silence' : 'tapSpeak')} title={tx(lang, active ? 'silence' : 'tapSpeak')} className={`pointer-events-auto shrink-0 w-11 h-11 rounded-full shadow-lg grid place-items-center text-white transition-colors ${active ? 'bg-rose-600' : 'bg-emerald-700 hover:bg-emerald-800'}`} style={phase === 'listening' ? { boxShadow: `0 0 0 ${4 + level * 8}px rgba(16,185,129,.35)` } : undefined}>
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
