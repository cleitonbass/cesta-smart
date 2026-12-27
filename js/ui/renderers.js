import {
  ACCENT_PRESETS,
  CATEGORIES,
  getCategoryById,
} from '../config/constants.js';
import {
  computeCartTotals,
  computeHistoryStats,
  getPriceComparison,
} from '../services/historyAnalytics.js';
import {
  escapeHTML,
  formatAccessKey,
  formatBRL,
  formatDate,
  formatDateTime,
  formatQuantity,
} from './formatters.js';
import { icon } from './icons.js';

/**
 * Renders the top Store & Budget progress card.
 */
export function renderBudgetSummary(containerEl, state) {
  if (!containerEl) return;
  const totals = computeCartTotals(state.cartItems);
  const budget = Number(state.budget) || 0;
  const storeName = state.storeName?.trim() || 'Definir supermercado';
  const ratio = budget > 0 ? (totals.confirmedTotal / budget) * 100 : 0;
  const clampedPct = Math.min(100, Math.max(0, ratio));

  let barColor = 'var(--accent)';
  let statusBadge = '';
  if (budget > 0) {
    if (totals.confirmedTotal > budget) {
      barColor = 'var(--danger)';
      const over = totals.confirmedTotal - budget;
      statusBadge = `<span class="badge-price-up">${icon('alert-circle', { size: 13 })} Ultrapassou ${formatBRL(over)}</span>`;
    } else if (ratio >= 80) {
      barColor = 'var(--warning)';
      statusBadge = `<span class="badge-pending">${icon('alert-triangle', { size: 13 })} ${Math.round(ratio)}% do orçamento</span>`;
    } else {
      const left = budget - totals.confirmedTotal;
      statusBadge = `<span class="badge-bought">Restam ${formatBRL(left)}</span>`;
    }
  } else {
    statusBadge = `<span class="text-xs text-muted">Toque para definir orçamento</span>`;
  }

  containerEl.innerHTML = `
    <div class="surface-card p-4">
      <div class="flex items-start justify-between gap-2">
        <button type="button" data-action="open-store-budget"
          class="text-left bg-transparent border-0 p-0 cursor-pointer group min-w-0 flex-1">
          <div class="flex items-center gap-1.5 text-xs font-semibold text-muted uppercase tracking-wide">
            ${icon('store', { size: 14 })}
            <span>Estabelecimento</span>
            <span class="text-accent underline normal-case">editar</span>
          </div>
          <div class="font-display font-bold text-base text-primary truncate mt-0.5">
            ${escapeHTML(storeName)}
          </div>
        </button>
        <div class="text-right shrink-0">
          <div class="text-[11px] font-semibold text-muted uppercase tracking-wide">No Carrinho</div>
          <div class="font-display font-extrabold text-2xl tabular-nums text-primary leading-tight price-display">
            ${formatBRL(totals.confirmedTotal)}
          </div>
          ${
            totals.estimatedPendingTotal > 0
              ? `<div class="text-[11px] text-muted tabular-nums">Projetado: ${formatBRL(totals.projectedTotal)}</div>`
              : ''
          }
        </div>
      </div>

      <div class="mt-3">
        <div class="flex items-center justify-between gap-2 text-xs mb-1.5">
          <span class="text-secondary font-medium tabular-nums">
            ${budget > 0 ? `Orçamento: <strong>${formatBRL(budget)}</strong>` : 'Orçamento livre'}
          </span>
          ${statusBadge}
        </div>
        ${
          budget > 0
            ? `<div class="w-full h-2.5 rounded-full overflow-hidden" style="background: var(--bg-subtle)">
                 <div class="h-full rounded-full transition-all duration-300" style="width:${clampedPct}%; background:${barColor}"></div>
               </div>`
            : ''
        }
      </div>

      <div class="grid grid-cols-3 gap-2 mt-3.5 pt-3 border-t" style="border-color: var(--border-color)">
        <button type="button" data-action="finish-shopping" class="touch-btn btn-primary text-xs px-2">
          ${icon('check-circle', { size: 15 })}<span>Finalizar</span>
        </button>
        <button type="button" data-action="open-export" class="touch-btn btn-secondary text-xs px-2">
          ${icon('share-2', { size: 15 })}<span>Exportar</span>
        </button>
        <button type="button" data-action="open-clear-active" class="touch-btn btn-danger-soft text-xs px-2">
          ${icon('trash', { size: 15 })}<span>Limpar</span>
        </button>
      </div>
    </div>
  `;
}

/**
 * Renders the pending-price shortcut banner at the top of the Cart.
 */
export function renderPendingBanner(containerEl, cartItems = []) {
  if (!containerEl) return;
  const pending = cartItems.filter((i) => i.pricePending || i.price === null || i.price === undefined);
  if (!pending.length) {
    containerEl.innerHTML = '';
    containerEl.classList.add('hidden-view');
    return;
  }

  containerEl.classList.remove('hidden-view');
  containerEl.innerHTML = `
    <button type="button" data-action="open-price-check"
      class="w-full touch-btn justify-between px-4 py-3 text-left rounded-2xl border-2 cursor-pointer"
      style="background: var(--warning-soft); border-color: var(--warning); color: var(--text-primary)">
      <div class="flex items-center gap-3 min-w-0">
        <span class="w-9 h-9 rounded-xl flex items-center justify-center font-extrabold text-sm shrink-0 text-white tabular-nums" style="background: var(--warning)">
          ${pending.length}
        </span>
        <div class="min-w-0">
          <div class="font-bold text-sm leading-tight">
            ${pending.length === 1 ? '1 item sem preço' : `${pending.length} itens pendentes`}
          </div>
          <div class="text-xs text-secondary truncate">
            Abrir Modo Leitor de Preços
          </div>
        </div>
      </div>
      <span class="inline-flex items-center gap-1 font-bold text-xs px-2.5 py-1.5 rounded-lg shrink-0 text-white" style="background: var(--warning)">
        <span>Revisar</span>
        ${icon('arrow-right', { size: 14 })}
      </span>
    </button>
  `;
}

/**
 * Renders category filter pills (plus quick "Pendentes" filter in cart mode).
 */
export function renderCategoryChips(containerEl, items = [], { activeCategory = 'all', onlyPending = false, mode = 'cart' } = {}) {
  if (!containerEl) return;
  const counts = new Map();
  let pendingCount = 0;

  for (const item of items) {
    const cat = item.category || 'outros';
    counts.set(cat, (counts.get(cat) || 0) + 1);
    if (mode === 'cart' && (item.pricePending || item.price === null || item.price === undefined)) {
      pendingCount += 1;
    }
  }

  const pills = [];
  pills.push(`
    <button type="button" class="chip-pill ${activeCategory === 'all' && !onlyPending ? 'active' : ''}" data-filter-cat="all">
      <span>Todos</span>
      <span class="opacity-80 tabular-nums">${items.length}</span>
    </button>
  `);

  if (mode === 'cart' && pendingCount > 0) {
    pills.push(`
      <button type="button" class="chip-pill pending-chip ${onlyPending ? 'active' : ''}" data-filter-pending="toggle">
        ${icon('alert-triangle', { size: 14 })}
        <span>Pendentes</span>
        <span class="tabular-nums">${pendingCount}</span>
      </button>
    `);
  }

  for (const cat of CATEGORIES) {
    const count = counts.get(cat.id) || 0;
    if (count === 0 && activeCategory !== cat.id) continue;
    pills.push(`
      <button type="button" class="chip-pill ${activeCategory === cat.id && !onlyPending ? 'active' : ''}" data-filter-cat="${cat.id}">
        ${icon(cat.icon, { size: 14 })}
        <span>${escapeHTML(cat.label)}</span>
        <span class="opacity-75 tabular-nums">${count}</span>
      </button>
    `);
  }

  containerEl.innerHTML = pills.join('');
}

/**
 * Renders the filtered & sorted items of "Minha Lista" or "Meu Carrinho".
 */
export function renderShoppingItems(containerEl, items = [], { mode = 'cart', history = [], hasActiveFilter = false, totalUnfiltered = 0 } = {}) {
  if (!containerEl) return;

  if (!items.length) {
    if (hasActiveFilter && totalUnfiltered > 0) {
      containerEl.innerHTML = `
        <div class="surface-card p-7 text-center">
          <div class="w-12 h-12 mx-auto mb-2.5 rounded-2xl bg-accent-soft flex items-center justify-center">
            ${icon('search', { size: 22 })}
          </div>
          <h3 class="font-display font-bold text-base text-primary">Nenhum produto encontrado</h3>
          <p class="text-sm text-secondary mt-1">Tente outro termo de busca ou limpe o filtro de categoria.</p>
          <button type="button" data-action="reset-filters" class="touch-btn btn-secondary mt-4 px-5">
            Mostrar todos os itens
          </button>
        </div>
      `;
      return;
    }

    const isCart = mode === 'cart';
    containerEl.innerHTML = `
      <div class="surface-card p-6 text-center">
        <div class="w-14 h-14 mx-auto mb-3 rounded-2xl bg-accent-soft flex items-center justify-center">
          ${icon(isCart ? 'shopping-cart' : 'clipboard-list', { size: 26 })}
        </div>
        <h3 class="font-display font-bold text-lg text-primary">
          ${isCart ? 'Seu carrinho está vazio' : 'Sua lista está vazia'}
        </h3>
        <p class="text-sm text-secondary mt-1.5 max-w-xs mx-auto">
          ${
            isCart
              ? 'Adicione produtos manualmente, use a câmera OCR nas etiquetas da gôndola ou escaneie códigos de barras.'
              : 'Planeje sua ida ao mercado. Quando colocar um item no carrinho, ele será marcado como pego automaticamente.'
          }
        </p>
        <div class="flex flex-col gap-2.5 mt-5">
          <button type="button" data-action="open-add-item" class="touch-btn btn-primary w-full">
            ${icon('plus', { size: 18 })}<span>Adicionar primeiro produto</span>
          </button>
          <div class="grid grid-cols-2 gap-2">
            <button type="button" data-action="goto-ocr" class="touch-btn btn-secondary text-xs">
              ${icon('camera', { size: 15 })}<span>Ler etiqueta OCR</span>
            </button>
            <button type="button" data-action="load-sample" class="touch-btn btn-secondary text-xs">
              ${icon('sparkles', { size: 15 })}<span>Dados de exemplo</span>
            </button>
          </div>
        </div>
      </div>
    `;
    return;
  }

  containerEl.innerHTML = items
    .map((item) => (mode === 'cart' ? renderCartItemCard(item, history) : renderListItemCard(item, history)))
    .join('');
}

function renderPriceVariationBadge(cmp) {
  if (!cmp || cmp.direction === 'same') return '';
  if (cmp.direction === 'up') {
    return `<span class="badge-price-up tabular-nums" title="Último preço: ${formatBRL(cmp.lastPrice)} em ${escapeHTML(cmp.lastStore)}">${icon('trending-up', { size: 13 })} +${cmp.percent.toFixed(1)}%</span>`;
  }
  return `<span class="badge-price-down tabular-nums" title="Último preço: ${formatBRL(cmp.lastPrice)} em ${escapeHTML(cmp.lastStore)}">${icon('trending-down', { size: 13 })} ${cmp.percent.toFixed(1)}%</span>`;
}

function renderCartItemCard(item, history) {
  const cat = getCategoryById(item.category);
  const isPending = Boolean(item.pricePending || item.price === null || item.price === undefined);
  const qty = Number(item.quantity) || 1;
  const subtotal = isPending ? null : Number(item.price) * qty;
  const cmp = !isPending ? getPriceComparison(history, item) : null;

  return `
    <article class="item-card ${isPending ? 'is-pending' : ''}" data-item-id="${escapeHTML(item.id)}">
      <div class="flex items-start justify-between gap-2.5">
        <div class="min-w-0 flex-1">
          <div class="flex items-center flex-wrap gap-1.5 mb-1">
            <span class="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full" style="background:var(--bg-subtle); color:var(--text-secondary)">
              ${icon(cat.icon, { size: 12 })}
              <span>${escapeHTML(cat.label)}</span>
            </span>
            ${isPending ? `<span class="badge-pending">${icon('alert-triangle', { size: 12 })} Preço Pendente</span>` : ''}
            ${renderPriceVariationBadge(cmp)}
          </div>
          <h4 class="font-bold text-[15px] text-primary leading-snug break-words">
            ${escapeHTML(item.name)}
          </h4>
          <div class="text-xs text-muted mt-0.5 tabular-nums">
            ${
              isPending
                ? item.estimatedPrice
                  ? `Estimativa histórica: ${formatBRL(item.estimatedPrice)}/${escapeHTML(item.unit || 'un')}`
                  : 'Sem preço informado — revise no leitor'
                : `${formatBRL(item.price)} / ${escapeHTML(item.unit || 'un')}${
                    cmp && cmp.direction !== 'same' ? ` • Antes: ${formatBRL(cmp.lastPrice)}` : ''
                  }`
            }
          </div>
        </div>

        <div class="text-right shrink-0">
          ${
            isPending
              ? `<button type="button" data-action="quick-price-item" data-id="${escapeHTML(item.id)}"
                   class="touch-btn px-3 text-xs font-bold text-white" style="min-height:38px; background:var(--warning)">
                   Informar R$
                 </button>`
              : `<div class="font-display font-extrabold text-base tabular-nums text-primary price-display">
                   ${formatBRL(subtotal)}
                 </div>`
          }
        </div>
      </div>

      <div class="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t" style="border-color: var(--border-color)">
        <div class="qty-stepper" aria-label="Quantidade de ${escapeHTML(item.name)}">
          <button type="button" data-action="dec-qty" data-mode="cart" data-id="${escapeHTML(item.id)}" aria-label="Diminuir quantidade">${icon('minus', { size: 15 })}</button>
          <span class="tabular-nums">${escapeHTML(formatQuantity(qty, item.unit || 'un'))}</span>
          <button type="button" data-action="inc-qty" data-mode="cart" data-id="${escapeHTML(item.id)}" aria-label="Aumentar quantidade">${icon('plus', { size: 15 })}</button>
        </div>

        <div class="flex items-center gap-1">
          <button type="button" data-action="edit-item" data-mode="cart" data-id="${escapeHTML(item.id)}"
            class="touch-btn btn-ghost text-xs px-2.5" style="min-height:38px" aria-label="Editar produto">
            ${icon('pencil', { size: 14 })}<span>Editar</span>
          </button>
          <button type="button" data-action="delete-item" data-mode="cart" data-id="${escapeHTML(item.id)}"
            class="touch-btn btn-ghost text-xs px-2" style="min-height:38px; color:var(--danger)" aria-label="Remover produto">
            ${icon('trash', { size: 15 })}
          </button>
        </div>
      </div>
    </article>
  `;
}

function renderListItemCard(item, history) {
  const cat = getCategoryById(item.category);
  const qty = Number(item.quantity) || 1;
  const hasPrice = item.price !== null && item.price !== undefined && Number(item.price) > 0;
  const cmp = hasPrice ? getPriceComparison(history, item) : null;

  return `
    <article class="item-card ${item.bought ? 'is-bought' : ''}" data-item-id="${escapeHTML(item.id)}">
      <div class="flex items-start gap-3">
        <button type="button" data-action="toggle-list-bought" data-id="${escapeHTML(item.id)}"
          aria-label="${item.bought ? 'Desmarcar como pego' : 'Marcar como pego'}"
          class="w-11 h-11 shrink-0 rounded-xl border-2 flex items-center justify-center cursor-pointer transition-colors"
          style="${
            item.bought
              ? 'background:var(--accent); border-color:var(--accent); color:var(--accent-fg)'
              : 'background:var(--bg-surface); border-color:var(--border-strong); color:transparent'
          }">
          ${icon('check', { size: 20, strokeWidth: 2.6 })}
        </button>

        <div class="min-w-0 flex-1">
          <div class="flex items-center flex-wrap gap-1.5 mb-1">
            <span class="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full" style="background:var(--bg-subtle); color:var(--text-secondary)">
              ${icon(cat.icon, { size: 12 })}
              <span>${escapeHTML(cat.label)}</span>
            </span>
            ${item.bought ? `<span class="badge-bought">${icon('check', { size: 12 })} No carrinho / Pego</span>` : ''}
            ${renderPriceVariationBadge(cmp)}
          </div>
          <h4 class="font-bold text-[15px] leading-snug break-words ${item.bought ? 'line-through text-muted' : 'text-primary'}">
            ${escapeHTML(item.name)}
          </h4>
          <div class="text-xs text-muted mt-0.5 tabular-nums">
            ${escapeHTML(formatQuantity(qty, item.unit || 'un'))}
            ${hasPrice ? ` • Est. ${formatBRL(item.price)} (${formatBRL(Number(item.price) * qty)})` : ' • Preço a definir no mercado'}
          </div>
        </div>
      </div>

      <div class="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t" style="border-color: var(--border-color)">
        ${
          item.bought
            ? `<span class="inline-flex items-center gap-1 text-xs font-semibold text-accent">${icon('check-circle', { size: 14 })} Marcado automaticamente</span>`
            : `<button type="button" data-action="move-list-to-cart" data-id="${escapeHTML(item.id)}"
                 class="touch-btn btn-primary text-xs px-3.5" style="min-height:38px">
                 ${icon('shopping-cart', { size: 15 })}<span>Colocar no Carrinho</span>
               </button>`
        }
        <div class="flex items-center gap-1">
          <button type="button" data-action="edit-item" data-mode="list" data-id="${escapeHTML(item.id)}"
            class="touch-btn btn-ghost text-xs px-2" style="min-height:38px" aria-label="Editar item">
            ${icon('pencil', { size: 15 })}
          </button>
          <button type="button" data-action="delete-item" data-mode="list" data-id="${escapeHTML(item.id)}"
            class="touch-btn btn-ghost text-xs px-2" style="min-height:38px; color:var(--danger)" aria-label="Remover item">
            ${icon('trash', { size: 15 })}
          </button>
        </div>
      </div>
    </article>
  `;
}

/**
 * Renders the History view metrics and trip list.
 */
export function renderHistoryView(statsContainer, listContainer, history = []) {
  const stats = computeHistoryStats(history);

  if (statsContainer) {
    statsContainer.innerHTML = `
      <div class="grid grid-cols-2 gap-2.5">
        <div class="surface-card p-3.5">
          <div class="text-[11px] font-semibold text-muted uppercase">Total Gasto</div>
          <div class="font-display font-extrabold text-xl tabular-nums text-primary mt-0.5">${formatBRL(stats.totalSpent)}</div>
        </div>
        <div class="surface-card p-3.5">
          <div class="text-[11px] font-semibold text-muted uppercase">Média / Compra</div>
          <div class="font-display font-extrabold text-xl tabular-nums text-primary mt-0.5">${formatBRL(stats.avgTrip)}</div>
        </div>
        <div class="surface-card p-3.5">
          <div class="text-[11px] font-semibold text-muted uppercase">Compras Salvas</div>
          <div class="font-display font-extrabold text-xl tabular-nums text-primary mt-0.5">${stats.tripCount}</div>
        </div>
        <div class="surface-card p-3.5">
          <div class="text-[11px] font-semibold text-muted uppercase">Mais Frequente</div>
          <div class="font-display font-bold text-sm text-primary truncate mt-1.5" title="${escapeHTML(stats.topStore)}">${escapeHTML(stats.topStore)}</div>
        </div>
      </div>
    `;
  }

  if (!listContainer) return;

  if (!history.length) {
    listContainer.innerHTML = `
      <div class="surface-card p-6 text-center">
        <div class="w-12 h-12 mx-auto mb-2.5 rounded-2xl bg-accent-soft flex items-center justify-center">
          ${icon('bar-chart', { size: 22 })}
        </div>
        <h3 class="font-display font-bold text-base text-primary">Sem compras finalizadas ainda</h3>
        <p class="text-sm text-secondary mt-1">
          Quando você finalizar uma compra no carrinho, ela aparecerá aqui com histórico de variação de preços.
        </p>
        <button type="button" data-action="load-sample" class="touch-btn btn-secondary mt-4 px-5 text-xs">
          ${icon('sparkles', { size: 15 })}<span>Carregar histórico de exemplo</span>
        </button>
      </div>
    `;
    return;
  }

  const sorted = [...history].sort((a, b) => new Date(b.date) - new Date(a.date));
  listContainer.innerHTML = sorted
    .map((trip) => {
      const overBudget = trip.budget > 0 && trip.total > trip.budget;
      const itemsHtml = (trip.items || [])
        .map((it) => {
          const cat = getCategoryById(it.category);
          const sub = (Number(it.price) || 0) * (Number(it.quantity) || 1);
          return `
            <div class="flex items-center justify-between gap-2 py-1.5 text-xs border-b last:border-b-0" style="border-color: var(--border-color)">
              <div class="min-w-0 flex items-center gap-1.5">
                <span class="text-muted">${icon(cat.icon, { size: 13 })}</span>
                <span class="font-semibold text-primary truncate">${escapeHTML(it.name)}</span>
                <span class="text-muted shrink-0">(${escapeHTML(formatQuantity(it.quantity, it.unit || 'un'))})</span>
              </div>
              <div class="font-bold tabular-nums text-primary shrink-0">${formatBRL(sub)}</div>
            </div>
          `;
        })
        .join('');

      return `
        <details class="surface-card overflow-hidden group">
          <summary class="p-4 cursor-pointer list-none flex items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="font-display font-bold text-base text-primary truncate flex items-center gap-1.5">
                <span class="text-accent">${icon('store', { size: 15 })}</span>
                <span class="truncate">${escapeHTML(trip.storeName || 'Supermercado')}</span>
              </div>
              <div class="text-xs text-muted mt-0.5">
                ${formatDateTime(trip.date)} • ${(trip.items || []).length} itens
              </div>
            </div>
            <div class="text-right shrink-0">
              <div class="font-display font-extrabold text-lg tabular-nums text-primary">${formatBRL(trip.total)}</div>
              ${
                trip.budget > 0
                  ? `<div class="text-[11px] font-semibold ${overBudget ? 'text-red-500' : 'text-accent'}">
                       Orç. ${formatBRL(trip.budget)}
                     </div>`
                  : ''
              }
            </div>
          </summary>
          <div class="px-4 pb-4 pt-2 border-t" style="border-color: var(--border-color)">
            <div class="mb-3">${itemsHtml}</div>
            <div class="grid grid-cols-3 gap-2">
              <button type="button" data-action="export-history-pdf" data-id="${escapeHTML(trip.id)}" class="touch-btn btn-secondary text-xs px-2">
                ${icon('file-text', { size: 14 })}<span>PDF</span>
              </button>
              <button type="button" data-action="reuse-history" data-id="${escapeHTML(trip.id)}" class="touch-btn btn-secondary text-xs px-2">
                ${icon('rotate-ccw', { size: 14 })}<span>Reusar</span>
              </button>
              <button type="button" data-action="delete-history" data-id="${escapeHTML(trip.id)}" class="touch-btn btn-danger-soft text-xs px-2">
                ${icon('trash', { size: 14 })}<span>Excluir</span>
              </button>
            </div>
          </div>
        </details>
      `;
    })
    .join('');
}

/**
 * Renders scanned NFC-e receipts list.
 */
export function renderNfceHistory(containerEl, receipts = []) {
  if (!containerEl) return;
  if (!receipts.length) {
    containerEl.innerHTML = `<p class="text-xs text-muted text-center py-3">Nenhuma NFC-e escaneada ainda.</p>`;
    return;
  }

  containerEl.innerHTML = receipts
    .slice(0, 10)
    .map(
      (r) => `
      <div class="surface-subtle p-3 space-y-2 border" style="border-color: var(--border-color)">
        <div class="flex items-center justify-between gap-2">
          <span class="inline-flex items-center gap-1.5 font-bold text-xs text-primary">
            ${icon('receipt', { size: 14 })}
            <span>${escapeHTML(r.modelo)} • ${escapeHTML(r.stateName)} (${escapeHTML(r.uf)})</span>
          </span>
          <span class="text-[11px] text-muted">${formatDate(r.scannedAt)}</span>
        </div>
        <div class="text-xs text-secondary space-y-0.5">
          <div>CNPJ: <strong class="tabular-nums">${escapeHTML(r.cnpj)}</strong> • Nº ${escapeHTML(String(r.numero))}</div>
          <div>Emissão: ${escapeHTML(r.emissionMonthYear)}${r.totalFromQR ? ` • Valor QR: <strong>${formatBRL(r.totalFromQR)}</strong>` : ''}</div>
          <div class="font-mono text-[10px] break-all text-muted pt-1">${escapeHTML(formatAccessKey(r.accessKey))}</div>
        </div>
        <div class="flex gap-2 pt-1">
          <a href="${escapeHTML(r.verifyUrl)}" target="_blank" rel="noopener noreferrer"
             class="touch-btn btn-primary text-xs px-3 flex-1 no-underline">
            ${icon('shield-check', { size: 14 })}<span>Verificar na SEFAZ (${escapeHTML(r.uf)})</span>
          </a>
          <button type="button" data-action="copy-nfce-key" data-key="${escapeHTML(r.accessKey)}"
            class="touch-btn btn-secondary text-xs px-3">
            ${icon('copy', { size: 14 })}<span>Chave</span>
          </button>
        </div>
      </div>
    `
    )
    .join('');
}

/**
 * Renders Accent color preset swatches inside Settings.
 */
export function renderAccentSwatches(containerEl, activeHex = '#059669') {
  if (!containerEl) return;
  containerEl.innerHTML = ACCENT_PRESETS.map((preset) => {
    const isActive = preset.hex.toLowerCase() === activeHex.toLowerCase();
    return `
      <button type="button" data-accent-hex="${preset.hex}" aria-label="Cor ${preset.name}"
        class="touch-btn flex-col gap-1 p-2 rounded-xl border-2 text-xs ${isActive ? 'border-accent bg-accent-soft' : 'btn-secondary'}"
        style="${isActive ? `border-color:${preset.hex}` : ''}">
        <span class="w-6 h-6 rounded-full shadow-sm" style="background:${preset.hex}"></span>
        <span class="text-[11px] font-semibold">${preset.name}</span>
      </button>
    `;
  }).join('');
}
