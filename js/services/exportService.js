import { getCategoryById } from '../config/constants.js';
import { computeCartTotals, getPriceComparison } from './historyAnalytics.js';
import { formatBRL, formatDate, formatDateTime, formatQuantity } from '../ui/formatters.js';

const JSPDF_CDN = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js';
const AUTOTABLE_CDN = 'https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js';

let pdfLibsPromise = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = resolve;
    s.onerror = () => reject(new Error(`Erro ao carregar ${src}`));
    document.head.appendChild(s);
  });
}

async function ensureJsPDF() {
  if (window.jspdf?.jsPDF) return window.jspdf.jsPDF;
  if (!pdfLibsPromise) {
    pdfLibsPromise = (async () => {
      await loadScript(JSPDF_CDN);
      await loadScript(AUTOTABLE_CDN);
      if (!window.jspdf?.jsPDF) {
        throw new Error('Biblioteca jsPDF indisponível.');
      }
      return window.jspdf.jsPDF;
    })().catch((err) => {
      pdfLibsPromise = null;
      throw err;
    });
  }
  return pdfLibsPromise;
}

/**
 * Formats Shopping List or Cart into clean, WhatsApp-ready text grouped by category.
 */
export function formatItemsForShare({ items = [], mode = 'list', storeName = '', budget = 0 }) {
  const title = mode === 'cart' ? '🛒 *Meu Carrinho — CestaSmart*' : '📝 *Minha Lista de Compras — CestaSmart*';
  const lines = [title];

  if (storeName) lines.push(`🏪 Mercado: ${storeName}`);
  lines.push(`📅 Data: ${formatDate(new Date())}`);
  if (budget > 0) lines.push(`🎯 Orçamento: ${formatBRL(budget)}`);
  lines.push('');

  // Group by category
  const groups = new Map();
  for (const item of items) {
    const catId = item.category || 'outros';
    if (!groups.has(catId)) groups.set(catId, []);
    groups.get(catId).push(item);
  }

  for (const [catId, catItems] of groups.entries()) {
    const cat = getCategoryById(catId);
    lines.push(`${cat.emoji} *${cat.label}*`);
    for (const item of catItems) {
      const check = mode === 'list' ? (item.bought ? '✅' : '⬜') : item.pricePending ? '⚠️' : '•';
      const qtyLabel = formatQuantity(item.quantity, item.unit);
      let pricePart = '';
      if (item.pricePending) {
        pricePart = item.estimatedPrice
          ? ` — _Preço pendente (est. ${formatBRL(item.estimatedPrice)})_`
          : ' — _Preço pendente_';
      } else if (item.price && Number(item.price) > 0) {
        const sub = Number(item.price) * (Number(item.quantity) || 1);
        pricePart = ` — ${formatBRL(item.price)} (${formatBRL(sub)})`;
      }
      lines.push(`${check} ${item.name} (${qtyLabel})${pricePart}`);
    }
    lines.push('');
  }

  if (mode === 'cart') {
    const totals = computeCartTotals(items);
    lines.push(`💰 *Total confirmado:* ${formatBRL(totals.confirmedTotal)}`);
    if (totals.pendingCount > 0) {
      lines.push(`⚠️ *Itens sem preço:* ${totals.pendingCount}`);
      if (totals.estimatedPendingTotal > 0) {
        lines.push(`📊 *Total projetado (com estimativas):* ${formatBRL(totals.projectedTotal)}`);
      }
    }
  } else {
    const boughtCount = items.filter((i) => i.bought).length;
    lines.push(`📌 *Resumo:* ${items.length} itens (${boughtCount} já no carrinho)`);
  }

  return lines.join('\n').trim();
}

export async function copyToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
  return true;
}

export function openWhatsAppShare(text) {
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function downloadTextFile(content, filename = 'lista-cestasmart.txt', mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Generates and downloads a detailed PDF shopping balance report using jsPDF + autoTable.
 */
export async function generateShoppingPDF({
  storeName = 'Supermercado',
  date = new Date().toISOString(),
  budget = 0,
  items = [],
  history = [],
  accentHex = '#059669',
}) {
  const JsPDF = await ensureJsPDF();
  const doc = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const rgb = hexToRgb(accentHex);
  const totals = computeCartTotals(items);
  const actualTotal = totals.confirmedTotal;
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header Banner
  doc.setFillColor(rgb.r, rgb.g, rgb.b);
  doc.rect(0, 0, pageWidth, 34, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('CestaSmart — Balanço de Compras', 14, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Estabelecimento: ${storeName || 'Não informado'}`, 14, 23);
  doc.text(`Emitido em: ${formatDateTime(date)}`, 14, 29);

  // Financial Summary Cards
  const yCards = 42;
  const cardW = (pageWidth - 28 - 9) / 4;
  const cards = [
    { label: 'Orçamento', value: budget > 0 ? formatBRL(budget) : 'Não definido' },
    { label: 'Total Gasto', value: formatBRL(actualTotal) },
    {
      label: budget > 0 ? (actualTotal <= budget ? 'Saldo Restante' : 'Excedente') : 'Total Projetado',
      value:
        budget > 0
          ? formatBRL(Math.abs(budget - actualTotal))
          : formatBRL(totals.projectedTotal),
    },
    { label: 'Itens no Carrinho', value: `${items.length} (${totals.totalUnits} un)` },
  ];

  cards.forEach((c, idx) => {
    const x = 14 + idx * (cardW + 3);
    doc.setFillColor(246, 248, 250);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, yCards, cardW, 18, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(c.label, x + 3, yCards + 6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(c.value, x + 3, yCards + 13.5);
  });

  let startY = yCards + 24;

  // Pending items notice if any
  if (totals.pendingCount > 0) {
    doc.setFillColor(254, 243, 199);
    doc.setDrawColor(245, 158, 11);
    doc.roundedRect(14, startY, pageWidth - 28, 10, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(146, 64, 14);
    doc.text(
      `Aviso: ${totals.pendingCount} item(ns) ainda estavam com preço pendente neste balanço.`,
      18,
      startY + 6.5
    );
    startY += 15;
  }

  // Items Table
  const rows = items.map((item) => {
    const cat = getCategoryById(item.category);
    const qty = Number(item.quantity) || 1;
    const isPending = Boolean(item.pricePending || item.price === null || item.price === undefined);
    const unitPrice = isPending
      ? item.estimatedPrice
        ? `Pendente (est. ${formatBRL(item.estimatedPrice)})`
        : 'Pendente'
      : formatBRL(item.price);
    const subtotal = isPending ? '—' : formatBRL(Number(item.price) * qty);

    const cmp = getPriceComparison(history, item);
    let variation = '—';
    if (cmp) {
      if (cmp.direction === 'up') variation = `+${cmp.percent.toFixed(1)}% (subiu)`;
      else if (cmp.direction === 'down') variation = `${cmp.percent.toFixed(1)}% (economizou)`;
      else variation = 'Estável';
    }

    return [
      item.name,
      cat.label,
      formatQuantity(qty, item.unit || 'un'),
      unitPrice,
      subtotal,
      variation,
    ];
  });

  doc.autoTable({
    startY,
    head: [['Produto', 'Categoria', 'Qtd', 'Unitário', 'Subtotal', 'Variação']],
    body: rows,
    theme: 'striped',
    headStyles: {
      fillColor: [rgb.r, rgb.g, rgb.b],
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { cellWidth: 54 },
      2: { halign: 'center', cellWidth: 20 },
      3: { halign: 'right' },
      4: { halign: 'right', fontStyle: 'bold' },
      5: { halign: 'right' },
    },
    didParseCell(data) {
      if (data.section === 'body' && data.column.index === 5) {
        const text = String(data.cell.raw || '');
        if (text.startsWith('+')) data.cell.styles.textColor = [220, 38, 38];
        else if (text.startsWith('-')) data.cell.styles.textColor = [5, 150, 105];
      }
    },
  });

  // Category Breakdown
  const catMap = new Map();
  for (const item of items) {
    if (item.pricePending || !item.price) continue;
    const cat = getCategoryById(item.category).label;
    const sub = Number(item.price) * (Number(item.quantity) || 1);
    catMap.set(cat, (catMap.get(cat) || 0) + sub);
  }

  const catRows = [...catMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([catLabel, val]) => [
      catLabel,
      formatBRL(val),
      actualTotal > 0 ? `${((val / actualTotal) * 100).toFixed(1)}%` : '0%',
    ]);

  if (catRows.length) {
    const afterItemsY = (doc.lastAutoTable?.finalY || 120) + 10;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('Resumo por Categoria', 14, afterItemsY);

    doc.autoTable({
      startY: afterItemsY + 3,
      head: [['Categoria', 'Total Gasto', '% da Compra']],
      body: catRows,
      theme: 'grid',
      headStyles: { fillColor: [51, 65, 85], textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5 },
      columnStyles: {
        1: { halign: 'right', fontStyle: 'bold' },
        2: { halign: 'right' },
      },
      tableWidth: 115,
    });
  }

  // Footer
  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Gerado por CestaSmart • Página ${i} de ${pageCount}`,
      pageWidth / 2,
      doc.internal.pageSize.getHeight() - 8,
      { align: 'center' }
    );
  }

  const slug = (storeName || 'compra').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24);
  const dateTag = new Date(date).toISOString().slice(0, 10);
  doc.save(`cestasmart-${slug}-${dateTag}.pdf`);
}

function hexToRgb(hex = '#059669') {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 5, g: 150, b: 105 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}
