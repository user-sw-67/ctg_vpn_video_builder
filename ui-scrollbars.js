/*
  Единый кастомный скроллбар для всех прокручиваемых областей.
  Скрывает нативный скроллбар и оставляет только ползунок без дорожки и стрелок.
*/
(function () {
  'use strict';

  const THUMB_WIDTH = 6;
  const THUMB_MIN_HEIGHT = 36;
  const THUMB_OFFSET = 4;

  const entries = new Map();
  let rootEntry = null;
  let updateScheduled = false;
  let scanScheduled = false;

  function hasVerticalOverflow(el) {
    if (!(el instanceof HTMLElement)) return false;
    if (el === document.documentElement || el === document.body) return false;
    if (el.hasAttribute('data-native-scrollbar')) return false;

    const cs = window.getComputedStyle(el);
    if (!/(auto|scroll|overlay)/.test(cs.overflowY)) return false;
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    return true;
  }

  function isRootScrollable() {
    if (!document.body) return false;
    if (window.getComputedStyle(document.body).overflowY === 'hidden') return false;

    const scrolling = document.scrollingElement || document.documentElement;
    return scrolling.scrollHeight > window.innerHeight + 1;
  }

  function getScrollMetrics(entry) {
    const el = entry.el;

    if (entry.isRoot) {
      const scrolling = document.scrollingElement || document.documentElement;
      return {
        top: 0,
        right: window.innerWidth,
        viewH: window.innerHeight,
        contentH: scrolling.scrollHeight,
        scrollTop: window.scrollY || scrolling.scrollTop || 0,
        visible: true
      };
    }

    const rect = el.getBoundingClientRect();
    return {
      top: rect.top,
      right: rect.right,
      viewH: el.clientHeight,
      contentH: el.scrollHeight,
      scrollTop: el.scrollTop,
      visible: rect.width > 0 && rect.height > 0
    };
  }

  function hideThumb(entry) {
    if (entry.thumb) entry.thumb.classList.remove('is-visible', 'is-dragging');
  }

  function updateEntry(entry) {
    const thumb = entry.thumb;
    if (!thumb) return;

    if (entry.isRoot && !isRootScrollable()) {
      hideThumb(entry);
      return;
    }

    const m = getScrollMetrics(entry);
    if (!m.visible || m.viewH < 24 || m.contentH <= m.viewH + 1) {
      hideThumb(entry);
      return;
    }

    const thumbH = Math.max(THUMB_MIN_HEIGHT, Math.round((m.viewH * m.viewH) / m.contentH));
    const maxTop = Math.max(0, m.viewH - thumbH);
    const maxScroll = Math.max(1, m.contentH - m.viewH);
    const ratio = Math.min(1, Math.max(0, m.scrollTop / maxScroll));
    const top = m.top + Math.round(ratio * maxTop);
    const extraOffset = entry.isRoot ? 0 : (parseFloat(entry.el.dataset.scrollbarOffset) || 0);
    const left = Math.max(
      0,
      Math.min(window.innerWidth - THUMB_WIDTH, m.right - THUMB_WIDTH - THUMB_OFFSET + extraOffset)
    );

    if (top + thumbH <= 0 || top >= window.innerHeight) {
      hideThumb(entry);
      return;
    }

    thumb.style.width = `${THUMB_WIDTH}px`;
    thumb.style.height = `${thumbH}px`;
    thumb.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
    thumb.classList.add('is-visible');
  }

  function updateAll() {
    entries.forEach(updateEntry);
    if (rootEntry) updateEntry(rootEntry);
  }

  function scheduleUpdate() {
    if (updateScheduled) return;
    updateScheduled = true;
    requestAnimationFrame(() => {
      updateScheduled = false;
      updateAll();
    });
  }

  function bindDrag(entry, thumb) {
    thumb.addEventListener('pointerdown', (e) => {
      if (!thumb.classList.contains('is-visible')) return;

      const m = getScrollMetrics(entry);
      if (m.contentH <= m.viewH + 1) return;

      const thumbH = Math.max(THUMB_MIN_HEIGHT, Math.round((m.viewH * m.viewH) / m.contentH));
      entry.drag = {
        startY: e.clientY,
        startScroll: m.scrollTop,
        viewH: m.viewH,
        contentH: m.contentH,
        thumbH
      };
      thumb.classList.add('is-dragging');
      try { thumb.setPointerCapture(e.pointerId); } catch (_) {}
      e.preventDefault();
    });

    thumb.addEventListener('pointermove', (e) => {
      if (!entry.drag) return;

      const d = entry.drag;
      const maxTop = Math.max(1, d.viewH - d.thumbH);
      const maxScroll = Math.max(1, d.contentH - d.viewH);
      const next = d.startScroll + ((e.clientY - d.startY) / maxTop) * maxScroll;

      if (entry.isRoot) {
        const scrolling = document.scrollingElement || document.documentElement;
        scrolling.scrollTop = next;
        window.scrollTo(0, next);
      } else {
        entry.el.scrollTop = next;
      }
    });

    const endDrag = (e) => {
      if (!entry.drag) return;
      entry.drag = null;
      thumb.classList.remove('is-dragging');
      try { thumb.releasePointerCapture(e.pointerId); } catch (_) {}
    };

    thumb.addEventListener('pointerup', endDrag);
    thumb.addEventListener('pointercancel', endDrag);
  }

  function createThumb(entry) {
    const thumb = document.createElement('div');
    thumb.className = 'ui-scroll-thumb';
    thumb.setAttribute('aria-hidden', 'true');
    document.body.appendChild(thumb);
    bindDrag(entry, thumb);
    return thumb;
  }

  function register(el) {
    if (entries.has(el)) return entries.get(el);

    el.classList.add('ui-custom-scroll');

    const entry = {
      el,
      isRoot: false,
      thumb: null,
      drag: null,
      onScroll: null,
      ro: null
    };

    entry.thumb = createThumb(entry);
    entry.onScroll = () => scheduleUpdate();
    el.addEventListener('scroll', entry.onScroll, { passive: true });

    if (window.ResizeObserver) {
      entry.ro = new ResizeObserver(() => scheduleUpdate());
      entry.ro.observe(el);
    }

    entries.set(el, entry);
    updateEntry(entry);
    return entry;
  }

  function destroy(el) {
    const entry = entries.get(el);
    if (!entry) return;

    entries.delete(el);
    if (entry.thumb) entry.thumb.remove();
    if (entry.onScroll) el.removeEventListener('scroll', entry.onScroll);
    if (entry.ro) entry.ro.disconnect();
  }

  function scan() {
    scanScheduled = false;
    const found = new Set();

    document.querySelectorAll('*').forEach((el) => {
      if (!hasVerticalOverflow(el)) return;
      found.add(el);
      if (!entries.has(el)) register(el);
    });

    entries.forEach((entry, el) => {
      if (!el.isConnected || !found.has(el)) destroy(el);
    });

    scheduleUpdate();
  }

  function scheduleScan() {
    if (scanScheduled) return;
    scanScheduled = true;
    setTimeout(scan, 120);
  }

  function initRoot() {
    document.documentElement.classList.add('ui-root-custom-scroll');

    rootEntry = {
      el: document.scrollingElement || document.documentElement,
      isRoot: true,
      thumb: null,
      drag: null
    };
    rootEntry.thumb = createThumb(rootEntry);

    window.addEventListener('scroll', scheduleUpdate, { passive: true });
  }

  function onMutations(mutations) {
    if (mutations.some(({ addedNodes }) => Array.from(addedNodes).some((node) =>
      node instanceof Element && (node.matches('select, input[type="number"]') || node.querySelector('select, input[type="number"]'))
    ))) {
      initNumberControls();
      initCustomSelects();
    }
    let relevant = false;

    for (const mutation of mutations) {
      if (mutation.target instanceof Element && mutation.target.closest('.ui-scroll-thumb')) {
        continue;
      }
      relevant = true;
      break;
    }

    if (!relevant) return;
    scheduleUpdate();
    scheduleScan();
  }

  let activeSelect = null;

  function positionSelect(menu, trigger) {
    const anchor = trigger.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    if (anchor.bottom <= 0 || anchor.top >= window.innerHeight) {
      menu.hidePopover();
      return;
    }
    const below = Math.max(0, window.innerHeight - anchor.bottom - 14);
    const width = Math.min(Math.max(anchor.width, trigger.closest('.slot-pill') ? 300 : 0), viewportWidth - 16);
    menu.style.width = `${width}px`;
    menu.style.left = `${Math.max(8, Math.min(anchor.left, viewportWidth - width - 8))}px`;
    menu.style.maxHeight = `${below}px`;
    menu.style.top = `${anchor.bottom + 6}px`;
  }

  function repositionSelect(event) {
    if (!activeSelect) return;
    const { menu, trigger } = activeSelect;
    if (menu.matches(':popover-open') && !(event.target instanceof Node && menu.contains(event.target))) {
      positionSelect(menu, trigger);
    }
  }

  function initCustomSelects() {
    if (typeof HTMLElement.prototype.showPopover !== 'function') return;
    document.querySelectorAll('select:not(.audio-select-native):not([data-custom-select])').forEach((select) => {
      select.dataset.customSelect = 'true';
      const wrapper = document.createElement('span');
      wrapper.className = 'custom-select';
      select.parentNode.insertBefore(wrapper, select);
      wrapper.appendChild(select);

      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'custom-select-trigger';
      trigger.setAttribute('aria-expanded', 'false');
      const label = document.createElement('span');
      const caret = document.createElement('span');
      caret.className = 'custom-select-caret';
      caret.textContent = '▾';
      trigger.append(label, caret);
      const menu = document.createElement('span');
      menu.className = 'custom-select-menu';
      menu.setAttribute('popover', 'auto');
      trigger.popoverTargetElement = menu;
      menu.setAttribute('role', 'group');
      const fieldName = select.getAttribute('aria-label') || select.title;
      if (fieldName) menu.setAttribute('aria-label', fieldName);
      select.hidden = true;
      Array.from(select.options).forEach((option, index) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'custom-select-option';
        item.textContent = option.textContent;
        item.dataset.value = option.value;
        item.addEventListener('click', () => {
          close();
          trigger.focus();
          select.selectedIndex = index;
          select.dispatchEvent(new Event('change', { bubbles: true }));
        });
        menu.appendChild(item);
      });
      wrapper.append(trigger, menu);
      const update = () => {
        const option = select.options[select.selectedIndex];
        label.textContent = option ? option.textContent : '';
        trigger.title = label.textContent;
        if (fieldName) trigger.setAttribute('aria-label', `${fieldName}: ${label.textContent}`);
        menu.querySelectorAll('.custom-select-option').forEach((item, index) => {
          item.classList.toggle('is-selected', index === select.selectedIndex);
          item.setAttribute('aria-pressed', String(index === select.selectedIndex));
        });
      };
      const close = () => { if (menu.matches(':popover-open')) menu.hidePopover(); };
      trigger.disabled = select.disabled;
      new MutationObserver(() => {
        trigger.disabled = select.disabled;
        if (select.disabled) close();
      }).observe(select, { attributes: true, attributeFilter: ['disabled'] });
      menu.addEventListener('toggle', () => {
        const open = menu.matches(':popover-open');
        wrapper.classList.toggle('is-open', open);
        trigger.setAttribute('aria-expanded', String(open));
        if (!open && activeSelect?.menu === menu) activeSelect = null;
      });
      trigger.addEventListener('click', (event) => {
        event.preventDefault();
        if (menu.matches(':popover-open')) {
          close();
          return;
        }
        if (window.innerHeight - trigger.getBoundingClientRect().bottom < 100) {
          trigger.scrollIntoView({ block: 'center', behavior: 'instant' });
        }
        menu.showPopover();
        positionSelect(menu, trigger);
        activeSelect = { menu, trigger };
        menu.querySelector('.is-selected')?.focus({ preventScroll: true });
      });
      select.addEventListener('change', update);
      update();
    });
  }

  function initNumberControls() {
    document.querySelectorAll('input[type="number"]:not([data-number-control])').forEach((input) => {
      input.dataset.numberControl = 'true';
      const wrapper = document.createElement('span');
      wrapper.className = 'number-control';
      input.parentNode.insertBefore(wrapper, input);
      wrapper.appendChild(input);

      const decrement = document.createElement('button');
      decrement.type = 'button';
      decrement.className = 'number-control-button number-control-minus';
      decrement.setAttribute('aria-label', 'Уменьшить значение');
      decrement.textContent = '−';

      const increment = document.createElement('button');
      increment.type = 'button';
      increment.className = 'number-control-button number-control-plus';
      increment.setAttribute('aria-label', 'Увеличить значение');
      increment.textContent = '+';

      wrapper.prepend(decrement);
      wrapper.append(increment);
      const updateDisabled = () => { decrement.disabled = increment.disabled = input.disabled; };
      new MutationObserver(updateDisabled).observe(input, { attributes: true, attributeFilter: ['disabled'] });
      updateDisabled();
      const change = (direction) => {
        const step = Number(input.step) > 0 ? Number(input.step) : 1;
        const value = Number(input.value || 0) + direction * step;
        const min = input.min === '' ? -Infinity : Number(input.min);
        const max = input.max === '' ? Infinity : Number(input.max);
        input.value = String(Math.min(max, Math.max(min, Number(value.toFixed(6)))));
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      };
      decrement.addEventListener('click', () => change(-1));
      increment.addEventListener('click', () => change(1));
    });
  }

  function init() {
    if (!document.body) return;

    initNumberControls();
    initCustomSelects();
    window.addEventListener('scroll', repositionSelect, { capture: true, passive: true });
    window.addEventListener('resize', repositionSelect);
    initRoot();
    scan();

    if (window.ResizeObserver) {
      new ResizeObserver(scheduleUpdate).observe(document.documentElement);
    }
    window.addEventListener('resize', () => {
      scheduleUpdate();
      scheduleScan();
    }, { passive: true });

    if (window.MutationObserver) {
      new MutationObserver(onMutations).observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['style', 'class', 'hidden', 'open', 'aria-expanded']
      });
    }

    scheduleUpdate();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
