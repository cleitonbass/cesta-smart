import {
  CATEGORIES,
  UNITS,
  createSampleState,
  getCategoryById,
  inferCategoryFromText,
} from './config/constants.js';
import {
  exportStateBackup,
  getDefaultState,
  loadState,
  parseStateBackup,
  saveState,
} from './services/storage.js';
import {
  computeCartTotals,
  computeHistoryStats,
  findLastHistoricalPrice,
  getKnownStores,
  getPriceComparison,
} from './services/historyAnalytics.js';
import {
  captureFrameForOCR,
  prepareFileForOCR,
  recognizeShelfLabel,
  startCameraStream,
  stopCameraStream,
} from './services/ocrService.js';
import {
  SAMPLE_NFCE_PAYLOAD,
  lookupOpenFoodFacts,
  parseNFCePayload,
  scanCodeFromFile,
  startCodeScanner,
  stopCodeScanner,
} from './services/scannerService.js';
import {
  copyToClipboard,
  downloadTextFile,
  formatItemsForShare,
  generateShoppingPDF,
  openWhatsAppShare,
} from './services/exportService.js';
import {
  escapeHTML,
  formatAccessKey,
  formatBRL,
  formatInputPrice,
  formatQuantity,
  normalizeText,
  parsePrice,
  parseQuantity,
  uid,
} from './ui/formatters.js';
import { hydrateStaticIcons, icon } from './ui/icons.js';
import { showToast } from './ui/toast.js';
import { renderSpendingChart } from './ui/chartView.js';
import {
  renderAccentSwatches,
  renderBudgetSummary,
  renderCategoryChips,
  renderHistoryView,
  renderNfceHistory,
  renderPendingBanner,
  renderShoppingItems,
} from './ui/renderers.js';

// =========================================================
// Application State & Transient UI State
// =========================================================
let state = getDefaultState();

const ui = {
  activeNav: 'shop', // 'shop' | 'scanner' | 'history' | 'settings'
  scannerMode: 'ocr', // 'ocr' | 'barcode' | 'nfce'
  searchQuery: '',
  activeCategory: 'all',
  onlyPending: false,
  openModals: [],
  ocrStream: null,
  priceCheckQueue: [],
  priceCheckIndex: 0,
  deferredInstallPrompt: null,
  lastBackPressAt: 0,
  confirmCallbacks: null,
};

// =========================================================
// Bootstrap
// =========================================================
document.addEventListener('DOMContentLoaded', () => {
  initApp().catch((err) => {
    console.error('Erro ao iniciar CestaSmart:', err);
    showToast('Erro ao inicializar dados locais.', { type: 'error' });
  });
});

async function initApp() {
  hydrateStaticIcons(document);
  populateStaticSelects();
  state = await loadState();
  applyThemeAndAccent();
  bindEvents();
  setupHistoryGuard();
  setupPWAInstall();
  registerServiceWorker();
  renderAll();
}

function populateStaticSelects() {
  const catSelect = document.getElementById('item-category');
  if (catSelect) {
    catSelect.innerHTML = CATEGORIES.map(
      (c) => `<option value="${c.id}">${escapeHTML(c.label)}</option>`
    ).join('');
  }
  const unitSelect = document.getElementById('item-unit');
  if (unitSelect) {
    unitSelect.innerHTML = UNITS.map((u) => `<option value="${u}">${u}</option>`).join('');
  }
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // ignore unsupported contexts
    });
  }
}

// =========================================================
// PWA Install Flow (Android Native Prompt + iPhone / iOS Guide)
// =========================================================
function isIOSDevice() {
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function isRunningStandalone() {
  return (
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true
  );
}

function setupPWAInstall() {
  const headerInstallBtn = document.getElementById('btn-install-pwa');
  const settingsInstallBtn = document.getElementById('btn-settings-install');
  const installBadge = document.getElementById('install-status-badge');
  const installDesc = document.getElementById('settings-install-desc');
  const nativeBox = document.getElementById('install-native-box');
  const triggerNativeBtn = document.getElementById('btn-trigger-native-install');

  const syncInstallUI = () => {
    const installed = isRunningStandalone();
    if (installed) {
      headerInstallBtn?.classList.add('hidden-view');
      if (installBadge) {
        installBadge.textContent = 'Instalado';
        installBadge.style.background = 'var(--success-soft)';
        installBadge.style.color = 'var(--success)';
      }
      if (installDesc) {
        installDesc.textContent = 'O CestaSmart já está rodando como aplicativo instalado neste aparelho.';
      }
      settingsInstallBtn?.classList.add('hidden-view');
    } else {
      headerInstallBtn?.classList.remove('hidden-view');
      settingsInstallBtn?.classList.remove('hidden-view');
    }
    nativeBox?.classList.toggle('hidden-view', !ui.deferredInstallPrompt);
  };

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    ui.deferredInstallPrompt = e;
    syncInstallUI();
  });

  window.addEventListener('appinstalled', () => {
    ui.deferredInstallPrompt = null;
    closeModal('modal-install');
    syncInstallUI();
    showToast('CestaSmart instalado na tela inicial!', { type: 'success' });
  });

  const runNativeInstall = async () => {
    if (!ui.deferredInstallPrompt) return false;
    ui.deferredInstallPrompt.prompt();
    const { outcome } = await ui.deferredInstallPrompt.userChoice;
    ui.deferredInstallPrompt = null;
    syncInstallUI();
    if (outcome === 'accepted') {
      closeModal('modal-install');
      showToast('Instalação iniciada! O ícone aparecerá na tela inicial.', { type: 'success' });
    }
    return true;
  };

  const openInstallFlow = async () => {
    if (isRunningStandalone()) {
      showToast('O CestaSmart já está instalado neste dispositivo.', { type: 'info' });
      return;
    }
    if (ui.deferredInstallPrompt) {
      await runNativeInstall();
      return;
    }
    selectInstallOsTab(isIOSDevice() ? 'ios' : 'android');
    syncInstallUI();
    openModal('modal-install');
  };

  headerInstallBtn?.addEventListener('click', openInstallFlow);
  settingsInstallBtn?.addEventListener('click', openInstallFlow);
  triggerNativeBtn?.addEventListener('click', runNativeInstall);

  document.querySelectorAll('.install-os-tab').forEach((btn) => {
    btn.addEventListener('click', () => selectInstallOsTab(btn.dataset.installOs));
  });

  syncInstallUI();
}

function selectInstallOsTab(os = 'android') {
  document.getElementById('install-guide-android')?.classList.toggle('hidden-view', os !== 'android');
  document.getElementById('install-guide-ios')?.classList.toggle('hidden-view', os !== 'ios');
  document.querySelectorAll('.install-os-tab').forEach((btn) => {
    const active = btn.dataset.installOs === os;
    btn.classList.toggle('btn-primary', active);
    btn.classList.toggle('btn-ghost', !active);
  });
}

// =========================================================
// Back-Button / Route Protection (Prevent Accidental Exits)
// =========================================================
function setupHistoryGuard() {
  try {
    window.history.replaceState({ app: 'cestasmart', layer: 'root' }, '');
    window.history.pushState({ app: 'cestasmart', layer: 'active' }, '');
  } catch {
    // ignore restricted history environments
  }

  window.addEventListener('popstate', () => {
    if (ui.openModals.length > 0) {
      const topModal = ui.openModals[ui.openModals.length - 1];
      closeModal(topModal);
      pushGuardState();
      return;
    }

    if (ui.activeNav !== 'shop') {
      switchNav('shop');
      pushGuardState();
      return;
    }

    const now = Date.now();
    if (now - ui.lastBackPressAt < 2500) {
      return;
    }
    ui.lastBackPressAt = now;
    pushGuardState();
    showToast('Toque em Voltar novamente para sair do CestaSmart.', { type: 'info', duration: 2400 });
  });

  window.addEventListener('pagehide', () => {
    saveState(state);
  });
}

function pushGuardState() {
  try {
    window.history.pushState({ app: 'cestasmart', layer: 'active', t: Date.now() }, '');
  } catch {
    // ignore
  }
}

// =========================================================
// Local Persistence (IndexedDB + localStorage)
// =========================================================
async function commitState({ skipRender = false } = {}) {
  state = await saveState(state);
  if (!skipRender) {
    renderAll();
  }
}

// =========================================================
// Theme, Custom Accent Color & High-Contrast Engine
// =========================================================
function applyThemeAndAccent() {
  const prefs = state.preferences || {};
  const theme = prefs.theme || 'light';
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = theme === 'dark' || (theme === 'system' && prefersDark);

  document.documentElement.classList.toggle('dark', isDark);
  document.documentElement.dataset.contrast = prefs.highContrast ? 'high' : 'normal';

  const accent = prefs.accentColor || '#059669';
  const rgb = parseHexToRgb(accent);
  const fg = getAccessibleForeground(rgb);

  document.documentElement.style.setProperty('--accent', accent);
  document.documentElement.style.setProperty('--accent-rgb', `${rgb.r}, ${rgb.g}, ${rgb.b}`);
  document.documentElement.style.setProperty('--accent-soft', `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${isDark ? 0.18 : 0.12})`);
  document.documentElement.style.setProperty('--accent-fg', fg);

  const metaTheme = document.getElementById('meta-theme-color');
  if (metaTheme) metaTheme.setAttribute('content', isDark ? '#141d26' : accent);

  const headerIcon = document.getElementById('header-theme-icon');
  if (headerIcon) headerIcon.innerHTML = icon(isDark ? 'sun' : 'moon', { size: 19 });

  const contrastToggle = document.getElementById('toggle-high-contrast');
  if (contrastToggle) contrastToggle.checked = Boolean(prefs.highContrast);

  const customPicker = document.getElementById('custom-accent-picker');
  if (customPicker) customPicker.value = accent;

  document.querySelectorAll('.theme-choice-btn').forEach((btn) => {
    const active = btn.dataset.themeChoice === theme;
    btn.classList.toggle('btn-primary', active);
    btn.classList.toggle('btn-secondary', !active);
  });

  renderAccentSwatches(document.getElementById('accent-swatches'), accent);
}

function parseHexToRgb(hex = '#059669') {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return { r: 5, g: 150, b: 105 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function getAccessibleForeground({ r, g, b }) {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  const luminance = 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
  return luminance > 0.45 ? '#0f172a' : '#ffffff';
}

// =========================================================
// Rendering Pipeline
// =========================================================
function renderAll() {
  renderShopView();
  if (ui.activeNav === 'history') {
    renderHistorySection();
  }
  if (ui.activeNav === 'scanner') {
    renderNfceHistory(document.getElementById('nfce-history-list'), state.nfceReceipts);
  }
}

function renderShopView() {
  const activeSubTab = state.preferences.activeSubTab || 'cart';
  const sortBy = state.preferences.sortBy || 'recent';

  const tabList = document.getElementById('subtab-list');
  const tabCart = document.getElementById('subtab-cart');
  tabList?.classList.toggle('active', activeSubTab === 'list');
  tabCart?.classList.toggle('active', activeSubTab === 'cart');
  tabList?.setAttribute('aria-selected', String(activeSubTab === 'list'));
  tabCart?.setAttribute('aria-selected', String(activeSubTab === 'cart'));

  const listCountBadge = document.getElementById('badge-list-count');
  const cartCountBadge = document.getElementById('badge-cart-count');
  if (listCountBadge) listCountBadge.textContent = String(state.listItems.length);
  if (cartCountBadge) cartCountBadge.textContent = String(state.cartItems.length);

  const sortSelect = document.getElementById('sort-select');
  if (sortSelect && sortSelect.value !== sortBy) sortSelect.value = sortBy;

  renderBudgetSummary(document.getElementById('budget-summary-card'), state);

  const pendingBannerEl = document.getElementById('pending-banner');
  if (activeSubTab === 'cart') {
    renderPendingBanner(pendingBannerEl, state.cartItems);
  } else {
    pendingBannerEl?.classList.add('hidden-view');
  }

  const sourceItems = activeSubTab === 'cart' ? state.cartItems : state.listItems;
  const fab = document.getElementById('fab-add-item');
  if (fab) {
    fab.classList.toggle('hidden-view', ui.activeNav !== 'shop' || sourceItems.length === 0);
  }

  renderCategoryChips(document.getElementById('category-chips'), sourceItems, {
    activeCategory: ui.activeCategory,
    onlyPending: ui.onlyPending && activeSubTab === 'cart',
    mode: activeSubTab,
  });

  const filtered = filterAndSortItems(sourceItems, {
    query: ui.searchQuery,
    category: ui.activeCategory,
    onlyPending: ui.onlyPending && activeSubTab === 'cart',
    sortBy,
    mode: activeSubTab,
  });

  const hasActiveFilter = Boolean(ui.searchQuery.trim() || ui.activeCategory !== 'all' || (ui.onlyPending && activeSubTab === 'cart'));
  const itemsContainer = document.getElementById('items-container');
  renderShoppingItems(itemsContainer, filtered, {
    mode: activeSubTab,
    history: state.history,
    hasActiveFilter,
    totalUnfiltered: sourceItems.length,
  });

  if (itemsContainer && (state.listItems.length > 0 || state.cartItems.length > 0)) {
    const clearRow = document.createElement('div');
    clearRow.className = 'grid grid-cols-2 gap-2 pt-2';
    clearRow.innerHTML = `
      <button type="button" data-action="clear-list" class="touch-btn btn-secondary text-xs" ${state.listItems.length === 0 ? 'disabled style="opacity:0.45;cursor:not-allowed"' : ''}>
        ${icon('trash', { size: 14 })}<span>Limpar Lista (${state.listItems.length})</span>
      </button>
      <button type="button" data-action="clear-cart" class="touch-btn btn-secondary text-xs" ${state.cartItems.length === 0 ? 'disabled style="opacity:0.45;cursor:not-allowed"' : ''}>
        ${icon('trash', { size: 14 })}<span>Limpar Carrinho (${state.cartItems.length})</span>
      </button>
    `;
    itemsContainer.appendChild(clearRow);
  }
}

function renderHistorySection() {
  renderHistoryView(
    document.getElementById('history-stats-grid'),
    document.getElementById('history-list-container'),
    state.history
  );
  const stats = computeHistoryStats(state.history);
  renderSpendingChart(
    document.getElementById('history-chart-container'),
    stats.timeline,
    state.preferences.accentColor || '#059669'
  );
}

function filterAndSortItems(items, { query = '', category = 'all', onlyPending = false, sortBy = 'recent', mode = 'cart' }) {
  const normQ = normalizeText(query);

  let result = items.filter((item) => {
    if (onlyPending && !(item.pricePending || item.price === null || item.price === undefined)) {
      return false;
    }
    if (!onlyPending && category !== 'all' && (item.category || 'outros') !== category) {
      return false;
    }
    if (normQ) {
      const catLabel = getCategoryById(item.category).label;
      const haystack = normalizeText(`${item.name} ${catLabel} ${item.ean || ''}`);
      if (!haystack.includes(normQ)) return false;
    }
    return true;
  });

  result = [...result];
  const priceOf = (it) => (it.pricePending || it.price === null || it.price === undefined ? Number.POSITIVE_INFINITY : Number(it.price));

  switch (sortBy) {
    case 'price-asc':
      result.sort((a, b) => priceOf(a) - priceOf(b));
      break;
    case 'price-desc':
      result.sort((a, b) => {
        const pa = a.pricePending || a.price == null ? -1 : Number(a.price);
        const pb = b.pricePending || b.price == null ? -1 : Number(b.price);
        return pb - pa;
      });
      break;
    case 'alpha-asc':
      result.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }));
      break;
    case 'qty-desc':
      result.sort((a, b) => (Number(b.quantity) || 1) - (Number(a.quantity) || 1));
      break;
    case 'pending-first':
      result.sort((a, b) => {
        const pa = a.pricePending || a.price == null ? 0 : 1;
        const pb = b.pricePending || b.price == null ? 0 : 1;
        return pa - pb || (b.createdAt || 0) - (a.createdAt || 0);
      });
      break;
    case 'recent':
    default:
      if (mode === 'list') {
        result.sort((a, b) => Number(Boolean(a.bought)) - Number(Boolean(b.bought)) || (b.createdAt || 0) - (a.createdAt || 0));
      } else {
        result.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      }
      break;
  }

  return result;
}

// =========================================================
// Navigation & Modals
// =========================================================
function switchNav(navId) {
  if (ui.activeNav === 'scanner' && navId !== 'scanner') {
    stopAllCameraTools();
  }
  ui.activeNav = navId;

  const views = ['shop', 'scanner', 'history', 'settings'];
  for (const v of views) {
    document.getElementById(`view-${v}`)?.classList.toggle('hidden-view', v !== navId);
  }

  document.querySelectorAll('.bottom-nav-btn').forEach((btn) => {
    const active = btn.dataset.nav === navId;
    btn.classList.toggle('active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });

  const activeItems = (state.preferences.activeSubTab || 'cart') === 'cart' ? state.cartItems : state.listItems;
  document.getElementById('fab-add-item')?.classList.toggle('hidden-view', navId !== 'shop' || activeItems.length === 0);

  if (navId === 'history') renderHistorySection();
  if (navId === 'scanner') renderNfceHistory(document.getElementById('nfce-history-list'), state.nfceReceipts);

  const scroller = document.getElementById('app-scroll-area');
  if (scroller) scroller.scrollTop = 0;
}

function switchScannerMode(mode) {
  stopAllCameraTools();
  ui.scannerMode = mode;

  ['ocr', 'barcode', 'nfce'].forEach((m) => {
    document.getElementById(`panel-${m}`)?.classList.toggle('hidden-view', m !== mode);
  });

  document.querySelectorAll('.scanner-mode-btn').forEach((btn) => {
    const active = btn.dataset.scannerMode === mode;
    btn.classList.toggle('btn-primary', active);
    btn.classList.toggle('btn-ghost', !active);
  });

  if (mode === 'nfce') {
    renderNfceHistory(document.getElementById('nfce-history-list'), state.nfceReceipts);
  }
}

function openModal(modalId) {
  const el = document.getElementById(modalId);
  if (!el) return;
  el.classList.remove('hidden-view');
  if (!ui.openModals.includes(modalId)) {
    ui.openModals.push(modalId);
    pushGuardState();
  }
}

function closeModal(modalId) {
  const el = document.getElementById(modalId);
  if (!el) return;
  el.classList.add('hidden-view');
  ui.openModals = ui.openModals.filter((id) => id !== modalId);
}

// =========================================================
// Core Shopping Logic (Auto-Mark List, Add, Edit, Delete)
// =========================================================
function openItemModal({
  id = '',
  mode = state.preferences.activeSubTab || 'cart',
  name = '',
  price = null,
  pricePending = false,
  estimatedPrice = null,
  quantity = 1,
  unit = 'un',
  category = 'outros',
  ean = '',
  listItemId = '',
  title = '',
  ocrMeta = null,
} = {}) {
  const isEditing = Boolean(id);
  document.getElementById('modal-item-title').textContent =
    title || (isEditing ? 'Editar Produto' : mode === 'cart' ? 'Adicionar ao Carrinho' : 'Adicionar à Lista');

  document.getElementById('item-id').value = id;
  document.getElementById('item-mode').value = mode;
  document.getElementById('item-estimated-price').value = estimatedPrice ?? '';
  document.getElementById('item-form').dataset.listItemId = listItemId || '';

  const targetWrap = document.getElementById('item-target-wrap');
  targetWrap?.classList.toggle('hidden-view', isEditing);
  syncModalTargetUI(mode);

  renderOCRReviewBox(ocrMeta);

  document.getElementById('item-name').value = name || '';
  document.getElementById('item-price').value = pricePending ? '' : formatInputPrice(price);
  document.getElementById('item-qty').value = String(quantity ?? 1).replace('.', ',');
  document.getElementById('item-unit').value = UNITS.includes(unit) ? unit : 'un';
  document.getElementById('item-category').value = category || inferCategoryFromText(name);
  document.getElementById('item-ean').value = ean || '';

  const pendingCheck = document.getElementById('item-price-pending');
  pendingCheck.checked = Boolean(pricePending);

  updateModalHistoryHint();
  openModal('modal-item');

  setTimeout(() => {
    const focusEl = name ? document.getElementById('item-price') : document.getElementById('item-name');
    focusEl?.focus();
  }, 80);
}

function renderOCRReviewBox(ocrMeta) {
  const box = document.getElementById('ocr-review-box');
  if (!box) return;
  if (!ocrMeta) {
    box.classList.add('hidden-view');
    box.innerHTML = '';
    return;
  }

  const { previewDataUrl = '', candidates = [], lowQuality = false } = ocrMeta;
  const imgHtml = previewDataUrl
    ? `<img src="${previewDataUrl}" alt="Recorte capturado" class="w-full max-h-28 object-contain rounded-xl bg-black/80" />`
    : '';

  const chipsHtml = candidates.length
    ? `
      <div>
        <div class="text-[11px] font-bold text-muted mb-1">Sugestões lidas (toque para preencher):</div>
        <div class="flex flex-wrap gap-1.5">
          ${candidates
            .map(
              (c) =>
                `<button type="button" data-ocr-pick="${escapeHTML(c)}" class="chip-pill text-[11px]" style="min-height:32px; padding:0 10px">${escapeHTML(c)}</button>`
            )
            .join('')}
        </div>
      </div>
    `
    : '';

  const lowQualityHtml =
    lowQuality || !candidates.length
      ? `
      <div class="flex items-start justify-between gap-2 text-xs text-secondary">
        <div class="leading-snug">
          <strong class="text-primary">Texto pouco nítido</strong> (logotipo ou reflexo na embalagem). Digite o nome ou escaneie o código de barras do produto.
        </div>
        <button type="button" id="btn-modal-switch-barcode" class="touch-btn btn-secondary text-[11px] px-2.5 shrink-0" style="min-height:34px">
          ${icon('barcode', { size: 14 })}<span>Ler Barras</span>
        </button>
      </div>
    `
      : '';

  box.classList.remove('hidden-view');
  box.innerHTML = `${imgHtml}${chipsHtml}${lowQualityHtml}`;

  box.querySelectorAll('[data-ocr-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.ocrPick;
      document.getElementById('item-name').value = val;
      const inferred = inferCategoryFromText(val);
      if (inferred !== 'outros') {
        document.getElementById('item-category').value = inferred;
      }
      updateModalHistoryHint();
    });
  });

  box.querySelector('#btn-modal-switch-barcode')?.addEventListener('click', () => {
    closeModal('modal-item');
    switchNav('scanner');
    switchScannerMode('barcode');
  });
}

function syncModalTargetUI(mode) {
  document.getElementById('item-mode').value = mode;
  document.querySelectorAll('.item-target-btn').forEach((btn) => {
    const active = btn.dataset.itemTarget === mode;
    btn.classList.toggle('btn-primary', active);
    btn.classList.toggle('btn-secondary', !active);
  });
  const pendingWrap = document.getElementById('item-pending-wrap');
  pendingWrap?.classList.toggle('hidden-view', mode !== 'cart');
}

function updateModalHistoryHint() {
  const hintBox = document.getElementById('item-history-hint');
  if (!hintBox) return;

  const name = document.getElementById('item-name').value.trim();
  const ean = document.getElementById('item-ean').value.trim();
  const priceVal = parsePrice(document.getElementById('item-price').value);
  const last = findLastHistoricalPrice(state.history, { name, ean });

  if (!last) {
    hintBox.classList.add('hidden-view');
    hintBox.innerHTML = '';
    return;
  }

  document.getElementById('item-estimated-price').value = String(last.price);

  let diffHtml = '';
  if (priceVal !== null && priceVal > 0) {
    const pct = Math.round(((priceVal - last.price) / last.price) * 1000) / 10;
    if (pct >= 0.5) {
      diffHtml = `<span class="badge-price-up shrink-0">${icon('trending-up', { size: 13 })} +${pct.toFixed(1)}%</span>`;
    } else if (pct <= -0.5) {
      diffHtml = `<span class="badge-price-down shrink-0">${icon('trending-down', { size: 13 })} ${pct.toFixed(1)}%</span>`;
    } else {
      diffHtml = `<span class="badge-bought shrink-0">Igual</span>`;
    }
  } else {
    diffHtml = `
      <button type="button" id="btn-apply-hist-price" class="text-xs font-bold text-accent underline bg-transparent border-0 cursor-pointer shrink-0">
        Usar ${formatBRL(last.price)}
      </button>
    `;
  }

  hintBox.classList.remove('hidden-view');
  hintBox.innerHTML = `
    <div class="min-w-0">
      <div class="font-semibold text-primary">Último preço: <span class="tabular-nums">${formatBRL(last.price)}</span></div>
      <div class="text-[11px] text-muted truncate">${escapeHTML(last.storeName)}</div>
    </div>
    ${diffHtml}
  `;

  hintBox.querySelector('#btn-apply-hist-price')?.addEventListener('click', () => {
    document.getElementById('item-price').value = formatInputPrice(last.price);
    document.getElementById('item-price-pending').checked = false;
    updateModalHistoryHint();
  });
}

function handleSaveItem(e) {
  e.preventDefault();
  const id = document.getElementById('item-id').value.trim();
  const mode = document.getElementById('item-mode').value || 'cart';
  const name = document.getElementById('item-name').value.trim();
  if (!name) {
    showToast('Informe o nome do produto.', { type: 'warning' });
    return;
  }

  const rawPrice = document.getElementById('item-price').value.trim();
  const parsedPrice = parsePrice(rawPrice);
  const pendingChecked = document.getElementById('item-price-pending').checked;
  const quantity = parseQuantity(document.getElementById('item-qty').value);
  const unit = document.getElementById('item-unit').value || 'un';
  const category = document.getElementById('item-category').value || inferCategoryFromText(name);
  const ean = document.getElementById('item-ean').value.replace(/\D/g, '');
  const listItemId = document.getElementById('item-form').dataset.listItemId || '';

  const lastHist = findLastHistoricalPrice(state.history, { name, ean });
  const hiddenEst = parsePrice(document.getElementById('item-estimated-price').value);
  const estimatedPrice = lastHist?.price ?? hiddenEst ?? null;

  if (mode === 'cart') {
    const isPending = pendingChecked || parsedPrice === null || parsedPrice === 0;
    const itemData = {
      id: id || uid('cart'),
      name,
      quantity,
      unit,
      price: isPending ? null : parsedPrice,
      pricePending: isPending,
      estimatedPrice: isPending ? estimatedPrice : null,
      category,
      ean,
      listItemId: listItemId || null,
      createdAt: Date.now(),
    };

    if (id) {
      const idx = state.cartItems.findIndex((i) => i.id === id);
      if (idx !== -1) {
        itemData.createdAt = state.cartItems[idx].createdAt;
        itemData.listItemId = state.cartItems[idx].listItemId;
        state.cartItems[idx] = itemData;
      }
    } else {
      state.cartItems.unshift(itemData);
    }

    const markedName = autoMarkListItemBought(itemData);

    closeModal('modal-item');
    state.preferences.activeSubTab = 'cart';
    commitState();

    if (markedName && !id) {
      showToast(`"${name}" adicionado ao carrinho e marcado na lista!`, { type: 'success' });
    } else if (isPending) {
      showToast(`"${name}" salvo com Preço Pendente.`, {
        type: 'warning',
        actionLabel: 'Revisar',
        onAction: () => openPriceCheckModal(itemData.id),
      });
    } else {
      const cmp = getPriceComparison(state.history, itemData);
      if (cmp && cmp.direction === 'up') {
        showToast(`Atenção: "${name}" está ${cmp.percent.toFixed(1)}% mais caro que antes.`, { type: 'warning' });
      } else if (cmp && cmp.direction === 'down') {
        showToast(`Economia! "${name}" está ${Math.abs(cmp.percent).toFixed(1)}% mais barato.`, { type: 'success' });
      } else {
        showToast(id ? 'Produto atualizado.' : `"${name}" adicionado ao carrinho!`, { type: 'success' });
      }
    }
  } else {
    const itemData = {
      id: id || uid('list'),
      name,
      quantity,
      unit,
      price: parsedPrice && parsedPrice > 0 ? parsedPrice : null,
      category,
      ean,
      bought: false,
      createdAt: Date.now(),
    };

    if (id) {
      const idx = state.listItems.findIndex((i) => i.id === id);
      if (idx !== -1) {
        itemData.bought = state.listItems[idx].bought;
        itemData.createdAt = state.listItems[idx].createdAt;
        state.listItems[idx] = itemData;
      }
    } else {
      state.listItems.unshift(itemData);
    }

    closeModal('modal-item');
    state.preferences.activeSubTab = 'list';
    commitState();
    showToast(id ? 'Item da lista atualizado.' : `"${name}" adicionado à lista!`, { type: 'success' });
  }
}

function autoMarkListItemBought(cartItem) {
  const normCart = normalizeText(cartItem.name);
  const cleanEan = String(cartItem.ean || '').replace(/\D/g, '');

  const match = state.listItems.find((li) => {
    if (li.bought) return false;
    if (cartItem.listItemId && li.id === cartItem.listItemId) return true;
    if (cleanEan && li.ean && String(li.ean).replace(/\D/g, '') === cleanEan) return true;
    const normList = normalizeText(li.name);
    if (!normList || !normCart) return false;
    return normList === normCart || (normList.length >= 5 && (normCart.includes(normList) || normList.includes(normCart)));
  });

  if (match) {
    match.bought = true;
    cartItem.listItemId = match.id;
    return match.name;
  }
  return null;
}

// =========================================================
// Pending Price Check Mode ("Modo Leitor de Preços")
// =========================================================
function openPriceCheckModal(startItemId = null) {
  const pending = state.cartItems.filter((i) => i.pricePending || i.price === null || i.price === undefined);
  if (!pending.length) {
    showToast('Todos os itens do carrinho já têm preço!', { type: 'success' });
    return;
  }

  ui.priceCheckQueue = pending.map((i) => i.id);
  ui.priceCheckIndex = startItemId ? Math.max(0, ui.priceCheckQueue.indexOf(startItemId)) : 0;

  renderCurrentPriceCheckItem();
  openModal('modal-price-check');
}

function renderCurrentPriceCheckItem() {
  const total = ui.priceCheckQueue.length;
  if (ui.priceCheckIndex >= total) {
    closeModal('modal-price-check');
    showToast('Revisão de preços concluída!', { type: 'success' });
    return;
  }

  const itemId = ui.priceCheckQueue[ui.priceCheckIndex];
  const item = state.cartItems.find((i) => i.id === itemId);
  if (!item) {
    ui.priceCheckIndex += 1;
    renderCurrentPriceCheckItem();
    return;
  }

  const cat = getCategoryById(item.category);
  const pct = Math.round(((ui.priceCheckIndex + 1) / total) * 100);
  document.getElementById('price-check-counter').textContent = `Item ${ui.priceCheckIndex + 1} de ${total}`;
  document.getElementById('price-check-remaining').textContent = `${total - ui.priceCheckIndex} restante(s)`;
  document.getElementById('price-check-bar').style.width = `${pct}%`;

  document.getElementById('pc-item-cat').innerHTML = `${icon(cat.icon, { size: 14 })}<span>${escapeHTML(cat.label)}</span>`;
  document.getElementById('pc-item-name').textContent = item.name;
  document.getElementById('pc-item-meta').textContent =
    `Qtd: ${formatQuantity(item.quantity, item.unit || 'un')}${item.ean ? ` • EAN: ${item.ean}` : ''}`;

  const last = findLastHistoricalPrice(state.history, { name: item.name, ean: item.ean });
  const histEl = document.getElementById('pc-item-history');
  if (last) {
    histEl.textContent = `Histórico: último preço ${formatBRL(last.price)} (${last.storeName})`;
  } else if (item.estimatedPrice) {
    histEl.textContent = `Estimativa salva: ${formatBRL(item.estimatedPrice)}`;
  } else {
    histEl.textContent = 'Sem histórico anterior para este produto.';
  }

  const input = document.getElementById('pc-price-input');
  input.value = '';
  const saveBtn = document.getElementById('btn-pc-save-next');
  saveBtn.innerHTML =
    ui.priceCheckIndex + 1 < total
      ? `<span>Salvar e Próximo</span>${icon('arrow-right', { size: 17 })}`
      : `${icon('check', { size: 17 })}<span>Salvar e Concluir</span>`;

  setTimeout(() => {
    input.focus();
    input.select();
  }, 70);
}

function handlePriceCheckSave(e) {
  e.preventDefault();
  const input = document.getElementById('pc-price-input');
  const priceVal = parsePrice(input.value);
  if (priceVal === null || priceVal <= 0) {
    showToast('Digite um valor válido maior que R$ 0,00.', { type: 'warning' });
    input.focus();
    return;
  }

  const itemId = ui.priceCheckQueue[ui.priceCheckIndex];
  const item = state.cartItems.find((i) => i.id === itemId);
  if (item) {
    item.price = priceVal;
    item.pricePending = false;
    item.estimatedPrice = null;
    commitState();
  }

  ui.priceCheckIndex += 1;
  renderCurrentPriceCheckItem();
}

// =========================================================
// Confirmation Modal & Soft Pending-Price Guard
// =========================================================
function openConfirmModal({
  title = 'Confirmar ação',
  message = '',
  extraHtml = '',
  okLabel = 'Confirmar',
  okClass = 'btn-primary',
  altLabel = '',
  onOk = null,
  onAlt = null,
} = {}) {
  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-message').textContent = message;
  document.getElementById('confirm-extra').innerHTML = extraHtml;

  const okBtn = document.getElementById('btn-confirm-ok');
  okBtn.textContent = okLabel;
  okBtn.className = `touch-btn ${okClass} flex-1`;

  const altBtn = document.getElementById('btn-confirm-alt');
  if (altLabel) {
    altBtn.textContent = altLabel;
    altBtn.classList.remove('hidden-view');
  } else {
    altBtn.classList.add('hidden-view');
  }

  ui.confirmCallbacks = { onOk, onAlt };
  openModal('modal-confirm');
}

function guardPendingPricesBeforeAction(actionLabel, proceedCallback) {
  const pending = state.cartItems.filter((i) => i.pricePending || i.price === null || i.price === undefined);
  if (!pending.length) {
    proceedCallback();
    return;
  }

  const listHtml = pending
    .slice(0, 5)
    .map((p) => `<li class="text-xs text-primary font-semibold">• ${escapeHTML(p.name)}</li>`)
    .join('');

  openConfirmModal({
    title: 'Itens ainda sem preço',
    message: `Você ainda tem ${pending.length} produto(s) com preço pendente no carrinho. Deseja preenchê-los antes de ${actionLabel}?`,
    extraHtml: `
      <ul class="p-3 rounded-xl space-y-1" style="background: var(--warning-soft)">
        ${listHtml}
        ${pending.length > 5 ? `<li class="text-xs text-muted">... e mais ${pending.length - 5} item(ns)</li>` : ''}
      </ul>
    `,
    okLabel: 'Revisar Preços Agora',
    okClass: 'btn-primary',
    altLabel: 'Continuar Mesmo Assim',
    onOk: () => openPriceCheckModal(),
    onAlt: () => proceedCallback(),
  });
}

// =========================================================
// Finalize Purchase -> Save History
// =========================================================
function startFinishShoppingFlow() {
  if (!state.cartItems.length) {
    showToast('Adicione itens ao carrinho antes de finalizar a compra.', { type: 'warning' });
    return;
  }

  guardPendingPricesBeforeAction('finalizar a compra', () => {
    const totals = computeCartTotals(state.cartItems);
    const store = state.storeName?.trim() || 'Supermercado';
    openConfirmModal({
      title: 'Finalizar e salvar no histórico?',
      message: `Compra em "${store}" no valor de ${formatBRL(totals.confirmedTotal)} (${state.cartItems.length} itens). O carrinho será limpo após salvar.`,
      okLabel: 'Finalizar e Salvar',
      okClass: 'btn-primary',
      onOk: () => {
        const snapshot = {
          id: uid('trip'),
          date: new Date().toISOString(),
          storeName: store,
          budget: Number(state.budget) || 0,
          total: totals.confirmedTotal,
          items: state.cartItems.map((it) => ({
            name: it.name,
            quantity: it.quantity,
            unit: it.unit || 'un',
            price: it.pricePending ? 0 : Number(it.price) || 0,
            category: it.category || 'outros',
            ean: it.ean || '',
          })),
        };

        state.history.push(snapshot);
        state.cartItems = [];
        state.listItems = state.listItems.filter((li) => !li.bought);
        commitState();

        showToast('Compra salva no histórico com sucesso!', {
          type: 'success',
          duration: 4500,
          actionLabel: 'Ver Histórico',
          onAction: () => switchNav('history'),
        });
      },
    });
  });
}

// =========================================================
// Camera OCR, Barcode EAN-13 & NFC-e Handlers
// =========================================================
function stopAllCameraTools() {
  if (ui.ocrStream) {
    stopCameraStream(ui.ocrStream, document.getElementById('ocr-video'));
    ui.ocrStream = null;
    document.getElementById('ocr-camera-placeholder')?.classList.remove('hidden-view');
    document.getElementById('btn-ocr-start')?.classList.remove('hidden-view');
    document.getElementById('btn-ocr-capture')?.classList.add('hidden-view');
    document.getElementById('btn-ocr-stop')?.classList.add('hidden-view');
  }
  stopCodeScanner();
  document.getElementById('btn-barcode-start')?.classList.remove('hidden-view');
  document.getElementById('btn-barcode-stop')?.classList.add('hidden-view');
  document.getElementById('btn-nfce-start')?.classList.remove('hidden-view');
  document.getElementById('btn-nfce-stop')?.classList.add('hidden-view');
}

async function handleStartOCRCamera() {
  try {
    const videoEl = document.getElementById('ocr-video');
    ui.ocrStream = await startCameraStream(videoEl);
    document.getElementById('ocr-camera-placeholder')?.classList.add('hidden-view');
    document.getElementById('btn-ocr-start')?.classList.add('hidden-view');
    document.getElementById('btn-ocr-capture')?.classList.remove('hidden-view');
    document.getElementById('btn-ocr-stop')?.classList.remove('hidden-view');
  } catch (err) {
    showToast(err.message || 'Não foi possível abrir a câmera.', { type: 'error', duration: 4200 });
  }
}

async function runOCRProcess(imageSource) {
  const wrap = document.getElementById('ocr-progress-wrap');
  const textEl = document.getElementById('ocr-progress-text');
  const pctEl = document.getElementById('ocr-progress-pct');
  const barEl = document.getElementById('ocr-progress-bar');

  wrap?.classList.remove('hidden-view');
  try {
    const result = await recognizeShelfLabel(imageSource, ({ status, progress }) => {
      const p = Math.min(100, Math.round((progress || 0) * 100));
      if (textEl) textEl.textContent = status;
      if (pctEl) pctEl.textContent = `${p}%`;
      if (barEl) barEl.style.width = `${p}%`;
    });

    stopAllCameraTools();

    // If a barcode was automatically detected in the frame, look it up immediately!
    if (result.detectedEan) {
      showToast(`Código de barras ${result.detectedEan} detectado automaticamente!`, { type: 'success' });
      await handleEANLookupAndOpenModal(result.detectedEan);
      return;
    }

    const lastHist = result.name ? findLastHistoricalPrice(state.history, { name: result.name }) : null;

    openItemModal({
      mode: 'cart',
      name: result.name || '',
      price: result.price,
      pricePending: result.price === null,
      estimatedPrice: lastHist?.price ?? null,
      category: result.category || 'outros',
      title: 'Confirmar Leitura OCR',
      ocrMeta: {
        previewDataUrl: result.previewDataUrl || '',
        candidates: result.candidates || [],
        lowQuality: Boolean(result.lowQuality || !result.name),
      },
    });

    if (result.name && result.price !== null) {
      showToast('Etiqueta lida! Revise o nome e o preço antes de salvar.', { type: 'success' });
    } else if (result.name || result.price !== null) {
      showToast('Leitura parcial concluída. Confira ou ajuste os dados.', { type: 'info' });
    } else {
      showToast('Texto não reconhecido com segurança. Digite o nome ou use o leitor de código de barras.', { type: 'warning', duration: 4200 });
    }
  } catch (err) {
    showToast(err.message || 'Falha ao processar OCR.', { type: 'error' });
  } finally {
    wrap?.classList.add('hidden-view');
  }
}

async function handleEANLookupAndOpenModal(rawCode) {
  const cleanEan = String(rawCode || '').replace(/\D/g, '');
  if (cleanEan.length < 8) {
    showToast('Código de barras inválido (mínimo 8 dígitos).', { type: 'warning' });
    return;
  }

  showToast('Consultando histórico e Open Food Facts Brasil...', { type: 'info', duration: 2200 });

  const [histMatch, offMatch] = await Promise.all([
    Promise.resolve(findLastHistoricalPrice(state.history, { ean: cleanEan })),
    lookupOpenFoodFacts(cleanEan),
  ]);

  const name = offMatch?.name || histMatch?.name || '';
  const category = offMatch?.category || histMatch?.category || 'outros';
  const estimatedPrice = histMatch?.price ?? null;

  openItemModal({
    mode: 'cart',
    name,
    price: null,
    pricePending: true,
    estimatedPrice,
    category,
    ean: cleanEan,
    title: offMatch ? 'Produto Encontrado (EAN)' : 'Confirmar Produto (EAN)',
  });

  if (offMatch && histMatch) {
    showToast(`Encontrado no Open Food Facts! Último preço: ${formatBRL(histMatch.price)}.`, { type: 'success', duration: 4000 });
  } else if (offMatch) {
    showToast('Produto preenchido via Open Food Facts! Informe o preço ou deixe pendente.', { type: 'success', duration: 3800 });
  } else if (histMatch) {
    showToast(`Encontrado no seu histórico! Último preço: ${formatBRL(histMatch.price)}.`, { type: 'success', duration: 3800 });
  } else {
    showToast(`EAN ${cleanEan} lido, mas não cadastrado no Open Food Facts; digite o nome.`, { type: 'info', duration: 3800 });
  }
}

function handleNFCeInput(rawPayload, { isDemo = false } = {}) {
  const parsed = parseNFCePayload(rawPayload, { isDemo });
  if (!parsed) {
    showToast('Não foi possível extrair uma chave de acesso de 44 dígitos válida.', { type: 'error' });
    return;
  }

  if (!isDemo) {
    const existsIdx = state.nfceReceipts.findIndex((r) => r.accessKey === parsed.accessKey);
    if (existsIdx !== -1) state.nfceReceipts.splice(existsIdx, 1);
    state.nfceReceipts.unshift(parsed);
    if (state.nfceReceipts.length > 30) state.nfceReceipts.pop();
    commitState({ skipRender: true });
  }

  const box = document.getElementById('nfce-result-box');
  if (box) {
    box.classList.remove('hidden-view');
    box.innerHTML = `
      <div class="p-4 rounded-2xl border-2 space-y-2.5" style="border-color: var(--accent); background: var(--accent-soft)">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <span class="inline-flex items-center gap-1.5 font-display font-extrabold text-sm text-primary">
            ${icon('check-circle', { size: 16 })}
            <span>${isDemo ? 'NFC-e de Exemplo (Teste)' : 'Chave NFC-e Extraída'}</span>
          </span>
          <div class="flex items-center gap-1.5">
            ${isDemo ? `<span class="badge-pending">Modo Teste</span>` : ''}
            <span class="badge-bought">${escapeHTML(parsed.uf)} • ${escapeHTML(parsed.modelo)}</span>
          </div>
        </div>
        <div class="text-xs text-primary space-y-1">
          <div><strong>Estado:</strong> ${escapeHTML(parsed.stateName)}</div>
          <div><strong>CNPJ Emissor:</strong> <span class="tabular-nums">${escapeHTML(parsed.cnpj)}</span></div>
          <div><strong>Número / Série:</strong> ${escapeHTML(String(parsed.numero))} / ${escapeHTML(String(parsed.serie))} • Emissão ${escapeHTML(parsed.emissionMonthYear)}</div>
          ${parsed.totalFromQR ? `<div><strong>Valor no QR Code:</strong> <span class="tabular-nums font-bold">${formatBRL(parsed.totalFromQR)}</span></div>` : ''}
          <div class="p-2 rounded-lg font-mono text-[11px] break-all mt-1" style="background: var(--bg-surface)">
            ${escapeHTML(formatAccessKey(parsed.accessKey))}
          </div>
        </div>
        <div class="flex flex-col sm:flex-row gap-2 pt-1">
          <a href="${escapeHTML(parsed.verifyUrl)}" target="_blank" rel="noopener noreferrer"
             class="touch-btn btn-primary text-xs flex-1 no-underline">
            ${icon('shield-check', { size: 15 })}
            <span>${isDemo ? `Abrir Portal SEFAZ (${escapeHTML(parsed.uf)})` : `Verificar Autenticidade na SEFAZ (${escapeHTML(parsed.uf)})`}</span>
          </a>
          <button type="button" data-action="copy-nfce-key" data-key="${escapeHTML(parsed.accessKey)}"
            class="touch-btn btn-secondary text-xs px-3">
            ${icon('copy', { size: 15 })}
            <span>Copiar Chave</span>
          </button>
        </div>
        <p class="text-[11px] text-secondary">
          ${
            isDemo
              ? 'Demonstração com chave fictícia estruturalmente válida. Ao escanear uma nota real, o botão abre diretamente a consulta pública da sua compra na SEFAZ estadual.'
              : `Abre o portal oficial da SEFAZ-${escapeHTML(parsed.uf)} em nova aba para validação autêntica sem bloqueio de CORS.`
          }
        </p>
      </div>
    `;
  }

  renderNfceHistory(document.getElementById('nfce-history-list'), state.nfceReceipts);
  showToast(
    isDemo
      ? 'NFC-e de exemplo decodificada! Veja como os dados da nota aparecem.'
      : `Chave NFC-e (${parsed.uf}) lida com sucesso!`,
    { type: 'success' }
  );
}

// =========================================================
// Event Listeners Binding
// =========================================================
function bindEvents() {
  document.querySelectorAll('.bottom-nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchNav(btn.dataset.nav));
  });

  document.getElementById('btn-header-theme')?.addEventListener('click', () => {
    const isDark = document.documentElement.classList.contains('dark');
    state.preferences.theme = isDark ? 'light' : 'dark';
    applyThemeAndAccent();
    commitState({ skipRender: true });
    if (ui.activeNav === 'history') renderHistorySection();
  });

  document.getElementById('subtab-list')?.addEventListener('click', () => {
    state.preferences.activeSubTab = 'list';
    ui.onlyPending = false;
    commitState();
  });
  document.getElementById('subtab-cart')?.addEventListener('click', () => {
    state.preferences.activeSubTab = 'cart';
    commitState();
  });

  document.getElementById('search-input')?.addEventListener('input', (e) => {
    ui.searchQuery = e.target.value;
    renderShopView();
  });

  document.getElementById('sort-select')?.addEventListener('change', (e) => {
    state.preferences.sortBy = e.target.value;
    commitState();
  });

  document.getElementById('btn-quick-ocr')?.addEventListener('click', () => {
    switchNav('scanner');
    switchScannerMode('ocr');
  });

  document.getElementById('fab-add-item')?.addEventListener('click', () => {
    openItemModal({ mode: state.preferences.activeSubTab || 'cart' });
  });

  document.getElementById('app-scroll-area')?.addEventListener('click', handleMainClick);

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal(backdrop.id);
    });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && ui.openModals.length > 0) {
      closeModal(ui.openModals[ui.openModals.length - 1]);
    }
  });

  // Item Modal events
  document.querySelectorAll('.item-target-btn').forEach((btn) => {
    btn.addEventListener('click', () => syncModalTargetUI(btn.dataset.itemTarget));
  });
  document.getElementById('item-name')?.addEventListener('input', (e) => {
    if (!document.getElementById('item-id').value) {
      const inferred = inferCategoryFromText(e.target.value);
      if (inferred !== 'outros') {
        document.getElementById('item-category').value = inferred;
      }
    }
    updateModalHistoryHint();
  });
  document.getElementById('item-price')?.addEventListener('input', (e) => {
    const val = parsePrice(e.target.value);
    if (val !== null && val > 0) {
      document.getElementById('item-price-pending').checked = false;
    }
    updateModalHistoryHint();
  });
  document.getElementById('item-price-pending')?.addEventListener('change', (e) => {
    if (e.target.checked) {
      document.getElementById('item-price').value = '';
    }
    updateModalHistoryHint();
  });
  document.getElementById('btn-modal-lookup-ean')?.addEventListener('click', async () => {
    const ean = document.getElementById('item-ean').value.replace(/\D/g, '');
    if (ean.length < 8) {
      showToast('Digite um EAN-13 válido para buscar.', { type: 'warning' });
      return;
    }
    showToast('Consultando Open Food Facts...', { type: 'info', duration: 2000 });
    const [hist, off] = await Promise.all([
      Promise.resolve(findLastHistoricalPrice(state.history, { ean })),
      lookupOpenFoodFacts(ean),
    ]);
    if (off?.name) {
      document.getElementById('item-name').value = off.name;
      document.getElementById('item-category').value = off.category || 'outros';
      showToast(`Encontrado: ${off.name}`, { type: 'success' });
    } else if (hist?.name) {
      document.getElementById('item-name').value = hist.name;
      showToast('Encontrado no seu histórico local!', { type: 'success' });
    } else {
      showToast('Código não encontrado na base aberta.', { type: 'warning' });
    }
    updateModalHistoryHint();
  });
  document.getElementById('item-form')?.addEventListener('submit', handleSaveItem);

  // Price Check Modal events
  document.getElementById('price-check-form')?.addEventListener('submit', handlePriceCheckSave);
  document.getElementById('btn-pc-skip')?.addEventListener('click', () => {
    ui.priceCheckIndex += 1;
    renderCurrentPriceCheckItem();
  });

  // Store & Budget Modal
  document.getElementById('store-budget-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    state.storeName = document.getElementById('input-store-name').value.trim();
    const b = parsePrice(document.getElementById('input-budget').value);
    state.budget = b !== null ? b : 0;
    closeModal('modal-store-budget');
    commitState();
    showToast('Estabelecimento e orçamento atualizados!', { type: 'success' });
  });

  // Export Modal buttons
  document.getElementById('btn-export-pdf')?.addEventListener('click', () => {
    closeModal('modal-export');
    if (!state.cartItems.length) {
      showToast('O carrinho está vazio para gerar o PDF.', { type: 'warning' });
      return;
    }
    guardPendingPricesBeforeAction('gerar o relatório em PDF', async () => {
      try {
        showToast('Gerando relatório em PDF...', { type: 'info' });
        await generateShoppingPDF({
          storeName: state.storeName || 'Supermercado',
          date: new Date().toISOString(),
          budget: state.budget,
          items: state.cartItems,
          history: state.history,
          accentHex: state.preferences.accentColor || '#059669',
        });
        showToast('Balanço em PDF baixado!', { type: 'success' });
      } catch (err) {
        showToast(err.message || 'Erro ao gerar PDF.', { type: 'error' });
      }
    });
  });

  document.getElementById('btn-export-wa-list')?.addEventListener('click', () => {
    if (!state.listItems.length) {
      showToast('Sua lista está vazia.', { type: 'warning' });
      return;
    }
    const text = formatItemsForShare({ items: state.listItems, mode: 'list', storeName: state.storeName, budget: state.budget });
    openWhatsAppShare(text);
    closeModal('modal-export');
  });

  document.getElementById('btn-export-wa-cart')?.addEventListener('click', () => {
    if (!state.cartItems.length) {
      showToast('Seu carrinho está vazio.', { type: 'warning' });
      return;
    }
    const text = formatItemsForShare({ items: state.cartItems, mode: 'cart', storeName: state.storeName, budget: state.budget });
    openWhatsAppShare(text);
    closeModal('modal-export');
  });

  document.getElementById('btn-export-copy')?.addEventListener('click', async () => {
    const mode = state.preferences.activeSubTab || 'cart';
    const items = mode === 'cart' ? state.cartItems : state.listItems;
    if (!items.length) {
      showToast('Não há itens para copiar.', { type: 'warning' });
      return;
    }
    const text = formatItemsForShare({ items, mode, storeName: state.storeName, budget: state.budget });
    await copyToClipboard(text);
    closeModal('modal-export');
    showToast('Texto copiado para a área de transferência!', { type: 'success' });
  });

  document.getElementById('btn-export-txt')?.addEventListener('click', () => {
    const mode = state.preferences.activeSubTab || 'cart';
    const items = mode === 'cart' ? state.cartItems : state.listItems;
    if (!items.length) {
      showToast('Não há itens para baixar.', { type: 'warning' });
      return;
    }
    const text = formatItemsForShare({ items, mode, storeName: state.storeName, budget: state.budget });
    downloadTextFile(text, `cestasmart-${mode}-${new Date().toISOString().slice(0, 10)}.txt`);
    closeModal('modal-export');
    showToast('Arquivo .txt baixado!', { type: 'success' });
  });

  document.getElementById('btn-export-native-share')?.addEventListener('click', async () => {
    const mode = state.preferences.activeSubTab || 'cart';
    const items = mode === 'cart' ? state.cartItems : state.listItems;
    if (!items.length) {
      showToast('Não há itens para compartilhar.', { type: 'warning' });
      return;
    }
    const text = formatItemsForShare({ items, mode, storeName: state.storeName, budget: state.budget });
    if (navigator.share) {
      try {
        await navigator.share({ title: 'CestaSmart', text });
        closeModal('modal-export');
        return;
      } catch {
        // user canceled share
      }
    }
    await copyToClipboard(text);
    closeModal('modal-export');
    showToast('Compartilhamento nativo indisponível; texto copiado!', { type: 'info' });
  });

  // Confirmation Modal actions
  document.getElementById('btn-confirm-cancel')?.addEventListener('click', () => closeModal('modal-confirm'));
  document.getElementById('btn-confirm-ok')?.addEventListener('click', () => {
    const cb = ui.confirmCallbacks?.onOk;
    closeModal('modal-confirm');
    if (cb) cb();
  });
  document.getElementById('btn-confirm-alt')?.addEventListener('click', () => {
    const cb = ui.confirmCallbacks?.onAlt;
    closeModal('modal-confirm');
    if (cb) cb();
  });

  // Scanner Mode Switcher & Camera Controls
  document.querySelectorAll('.scanner-mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchScannerMode(btn.dataset.scannerMode));
  });

  document.getElementById('btn-ocr-to-barcode')?.addEventListener('click', () => {
    switchScannerMode('barcode');
  });

  document.getElementById('btn-ocr-start')?.addEventListener('click', handleStartOCRCamera);
  document.getElementById('btn-ocr-stop')?.addEventListener('click', stopAllCameraTools);
  document.getElementById('btn-ocr-capture')?.addEventListener('click', () => {
    const capture = captureFrameForOCR(document.getElementById('ocr-video'));
    runOCRProcess(capture);
  });
  document.getElementById('ocr-file-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const prepared = await prepareFileForOCR(file);
        await runOCRProcess(prepared);
      } catch (err) {
        showToast(err.message || 'Erro ao preparar imagem.', { type: 'error' });
      }
    }
    e.target.value = '';
  });

  // Barcode controls
  document.getElementById('btn-barcode-start')?.addEventListener('click', async () => {
    try {
      document.getElementById('btn-barcode-start').classList.add('hidden-view');
      document.getElementById('btn-barcode-stop').classList.remove('hidden-view');
      await startCodeScanner('barcode-reader', {
        mode: 'barcode',
        onSuccess: (decodedText) => {
          stopAllCameraTools();
          handleEANLookupAndOpenModal(decodedText);
        },
      });
    } catch (err) {
      stopAllCameraTools();
      showToast(err.message || 'Erro ao iniciar scanner de barras.', { type: 'error' });
    }
  });
  document.getElementById('btn-barcode-stop')?.addEventListener('click', stopAllCameraTools);
  document.getElementById('barcode-file-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const code = await scanCodeFromFile('barcode-reader', file);
      handleEANLookupAndOpenModal(code);
    } catch {
      showToast('Nenhum código de barras identificado na imagem.', { type: 'warning' });
    }
    e.target.value = '';
  });
  document.getElementById('manual-ean-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = document.getElementById('manual-ean-input').value.trim();
    handleEANLookupAndOpenModal(val);
    document.getElementById('manual-ean-input').value = '';
  });

  // NFC-e controls
  document.getElementById('btn-nfce-start')?.addEventListener('click', async () => {
    try {
      document.getElementById('btn-nfce-start').classList.add('hidden-view');
      document.getElementById('btn-nfce-stop').classList.remove('hidden-view');
      await startCodeScanner('nfce-reader', {
        mode: 'nfce',
        onSuccess: (decodedText) => {
          stopAllCameraTools();
          handleNFCeInput(decodedText);
        },
      });
    } catch (err) {
      stopAllCameraTools();
      showToast(err.message || 'Erro ao iniciar leitor de QR Code.', { type: 'error' });
    }
  });
  document.getElementById('btn-nfce-stop')?.addEventListener('click', stopAllCameraTools);
  document.getElementById('nfce-file-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await scanCodeFromFile('nfce-reader', file);
      handleNFCeInput(text);
    } catch {
      showToast('Nenhum QR Code encontrado na imagem.', { type: 'warning' });
    }
    e.target.value = '';
  });
  document.getElementById('manual-nfce-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = document.getElementById('manual-nfce-input').value.trim();
    handleNFCeInput(val);
    document.getElementById('manual-nfce-input').value = '';
  });
  document.getElementById('btn-demo-nfce')?.addEventListener('click', () => {
    handleNFCeInput(SAMPLE_NFCE_PAYLOAD, { isDemo: true });
  });

  // Settings: Theme, Accent & Contrast
  document.querySelectorAll('.theme-choice-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.preferences.theme = btn.dataset.themeChoice;
      applyThemeAndAccent();
      commitState({ skipRender: true });
    });
  });

  document.getElementById('accent-swatches')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-accent-hex]');
    if (!btn) return;
    state.preferences.accentColor = btn.dataset.accentHex;
    applyThemeAndAccent();
    commitState({ skipRender: true });
  });

  document.getElementById('custom-accent-picker')?.addEventListener('input', (e) => {
    state.preferences.accentColor = e.target.value;
    applyThemeAndAccent();
    commitState({ skipRender: true });
  });

  document.getElementById('toggle-high-contrast')?.addEventListener('change', (e) => {
    state.preferences.highContrast = e.target.checked;
    applyThemeAndAccent();
    commitState({ skipRender: true });
  });

  // Settings: Local Backup & Reset
  document.getElementById('btn-backup-export')?.addEventListener('click', () => {
    const json = exportStateBackup(state);
    downloadTextFile(json, `cestasmart-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
    showToast('Backup JSON baixado!', { type: 'success' });
  });

  document.getElementById('backup-import-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseStateBackup(text);
      state = imported;
      applyThemeAndAccent();
      await commitState();
      showToast('Backup restaurado com sucesso!', { type: 'success' });
    } catch {
      showToast('Arquivo de backup inválido.', { type: 'error' });
    }
    e.target.value = '';
  });

  document.getElementById('btn-reset-all')?.addEventListener('click', () => {
    openConfirmModal({
      title: 'Zerar todos os dados?',
      message: 'Isso apagará sua lista, carrinho, histórico de compras e notas verificadas neste dispositivo.',
      okLabel: 'Sim, zerar tudo',
      okClass: 'btn-danger',
      onOk: () => {
        const prefs = { ...state.preferences };
        state = getDefaultState();
        state.preferences = prefs;
        commitState();
        showToast('Todos os dados locais foram apagados.', { type: 'info' });
      },
    });
  });
}

// =========================================================
// Delegated Main Click Handler
// =========================================================
async function handleMainClick(e) {
  const catChip = e.target.closest('[data-filter-cat]');
  if (catChip) {
    ui.activeCategory = catChip.dataset.filterCat;
    ui.onlyPending = false;
    renderShopView();
    return;
  }

  const pendChip = e.target.closest('[data-filter-pending]');
  if (pendChip) {
    ui.onlyPending = !ui.onlyPending;
    renderShopView();
    return;
  }

  const actionEl = e.target.closest('[data-action]');
  if (!actionEl) return;

  const { action, id, mode, key } = actionEl.dataset;

  switch (action) {
    case 'open-store-budget': {
      document.getElementById('input-store-name').value = state.storeName || '';
      document.getElementById('input-budget').value = state.budget > 0 ? formatInputPrice(state.budget) : '';
      const stores = getKnownStores(state.history, state.storeName);
      const chipsWrap = document.getElementById('known-stores-chips');
      if (chipsWrap) {
        chipsWrap.innerHTML = stores
          .slice(0, 6)
          .map(
            (s) =>
              `<button type="button" class="chip-pill text-xs" data-pick-store="${escapeHTML(s)}">${icon('store', { size: 13 })}<span>${escapeHTML(s)}</span></button>`
          )
          .join('');
        chipsWrap.querySelectorAll('[data-pick-store]').forEach((b) => {
          b.addEventListener('click', () => {
            document.getElementById('input-store-name').value = b.dataset.pickStore;
          });
        });
      }
      openModal('modal-store-budget');
      break;
    }

    case 'finish-shopping':
      startFinishShoppingFlow();
      break;

    case 'open-export':
      openModal('modal-export');
      break;

    case 'open-clear-active': {
      const currentMode = state.preferences.activeSubTab || 'cart';
      promptClearCollection(currentMode);
      break;
    }

    case 'clear-list':
      promptClearCollection('list');
      break;

    case 'clear-cart':
      promptClearCollection('cart');
      break;

    case 'open-price-check':
      openPriceCheckModal();
      break;

    case 'quick-price-item':
      openPriceCheckModal(id);
      break;

    case 'open-add-item':
      openItemModal({ mode: state.preferences.activeSubTab || 'cart' });
      break;

    case 'goto-ocr':
      switchNav('scanner');
      switchScannerMode('ocr');
      break;

    case 'reset-filters': {
      ui.searchQuery = '';
      ui.activeCategory = 'all';
      ui.onlyPending = false;
      const si = document.getElementById('search-input');
      if (si) si.value = '';
      renderShopView();
      break;
    }

    case 'load-sample': {
      const sample = createSampleState();
      state.storeName = sample.storeName;
      state.budget = sample.budget;
      state.listItems = sample.listItems;
      state.cartItems = sample.cartItems;
      state.history = sample.history;
      commitState();
      showToast('Dados de exemplo carregados! Explore preços pendentes, variações e gráficos.', { type: 'success', duration: 4000 });
      break;
    }

    case 'inc-qty':
    case 'dec-qty': {
      const arr = mode === 'list' ? state.listItems : state.cartItems;
      const item = arr.find((i) => i.id === id);
      if (!item) return;
      const step = item.unit === 'kg' || item.unit === 'L' ? 0.5 : 1;
      const current = Number(item.quantity) || 1;
      const next = action === 'inc-qty' ? current + step : Math.max(step, current - step);
      item.quantity = Math.round(next * 1000) / 1000;
      commitState();
      break;
    }

    case 'edit-item': {
      const arr = mode === 'list' ? state.listItems : state.cartItems;
      const item = arr.find((i) => i.id === id);
      if (!item) return;
      openItemModal({ ...item, mode });
      break;
    }

    case 'delete-item': {
      const arrKey = mode === 'list' ? 'listItems' : 'cartItems';
      const removed = state[arrKey].find((i) => i.id === id);
      if (!removed) return;
      state[arrKey] = state[arrKey].filter((i) => i.id !== id);
      commitState();
      showToast(`"${removed.name}" removido.`, {
        type: 'info',
        actionLabel: 'Desfazer',
        onAction: () => {
          state[arrKey].unshift(removed);
          commitState();
        },
      });
      break;
    }

    case 'toggle-list-bought': {
      const item = state.listItems.find((i) => i.id === id);
      if (!item) return;
      item.bought = !item.bought;
      commitState();
      break;
    }

    case 'move-list-to-cart': {
      const listItem = state.listItems.find((i) => i.id === id);
      if (!listItem) return;
      const last = findLastHistoricalPrice(state.history, { name: listItem.name, ean: listItem.ean });
      openItemModal({
        mode: 'cart',
        name: listItem.name,
        price: listItem.price,
        pricePending: !listItem.price,
        estimatedPrice: last?.price ?? listItem.price ?? null,
        quantity: listItem.quantity,
        unit: listItem.unit,
        category: listItem.category,
        ean: listItem.ean,
        listItemId: listItem.id,
        title: 'Colocar no Carrinho',
      });
      break;
    }

    case 'export-history-pdf': {
      const trip = state.history.find((h) => h.id === id);
      if (!trip) return;
      try {
        showToast('Gerando PDF da compra...', { type: 'info' });
        await generateShoppingPDF({
          storeName: trip.storeName,
          date: trip.date,
          budget: trip.budget,
          items: trip.items,
          history: state.history.filter((h) => h.id !== trip.id),
          accentHex: state.preferences.accentColor || '#059669',
        });
        showToast('PDF baixado!', { type: 'success' });
      } catch (err) {
        showToast(err.message || 'Erro ao gerar PDF.', { type: 'error' });
      }
      break;
    }

    case 'reuse-history': {
      const trip = state.history.find((h) => h.id === id);
      if (!trip) return;
      let added = 0;
      for (const it of trip.items || []) {
        const exists = state.listItems.some((l) => normalizeText(l.name) === normalizeText(it.name));
        if (!exists) {
          state.listItems.push({
            id: uid('list'),
            name: it.name,
            quantity: it.quantity || 1,
            unit: it.unit || 'un',
            price: it.price || null,
            category: it.category || 'outros',
            ean: it.ean || '',
            bought: false,
            createdAt: Date.now(),
          });
          added += 1;
        }
      }
      state.preferences.activeSubTab = 'list';
      commitState();
      switchNav('shop');
      showToast(`${added} item(ns) copiados para Minha Lista!`, { type: 'success' });
      break;
    }

    case 'delete-history': {
      const trip = state.history.find((h) => h.id === id);
      if (!trip) return;
      openConfirmModal({
        title: 'Excluir compra do histórico?',
        message: `Deseja remover o registro de "${trip.storeName}" (${formatBRL(trip.total)})?`,
        okLabel: 'Excluir',
        okClass: 'btn-danger',
        onOk: () => {
          state.history = state.history.filter((h) => h.id !== id);
          commitState();
          renderHistorySection();
          showToast('Registro excluído do histórico.', { type: 'info' });
        },
      });
      break;
    }

    case 'copy-nfce-key': {
      if (!key) return;
      await copyToClipboard(key);
      showToast('Chave de 44 dígitos copiada!', { type: 'success' });
      break;
    }

    default:
      break;
  }
}

function promptClearCollection(mode) {
  const isCart = mode === 'cart';
  const count = isCart ? state.cartItems.length : state.listItems.length;
  if (count === 0) {
    showToast(isCart ? 'Seu carrinho já está vazio.' : 'Sua lista já está vazia.', { type: 'info' });
    return;
  }

  openConfirmModal({
    title: isCart ? 'Limpar Meu Carrinho?' : 'Limpar Minha Lista?',
    message: `Tem certeza que deseja apagar todos os ${count} item(ns) de ${isCart ? 'Meu Carrinho' : 'Minha Lista'}? Esta ação não pode ser desfeita.`,
    okLabel: isCart ? 'Sim, limpar carrinho' : 'Sim, limpar lista',
    okClass: 'btn-danger',
    onOk: () => {
      if (isCart) state.cartItems = [];
      else state.listItems = [];
      ui.onlyPending = false;
      commitState();
      showToast(isCart ? 'Carrinho limpo com sucesso.' : 'Lista limpa com sucesso.', { type: 'info' });
    },
  });
}
