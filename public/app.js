const audio = document.getElementById('audioPlayer');
const urlForm = document.getElementById('urlForm');
const ytUrlInput = document.getElementById('ytUrlInput');
const downloadUrlBtn = document.getElementById('downloadUrlBtn');
const searchForm = document.getElementById('searchForm');
const ytSearchInput = document.getElementById('ytSearchInput');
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
const mp3UploadInput = document.getElementById('mp3UploadInput');
const trackCountEl = document.getElementById('trackCount');
const offlineCountEl = document.getElementById('offlineCount');
const totalSizeEl = document.getElementById('totalSize');

const networkPill = document.getElementById('networkPill');
const batteryInfoPill = document.getElementById('batteryInfoPill');
const osBadge = document.getElementById('osBadge');
const installAppBtn = document.getElementById('installAppBtn');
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
    audio.pause();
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
  fetchTracks();
});

window.addEventListener('offline', () => {
  updateNetworkPill(false);
  showBanner('ไม่มีการเชื่อมต่ออินเทอร์เน็ต — สลับไปเล่นเพลงที่เก็บออฟไลน์ไว้ได้ทันที', 'info', 4000);
  fetchTracks();
});

updateNetworkPill(navigator.onLine);

// Offline Caching Helper
async function cacheTrackOffline(track, silent = false) {
  try {
    const audioRes = await fetch(`/api/stream/${encodeURIComponent(track.filename)}`);
    if (!audioRes.ok) throw new Error('โหลดไฟล์ MP3 ไม่สำเร็จ');
    const audioBlob = await audioRes.blob();

    let coverBlob = null;
    if (track.thumbnail) {
      try {
        const coverRes = await fetch(track.thumbnail);
        if (coverRes.ok) coverBlob = await coverRes.blob();
      } catch {}
    }

    await OfflineDB.saveTrackOffline(track, audioBlob, coverBlob);
    offlineIds.add(track.id);
    renderTracks();
    if (!silent) {
      showBanner(`บันทึก "${track.title}" + ข้อมูลเพลง ไว้ฟังออฟไลน์เรียบร้อย`, 'success', 3000);
    }
    return true;
  } catch (err) {
    if (!silent) {
      showBanner(err.message || 'เก็บออฟไลน์ไม่สำเร็จ', 'error', 4000);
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
              ${isOffline ? '<span class="offline-badge">ออฟไลน์</span>' : ''}
            </div>
            <div class="track-sub">${escapeHtml(track.artist)}${track.album ? ` • ${escapeHtml(track.album)}` : ''} • ${formatSize(track.size)}</div>
          </div>
          <div class="track-duration">${track.duration ? formatTime(track.duration) : '--:--'}</div>
          <div class="track-actions">
            <button type="button" class="action-btn ${isOffline ? 'saved' : ''}" data-offline-id="${escapeHtml(track.id)}" title="${isOffline ? 'เก็บออฟไลน์แล้ว (คลิกเพื่อลบแคชออฟไลน์)' : 'เก็บไว้ฟังออฟไลน์'}" data-stop-play="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" />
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
  try {
    offlineIds = await OfflineDB.getOfflineIds();
  } catch {
    offlineIds = new Set();
  }

  try {
    const res = await fetch('/api/tracks');
    if (!res.ok) throw new Error('Server offline');
    const data = await res.json();
    const serverTracks = Array.isArray(data.tracks) ? data.tracks : [];
    const offlineTracks = await OfflineDB.getAllOfflineMetadata().catch(() => []);

    // Merge server tracks + any offline-only tracks
    const map = new Map();
    for (const t of serverTracks) map.set(t.id, t);
    for (const t of offlineTracks) {
      if (!map.has(t.id)) map.set(t.id, t);
    }
    tracks = Array.from(map.values());
    updateNetworkPill(navigator.onLine);
  } catch {
    // Fallback to 100% IndexedDB offline library when server/network is unreachable
    tracks = await OfflineDB.getAllOfflineMetadata().catch(() => []);
    updateNetworkPill(false);
  }

  renderTracks();
}

function updateMediaSession(track, coverUrl) {
  if (!('mediaSession' in navigator) || !track) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title || 'MP3 Track',
      artist: track.artist || 'Unknown Artist',
      album: track.album || 'YT-MP3 Player',
      artwork: coverUrl ? [{ src: coverUrl, sizes: '512x512', type: 'image/jpeg' }] : [],
    });
    navigator.mediaSession.setActionHandler('play', () => audio.play().catch(() => {}));
    navigator.mediaSession.setActionHandler('pause', () => audio.pause());
    navigator.mediaSession.setActionHandler('previoustrack', playPrev);
    navigator.mediaSession.setActionHandler('nexttrack', () => playNext(false));
  } catch {}
}

function updatePlayIcons() {
  if (audio.paused) {
    playIcon.classList.remove('hidden');
    pauseIcon.classList.add('hidden');
  } else {
    playIcon.classList.add('hidden');
    pauseIcon.classList.remove('hidden');
  }
  renderTracks();
}

async function playTrackById(id) {
  const track = tracks.find((t) => t.id === id);
  if (!track) return;

  currentTrackId = track.id;

  if (currentObjectUrl) {
    URL.revokeObjectURL(currentObjectUrl);
    currentObjectUrl = null;
  }
  if (currentCoverObjectUrl) {
    URL.revokeObjectURL(currentCoverObjectUrl);
    currentCoverObjectUrl = null;
  }

  let audioSrc = `/api/stream/${encodeURIComponent(track.filename)}`;
  let coverSrc = track.thumbnail || '';

  // Prefer IndexedDB offline blob (zero network / works completely offline / saves battery)
  try {
    const cached = await OfflineDB.getOfflineTrack(track.id);
    if (cached && cached.audioBlob) {
      currentObjectUrl = URL.createObjectURL(cached.audioBlob);
      audioSrc = currentObjectUrl;
      if (cached.coverBlob) {
        currentCoverObjectUrl = URL.createObjectURL(cached.coverBlob);
        coverSrc = currentCoverObjectUrl;
      }
    }
  } catch {}

  audio.src = audioSrc;
  audio.play().catch(() => {
    showBanner('ไม่สามารถเล่นเพลงนี้ได้ในโหมดออฟไลน์ กรุณากดเก็บออฟไลน์ก่อนขณะออนไลน์', 'error', 4500);
  });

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

    // Auto-save to IndexedDB for instant offline playback
    await cacheTrackOffline(data.track, true);
    showBanner(`เพิ่ม "${data.track.title}" พร้อมข้อมูลเพลง และเก็บออฟไลน์เรียบร้อย!`, 'success', 4500);
    playTrackById(data.track.id);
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
    showBanner('เพลงทั้งหมดในคลังพร้อมเล่นออฟไลน์แล้ว!', 'success', 3000);
    return;
  }
  saveAllOfflineBtn.disabled = true;
  showBanner(`กำลังเก็บเพลงและข้อมูลเพลงลงเครื่อง ${pending.length} เพลง...`, 'info');
  let saved = 0;
  for (const track of pending) {
    const ok = await cacheTrackOffline(track, true);
    if (ok) saved += 1;
  }
  saveAllOfflineBtn.disabled = false;
  showBanner(`เก็บออฟไลน์สำเร็จ ${saved}/${pending.length} เพลงแล้ว!`, 'success', 4000);
});

urlForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const url = ytUrlInput.value.trim();
  if (!url) return;
  await downloadFromYouTube(url, downloadUrlBtn);
  ytUrlInput.value = '';
});

searchForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = ytSearchInput.value.trim();
  if (!q) return;
  if (!navigator.onLine) {
    showBanner('โหมดออฟไลน์ไม่สามารถค้นหาบน YouTube ได้', 'error', 3500);
    return;
  }

  searchBtn.disabled = true;
  searchBtn.textContent = 'กำลังค้นหา...';
  showBanner(`กำลังค้นหา "${q}" บน YouTube...`, 'info');

  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'ค้นหาไม่สำเร็จ');

    const results = data.results || [];
    if (results.length === 0) {
      showBanner('ไม่พบผลลัพธ์บน YouTube', 'error', 4000);
      searchResultsSection.classList.add('hidden');
      return;
    }

    searchResultsGrid.innerHTML = results
      .map(
        (item) => `
        <article class="search-card">
          <div class="search-thumb-wrap">
            <img src="${escapeHtml(item.thumbnail)}" alt="" loading="lazy" />
            ${item.duration ? `<span class="duration-badge">${formatTime(item.duration)}</span>` : ''}
          </div>
          <div class="search-card-body">
            <div class="search-card-title">${escapeHtml(item.title)}</div>
            <div class="search-card-artist">${escapeHtml(item.artist)}</div>
            <button type="button" class="btn-primary result-download-btn" data-url="${escapeHtml(item.url)}">
              ดึงเป็น MP3 + ออฟไลน์
            </button>
          </div>
        </article>
      `
      )
      .join('');

    searchResultsSection.classList.remove('hidden');
    statusBanner.classList.add('hidden');
  } catch (err) {
    showBanner(err.message || 'ค้นหาไม่สำเร็จ', 'error', 5000);
  } finally {
    searchBtn.disabled = false;
    searchBtn.textContent = 'ค้นหา YouTube';
  }
});

clearSearchBtn.addEventListener('click', () => {
  searchResultsSection.classList.add('hidden');
  searchResultsGrid.innerHTML = '';
});

searchResultsGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('.result-download-btn');
  if (!btn) return;
  const url = btn.getAttribute('data-url');
  if (url) downloadFromYouTube(url, btn);
});

trackListEl.addEventListener('click', async (e) => {
  const offlineBtn = e.target.closest('[data-offline-id]');
  if (offlineBtn) {
    e.stopPropagation();
    const id = offlineBtn.getAttribute('data-offline-id');
    const track = tracks.find((t) => t.id === id);
    if (!track) return;

    if (offlineIds.has(id)) {
      await OfflineDB.removeOfflineTrack(id);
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
      await OfflineDB.removeOfflineTrack(id).catch(() => {});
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
    if (audio.paused) audio.play().catch(() => {});
    else audio.pause();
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
        await OfflineDB.saveTrackOffline(data.track, file, null).catch(() => {});
        offlineIds.add(data.track.id);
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
      await OfflineDB.saveTrackOffline(localTrack, file, null).catch(() => {});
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
  if (!currentTrackId) {
    const list = getFilteredTracks();
    if (list.length > 0) playTrackById(list[0].id);
    return;
  }
  if (audio.paused) audio.play().catch(() => {});
  else audio.pause();
});

prevBtn.addEventListener('click', playPrev);
nextBtn.addEventListener('click', () => playNext(false));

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
audio.addEventListener('ended', () => playNext(true));

audio.addEventListener('loadedmetadata', () => {
  durationTimeEl.textContent = formatTime(audio.duration);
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
  currentTimeEl.textContent = formatTime(audio.currentTime);
});

seekBar.addEventListener('input', () => {
  isSeeking = true;
  if (audio.duration) {
    const targetTime = (Number(seekBar.value) / 100) * audio.duration;
    currentTimeEl.textContent = formatTime(targetTime);
  }
});

seekBar.addEventListener('change', () => {
  if (audio.duration) {
    audio.currentTime = (Number(seekBar.value) / 100) * audio.duration;
  }
  isSeeking = false;
});

function syncVolumeUi() {
  const muted = audio.muted || audio.volume === 0;
  volIcon.classList.toggle('hidden', muted);
  muteIcon.classList.toggle('hidden', !muted);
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

fetchTracks();
