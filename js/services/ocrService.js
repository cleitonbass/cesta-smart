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
 * Starts rear camera stream onto a <video> element using MediaDevices API,
 * requesting high resolution and continuous autofocus when supported.
 */
export async function startCameraStream(videoEl) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('Câmera indisponível neste navegador. Use a opção "Foto da Galeria".');
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: { ideal: 'environment' },
      width: { ideal: 1920 },
      height: { ideal: 1080 },
      focusMode: { ideal: 'continuous' },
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
 * Captures the central label region from a video frame, upscales if small,
 * normalizes contrast, and returns both the processed OCR canvas and a clean preview DataURL.
 */
export function captureFrameForOCR(videoEl) {
  const vw = videoEl.videoWidth || 1280;
  const vh = videoEl.videoHeight || 720;

  // Crop central 85% width x 58% height matching the visual viewfinder guide
  const sx = Math.round(vw * 0.075);
  const sy = Math.round(vh * 0.21);
  const sw = Math.round(vw * 0.85);
  const sh = Math.round(vh * 0.58);

  const previewCanvas = document.createElement('canvas');
  previewCanvas.width = sw;
  previewCanvas.height = sh;
  previewCanvas.getContext('2d').drawImage(videoEl, sx, sy, sw, sh, 0, 0, sw, sh);

  const processedCanvas = preprocessCanvasForOCR(previewCanvas);
  let previewDataUrl = '';
  try {
    previewDataUrl = previewCanvas.toDataURL('image/jpeg', 0.72);
  } catch {
    previewDataUrl = '';
  }

  return { canvas: processedCanvas, previewDataUrl };
}

/**
 * Loads an uploaded image File/Blob onto an offscreen canvas and applies
 * the same preprocessing pipeline used for live camera captures.
 */
export async function prepareFileForOCR(file) {
  const img = await loadImageFromBlob(file);
  const srcCanvas = document.createElement('canvas');
  const maxDim = 1600;
  const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
  srcCanvas.width = Math.max(1, Math.round(img.width * scale));
  srcCanvas.height = Math.max(1, Math.round(img.height * scale));
  srcCanvas.getContext('2d').drawImage(img, 0, 0, srcCanvas.width, srcCanvas.height);

  const processedCanvas = preprocessCanvasForOCR(srcCanvas);
  let previewDataUrl = '';
  try {
    previewDataUrl = srcCanvas.toDataURL('image/jpeg', 0.72);
  } catch {
    previewDataUrl = '';
  }

  return { canvas: processedCanvas, previewDataUrl };
}

function loadImageFromBlob(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Não foi possível abrir a imagem selecionada.'));
    };
    img.src = url;
  });
}

/**
 * Preprocesses image for much cleaner Tesseract OCR on shelf tags and packages:
 * 1) Upscale small captures to ~1200px width so small characters are crisp
 * 2) Convert to grayscale with histogram percentile contrast stretching (5%..95%)
 * 3) Apply mild 3x3 unsharp sharpening kernel to crisp letter edges
 */
function preprocessCanvasForOCR(sourceCanvas) {
  const minWidth = 1200;
  const scale = sourceCanvas.width < minWidth ? Math.min(2.2, minWidth / sourceCanvas.width) : 1;
  const w = Math.round(sourceCanvas.width * scale);
  const h = Math.round(sourceCanvas.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceCanvas, 0, 0, w, h);

  try {
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    const totalPixels = w * h;
    const gray = new Uint8Array(totalPixels);
    const hist = new Uint32Array(256);

    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      const lum = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
      gray[p] = lum;
      hist[lum]++;
    }

    // Find 4th and 96th luminance percentiles for auto-contrast stretching
    let low = 0;
    let high = 255;
    let acc = 0;
    const lowTarget = totalPixels * 0.04;
    const highTarget = totalPixels * 0.96;
    for (let i = 0; i < 256; i++) {
      acc += hist[i];
      if (acc >= lowTarget) {
        low = i;
        break;
      }
    }
    acc = 0;
    for (let i = 0; i < 256; i++) {
      acc += hist[i];
      if (acc >= highTarget) {
        high = i;
        break;
      }
    }
    const range = Math.max(24, high - low);

    const stretched = new Uint8Array(totalPixels);
    for (let p = 0; p < totalPixels; p++) {
      let v = ((gray[p] - low) * 255) / range;
      // Gentle S-curve contrast boost without destroying colored packaging text
      v = (v - 128) * 1.18 + 128;
      stretched[p] = v < 0 ? 0 : v > 255 ? 255 : v;
    }

    // Mild sharpening pass on inner pixels
    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      for (let x = 1; x < w - 1; x++) {
        const p = row + x;
        const sharp =
          stretched[p] * 5 -
          stretched[p - 1] -
          stretched[p + 1] -
          stretched[p - w] -
          stretched[p + w];
        const finalVal = Math.max(0, Math.min(255, Math.round(stretched[p] * 0.65 + sharp * 0.35)));
        const idx = p * 4;
        d[idx] = finalVal;
        d[idx + 1] = finalVal;
        d[idx + 2] = finalVal;
      }
    }

    ctx.putImageData(imgData, 0, 0);
  } catch {
    // fallback to unenhanced resized image
  }

  return canvas;
}

/**
 * Tries native BarcodeDetector on a captured canvas before running OCR —
 * if the user pointed the camera at a product barcode, we detect it instantaneously!
 */
export async function tryDetectBarcodeInCanvas(canvas) {
  if (typeof window === 'undefined' || !('BarcodeDetector' in window)) return null;
  try {
    const detector = new window.BarcodeDetector({
      formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'],
    });
    const barcodes = await detector.detect(canvas);
    const hit = barcodes?.find((b) => b.rawValue && /^\d{8,14}$/.test(b.rawValue.trim()));
    return hit ? hit.rawValue.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Runs Tesseract.js OCR (Portuguese) with sparse-text segmentation (PSM 11)
 * and confidence-based gibberish filtering.
 */
export async function recognizeShelfLabel(input, onProgress = () => {}) {
  const isWrapped = input && typeof input === 'object' && 'canvas' in input;
  const imageSource = isWrapped ? input.canvas : input;
  const previewDataUrl = isWrapped ? input.previewDataUrl || '' : '';

  // Fast-path: check if a native barcode is directly visible in the captured frame
  if (imageSource instanceof HTMLCanvasElement) {
    const detectedEan = await tryDetectBarcodeInCanvas(imageSource);
    if (detectedEan) {
      return {
        detectedEan,
        previewDataUrl,
        name: '',
        price: null,
        category: 'outros',
        candidates: [],
        confidence: 100,
        lowQuality: false,
      };
    }
  }

  onProgress({ status: 'Carregando motor OCR...', progress: 0.1 });
  const Tesseract = await loadTesseract();

  onProgress({ status: 'Analisando imagem...', progress: 0.25 });
  const worker = await Tesseract.createWorker('por', 1, {
    logger: (m) => {
      if (m.status === 'loading tesseract core' || m.status === 'loading language traineddata') {
        onProgress({
          status: 'Preparando dicionário PT-BR...',
          progress: Math.max(0.2, (m.progress || 0) * 0.5),
        });
      } else if (m.status === 'recognizing text') {
        onProgress({
          status: 'Lendo texto e preço...',
          progress: 0.5 + (m.progress || 0) * 0.5,
        });
      }
    },
  });

  try {
    // PSM 11 (Sparse text) handles shelf tags AND product packaging far better than default block mode
    await worker.setParameters({
      tessedit_pageseg_mode: '11',
      preserve_interword_spaces: '1',
    });

    const result = await worker.recognize(imageSource);
    const parsed = parseOCRResult(result?.data);
    return {
      ...parsed,
      previewDataUrl,
      detectedEan: null,
    };
  } finally {
    await worker.terminate().catch(() => {});
  }
}

/**
 * Confidence-aware parser that rejects Tesseract hallucinations ("palavras nada a ver")
 * and extracts clean Brazilian product name candidates and prices.
 */
export function parseOCRResult(data = {}) {
  const rawText = data?.text || '';
  const ocrLines = Array.isArray(data?.lines) ? data.lines : [];

  // Reconstruct clean lines filtering out low-confidence noise words
  const trustedLines = [];

  if (ocrLines.length > 0) {
    for (const line of ocrLines) {
      const words = Array.isArray(line.words) ? line.words : [];
      const keptWords = [];
      let confSum = 0;

      for (const w of words) {
        const token = cleanToken(w.text || '');
        const conf = Number(w.confidence) || 0;
        if (!token) continue;

        // Prices / numbers can have slightly lower confidence on big bold fonts
        const isPriceLike = /^(?:R\$)?\d{1,4}[.,]\d{2}$/i.test(token) || /^R\$$/i.test(token);
        const isMeasure = /^\d+(?:[.,]\d+)?(g|kg|ml|l|un|pct|cx)$/i.test(token);

        if (isPriceLike && conf >= 42) {
          keptWords.push(token);
          confSum += conf;
        } else if (isMeasure && conf >= 52) {
          keptWords.push(token);
          confSum += conf;
        } else if (conf >= 58 && isPlausiblePortugueseWord(token)) {
          keptWords.push(token);
          confSum += conf;
        }
      }

      if (keptWords.length > 0) {
        trustedLines.push({
          text: keptWords.join(' '),
          confidence: Math.round(confSum / keptWords.length),
        });
      }
    }
  } else {
    // Fallback for plain-text parsing (e.g. unit tests)
    for (const line of rawText.split(/\r?\n/)) {
      const cleaned = line
        .split(/\s+/)
        .map(cleanToken)
        .filter((t) => t && (/^(?:R\$)?\d{1,4}[.,]\d{2}$/i.test(t) || isPlausiblePortugueseWord(t)))
        .join(' ')
        .trim();
      if (cleaned) {
        trustedLines.push({ text: cleaned, confidence: 70 });
      }
    }
  }

  // Extract price candidates from BOTH rawText (for explicit R$ patterns) and trustedLines
  const priceCandidates = [];
  const priceSourceLines = [
    ...trustedLines.map((l) => l.text),
    ...rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean),
  ];

  const rsRegex = /R\s*\$\s*(\d{1,4}[.,]\d{2})/gi;
  const genericPriceRegex = /\b(\d{1,4}[.,]\d{2})\b/g;

  for (const line of priceSourceLines) {
    const isPerKgNote = /(\/\s*kg|por\s+kg|100\s*g|100\s*ml)/i.test(line);
    let m;
    while ((m = rsRegex.exec(line)) !== null) {
      const val = parsePrice(m[1]);
      if (val !== null && val > 0 && val < 5000) {
        priceCandidates.push({ value: val, priority: isPerKgNote ? 2 : 6 });
      }
    }
    while ((m = genericPriceRegex.exec(line)) !== null) {
      const val = parsePrice(m[1]);
      if (val !== null && val > 0 && val < 5000) {
        if (!priceCandidates.some((c) => c.value === val && c.priority >= 5)) {
          priceCandidates.push({ value: val, priority: isPerKgNote ? 1 : 3 });
        }
      }
    }
  }

  priceCandidates.sort((a, b) => b.priority - a.priority || b.value - a.value);
  const price = priceCandidates.length ? priceCandidates[0].value : null;

  // Build clean, ranked product name candidates (rejecting gibberish and shelf noise)
  const noiseRegex = /^(oferta|promocao|promoção|preco|preço|clube|leve|pague|validade|val\.?|cod\.?|código|ean|r\$|unid\.?|unidade|atacado|varejo|a partir|peso\s+liq\.?|peso\s+líquido|contém|contem|glúten|gluten|alérgicos|alergicos|ingredientes|informação|nutricional|indústria|brasileira|conservar|mantenha)$/i;

  const scoredCandidates = [];
  const seenNorm = new Set();

  for (const item of trustedLines) {
    const stripped = item.text
      .replace(/R\s*\$\s*\d+(?:[.,]\d{1,2})?/gi, '')
      .replace(/\b\d{8,14}\b/g, '')
      .replace(/\b\d{1,4}[.,]\d{2}\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (stripped.length < 3) continue;

    const validWords = stripped
      .split(' ')
      .filter((w) => !noiseRegex.test(w) && (isPlausiblePortugueseWord(w) || /^\d+(?:[.,]\d+)?(g|kg|ml|l|un|pct)$/i.test(w)));

    const alphaWords = validWords.filter((w) => /[A-Za-zÀ-ÿ]{3,}/.test(w));
    if (alphaWords.length === 0) continue;

    let label = validWords.join(' ').slice(0, 60).trim();
    if (label.length < 3) continue;
    if (label === label.toUpperCase()) {
      label = toReadableCase(label);
    }

    const normKey = label.toLowerCase();
    if (seenNorm.has(normKey)) continue;
    seenNorm.add(normKey);

    // Prefer lines with known supermarket category keywords, higher confidence, and 2-5 words
    const matchedCat = inferCategoryFromText(label);
    const catBonus = matchedCat !== 'outros' ? 28 : 0;
    const wordCountBonus = Math.min(validWords.length, 4) * 6;
    const score = item.confidence + catBonus + wordCountBonus;

    scoredCandidates.push({
      text: label,
      confidence: item.confidence,
      category: matchedCat,
      score,
    });
  }

  scoredCandidates.sort((a, b) => b.score - a.score);

  const topCandidate = scoredCandidates[0] || null;
  const secondCandidate = scoredCandidates[1] || null;

  // Combine top 2 high-confidence short lines when helpful (e.g., "Manteiga" + "Com Sal 200g")
  let bestName = '';
  let bestConfidence = topCandidate ? topCandidate.confidence : 0;

  if (topCandidate && topCandidate.confidence >= 60) {
    bestName = topCandidate.text;
    if (
      secondCandidate &&
      secondCandidate.confidence >= 65 &&
      bestName.length < 22 &&
      !bestName.toLowerCase().includes(secondCandidate.text.toLowerCase())
    ) {
      bestName = `${bestName} ${secondCandidate.text}`.slice(0, 60).trim();
    }
  }

  const candidateList = scoredCandidates.slice(0, 4).map((c) => c.text);
  if (bestName && !candidateList.includes(bestName)) {
    candidateList.unshift(bestName);
  }

  const lowQuality = !bestName && price === null;
  const category = inferCategoryFromText(bestName || candidateList.join(' '));

  return {
    rawText,
    name: bestName,
    price,
    category,
    candidates: candidateList.slice(0, 4),
    confidence: bestConfidence,
    lowQuality,
  };
}

function cleanToken(token = '') {
  return String(token)
    .replace(/^[^A-Za-zÀ-ÿ0-9R$]+|[^A-Za-zÀ-ÿ0-9%.,]+$/g, '')
    .trim();
}

/**
 * Checks whether a token looks like a real Portuguese / product word rather than OCR gibberish.
 * Rejects random consonant clusters, mixed symbol garbage, and repeated junk characters.
 */
function isPlausiblePortugueseWord(token = '') {
  if (!token || token.length > 26) return false;
  // Allow common short Portuguese connectors or unit measures
  if (/^(de|da|do|em|e|a|o|c\/|s\/|kg|ml|g|l|un|\d+(g|kg|ml|l|un))$/i.test(token)) {
    return true;
  }
  if (token.length < 2) return false;

  // Reject tokens with weird internal punctuation or mixed letter-digit gibberish like "a8k3x"
  if (/[^A-Za-zÀ-ÿ0-9%/-]/.test(token)) return false;
  if (/[A-Za-zÀ-ÿ]/.test(token) && /\d/.test(token) && !/^\d+(g|kg|ml|l|un|pct|cx|mm|cm|%)$/i.test(token) && !/^(tipo|zero|100%|n[º°]?\d)$/i.test(token)) {
    return false;
  }

  const letters = token.replace(/[^A-Za-zÀ-ÿ]/g, '');
  if (letters.length < 2) return false;

  // Reject 3+ identical consecutive letters ("lll", "iii", "xxx")
  if (/(.)\1\1/i.test(letters)) return false;

  // Real Portuguese words almost always contain at least one vowel (except known abbreviations)
  const knownAbbr = new Set(['cpx', 'pct', 'kg', 'ml', 'lt', 'cx', 'un', 'pvc', 'led', 'dvd', 'br', 'sp', 'rj', 'mg', 'rs', 'pr']);
  const lower = letters.toLowerCase();
  if (!knownAbbr.has(lower)) {
    const vowels = (lower.match(/[aeiouáéíóúâêîôûãõàüy]/g) || []).length;
    if (vowels === 0) return false;
    // Reject words with 5+ consonants in a row (classic OCR hallucination on packaging patterns)
    if (/[^aeiouáéíóúâêîôûãõàüy]{5,}/i.test(lower)) return false;
  }

  return true;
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
