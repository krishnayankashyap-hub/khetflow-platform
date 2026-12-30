// Records one spoken sentence and stops by itself when the person finishes speaking.
const SILENCE_MS = 1000;
const WAIT_FOR_SPEECH_MS = 6000;
const MAX_MS = 15000;

const readFile = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(new Error('The recording could not be read.'));
  r.readAsDataURL(blob);
});

export async function openMic() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  await ctx.resume();
  const meter = ctx.createAnalyser();
  meter.fftSize = 1024;
  ctx.createMediaStreamSource(stream).connect(meter);
  return { stream, ctx, meter, close: () => { stream.getTracks().forEach((t) => t.stop()); ctx.close().catch(() => {}); } };
}

// Returns a data URL, or '' when nobody spoke. onLevel gets 0..1 for the moving bars.
export function recordSentence(mic, { onLevel, signal }) {
  const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => window.MediaRecorder?.isTypeSupported(t)) || '';
  const recorder = new MediaRecorder(mic.stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 24000 });
  const parts = [];
  const samples = new Float32Array(mic.meter.fftSize);
  return new Promise((resolve, reject) => {
    const started = performance.now();
    let spokeAt = 0;
    let loudMs = 0;
    let noise = 0.012;
    let last = started;
    const timer = setInterval(() => {
      mic.meter.getFloatTimeDomainData(samples);
      const level = Math.sqrt(samples.reduce((s, v) => s + v * v, 0) / samples.length);
      const now = performance.now();
      // The first moments teach us how noisy the place is.
      if (now - started < 350) noise = Math.max(noise, Math.min(0.05, level * 1.2));
      const loud = level > noise * 2;
      if (loud) { loudMs += now - last; spokeAt = now; }
      last = now;
      onLevel?.(Math.min(1, level * 9));
      const spoke = loudMs > 180;
      if ((spoke && now - spokeAt > SILENCE_MS) || (!spoke && now - started > WAIT_FOR_SPEECH_MS) || now - started > MAX_MS || signal.aborted) {
        clearInterval(timer);
        recorder.onstop = () => (!spoke || signal.aborted ? resolve('') : readFile(new Blob(parts, { type: (recorder.mimeType || type).split(';')[0] })).then(resolve, reject));
        recorder.stop();
      }
    }, 60);
    recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);
    recorder.onerror = () => { clearInterval(timer); reject(new Error('The recording stopped.')); };
    recorder.start(250);
  });
}

// If a phone does not know the first language code, the next one is tried. Bengali is written almost like Assamese.
const BROWSER_LANG = { en: ['en-IN'], hi: ['hi-IN'], hr: ['hi-IN'], bh: ['hi-IN'], as: ['as-IN', 'bn-IN'], bn: ['bn-IN', 'bn-BD'], pa: ['pa-Guru-IN', 'pa-IN'], ur: ['ur-IN', 'ur-PK'] };
const unknownCodes = new Set();

export const hasBrowserSpeech = () => Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
const HOLD_MS = 300;
const GUESSES = 3;

// The phone's own speech engine: free and quick. It hears words while they are spoken, so decide(text) can end
// the sentence as soon as a keyword is clear. The engine also offers second and third guesses: when the first one
// makes no sense, fits(text, isFirst) picks the next one that does. Resolves with the sentence, or '' when nobody spoke.
export async function browserSpeech(lang, signal, options = {}) {
  const codes = (BROWSER_LANG[lang] || ['en-IN']).filter((c) => !unknownCodes.has(c));
  for (const code of codes) {
    try {
      return await hearOnce(code, signal, options);
    } catch (err) {
      if (err.message !== 'language-not-supported') throw err;
      unknownCodes.add(code);
    }
  }
  throw Object.assign(new Error('language-not-supported'), { code: 'no-engine' });
}

function hearOnce(code, signal, { decide, onWords, fits }) {
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) return Promise.reject(Object.assign(new Error('no-speech-support'), { code: 'no-engine' }));
  return new Promise((resolve, reject) => {
    const rec = new Speech();
    rec.lang = code;
    rec.interimResults = true;
    rec.maxAlternatives = GUESSES;
    let said = '';
    let guesses = [];
    const best = () => (!said || !fits || fits(said, true) ? said : guesses.find((g) => g && fits(g, false)) || said);
    let hold = 0;
    let ended = false;
    const finish = (settle, value) => {
      if (ended) return;
      ended = true;
      clearTimeout(hold);
      clearTimeout(limit);
      signal.removeEventListener('abort', stop);
      settle(value);
    };
    const stop = () => { try { rec.abort(); } catch { /* already stopped */ } finish(resolve, ''); };
    // Some engines never report the end.
    const limit = setTimeout(() => { const text = best(); try { rec.abort(); } catch { /* already stopped */ } finish(resolve, text); }, MAX_MS);
    rec.onresult = (e) => {
      said = Array.from(e.results, (r) => r[0].transcript).join(' ').trim();
      guesses = Array.from({ length: GUESSES - 1 }, (_, k) => Array.from(e.results, (r) => (r[k + 1] || r[0]).transcript).join(' ').trim());
      onWords?.(said);
      clearTimeout(hold);
      if (decide?.(said)) hold = setTimeout(() => { const text = said; try { rec.abort(); } catch { /* already stopped */ } finish(resolve, text); }, HOLD_MS);
    };
    rec.onerror = (e) => {
      if (['no-speech', 'aborted'].includes(e.error)) return finish(resolve, best());
      if (e.error === 'not-allowed') return finish(reject, Object.assign(new Error(e.error), { name: 'NotAllowedError' }));
      return finish(reject, Object.assign(new Error(e.error), { code: 'no-engine' }));
    };
    rec.onend = () => finish(resolve, best());
    signal.addEventListener('abort', stop, { once: true });
    rec.start();
  });
}

const VOICE_LANG = { en: ['en-IN', 'en'], hi: ['hi-IN', 'hi'], hr: ['hi-IN', 'hi'], bh: ['hi-IN', 'hi'], as: ['as-IN', 'as', 'bn-IN', 'bn'], bn: ['bn-IN', 'bn-BD', 'bn'], pa: ['pa-IN', 'pa'], ur: ['ur-IN', 'ur'] };

// A phone often has several voices for one language. The human-like ones have these words in their names,
// and the old robot-like ones have the others. All of them are free and already on the phone.
const HUMAN = [[/natural|neural/i, 50], [/siri/i, 40], [/premium/i, 40], [/enhanced/i, 30], [/google/i, 25], [/swara|madhur|neerja|prabhat|tanishaa|aman|tara/i, 20], [/online/i, 15], [/compact|espeak|eloquence|novelty/i, -60]];
const score = (v) => HUMAN.reduce((sum, [re, n]) => sum + (re.test(`${v.name} ${v.voiceURI}`) ? n : 0), 0);
export function bestVoice(voices, lang) {
  for (const code of VOICE_LANG[lang] || VOICE_LANG.en) {
    const mine = voices.filter((v) => { const c = v.lang.replace('_', '-'); return c === code || c.startsWith(`${code}-`); });
    if (mine.length) return mine.reduce((a, b) => (score(b) > score(a) ? b : a));
  }
  return null;
}

// Phones load their voices a moment after the page. Without this wait, the first sentence would stay silent.
let ready = null;
function allVoices(synth) {
  const now = synth.getVoices();
  if (now.length) return Promise.resolve(now);
  ready ||= new Promise((resolve) => {
    const done = () => { ready = null; resolve(synth.getVoices()); };
    synth.addEventListener?.('voiceschanged', done, { once: true });
    setTimeout(done, 1200);
  });
  return ready;
}

// iPhones speak only after a tap. This is called inside the tap, so that later sentences are allowed.
export function wakeVoice() {
  try { window.speechSynthesis?.speak(new SpeechSynthesisUtterance('')); } catch { /* no voice on this phone */ }
}

// Many phones have a Hindi voice but no Bengali one. The Indian scripts are built alike, so the same sounds can be
// written in Hindi letters and read by the Hindi voice. It has an accent, but the farmer hears something.
export const inHindiLetters = (text) => text.normalize('NFD').replace(/[\u0980-\u09FF]/g, (ch) => (ch === 'ৰ' ? 'र' : ch === 'ৱ' ? 'व' : String.fromCodePoint(ch.codePointAt(0) - 0x80))).normalize('NFC');

// Reads a sentence aloud. Without any voice it stays silent and the text on screen is enough.
export async function speak(sentence, lang, signal) {
  let text = sentence;
  const synth = window.speechSynthesis;
  if (!synth || signal?.aborted) return;
  const voices = await allVoices(synth);
  let voice = bestVoice(voices, lang);
  if (!voice && ['as', 'bn'].includes(lang)) { voice = bestVoice(voices, 'hi'); if (voice) text = inHindiLetters(sentence); }
  if (signal?.aborted) return;
  const timeToRead = Math.min(3500, 900 + text.length * 35);
  if (!voice) { await new Promise((r) => setTimeout(r, timeToRead)); return; }
  await new Promise((resolve) => {
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    // A little quicker than normal: the lines are short, and slow speech sounds like a machine.
    u.rate = 1.12;
    // Some browsers never report the end, so there is a time limit too.
    const limit = setTimeout(resolve, 2500 + text.length * 100);
    const done = () => { clearTimeout(limit); resolve(); };
    signal?.addEventListener('abort', () => { synth.cancel(); done(); }, { once: true });
    u.onend = done;
    // If the phone cannot speak, there is still time to read the text.
    u.onerror = () => { clearTimeout(limit); setTimeout(resolve, timeToRead); };
    synth.speak(u);
  });
}
