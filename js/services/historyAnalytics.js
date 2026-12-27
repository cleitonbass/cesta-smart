import { normalizeText } from '../ui/formatters.js';

/**
 * Builds a lookup index of the most recent price paid for every product
 * across purchase history, indexed both by EAN-13 barcode and normalized name.
 */
export function buildPriceBook(history = []) {
  const byEan = new Map();
  const byName = new Map();

  // Sort oldest -> newest so newer entries overwrite older ones, while keeping history list
  const sorted = [...history].sort((a, b) => new Date(a.date) - new Date(b.date));

  for (const trip of sorted) {
    if (!Array.isArray(trip.items)) continue;
    for (const item of trip.items) {
      const price = Number(item.price);
      if (!Number.isFinite(price) || price <= 0) continue;

      const entry = {
        name: item.name,
        price,
        category: item.category || 'outros',
        unit: item.unit || 'un',
        ean: item.ean || '',
        storeName: trip.storeName || 'Mercado',
        date: trip.date,
      };

      if (entry.ean) {
        byEan.set(String(entry.ean).trim(), entry);
      }
      const key = normalizeText(entry.name);
      if (key) {
        byName.set(key, entry);
      }
    }
  }

  return { byEan, byName };
}

/**
 * Finds the last historical price for a product by EAN-13 first,
 * then exact normalized name, then partial significant token match.
 */
export function findLastHistoricalPrice(history = [], { name = '', ean = '' } = {}) {
  if (!history.length) return null;
  const { byEan, byName } = buildPriceBook(history);

  const cleanEan = String(ean || '').replace(/\D/g, '');
  if (cleanEan && byEan.has(cleanEan)) {
    return byEan.get(cleanEan);
  }

  const norm = normalizeText(name);
  if (!norm) return null;

  if (byName.has(norm)) {
    return byName.get(norm);
  }

  // Soft fuzzy match: require at least 2 significant words or full inclusion (>= 5 chars)
  if (norm.length >= 5) {
    let best = null;
    let bestScore = 0;
    const tokens = norm.split(' ').filter((t) => t.length >= 3);

    for (const [key, entry] of byName.entries()) {
      if (key.includes(norm) || norm.includes(key)) {
        const score = Math.min(key.length, norm.length) / Math.max(key.length, norm.length);
        if (score > bestScore && score >= 0.55) {
          bestScore = score;
          best = entry;
        }
        continue;
      }
      if (tokens.length >= 2) {
        const keyTokens = new Set(key.split(' '));
        const matches = tokens.filter((t) => keyTokens.has(t)).length;
        const ratio = matches / Math.max(tokens.length, keyTokens.size);
        if (ratio >= 0.65 && ratio > bestScore) {
          bestScore = ratio;
          best = entry;
        }
      }
    }
    if (best) return best;
  }

  return null;
}

/**
 * Compares a current unit price against the last recorded purchase price.
 * Returns null if no history or current price is missing.
 */
export function getPriceComparison(history = [], item) {
  if (!item) return null;
  const currentPrice = Number(item.price);
  if (!Number.isFinite(currentPrice) || currentPrice <= 0 || item.pricePending) {
    return null;
  }

  const last = findLastHistoricalPrice(history, { name: item.name, ean: item.ean });
  if (!last || !last.price) return null;

  const delta = Math.round((currentPrice - last.price) * 100) / 100;
  const percent = Math.round(((currentPrice - last.price) / last.price) * 1000) / 10;

  let direction = 'same';
  if (percent >= 0.5) direction = 'up';
  else if (percent <= -0.5) direction = 'down';

  return {
    lastPrice: last.price,
    lastStore: last.storeName,
    lastDate: last.date,
    delta,
    percent,
    direction,
  };
}

/**
 * Calculates active cart financial metrics.
 */
export function computeCartTotals(cartItems = []) {
  let confirmedTotal = 0;
  let estimatedPendingTotal = 0;
  let pendingCount = 0;
  let totalUnits = 0;

  for (const item of cartItems) {
    const qty = Number(item.quantity) || 1;
    totalUnits += qty;
    if (item.pricePending || item.price === null || item.price === undefined) {
      pendingCount += 1;
      if (item.estimatedPrice && Number(item.estimatedPrice) > 0) {
        estimatedPendingTotal += Number(item.estimatedPrice) * qty;
      }
    } else {
      confirmedTotal += Number(item.price) * qty;
    }
  }

  return {
    confirmedTotal: Math.round(confirmedTotal * 100) / 100,
    estimatedPendingTotal: Math.round(estimatedPendingTotal * 100) / 100,
    projectedTotal: Math.round((confirmedTotal + estimatedPendingTotal) * 100) / 100,
    pendingCount,
    itemCount: cartItems.length,
    totalUnits: Math.round(totalUnits * 100) / 100,
  };
}

/**
 * Computes summary analytics across purchase history.
 */
export function computeHistoryStats(history = []) {
  if (!history.length) {
    return {
      totalSpent: 0,
      avgTrip: 0,
      tripCount: 0,
      topStore: '—',
      categoryBreakdown: [],
      timeline: [],
    };
  }

  const sorted = [...history].sort((a, b) => new Date(a.date) - new Date(b.date));
  let totalSpent = 0;
  const storeCounts = new Map();
  const catTotals = new Map();

  for (const trip of sorted) {
    const tripTotal = Number(trip.total) || 0;
    totalSpent += tripTotal;
    const store = trip.storeName || 'Mercado';
    storeCounts.set(store, (storeCounts.get(store) || 0) + 1);

    for (const item of trip.items || []) {
      const sub = (Number(item.price) || 0) * (Number(item.quantity) || 1);
      const cat = item.category || 'outros';
      catTotals.set(cat, (catTotals.get(cat) || 0) + sub);
    }
  }

  let topStore = '—';
  let maxCount = 0;
  for (const [store, count] of storeCounts.entries()) {
    if (count > maxCount) {
      maxCount = count;
      topStore = store;
    }
  }

  const categoryBreakdown = [...catTotals.entries()]
    .map(([category, total]) => ({ category, total: Math.round(total * 100) / 100 }))
    .sort((a, b) => b.total - a.total);

  return {
    totalSpent: Math.round(totalSpent * 100) / 100,
    avgTrip: Math.round((totalSpent / sorted.length) * 100) / 100,
    tripCount: sorted.length,
    topStore,
    categoryBreakdown,
    timeline: sorted.map((t) => ({
      id: t.id,
      date: t.date,
      storeName: t.storeName || 'Mercado',
      total: Math.round((Number(t.total) || 0) * 100) / 100,
      budget: Number(t.budget) || 0,
    })),
  };
}

/**
 * Returns distinct store names used in history + current store for quick suggestions.
 */
export function getKnownStores(history = [], currentStore = '') {
  const set = new Set();
  if (currentStore && currentStore.trim()) set.add(currentStore.trim());
  for (const trip of history) {
    if (trip.storeName && trip.storeName.trim()) {
      set.add(trip.storeName.trim());
    }
  }
  return [...set];
}
