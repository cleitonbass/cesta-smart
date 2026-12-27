const DB_NAME = 'CestaSmartDB';
const DB_VERSION = 1;
const STORE_NAME = 'app_state';
const RECORD_KEY = 'primary_state';
const LS_FALLBACK_KEY = 'cestasmart_state_v1';

export function getDefaultState() {
  return {
    schemaVersion: 1,
    updatedAt: Date.now(),
    storeName: '',
    budget: 0,
    listItems: [],
    cartItems: [],
    history: [],
    nfceReceipts: [],
    preferences: {
      theme: 'light', // 'light' | 'dark' | 'system'
      accentColor: '#059669',
      highContrast: false,
      activeSubTab: 'cart', // 'list' | 'cart'
      sortBy: 'recent',
    },
  };
}

function mergeWithDefaults(raw) {
  const defaults = getDefaultState();
  if (!raw || typeof raw !== 'object') return defaults;
  return {
    ...defaults,
    ...raw,
    listItems: Array.isArray(raw.listItems) ? raw.listItems : [],
    cartItems: Array.isArray(raw.cartItems) ? raw.cartItems : [],
    history: Array.isArray(raw.history) ? raw.history : [],
    nfceReceipts: Array.isArray(raw.nfceReceipts) ? raw.nfceReceipts : [],
    preferences: {
      ...defaults.preferences,
      ...(raw.preferences || {}),
    },
  };
}

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readFromIDB() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(RECORD_KEY);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function writeToIDB(state) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(state, RECORD_KEY);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function readFromLocalStorage() {
  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeToLocalStorage(state) {
  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(state));
  } catch {
    // Quota exceeded or restricted storage
  }
}

/**
 * Loads state from IndexedDB and localStorage, choosing the freshest timestamp.
 */
export async function loadState() {
  let idbState = null;
  try {
    idbState = await readFromIDB();
  } catch {
    idbState = null;
  }
  const lsState = readFromLocalStorage();

  if (idbState && lsState) {
    const chosen = (idbState.updatedAt || 0) >= (lsState.updatedAt || 0) ? idbState : lsState;
    return mergeWithDefaults(chosen);
  }
  if (idbState) return mergeWithDefaults(idbState);
  if (lsState) return mergeWithDefaults(lsState);
  return getDefaultState();
}

/**
 * Immediately mirrors to localStorage (synchronous, crash-safe on reload/back)
 * and persists to IndexedDB asynchronously.
 */
export async function saveState(state) {
  const snapshot = {
    ...state,
    updatedAt: Date.now(),
  };
  writeToLocalStorage(snapshot);
  try {
    await writeToIDB(snapshot);
  } catch {
    // Fallback already written to localStorage
  }
  return snapshot;
}

export function exportStateBackup(state) {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'CestaSmart',
      data: state,
    },
    null,
    2
  );
}

export function parseStateBackup(jsonText) {
  const parsed = JSON.parse(jsonText);
  const payload = parsed?.data || parsed;
  if (!payload || typeof payload !== 'object') {
    throw new Error('Arquivo de backup inválido.');
  }
  return mergeWithDefaults(payload);
}
