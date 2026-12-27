import { inferCategoryFromText } from '../config/constants.js';
import { parsePrice } from '../ui/formatters.js';

const TESSERACT_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';

let tesseractPromise = null;

function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (tesseractPromise) return tesseractPromise;

  tesseractPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = TESSERACT_CDN;
    script.async = true;
    script.onload = () => {
      if (window.Tesseract) resolve(window.Tesseract);
      else reject(new Error('Falha ao carregar Tesseract.js'));
    };
    script.onerror = () => {
      tesseractPromise = null;
      reject(new Error('Não foi possível baixar a biblioteca de OCR. Verifique sua conexão.'));
    };
    document.head.appendChild(script);
  });

  return tesseractPromise;
}

/**
 * Starts rear camera stream onto a <video> element using MediaDevices API.
 */
export async function startCameraStream(videoEl) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('Câmera indisponível neste navegador. Use a opção "Enviar foto da etiqueta".');
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: { ideal: 'environment' },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
    audio: false,
  });

  videoEl.srcObject = stream;
  await videoEl.play();
  return stream;
}

export function stopCameraStream(stream, videoEl) {
  if (stream) {
    stream.getTracks().forEach((t) => t.stop());
  }
  if (videoEl) {
    videoEl.srcObject = null;
  }
}

/**
 * Captures the central label region from a video frame and applies light
 * contrast enhancement for better shelf-tag OCR accuracy.
 */
export function captureFrameForOCR(videoEl) {
  const vw = videoEl.videoWidth || 1280;
  const vh = videoEl.videoHeight || 720;

  // Crop central 85% width x 58% height matching the visual viewfinder guide
  const sx = Math.round(vw * 0.075);
  const sy = Math.round(vh * 0.21);
  const sw = Math.round(vw * 0.85);
  const sh = Math.round(vh * 0.58);

  const canvas = document.createElement('canvas');
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, sw, sh);

  enhanceContrast(ctx, sw, sh);
  return canvas;
}

function enhanceContrast(ctx, w, h) {
  try {
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const factor = 1.35;
    for (let i = 0; i < data.length; i += 4) {
      // Luminance grayscale + moderate contrast stretch
      const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const adjusted = Math.max(0, Math.min(255, (gray - 128) * factor + 128));
      data[i] = adjusted;
      data[i + 1] = adjusted;
      data[i + 2] = adjusted;
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    // ignore canvas security/processing error
  }
}

/**
 * Runs Tesseract.js OCR (Portuguese) on a Canvas, File, Blob, or Image source.
 */
export async function recognizeShelfLabel(imageSource, onProgress = () => {}) {
  onProgress({ status: 'Carregando motor OCR...', progress: 0.1 });
  const Tesseract = await loadTesseract();

  onProgress({ status: 'Lendo etiqueta...', progress: 0.25 });
  const result = await Tesseract.recognize(imageSource, 'por', {
    logger: (m) => {
      if (m.status === 'loading tesseract core' || m.status === 'loading language traineddata') {
        onProgress({ status: 'Baixando modelo de idioma PT-BR...', progress: Math.max(0.2, (m.progress || 0) * 0.5) });
      } else if (m.status === 'recognizing text') {
        onProgress({ status: 'Reconhecendo nome e preço...', progress: 0.5 + (m.progress || 0) * 0.5 });
      }
    },
  });

  const rawText = result?.data?.text || '';
  const parsed = parseShelfLabelText(rawText);
  return {
    rawText,
    ...parsed,
  };
}

/**
 * Extracts the most likely Brazilian product name and unit price from noisy OCR shelf-tag text.
 */
export function parseShelfLabelText(rawText = '') {
  const lines = String(rawText)
    .split(/\r?\n/)
    .map((l) => l.replace(/[|_~`^*]+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((l) => l.length >= 2);

  // Extract price candidates: prioritize explicit "R$" then decimal patterns like "12,90"
  const priceCandidates = [];
  const rsRegex = /R\s*\$\s*(\d{1,4}(?:[.,]\d{2}))/gi;
  const genericPriceRegex = /\b(\d{1,4}[.,]\d{2})\b/g;

  for (const line of lines) {
    const isPerKgNote = /(\/\s*kg|por\s+kg|100\s*g|100\s*ml)/i.test(line);
    let m;
    while ((m = rsRegex.exec(line)) !== null) {
      const val = parsePrice(m[1]);
      if (val !== null && val > 0 && val < 5000) {
        priceCandidates.push({ value: val, priority: isPerKgNote ? 2 : 5 });
      }
    }
    while ((m = genericPriceRegex.exec(line)) !== null) {
      const val = parsePrice(m[1]);
      if (val !== null && val > 0 && val < 5000) {
        // Avoid duplicating exact same value already captured with higher priority
        if (!priceCandidates.some((c) => c.value === val && c.priority >= 4)) {
          priceCandidates.push({ value: val, priority: isPerKgNote ? 1 : 3 });
        }
      }
    }
  }

  // Sort by highest priority first, then prefer reasonable non-tiny price
  priceCandidates.sort((a, b) => b.priority - a.priority || b.value - a.value);
  const price = priceCandidates.length ? priceCandidates[0].value : null;

  // Extract cleanest product name candidate
  const noiseRegex = /^(oferta|promocao|promoção|preco|preço|clube|leve|pague|validade|val\.|cod\.|código|ean|r\$|\d+[\s.,/]*\d*|unid|unidade|atacado|varejo|a partir)$/i;
  const nameLines = [];
  for (const line of lines) {
    const withoutPrices = line
      .replace(/R\s*\$\s*\d+(?:[.,]\d{1,2})?/gi, '')
      .replace(/\b\d{8,14}\b/g, '') // remove barcodes
      .replace(/\b\d{1,4}[.,]\d{2}\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (withoutPrices.length < 3) continue;
    if (noiseRegex.test(withoutPrices)) continue;
    const alphaCount = (withoutPrices.match(/[A-Za-zÀ-ÿ]/g) || []).length;
    if (alphaCount < 3) continue;
    nameLines.push(withoutPrices);
  }

  // Combine top 1-2 meaningful lines cleanly
  let name = '';
  if (nameLines.length) {
    const primary = nameLines[0];
    const secondary = nameLines[1] && primary.length < 18 ? ` ${nameLines[1]}` : '';
    name = `${primary}${secondary}`.slice(0, 64).trim();
    // Convert ALL CAPS shelf text to readable Title Case
    if (name === name.toUpperCase()) {
      name = toReadableCase(name);
    }
  }

  const category = inferCategoryFromText(name);
  return { name, price, category };
}

function toReadableCase(str) {
  const minor = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'com', 'sem', 'em', 'para', 'tipo']);
  return str
    .toLowerCase()
    .split(' ')
    .map((word, idx) => {
      if (idx > 0 && minor.has(word)) return word;
      if (/^\d+(g|kg|ml|l|un)$/i.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}
