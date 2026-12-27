import { SEFAZ_UF_PORTALS, inferCategoryFromText } from '../config/constants.js';
import { formatCNPJ, parsePrice } from '../ui/formatters.js';

const HTML5_QRCODE_CDN = 'https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js';

let qrLibPromise = null;
let activeScanner = null;

function loadHtml5Qrcode() {
  if (window.Html5Qrcode) return Promise.resolve(window.Html5Qrcode);
  if (qrLibPromise) return qrLibPromise;

  qrLibPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = HTML5_QRCODE_CDN;
    script.async = true;
    script.onload = () => {
      if (window.Html5Qrcode) resolve(window.Html5Qrcode);
      else reject(new Error('Falha ao carregar html5-qrcode.'));
    };
    script.onerror = () => {
      qrLibPromise = null;
      reject(new Error('Não foi possível carregar o leitor de QR/Código de Barras. Verifique sua conexão.'));
    };
    document.head.appendChild(script);
  });

  return qrLibPromise;
}

export async function startCodeScanner(elementId, { mode = 'barcode', onSuccess } = {}) {
  await stopCodeScanner();
  const Html5Qrcode = await loadHtml5Qrcode();
  // Enable native BarcodeDetector when browser supports it (much faster/more accurate on Android Chrome)
  const scanner = new Html5Qrcode(elementId, {
    experimentalFeatures: { useBarCodeDetectorIfSupported: true },
    verbose: false,
  });
  activeScanner = scanner;

  const formats = window.Html5QrcodeSupportedFormats
    ? mode === 'nfce'
      ? [
          window.Html5QrcodeSupportedFormats.QR_CODE,
          window.Html5QrcodeSupportedFormats.CODE_128,
        ]
      : [
          window.Html5QrcodeSupportedFormats.EAN_13,
          window.Html5QrcodeSupportedFormats.EAN_8,
          window.Html5QrcodeSupportedFormats.UPC_A,
          window.Html5QrcodeSupportedFormats.UPC_E,
          window.Html5QrcodeSupportedFormats.CODE_128,
        ]
    : undefined;

  const config = {
    fps: 12,
    qrbox: (viewfinderWidth, viewfinderHeight) => {
      if (mode === 'nfce') {
        const size = Math.min(250, Math.round(Math.min(viewfinderWidth, viewfinderHeight) * 0.72));
        return { width: size, height: size };
      }
      return {
        width: Math.min(300, Math.round(viewfinderWidth * 0.86)),
        height: Math.min(130, Math.round(viewfinderHeight * 0.44)),
      };
    },
    aspectRatio: 1.333,
    formatsToSupport: formats,
  };

  await scanner.start(
    { facingMode: 'environment' },
    config,
    (decodedText, decodedResult) => {
      if (onSuccess) onSuccess(decodedText, decodedResult);
    },
    () => {
      // ignore per-frame scan misses
    }
  );

  return scanner;
}

export async function scanCodeFromFile(elementId, file) {
  await stopCodeScanner();
  const Html5Qrcode = await loadHtml5Qrcode();
  const scanner = new Html5Qrcode(elementId, {
    experimentalFeatures: { useBarCodeDetectorIfSupported: true },
    verbose: false,
  });
  try {
    const result = await scanner.scanFile(file, true);
    return result;
  } finally {
    try {
      scanner.clear();
    } catch {
      // ignore
    }
  }
}

export async function stopCodeScanner() {
  if (!activeScanner) return;
  const current = activeScanner;
  activeScanner = null;
  try {
    if (current.isScanning) {
      await current.stop();
    }
  } catch {
    // ignore stop errors
  }
  try {
    current.clear();
  } catch {
    // ignore clear errors
  }
}

/**
 * Queries Open Food Facts Brazil first (better PT-BR product names for Brazilian groceries),
 * falling back to world.openfoodfacts.org.
 */
export async function lookupOpenFoodFacts(ean) {
  const clean = String(ean || '').replace(/\D/g, '');
  if (clean.length < 8 || clean.length > 14) return null;

  const fields = 'product_name,product_name_pt,generic_name_pt,brands,quantity,categories_tags,categories';
  const endpoints = [
    `https://br.openfoodfacts.org/api/v2/product/${encodeURIComponent(clean)}.json?fields=${fields}`,
    `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(clean)}.json?fields=${fields}`,
  ];

  for (const url of endpoints) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) continue;
      const data = await res.json();
      if (!data || data.status !== 1 || !data.product) continue;

      const p = data.product;
      const baseName = (p.product_name_pt || p.product_name || p.generic_name_pt || '').trim();
      const brand = (p.brands || '').split(',')[0].trim();
      const qty = (p.quantity || '').trim();

      if (!baseName) continue;

      const parts = [baseName];
      if (brand && !baseName.toLowerCase().includes(brand.toLowerCase())) {
        parts.push(brand);
      }
      if (qty && !baseName.toLowerCase().includes(qty.toLowerCase())) {
        parts.push(qty);
      }

      const fullName = parts.join(' ').replace(/\s+/g, ' ').trim();
      const catSource = `${fullName} ${p.categories || ''} ${(p.categories_tags || []).join(' ')}`;
      const category = mapOpenFoodFactsCategory(catSource);

      return {
        ean: clean,
        name: fullName,
        brand,
        quantityLabel: qty,
        category,
        source: 'Open Food Facts',
      };
    } catch {
      // try next endpoint
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}

function mapOpenFoodFactsCategory(text = '') {
  const lower = text.toLowerCase();
  if (/beverages|drinks|juices|sodas|waters|beers|wines/.test(lower)) return 'bebidas';
  if (/dairies|milks|cheeses|yogurts|butters|manteiga/.test(lower)) return 'laticinios';
  if (/meats|poultries|beef|chicken|fish|seafood/.test(lower)) return 'acougue';
  if (/fruits|vegetables|produce/.test(lower)) return 'hortifruti';
  if (/breads|bakeries|biscuits|cakes|pastries/.test(lower)) return 'padaria';
  if (/frozen|ice-creams|pizzas/.test(lower)) return 'congelados';
  if (/cleaning|detergents/.test(lower)) return 'limpeza';
  if (/hygiene|shampoos|soaps|cosmetics/.test(lower)) return 'higiene';
  return inferCategoryFromText(text);
}

/**
 * Sample structurally valid NFC-e QR URL for users who want to test the
 * NFC-e extraction and SEFAZ verification flow without a physical receipt.
 */
export const SAMPLE_NFCE_PAYLOAD =
  'https://www.nfce.fazenda.sp.gov.br/NFCeConsultaPublica/Paginas/ConsultaQRCode.aspx?p=35261212345678000199650010000482191000482193|2|1|1|DEMO1234567890&vNF=142.85';

/**
 * Parses an NFC-e / NF-e QR Code URL or raw 44-digit access key.
 */
export function parseNFCePayload(rawInput = '', { isDemo = false } = {}) {
  const raw = String(rawInput || '').trim();
  if (!raw) return null;

  let accessKey = '';
  let scannedUrl = '';
  let totalFromQR = null;

  if (/^https?:\/\//i.test(raw)) {
    scannedUrl = raw;
    try {
      const parsedUrl = new URL(raw);
      const pParam = parsedUrl.searchParams.get('p') || '';
      const chParam = parsedUrl.searchParams.get('chNFe') || parsedUrl.searchParams.get('chave') || '';
      const vNFParam = parsedUrl.searchParams.get('vNF');
      if (vNFParam) totalFromQR = parsePrice(vNFParam);

      const candidate = pParam.split('|')[0] || chParam;
      const digitsFromParam = candidate.replace(/\D/g, '');
      if (digitsFromParam.length >= 44) {
        accessKey = digitsFromParam.slice(0, 44);
      }
    } catch {
      // Fallback to regex scan below
    }
  }

  if (!accessKey) {
    const match = raw.replace(/[\s.-]/g, '').match(/(\d{44})/);
    if (match) accessKey = match[1];
  }

  if (!accessKey || accessKey.length !== 44) {
    return null;
  }

  const cUF = accessKey.slice(0, 2);
  const yy = accessKey.slice(2, 4);
  const mm = accessKey.slice(4, 6);
  const cnpjRaw = accessKey.slice(6, 20);
  const modelo = accessKey.slice(20, 22);
  const serie = parseInt(accessKey.slice(22, 25), 10);
  const numero = parseInt(accessKey.slice(25, 34), 10);

  const portal = SEFAZ_UF_PORTALS[cUF] || {
    uf: 'BR',
    name: 'Portal Nacional',
    url: 'https://www.nfe.fazenda.gov.br/portal/consultaRecaptcha.aspx',
  };

  let verifyUrl = portal.url;
  let isDirectQRUrl = false;
  if (scannedUrl && !isDemo) {
    try {
      const u = new URL(scannedUrl);
      if (/\.(gov\.br|sefaz|fazenda|sefa|sefin|sef)\b/i.test(u.hostname)) {
        verifyUrl = scannedUrl;
        isDirectQRUrl = true;
      }
    } catch {
      // fallback to state portal
    }
  }

  return {
    accessKey,
    uf: portal.uf,
    stateName: portal.name,
    emissionMonthYear: `${mm}/20${yy}`,
    cnpj: formatCNPJ(cnpjRaw),
    modelo: modelo === '65' ? 'NFC-e (65)' : modelo === '55' ? 'NF-e (55)' : `Mod. ${modelo}`,
    serie: Number.isFinite(serie) ? serie : 0,
    numero: Number.isFinite(numero) ? numero : 0,
    totalFromQR,
    verifyUrl,
    portalUrl: portal.url,
    isDirectQRUrl,
    isDemo,
    scannedAt: new Date().toISOString(),
  };
}
