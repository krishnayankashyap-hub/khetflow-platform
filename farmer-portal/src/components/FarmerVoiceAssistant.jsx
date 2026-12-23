// Bol Kar Becho: the farmer speaks, the app asks for anything missing, reads it back and does it.
import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { callApi } from '../../../shared/api.js';
import { guessLanguage, understand } from '../../../shared/voiceIntent.js';
import { auth } from '../firebase/config';
import { browserSpeech, openMic, recordSentence, speak } from '../lib/listen';
import { cropIn, tx } from '../lib/text';

const MAX_TURNS = 10;
const SERVER_DOWN = ['busy', 'limit', 'setup', 'network', 'ai', 'server'];

export default function FarmerVoiceAssistant({ lang, setLang, actions, info }) {
  const [phase, setPhase] = useState('idle');
  const [heard, setHeard] = useState('');
  const [reply, setReply] = useState('');
  const [level, setLevel] = useState(0);
  const session = useRef(null);
  const live = useRef({ actions, info });
  useEffect(() => { live.current = { actions, info }; });
  useEffect(() => () => session.current?.abort(), []);
  useEffect(() => { window.speechSynthesis?.getVoices(); }, []);

  const start = async () => {
    if (session.current) { session.current.abort(); return; }
    const stop = new AbortController();
    const { signal } = stop;
    session.current = stop;
    let mic = null;
    let spoken = lang;
    let useBrowser = false;
    setHeard('');
    setReply('');

    const say = async (key, vars) => {
      const line = tx(spoken, key, vars);
      setReply(line);
      setPhase('speaking');
      await speak(line, spoken, signal);
    };

    const listen = async (expect = null) => {
      if (signal.aborted) return { intent: 'stop' };
      setPhase('listening');
      if (!useBrowser) {
        try {
          const audio = await recordSentence(mic, { onLevel: setLevel, signal });
          if (signal.aborted) return { intent: 'stop' };
          if (!audio) return { intent: 'nothing' };
          setPhase('thinking');
          const r = await callApi(auth, 'voice', { action: 'hear', audio, lang: spoken, expect });
          if (signal.aborted) return { intent: 'stop' };
          setHeard(r.said);
          // Short answers like "20" say nothing about the language, so only full sentences switch it.
          if (!expect && r.said.split(' ').length > 2 && r.lang !== spoken) { spoken = r.lang; setLang(r.lang); }
          return r.result;
        } catch (err) {
          if (!SERVER_DOWN.includes(err.code)) throw err;
          useBrowser = true;
          setPhase('listening');
        }
      }
      const said = await browserSpeech(spoken, signal).catch(() => { throw new Error(tx(spoken, 'notHeard')); });
      if (signal.aborted) return { intent: 'stop' };
      setHeard(said);
      if (!expect && said.split(' ').length > 2) spoken = guessLanguage(said, spoken);
      return understand(said, expect);
    };

    const isYes = async () => (await listen('confirm')).intent === 'yes';

    const sell = async (first) => {
      const draft = { crop: first.crop, kg: first.kg, price: first.price, grade: first.grade || 'B' };
      let quiet = 0;
      for (let turn = 0; turn < MAX_TURNS && !signal.aborted; turn++) {
        const need = !draft.crop ? 'crop' : !(draft.kg > 0) ? 'kg' : !(draft.price > 0) ? 'price' : 'confirm';
        const name = draft.crop && cropIn(spoken, draft.crop);
        const advice = draft.crop ? live.current.info.advice(draft.crop, draft.grade) : 0;
        await say({ crop: 'askCrop', kg: 'askKg', price: 'askPrice', confirm: 'confirm' }[need], { crop: name, kg: draft.kg, price: need === 'price' ? advice : draft.price, grade: draft.grade });
        const r = await listen(need);
        if (r.intent === 'stop') return;
        if (r.intent === 'no') { await say('stopped'); return; }
        if (r.intent === 'nothing' || r.intent === 'unknown') { quiet += 1; if (quiet >= 3) { await say('stopped'); return; } await say(r.intent === 'nothing' ? 'notHeard' : 'notKnown'); continue; }
        quiet = 0;
        if (r.intent === 'yes' && need === 'price') draft.price = advice;
        else if (r.intent === 'yes' && need === 'confirm') {
          setPhase('thinking');
          await live.current.actions.publish(draft);
          await say('listed', { kg: draft.kg, crop: name });
          return;
        }
        ['crop', 'kg', 'price', 'grade'].forEach((k) => { if (r[k]) draft[k] = r[k]; });
      }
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
        case 'scan': a.scan(); return say('sayScan');
        case 'no': return say('stopped');
        case 'nothing': return say('notHeard');
        case 'stop': return undefined;
        default: return say('notKnown');
      }
    };

    try {
      if (navigator.mediaDevices?.getUserMedia && window.MediaRecorder) mic = await openMic();
      else useBrowser = true;
      await obey(await listen());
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
      if (signal.aborted) setReply('');
      else setTimeout(() => { if (!session.current) setReply(''); }, 5000);
    }
  };

  const active = phase !== 'idle';
  return (
    <div className="fixed bottom-4 left-4 right-20 z-50 flex items-end gap-3 pointer-events-none">
      <button type="button" onClick={start} aria-label={tx(lang, active ? 'silence' : 'tapSpeak')} className={`pointer-events-auto shrink-0 h-16 rounded-full shadow-xl flex items-center justify-center gap-2 font-extrabold text-white transition-colors ${active ? 'w-16 bg-rose-600' : 'px-5 bg-emerald-700'}`}>
        {active ? <Square className="w-6 h-6 fill-current" /> : <><Mic className="w-6 h-6" /><span className="text-sm">{tx(lang, 'tapSpeak')}</span></>}
      </button>
      {(active || reply) && (
        <div role="status" aria-live="polite" className="pointer-events-auto bg-slate-900 text-white rounded-2xl px-4 py-3 shadow-xl max-w-lg min-w-0">
          {heard && <p className="text-sm font-medium text-slate-300">“{heard}”</p>}
          {reply && <p className="text-base font-bold leading-snug">{reply}</p>}
          {['listening', 'thinking'].includes(phase) && <p className="text-sm font-bold text-emerald-300">{tx(lang, phase)}</p>}
          {phase === 'listening' && <div className="flex items-end gap-1 h-5 mt-1.5" aria-hidden="true">{[0.5, 0.8, 1, 0.7, 0.9, 0.6].map((k, i) => <span key={i} className="w-1.5 rounded-full bg-emerald-400 transition-all duration-75" style={{ height: `${Math.max(14, level * k * 100)}%` }} />)}</div>}
        </div>
      )}
    </div>
  );
}
