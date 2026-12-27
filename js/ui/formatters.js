const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const dateTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const shortDateFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'short',
});

export function formatBRL(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 'R$ 0,00';
  return brlFormatter.format(num);
}

export function formatInputPrice(value) {
  if (value === null || value === undefined || value === '') return '';
  const num = Number(value);
  if (!Number.isFinite(num)) return '';
  return num.toFixed(2).replace('.', ',');
}

/**
 * Parses Brazilian/international price input strings such as "12,90", "R$ 1.234,56", "12.90".
 * Returns null for empty or invalid values.
 */
export function parsePrice(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) && raw >= 0 ? Math.round(raw * 100) / 100 : null;
  const cleaned = String(raw)
    .replace(/R\$/gi, '')
    .replace(/\s+/g, '')
    .trim();
  if (!cleaned) return null;

  let normalized = cleaned;
  // If both dot and comma exist, determine which is decimal separator
  if (normalized.includes(',') && normalized.includes('.')) {
    if (normalized.lastIndexOf(',') > normalized.lastIndexOf('.')) {
      normalized = normalized.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = normalized.replace(/,/g, '');
    }
  } else if (normalized.includes(',')) {
    normalized = normalized.replace(',', '.');
  }

  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100) / 100;
}

export function parseQuantity(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) && raw > 0 ? raw : 1;
  const str = String(raw ?? '').replace(',', '.').trim();
  const num = Number(str);
  if (!Number.isFinite(num) || num <= 0) return 1;
  return Math.round(num * 1000) / 1000;
}

export function formatQuantity(qty, unit = 'un') {
  const num = Number(qty) || 1;
  const formatted = Number.isInteger(num) ? String(num) : String(num).replace('.', ',');
  return `${formatted} ${unit}`;
}

export function formatDate(isoOrDate) {
  try {
    return dateFormatter.format(new Date(isoOrDate));
  } catch {
    return '';
  }
}

export function formatDateTime(isoOrDate) {
  try {
    return dateTimeFormatter.format(new Date(isoOrDate));
  } catch {
    return '';
  }
}

export function formatShortDate(isoOrDate) {
  try {
    return shortDateFormatter.format(new Date(isoOrDate)).replace('.', '');
  } catch {
    return '';
  }
}

export function normalizeText(str = '') {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapeHTML(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function uid(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function formatCNPJ(digits = '') {
  const d = String(digits).replace(/\D/g, '');
  if (d.length !== 14) return d;
  return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
}

export function formatAccessKey(key = '') {
  const d = String(key).replace(/\D/g, '');
  return d.replace(/(.{4})/g, '$1 ').trim();
}
