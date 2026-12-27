import { formatBRL, formatShortDate } from './formatters.js';

const CHARTJS_CDN = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js';

let chartLibPromise = null;
let chartInstance = null;

function loadChartJs() {
  if (window.Chart) return Promise.resolve(window.Chart);
  if (chartLibPromise) return chartLibPromise;

  chartLibPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = CHARTJS_CDN;
    script.async = true;
    script.onload = () => (window.Chart ? resolve(window.Chart) : reject(new Error('Chart.js indisponível')));
    script.onerror = () => {
      chartLibPromise = null;
      reject(new Error('Sem rede para Chart.js'));
    };
    document.head.appendChild(script);
  });

  return chartLibPromise;
}

/**
 * Renders the spending-over-time chart in the History view.
 * Uses Chart.js via CDN when online, or falls back to a crisp inline SVG chart offline.
 */
export async function renderSpendingChart(containerEl, timeline = [], accentHex = '#059669') {
  if (!containerEl) return;

  if (chartInstance) {
    chartInstance.destroy();
    chartInstance = null;
  }

  if (!timeline.length) {
    containerEl.innerHTML = `
      <div class="text-center py-8 text-sm text-muted">
        Finalize sua primeira compra para visualizar o gráfico de evolução de gastos.
      </div>
    `;
    return;
  }

  const recent = timeline.slice(-10);
  const labels = recent.map((t) => formatShortDate(t.date));
  const values = recent.map((t) => t.total);
  const budgets = recent.map((t) => (t.budget > 0 ? t.budget : null));
  const hasBudgets = budgets.some((b) => b !== null);

  try {
    const Chart = await loadChartJs();
    containerEl.innerHTML = `<div class="relative w-full h-52"><canvas id="history-spending-canvas" aria-label="Gráfico de gastos ao longo do tempo"></canvas></div>`;
    const canvas = containerEl.querySelector('#history-spending-canvas');
    const isDark = document.documentElement.classList.contains('dark');
    const textColor = isDark ? '#cbd5e1' : '#475569';
    const gridColor = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)';

    const datasets = [
      {
        label: 'Total gasto',
        data: values,
        borderColor: accentHex,
        backgroundColor: `${accentHex}24`,
        fill: true,
        tension: 0.32,
        borderWidth: 2.5,
        pointRadius: 4.5,
        pointHoverRadius: 6,
        pointBackgroundColor: accentHex,
        pointBorderColor: isDark ? '#141d26' : '#ffffff',
        pointBorderWidth: 2,
      },
    ];

    if (hasBudgets) {
      datasets.push({
        label: 'Orçamento',
        data: budgets,
        borderColor: isDark ? '#fbbf24' : '#d97706',
        borderDash: [5, 4],
        borderWidth: 1.8,
        pointRadius: 0,
        fill: false,
        spanGaps: true,
      });
    }

    chartInstance = new Chart(canvas, {
      type: 'line',
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            display: hasBudgets,
            labels: { color: textColor, boxWidth: 12, font: { size: 11, weight: '600' } },
          },
          tooltip: {
            callbacks: {
              title: (items) => {
                const idx = items[0]?.dataIndex ?? 0;
                const trip = recent[idx];
                return `${formatShortDate(trip.date)} • ${trip.storeName}`;
              },
              label: (ctx) => `${ctx.dataset.label}: ${formatBRL(ctx.parsed.y)}`,
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: textColor, font: { size: 11 } },
          },
          y: {
            beginAtZero: true,
            grid: { color: gridColor },
            ticks: {
              color: textColor,
              font: { size: 11 },
              callback: (v) => `R$ ${v}`,
            },
          },
        },
      },
    });
  } catch {
    // Offline graceful SVG bar chart fallback
    const maxVal = Math.max(...values, 1);
    const bars = recent
      .map((t) => {
        const h = Math.max(8, Math.round((t.total / maxVal) * 100));
        return `
          <div class="flex flex-col items-center gap-1 flex-1 min-w-0">
            <span class="text-[10px] font-bold tabular-nums text-secondary truncate">${formatBRL(t.total).replace('R$\u00a0', '')}</span>
            <div class="w-full max-w-[28px] bg-black/5 dark:bg-white/10 rounded-t-lg h-28 flex items-end overflow-hidden">
              <div style="height:${h}%;background:${accentHex}" class="w-full rounded-t-lg transition-all"></div>
            </div>
            <span class="text-[10px] text-muted truncate">${formatShortDate(t.date)}</span>
          </div>
        `;
      })
      .join('');
    containerEl.innerHTML = `<div class="flex items-end justify-between gap-2 pt-3 pb-1">${bars}</div>`;
  }
}
