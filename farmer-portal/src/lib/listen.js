// Records one spoken sentence and stops by itself when the person finishes speaking.
const SILENCE_MS = 1300;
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

const BROWSER_LANG = { en: 'en-IN', hi: 'hi-IN', hr: 'hi-IN', as: 'as-IN', pa: 'pa-Guru-IN', ur: 'ur-IN' };

export const hasBrowserSpeech = () => Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
const HOLD_MS = 650;

// The phone's own speech engine: free and quick. It hears words while they are spoken, so decide(text) can end
// the sentence as soon as a keyword is clear. Resolves with the sentence, or '' when nobody spoke.
export function browserSpeech(lang, signal, { decide, onWords } = {}) {
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) return Promise.reject(Object.assign(new Error('no-speech-support'), { code: 'no-engine' }));
  return new Promise((resolve, reject) => {
    const rec = new Speech();
    rec.lang = BROWSER_LANG[lang] || 'en-IN';
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let said = '';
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
    const limit = setTimeout(() => { const text = said; try { rec.abort(); } catch { /* already stopped */ } finish(resolve, text); }, MAX_MS);
    rec.onresult = (e) => {
      said = Array.from(e.results, (r) => r[0].transcript).join(' ').trim();
      onWords?.(said);
      clearTimeout(hold);
      if (decide?.(said)) hold = setTimeout(() => { const text = said; try { rec.abort(); } catch { /* already stopped */ } finish(resolve, text); }, HOLD_MS);
    };
    rec.onerror = (e) => {
      if (['no-speech', 'aborted'].includes(e.error)) return finish(resolve, said);
      if (e.error === 'not-allowed') return finish(reject, Object.assign(new Error(e.error), { name: 'NotAllowedError' }));
      return finish(reject, Object.assign(new Error(e.error), { code: 'no-engine' }));
    };
    rec.onend = () => finish(resolve, said);
    signal.addEventListener('abort', stop, { once: true });
    rec.start();
  });
}

const VOICE_LANG = { en: ['en-IN', 'en'], hi: ['hi-IN', 'hi'], hr: ['hi-IN', 'hi'], as: ['as-IN', 'as', 'bn-IN', 'bn'], pa: ['pa-IN', 'pa'], ur: ['ur-IN', 'ur'] };

// Reads a sentence aloud. Without a voice for the language it stays silent and the text on screen is enough.
export function speak(text, lang, signal) {
  const synth = window.speechSynthesis;
  if (!synth || signal?.aborted) return Promise.resolve();
  const voices = synth.getVoices();
  const voice = VOICE_LANG[lang]?.map((code) => voices.find((v) => v.lang.replace('_', '-').startsWith(code))).find(Boolean);
  if (!voice) return new Promise((r) => setTimeout(r, Math.min(3500, 900 + text.length * 35)));
  return new Promise((resolve) => {
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = 0.95;
    // Some browsers never report the end, so there is a time limit too.
    const limit = setTimeout(resolve, 3000 + text.length * 110);
    const done = () => { clearTimeout(limit); resolve(); };
    u.onend = done;
    // If the phone cannot speak, there is still time to read the text.
    u.onerror = () => { clearTimeout(limit); setTimeout(resolve, Math.min(3500, 900 + text.length * 35)); };
    signal?.addEventListener('abort', () => { synth.cancel(); done(); }, { once: true });
    synth.speak(u);
  });
}
