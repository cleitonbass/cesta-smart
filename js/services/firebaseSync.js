import { getFirebaseConfig, isValidFirebaseConfig } from '../config/firebase-config.js';

const FIREBASE_CDN_VERSION = '10.14.1';

class FirebaseSyncService {
  constructor() {
    this.app = null;
    this.auth = null;
    this.db = null;
    this.modules = null;
    this.user = null;
    this.initialized = false;
    this.unsubscribeDoc = null;
    this.listeners = new Set();
  }

  isConfigured() {
    return isValidFirebaseConfig(getFirebaseConfig());
  }

  onChange(cb) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  emit(event) {
    for (const cb of this.listeners) {
      try {
        cb(event);
      } catch {
        // ignore listener errors
      }
    }
  }

  async init() {
    if (this.initialized) return true;
    const cfg = getFirebaseConfig();
    if (!isValidFirebaseConfig(cfg)) return false;

    const [appMod, authMod, fsMod] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${FIREBASE_CDN_VERSION}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${FIREBASE_CDN_VERSION}/firebase-auth.js`),
      import(`https://www.gstatic.com/firebasejs/${FIREBASE_CDN_VERSION}/firebase-firestore.js`),
    ]);

    this.modules = { appMod, authMod, fsMod };
    const existing = appMod.getApps();
    this.app = existing.length ? existing[0] : appMod.initializeApp(cfg);
    this.auth = authMod.getAuth(this.app);
    this.db = fsMod.getFirestore(this.app);

    authMod.onAuthStateChanged(this.auth, (user) => {
      this.user = user || null;
      this.emit({ type: 'auth', user: this.user });
      if (this.user) {
        this.subscribeToCloudState();
      } else if (this.unsubscribeDoc) {
        this.unsubscribeDoc();
        this.unsubscribeDoc = null;
      }
    });

    this.initialized = true;
    return true;
  }

  async signInWithGoogle() {
    const ready = await this.init();
    if (!ready) {
      throw new Error('Credenciais do Firebase não configuradas. Veja as instruções em Ajustes ou README.md.');
    }
    const { authMod } = this.modules;
    const provider = new authMod.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      const result = await authMod.signInWithPopup(this.auth, provider);
      return result.user;
    } catch (err) {
      if (err?.code === 'auth/popup-blocked') {
        await authMod.signInWithRedirect(this.auth, provider);
        return null;
      }
      throw err;
    }
  }

  async signOut() {
    if (!this.auth || !this.modules) return;
    if (this.unsubscribeDoc) {
      this.unsubscribeDoc();
      this.unsubscribeDoc = null;
    }
    await this.modules.authMod.signOut(this.auth);
    this.user = null;
  }

  subscribeToCloudState() {
    if (!this.user || !this.db || !this.modules) return;
    if (this.unsubscribeDoc) this.unsubscribeDoc();
    const { fsMod } = this.modules;
    const docRef = fsMod.doc(this.db, 'users', this.user.uid, 'cestasmart', 'main');
    this.unsubscribeDoc = fsMod.onSnapshot(
      docRef,
      (snap) => {
        if (snap.exists()) {
          this.emit({ type: 'cloud_state', state: snap.data() });
        }
      },
      (err) => {
        this.emit({ type: 'error', error: err });
      }
    );
  }

  async pushState(state) {
    if (!this.user || !this.db || !this.modules) return false;
    const { fsMod } = this.modules;
    const docRef = fsMod.doc(this.db, 'users', this.user.uid, 'cestasmart', 'main');
    const cleanPayload = JSON.parse(JSON.stringify(state));
    await fsMod.setDoc(docRef, cleanPayload, { merge: true });
    this.emit({ type: 'synced', at: Date.now() });
    return true;
  }

  async pullState() {
    if (!this.user || !this.db || !this.modules) return null;
    const { fsMod } = this.modules;
    const docRef = fsMod.doc(this.db, 'users', this.user.uid, 'cestasmart', 'main');
    const snap = await fsMod.getDoc(docRef);
    return snap.exists() ? snap.data() : null;
  }
}

export const firebaseSync = new FirebaseSyncService();
