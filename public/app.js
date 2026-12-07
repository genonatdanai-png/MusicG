const audio = document.getElementById('audioPlayer');
const ytPlayerDock = document.getElementById('ytPlayerDock');
const toggleYtSizeBtn = document.getElementById('toggleYtSizeBtn');
const authScreen = document.getElementById('authScreen');
const tabLoginBtn = document.getElementById('tabLoginBtn');
const tabRegisterBtn = document.getElementById('tabRegisterBtn');
const authForm = document.getElementById('authForm');
const authError = document.getElementById('authError');
const displayNameGroup = document.getElementById('displayNameGroup');
const authDisplayName = document.getElementById('authDisplayName');
const authUsername = document.getElementById('authUsername');
const authPassword = document.getElementById('authPassword');
const rememberCredsCheck = document.getElementById('rememberCredsCheck');
const authSubmitBtn = document.getElementById('authSubmitBtn');
const userProfileCard = document.getElementById('userProfileCard');
const userAvatar = document.getElementById('userAvatar');
const userDisplayName = document.getElementById('userDisplayName');
const userHandle = document.getElementById('userHandle');
const logoutBtn = document.getElementById('logoutBtn');

const urlForm = document.getElementById('urlForm');
const ytUrlInput = document.getElementById('ytUrlInput');
const downloadUrlBtn = document.getElementById('downloadUrlBtn');
const searchForm = document.getElementById('searchForm');
const ytSearchInput = document.getElementById('ytSearchInput');
const searchSuggestions = document.getElementById('searchSuggestions');
const searchBtn = document.getElementById('searchBtn');
const searchResultsSection = document.getElementById('searchResultsSection');
const searchResultsGrid = document.getElementById('searchResultsGrid');
const clearSearchBtn = document.getElementById('clearSearchBtn');
const statusBanner = document.getElementById('statusBanner');
const trackListEl = document.getElementById('trackList');
const emptyLibraryState = document.getElementById('emptyLibraryState');
const libraryFilterInput = document.getElementById('libraryFilterInput');
const offlineOnlyToggle = document.getElementById('offlineOnlyToggle');
const saveAllOfflineBtn = document.getElementById('saveAllOfflineBtn');
const clearAllOfflineBtn = document.getElementById('clearAllOfflineBtn');
const mp3UploadInput = document.getElementById('mp3UploadInput');
const trackCountEl = document.getElementById('trackCount');
const offlineCountEl = document.getElementById('offlineCount');
const totalSizeEl = document.getElementById('totalSize');

const networkPill = document.getElementById('networkPill');
const batteryInfoPill = document.getElementById('batteryInfoPill');
const osBadge = document.getElementById('osBadge');
const installAppBtn = document.getElementById('installAppBtn');
const mobileMenuBtn = document.getElementById('mobileMenuBtn');
const mobileCarBtn = document.getElementById('mobileCarBtn');
const closeSidebarBtn = document.getElementById('closeSidebarBtn');
const appSidebar = document.getElementById('appSidebar');
const sidebarBackdrop = document.getElementById('sidebarBackdrop');
const carModeBtn = document.getElementById('carModeBtn');
const carModeOverlay = document.getElementById('carModeOverlay');
const exitCarModeBtn = document.getElementById('exitCarModeBtn');
const carCover = document.getElementById('carCover');
const carTitle = document.getElementById('carTitle');
const carArtist = document.getElementById('carArtist');
const carCurrentTime = document.getElementById('carCurrentTime');
const carDurationTime = document.getElementById('carDurationTime');
const carPrevBtn = document.getElementById('carPrevBtn');
const carPlayPauseBtn = document.getElementById('carPlayPauseBtn');
const carNextBtn = document.getElementById('carNextBtn');
const connectMobileBtn = document.getElementById('connectMobileBtn');
const connectModal = document.getElementById('connectModal');
const closeConnectModalBtn = document.getElementById('closeConnectModalBtn');
const closeConnectFooterBtn = document.getElementById('closeConnectFooterBtn');
const lanUrlList = document.getElementById('lanUrlList');
const batterySaverBtn = document.getElementById('batterySaverBtn');
const sleepTimerSelect = document.getElementById('sleepTimerSelect');
const sleepCountdownEl = document.getElementById('sleepCountdown');

const metaModal = document.getElementById('metaModal');
const metaModalBody = document.getElementById('metaModalBody');
const closeMetaModalBtn = document.getElementById('closeMetaModalBtn');
const exportMetaJsonBtn = document.getElementById('exportMetaJsonBtn');
const downloadMetaMp3Btn = document.getElementById('downloadMetaMp3Btn');

const playerCover = document.getElementById('playerCover');
const playerTitle = document.getElementById('playerTitle');
const playerArtist = document.getElementById('playerArtist');
const playPauseBtn = document.getElementById('playPauseBtn');
const playIcon = document.getElementById('playIcon');
const pauseIcon = document.getElementById('pauseIcon');
const prevBtn = document.getElementById('prevBtn');
const nextBtn = document.getElementById('nextBtn');
const shuffleBtn = document.getElementById('shuffleBtn');
const repeatBtn = document.getElementById('repeatBtn');
const repeatOneBadge = document.getElementById('repeatOneBadge');
const seekBar = document.getElementById('seekBar');
const currentTimeEl = document.getElementById('currentTime');
const durationTimeEl = document.getElementById('durationTime');
const volumeBar = document.getElementById('volumeBar');
const muteBtn = document.getElementById('muteBtn');
const volIcon = document.getElementById('volIcon');
const muteIcon = document.getElementById('muteIcon');

let currentUser = null;
let authMode = 'login'; // 'login' | 'register'
let tracks = [];
let offlineIds = new Set();
let currentTrackId = null;
let currentObjectUrl = null;
let currentCoverObjectUrl = null;
let selectedMetaTrack = null;

let isShuffle = false;
let repeatMode = 'off'; // 'off' | 'all' | 'one'
let isSeeking = false;
let lastVolume = 0.85;
let batterySaver = localStorage.getItem('ytmp3_battery_saver') === '1';
let lastUiTick = 0;

let sleepEndTime = 0;
let sleepInterval = null;
let deferredInstallPrompt = null;

// Unified Playback Engine ('audio' | 'youtube')
let activeEngine = 'audio';
let ytPlayer = null;
let ytApiReady = false;
let pendingYtLoad = null;
let ytPollTimer = null;

function extractYouTubeId(url) {
  if (!url) return '';
  const str = String(url).trim();
  const patterns = [
    /[?&]v=([a-zA-Z0-9_-]{11})/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const m = str.match(re);
    if (m && m[1]) return m[1];
  }
  return '';
}

function isPlaybackPaused() {
  if (activeEngine === 'youtube' && ytPlayer && typeof ytPlayer.getPlayerState === 'function') {
    return ytPlayer.getPlayerState() !== 1;
  }
  return audio.paused;
}

function getPlaybackTime() {
  if (activeEngine === 'youtube' && ytPlayer && typeof ytPlayer.getCurrentTime === 'function') {
    return Number(ytPlayer.getCurrentTime()) || 0;
  }
  return Number(audio.currentTime) || 0;
}

function getPlaybackDuration() {
  if (activeEngine === 'youtube' && ytPlayer && typeof ytPlayer.getDuration === 'function') {
    return Number(ytPlayer.getDuration()) || 0;
  }
  return Number(audio.duration) || 0;
}

function pausePlayback() {
  audio.pause();
  if (ytPlayer && typeof ytPlayer.pauseVideo === 'function') {
    try {
      ytPlayer.pauseVideo();
    } catch {}
  }
}

function resumePlayback() {
  if (activeEngine === 'youtube' && ytPlayer && typeof ytPlayer.playVideo === 'function') {
    try {
      ytPlayer.playVideo();
    } catch {}
  } else {
    audio.play().catch(() => {});
  }
}

function seekPlayback(sec) {
  const target = Math.max(0, Number(sec) || 0);
  if (activeEngine === 'youtube' && ytPlayer && typeof ytPlayer.seekTo === 'function') {
    try {
      ytPlayer.seekTo(target, true);
    } catch {}
  } else if (Number.isFinite(audio.duration)) {
    audio.currentTime = Math.min(audio.duration, target);
  }
}

function applyVolumeToEngines() {
  if (ytPlayer && typeof ytPlayer.setVolume === 'function') {
    try {
      if (audio.muted || audio.volume === 0) ytPlayer.mute();
      else {
        ytPlayer.unMute();
        ytPlayer.setVolume(Math.round(audio.volume * 100));
      }
    } catch {}
  }
}

function stopYtPolling() {
  if (ytPollTimer) {
    clearInterval(ytPollTimer);
    ytPollTimer = null;
  }
}

function startYtPolling() {
  stopYtPolling();
  ytPollTimer = setInterval(() => {
    if (activeEngine !== 'youtube' || document.hidden) return;
    const cur = getPlaybackTime();
    const dur = getPlaybackDuration();
    if (dur > 0) {
      durationTimeEl.textContent = formatTime(dur);
      if (carDurationTime) carDurationTime.textContent = formatTime(dur);
      if (!isSeeking) seekBar.value = (cur / dur) * 100;
    }
    const formatted = formatTime(cur);
    currentTimeEl.textContent = formatted;
    if (carCurrentTime) carCurrentTime.textContent = formatted;
  }, batterySaver ? 2000 : 500);
}

function ensureYtPlayerAndLoad(videoId, startAt = 0, autoPlay = true) {
  ytPlayerDock?.classList.remove('hidden');
  if (!ytApiReady || !window.YT || !window.YT.Player) {
    pendingYtLoad = { videoId, startAt, autoPlay };
    return;
  }
  if (!ytPlayer) {
    ytPlayer = new window.YT.Player('ytPlayerMount', {
      height: '100%',
      width: '100%',
      videoId,
      playerVars: {
        autoplay: autoPlay ? 1 : 0,
        playsinline: 1,
        rel: 0,
        modestbranding: 1,
        start: Math.floor(startAt || 0),
      },
      events: {
        onReady: () => {
          applyVolumeToEngines();
          if (autoPlay) ytPlayer.playVideo();
          startYtPolling();
          updatePlayIcons();
        },
        onStateChange: (ev) => {
          updatePlayIcons();
          if (ev.data === window.YT.PlayerState.ENDED) {
            if (window.SocialApp?.isInRoom()) window.SocialApp.roomNext();
            else playNext(true);
          }
        },
      },
    });
  } else {
    applyVolumeToEngines();
    if (autoPlay) {
      ytPlayer.loadVideoById({ videoId, startSeconds: startAt || 0 });
    } else {
      ytPlayer.cueVideoById({ videoId, startSeconds: startAt || 0 });
    }
    startYtPolling();
  }
}

window.onYouTubeIframeAPIReady = () => {
  ytApiReady = true;
  if (pendingYtLoad) {
    const { videoId, startAt, autoPlay } = pendingYtLoad;
    pendingYtLoad = null;
    ensureYtPlayerAndLoad(videoId, startAt, autoPlay);
  }
};

toggleYtSizeBtn?.addEventListener('click', () => {
  ytPlayerDock?.classList.toggle('minimized');
});

window.PlayerEngine = {
  isPaused: isPlaybackPaused,
  play: resumePlayback,
  pause: pausePlayback,
  getTime: getPlaybackTime,
  seek: seekPlayback,
};

audio.volume = lastVolume;

// Detect current OS for UI badge & iOS PWA hint
function detectOS() {
  const ua = navigator.userAgent || '';
  if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    return 'iOS';
  }
  if (/Android/i.test(ua)) return 'Android';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Mac/i.test(ua)) return 'macOS';
  return 'Linux / Web';
}

const currentOS = detectOS();
if (osBadge) osBadge.textContent = currentOS;

const isStandalone =
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

if (currentOS === 'iOS' && !isStandalone && installAppBtn) {
  installAppBtn.textContent = 'วิธีติดตั้งบน iOS (Home Screen)';
  installAppBtn.classList.remove('hidden');
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (installAppBtn) {
    installAppBtn.textContent = 'ติดตั้งแอปลงเครื่อง (PWA)';
    installAppBtn.classList.remove('hidden');
  }
});

if (installAppBtn) {
  installAppBtn.addEventListener('click', async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice?.outcome === 'accepted') {
        installAppBtn.classList.add('hidden');
      }
      deferredInstallPrompt = null;
    } else if (currentOS === 'iOS') {
      showBanner('บน iOS Safari: กดปุ่ม Share (กล่องมีลูกศรขึ้น) แล้วเลือก "Add to Home Screen"', 'info', 7000);
    }
  });
}

async function openConnectModal() {
  connectModal.classList.remove('hidden');
  lanUrlList.textContent = 'กำลังดึงที่อยู่ Wi-Fi LAN...';
  try {
    const res = await fetch('/api/network');
    const data = await res.json();
    const urls = Array.isArray(data.lanUrls) && data.lanUrls.length > 0 ? data.lanUrls : [window.location.origin];
    lanUrlList.innerHTML = urls
      .map(
        (u) => `
        <div class="lan-url-row">
          <span>${escapeHtml(u)}</span>
          <button type="button" class="btn-secondary copy-lan-btn" data-copy-url="${escapeHtml(u)}">คัดลอก</button>
        </div>
      `
      )
      .join('');
  } catch {
    lanUrlList.innerHTML = `<div class="lan-url-row"><span>${escapeHtml(window.location.origin)}</span></div>`;
  }
}

if (connectMobileBtn) connectMobileBtn.addEventListener('click', openConnectModal);
if (closeConnectModalBtn) closeConnectModalBtn.addEventListener('click', () => connectModal.classList.add('hidden'));
if (closeConnectFooterBtn) closeConnectFooterBtn.addEventListener('click', () => connectModal.classList.add('hidden'));
if (connectModal) {
  connectModal.addEventListener('click', (e) => {
    if (e.target === connectModal) connectModal.classList.add('hidden');
  });
}
if (lanUrlList) {
  lanUrlList.addEventListener('click', async (e) => {
    const btn = e.target.closest('.copy-lan-btn');
    if (!btn) return;
    const url = btn.getAttribute('data-copy-url');
    try {
      await navigator.clipboard.writeText(url);
      btn.textContent = 'คัดลอกแล้ว!';
      setTimeout(() => {
        btn.textContent = 'คัดลอก';
      }, 2000);
    } catch {
      showBanner(`คัดลอกลิงก์นี้: ${url}`, 'info', 4000);
    }
  });
}

// Register Service Worker for offline PWA shell
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatSize(bytes) {
  if (!bytes) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text || '';
  return div.innerHTML;
}

let bannerTimer = null;
function showBanner(message, type = 'info', autoHideMs = 0) {
  statusBanner.textContent = message;
  statusBanner.className = `status-banner ${type}`;
  statusBanner.classList.remove('hidden');
  if (bannerTimer) clearTimeout(bannerTimer);
  if (autoHideMs > 0) {
    bannerTimer = setTimeout(() => {
      statusBanner.classList.add('hidden');
    }, autoHideMs);
  }
}

// Battery Saver Mode
function applyBatterySaver(enabled, silent = false) {
  batterySaver = Boolean(enabled);
  localStorage.setItem('ytmp3_battery_saver', batterySaver ? '1' : '0');
  document.body.classList.toggle('battery-saver', batterySaver);
  batterySaverBtn.classList.toggle('active', batterySaver);
  batterySaverBtn.setAttribute('aria-pressed', String(batterySaver));
  batterySaverBtn.textContent = batterySaver ? 'เปิดอยู่' : 'ปิด';
  audio.preload = batterySaver ? 'none' : 'metadata';

  if (!silent) {
    showBanner(
      batterySaver
        ? 'เปิดโหมดประหยัดแบตแล้ว (จอ OLED ดำสนิท + ลดแอนิเมชัน + ลดการรีเฟรช UI)'
        : 'ปิดโหมดประหยัดแบตแล้ว',
      'info',
      3200
    );
  }
}

batterySaverBtn.addEventListener('click', () => applyBatterySaver(!batterySaver));
applyBatterySaver(batterySaver, true);

// Auto-detect device battery (if browser supports Battery Status API)
if ('getBattery' in navigator) {
  navigator
    .getBattery()
    .then((battery) => {
      const updateBattery = () => {
        const pct = Math.round(battery.level * 100);
        batteryInfoPill.textContent = `${battery.charging ? '⚡' : '🔋'} ${pct}%`;
        batteryInfoPill.classList.remove('hidden');
        if (!battery.charging && pct <= 20 && !batterySaver) {
          applyBatterySaver(true, true);
          showBanner(`แบตเตอรี่เหลือ ${pct}% — เปิดโหมดประหยัดแบตให้อัตโนมัติ`, 'info', 4500);
        }
      };
      updateBattery();
      battery.addEventListener('levelchange', updateBattery);
      battery.addEventListener('chargingchange', updateBattery);
    })
    .catch(() => {});
}

// Sleep Timer
function updateSleepCountdown() {
  if (!sleepEndTime) {
    sleepCountdownEl.classList.add('hidden');
    return;
  }
  const remainSec = Math.max(0, Math.ceil((sleepEndTime - Date.now()) / 1000));
  if (remainSec <= 0) {
    pausePlayback();
    clearInterval(sleepInterval);
    sleepInterval = null;
    sleepEndTime = 0;
    sleepTimerSelect.value = '0';
    sleepCountdownEl.classList.add('hidden');
    showBanner('ครบเวลาตั้งปิดเพลงแล้ว — หยุดเล่นอัตโนมัติเพื่อประหยัดแบต', 'info', 5000);
    return;
  }
  sleepCountdownEl.textContent = `จะหยุดเล่นอัตโนมัติใน ${formatTime(remainSec)}`;
  sleepCountdownEl.classList.remove('hidden');
}

sleepTimerSelect.addEventListener('change', () => {
  const mins = Number(sleepTimerSelect.value);
  if (sleepInterval) {
    clearInterval(sleepInterval);
    sleepInterval = null;
  }
  if (mins <= 0) {
    sleepEndTime = 0;
    sleepCountdownEl.classList.add('hidden');
    return;
  }
  sleepEndTime = Date.now() + mins * 60 * 1000;
  updateSleepCountdown();
  sleepInterval = setInterval(updateSleepCountdown, 1000);
});

// Network Status
function updateNetworkPill(isOnline) {
  if (isOnline) {
    networkPill.textContent = '● ออนไลน์';
    networkPill.className = 'pill online';
  } else {
    networkPill.textContent = '● โหมดออฟไลน์';
    networkPill.className = 'pill offline';
  }
}

window.addEventListener('online', () => {
  updateNetworkPill(true);
  initAuthAndLoad();
});

window.addEventListener('offline', () => {
  updateNetworkPill(false);
  showBanner('ไม่มีการเชื่อมต่ออินเทอร์เน็ต — สลับไปเล่นเพลงที่เก็บออฟไลน์ไว้ได้ทันที', 'info', 4000);
  initAuthAndLoad();
});

updateNetworkPill(navigator.onLine);

function getActiveUserId() {
  return currentUser?.id || 'guest';
}

function setAuthMode(mode) {
  authMode = mode;
  tabLoginBtn.classList.toggle('active', mode === 'login');
  tabRegisterBtn.classList.toggle('active', mode === 'register');
  displayNameGroup.classList.toggle('hidden', mode !== 'register');
  authSubmitBtn.textContent = mode === 'login' ? 'เข้าสู่ระบบ' : 'สมัคร ID และเข้าใช้งาน';
  authPassword.setAttribute('autocomplete', mode === 'login' ? 'current-password' : 'new-password');
  authError.classList.add('hidden');
}

const SAVED_CREDS_KEY = 'ytmp3_saved_creds';
const MANUAL_LOGOUT_KEY = 'ytmp3_manual_logout';

function loadSavedCreds() {
  try {
    const raw = localStorage.getItem(SAVED_CREDS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.username && parsed.password) return parsed;
  } catch {}
  return null;
}

function saveCredsIfEnabled(username, password, displayName = '') {
  if (rememberCredsCheck && !rememberCredsCheck.checked) {
    localStorage.removeItem(SAVED_CREDS_KEY);
    return;
  }
  try {
    localStorage.setItem(
      SAVED_CREDS_KEY,
      JSON.stringify({ username, password, displayName: displayName || username })
    );
    localStorage.removeItem(MANUAL_LOGOUT_KEY);
  } catch {}

  // Also store in browser native Password Manager (Chrome/Edge/Android) when supported
  if (window.PasswordCredential && navigator.credentials?.store) {
    try {
      const cred = new window.PasswordCredential({
        id: username,
        password,
        name: displayName || username,
      });
      navigator.credentials.store(cred).catch(() => {});
    } catch {}
  }
}

function prefillSavedCreds() {
  const saved = loadSavedCreds();
  if (saved) {
    authUsername.value = saved.username;
    authPassword.value = saved.password;
    if (authDisplayName && saved.displayName) authDisplayName.value = saved.displayName;
    if (rememberCredsCheck) rememberCredsCheck.checked = true;
  }
}

function showAuthScreen(message = '') {
  prefillSavedCreds();
  authScreen.classList.remove('hidden');
  userProfileCard.classList.add('hidden');
  if (message) {
    authError.textContent = message;
    authError.classList.remove('hidden');
  } else {
    authError.classList.add('hidden');
  }
}

function applyLoggedInUser(user) {
  currentUser = user;
  localStorage.setItem('ytmp3_last_user', JSON.stringify(user));
  authScreen.classList.add('hidden');
  userProfileCard.classList.remove('hidden');
  userDisplayName.textContent = user.displayName || user.username;
  userHandle.textContent = `@${user.username}`;
  userAvatar.textContent = (user.displayName || user.username || 'U').slice(0, 1).toUpperCase();
}

tabLoginBtn.addEventListener('click', () => setAuthMode('login'));
tabRegisterBtn.addEventListener('click', () => setAuthMode('register'));

authForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  authError.classList.add('hidden');
  authSubmitBtn.disabled = true;

  const endpoint = authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
  const payload = {
    username: authUsername.value.trim(),
    password: authPassword.value,
    ...(authMode === 'register' ? { displayName: authDisplayName.value.trim() } : {}),
  };

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'เข้าสู่ระบบไม่สำเร็จ');

    saveCredsIfEnabled(payload.username, payload.password, data.user.displayName || payload.displayName);
    authPassword.value = '';
    applyLoggedInUser(data.user);
    await fetchTracks();
    window.SocialApp?.onUserReady();
    showBanner(`ยินดีต้อนรับ ${data.user.displayName || data.user.username}!`, 'success', 3000);
  } catch (err) {
    authError.textContent = err.message || 'เกิดข้อผิดพลาดในการเข้าสู่ระบบ';
    authError.classList.remove('hidden');
  } finally {
    authSubmitBtn.disabled = false;
  }
});

logoutBtn.addEventListener('click', async () => {
  try {
    await fetch('/api/auth/logout', { method: 'POST' });
  } catch {}
  localStorage.setItem(MANUAL_LOGOUT_KEY, '1');
  localStorage.removeItem('ytmp3_last_user');
  currentUser = null;
  tracks = [];
  offlineIds = new Set();
  audio.pause();
  audio.removeAttribute('src');
  currentTrackId = null;
  playerTitle.textContent = 'ยังไม่ได้เลือกเพลง';
  playerArtist.textContent = 'เลือกเพลงจากคลัง MP3 เพื่อเริ่มเล่น';
  playerCover.innerHTML = '<span class="cover-placeholder">♪</span>';
  renderTracks();
  window.SocialApp?.onLogout();
  setAuthMode('login');
  showAuthScreen();
});

async function initAuthAndLoad() {
  try {
    const res = await fetch('/api/auth/me');
    if (res.ok) {
      const data = await res.json();
      applyLoggedInUser(data.user);
      await fetchTracks();
      window.SocialApp?.onUserReady();
      return;
    }
    if (res.status === 401) {
      // Auto-login with saved credentials if user didn't manually log out
      const savedCreds = loadSavedCreds();
      const manualLogout = localStorage.getItem(MANUAL_LOGOUT_KEY) === '1';
      if (savedCreds && !manualLogout) {
        try {
          const loginRes = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              username: savedCreds.username,
              password: savedCreds.password,
            }),
          });
          if (loginRes.ok) {
            const loginData = await loginRes.json();
            applyLoggedInUser(loginData.user);
            await fetchTracks();
            window.SocialApp?.onUserReady();
            return;
          }
          // If server restarted (free cloud ephemeral disk), auto-recreate account seamlessly
          if (loginRes.status === 401) {
            const regRes = await fetch('/api/auth/register', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                username: savedCreds.username,
                password: savedCreds.password,
                displayName: savedCreds.displayName || savedCreds.username,
              }),
            });
            if (regRes.ok) {
              const regData = await regRes.json();
              applyLoggedInUser(regData.user);
              await fetchTracks();
              window.SocialApp?.onUserReady();
              return;
            }
          }
        } catch {}
      }
      showAuthScreen();
      return;
    }
  } catch {
    // Offline fallback: let the last signed-in user access their offline library
    const savedRaw = localStorage.getItem('ytmp3_last_user');
    if (savedRaw) {
      try {
        const savedUser = JSON.parse(savedRaw);
        if (savedUser && savedUser.id) {
          applyLoggedInUser(savedUser);
          await fetchTracks();
          window.SocialApp?.onUserReady();
          showBanner('เปิดใช้งานแบบออฟไลน์ด้วยบัญชีล่าสุดของคุณ', 'info', 3500);
          return;
        }
      } catch {}
    }
  }
  showAuthScreen();
}

// Offline Caching Helper (ONLY runs when user explicitly clicks Download!)
async function cacheTrackOffline(track, silent = false) {
  try {
    let targetTrack = track;
    if (targetTrack.hasFile === false || !targetTrack.filename) {
      if (!targetTrack.sourceUrl) throw new Error('ไม่มีลิงก์ YouTube สำหรับดาวน์โหลด');
      const redl = await fetch(`/api/tracks/${encodeURIComponent(targetTrack.id)}/redownload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(targetTrack),
      });
      const redlData = await redl.json();
      if (!redl.ok) throw new Error(redlData.error || 'ดึงไฟล์ MP3 ไม่สำเร็จ');
      targetTrack = redlData.track;
      const idx = tracks.findIndex((t) => t.id === targetTrack.id);
      if (idx >= 0) tracks[idx] = targetTrack;
    }

    const ownerParam = targetTrack.ownerId ? `?owner=${encodeURIComponent(targetTrack.ownerId)}` : '';
    const audioRes = await fetch(`/api/stream/${encodeURIComponent(targetTrack.filename)}${ownerParam}`);
    if (!audioRes.ok) throw new Error('โหลดไฟล์ MP3 ไม่สำเร็จ');
    const audioBlob = await audioRes.blob();

    let coverBlob = null;
    if (targetTrack.thumbnail) {
      try {
        const coverRes = await fetch(targetTrack.thumbnail);
        if (coverRes.ok) coverBlob = await coverRes.blob();
      } catch {}
    }

    await OfflineDB.saveTrackOffline(getActiveUserId(), targetTrack, audioBlob, coverBlob);
    offlineIds.add(targetTrack.id);
    renderTracks();
    if (!silent) {
      showBanner(`ดาวน์โหลด "${targetTrack.title}" เก็บไว้ฟังออฟไลน์เรียบร้อย`, 'success', 3000);
    }
    return true;
  } catch (err) {
    if (!silent) {
      showBanner(err.message || 'ดาวน์โหลดออฟไลน์ไม่สำเร็จ', 'error', 4000);
    }
    return false;
  }
}

function updateStats() {
  trackCountEl.textContent = `${tracks.length} เพลง`;
  offlineCountEl.textContent = `${offlineIds.size} เพลง`;
  const totalBytes = tracks.reduce((sum, t) => sum + (Number(t.size) || 0), 0);
  totalSizeEl.textContent = formatSize(totalBytes);
}

function getFilteredTracks() {
  const q = libraryFilterInput.value.trim().toLowerCase();
  const onlyOffline = offlineOnlyToggle.checked;
  return tracks.filter((t) => {
    if (onlyOffline && !offlineIds.has(t.id)) return false;
    if (!q) return true;
    return (
      (t.title || '').toLowerCase().includes(q) ||
      (t.artist || '').toLowerCase().includes(q) ||
      (t.album || '').toLowerCase().includes(q)
    );
  });
}

function renderTracks() {
  updateStats();
  const visible = getFilteredTracks();

  if (tracks.length === 0) {
    emptyLibraryState.classList.remove('hidden');
    trackListEl.innerHTML = '';
    return;
  }

  emptyLibraryState.classList.add('hidden');

  if (visible.length === 0) {
    trackListEl.innerHTML = '<div class="empty-state"><p>ไม่พบเพลงที่ตรงกับเงื่อนไขที่เลือก</p></div>';
    return;
  }

  trackListEl.innerHTML = visible
    .map((track, idx) => {
      const isActive = track.id === currentTrackId;
      const isOffline = offlineIds.has(track.id);
      const thumbHtml = track.thumbnail
        ? `<img src="${escapeHtml(track.thumbnail)}" alt="" loading="lazy" />`
        : '<span>♪</span>';

      return `
        <div class="track-row ${isActive ? 'active' : ''}" data-id="${escapeHtml(track.id)}">
          <div class="track-index">${isActive && !audio.paused ? '▶' : idx + 1}</div>
          <div class="track-thumb">${thumbHtml}</div>
          <div class="track-info">
            <div class="track-title-row">
              <div class="track-title">${escapeHtml(track.title)}</div>
              ${
                isOffline
                  ? '<span class="offline-badge">ออฟไลน์</span>'
                  : track.hasFile === false
                  ? '<span class="cloud-badge">คลิกเพื่อโหลด MP3</span>'
                  : ''
              }
            </div>
            <div class="track-sub">${escapeHtml(track.artist)}${track.album ? ` • ${escapeHtml(track.album)}` : ''}${track.size ? ` • ${formatSize(track.size)}` : ''}</div>
          </div>
          <div class="track-duration">${track.duration ? formatTime(track.duration) : '--:--'}</div>
          <div class="track-actions">
            <button type="button" class="action-btn" data-add-pl-id="${escapeHtml(track.id)}" title="เพิ่มเข้าลิสต์เพลง" data-stop-play="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </button>
            <button type="button" class="action-btn" data-share-id="${escapeHtml(track.id)}" title="แชร์เพลงนี้ให้เพื่อน" data-stop-play="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
              </svg>
            </button>
            <button type="button" class="action-btn ${isOffline ? 'saved' : ''}" data-offline-id="${escapeHtml(track.id)}" title="${isOffline ? 'ดาวน์โหลดแล้ว (คลิกเพื่อลบออกจากความจำเครื่อง)' : 'ดาวน์โหลดเพลงนี้ไว้ฟังออฟไลน์'}" data-stop-play="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" />
                <polyline points="8 13 12 17 16 13" />
                <line x1="12" y1="9" x2="12" y2="17" />
              </svg>
            </button>
            <button type="button" class="action-btn" data-meta-id="${escapeHtml(track.id)}" title="ดูข้อมูลเพลง / ดาวน์โหลดข้อมูล" data-stop-play="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="16" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12.01" y2="8" />
              </svg>
            </button>
            <a class="action-btn" href="/api/file/${encodeURIComponent(track.id)}" title="บันทึกไฟล์ MP3" data-stop-play="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
            </a>
            <button type="button" class="action-btn delete" data-delete-id="${escapeHtml(track.id)}" title="ลบเพลง" data-stop-play="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                <path d="M10 11v6M14 11v6" />
              </svg>
            </button>
          </div>
        </div>
      `;
    })
    .join('');
}

async function fetchTracks() {
  if (!currentUser) return;
  const uid = getActiveUserId();
  try {
    offlineIds = await OfflineDB.getOfflineIds(uid);
  } catch {
    offlineIds = new Set();
  }

  try {
    const res = await fetch('/api/tracks');
    if (res.status === 401) {
      showAuthScreen('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
      return;
    }
    if (!res.ok) throw new Error('Server offline');
    const data = await res.json();
    const serverTracks = Array.isArray(data.tracks) ? data.tracks : [];
    const offlineTracks = await OfflineDB.getAllOfflineMetadata(uid).catch(() => []);

    const map = new Map();
    for (const t of serverTracks) map.set(t.id, t);
    for (const t of offlineTracks) {
      if (!map.has(t.id)) map.set(t.id, t);
    }
    tracks = Array.from(map.values());
    updateNetworkPill(navigator.onLine);
  } catch {
    tracks = await OfflineDB.getAllOfflineMetadata(uid).catch(() => []);
    updateNetworkPill(false);
  }

  renderTracks();
  window.SocialApp?.onTracksUpdated(tracks);
}

function syncMediaSessionPosition() {
  if (!('mediaSession' in navigator) || !('setPositionState' in navigator.mediaSession)) return;
  if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: audio.duration,
      playbackRate: audio.playbackRate || 1,
      position: Math.min(audio.duration, Math.max(0, audio.currentTime || 0)),
    });
  } catch {}
}

function updateMediaSession(track, coverUrl) {
  if (!('mediaSession' in navigator) || !track) return;
  try {
    const absCover = coverUrl ? new URL(coverUrl, window.location.origin).href : '';
    const artwork = absCover
      ? [
          { src: absCover, sizes: '96x96', type: 'image/jpeg' },
          { src: absCover, sizes: '128x128', type: 'image/jpeg' },
          { src: absCover, sizes: '192x192', type: 'image/jpeg' },
          { src: absCover, sizes: '256x256', type: 'image/jpeg' },
          { src: absCover, sizes: '512x512', type: 'image/jpeg' },
        ]
      : [];

    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title || 'MP3 Track',
      artist: track.artist || 'Unknown Artist',
      album: track.album || 'YT-MP3 Player',
      artwork,
    });

    navigator.mediaSession.setActionHandler('play', () => {
      if (window.SocialApp?.isInRoom()) window.SocialApp.toggleRoomPlayPause();
      else audio.play().catch(() => {});
    });
    navigator.mediaSession.setActionHandler('pause', () => {
      if (window.SocialApp?.isInRoom()) window.SocialApp.toggleRoomPlayPause();
      else audio.pause();
    });
    navigator.mediaSession.setActionHandler('stop', () => {
      audio.pause();
      audio.currentTime = 0;
    });
    navigator.mediaSession.setActionHandler('previoustrack', playPrev);
    navigator.mediaSession.setActionHandler('nexttrack', () => {
      if (window.SocialApp?.isInRoom()) window.SocialApp.roomNext();
      else playNext(false);
    });
    navigator.mediaSession.setActionHandler('seekbackward', (details) => {
      const skip = details?.seekOffset || 10;
      audio.currentTime = Math.max(0, (audio.currentTime || 0) - skip);
      syncMediaSessionPosition();
    });
    navigator.mediaSession.setActionHandler('seekforward', (details) => {
      const skip = details?.seekOffset || 10;
      if (Number.isFinite(audio.duration)) {
        audio.currentTime = Math.min(audio.duration, (audio.currentTime || 0) + skip);
        syncMediaSessionPosition();
      }
    });
    navigator.mediaSession.setActionHandler('seekto', (details) => {
      if (typeof details?.seekTime === 'number' && Number.isFinite(audio.duration)) {
        audio.currentTime = Math.min(audio.duration, Math.max(0, details.seekTime));
        if (window.SocialApp?.isInRoom()) window.SocialApp.roomSeek(audio.currentTime);
        syncMediaSessionPosition();
      }
    });
  } catch {}
}

let carWakeLock = null;

async function enterCarMode() {
  carModeOverlay?.classList.remove('hidden');
  syncCarModeUi();
  if ('wakeLock' in navigator) {
    try {
      carWakeLock = await navigator.wakeLock.request('screen');
    } catch {}
  }
}

function exitCarMode() {
  carModeOverlay?.classList.add('hidden');
  if (carWakeLock) {
    carWakeLock.release().catch(() => {});
    carWakeLock = null;
  }
}

function syncCarModeUi() {
  if (!carTitle) return;
  carTitle.textContent = playerTitle.textContent;
  carArtist.textContent = playerArtist.textContent;
  carCover.innerHTML = playerCover.innerHTML;
  carPlayPauseBtn.textContent = isPlaybackPaused() ? '▶' : '⏸';
  carCurrentTime.textContent = formatTime(getPlaybackTime());
  carDurationTime.textContent = formatTime(getPlaybackDuration());
}

function openMobileSidebar() {
  appSidebar?.classList.add('open');
  sidebarBackdrop?.classList.remove('hidden');
}

function closeMobileSidebar() {
  appSidebar?.classList.remove('open');
  sidebarBackdrop?.classList.add('hidden');
}

mobileMenuBtn?.addEventListener('click', openMobileSidebar);
closeSidebarBtn?.addEventListener('click', closeMobileSidebar);
sidebarBackdrop?.addEventListener('click', closeMobileSidebar);
mobileCarBtn?.addEventListener('click', enterCarMode);

carModeBtn?.addEventListener('click', () => {
  closeMobileSidebar();
  enterCarMode();
});
exitCarModeBtn?.addEventListener('click', exitCarMode);
carPrevBtn?.addEventListener('click', () => prevBtn.click());
carPlayPauseBtn?.addEventListener('click', () => playPauseBtn.click());
carNextBtn?.addEventListener('click', () => nextBtn.click());

function updatePlayIcons() {
  const paused = isPlaybackPaused();
  if (paused) {
    playIcon.classList.remove('hidden');
    pauseIcon.classList.add('hidden');
  } else {
    playIcon.classList.add('hidden');
    pauseIcon.classList.remove('hidden');
  }
  if ('mediaSession' in navigator) {
    navigator.mediaSession.playbackState = paused ? 'paused' : 'playing';
  }
  syncCarModeUi();
  renderTracks();
}

async function playTrackObject(track, options = {}) {
  if (!track) return;
  const { startAt = 0, autoPlay = true } = options;

  currentTrackId = track.id;

  if (currentObjectUrl) {
    URL.revokeObjectURL(currentObjectUrl);
    currentObjectUrl = null;
  }
  if (currentCoverObjectUrl) {
    URL.revokeObjectURL(currentCoverObjectUrl);
    currentCoverObjectUrl = null;
  }

  let audioSrc = '';
  let coverSrc = track.thumbnail || track.remoteThumbnail || '';

  // 1. Prefer IndexedDB offline blob
  try {
    const cached = await OfflineDB.getOfflineTrack(getActiveUserId(), track.id);
    if (cached && cached.audioBlob) {
      currentObjectUrl = URL.createObjectURL(cached.audioBlob);
      audioSrc = currentObjectUrl;
      if (cached.coverBlob) {
        currentCoverObjectUrl = URL.createObjectURL(cached.coverBlob);
        coverSrc = currentCoverObjectUrl;
      }
    }
  } catch {}

  // 2. If no local/offline MP3 file, play IMMEDIATELY via Official YouTube Player (zero cookies!)
  const ytId = extractYouTubeId(track.sourceUrl);
  if (!audioSrc && (track.hasFile === false || !track.filename) && ytId) {
    if (!navigator.onLine) {
      showBanner('เพลงนี้เล่นจาก YouTube ออนไลน์ (กรุณาต่อเน็ตหรือเลือกเพลง MP3 ออฟไลน์)', 'error', 4000);
      return;
    }
    audio.pause();
    audio.removeAttribute('src');
    activeEngine = 'youtube';
    ensureYtPlayerAndLoad(ytId, startAt, autoPlay);

    playerTitle.textContent = track.title;
    playerArtist.textContent = `${track.artist || 'YouTube'} • YouTube Player`;
    if (coverSrc) {
      playerCover.innerHTML = `<img src="${escapeHtml(coverSrc)}" alt="" />`;
    } else {
      playerCover.innerHTML = '<span class="cover-placeholder">♪</span>';
    }
    updateMediaSession(track, coverSrc);
    updatePlayIcons();
    return;
  }

  // 3. Otherwise play MP3 via HTML5 <audio>
  activeEngine = 'audio';
  stopYtPolling();
  if (ytPlayer && typeof ytPlayer.pauseVideo === 'function') {
    try {
      ytPlayer.pauseVideo();
    } catch {}
  }
  ytPlayerDock?.classList.add('hidden');

  if (!audioSrc && track.filename) {
    const ownerParam = track.ownerId ? `?owner=${encodeURIComponent(track.ownerId)}` : '';
    audioSrc = `/api/stream/${encodeURIComponent(track.filename)}${ownerParam}`;
  }

  if (!audioSrc) {
    showBanner('ไม่พบไฟล์ MP3 หรือลิงก์ YouTube ของเพลงนี้', 'error', 4000);
    return;
  }

  audio.src = audioSrc;
  if (startAt > 0) {
    audio.addEventListener(
      'loadedmetadata',
      () => {
        if (Number.isFinite(audio.duration) && startAt < audio.duration) {
          audio.currentTime = startAt;
        }
      },
      { once: true }
    );
  }

  if (autoPlay) {
    audio.play().catch(() => {
      showBanner('แตะปุ่มเล่น ▶ เพื่อเริ่มฟังเพลง (เบราว์เซอร์บล็อกการเล่นอัตโนมัติ)', 'info', 4000);
    });
  }

  playerTitle.textContent = track.title;
  playerArtist.textContent = `${track.artist || 'MP3'}${offlineIds.has(track.id) ? ' • ออฟไลน์' : ''}`;
  if (coverSrc) {
    playerCover.innerHTML = `<img src="${escapeHtml(coverSrc)}" alt="" />`;
  } else {
    playerCover.innerHTML = '<span class="cover-placeholder">♪</span>';
  }

  updateMediaSession(track, coverSrc);
  updatePlayIcons();
}

async function playTrackById(id) {
  const track = tracks.find((t) => t.id === id);
  if (!track) return;
  await playTrackObject(track);
}

function playNext(fromEnded = false) {
  if (tracks.length === 0) return;
  if (fromEnded && repeatMode === 'one') {
    audio.currentTime = 0;
    audio.play().catch(() => {});
    return;
  }

  const list = getFilteredTracks();
  const pool = list.length > 0 ? list : tracks;
  const currentIdx = pool.findIndex((t) => t.id === currentTrackId);

  if (isShuffle && pool.length > 1) {
    let nextIdx = currentIdx;
    while (nextIdx === currentIdx) {
      nextIdx = Math.floor(Math.random() * pool.length);
    }
    playTrackById(pool[nextIdx].id);
    return;
  }

  const nextIdx = currentIdx + 1;
  if (nextIdx < pool.length) {
    playTrackById(pool[nextIdx].id);
  } else if (repeatMode === 'all' || !fromEnded) {
    playTrackById(pool[0].id);
  }
}

function playPrev() {
  if (tracks.length === 0) return;
  if (audio.currentTime > 3) {
    audio.currentTime = 0;
    return;
  }
  const list = getFilteredTracks();
  const pool = list.length > 0 ? list : tracks;
  const currentIdx = pool.findIndex((t) => t.id === currentTrackId);
  const prevIdx = currentIdx <= 0 ? pool.length - 1 : currentIdx - 1;
  playTrackById(pool[prevIdx].id);
}

async function downloadFromYouTube(url, triggerBtn = null) {
  if (!navigator.onLine) {
    showBanner('ขณะนี้อยู่ในโหมดออฟไลน์ ไม่สามารถดึงเพลงใหม่จาก YouTube ได้', 'error', 4000);
    return;
  }

  if (triggerBtn) {
    triggerBtn.disabled = true;
    const spinner = triggerBtn.querySelector('.spinner');
    const label = triggerBtn.querySelector('.btn-label');
    if (spinner) spinner.classList.remove('hidden');
    if (label) label.textContent = 'กำลังดึง MP3 + ข้อมูลเพลง...';
    else triggerBtn.textContent = 'กำลังดึง MP3...';
  }

  showBanner('กำลังดึงเสียงจาก YouTube แปลงเป็น MP3 พร้อมฝังข้อมูลเพลงและปกอัลบั้ม...', 'info');

  try {
    const res = await fetch('/api/download', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'ดึงเพลงไม่สำเร็จ');
    }

    tracks.unshift(data.track);
    renderTracks();

    // Do NOT interrupt current playback so user can keep picking other songs
    showBanner(`เพิ่ม "${data.track.title}" เข้าคลังแล้ว!`, 'success', 3000);
    if (!currentTrackId) playTrackById(data.track.id);
  } catch (err) {
    showBanner(err.message || 'เกิดข้อผิดพลาดในการดึงเพลง', 'error', 6000);
  } finally {
    if (triggerBtn) {
      triggerBtn.disabled = false;
      const spinner = triggerBtn.querySelector('.spinner');
      const label = triggerBtn.querySelector('.btn-label');
      if (spinner) spinner.classList.add('hidden');
      if (label) label.textContent = 'ดึงเป็น MP3 + ข้อมูลเพลง';
      else triggerBtn.textContent = 'ดึงเป็น MP3';
    }
  }
}

// Metadata Modal
function openMetadataModal(track) {
  selectedMetaTrack = track;
  const isOffline = offlineIds.has(track.id);
  metaModalBody.innerHTML = `
    ${track.thumbnail ? `<img class="meta-cover-preview" src="${escapeHtml(track.thumbnail)}" alt="" />` : ''}
    <div class="meta-grid">
      <div class="meta-label">ชื่อเพลง</div>
      <div class="meta-value">${escapeHtml(track.title)}</div>
      <div class="meta-label">ศิลปิน / ช่อง</div>
      <div class="meta-value">${escapeHtml(track.artist || '-')}</div>
      <div class="meta-label">อัลบั้ม</div>
      <div class="meta-value">${escapeHtml(track.album || '-')}</div>
      <div class="meta-label">ความยาว</div>
      <div class="meta-value">${track.duration ? formatTime(track.duration) : '-'}</div>
      <div class="meta-label">ขนาดไฟล์</div>
      <div class="meta-value">${formatSize(track.size)}</div>
      <div class="meta-label">วันที่อัปโหลด</div>
      <div class="meta-value">${escapeHtml(track.uploadDate || '-')}</div>
      <div class="meta-label">สถานะออฟไลน์</div>
      <div class="meta-value">${isOffline ? 'พร้อมเล่นออฟไลน์ในเครื่องแล้ว' : 'ยังไม่เก็บแคชออฟไลน์'}</div>
      ${
        track.sourceUrl
          ? `<div class="meta-label">ลิงก์ต้นทาง</div><div class="meta-value"><a href="${escapeHtml(track.sourceUrl)}" target="_blank" rel="noopener" style="color: var(--accent)">เปิดบน YouTube</a></div>`
          : ''
      }
      ${
        track.description
          ? `<div class="meta-label">รายละเอียด</div><div class="meta-value">${escapeHtml(track.description)}</div>`
          : ''
      }
    </div>
  `;
  downloadMetaMp3Btn.href = `/api/file/${encodeURIComponent(track.id)}`;
  metaModal.classList.remove('hidden');
}

closeMetaModalBtn.addEventListener('click', () => metaModal.classList.add('hidden'));
metaModal.addEventListener('click', (e) => {
  if (e.target === metaModal) metaModal.classList.add('hidden');
});

exportMetaJsonBtn.addEventListener('click', () => {
  if (!selectedMetaTrack) return;
  const blob = new Blob([JSON.stringify(selectedMetaTrack, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(selectedMetaTrack.title || 'song-metadata').replace(/[<>:"/\\|?*]+/g, '_')}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

saveAllOfflineBtn.addEventListener('click', async () => {
  const pending = tracks.filter((t) => !offlineIds.has(t.id));
  if (pending.length === 0) {
    showBanner('ดาวน์โหลดครบทุกเพลงในคลังแล้ว!', 'success', 3000);
    return;
  }
  saveAllOfflineBtn.disabled = true;
  showBanner(`กำลังดาวน์โหลดทั้งหมด ${pending.length} เพลงเก็บลงเครื่อง...`, 'info');
  let saved = 0;
  for (let i = 0; i < pending.length; i += 1) {
    const track = pending[i];
    showBanner(`กำลังดาวน์โหลด (${i + 1}/${pending.length}): ${track.title}`, 'info');
    const ok = await cacheTrackOffline(track, true);
    if (ok) saved += 1;
  }
  saveAllOfflineBtn.disabled = false;
  showBanner(`ดาวน์โหลดออฟไลน์สำเร็จ ${saved}/${pending.length} เพลงแล้ว!`, 'success', 4000);
});

clearAllOfflineBtn?.addEventListener('click', async () => {
  if (offlineIds.size === 0) {
    showBanner('ยังไม่มีไฟล์ออฟไลน์ในความจำเครื่อง', 'info', 2500);
    return;
  }
  const uid = getActiveUserId();
  const ids = Array.from(offlineIds);
  for (const id of ids) {
    await OfflineDB.removeOfflineTrack(uid, id).catch(() => {});
  }
  offlineIds.clear();
  renderTracks();
  showBanner(`ล้างไฟล์ออฟไลน์ออกทั้งหมด ${ids.length} เพลงแล้ว (คืนพื้นที่ความจำเรียบร้อย ลิสต์เพลงยังอยู่ครบ)`, 'success', 4000);
});

urlForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const url = ytUrlInput.value.trim();
  if (!url) return;
  downloadUrlBtn.disabled = true;
  try {
    const res = await fetch('/api/tracks/add-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'เพิ่มลิงก์ไม่สำเร็จ');
    if (!data.duplicate) {
      tracks.unshift(data.track);
      renderTracks();
      window.SocialApp?.onTracksUpdated(tracks);
    }
    ytUrlInput.value = '';
    showBanner(`เพิ่ม "${data.track.title}" เข้าคลังแล้ว — กดเล่นได้ทันทีไม่ต้องใช้คุกกี้!`, 'success', 3500);
    closeMobileSidebar();
    if (!currentTrackId) playTrackObject(data.track);
  } catch (err) {
    showBanner(err.message || 'เพิ่มลิงก์ไม่สำเร็จ', 'error', 4000);
  } finally {
    downloadUrlBtn.disabled = false;
  }
});

let suggestDebounce = null;
let autoSearchDebounce = null;
let activeSearchController = null;
let lastSearchedQuery = '';

function hideSuggestions() {
  searchSuggestions?.classList.add('hidden');
}

let lastSearchResults = [];

async function quickAddSearchResult(item, btn) {
  if (!item) return;
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'กำลังบันทึก...';
  }
  try {
    const res = await fetch('/api/tracks/quick-add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: item.url,
        title: item.title,
        artist: item.artist,
        duration: item.duration,
        thumbnail: item.thumbnail,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'บันทึกเพลงไม่สำเร็จ');

    if (!data.duplicate) {
      tracks.unshift(data.track);
      renderTracks();
      window.SocialApp?.onTracksUpdated(tracks);
    }

    if (btn) {
      btn.textContent = data.duplicate ? '✓ มีในคลังแล้ว' : '✓ บันทึกแล้ว';
      btn.classList.remove('btn-primary');
      btn.classList.add('btn-secondary');
    }
    showBanner(`บันทึก "${data.track.title}" แล้ว — เลือกเพลงอื่นต่อได้เลย!`, 'success', 2200);
  } catch (err) {
    if (btn) {
      btn.disabled = false;
      btn.textContent = '+ บันทึกเข้าคลัง';
    }
    showBanner(err.message || 'บันทึกเพลงไม่สำเร็จ', 'error', 3500);
  }
}

async function performYouTubeSearch(query, { silent = false } = {}) {
  const q = String(query || '').trim();
  if (!q || q.length < 2) return;
  if (!navigator.onLine) {
    if (!silent) showBanner('โหมดออฟไลน์ไม่สามารถค้นหาบน YouTube ได้', 'error', 3500);
    return;
  }

  if (activeSearchController) {
    activeSearchController.abort();
  }
  activeSearchController = new AbortController();
  lastSearchedQuery = q;

  searchBtn.disabled = true;
  searchBtn.textContent = 'กำลังค้นหา...';
  if (!silent) showBanner(`กำลังค้นหา "${q}" บน YouTube...`, 'info');

  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
      signal: activeSearchController.signal,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'ค้นหาไม่สำเร็จ');

    const results = data.results || [];
    lastSearchResults = results;
    if (results.length === 0) {
      if (!silent) showBanner('ไม่พบผลลัพธ์บน YouTube', 'error', 4000);
      searchResultsSection.classList.add('hidden');
      return;
    }

    const existingUrls = new Set(tracks.map((t) => t.sourceUrl).filter(Boolean));

    searchResultsGrid.innerHTML = results
      .map((item, idx) => {
        const alreadyAdded = existingUrls.has(item.url);
        return `
        <article class="search-card">
          <div class="search-thumb-wrap">
            <img src="${escapeHtml(item.thumbnail)}" alt="" loading="lazy" />
            ${item.duration ? `<span class="duration-badge">${formatTime(item.duration)}</span>` : ''}
          </div>
          <div class="search-card-body">
            <div class="search-card-title">${escapeHtml(item.title)}</div>
            <div class="search-card-artist">
              <span class="artist-link" data-search-artist="${escapeHtml(item.artist)}" title="คลิกเพื่อค้นหาเพลงทั้งหมดของวง/ศิลปินนี้">${escapeHtml(item.artist)}</span>
            </div>
            <button type="button" class="${alreadyAdded ? 'btn-secondary' : 'btn-primary'} result-download-btn" data-result-idx="${idx}" ${alreadyAdded ? 'disabled' : ''}>
              ${alreadyAdded ? '✓ มีในคลังแล้ว' : '+ บันทึกเข้าคลัง (ไว)'}
            </button>
          </div>
        </article>
      `;
      })
      .join('');

    searchResultsSection.classList.remove('hidden');
    if (!silent) statusBanner.classList.add('hidden');
  } catch (err) {
    if (err.name === 'AbortError') return;
    if (!silent) showBanner(err.message || 'ค้นหาไม่สำเร็จ', 'error', 5000);
  } finally {
    searchBtn.disabled = false;
    searchBtn.textContent = 'ค้นหา YouTube';
  }
}

ytSearchInput.addEventListener('input', () => {
  const q = ytSearchInput.value.trim();
  clearTimeout(suggestDebounce);
  clearTimeout(autoSearchDebounce);

  if (q.length < 2) {
    hideSuggestions();
    return;
  }

  // 1. Instant YouTube autocomplete suggestions (220ms)
  suggestDebounce = setTimeout(async () => {
    if (!navigator.onLine) return;
    try {
      const res = await fetch(`/api/suggest?q=${encodeURIComponent(q)}`);
      if (!res.ok) return;
      const data = await res.json();
      const list = Array.isArray(data.suggestions) ? data.suggestions : [];
      if (list.length === 0 || ytSearchInput.value.trim() !== q) {
        hideSuggestions();
        return;
      }
      searchSuggestions.innerHTML = list
        .map(
          (item) =>
            `<button type="button" class="suggest-item" data-suggest="${escapeHtml(item)}">🔍 ${escapeHtml(item)}</button>`
        )
        .join('');
      searchSuggestions.classList.remove('hidden');
    } catch {}
  }, 220);

  // 2. Automatic YouTube search after pausing typing (750ms)
  autoSearchDebounce = setTimeout(() => {
    if (q !== lastSearchedQuery) {
      performYouTubeSearch(q, { silent: true });
    }
  }, 750);
});

searchSuggestions?.addEventListener('click', (e) => {
  const item = e.target.closest('[data-suggest]');
  if (!item) return;
  const val = item.getAttribute('data-suggest');
  ytSearchInput.value = val;
  hideSuggestions();
  clearTimeout(autoSearchDebounce);
  performYouTubeSearch(val);
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('.search-wrap')) hideSuggestions();
});

searchForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  hideSuggestions();
  clearTimeout(autoSearchDebounce);
  await performYouTubeSearch(ytSearchInput.value.trim());
});

clearSearchBtn.addEventListener('click', () => {
  searchResultsSection.classList.add('hidden');
  searchResultsGrid.innerHTML = '';
});

searchResultsGrid.addEventListener('click', (e) => {
  const artistEl = e.target.closest('[data-search-artist]');
  if (artistEl) {
    const artist = artistEl.getAttribute('data-search-artist');
    if (artist) {
      ytSearchInput.value = artist;
      hideSuggestions();
      performYouTubeSearch(artist);
    }
    return;
  }

  const btn = e.target.closest('.result-download-btn');
  if (!btn) return;
  const idx = Number(btn.getAttribute('data-result-idx'));
  const item = lastSearchResults[idx];
  if (item) quickAddSearchResult(item, btn);
});

trackListEl.addEventListener('click', async (e) => {
  const addPlBtn = e.target.closest('[data-add-pl-id]');
  if (addPlBtn) {
    e.stopPropagation();
    const id = addPlBtn.getAttribute('data-add-pl-id');
    const track = tracks.find((t) => t.id === id);
    if (track) window.SocialApp?.openAddToPlaylist(track);
    return;
  }

  const shareBtn = e.target.closest('[data-share-id]');
  if (shareBtn) {
    e.stopPropagation();
    const id = shareBtn.getAttribute('data-share-id');
    window.SocialApp?.shareTrack(id);
    return;
  }

  const offlineBtn = e.target.closest('[data-offline-id]');
  if (offlineBtn) {
    e.stopPropagation();
    const id = offlineBtn.getAttribute('data-offline-id');
    const track = tracks.find((t) => t.id === id);
    if (!track) return;

    if (offlineIds.has(id)) {
      await OfflineDB.removeOfflineTrack(getActiveUserId(), id);
      offlineIds.delete(id);
      renderTracks();
      showBanner(`ลบแคชออฟไลน์ของ "${track.title}" แล้ว`, 'info', 2500);
    } else {
      await cacheTrackOffline(track);
    }
    return;
  }

  const metaBtn = e.target.closest('[data-meta-id]');
  if (metaBtn) {
    e.stopPropagation();
    const id = metaBtn.getAttribute('data-meta-id');
    const track = tracks.find((t) => t.id === id);
    if (track) openMetadataModal(track);
    return;
  }

  const deleteBtn = e.target.closest('[data-delete-id]');
  if (deleteBtn) {
    e.stopPropagation();
    const id = deleteBtn.getAttribute('data-delete-id');
    try {
      await fetch(`/api/tracks/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
      await OfflineDB.removeOfflineTrack(getActiveUserId(), id).catch(() => {});
      offlineIds.delete(id);

      if (currentTrackId === id) {
        audio.pause();
        audio.removeAttribute('src');
        currentTrackId = null;
        playerTitle.textContent = 'ยังไม่ได้เลือกเพลง';
        playerArtist.textContent = 'เลือกเพลงจากคลัง MP3 เพื่อเริ่มเล่น';
        playerCover.innerHTML = '<span class="cover-placeholder">♪</span>';
      }
      tracks = tracks.filter((t) => t.id !== id);
      renderTracks();
      showBanner('ลบเพลงออกจากคลังแล้ว', 'info', 2500);
    } catch {
      showBanner('ลบเพลงไม่สำเร็จ', 'error', 3000);
    }
    return;
  }

  if (e.target.closest('[data-stop-play="true"]')) return;

  const row = e.target.closest('.track-row');
  if (!row) return;
  const id = row.getAttribute('data-id');
  if (id === currentTrackId) {
    if (isPlaybackPaused()) resumePlayback();
    else pausePlayback();
  } else {
    playTrackById(id);
  }
});

mp3UploadInput.addEventListener('change', async () => {
  const files = Array.from(mp3UploadInput.files || []);
  if (files.length === 0) return;

  showBanner(`กำลังนำเข้าไฟล์ MP3 จำนวน ${files.length} ไฟล์...`, 'info');
  let uploadedCount = 0;

  for (const file of files) {
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await fetch('/api/upload', { method: 'POST', body: formData });
      const data = await res.json();
      if (res.ok && data.track) {
        tracks.unshift(data.track);
        uploadedCount += 1;
      }
    } catch {
      // Allow pure offline import directly into IndexedDB even if server is stopped
      const localTrack = {
        id: crypto.randomUUID(),
        title: file.name.replace(/\.mp3$/i, ''),
        artist: 'Local Offline MP3',
        album: 'Offline Import',
        duration: 0,
        size: file.size,
        filename: file.name,
        createdAt: new Date().toISOString(),
      };
      await OfflineDB.saveTrackOffline(getActiveUserId(), localTrack, file, null).catch(() => {});
      tracks.unshift(localTrack);
      offlineIds.add(localTrack.id);
      uploadedCount += 1;
    }
  }

  mp3UploadInput.value = '';
  renderTracks();
  if (uploadedCount > 0) {
    showBanner(`นำเข้าไฟล์ MP3 พร้อมเก็บออฟไลน์สำเร็จ ${uploadedCount} ไฟล์`, 'success', 3500);
  }
});

libraryFilterInput.addEventListener('input', renderTracks);
offlineOnlyToggle.addEventListener('change', renderTracks);

playPauseBtn.addEventListener('click', () => {
  if (window.SocialApp?.isInRoom()) {
    window.SocialApp.toggleRoomPlayPause();
    return;
  }
  if (!currentTrackId) {
    const list = getFilteredTracks();
    if (list.length > 0) playTrackById(list[0].id);
    return;
  }
  if (isPlaybackPaused()) resumePlayback();
  else pausePlayback();
  setTimeout(updatePlayIcons, 120);
});

prevBtn.addEventListener('click', playPrev);
nextBtn.addEventListener('click', () => {
  if (window.SocialApp?.isInRoom()) {
    window.SocialApp.roomNext();
    return;
  }
  playNext(false);
});

shuffleBtn.addEventListener('click', () => {
  isShuffle = !isShuffle;
  shuffleBtn.classList.toggle('active', isShuffle);
});

repeatBtn.addEventListener('click', () => {
  if (repeatMode === 'off') repeatMode = 'all';
  else if (repeatMode === 'all') repeatMode = 'one';
  else repeatMode = 'off';

  repeatBtn.classList.toggle('active', repeatMode !== 'off');
  repeatOneBadge.classList.toggle('hidden', repeatMode !== 'one');
});

audio.addEventListener('play', updatePlayIcons);
audio.addEventListener('pause', updatePlayIcons);
audio.addEventListener('ended', () => {
  if (window.SocialApp?.isInRoom()) {
    window.SocialApp.roomNext();
  } else {
    playNext(true);
  }
});

audio.addEventListener('loadedmetadata', () => {
  durationTimeEl.textContent = formatTime(audio.duration);
  if (carDurationTime) carDurationTime.textContent = formatTime(audio.duration);
  syncMediaSessionPosition();
});

// Battery-aware UI progress updates
audio.addEventListener('timeupdate', () => {
  if (document.hidden) return; // Zero DOM work when tab/screen is off
  const now = Date.now();
  const minInterval = batterySaver ? 2000 : 250;
  if (now - lastUiTick < minInterval) return;
  lastUiTick = now;

  if (!isSeeking && audio.duration) {
    seekBar.value = (audio.currentTime / audio.duration) * 100;
  }
  const formatted = formatTime(audio.currentTime);
  currentTimeEl.textContent = formatted;
  if (carCurrentTime) carCurrentTime.textContent = formatted;
  syncMediaSessionPosition();
});

seekBar.addEventListener('input', () => {
  isSeeking = true;
  const dur = getPlaybackDuration();
  if (dur > 0) {
    const targetTime = (Number(seekBar.value) / 100) * dur;
    currentTimeEl.textContent = formatTime(targetTime);
  }
});

seekBar.addEventListener('change', () => {
  const dur = getPlaybackDuration();
  if (dur > 0) {
    const pos = (Number(seekBar.value) / 100) * dur;
    seekPlayback(pos);
    if (window.SocialApp?.isInRoom()) {
      window.SocialApp.roomSeek(pos);
    }
  }
  isSeeking = false;
});

function syncVolumeUi() {
  const muted = audio.muted || audio.volume === 0;
  volIcon.classList.toggle('hidden', muted);
  muteIcon.classList.toggle('hidden', !muted);
  applyVolumeToEngines();
}

volumeBar.addEventListener('input', () => {
  const v = Number(volumeBar.value);
  audio.volume = v;
  audio.muted = v === 0;
  if (v > 0) lastVolume = v;
  syncVolumeUi();
});

muteBtn.addEventListener('click', () => {
  if (audio.muted || audio.volume === 0) {
    audio.muted = false;
    audio.volume = lastVolume || 0.85;
    volumeBar.value = audio.volume;
  } else {
    lastVolume = audio.volume;
    audio.muted = true;
    volumeBar.value = 0;
  }
  syncVolumeUi();
});

document.addEventListener('keydown', (e) => {
  if (!authScreen.classList.contains('hidden')) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  if (e.code === 'Space') {
    e.preventDefault();
    playPauseBtn.click();
  } else if (e.code === 'ArrowRight' && audio.duration) {
    audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
  } else if (e.code === 'ArrowLeft' && audio.duration) {
    audio.currentTime = Math.max(0, audio.currentTime - 5);
  }
});

initAuthAndLoad();
