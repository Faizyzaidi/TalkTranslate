/**
 * TalkTranslate front-end orchestration for the multi-page UI.
 * Wires the join form -> TranslateSocket (WebSocket) -> SpeechRecognizer
 * (mic input) -> transcript feed -> SpeechSynthesizer (TTS playback).
 on state.
 */

// ---------------------------------------------------------------------
// State
// ---------------------------------------------------------------------
let currentPage = 1;
let isConnected = false;
let isSpeaking = false;
let logsOpen = false;
let packetsCount = 0;
let activeRoom = '';
let myPerson = 'B';           // 'A' | 'B' — matches backend protocol
let myLanguage = 'en';        // 'en' | 'hi' | 'ml'
let partnerLanguage = null;   // learned once the other person speaks
let lastSpeechSentAt = 0;

let socket = null;
let recognizer = null;
const synthesizer = new SpeechSynthesizer();

const LANG_LABELS = { en: 'English', hi: 'Hindi', ml: 'Malayalam' };

lucide.createIcons();

// ---------------------------------------------------------------------
// Decorative: ambient particle canvas
// ---------------------------------------------------------------------
const canvas = document.getElementById('ambientCanvas');
const ctx = canvas.getContext('2d');
const particles = [];

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

class Particle {
  constructor() { this.reset(); }
  reset() {
    this.x = Math.random() * canvas.width;
    this.y = Math.random() * canvas.height;
    this.radius = Math.random() * 2 + 1;
    this.vx = (Math.random() - 0.5) * 0.4;
    this.vy = (Math.random() - 0.5) * 0.4;
    this.alpha = Math.random() * 0.5 + 0.2;
  }
  update() {
    this.x += this.vx;
    this.y += this.vy;
    if (this.x < 0 || this.x > canvas.width || this.y < 0 || this.y > canvas.height) this.reset();
  }
  draw() {
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(14, 165, 233, ${this.alpha})`;
    ctx.fill();
  }
}
for (let i = 0; i < 40; i++) particles.push(new Particle());

function animateCanvas() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  particles.forEach((p) => { p.update(); p.draw(); });
  requestAnimationFrame(animateCanvas);
}
animateCanvas();

// ---------------------------------------------------------------------
// Decorative: page switcher / nav pill
// ---------------------------------------------------------------------
function switchPage(pageNumber) {
  const p1 = document.getElementById('page1');
  const p2 = document.getElementById('page2');
  const pill = document.getElementById('navPillHighlight');
  const navBtn1 = document.getElementById('navBtnPage1');
  const navBtn2 = document.getElementById('navBtnPage2');

  if (pageNumber === 1) {
    p2.classList.replace('page-visible', 'page-hidden');
    p1.classList.replace('page-hidden', 'page-visible');
    pill.style.transform = 'translateX(0px)';
    pill.style.width = '88px';
    navBtn1.className = 'relative z-10 px-4 py-1.5 rounded-lg transition-all duration-300 text-sky-600 dark:text-sky-400 font-bold';
    navBtn2.className = 'relative z-10 px-4 py-1.5 rounded-lg transition-all duration-300 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200';
    currentPage = 1;
  } else {
    p1.classList.replace('page-visible', 'page-hidden');
    p2.classList.replace('page-hidden', 'page-visible');
    pill.style.transform = 'translateX(90px)';
    pill.style.width = '120px';
    navBtn2.className = 'relative z-10 px-4 py-1.5 rounded-lg transition-all duration-300 text-sky-600 dark:text-sky-400 font-bold';
    navBtn1.className = 'relative z-10 px-4 py-1.5 rounded-lg transition-all duration-300 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200';
    currentPage = 2;
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.switchPage = switchPage;

// ---------------------------------------------------------------------
// Decorative: quick-connect modal, theme, room id helpers
// ---------------------------------------------------------------------
function openQuickConnectModal() {
  const modal = document.getElementById('quickConnectModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}
window.openQuickConnectModal = openQuickConnectModal;

function closeQuickConnectModal() {
  const modal = document.getElementById('quickConnectModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}
window.closeQuickConnectModal = closeQuickConnectModal;

function generateRandomRoom() {
  const code = Math.floor(1000 + Math.random() * 9000).toString();
  document.getElementById('roomId').value = code;
  document.getElementById('quickRoomId').value = code;
  window.appLogger.info(`Generated Room ID: ${code}`);
}
window.generateRandomRoom = generateRandomRoom;

function generateRandomRoomQuick() {
  const code = Math.floor(1000 + Math.random() * 9000).toString();
  document.getElementById('quickRoomId').value = code;
  document.getElementById('roomId').value = code;
}
window.generateRandomRoomQuick = generateRandomRoomQuick;

function submitQuickConnect() {
  document.getElementById('serverUrl').value = document.getElementById('quickServerUrl').value;
  document.getElementById('roomId').value = document.getElementById('quickRoomId').value;
  document.getElementById('userRole').value = document.getElementById('quickUserRole').value;
  document.getElementById('userLanguage').value = document.getElementById('quickUserLanguage').value;

  closeQuickConnectModal();
  switchPage(2);
  joinRoom();
}
window.submitQuickConnect = submitQuickConnect;

function toggleTheme() {
  document.documentElement.classList.toggle('dark');
}
window.toggleTheme = toggleTheme;

async function copyRoomLink() {
  const roomId = document.getElementById('roomId').value;
  try {
    await navigator.clipboard.writeText(roomId);
  } catch (e) {
    window.appLogger.warn('Clipboard copy failed; select and copy the Room ID manually.');
    return;
  }
  window.appLogger.info(`Copied Room ID: ${roomId}`);
  showToast(`Room ID ${roomId} copied to clipboard!`);
}
window.copyRoomLink = copyRoomLink;

function toggleLogsDrawer() {
  const drawer = document.getElementById('logsDrawer');
  logsOpen = !logsOpen;
  drawer.classList.toggle('translate-x-full', !logsOpen);
}
window.toggleLogsDrawer = toggleLogsDrawer;

function clearLogs() {
  document.getElementById('logsConsole').innerHTML = '';
  window.appLogger.count = 0;
  document.getElementById('logCountBadge').textContent = '0';
}
window.clearLogs = clearLogs;

function showToast(msg) {
  const toast = document.createElement('div');
  toast.className = 'fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-bold px-5 py-3 rounded-2xl shadow-2xl transition-all duration-300 transform translate-y-full opacity-0 flex items-center gap-2 border border-slate-700 dark:border-slate-200';
  toast.innerHTML = `<i data-lucide="info" class="w-4 h-4 text-sky-400"></i> <span>${msg}</span>`;
  document.body.appendChild(toast);
  lucide.createIcons();
  setTimeout(() => toast.classList.remove('translate-y-full', 'opacity-0'), 10);
  setTimeout(() => {
    toast.classList.add('translate-y-full', 'opacity-0');
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ---------------------------------------------------------------------
// Connection status badge
// ---------------------------------------------------------------------
function updateConnectionBadge(status, mode) {
  const badge = document.getElementById('statusBadge');
  const dot = document.getElementById('statusDot');
  const text = document.getElementById('statusText');
  text.textContent = status;

  if (mode === 'success') {
    badge.className = 'flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-xs font-semibold shadow-sm';
    dot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping';
  } else if (mode === 'waiting') {
    badge.className = 'flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 text-xs font-semibold';
    dot.className = 'w-2.5 h-2.5 rounded-full bg-amber-500';
  } else if (mode === 'connecting') {
    badge.className = 'flex items-center gap-2 px-3 py-1.5 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/30 text-xs font-semibold';
    dot.className = 'w-2.5 h-2.5 rounded-full bg-sky-500 animate-pulse';
  } else {
    badge.className = 'flex items-center gap-2 px-3 py-1.5 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/30 text-xs font-semibold';
    dot.className = 'w-2.5 h-2.5 rounded-full bg-red-500';
  }
}

// ---------------------------------------------------------------------
// Transcript feed
// ---------------------------------------------------------------------
function addTranscriptItem(sender, text, translated, type = 'user') {
  const feed = document.getElementById('transcriptFeed');

  if (type === 'system') {
    const sysEl = document.createElement('div');
    sysEl.className = 'text-center text-xs font-semibold text-slate-400 py-2 italic border-b border-slate-100 dark:border-slate-800/50 msg-typing-entrance';
    sysEl.textContent = text;
    feed.appendChild(sysEl);
    feed.scrollTop = feed.scrollHeight;
    return;
  }

  const isUser = sender === myPerson;
  const bubble = document.createElement('div');
  bubble.className = `flex flex-col ${isUser ? 'items-end' : 'items-start'} space-y-1 msg-typing-entrance`;

  const card = document.createElement('div');
  card.className = `max-w-[80%] rounded-2xl p-4 text-xs shadow-md transition-transform hover:scale-[1.01] ${
    isUser
      ? 'bg-gradient-to-r from-sky-500 via-indigo-600 to-purple-600 text-white rounded-tr-none'
      : 'bg-slate-200/90 dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-tl-none border border-slate-300/60 dark:border-slate-700/60'
  }`;

  card.innerHTML = `
    <div class="flex items-center justify-between gap-4 font-bold text-[10px] opacity-80 mb-1">
      <span>Person ${escapeHtml(sender)}</span>
      <span>${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
    </div>
    <p class="font-semibold text-sm leading-snug">${escapeHtml(text)}</p>
    ${translated ? `<div class="mt-2 pt-2 border-t ${isUser ? 'border-white/20' : 'border-slate-300 dark:border-slate-700'} flex items-start gap-2 text-xs">
      <i data-lucide="languages" class="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-90"></i>
      <span class="italic font-medium opacity-95">${escapeHtml(translated)}</span>
    </div>` : ''}
  `;

  bubble.appendChild(card);
  feed.appendChild(bubble);
  feed.scrollTop = feed.scrollHeight;
  lucide.createIcons();
}

function clearTranscript() {
  document.getElementById('transcriptFeed').innerHTML = '';
}
window.clearTranscript = clearTranscript;

// ---------------------------------------------------------------------
// Waveform + speaking-tag helpers
// ---------------------------------------------------------------------
function triggerWaveform(containerId, tagId, continuous) {
  const container = document.getElementById(containerId);
  const tag = document.getElementById(tagId);
  const bars = container.children;
  if (tag) tag.classList.remove('hidden');
  for (let i = 0; i < bars.length; i++) {
    bars[i].classList.add('animate-wave-equalizer');
    bars[i].style.animationDelay = `${i * 0.12}s`;
  }
  if (!continuous) setTimeout(() => stopWaveform(containerId, tagId), 1600);
}

function stopWaveform(containerId, tagId) {
  const container = document.getElementById(containerId);
  const tag = document.getElementById(tagId);
  const bars = container.children;
  for (let i = 0; i < bars.length; i++) bars[i].classList.remove('animate-wave-equalizer');
  if (tag) tag.classList.add('hidden');
}

function waveformFor(person) {
  return person === 'A'
    ? { container: 'personAWaveform', tag: 'personASpeakingTag' }
    : { container: 'personBWaveform', tag: 'personBSpeakingTag' };
}

// ---------------------------------------------------------------------
// Join / leave room (real WebSocket + mic wiring)
// ---------------------------------------------------------------------
function joinRoom() {
  const serverUrl = document.getElementById('serverUrl').value.trim();
  activeRoom = document.getElementById('roomId').value.trim();
  myPerson = document.getElementById('userRole').value;
  myLanguage = document.getElementById('userLanguage').value;
  partnerLanguage = null;

  if (!serverUrl || !activeRoom) {
    window.appLogger.warn('Server URL and Room ID are required to join.');
    showToast('Please enter both the backend server URL and a Room ID.');
    return;
  }

  localStorage.setItem('tt_server_url', serverUrl);
  updateConnectionBadge('Connecting...', 'connecting');

  socket = new TranslateSocket({
    serverUrl,
    roomId: activeRoom,
    person: myPerson,
    language: myLanguage,
    onOpen: () => {
      isConnected = true;
      updateConnectionBadge('Connected', 'success');
    },
    onClose: () => {
      isConnected = false;
      if (document.getElementById('liveRoomWorkspace').classList.contains('hidden')) return;
      updateConnectionBadge('Disconnected', 'danger');
    },
    onStatus: (data) => {
      const cls = data.connected_users >= 2 ? 'success' : 'waiting';
      updateConnectionBadge(data.connected_users >= 2 ? 'Connected' : `Waiting (${data.connected_users}/2)`, cls);
      addTranscriptItem('System', data.message, '', 'system');
    },
    onTranslation: (data) => {
      addTranscriptItem(data.person, data.original_text, data.translated_text);

      const wf = waveformFor(data.person);
      triggerWaveform(wf.container, wf.tag, false);

      if (data.person === myPerson) {
        // Own message, echoed back: update round-trip latency and learn
        // the partner's language from the translation target.
        if (lastSpeechSentAt) {
          const latency = Date.now() - lastSpeechSentAt;
          const latencyEl = document.getElementById('latencyDisplay');
          if (latencyEl) latencyEl.textContent = `${latency}ms`;
        }
        if (data.translated_lang !== myLanguage) {
          partnerLanguage = data.translated_lang;
          updatePartnerLanguageDisplay();
        }
      } else {
        // Partner's message: learn their spoken language and speak the
        // translation aloud for us.
        partnerLanguage = data.original_lang;
        updatePartnerLanguageDisplay();
        synthesizer.speak(data.translated_text, data.translated_lang);
      }
    },
    onError: (data) => {
      window.appLogger.error(`Server error: ${data.message}`);
      showToast(data.message);
    },
  });
  socket.connect();

  recognizer = new SpeechRecognizer({
    lang: myLanguage,
    onResult: (transcript) => {
      lastSpeechSentAt = Date.now();
      socket.sendSpeech(transcript, myLanguage);
      packetsCount += 1;
      document.getElementById('packetsSent').textContent = String(packetsCount);
    },
    onStart: () => {
      isSpeaking = true;
      setMicVisualState(true);
      triggerWaveform(waveformFor(myPerson).container, waveformFor(myPerson).tag, true);
    },
    onEnd: () => {
      isSpeaking = false;
      setMicVisualState(false);
      stopWaveform(waveformFor(myPerson).container, waveformFor(myPerson).tag);
    },
    onError: () => {
      isSpeaking = false;
      setMicVisualState(false);
      stopWaveform(waveformFor(myPerson).container, waveformFor(myPerson).tag);
    },
  });

  const holdBtn = document.getElementById('holdToSpeakBtn');
  if (!recognizer.supported) {
    holdBtn.disabled = true;
    document.getElementById('micStatusHeading').textContent = 'Microphone not supported in this browser';
    document.getElementById('micSubHeading').textContent = 'Try the latest Chrome or Edge for push-to-talk speech recognition.';
  } else {
    setupHoldToSpeakEvents();
  }

  // Swap panels: hide the marketing/about card + join form, show the live room.
  document.getElementById('aboutShowcaseCard').classList.add('hidden');
  document.getElementById('roomConfigForm').classList.add('hidden');
  document.getElementById('liveRoomWorkspace').classList.remove('hidden');
  document.getElementById('activeRoomDisplay').textContent = activeRoom;
  document.getElementById('latencyDisplay').textContent = '—';

  if (myPerson === 'B') {
    document.getElementById('personBBadge').textContent = 'You';
    document.getElementById('personABadge').textContent = 'Partner';
  } else {
    document.getElementById('personABadge').textContent = 'You';
    document.getElementById('personBBadge').textContent = 'Partner';
  }
  document.getElementById('personALang').textContent = myPerson === 'A' ? LANG_LABELS[myLanguage] : 'Waiting…';
  document.getElementById('personBLang').textContent = myPerson === 'B' ? LANG_LABELS[myLanguage] : 'Waiting…';

  clearTranscript();
  addTranscriptItem('System', `Connected to room ${activeRoom}. Hold the microphone button below to speak in ${LANG_LABELS[myLanguage]}.`, '', 'system');
}
window.joinRoom = joinRoom;

function updatePartnerLanguageDisplay() {
  if (!partnerLanguage) return;
  const label = LANG_LABELS[partnerLanguage] || partnerLanguage;
  if (myPerson === 'B') {
    document.getElementById('personALang').textContent = label;
  } else {
    document.getElementById('personBLang').textContent = label;
  }
}

function leaveRoom() {
  if (socket) socket.close();
  if (recognizer) recognizer.stop();
  socket = null;
  recognizer = null;
  isConnected = false;

  updateConnectionBadge('Disconnected', 'danger');
  document.getElementById('liveRoomWorkspace').classList.add('hidden');
  document.getElementById('aboutShowcaseCard').classList.remove('hidden');
  document.getElementById('roomConfigForm').classList.remove('hidden');

  window.appLogger.warn(`Disconnected from room ${activeRoom}`);
}
window.leaveRoom = leaveRoom;

// ---------------------------------------------------------------------
// Push-to-talk mic controls
// ---------------------------------------------------------------------
function setMicVisualState(active) {
  const micBtn = document.getElementById('holdToSpeakBtn');
  const ripple = document.getElementById('micRipple');
  const glow = document.getElementById('micGlow');
  const indicator = document.getElementById('micHoldIndicator');
  const micHeading = document.getElementById('micStatusHeading');
  const icon = document.getElementById('holdMicIcon');

  if (active) {
    micBtn.classList.add('scale-110', 'bg-sky-600', 'border-sky-400');
    ripple.classList.remove('hidden');
    glow.classList.remove('opacity-0');
    indicator.classList.remove('opacity-0');
    micHeading.textContent = 'Recording audio stream...';
    icon.className = 'w-8 h-8 text-white scale-125 transition-transform animate-pulse';
  } else {
    micBtn.classList.remove('scale-110', 'bg-sky-600', 'border-sky-400');
    ripple.classList.add('hidden');
    glow.classList.add('opacity-0');
    indicator.classList.add('opacity-0');
    micHeading.textContent = 'Press and hold the microphone to speak';
    icon.className = 'w-8 h-8 text-sky-400 group-hover:scale-110 transition-transform';
  }
}

function setupHoldToSpeakEvents() {
  const btn = document.getElementById('holdToSpeakBtn');
  const startMic = () => { if (recognizer && recognizer.supported && !isSpeaking) recognizer.start(); };
  const stopMic = () => { if (recognizer && recognizer.supported && isSpeaking) recognizer.stop(); };

  btn.onmousedown = (e) => { e.preventDefault(); startMic(); };
  btn.onmouseup = (e) => { e.preventDefault(); stopMic(); };
  btn.onmouseleave = () => { if (isSpeaking) stopMic(); };
  btn.ontouchstart = (e) => { e.preventDefault(); startMic(); };
  btn.ontouchend = (e) => { e.preventDefault(); stopMic(); };
}

// ---------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  const savedUrl = localStorage.getItem('tt_server_url');
  if (savedUrl) {
    const serverUrlInput = document.getElementById('serverUrl');
    const quickServerUrlInput = document.getElementById('quickServerUrl');
    if (serverUrlInput) serverUrlInput.value = savedUrl;
    if (quickServerUrlInput) quickServerUrlInput.value = savedUrl;
  }

  // Some browsers load voices asynchronously; warm the voice list early.
  if ('speechSynthesis' in window) {
    window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();
  }

  window.appLogger.info('TalkTranslate app initialized with Push-to-Talk controller.');
});
