import { escapeHTML } from './formatters.js';
import { icon } from './icons.js';

let containerEl = null;

function getContainer() {
  if (!containerEl) {
    containerEl = document.getElementById('toast-stack');
    if (!containerEl) {
      containerEl = document.createElement('div');
      containerEl.id = 'toast-stack';
      containerEl.className = 'toast-stack';
      containerEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(containerEl);
    }
  }
  return containerEl;
}

/**
 * Displays a crisp, accessible toast notification with modern SVG icons.
 */
export function showToast(message, { type = 'info', duration = 3200, actionLabel = '', onAction = null } = {}) {
  const stack = getContainer();
  const el = document.createElement('div');
  el.className = `toast-item toast-${type}`;
  el.setAttribute('role', 'status');

  const iconNameMap = {
    success: 'check-circle',
    warning: 'alert-triangle',
    error: 'alert-circle',
    info: 'info',
  };

  el.innerHTML = `
    <div class="flex items-center gap-2.5 min-w-0">
      <span class="shrink-0 inline-flex items-center" aria-hidden="true">${icon(iconNameMap[type] || 'info', { size: 18 })}</span>
      <span class="leading-snug">${escapeHTML(message)}</span>
    </div>
    ${actionLabel ? `<button type="button" class="shrink-0 font-bold underline text-xs px-2 py-1 rounded cursor-pointer bg-transparent border-0 text-inherit">${escapeHTML(actionLabel)}</button>` : ''}
  `;

  if (actionLabel && onAction) {
    const btn = el.querySelector('button');
    btn?.addEventListener('click', () => {
      onAction();
      dismiss();
    });
  }

  let removed = false;
  const dismiss = () => {
    if (removed) return;
    removed = true;
    el.style.opacity = '0';
    el.style.transform = 'translateY(-8px)';
    el.style.transition = 'opacity 0.18s ease, transform 0.18s ease';
    setTimeout(() => el.remove(), 180);
  };

  stack.appendChild(el);
  if (stack.children.length > 3) {
    stack.firstElementChild?.remove();
  }

  setTimeout(dismiss, duration);
  return dismiss;
}
