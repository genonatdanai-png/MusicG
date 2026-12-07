const express = require('express');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const multer = require('multer');

let ffmpegPath = process.env.FFMPEG_PATH || '';
if (!ffmpegPath) {
  if (fs.existsSync('/usr/bin/ffmpeg')) {
    ffmpegPath = '/usr/bin/ffmpeg';
  } else {
    try {
      ffmpegPath = require('ffmpeg-static');
    } catch {
      ffmpegPath = 'ffmpeg';
    }
  }
}

const ytdlpExec = require('yt-dlp-exec');
const customYtdlpPath =
  process.env.YTDLP_PATH ||
  (fs.existsSync('/usr/local/bin/yt-dlp') ? '/usr/local/bin/yt-dlp' : '');
const ytdlp = customYtdlpPath ? ytdlpExec.create(customYtdlpPath) : ytdlpExec;

const app = express();
const PORT = process.env.PORT || 3456;
const HOST = process.env.HOST || '0.0.0.0';

const ROOT_DIR = __dirname;
const DOWNLOADS_DIR = process.env.DOWNLOADS_DIR || path.join(ROOT_DIR, 'downloads');
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT_DIR, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const PLAYLISTS_FILE = path.join(DATA_DIR, 'playlists.json');
const SHARES_FILE = path.join(DATA_DIR, 'shares.json');
const SECRET_FILE = path.join(DATA_DIR, '.session_secret');
const COOKIES_FILE = path.join(DATA_DIR, 'cookies.txt');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const COOKIE_NAME = 'ytmp3_session';

fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
fs.mkdirSync(DATA_DIR, { recursive: true });

function getYoutubeCookiesPath() {
  if (process.env.YOUTUBE_COOKIES && process.env.YOUTUBE_COOKIES.trim()) {
    try {
      const raw = process.env.YOUTUBE_COOKIES.trim();
      const content = raw.includes('# Netscape HTTP Cookie File') || raw.includes('\t')
        ? raw
        : Buffer.from(raw, 'base64').toString('utf8');
      fs.writeFileSync(COOKIES_FILE, content, 'utf8');
      return COOKIES_FILE;
    } catch {}
  }
  if (fs.existsSync(COOKIES_FILE)) {
    return COOKIES_FILE;
  }
  return '';
}

function formatYtError(err, fallbackMsg) {
  const detail = String(err?.stderr || err?.message || err || '');
  if (/Sign in to confirm|confirm you.?re not a bot|cookies/i.test(detail)) {
    return 'YouTube ต้องการยืนยันตัวตนบัญชีผู้ใช้ กรุณาตั้งค่า YOUTUBE_COOKIES (cookies.txt จากบัญชี YouTube ของคุณ) ใน Render Environment หรือวางไฟล์ data/cookies.txt ในเครื่อง';
  }
  return fallbackMsg;
}

function getSessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  try {
    if (fs.existsSync(SECRET_FILE)) {
      const saved = fs.readFileSync(SECRET_FILE, 'utf8').trim();
      if (saved) return saved;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SECRET_FILE, generated, 'utf8');
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SESSION_SECRET = getSessionSecret();

app.set('trust proxy', 1);
app.use(express.json({ limit: '5mb' }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

// Simple in-memory rate limiter for auth endpoints
const authRateMap = new Map();
function authRateLimit(req, res, next) {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxAttempts = 20;
  const record = authRateMap.get(ip) || { count: 0, resetAt: now + windowMs };
  if (now > record.resetAt) {
    record.count = 0;
    record.resetAt = now + windowMs;
  }
  record.count += 1;
  authRateMap.set(ip, record);
  if (record.count > maxAttempts) {
    return res.status(429).json({ error: 'ลองเข้าสู่ระบบบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่' });
  }
  next();
}

app.use(express.static(PUBLIC_DIR));

function getLanAddresses() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

function readJsonFile(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonFile(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function shortCode(prefix) {
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

// --- User & Auth Helpers ---
function loadUsers() {
  const data = readJsonFile(USERS_FILE, []);
  return Array.isArray(data) ? data : [];
}

function saveUsers(users) {
  writeJsonFile(USERS_FILE, users);
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPassword(password, salt, expectedHash) {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function signToken(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (payload.exp && Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const raw = req.headers.cookie || '';
  const map = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      map[key] = decodeURIComponent(val);
    }
  }
  return map;
}

function setAuthCookie(req, res, user) {
  const token = signToken({
    uid: user.id,
    username: user.username,
    exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
  });
  const maxAge = 30 * 24 * 60 * 60;
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isHttps ? '; Secure' : ''}`
  );
}

function clearAuthCookie(res) {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  );
}

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName || user.username,
    createdAt: user.createdAt,
  };
}

function getAuthenticatedUser(req) {
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  const payload = verifyToken(token);
  if (!payload || !payload.uid) return null;
  const users = loadUsers();
  return users.find((u) => u.id === payload.uid) || null;
}

function requireAuth(req, res, next) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return res.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อนใช้งาน' });
  }
  req.user = user;
  next();
}

// --- Per-User Storage Helpers (NEVER delete track list if MP3 file is missing!) ---
function getUserDirs(userId) {
  const safeId = path.basename(String(userId));
  const userDownloads = path.join(DOWNLOADS_DIR, safeId);
  const userCovers = path.join(userDownloads, 'covers');
  const libraryFile = path.join(DATA_DIR, `library-${safeId}.json`);
  fs.mkdirSync(userDownloads, { recursive: true });
  fs.mkdirSync(userCovers, { recursive: true });
  return { userDownloads, userCovers, libraryFile };
}

function loadUserLibrary(userId) {
  const { libraryFile } = getUserDirs(userId);
  const parsed = readJsonFile(libraryFile, []);
  return Array.isArray(parsed) ? parsed : [];
}

function saveUserLibrary(userId, tracks) {
  const { libraryFile } = getUserDirs(userId);
  writeJsonFile(libraryFile, tracks);
}

function getHydratedUserLibrary(userId) {
  const { userDownloads, userCovers } = getUserDirs(userId);
  const tracks = loadUserLibrary(userId);

  const knownFiles = new Set(tracks.map((t) => t.filename).filter(Boolean));
  const diskFiles = fs
    .readdirSync(userDownloads)
    .filter((f) => f.toLowerCase().endsWith('.mp3'));

  let changed = false;
  for (const file of diskFiles) {
    if (!knownFiles.has(file)) {
      const stat = fs.statSync(path.join(userDownloads, file));
      tracks.unshift({
        id: crypto.randomUUID(),
        ownerId: userId,
        title: path.basename(file, '.mp3'),
        artist: 'Local MP3',
        album: 'My Library',
        duration: 0,
        uploadDate: '',
        description: '',
        thumbnail: '',
        remoteThumbnail: '',
        coverFile: '',
        sourceUrl: '',
        filename: file,
        size: stat.size,
        createdAt: stat.mtime.toISOString(),
      });
      changed = true;
    }
  }

  if (changed) {
    saveUserLibrary(userId, tracks);
  }

  return tracks.map((t) => {
    const fileExists = Boolean(
      t.filename && fs.existsSync(path.join(userDownloads, path.basename(t.filename)))
    );
    const coverExists = Boolean(
      t.coverFile && fs.existsSync(path.join(userCovers, path.basename(t.coverFile)))
    );
    return {
      ...t,
      ownerId: t.ownerId || userId,
      hasFile: fileExists,
      thumbnail: coverExists
        ? `/api/cover/${encodeURIComponent(userId)}/${encodeURIComponent(t.coverFile)}`
        : t.remoteThumbnail || t.thumbnail || '',
    };
  });
}

async function downloadCoverLocally(url, baseName, coversDir) {
  if (!url) return '';
  try {
    const res = await fetch(url);
    if (!res.ok) return '';
    const contentType = res.headers.get('content-type') || '';
    const ext = contentType.includes('png')
      ? '.png'
      : contentType.includes('webp')
      ? '.webp'
      : '.jpg';
    const coverFilename = `${baseName}${ext}`;
    const coverPath = path.join(coversDir, coverFilename);
    const arrayBuffer = await res.arrayBuffer();
    fs.writeFileSync(coverPath, Buffer.from(arrayBuffer));
    return coverFilename;
  } catch {
    return '';
  }
}

function sanitizeYtInput(raw) {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return '';
  if (/^https?:\/\//i.test(cleaned)) {
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
      return parsed.href;
    } catch {
      return '';
    }
  }
  // Strip leading dashes to prevent yt-dlp flag injection
  const safeQuery = cleaned.replace(/^-+/, '').trim();
  return safeQuery ? `ytsearch1:${safeQuery}` : '';
}

async function downloadTrackAudioToUser(userId, sourceUrl, existingTrack = null) {
  const { userDownloads, userCovers } = getUserDirs(userId);
  const target = sanitizeYtInput(sourceUrl);
  if (!target) {
    throw new Error('ลิงก์หรือคำค้นหาไม่ถูกต้อง');
  }
  const id = existingTrack?.id || crypto.randomUUID();
  const baseName = `${Date.now()}-${id.slice(0, 8)}`;
  const outputTemplate = path.join(userDownloads, `${baseName}.%(ext)s`);
  const finalMp3Path = path.join(userDownloads, `${baseName}.mp3`);

  let video = null;
  const hasKnownMeta = Boolean(
    existingTrack && existingTrack.title && /^https?:\/\//i.test(target)
  );
  const cookiesPath = getYoutubeCookiesPath();
  const cookieOpt = cookiesPath ? { cookies: cookiesPath } : {};

  if (!hasKnownMeta) {
    const info = await ytdlp(target, {
      dumpSingleJson: true,
      noPlaylist: true,
      noWarnings: true,
      skipDownload: true,
      ...cookieOpt,
    });
    video = Array.isArray(info?.entries) ? info.entries[0] : info;
    if (!video || !video.webpage_url) {
      throw new Error('ไม่พบวิดีโอบน YouTube');
    }
  }

  const downloadUrl = video?.webpage_url || target;

  await ytdlp(downloadUrl, {
    format: 'bestaudio[ext=m4a]/bestaudio/best',
    extractAudio: true,
    audioFormat: 'mp3',
    audioQuality: '5',
    addMetadata: true,
    noPlaylist: true,
    noWarnings: true,
    ffmpegLocation: ffmpegPath,
    output: outputTemplate,
    ...cookieOpt,
  });

  if (!fs.existsSync(finalMp3Path)) {
    throw new Error('แปลงไฟล์เป็น MP3 ไม่สำเร็จ');
  }

  const remoteThumb =
    existingTrack?.remoteThumbnail ||
    existingTrack?.thumbnail ||
    video?.thumbnail ||
    (video?.id ? `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg` : '');
  const coverFile = await downloadCoverLocally(remoteThumb, baseName, userCovers);

  const rawDate = String(video?.upload_date || '');
  const formattedDate =
    rawDate.length === 8
      ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`
      : existingTrack?.uploadDate || '';

  const stat = fs.statSync(finalMp3Path);
  return {
    id,
    ownerId: userId,
    title: existingTrack?.title || video?.track || video?.title || 'Untitled Track',
    artist: existingTrack?.artist || video?.artist || video?.uploader || video?.channel || 'YouTube',
    album: existingTrack?.album || video?.album || video?.channel || 'YouTube Audio',
    duration: Number(video?.duration) || existingTrack?.duration || 0,
    uploadDate: formattedDate,
    description: existingTrack?.description || String(video?.description || '').slice(0, 400),
    thumbnail: coverFile
      ? `/api/cover/${encodeURIComponent(userId)}/${encodeURIComponent(coverFile)}`
      : remoteThumb,
    remoteThumbnail: remoteThumb,
    coverFile,
    sourceUrl: downloadUrl,
    filename: `${baseName}.mp3`,
    size: stat.size,
    hasFile: true,
    createdAt: existingTrack?.createdAt || new Date().toISOString(),
  };
}

// --- Playlists & Shares Storage ---
function loadPlaylists() {
  const data = readJsonFile(PLAYLISTS_FILE, []);
  return Array.isArray(data) ? data : [];
}

function savePlaylists(playlists) {
  writeJsonFile(PLAYLISTS_FILE, playlists);
}

function loadShares() {
  const data = readJsonFile(SHARES_FILE, []);
  return Array.isArray(data) ? data : [];
}

function saveShares(shares) {
  writeJsonFile(SHARES_FILE, shares);
}

function enrichPlaylist(pl) {
  const users = loadUsers();
  const owner = users.find((u) => u.id === pl.ownerId);
  const ownerTracks = getHydratedUserLibrary(pl.ownerId);
  const trackMap = new Map(ownerTracks.map((t) => [t.id, t]));

  // Keep full track snapshots even if removed from library or missing MP3
  const resolvedTracks = (pl.tracks || []).map((item) => {
    const live = trackMap.get(item.id);
    if (live) return live;
    return {
      ...item,
      ownerId: item.ownerId || pl.ownerId,
      hasFile: false,
    };
  });

  return {
    ...pl,
    ownerUsername: owner?.username || pl.ownerUsername || 'user',
    ownerDisplayName: owner?.displayName || owner?.username || pl.ownerDisplayName || 'User',
    tracks: resolvedTracks,
    trackCount: resolvedTracks.length,
  };
}

// --- Group Listening Rooms (In-Memory + SSE) ---
const rooms = new Map();

function getRoomState(room) {
  const now = Date.now();
  let effectivePos = room.position || 0;
  if (room.isPlaying && room.updatedAt) {
    effectivePos += (now - room.updatedAt) / 1000;
  }
  return {
    code: room.code,
    name: room.name,
    hostId: room.hostId,
    hostName: room.hostName,
    queue: room.queue,
    currentIndex: room.currentIndex,
    currentTrack: room.queue[room.currentIndex] || null,
    isPlaying: room.isPlaying,
    position: Math.max(0, effectivePos),
    updatedAt: now,
    members: Array.from(room.members.values()).map((m) => ({
      id: m.id,
      username: m.username,
      displayName: m.displayName,
    })),
    messages: room.messages.slice(-30),
  };
}

function broadcastRoom(room, eventName = 'state') {
  const payload = `event: ${eventName}\ndata: ${JSON.stringify(getRoomState(room))}\n\n`;
  for (const res of room.clients) {
    try {
      res.write(payload);
    } catch {}
  }
}

const uploadStorage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const { userDownloads } = getUserDirs(req.user.id);
    cb(null, userDownloads);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.mp3';
    const safeName = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage: uploadStorage,
  fileFilter: (_req, file, cb) => {
    const isMp3 =
      file.mimetype === 'audio/mpeg' ||
      file.mimetype === 'audio/mp3' ||
      file.originalname.toLowerCase().endsWith('.mp3');
    cb(null, isMp3);
  },
  limits: { fileSize: 100 * 1024 * 1024 },
});

// --- Public Endpoints ---
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, ffmpeg: Boolean(ffmpegPath) });
});

app.get('/api/network', (_req, res) => {
  const ips = getLanAddresses();
  res.json({
    port: PORT,
    localUrl: `http://localhost:${PORT}`,
    lanUrls: ips.map((ip) => `http://${ip}:${PORT}`),
  });
});

function canAccessOwnerAsset(requesterId, ownerId, identifier) {
  if (!ownerId || ownerId === requesterId) return true;

  // Allow if track is in a public playlist
  const playlists = loadPlaylists();
  for (const pl of playlists) {
    if (pl.isPublic && pl.ownerId === ownerId) {
      if (
        (pl.tracks || []).some(
          (t) => t.id === identifier || t.filename === identifier || t.coverFile === identifier
        )
      ) {
        return true;
      }
    }
  }

  // Allow if track is explicitly shared
  const shares = loadShares();
  if (
    shares.some(
      (s) =>
        s.ownerId === ownerId &&
        (s.track?.id === identifier || s.track?.filename === identifier || s.track?.coverFile === identifier)
    )
  ) {
    return true;
  }

  // Allow if track is in an active Group Room that requester is a member of
  for (const room of rooms.values()) {
    if (room.members.has(requesterId)) {
      if (
        (room.queue || []).some(
          (t) =>
            (t.ownerId === ownerId) &&
            (t.id === identifier || t.filename === identifier || t.coverFile === identifier)
        )
      ) {
        return true;
      }
    }
  }

  return false;
}

// --- Auth Endpoints ---
app.post('/api/auth/register', authRateLimit, (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase();
  const displayName = String(req.body?.displayName || '').trim();
  const password = String(req.body?.password || '');

  if (!/^[a-z0-9_-]{3,24}$/.test(username)) {
    return res.status(400).json({
      error: 'ชื่อผู้ใช้ (ID) ต้องเป็นตัวอักษรภาษาอังกฤษหรือตัวเลข 3–24 ตัว (a-z, 0-9, _, -)',
    });
  }
  if (password.length < 4) {
    return res.status(400).json({ error: 'รหัสผ่านต้องมีอย่างน้อย 4 ตัวอักษร' });
  }

  const users = loadUsers();
  if (users.some((u) => u.username === username)) {
    return res.status(409).json({ error: 'ชื่อผู้ใช้ (ID) นี้มีคนใช้แล้ว กรุณาเลือกชื่ออื่น' });
  }

  const { salt, hash } = hashPassword(password);
  const newUser = {
    id: crypto.randomUUID(),
    username,
    displayName: displayName || username,
    salt,
    passwordHash: hash,
    createdAt: new Date().toISOString(),
  };

  users.push(newUser);
  saveUsers(users);
  getUserDirs(newUser.id);
  setAuthCookie(req, res, newUser);

  res.status(201).json({ user: publicUser(newUser) });
});

app.post('/api/auth/login', authRateLimit, (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!username || !password) {
    return res.status(400).json({ error: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน' });
  }

  const users = loadUsers();
  const user = users.find((u) => u.username === username);
  if (!user || !verifyPassword(password, user.salt, user.passwordHash)) {
    return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
  }

  setAuthCookie(req, res, user);
  res.json({ user: publicUser(user) });
});

app.post('/api/auth/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

app.get('/api/auth/me', (req, res) => {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  res.json({ user: publicUser(user) });
});

// --- Library & Track Endpoints ---
app.get('/api/tracks', requireAuth, (req, res) => {
  const tracks = getHydratedUserLibrary(req.user.id);
  res.json({ tracks });
});

// Restore/sync user's track list & playlists from client backup if needed
app.post('/api/sync/restore', requireAuth, (req, res) => {
  const incomingTracks = Array.isArray(req.body?.tracks) ? req.body.tracks : [];
  const incomingPlaylists = Array.isArray(req.body?.playlists) ? req.body.playlists : [];

  const existingTracks = loadUserLibrary(req.user.id);
  const trackMap = new Map(existingTracks.map((t) => [t.id, t]));
  let addedTracks = 0;

  for (const t of incomingTracks) {
    if (t && t.id && t.title && !trackMap.has(t.id)) {
      trackMap.set(t.id, {
        ...t,
        ownerId: req.user.id,
      });
      addedTracks += 1;
    }
  }
  saveUserLibrary(req.user.id, Array.from(trackMap.values()));

  const allPlaylists = loadPlaylists();
  const plMap = new Map(allPlaylists.map((p) => [p.id, p]));
  let addedPlaylists = 0;

  for (const p of incomingPlaylists) {
    if (p && p.id && p.name && !plMap.has(p.id)) {
      plMap.set(p.id, {
        ...p,
        ownerId: req.user.id,
        ownerUsername: req.user.username,
        ownerDisplayName: req.user.displayName || req.user.username,
      });
      addedPlaylists += 1;
    }
  }
  savePlaylists(Array.from(plMap.values()));

  res.json({
    ok: true,
    addedTracks,
    addedPlaylists,
    tracks: getHydratedUserLibrary(req.user.id),
  });
});

app.get('/api/suggest', requireAuth, async (req, res) => {
  const query = String(req.query.q || '').trim();
  if (!query || query.length < 2) {
    return res.json({ suggestions: [] });
  }
  try {
    const url = `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(query)}`;
    const r = await fetch(url);
    if (!r.ok) return res.json({ suggestions: [] });
    const data = await r.json();
    const list = Array.isArray(data?.[1]) ? data[1].slice(0, 7) : [];
    res.json({ suggestions: list });
  } catch {
    res.json({ suggestions: [] });
  }
});

app.get('/api/search', requireAuth, async (req, res) => {
  const query = String(req.query.q || '').trim().replace(/^-+/, '').trim();
  if (!query) {
    return res.status(400).json({ error: 'กรุณาใส่คำค้นหา' });
  }

  try {
    const output = await ytdlp(`ytsearch10:${query}`, {
      dumpSingleJson: true,
      flatPlaylist: true,
      noWarnings: true,
      skipDownload: true,
    });

    const entries = Array.isArray(output?.entries) ? output.entries : [];
    const results = entries
      .filter((item) => item && item.id)
      .map((item) => {
        const bestThumb =
          (Array.isArray(item.thumbnails) && item.thumbnails.length > 0
            ? item.thumbnails[item.thumbnails.length - 1].url
            : '') || `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`;

        return {
          videoId: item.id,
          title: item.title || 'Untitled',
          artist: item.uploader || item.channel || 'YouTube',
          duration: Number(item.duration) || 0,
          thumbnail: bestThumb,
          url:
            item.url && item.url.startsWith('http')
              ? item.url
              : `https://www.youtube.com/watch?v=${item.id}`,
        };
      });

    res.json({ results });
  } catch (err) {
    console.error('Search error:', err);
    res.status(500).json({
      error: 'ค้นหาเพลงจาก YouTube ไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ตหรือคำค้นหา',
      detail: err?.stderr || err?.message || String(err),
    });
  }
});

// Instant non-blocking add from search result (saves in < 10ms!)
app.post('/api/tracks/quick-add', requireAuth, (req, res) => {
  const sourceUrl = sanitizeYtInput(req.body?.url || req.body?.sourceUrl || '');
  const title = String(req.body?.title || '').trim();
  if (!sourceUrl || !title) {
    return res.status(400).json({ error: 'ข้อมูลเพลงไม่ครบ' });
  }

  const tracks = loadUserLibrary(req.user.id);
  const existing = tracks.find((t) => t.sourceUrl && t.sourceUrl === sourceUrl);
  if (existing) {
    return res.json({ track: existing, duplicate: true });
  }

  const remoteThumb = String(req.body?.thumbnail || '').trim();
  const track = {
    id: crypto.randomUUID(),
    ownerId: req.user.id,
    title,
    artist: String(req.body?.artist || 'YouTube').trim(),
    album: String(req.body?.album || req.body?.artist || 'YouTube Audio').trim(),
    duration: Number(req.body?.duration) || 0,
    uploadDate: '',
    description: '',
    thumbnail: remoteThumb,
    remoteThumbnail: remoteThumb,
    coverFile: '',
    sourceUrl,
    filename: '',
    size: 0,
    hasFile: false,
    createdAt: new Date().toISOString(),
  };

  tracks.unshift(track);
  saveUserLibrary(req.user.id, tracks);
  res.status(201).json({ track });
});

// Cookie-free YouTube URL quick-add via official YouTube oEmbed API
app.post('/api/tracks/add-url', requireAuth, async (req, res) => {
  const rawUrl = sanitizeYtInput(req.body?.url || '');
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
    return res.status(400).json({ error: 'กรุณาวางลิงก์ YouTube ที่ถูกต้อง' });
  }

  const tracks = loadUserLibrary(req.user.id);
  const existing = tracks.find((t) => t.sourceUrl && t.sourceUrl === rawUrl);
  if (existing) {
    return res.json({ track: existing, duplicate: true });
  }

  let title = 'YouTube Track';
  let artist = 'YouTube';
  let thumbnail = '';

  try {
    const oembedRes = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(rawUrl)}&format=json`
    );
    if (oembedRes.ok) {
      const meta = await oembedRes.json();
      title = meta.title || title;
      artist = meta.author_name || artist;
      thumbnail = meta.thumbnail_url || '';
    }
  } catch {}

  const track = {
    id: crypto.randomUUID(),
    ownerId: req.user.id,
    title,
    artist,
    album: artist,
    duration: 0,
    uploadDate: '',
    description: '',
    thumbnail,
    remoteThumbnail: thumbnail,
    coverFile: '',
    sourceUrl: rawUrl,
    filename: '',
    size: 0,
    hasFile: false,
    createdAt: new Date().toISOString(),
  };

  tracks.unshift(track);
  saveUserLibrary(req.user.id, tracks);
  res.status(201).json({ track });
});

app.post('/api/download', requireAuth, async (req, res) => {
  const rawInput = String(req.body?.url || '').trim();
  if (!rawInput) {
    return res.status(400).json({ error: 'กรุณาวางลิงก์ YouTube' });
  }

  try {
    const track = await downloadTrackAudioToUser(req.user.id, rawInput);
    const tracks = loadUserLibrary(req.user.id);
    tracks.unshift(track);
    saveUserLibrary(req.user.id, tracks);
    res.json({ track });
  } catch (err) {
    console.error('Download error:', err);
    res.status(500).json({
      error: formatYtError(err, 'ดึงเพลงจาก YouTube ไม่สำเร็จ กรุณาลองลิงก์อื่นหรือตรวจสอบอินเทอร์เน็ต'),
      detail: err?.stderr || err?.message || String(err),
    });
  }
});

// Re-download an existing track from its saved sourceUrl (for new devices / cleared server disk)
app.post('/api/tracks/:id/redownload', requireAuth, async (req, res) => {
  const tracks = loadUserLibrary(req.user.id);
  const idx = tracks.findIndex((t) => t.id === req.params.id);
  let targetTrack = idx >= 0 ? tracks[idx] : null;

  // Also allow re-downloading a shared/playlist track passed in body
  if (!targetTrack && req.body?.sourceUrl) {
    targetTrack = {
      id: req.params.id,
      title: req.body.title || 'Shared Track',
      artist: req.body.artist || 'YouTube',
      album: req.body.album || 'Shared',
      duration: Number(req.body.duration) || 0,
      sourceUrl: req.body.sourceUrl,
    };
  }

  if (!targetTrack || !targetTrack.sourceUrl) {
    return res.status(404).json({ error: 'ไม่พบลิงก์ YouTube ต้นทางสำหรับดาวน์โหลดใหม่' });
  }

  try {
    const updated = await downloadTrackAudioToUser(
      req.user.id,
      targetTrack.sourceUrl,
      targetTrack
    );

    if (idx >= 0) {
      tracks[idx] = updated;
      saveUserLibrary(req.user.id, tracks);
    }

    res.json({ track: updated });
  } catch (err) {
    console.error('Redownload error:', err);
    res.status(500).json({
      error: formatYtError(err, 'ดาวน์โหลดเพลงใหม่จาก YouTube ไม่สำเร็จ'),
      detail: err?.stderr || err?.message || String(err),
    });
  }
});

app.post('/api/upload', requireAuth, upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'กรุณาเลือกไฟล์ .mp3' });
  }

  const originalTitle = Buffer.from(req.file.originalname, 'latin1')
    .toString('utf8')
    .replace(/\.mp3$/i, '');

  const track = {
    id: crypto.randomUUID(),
    ownerId: req.user.id,
    title: originalTitle || 'Uploaded MP3',
    artist: 'Local MP3',
    album: 'My Library',
    duration: 0,
    uploadDate: '',
    description: '',
    thumbnail: '',
    remoteThumbnail: '',
    coverFile: '',
    sourceUrl: '',
    filename: req.file.filename,
    size: req.file.size,
    hasFile: true,
    createdAt: new Date().toISOString(),
  };

  const tracks = loadUserLibrary(req.user.id);
  tracks.unshift(track);
  saveUserLibrary(req.user.id, tracks);

  res.json({ track });
});

app.get('/api/cover/:userId/:filename', requireAuth, (req, res) => {
  const ownerId = String(req.params.userId);
  const safeFile = path.basename(req.params.filename);
  if (!canAccessOwnerAsset(req.user.id, ownerId, safeFile)) {
    return res.status(403).end();
  }
  const { userCovers } = getUserDirs(ownerId);
  const filePath = path.join(userCovers, safeFile);
  if (!fs.existsSync(filePath)) {
    return res.status(404).end();
  }
  res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
  res.sendFile(filePath);
});

app.get('/api/cover/:filename', requireAuth, (req, res) => {
  const { userCovers } = getUserDirs(req.user.id);
  const safeFile = path.basename(req.params.filename);
  const filePath = path.join(userCovers, safeFile);
  if (!fs.existsSync(filePath)) {
    return res.status(404).end();
  }
  res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
  res.sendFile(filePath);
});

function streamMp3File(req, res, filePath) {
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'ไม่พบไฟล์ MP3 บนเซิร์ฟเวอร์ (กดดาวน์โหลดใหม่ได้)' });
  }

  const stat = fs.statSync(filePath);
  const total = stat.size;
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const rawEnd = parts[1] ? parseInt(parts[1], 10) : total - 1;
    const end = Math.min(rawEnd, total - 1);

    if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || start >= total || end < start) {
      res.writeHead(416, { 'Content-Range': `bytes */${total}` });
      return res.end();
    }

    const chunkSize = end - start + 1;

    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': 'audio/mpeg',
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': total,
      'Content-Type': 'audio/mpeg',
      'Accept-Ranges': 'bytes',
    });
    fs.createReadStream(filePath).pipe(res);
  }
}

app.get('/api/stream/:filename', requireAuth, (req, res) => {
  const ownerId = req.query.owner ? String(req.query.owner) : req.user.id;
  const safeFile = path.basename(req.params.filename);
  if (!canAccessOwnerAsset(req.user.id, ownerId, safeFile)) {
    return res.status(403).json({ error: 'ไม่มีสิทธิ์เข้าถึงไฟล์นี้' });
  }
  const { userDownloads } = getUserDirs(ownerId);
  streamMp3File(req, res, path.join(userDownloads, safeFile));
});

app.get('/api/file/:id', requireAuth, (req, res) => {
  const ownerId = req.query.owner ? String(req.query.owner) : req.user.id;
  if (!canAccessOwnerAsset(req.user.id, ownerId, req.params.id)) {
    return res.status(403).json({ error: 'ไม่มีสิทธิ์ดาวน์โหลดไฟล์นี้' });
  }
  const { userDownloads } = getUserDirs(ownerId);
  const tracks = getHydratedUserLibrary(ownerId);
  const track = tracks.find((t) => t.id === req.params.id);
  if (!track || !track.filename) {
    return res.status(404).json({ error: 'ไม่พบเพลง' });
  }

  const filePath = path.join(userDownloads, path.basename(track.filename));
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'ยังไม่มีไฟล์ MP3 บนเซิร์ฟเวอร์ กรุณากดโหลดใหม่ก่อน' });
  }

  const safeDownloadName = `${track.title.replace(/[<>:"/\\|?*]+/g, '_')}.mp3`;
  res.download(filePath, safeDownloadName);
});

app.delete('/api/tracks/:id', requireAuth, (req, res) => {
  const { userDownloads, userCovers } = getUserDirs(req.user.id);
  const tracks = loadUserLibrary(req.user.id);
  const index = tracks.findIndex((t) => t.id === req.params.id);
  if (index === -1) {
    return res.status(404).json({ error: 'ไม่พบเพลงในคลัง' });
  }

  const [removed] = tracks.splice(index, 1);
  saveUserLibrary(req.user.id, tracks);

  if (removed.filename) {
    const filePath = path.join(userDownloads, path.basename(removed.filename));
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch {}
    }
  }

  if (removed.coverFile) {
    const coverPath = path.join(userCovers, path.basename(removed.coverFile));
    if (fs.existsSync(coverPath)) {
      try {
        fs.unlinkSync(coverPath);
      } catch {}
    }
  }

  res.json({ ok: true, id: removed.id });
});

// --- Playlist Endpoints ---
app.get('/api/playlists', requireAuth, (req, res) => {
  const all = loadPlaylists();
  const mine = all.filter((p) => p.ownerId === req.user.id).map(enrichPlaylist);
  res.json({ playlists: mine });
});

app.get('/api/playlists/public', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const all = loadPlaylists().filter((p) => p.isPublic);
  const enriched = all.map(enrichPlaylist).filter((p) => {
    if (!q) return true;
    return (
      (p.name || '').toLowerCase().includes(q) ||
      (p.ownerUsername || '').toLowerCase().includes(q) ||
      (p.ownerDisplayName || '').toLowerCase().includes(q) ||
      (p.shareCode || '').toLowerCase().includes(q)
    );
  });
  res.json({ playlists: enriched });
});

app.get('/api/playlists/code/:code', requireAuth, (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const all = loadPlaylists();
  const pl = all.find(
    (p) => (p.shareCode || '').toUpperCase() === code && (p.isPublic || p.ownerId === req.user.id)
  );
  if (!pl) {
    return res.status(404).json({ error: 'ไม่พบลิสต์เพลงรหัสนี้ หรือลิสต์ถูกตั้งเป็นส่วนตัว' });
  }
  res.json({ playlist: enrichPlaylist(pl) });
});

app.post('/api/playlists', requireAuth, (req, res) => {
  const name = String(req.body?.name || '').trim();
  const isPublic = Boolean(req.body?.isPublic);
  if (!name) {
    return res.status(400).json({ error: 'กรุณาตั้งชื่อลิสต์เพลง' });
  }

  const all = loadPlaylists();
  const pl = {
    id: crypto.randomUUID(),
    shareCode: shortCode('PL'),
    name,
    isPublic,
    ownerId: req.user.id,
    ownerUsername: req.user.username,
    ownerDisplayName: req.user.displayName || req.user.username,
    tracks: [],
    createdAt: new Date().toISOString(),
  };

  all.unshift(pl);
  savePlaylists(all);
  res.status(201).json({ playlist: enrichPlaylist(pl) });
});

app.patch('/api/playlists/:id', requireAuth, (req, res) => {
  const all = loadPlaylists();
  const pl = all.find((p) => p.id === req.params.id && p.ownerId === req.user.id);
  if (!pl) return res.status(404).json({ error: 'ไม่พบลิสต์เพลง' });

  if (typeof req.body?.name === 'string' && req.body.name.trim()) {
    pl.name = req.body.name.trim();
  }
  if (typeof req.body?.isPublic === 'boolean') {
    pl.isPublic = req.body.isPublic;
  }
  savePlaylists(all);
  res.json({ playlist: enrichPlaylist(pl) });
});

app.post('/api/playlists/:id/tracks', requireAuth, (req, res) => {
  const all = loadPlaylists();
  const pl = all.find((p) => p.id === req.params.id && p.ownerId === req.user.id);
  if (!pl) return res.status(404).json({ error: 'ไม่พบลิสต์เพลง' });

  const trackId = String(req.body?.trackId || '');
  const userTracks = getHydratedUserLibrary(req.user.id);
  const track = userTracks.find((t) => t.id === trackId) || req.body?.track;
  if (!track || !track.id) {
    return res.status(400).json({ error: 'ไม่พบข้อมูลเพลงที่จะเพิ่ม' });
  }

  pl.tracks = Array.isArray(pl.tracks) ? pl.tracks : [];
  if (!pl.tracks.some((t) => t.id === track.id)) {
    pl.tracks.push({
      id: track.id,
      ownerId: track.ownerId || req.user.id,
      title: track.title,
      artist: track.artist || 'YouTube',
      album: track.album || '',
      duration: Number(track.duration) || 0,
      thumbnail: track.remoteThumbnail || track.thumbnail || '',
      remoteThumbnail: track.remoteThumbnail || track.thumbnail || '',
      sourceUrl: track.sourceUrl || '',
      filename: track.filename || '',
      size: Number(track.size) || 0,
    });
    savePlaylists(all);
  }

  res.json({ playlist: enrichPlaylist(pl) });
});

app.delete('/api/playlists/:id/tracks/:trackId', requireAuth, (req, res) => {
  const all = loadPlaylists();
  const pl = all.find((p) => p.id === req.params.id && p.ownerId === req.user.id);
  if (!pl) return res.status(404).json({ error: 'ไม่พบลิสต์เพลง' });

  pl.tracks = (pl.tracks || []).filter((t) => t.id !== req.params.trackId);
  savePlaylists(all);
  res.json({ playlist: enrichPlaylist(pl) });
});

// Clone someone's public playlist into my own playlists + track list
app.post('/api/playlists/:id/clone', requireAuth, (req, res) => {
  const all = loadPlaylists();
  const source = all.find((p) => p.id === req.params.id && (p.isPublic || p.ownerId === req.user.id));
  if (!source) return res.status(404).json({ error: 'ไม่พบลิสต์เพลงต้นทาง' });

  const enrichedSource = enrichPlaylist(source);
  const myTracks = loadUserLibrary(req.user.id);
  const myTrackIds = new Set(myTracks.map((t) => t.id));

  const clonedTracks = [];
  for (const t of enrichedSource.tracks) {
    const copyId = myTrackIds.has(t.id) ? t.id : crypto.randomUUID();
    const trackCopy = {
      id: copyId,
      ownerId: req.user.id,
      title: t.title,
      artist: t.artist,
      album: t.album,
      duration: t.duration,
      thumbnail: t.remoteThumbnail || t.thumbnail || '',
      remoteThumbnail: t.remoteThumbnail || t.thumbnail || '',
      coverFile: '',
      sourceUrl: t.sourceUrl || '',
      filename: '',
      size: t.size || 0,
      createdAt: new Date().toISOString(),
    };
    if (!myTrackIds.has(copyId)) {
      myTracks.unshift(trackCopy);
      myTrackIds.add(copyId);
    }
    clonedTracks.push(trackCopy);
  }
  saveUserLibrary(req.user.id, myTracks);

  const clonedPl = {
    id: crypto.randomUUID(),
    shareCode: shortCode('PL'),
    name: `${source.name} (คัดลอก)`,
    isPublic: false,
    ownerId: req.user.id,
    ownerUsername: req.user.username,
    ownerDisplayName: req.user.displayName || req.user.username,
    tracks: clonedTracks,
    createdAt: new Date().toISOString(),
  };

  all.unshift(clonedPl);
  savePlaylists(all);
  res.status(201).json({ playlist: enrichPlaylist(clonedPl) });
});

app.delete('/api/playlists/:id', requireAuth, (req, res) => {
  const all = loadPlaylists();
  const idx = all.findIndex((p) => p.id === req.params.id && p.ownerId === req.user.id);
  if (idx === -1) return res.status(404).json({ error: 'ไม่พบลิสต์เพลง' });
  all.splice(idx, 1);
  savePlaylists(all);
  res.json({ ok: true });
});

// --- Share Single Track Endpoints ---
app.post('/api/share/track', requireAuth, (req, res) => {
  const trackId = String(req.body?.trackId || '');
  const tracks = getHydratedUserLibrary(req.user.id);
  const track = tracks.find((t) => t.id === trackId);
  if (!track) return res.status(404).json({ error: 'ไม่พบเพลงที่จะแชร์' });

  const shares = loadShares();
  let existing = shares.find((s) => s.track.id === track.id && s.ownerId === req.user.id);
  if (!existing) {
    existing = {
      code: shortCode('TR'),
      ownerId: req.user.id,
      ownerDisplayName: req.user.displayName || req.user.username,
      track: {
        id: track.id,
        ownerId: req.user.id,
        title: track.title,
        artist: track.artist,
        album: track.album,
        duration: track.duration,
        thumbnail: track.remoteThumbnail || track.thumbnail || '',
        remoteThumbnail: track.remoteThumbnail || track.thumbnail || '',
        sourceUrl: track.sourceUrl || '',
        filename: track.filename || '',
        size: track.size || 0,
      },
      createdAt: new Date().toISOString(),
    };
    shares.unshift(existing);
    saveShares(shares);
  }
  res.json({ share: existing });
});

app.get('/api/share/track/:code', requireAuth, (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const shares = loadShares();
  const share = shares.find((s) => s.code.toUpperCase() === code);
  if (!share) return res.status(404).json({ error: 'ไม่พบเพลงที่แชร์รหัสนี้' });
  res.json({ share });
});

app.post('/api/share/track/:code/import', requireAuth, (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const shares = loadShares();
  const share = shares.find((s) => s.code.toUpperCase() === code);
  if (!share) return res.status(404).json({ error: 'ไม่พบเพลงที่แชร์รหัสนี้' });

  const myTracks = loadUserLibrary(req.user.id);
  const newTrack = {
    ...share.track,
    id: crypto.randomUUID(),
    ownerId: req.user.id,
    coverFile: '',
    filename: '',
    createdAt: new Date().toISOString(),
  };
  myTracks.unshift(newTrack);
  saveUserLibrary(req.user.id, myTracks);
  res.status(201).json({ track: { ...newTrack, hasFile: false } });
});

// --- Group Listening Rooms (Watch Party / Listen Together) ---
app.post('/api/rooms', requireAuth, (req, res) => {
  const name = String(req.body?.name || '').trim() || `ห้องฟังเพลงของ ${req.user.displayName || req.user.username}`;
  const code = shortCode('RM');

  const initialQueue = Array.isArray(req.body?.tracks) ? req.body.tracks : [];
  const room = {
    code,
    name,
    hostId: req.user.id,
    hostName: req.user.displayName || req.user.username,
    queue: initialQueue,
    currentIndex: 0,
    isPlaying: false,
    position: 0,
    updatedAt: Date.now(),
    members: new Map(),
    clients: new Set(),
    messages: [
      {
        id: crypto.randomUUID(),
        sender: 'ระบบ',
        text: `${req.user.displayName || req.user.username} สร้างห้อง "${name}" แล้ว`,
        time: new Date().toISOString(),
      },
    ],
  };

  rooms.set(code, room);
  res.status(201).json({ room: getRoomState(room) });
});

app.get('/api/rooms/:code', requireAuth, (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const room = rooms.get(code);
  if (!room) return res.status(404).json({ error: 'ไม่พบห้องฟังเพลงรหัสนี้ (อาจปิดไปแล้ว)' });
  res.json({ room: getRoomState(room) });
});

app.get('/api/rooms/:code/events', requireAuth, (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const room = rooms.get(code);
  if (!room) return res.status(404).end();

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });

  room.clients.add(res);
  room.members.set(req.user.id, publicUser(req.user));
  broadcastRoom(room, 'state');

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {}
  }, 20000);

  req.on('close', () => {
    clearInterval(keepAlive);
    room.clients.delete(res);
    room.members.delete(req.user.id);
    if (room.clients.size === 0 && room.members.size === 0) {
      // Keep room alive for 10 mins in case everyone reconnects
      setTimeout(() => {
        const r = rooms.get(code);
        if (r && r.clients.size === 0) rooms.delete(code);
      }, 10 * 60 * 1000);
    } else {
      broadcastRoom(room, 'state');
    }
  });
});

app.post('/api/rooms/:code/action', requireAuth, (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const room = rooms.get(code);
  if (!room) return res.status(404).json({ error: 'ไม่พบห้องฟังเพลง' });

  const action = String(req.body?.action || '');
  const now = Date.now();

  if (action === 'add_track' && req.body?.track) {
    const t = req.body.track;
    room.queue.push({
      id: t.id || crypto.randomUUID(),
      ownerId: t.ownerId || req.user.id,
      title: t.title || 'Untitled',
      artist: t.artist || 'YouTube',
      duration: Number(t.duration) || 0,
      thumbnail: t.remoteThumbnail || t.thumbnail || '',
      sourceUrl: t.sourceUrl || '',
      filename: t.filename || '',
      addedBy: req.user.displayName || req.user.username,
    });
    if (room.queue.length === 1) {
      room.currentIndex = 0;
    }
  } else if (action === 'play') {
    if (typeof req.body?.index === 'number' && room.queue[req.body.index]) {
      room.currentIndex = req.body.index;
      room.position = Number(req.body?.position) || 0;
    } else if (typeof req.body?.position === 'number') {
      room.position = req.body.position;
    }
    room.isPlaying = true;
    room.updatedAt = now;
  } else if (action === 'pause') {
    if (room.isPlaying) {
      room.position += (now - room.updatedAt) / 1000;
    }
    if (typeof req.body?.position === 'number') {
      room.position = req.body.position;
    }
    room.isPlaying = false;
    room.updatedAt = now;
  } else if (action === 'seek') {
    room.position = Math.max(0, Number(req.body?.position) || 0);
    room.updatedAt = now;
  } else if (action === 'next') {
    if (room.queue.length > 0) {
      room.currentIndex = (room.currentIndex + 1) % room.queue.length;
      room.position = 0;
      room.isPlaying = true;
      room.updatedAt = now;
    }
  } else if (action === 'chat') {
    const text = String(req.body?.text || '').trim().slice(0, 200);
    if (text) {
      room.messages.push({
        id: crypto.randomUUID(),
        sender: req.user.displayName || req.user.username,
        text,
        time: new Date().toISOString(),
      });
      if (room.messages.length > 50) room.messages.shift();
    }
  }

  broadcastRoom(room, 'state');
  res.json({ room: getRoomState(room) });
});

app.listen(PORT, HOST, () => {
  const lanIps = getLanAddresses();
  console.log(`YT-MP3 Player running at:`);
  console.log(`  Windows / Local : http://localhost:${PORT}`);
  if (lanIps.length > 0) {
    for (const ip of lanIps) {
      console.log(`  iOS / Android   : http://${ip}:${PORT}`);
    }
  }
});
