const DB_NAME = 'HNYScrapbookDB';
const DB_VERSION = 1;
const STORE_DRAFTS = 'drafts';
const STORE_PHOTOS = 'photos';

let dbPromise = null;
const blobUrlCache = new Map();
const storedPhotoNames = new Set();

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
        db.createObjectStore(STORE_DRAFTS, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_PHOTOS)) {
        db.createObjectStore(STORE_PHOTOS, { keyPath: 'filename' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

export async function initStorage() {
  try {
    const db = await openDB();
    // Pre-warm object URLs for all stored blobs so rendering is synchronous & snappy
    const tx = db.transaction(STORE_PHOTOS, 'readonly');
    const store = tx.objectStore(STORE_PHOTOS);
    const items = await new Promise((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    for (const item of items) {
      if (item?.filename && item?.blob) {
        storedPhotoNames.add(item.filename);
        if (!blobUrlCache.has(item.filename)) {
          blobUrlCache.set(item.filename, URL.createObjectURL(item.blob));
        }
      }
    }
  } catch {
    // IndexedDB may be restricted in some private modes; fail silently
  }
}

export async function loadDraftConfig() {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_DRAFTS, 'readonly');
    const store = tx.objectStore(STORE_DRAFTS);
    const record = await new Promise((resolve, reject) => {
      const req = store.get('currentConfig');
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    return record?.data || null;
  } catch {
    return null;
  }
}

export async function saveDraftConfig(config) {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_DRAFTS, 'readwrite');
    const store = tx.objectStore(STORE_DRAFTS);
    store.put({
      key: 'currentConfig',
      data: structuredClone(config),
      updatedAt: Date.now(),
    });
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore persistence error in restricted environments
  }
}

export async function savePhotoBlob(file) {
  const filename = sanitizeFilename(file.name || `photo-${Date.now()}.jpg`);
  const blob = file instanceof Blob ? file : new Blob([file]);

  if (blobUrlCache.has(filename)) {
    URL.revokeObjectURL(blobUrlCache.get(filename));
  }
  const objectUrl = URL.createObjectURL(blob);
  blobUrlCache.set(filename, objectUrl);
  storedPhotoNames.add(filename);

  try {
    const db = await openDB();
    const tx = db.transaction(STORE_PHOTOS, 'readwrite');
    const store = tx.objectStore(STORE_PHOTOS);
    store.put({
      filename,
      blob,
      type: blob.type || 'image/jpeg',
      updatedAt: Date.now(),
    });
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Keep in-memory blobUrlCache working even if IDB fails
  }

  return { filename, objectUrl };
}

export function resolvePhotoUrl(src) {
  if (!src) return '';
  if (blobUrlCache.has(src)) {
    return blobUrlCache.get(src);
  }
  if (
    src.startsWith('http://') ||
    src.startsWith('https://') ||
    src.startsWith('data:') ||
    src.startsWith('blob:') ||
    src.startsWith('assets/') ||
    src.startsWith('./assets/')
  ) {
    return src;
  }
  return `assets/photos/${encodeURIComponent(src)}`;
}

export function getUploadedPhotoNames() {
  return Array.from(storedPhotoNames);
}

export async function clearAllDrafts() {
  for (const url of blobUrlCache.values()) {
    URL.revokeObjectURL(url);
  }
  blobUrlCache.clear();
  storedPhotoNames.clear();

  try {
    const db = await openDB();
    const tx = db.transaction([STORE_DRAFTS, STORE_PHOTOS], 'readwrite');
    tx.objectStore(STORE_DRAFTS).clear();
    tx.objectStore(STORE_PHOTOS).clear();
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

function sanitizeFilename(name) {
  return name.replace(/[\\/:*?"<>|]+/g, '_').trim();
}
