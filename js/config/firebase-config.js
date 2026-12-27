/**
 * Configuração opcional do Firebase (Auth com Google + Firestore).
 *
 * O CestaSmart funciona 100% offline/local por padrão (IndexedDB + localStorage).
 * Para ativar a sincronização em nuvem na conta Google do usuário:
 * 1. Crie um projeto gratuito em https://console.firebase.google.com/
 * 2. Ative Authentication -> Sign-in method -> Google
 * 3. Crie um banco Cloud Firestore e adicione o domínio do GitHub Pages nos
 *    "Domínios autorizados" em Authentication -> Settings.
 * 4. Substitua os valores abaixo pelas credenciais do seu Web App Firebase
 *    (ou cole o JSON diretamente na aba Ajustes > Sincronização Google).
 *
 * Consulte o README.md para o passo a passo completo e regras de segurança.
 */
export const DEFAULT_FIREBASE_CONFIG = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
};

const CUSTOM_CONFIG_KEY = 'cestasmart_firebase_config_v1';

export function getFirebaseConfig() {
  try {
    const saved = localStorage.getItem(CUSTOM_CONFIG_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (isValidFirebaseConfig(parsed)) {
        return parsed;
      }
    }
  } catch {
    // ignore malformed saved config
  }
  return DEFAULT_FIREBASE_CONFIG;
}

export function saveCustomFirebaseConfig(config) {
  if (!config) {
    localStorage.removeItem(CUSTOM_CONFIG_KEY);
    return;
  }
  localStorage.setItem(CUSTOM_CONFIG_KEY, JSON.stringify(config));
}

export function isValidFirebaseConfig(cfg) {
  return Boolean(
    cfg &&
    typeof cfg.apiKey === 'string' && cfg.apiKey.trim().length > 10 &&
    typeof cfg.authDomain === 'string' && cfg.authDomain.trim().length > 4 &&
    typeof cfg.projectId === 'string' && cfg.projectId.trim().length > 2
  );
}
