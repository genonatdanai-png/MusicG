const OfflineDB = (() => {
  const DB_NAME = 'yt_mp3_offline_db';
  const DB_VERSION = 2;
  const STORE_TRACKS = 'tracks';

  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_TRACKS)) {
          db.createObjectStore(STORE_TRACKS, { keyPath: 'storageKey' });
        } else {
          db.deleteObjectStore(STORE_TRACKS);
          db.createObjectStore(STORE_TRACKS, { keyPath: 'storageKey' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function makeKey(userId, trackId) {
    return `${userId || 'guest'}:${trackId}`;
  }

  async function saveTrackOffline(userId, track, audioBlob, coverBlob = null) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_TRACKS, 'readwrite');
      tx.objectStore(STORE_TRACKS).put({
        storageKey: makeKey(userId, track.id),
        userId: userId || 'guest',
        id: track.id,
        metadata: {
          ...track,
          savedOfflineAt: new Date().toISOString(),
        },
        audioBlob,
        coverBlob,
      });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getOfflineTrack(userId, trackId) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_TRACKS, 'readonly');
      const req = tx.objectStore(STORE_TRACKS).get(makeKey(userId, trackId));
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function getAllOfflineMetadata(userId) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_TRACKS, 'readonly');
      const req = tx.objectStore(STORE_TRACKS).getAll();
      req.onsuccess = () => {
        const items = Array.isArray(req.result) ? req.result : [];
        const uid = userId || 'guest';
        resolve(items.filter((i) => i.userId === uid).map((item) => item.metadata));
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function getOfflineIds(userId) {
    const meta = await getAllOfflineMetadata(userId);
    return new Set(meta.map((m) => m.id));
  }

  async function removeOfflineTrack(userId, trackId) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_TRACKS, 'readwrite');
      tx.objectStore(STORE_TRACKS).delete(makeKey(userId, trackId));
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  return {
    saveTrackOffline,
    getOfflineTrack,
    getAllOfflineMetadata,
    getOfflineIds,
    removeOfflineTrack,
  };
})();
