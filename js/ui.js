/* =========================================================
   ui.js — ابزارهای رابط کاربری مشترک
   ========================================================= */
(function () {
  'use strict';
  const NW = window.NW = window.NW || {};

  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => Array.from(root.querySelectorAll(s));

  /** ساخت المان: el('div', {class:'x', onclick: fn}, 'متن', child) */
  function el(tag, attrs, ...children) {
    const e = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'class') e.className = v;
        else if (k === 'html') e.innerHTML = v;
        else if (k === 'text') e.textContent = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
        else if (k === 'dataset') Object.assign(e.dataset, v);
        else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
        else if (v === true) e.setAttribute(k, '');
        else e.setAttribute(k, v);
      }
    }
    children.flat().forEach(c => {
      if (c === null || c === undefined || c === false) return;
      e.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
    });
    return e;
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fa = n => window.Jalali.fa(n);
  const fmtTime = s => { if (!isFinite(s) || s < 0) s = 0; const m = Math.floor(s / 60), x = Math.floor(s % 60); return `${m}:${String(x).padStart(2, '0')}`; };

  /* ---------- Toast ---------- */
  function toast(msg, type = 'info', ms = 3200, action) {
    const root = $('#toast-root');
    const icons = { info: '💜', success: '✨', warn: '⚠️', error: '💔' };
    const t = el('div', { class: `toast toast-${type}` }, el('span', { class: 'toast-ic' }, icons[type] || '💜'), el('span', { class: 'toast-msg' }, msg));
    if (action) t.appendChild(el('button', { class: 'toast-act', onclick: () => { action.fn(); close(); } }, action.label));
    root.appendChild(t);
    requestAnimationFrame(() => t.classList.add('show'));
    let timer = setTimeout(close, ms);
    function close() { clearTimeout(timer); t.classList.remove('show'); setTimeout(() => t.remove(), 400); }
    return close;
  }

  /* ---------- Modal ---------- */
  const modalStack = [];
  function modal(content, opts = {}) {
    const root = $('#modal-root');
    const box = el('div', { class: `modal ${opts.class || ''}`, role: 'dialog', 'aria-modal': 'true' });
    if (opts.title) box.appendChild(el('div', { class: 'modal-head' }, el('h3', null, opts.title), el('button', { class: 'icon-btn modal-x', 'aria-label': 'بستن', onclick: () => close() }, '✕')));
    const body = el('div', { class: 'modal-body' });
    if (typeof content === 'string') body.innerHTML = content; else if (content) body.appendChild(content);
    box.appendChild(body);
    const back = el('div', { class: 'modal-back' }, box);
    back.addEventListener('mousedown', e => { if (e.target === back && !opts.sticky) close(); });
    root.appendChild(back);
    requestAnimationFrame(() => back.classList.add('show'));
    let closed = false;
    function close(val) {
      if (closed) return; closed = true;
      back.classList.remove('show');
      const i = modalStack.indexOf(api); if (i >= 0) modalStack.splice(i, 1);
      setTimeout(() => back.remove(), 300);
      opts.onClose && opts.onClose(val);
    }
    const api = { close, box, body, back };
    modalStack.push(api);
    const f = box.querySelector('input,textarea,select'); if (f && !opts.noFocus) setTimeout(() => f.focus(), 120);
    return api;
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && modalStack.length) modalStack[modalStack.length - 1].close();
  });

  function confirmBox(msg, { okText = 'بله', cancelText = 'انصراف', danger = false, title = 'مطمئنی؟' } = {}) {
    return new Promise(res => {
      const wrap = el('div', { class: 'confirm' },
        el('p', null, msg),
        el('div', { class: 'row-end' },
          el('button', { class: 'btn btn-ghost', onclick: () => m.close(false) }, cancelText),
          el('button', { class: `btn ${danger ? 'btn-danger' : 'btn-primary'}`, onclick: () => m.close(true) }, okText)));
      const m = modal(wrap, { title, class: 'modal-sm', onClose: v => res(!!v) });
    });
  }

  /** حذف با امکان بازگردانی (Undo) */
  async function undoDelete(store, item, label, after) {
    await NW.db.del(store, item.id);
    after && after();
    toast(`«${label}» حذف شد`, 'info', 7000, {
      label: 'بازگردانی ↩', fn: async () => { await NW.db.put(store, item); toast('بازگردانده شد', 'success'); after && after(); }
    });
  }

  /* ---------- انتخاب تاریخ شمسی ---------- */
  function jdateInput(value) {
    const J = window.Jalali;
    const now = J.toJalali(new Date());
    const p = J.parse(value) || { jy: now.jy, jm: now.jm, jd: now.jd };
    const ys = el('select', { class: 'input', 'aria-label': 'سال' });
    for (let y = now.jy + 2; y >= 1370; y--) ys.appendChild(el('option', { value: y }, fa(y)));
    const ms = el('select', { class: 'input', 'aria-label': 'ماه' });
    J.MONTHS.forEach((m, i) => ms.appendChild(el('option', { value: i + 1 }, m)));
    const ds = el('select', { class: 'input', 'aria-label': 'روز' });
    function fillDays() {
      const cur = +ds.value || p.jd;
      const len = J.monthLength(+ys.value, +ms.value);
      ds.innerHTML = '';
      for (let d = 1; d <= len; d++) ds.appendChild(el('option', { value: d }, fa(d)));
      ds.value = Math.min(cur, len);
    }
    ys.value = p.jy; ms.value = p.jm; fillDays(); ds.value = p.jd;
    ys.onchange = fillDays; ms.onchange = fillDays;
    const wrap = el('div', { class: 'jdate' }, ds, ms, ys,
      el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { ys.value = now.jy; ms.value = now.jm; fillDays(); ds.value = now.jd; } }, 'امروز'));
    wrap.getValue = () => J.str(+ys.value, +ms.value, +ds.value);
    return wrap;
  }

  /* ---------- فشرده‌سازی عکس ---------- */
  function compressImage(file, maxSize = 1600, quality = 0.85) {
    return new Promise((resolve) => {
      if (!file || !file.type || !file.type.startsWith('image/') || file.type === 'image/gif' || file.type === 'image/svg+xml') { resolve(file); return; }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        let { width: w, height: h } = img;
        const scale = Math.min(1, maxSize / Math.max(w, h));
        w = Math.round(w * scale); h = Math.round(h * scale);
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        c.toBlob(b => resolve(b && b.size < file.size ? b : file), 'image/jpeg', quality);
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
      img.src = url;
    });
  }

  /* ---------- مدیریت ObjectURL ها (جلوگیری از نشت حافظه) ---------- */
  const urlCache = new WeakMap();
  function blobURL(blob) {
    if (!blob) return '';
    if (typeof blob === 'string') return blob;
    let u = urlCache.get(blob);
    if (!u) { u = URL.createObjectURL(blob); urlCache.set(blob, u); }
    return u;
  }

  /** ورودی عکس با پیش‌نمایش */
  function imagePicker(current, label = 'انتخاب عکس') {
    let file = current || null;
    const preview = el('div', { class: 'img-preview' });
    const input = el('input', { type: 'file', accept: 'image/*', hidden: true });
    const removeBtn = el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { file = null; render(); } }, 'حذف عکس');
    function render() {
      preview.innerHTML = '';
      if (file) preview.appendChild(el('img', { src: blobURL(file), alt: 'پیش‌نمایش' }));
      else preview.appendChild(el('span', { class: 'muted' }, 'هنوز عکسی انتخاب نشده 📷'));
      removeBtn.hidden = !file;
    }
    input.onchange = async () => {
      if (!input.files[0]) return;
      preview.classList.add('loading');
      file = await compressImage(input.files[0]);
      preview.classList.remove('loading');
      render();
    };
    const wrap = el('div', { class: 'img-picker' }, preview,
      el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn btn-soft btn-sm', onclick: () => input.click() }, '📷 ' + label), removeBtn), input);
    render();
    wrap.getValue = () => file;
    return wrap;
  }

  /* افکت پخش شکلک حذف شد (برای جلوگیری از لگ). تابع خالی می‌ماند تا کد قدیمی خطا ندهد. */
  const fx = { burst() {} };

  /** حالت خالی */
  const empty = (icon, title, text, action) => el('div', { class: 'empty' },
    el('div', { class: 'empty-ic' }, icon), el('h3', null, title), text ? el('p', { class: 'muted' }, text) : null, action || null);
  const loading = (text = 'در حال بارگذاری…') => el('div', { class: 'loading-box' }, el('div', { class: 'spinner' }), el('p', null, text));

  /** سرصفحه بخش‌ها */
  const pageHead = (icon, title, sub, ...actions) => el('div', { class: 'page-head' },
    el('div', { class: 'page-title' }, el('span', { class: 'page-ic' }, icon), el('div', null, el('h1', null, title), sub ? el('p', { class: 'muted' }, sub) : null)),
    actions.length ? el('div', { class: 'page-actions' }, ...actions) : null);

  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  /** بارگذاری اسکریپت خارجی با Timeout */
  function loadScript(src, timeout = 15000) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      const t = setTimeout(() => { s.remove(); rej(new Error('timeout')); }, timeout);
      s.src = src; s.async = true;
      s.onload = () => { clearTimeout(t); res(); };
      s.onerror = () => { clearTimeout(t); s.remove(); rej(new Error('load failed')); };
      document.head.appendChild(s);
    });
  }

  NW.ui = { $, $$, el, esc, fa, fmtTime, toast, modal, confirm: confirmBox, undoDelete, jdateInput, compressImage, blobURL, imagePicker, fx, empty, loading, pageHead, shuffle, debounce, loadScript };
})();
