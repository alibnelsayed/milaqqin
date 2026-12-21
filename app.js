'use strict';

const $ = (id) => document.getElementById(id);
const studio = $('studio');
const camera = $('cameraView');
const promptWindow = $('promptWindow');
const promptText = $('promptText');
const promptTrack = $('promptTrack');
const scriptInput = $('scriptInput');
const defaults = {speed: 40, size: 38, opacity: 72, width: 91, align: 'auto', mirror: false, guideOn: false, countdown: true};
const sliders = {speed: [10, 180, 'px/s'], size: [24, 76, 'px'], opacity: [0, 100, '%'], width: [55, 100, '%']};
const scriptKey = 'milaqqin.script.v1';
const settingsKey = 'milaqqin.settings.v1';
const demoScript = `كل حكاية بتبدأ بكلمة.
خُد نفس… وابدأ.

استخدم النص ده للتدريب، أو افتح «النص» والصق الكلام اللي عايز تقوله.

اتكلم براحتك. لما تكون جاهز، اضغط تسجيل.`;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
function load(key) { try { return localStorage.getItem(key); } catch { return null; } }
function store(key, value) { try { localStorage.setItem(key, value); return true; } catch { return false; } }
function getSettings() {
  let raw;
  try { raw = JSON.parse(load(settingsKey)) || {}; } catch { raw = {}; }
  const next = {...defaults};
  for (const [key, [min, max]] of Object.entries(sliders)) {
    if (Number.isFinite(raw[key])) next[key] = clamp(raw[key], min, max);
  }
  if (['auto', 'rtl', 'ltr', 'center'].includes(raw.align)) next.align = raw.align;
  for (const key of ['mirror', 'guideOn', 'countdown']) if (typeof raw[key] === 'boolean') next[key] = raw[key];
  return next;
}
const settings = getSettings();

// Prompt movement is independent of the camera stream. Measure on resize and
// content changes only; animation frames write just the transform and progress.
let offset = 0, maxOffset = 0, scrolling = false, lastTick = null, animFrame = 0, progress = -1;
function paintPrompt() {
  promptTrack.style.transform = `translate3d(0, ${-offset.toFixed(2)}px, 0)`;
  const percent = maxOffset ? Math.round(100 * offset / maxOffset) : 0;
  if (percent !== progress) {
    progress = percent;
    $('position').textContent = `${String(percent).padStart(2, '0')}%`;
  }
}
function measurePrompt() {
  maxOffset = Math.max(0, promptText.offsetHeight - promptWindow.clientHeight);
  offset = clamp(offset, 0, maxOffset);
  if (offset >= maxOffset && scrolling) setScrolling(false);
  paintPrompt();
  $('playScroll').disabled = !maxOffset;
  $('resetScroll').disabled = !maxOffset;
}
function tick(now) {
  if (!scrolling) return;
  if (lastTick !== null) offset = Math.min(maxOffset, offset + settings.speed * Math.min(50, now - lastTick) / 1000);
  lastTick = now;
  paintPrompt();
  if (offset >= maxOffset) setScrolling(false);
  else animFrame = requestAnimationFrame(tick);
}
function setScrolling(on) {
  cancelAnimationFrame(animFrame);
  scrolling = Boolean(on && maxOffset);
  lastTick = null;
  if (scrolling) {
    if (offset >= maxOffset) { offset = 0; paintPrompt(); }
    animFrame = requestAnimationFrame(tick);
  }
  $('playScroll').querySelector('use').setAttribute('href', scrolling ? '#pause' : '#play');
  $('playScroll').querySelector('span').textContent = scrolling ? 'إيقاف التمرير' : 'تمرير النص';
  $('playScroll').setAttribute('aria-pressed', String(scrolling));
}
function movePrompt(delta) {
  offset = clamp(offset + delta, 0, maxOffset);
  paintPrompt();
}
function renderScript(reset = false) {
  // Pasted scripts are rendered as plain text, never HTML.
  promptText.textContent = scriptInput.value.trim() || 'افتح «النص» والصق الكلام اللي عايز تقوله.';
  if (reset) { setScrolling(false); offset = 0; }
  measurePrompt();
}
function applySettings() {
  const style = studio.style;
  style.setProperty('--size', `${settings.size}px`);
  style.setProperty('--width', `${settings.width}%`);
  style.setProperty('--shade', settings.opacity / 100);
  promptText.dir = ['rtl', 'ltr'].includes(settings.align) ? settings.align : 'auto';
  for (const mode of ['rtl', 'ltr', 'center']) promptText.classList.toggle(mode, settings.align === mode);
  promptText.classList.toggle('mirrored', settings.mirror);
  $('guide').hidden = !settings.guideOn;
  for (const [key, [, , unit]] of Object.entries(sliders)) {
    $(key).value = settings[key];
    $(`${key}Value`).textContent = `${settings[key]}${unit === '%' ? '' : ' '}${unit}`;
  }
  $('align').value = settings.align;
  for (const key of ['mirror', 'guideOn', 'countdown']) $(key).checked = settings[key];
  measurePrompt();
}
for (const key of Object.keys(settings)) $(key).addEventListener('input', () => {
  settings[key] = key in sliders ? Number($(key).value) : key === 'align' ? $(key).value : $(key).checked;
  if (!store(settingsKey, JSON.stringify(settings))) announce('الإعدادات الجديدة لن تُحفظ بعد إغلاق الصفحة.');
  applySettings();
});
scriptInput.value = load(scriptKey) ?? demoScript;
scriptInput.addEventListener('input', () => {
  $('scriptStatus').textContent = store(scriptKey, scriptInput.value)
    ? 'تم الحفظ على هذا الجهاز.' : 'لم يستطع المتصفح حفظ النص. انسخه قبل إغلاق الصفحة.';
  renderScript(true);
});
$('playScroll').addEventListener('click', () => setScrolling(!scrolling));
$('resetScroll').addEventListener('click', () => { setScrolling(false); offset = 0; paintPrompt(); });
let drag = null;
promptWindow.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary || event.button !== 0 || !maxOffset) return;
  setScrolling(false);
  drag = {id: event.pointerId, y: event.clientY};
  promptWindow.setPointerCapture(event.pointerId);
});
promptWindow.addEventListener('pointermove', (event) => {
  if (event.pointerId !== drag?.id) return;
  movePrompt(drag.y - event.clientY);
  drag.y = event.clientY;
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  promptWindow.addEventListener(type, (event) => { if (event.pointerId === drag?.id) drag = null; });
}
promptWindow.addEventListener('wheel', (event) => {
  if (!maxOffset) return;
  event.preventDefault(); setScrolling(false);
  movePrompt(event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? promptWindow.clientHeight : 1));
}, {passive: false});
promptWindow.addEventListener('keydown', (event) => {
  const steps = {ArrowUp: -28, ArrowDown: 28, PageUp: -promptWindow.clientHeight, PageDown: promptWindow.clientHeight, Home: -maxOffset, End: maxOffset};
  if (Object.prototype.hasOwnProperty.call(steps, event.key)) { event.preventDefault(); setScrolling(false); movePrompt(steps[event.key]); }
});
if ('ResizeObserver' in window) {
  const observer = new ResizeObserver(measurePrompt);
  observer.observe(promptWindow); observer.observe(promptText);
} else window.addEventListener('resize', measurePrompt);

// Camera and recording are separate from the overlay. The recorder receives
// the original camera + microphone MediaStream, not the mirrored preview.
let stream = null, facing = 'user', cameraPending = false, cameraEpoch = 0;
let phase = 'idle', countdownToken = 0, take = null, lastFile = null, fileURL = null;
let duration = 0, timerTask = 0, resumeScroll = false;
const MAX_TIME = 10 * 60 * 1000;
const MAX_BYTES = 180 * 1024 * 1024;
const pad = (n) => String(n).padStart(2, '0');
function formatTime(ms) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
}
function announce(text = '') {
  $('notice').textContent = text;
  $('notice').hidden = !text;
}
function updateControls() {
  const active = ['recording', 'paused', 'stopping'].includes(phase);
  $('cameraState').textContent = cameraPending ? 'جاري التشغيل…' : stream ? (facing === 'user' ? 'كاميرا أمامية' : 'كاميرا خلفية') : 'الكاميرا مغلقة';
  studio.classList.toggle('camera-on', Boolean(stream));
  studio.classList.toggle('recording', active);
  studio.classList.toggle('counting', phase === 'countdown');
  $('emptyState').hidden = Boolean(stream);
  $('openCamera').disabled = cameraPending;
  $('cameraPower').disabled = cameraPending || phase !== 'idle';
  $('cameraPower').setAttribute('aria-label', stream ? 'إغلاق الكاميرا' : 'تشغيل الكاميرا من شريط الأدوات');
  $('flipCamera').disabled = cameraPending || phase !== 'idle';
  $('editScript').disabled = phase !== 'idle';
  $('openSettings').disabled = phase === 'countdown' || phase === 'stopping';
  $('recordButton').disabled = cameraPending || phase === 'stopping';
  const [recordText, recordName] = phase === 'countdown' ? ['إلغاء', 'إلغاء العد التنازلي']
    : phase === 'stopping' ? ['جاري الحفظ', 'جاري تجهيز التسجيل']
    : active ? ['إيقاف', 'إيقاف التسجيل'] : ['تسجيل', 'ابدأ التسجيل'];
  $('recordButtonLabel').textContent = recordText;
  $('recordButton').setAttribute('aria-label', recordName);
  $('recordLabel').textContent = {idle: stream ? 'جاهز للتسجيل' : 'وضع التدريب', countdown: 'استعد للتسجيل', recording: 'جاري التسجيل', paused: 'التسجيل متوقف مؤقتًا', stopping: 'جاري تجهيز الفيديو'}[phase];
  const canPause = ['recording', 'paused'].includes(phase) && typeof take?.recorder.pause === 'function' && typeof take?.recorder.resume === 'function';
  $('pauseRecord').hidden = !canPause;
  $('pauseRecord').textContent = phase === 'paused' ? 'استئناف التسجيل' : 'إيقاف التسجيل مؤقتًا';
  $('showSave').hidden = phase !== 'idle' || !lastFile;
  $('extraActions').hidden = $('pauseRecord').hidden && $('showSave').hidden;
  $('timer').textContent = formatTime(duration);
}
function detachStream() {
  const old = stream;
  stream = null;
  camera.srcObject = null;
  old?.getTracks().forEach((track) => track.stop());
}
function cameraError(error) {
  if (['NotAllowedError', 'PermissionDeniedError', 'SecurityError'].includes(error.name)) return 'السماح بالكاميرا والميكروفون مرفوض. افتح صلاحيات الموقع أو إعدادات Safari، وجرّب تاني.';
  if (['NotFoundError', 'OverconstrainedError'].includes(error.name)) return 'الكاميرا المطلوبة أو الميكروفون مش متاح. جرّب جهاز أو كاميرا تانية.';
  if (['NotReadableError', 'AbortError'].includes(error.name)) return 'تعذّر تشغيل الكاميرا أو الميكروفون. اقفل أي تطبيق بيستخدمهم وجرّب تاني.';
  return 'الكاميرا ما اشتغلتش. جرّب فتح الصفحة مباشرةً في Safari.';
}
async function requestCamera(direction, exact) {
  // Portrait dimensions are only ideals so that older cameras can negotiate.
  return navigator.mediaDevices.getUserMedia({
    video: {facingMode: exact ? {exact: direction} : {ideal: direction}, width: {ideal: 1280}, height: {ideal: 720}, frameRate: {ideal: 30, max: 30}},
    audio: true
  });
}
async function openCamera(direction = facing, switching = false) {
  if (cameraPending || phase !== 'idle') return false;
  if (!window.isSecureContext) { announce('الكاميرا تحتاج رابط HTTPS. للتجربة على نفس الكمبيوتر، استخدم localhost.'); return false; }
  if (!navigator.mediaDevices?.getUserMedia) { announce('الكاميرا مش مدعومة هنا. افتح الرابط مباشرةً في Safari.'); return false; }
  const previous = facing;
  const hadStream = Boolean(stream);
  const epoch = ++cameraEpoch;
  let acquired = null;
  // Release the old camera before switching, as mobile Safari may only permit one.
  cameraPending = true;
  announce(); detachStream(); updateControls();
  try {
    try { acquired = await requestCamera(direction, switching); }
    catch (error) {
      if (!hadStream || !switching || epoch !== cameraEpoch || !['NotFoundError', 'OverconstrainedError', 'NotReadableError', 'AbortError'].includes(error.name)) throw error;
      acquired = await requestCamera(previous, false);
      direction = previous;
      announce('تعذّر التبديل. رجعنا للكاميرا السابقة.');
    }
    if (epoch !== cameraEpoch) { acquired.getTracks().forEach((track) => track.stop()); return false; }
    if (!acquired.getVideoTracks().some((track) => track.readyState === 'live') || !acquired.getAudioTracks().some((track) => track.readyState === 'live')) {
      acquired.getTracks().forEach((track) => track.stop());
      announce('لازم الكاميرا والميكروفون يشتغلوا مع بعض للتسجيل.'); return false;
    }
    stream = acquired;
    facing = stream.getVideoTracks()[0].getSettings?.().facingMode || direction;
    camera.classList.toggle('front', facing === 'user');
    camera.muted = true;
    camera.srcObject = stream;
    stream.getTracks().forEach((track) => track.addEventListener('ended', () => {
      if (stream !== acquired) return;
      cancelCountdown(); stopRecording('انقطع اتصال الكاميرا أو الميكروفون.');
      detachStream(); announce('انقطع اتصال الكاميرا أو الميكروفون.'); updateControls();
    }, {once: true}));
    try { await camera.play(); }
    catch { if (stream === acquired) announce('المعاينة ما بدأتش. اقفل الكاميرا من الشريط وافتحها تاني.'); }
    return stream === acquired;
  } catch (error) {
    if (epoch === cameraEpoch) { detachStream(); announce(cameraError(error)); }
    return false;
  } finally {
    if (epoch === cameraEpoch) { cameraPending = false; updateControls(); }
  }
}
$('openCamera').addEventListener('click', () => openCamera());
$('cameraPower').addEventListener('click', () => {
  if (stream) { detachStream(); announce(); updateControls(); } else openCamera();
});
$('flipCamera').addEventListener('click', () => openCamera(facing === 'user' ? 'environment' : 'user', true));

function cancelCountdown() {
  if (phase !== 'countdown') return;
  countdownToken += 1;
  $('countDisplay').hidden = true;
  phase = 'idle'; updateControls();
}
function makeRecorder(source) {
  // Prefer MP4 for Apple Photos; try both construction and start before giving up
  // on a type. Some encoders fail to start even after a positive capability check.
  const types = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm', ''];
  const configs = {videoBitsPerSecond: 2_400_000, audioBitsPerSecond: 96_000};
  for (const mimeType of types) {
    try {
      if (mimeType && MediaRecorder.isTypeSupported && !MediaRecorder.isTypeSupported(mimeType)) continue;
      const recorder = new MediaRecorder(source, mimeType ? {...configs, mimeType} : configs);
      recorder.start(1000);
      return recorder;
    } catch { /* Try the next format. */ }
  }
  const recorder = new MediaRecorder(source);
  recorder.start(1000);
  return recorder;
}
function readTimer() {
  if (!take) return;
  duration = take.elapsed + (take.started === null ? 0 : performance.now() - take.started);
  $('timer').textContent = formatTime(duration);
  if (phase === 'recording' && duration >= MAX_TIME) stopRecording('وصل التسجيل للحد الأقصى: ١٠ دقايق.');
}
function freezeTimer() {
  if (!take || take.started === null) return;
  take.elapsed += performance.now() - take.started;
  take.started = null;
  duration = take.elapsed;
}
function startRecording() {
  if (!stream || stream.getTracks().some((track) => track.readyState !== 'live')) {
    announce('الكاميرا أو الميكروفون مش متاحين. افتح الكاميرا تاني.'); return;
  }
  let recorder;
  try { recorder = makeRecorder(stream); } catch { announce('المتصفح مش قادر يسجّل بالصيغة المتاحة. جرّب نسخة أحدث من Safari.'); return; }
  const current = {recorder, chunks: [], bytes: 0, elapsed: 0, started: null, reason: ''};
  take = current;
  recorder.addEventListener('dataavailable', ({data}) => {
    if (take !== current || !data?.size) return;
    current.chunks.push(data); current.bytes += data.size;
    if (current.bytes >= MAX_BYTES && ['recording', 'paused'].includes(phase)) stopRecording('وصل الملف للحد الأقصى للحجم داخل المتصفح.');
  });
  recorder.addEventListener('stop', () => finishRecording(current), {once: true});
  recorder.addEventListener('error', () => {
    if (take !== current) return;
    current.reason = 'المتصفح أوقف التسجيل. راجع الفيديو قبل حفظه.';
    announce(current.reason);
    if (recorder.state !== 'inactive') stopRecording(current.reason);
    // If inactive, the spec delivers final data and a stop event after the error.
  });
  duration = 0; phase = 'recording'; resumeScroll = false;
  current.started = performance.now();
  timerTask = window.setInterval(readTimer, 250);
  setScrolling(true); updateControls();
}
function stopRecording(reason = '') {
  if (!take || !['recording', 'paused'].includes(phase)) return;
  freezeTimer(); clearInterval(timerTask); setScrolling(false);
  take.reason = reason || take.reason;
  phase = 'stopping'; updateControls();
  if (take.recorder.state !== 'inactive') take.recorder.stop();
}
function finishRecording(current) {
  if (current !== take) return;
  freezeTimer(); clearInterval(timerTask); setScrolling(false);
  take = null; phase = 'idle';
  if (!current.chunks.length) {
    announce(current.reason || 'ما اتسجلش فيديو. جرّب تسجيل أطول من ثانية.'); updateControls(); return;
  }
  const mime = (current.chunks.find((chunk) => chunk.type)?.type || current.recorder.mimeType || 'application/octet-stream').split(';')[0];
  const extension = mime.includes('mp4') ? 'mp4' : mime.includes('webm') ? 'webm' : mime.includes('ogg') ? 'ogv' : mime.includes('quicktime') ? 'mov' : 'bin';
  const name = `milaqqin-${new Date().toISOString().replace(/[:.]/g, '-')}.${extension}`;
  $('recordedView').pause();
  if (fileURL) URL.revokeObjectURL(fileURL);
  lastFile = new File(current.chunks, name, {type: mime});
  fileURL = URL.createObjectURL(lastFile);
  $('recordedView').src = fileURL;
  $('downloadVideo').href = fileURL;
  $('downloadVideo').download = name;
  $('saveMeta').textContent = `${extension.toUpperCase()}  ·  ${Math.max(.1, lastFile.size / 1024 ** 2).toFixed(1)} MB  ·  ${formatTime(duration)}`;
  $('saveHint').textContent = current.reason || 'احفظ التسجيل قبل إغلاق الصفحة أو بدء تسجيل جديد.';
  announce(); updateControls();
  if (!document.hidden) showSave();
  else announce('التسجيل جاهز. افتح «آخر تسجيل» عشان تحفظه.');
}
function showSave() {
  if (!lastFile) return;
  try { $('shareVideo').hidden = !(navigator.share && navigator.canShare?.({files: [lastFile]})); }
  catch { $('shareVideo').hidden = true; }
  openSheet($('saveDialog'));
}
$('showSave').addEventListener('click', showSave);
$('shareVideo').addEventListener('click', async () => {
  // iOS requires a fresh user gesture for native sharing. Open the save sheet
  // on stop, then invoke share immediately in this click handler.
  try { await navigator.share({files: [lastFile]}); }
  catch (error) {
    if (error.name !== 'AbortError') $('saveHint').textContent = 'المشاركة ما تمتّش. جرّب تنزيل الملف بدلًا منها.';
  }
});
$('pauseRecord').addEventListener('click', () => {
  if (!take) return;
  try {
    if (phase === 'recording') {
      take.recorder.pause(); freezeTimer();
      phase = 'paused'; resumeScroll = scrolling; setScrolling(false);
    } else if (phase === 'paused') {
      take.recorder.resume(); take.started = performance.now();
      phase = 'recording'; if (resumeScroll) setScrolling(true);
    }
  } catch { announce('المتصفح ما نفّذش طلب الإيقاف المؤقت أو الاستئناف. تقدر توقف التسجيل وتحفظه.'); }
  updateControls();
});
$('recordButton').addEventListener('click', async () => {
  if (phase === 'countdown') { cancelCountdown(); return; }
  if (phase !== 'idle') { stopRecording(); return; }
  announce();
  if (!('MediaRecorder' in window)) { announce('التسجيل غير مدعوم في المتصفح ده. جرّب تحديث iOS وفتح الرابط في Safari.'); return; }
  if (!stream && !await openCamera()) return;
  if (document.hidden || !stream || phase !== 'idle') return;
  if (settings.countdown) {
    setScrolling(false); phase = 'countdown'; updateControls();
    const token = ++countdownToken;
    const count = $('countDisplay');
    count.hidden = false;
    const end = performance.now() + 3000;
    for (let left = 3000; left > 0; left = end - performance.now()) {
      count.textContent = String(Math.ceil(left / 1000));
      await new Promise((done) => setTimeout(done, Math.min(left, 100)));
      if (token !== countdownToken) return;
    }
    count.hidden = true;
    phase = 'idle'; updateControls();
  }
  startRecording();
});

function openSheet(dialog) {
  if (dialog.open) return;
  for (const other of document.querySelectorAll('dialog[open]')) other.close();
  dialog.showModal();
}
for (const dialog of document.querySelectorAll('dialog')) {
  for (const button of dialog.querySelectorAll('[data-close]')) button.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
}
$('editScript').addEventListener('click', () => { setScrolling(false); openSheet($('editor')); });
$('openSettings').addEventListener('click', () => openSheet($('settings')));
$('saveDialog').addEventListener('close', () => $('recordedView').pause());
function suspend() {
  // Do not assume camera or encoder survives backgrounding / screen lock.
  cancelCountdown(); setScrolling(false);
  if (phase === 'recording' || phase === 'paused') stopRecording('التسجيل اتوقف لما خرجت من التطبيق. راجع الفيديو قبل الحفظ.');
  if (stream || cameraPending) {
    cameraEpoch += 1; cameraPending = false;
    detachStream(); updateControls();
  }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); });
window.addEventListener('pagehide', suspend);
renderScript(); applySettings(); updateControls();
if ('serviceWorker' in navigator && window.isSecureContext) window.addEventListener('load', () => {
  // A blocked SW does not prevent the online editor and recorder from working.
  navigator.serviceWorker.register('./sw.js').catch((error) => console.warn('Offline setup unavailable:', error));
});
