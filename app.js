'use strict';
const $ = id => document.getElementById(id);
const KEY = 'coach-test-';
const store = {
  get(k) { try { return localStorage.getItem(KEY + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(KEY + k, v); return true; } catch { return false; } }
};
const say = (n, t) => { $('out' + n).textContent = t; };
const wait = ms => new Promise(r => setTimeout(r, ms));

// Page facts
const standalone = matchMedia('(display-mode: standalone)').matches;
$('env').textContent = 'Secure address: ' + (isSecureContext ? 'yes' : 'NO - the microphone will not work')
  + '. Keep-awake available: ' + ('wakeLock' in navigator ? 'yes' : 'no') + '.';
say(1, standalone ? 'Opened from its own icon.' : 'Opened in a browser tab.');
if ('serviceWorker' in navigator && isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch(e => say(1, 'Offline helper failed: ' + e.message));
}

// 2 Microphone
let clipUrl;
async function getMic() {
  if (!navigator.mediaDevices) throw new Error('no microphone access on this address');
  return navigator.mediaDevices.getUserMedia({ audio: true });
}
$('rec').onclick = async () => {
  $('rec').disabled = true;
  let mic;
  try {
    mic = await getMic();
    const r = new MediaRecorder(mic), parts = [];
    r.ondataavailable = e => parts.push(e.data);
    const ended = new Promise(res => { r.onstop = res; });
    r.start(); say(2, 'Recording...');
    await wait(5000); r.stop(); await ended;
    if (clipUrl) URL.revokeObjectURL(clipUrl);
    clipUrl = URL.createObjectURL(new Blob(parts, { type: r.mimeType }));
    $('play').src = clipUrl; $('play').hidden = false;
    say(2, 'Done. Press play. The recording goes when you close or reload the page.');
  } catch (e) { say(2, 'Failed: ' + e.message); }
  finally { if (mic) mic.getTracks().forEach(t => t.stop()); $('rec').disabled = false; }
};

// 3 Voice and tone
function listVoices() {
  const s = $('voices'), list = (window.speechSynthesis ? speechSynthesis.getVoices() : [])
    .filter(v => v.lang.toLowerCase().startsWith('en'));
  s.replaceChildren(...list.map(v => { const o = document.createElement('option'); o.value = v.voiceURI; o.textContent = v.name + ' (' + v.lang + ')'; return o; }));
  say(3, list.length + ' English voices found.');
}
if (window.speechSynthesis) { speechSynthesis.onvoiceschanged = listVoices; listVoices(); } else say(3, 'No built-in voice here.');
$('speak').onclick = () => {
  if (!window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance('Seventeen minutes to your hundred. Let us finish it.');
  u.voice = speechSynthesis.getVoices().find(v => v.voiceURI === $('voices').value) || null;
  u.lang = u.voice ? u.voice.lang : 'en-GB';
  u.onend = () => say(3, 'Finished speaking.');
  u.onerror = e => say(3, 'Voice failed: ' + e.error);
  speechSynthesis.cancel(); speechSynthesis.speak(u); say(3, 'Speaking...');
};
let ctx;
async function audio() { ctx = ctx || new AudioContext(); await ctx.resume(); return ctx; }
function startTone(c) {
  const o = c.createOscillator(), g = c.createGain();
  o.frequency.value = 330; g.gain.value = 0.08; o.connect(g).connect(c.destination); o.start(); return o;
}
$('tone').onclick = async () => { const o = startTone(await audio()); o.stop(ctx.currentTime + 1); };

// 4 Keep awake
let lock, wakeTimer;
$('wake').onclick = async () => {
  clearInterval(wakeTimer);
  if (!('wakeLock' in navigator)) { say(4, 'Not available in this browser.'); return; }
  const begun = Date.now(); let lost = 0;
  const take = async () => { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lost++; }); };
  try { await take(); } catch (e) { say(4, 'Failed: ' + e.message); return; }
  wakeTimer = setInterval(async () => {
    const s = Math.floor((Date.now() - begun) / 1000);
    say(4, s + ' of 600 seconds. Keep-awake lost: ' + lost + ' times.');
    if (s >= 600) { clearInterval(wakeTimer); lock.release(); say(4, 'Finished 10 minutes. Keep-awake lost: ' + lost + ' times.'); }
    else if (lock.released && document.visibilityState === 'visible') { try { await take(); } catch { /* try again next second */ } }
  }, 1000);
};

// 5 Screen off
let run;
$('off').onclick = async () => {
  if (run) {
    const r = run; run = null; $('off').textContent = 'Start';
    clearInterval(r.timer); r.tone.stop(); r.mic.getTracks().forEach(t => t.stop());
    const wall = (Date.now() - r.begun) / 1000, played = ctx.currentTime - r.audio0;
    say(5, 'Time ' + wall.toFixed(0) + ' s. Audio clock ran ' + played.toFixed(0) + ' s. Longest page pause '
      + (r.gap / 1000).toFixed(1) + ' s. Microphone muted ' + r.muted + ', ended ' + r.ended + '. Times hidden ' + r.hidden + '.');
    return;
  }
  $('off').disabled = true;
  try {
    const mic = await getMic(), c = await audio();
    const r = { mic, tone: startTone(c), begun: Date.now(), last: Date.now(), audio0: c.currentTime, gap: 0, muted: 0, ended: 0, hidden: 0 };
    const t = mic.getAudioTracks()[0];
    t.onmute = () => { r.muted++; }; t.onended = () => { r.ended++; };
    r.timer = setInterval(() => { const n = Date.now(); r.gap = Math.max(r.gap, n - r.last); r.last = n; }, 500);
    run = r; $('off').textContent = 'Stop'; say(5, 'Running. Turn the screen off now.');
  } catch (e) { say(5, 'Failed: ' + e.message); }
  finally { $('off').disabled = false; }
};
document.addEventListener('visibilitychange', () => { if (run && document.hidden) run.hidden++; });

// 6 Step: kept in memory, so a reload shows as step 1
let step = 1;
const loaded = new Date().toLocaleTimeString();
const showStep = () => say(6, 'Step ' + step + '. Page opened at ' + loaded + '.');
$('step').onclick = () => { step++; showStep(); };
showStep();

// 7 Note
const showNote = () => { const n = store.get('note'); say(7, n ? 'Saved note: ' + n : 'No note saved yet.'); };
$('save').onclick = () => { if (store.set('note', $('note').value)) showNote(); else say(7, 'Saving is blocked here.'); };
showNote();

// 8 Chat
function line(who, t) { const p = document.createElement('p'); p.textContent = who + ': ' + t; $('chat').append(p); }
function reply(t) { line('You', t); line('Coach', 'Got it.'); }
line('Coach', 'Try a 20-minute session?');
$('quick').onclick = e => { if (e.target.tagName === 'BUTTON') reply(e.target.textContent); };
$('form').onsubmit = e => { e.preventDefault(); const t = $('msg').value.trim(); if (t) { reply(t); $('msg').value = ''; } };

// Results
const tests = [...document.querySelectorAll('[data-test]')].map(s => ({ n: s.dataset.test, name: s.querySelector('h2').textContent }));
const selects = [];
for (const t of tests) {
  const d = document.createElement('label'), s = document.createElement('select');
  d.className = 'res'; d.append(t.name + ' ', s);
  for (const o of ['not done', 'pass', 'fail', 'unsure']) { const x = document.createElement('option'); x.textContent = o; s.append(x); }
  s.value = store.get('r' + t.n) || 'not done';
  s.onchange = () => store.set('r' + t.n, s.value);
  selects.push([t, s]); $('results').append(d);
}
$('summary').onclick = () => {
  $('text').hidden = false;
  $('text').value = navigator.userAgent + '\n' + $('env').textContent + '\n'
    + selects.map(([t, s]) => t.name + ': ' + s.value + ($('out' + t.n) ? ' - ' + $('out' + t.n).textContent : '')).join('\n');
};
$('clear').onclick = () => {
  try { Object.keys(localStorage).filter(k => k.startsWith(KEY)).forEach(k => localStorage.removeItem(k)); } catch { /* nothing stored */ }
  location.reload();
};
