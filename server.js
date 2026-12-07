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

const ROOT_DIR = __dirname;
const DOWNLOADS_DIR = process.env.DOWNLOADS_DIR || path.join(ROOT_DIR, 'downloads');
const COVERS_DIR = path.join(DOWNLOADS_DIR, 'covers');
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT_DIR, 'data');
const LIBRARY_FILE = path.join(DATA_DIR, 'library.json');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
fs.mkdirSync(COVERS_DIR, { recursive: true });
fs.mkdirSync(DATA_DIR, { recursive: true });

app.use(express.json());
app.use(express.static(PUBLIC_DIR));

function loadLibrary() {
  try {
    if (!fs.existsSync(LIBRARY_FILE)) {
      return [];
    }
    const raw = fs.readFileSync(LIBRARY_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLibrary(tracks) {
  fs.writeFileSync(LIBRARY_FILE, JSON.stringify(tracks, null, 2), 'utf8');
}

function syncLibraryWithDisk() {
  const tracks = loadLibrary().filter((t) => {
    if (!t || !t.filename) return false;
    return fs.existsSync(path.join(DOWNLOADS_DIR, t.filename));
  });

  const knownFiles = new Set(tracks.map((t) => t.filename));
  const diskFiles = fs.readdirSync(DOWNLOADS_DIR).filter((f) => f.toLowerCase().endsWith('.mp3'));

  let changed = false;
  for (const file of diskFiles) {
    if (!knownFiles.has(file)) {
      const stat = fs.statSync(path.join(DOWNLOADS_DIR, file));
      tracks.unshift({
        id: crypto.randomUUID(),
        title: path.basename(file, '.mp3'),
        artist: 'Local MP3',
        album: 'My Library',
        duration: 0,
        uploadDate: '',
        description: '',
        thumbnail: '',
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
    saveLibrary(tracks);
  }
  return tracks;
}

async function downloadCoverLocally(url, baseName) {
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
    const coverPath = path.join(COVERS_DIR, coverFilename);
    const arrayBuffer = await res.arrayBuffer();
    fs.writeFileSync(coverPath, Buffer.from(arrayBuffer));
    return coverFilename;
  } catch {
    return '';
  }
}

const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, DOWNLOADS_DIR),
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

app.get('/api/tracks', (_req, res) => {
  const tracks = syncLibraryWithDisk();
  res.json({ tracks });
});

app.get('/api/search', async (req, res) => {
  const query = String(req.query.q || '').trim();
  if (!query) {
    return res.status(400).json({ error: 'กรุณาใส่คำค้นหา' });
  }

  try {
    const output = await ytdlp(`ytsearch6:${query}`, {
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

app.post('/api/download', async (req, res) => {
  const rawInput = String(req.body?.url || '').trim();
  if (!rawInput) {
    return res.status(400).json({ error: 'กรุณาวางลิงก์ YouTube' });
  }

  const target = /^https?:\/\//i.test(rawInput) ? rawInput : `ytsearch1:${rawInput}`;
  const id = crypto.randomUUID();
  const baseName = `${Date.now()}-${id.slice(0, 8)}`;
  const outputTemplate = path.join(DOWNLOADS_DIR, `${baseName}.%(ext)s`);
  const finalMp3Path = path.join(DOWNLOADS_DIR, `${baseName}.mp3`);

  try {
    const info = await ytdlp(target, {
      dumpSingleJson: true,
      noPlaylist: true,
      noWarnings: true,
      skipDownload: true,
    });

    const video = Array.isArray(info?.entries) ? info.entries[0] : info;
    if (!video || !video.webpage_url) {
      return res.status(404).json({ error: 'ไม่พบวิดีโอบน YouTube' });
    }

    // Download audio as MP3 with embedded ID3 metadata (title, artist, album, etc.)
    await ytdlp(video.webpage_url, {
      extractAudio: true,
      audioFormat: 'mp3',
      audioQuality: '0',
      addMetadata: true,
      embedThumbnail: true,
      noPlaylist: true,
      noWarnings: true,
      ffmpegLocation: ffmpegPath,
      output: outputTemplate,
    });

    if (!fs.existsSync(finalMp3Path)) {
      return res.status(500).json({ error: 'แปลงไฟล์เป็น MP3 ไม่สำเร็จ' });
    }

    const remoteThumb =
      video.thumbnail ||
      (video.id ? `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg` : '');

    // Save cover locally so artwork displays 100% offline
    const coverFile = await downloadCoverLocally(remoteThumb, baseName);

    const rawDate = String(video.upload_date || '');
    const formattedDate =
      rawDate.length === 8
        ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`
        : '';

    const stat = fs.statSync(finalMp3Path);
    const track = {
      id,
      title: video.track || video.title || 'Untitled Track',
      artist: video.artist || video.uploader || video.channel || 'YouTube',
      album: video.album || video.channel || 'YouTube Audio',
      duration: Number(video.duration) || 0,
      uploadDate: formattedDate,
      description: String(video.description || '').slice(0, 400),
      thumbnail: coverFile ? `/api/cover/${encodeURIComponent(coverFile)}` : remoteThumb,
      coverFile,
      sourceUrl: video.webpage_url,
      filename: `${baseName}.mp3`,
      size: stat.size,
      createdAt: new Date().toISOString(),
    };

    const tracks = syncLibraryWithDisk();
    tracks.unshift(track);
    saveLibrary(tracks);

    res.json({ track });
  } catch (err) {
    console.error('Download error:', err);
    if (fs.existsSync(finalMp3Path)) {
      try {
        fs.unlinkSync(finalMp3Path);
      } catch {}
    }
    res.status(500).json({
      error: 'ดึงเพลงจาก YouTube ไม่สำเร็จ กรุณาลองลิงก์อื่นหรือตรวจสอบอินเทอร์เน็ต',
      detail: err?.stderr || err?.message || String(err),
    });
  }
});

app.post('/api/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'กรุณาเลือกไฟล์ .mp3' });
  }

  const originalTitle = Buffer.from(req.file.originalname, 'latin1')
    .toString('utf8')
    .replace(/\.mp3$/i, '');

  const track = {
    id: crypto.randomUUID(),
    title: originalTitle || 'Uploaded MP3',
    artist: 'Local MP3',
    album: 'My Library',
    duration: 0,
    uploadDate: '',
    description: '',
    thumbnail: '',
    coverFile: '',
    sourceUrl: '',
    filename: req.file.filename,
    size: req.file.size,
    createdAt: new Date().toISOString(),
  };

  const tracks = syncLibraryWithDisk();
  tracks.unshift(track);
  saveLibrary(tracks);

  res.json({ track });
});

app.get('/api/cover/:filename', (req, res) => {
  const safeFile = path.basename(req.params.filename);
  const filePath = path.join(COVERS_DIR, safeFile);
  if (!fs.existsSync(filePath)) {
    return res.status(404).end();
  }
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.sendFile(filePath);
});

app.get('/api/stream/:filename', (req, res) => {
  const safeFile = path.basename(req.params.filename);
  const filePath = path.join(DOWNLOADS_DIR, safeFile);

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'ไม่พบไฟล์ MP3' });
  }

  const stat = fs.statSync(filePath);
  const total = stat.size;
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : total - 1;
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
});

app.get('/api/file/:id', (req, res) => {
  const tracks = syncLibraryWithDisk();
  const track = tracks.find((t) => t.id === req.params.id);
  if (!track) {
    return res.status(404).json({ error: 'ไม่พบเพลง' });
  }

  const filePath = path.join(DOWNLOADS_DIR, path.basename(track.filename));
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'ไม่พบไฟล์ MP3' });
  }

  const safeDownloadName = `${track.title.replace(/[<>:"/\\|?*]+/g, '_')}.mp3`;
  res.download(filePath, safeDownloadName);
});

app.get('/api/metadata/:id', (req, res) => {
  const tracks = syncLibraryWithDisk();
  const track = tracks.find((t) => t.id === req.params.id);
  if (!track) {
    return res.status(404).json({ error: 'ไม่พบข้อมูลเพลง' });
  }
  res.json({ track });
});

app.delete('/api/tracks/:id', (req, res) => {
  const tracks = syncLibraryWithDisk();
  const index = tracks.findIndex((t) => t.id === req.params.id);
  if (index === -1) {
    return res.status(404).json({ error: 'ไม่พบเพลงในคลัง' });
  }

  const [removed] = tracks.splice(index, 1);
  saveLibrary(tracks);

  const filePath = path.join(DOWNLOADS_DIR, path.basename(removed.filename));
  if (fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch {}
  }

  if (removed.coverFile) {
    const coverPath = path.join(COVERS_DIR, path.basename(removed.coverFile));
    if (fs.existsSync(coverPath)) {
      try {
        fs.unlinkSync(coverPath);
      } catch {}
    }
  }

  res.json({ ok: true, id: removed.id });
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
