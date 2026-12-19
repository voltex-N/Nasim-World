/* =========================================================
   memories.js — گالری خاطرات
   ========================================================= */
(function () {
  'use strict';
  const NW = window.NW;
  const { el, fa, toast } = NW.ui;
  const J = window.Jalali;
  const DEFAULT_CATS = ['عاشقانه', 'سفر', 'روزهای خاص', 'دورهمی', 'روزمره'];

  const memories = {
    async all() { return NW.db.all('memories'); },
    async categories() {
      const set = new Set(DEFAULT_CATS);
      (await memories.all()).forEach(m => m.category && set.add(m.category));
      return [...set];
    },
    sort(list, mode) {
      const by = {
        custom: (a, b) => (a.order ?? 0) - (b.order ?? 0) || b.createdAt - a.createdAt,
        new: (a, b) => J.key(b.date) - J.key(a.date) || b.createdAt - a.createdAt,
        old: (a, b) => J.key(a.date) - J.key(b.date) || a.createdAt - b.createdAt,
        title: (a, b) => (a.title || '').localeCompare(b.title || '', 'fa')
      }[mode] || ((a, b) => 0);
      return list.slice().sort(by);
    },
    /** فرم افزودن / ویرایش خاطره — در گالری و پنل ادمین مشترک است */
    async editor(item) {
      const isNew = !item;
      item = item ? { ...item } : { id: NW.uid(), title: '', desc: '', date: J.todayStr(), category: 'عاشقانه', createdAt: Date.now(), order: Date.now() };
      const cats = await memories.categories();
      return new Promise(resolve => {
        const pic = NW.ui.imagePicker(item.image, 'انتخاب عکس از گالری / کامپیوتر');
        const title = el('input', { class: 'input', value: item.title, placeholder: 'مثلاً: اولین قرارمون ☕', maxlength: 80, required: true });
        const desc = el('textarea', { class: 'textarea', placeholder: 'یه توضیح کوچولو درباره این لحظه…' }, item.desc);
        const date = NW.ui.jdateInput(item.date);
        const listId = 'cats-' + item.id;
        const cat = el('input', { class: 'input', value: item.category || '', list: listId, placeholder: 'دسته‌بندی' });
        const dl = el('datalist', { id: listId }, cats.map(c => el('option', { value: c })));
        const form = el('form', { class: 'mem-form' },
          el('div', { class: 'field' }, el('label', null, 'عکس'), pic),
          el('div', { class: 'field' }, el('label', null, 'عنوان'), title),
          el('div', { class: 'field' }, el('label', null, 'تاریخ (شمسی)'), date),
          el('div', { class: 'field' }, el('label', null, 'دسته‌بندی'), cat, dl),
          el('div', { class: 'field' }, el('label', null, 'توضیحات'), desc),
          el('div', { class: 'row-end' },
            el('button', { type: 'button', class: 'btn btn-ghost', onclick: () => m.close(null) }, 'انصراف'),
            el('button', { class: 'btn btn-primary', type: 'submit' }, isNew ? 'افزودن به گالری 💜' : 'ذخیره تغییرات')));
        form.onsubmit = async e => {
          e.preventDefault();
          const img = pic.getValue();
          if (!img) { toast('یه عکس انتخاب کن 📷', 'warn'); return; }
          if (!title.value.trim()) { toast('عنوان رو بنویس', 'warn'); return; }
          Object.assign(item, { image: img, title: title.value.trim(), desc: desc.value.trim(), date: date.getValue(), category: cat.value.trim() || 'روزمره', updatedAt: Date.now() });
          try {
            await NW.db.put('memories', item);
            if (isNew) NW.ach.unlock('first_memory');
            toast(isNew ? 'خاطره به گالری اضافه شد ✨' : 'تغییرات ذخیره شد', 'success');
            document.dispatchEvent(new CustomEvent('nw:stats'));
            m.close(item);
          } catch (err) { toast('ذخیره نشد: ' + err.message, 'error'); }
        };
        const m = NW.ui.modal(form, { title: isNew ? '📸 خاطره جدید' : '✏️ ویرایش خاطره', onClose: v => resolve(v || null) });
      });
    },
    async remove(item, after) {
      if (!await NW.ui.confirm(`خاطره «${item.title}» حذف شود؟`, { danger: true, okText: 'حذف' })) return false;
      await NW.ui.undoDelete('memories', item, item.title, after);
      return true;
    },
    /** لایت‌باکس */
    lightbox(list, index, onChange) {
      let i = index;
      const img = el('img', { class: 'lb-img', alt: '' });
      const info = el('div', { class: 'lb-info' });
      const counter = el('span', { class: 'lb-count' });
      const box = el('div', { class: 'lightbox', tabindex: '-1' },
        el('button', { class: 'lb-btn lb-close', 'aria-label': 'بستن', onclick: close }, '✕'),
        el('button', { class: 'lb-btn lb-prev', 'aria-label': 'قبلی', onclick: () => go(-1) }, '›'),
        el('div', { class: 'lb-stage' }, img),
        el('button', { class: 'lb-btn lb-next', 'aria-label': 'بعدی', onclick: () => go(1) }, '‹'),
        el('div', { class: 'lb-bottom' }, info, counter));
      function show() {
        const m = list[i];
        img.classList.remove('in'); void img.offsetWidth;
        img.src = NW.ui.blobURL(m.image); img.alt = m.title; img.classList.add('in');
        info.innerHTML = '';
        info.append(el('h3', null, m.title), el('div', { class: 'lb-meta' }, el('span', { class: 'chip' }, '🗓️ ' + J.pretty(m.date)), m.category ? el('span', { class: 'chip lilac' }, m.category) : null),
          m.desc ? el('p', null, m.desc) : null,
          onChange ? el('div', { class: 'row' },
            el('button', { class: 'btn btn-soft btn-sm', onclick: async () => { const r = await memories.editor(m); if (r) { list[i] = r; show(); onChange(); } } }, '✏️ ویرایش'),
            el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => { if (await memories.remove(m, onChange)) close(); } }, '🗑️ حذف')) : null);
        counter.textContent = `${fa(i + 1)} / ${fa(list.length)}`;
      }
      function go(d) { i = (i + d + list.length) % list.length; show(); }
      const key = e => { if (e.key === 'Escape') close(); if (e.key === 'ArrowLeft') go(1); if (e.key === 'ArrowRight') go(-1); };
      let sx = null;
      box.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
      box.addEventListener('touchend', e => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) go(dx > 0 ? 1 : -1); sx = null; });
      box.addEventListener('click', e => { if (e.target === box || e.target.classList.contains('lb-stage')) close(); });
      function close() { document.removeEventListener('keydown', key, true); box.classList.remove('show'); setTimeout(() => box.remove(), 300); }
      document.addEventListener('keydown', key, true);
      document.body.appendChild(box); show();
      requestAnimationFrame(() => box.classList.add('show'));
      box.focus();
    }
  };

  NW.views = NW.views || {};
  NW.views.memories = {
    title: 'گالری خاطرات',
    async render(root) {
      const state = { q: '', cat: '', sort: NW.local.get('mem_sort', 'custom') };
      const grid = el('div', { class: 'gallery' });
      const search = el('input', { class: 'input', type: 'search', placeholder: 'جست‌وجو در خاطرات…' });
      const catSel = el('select', { class: 'input', 'aria-label': 'دسته‌بندی' });
      const sortSel = el('select', { class: 'input', 'aria-label': 'مرتب‌سازی' },
        el('option', { value: 'custom' }, 'ترتیب دلخواه'), el('option', { value: 'new' }, 'جدیدترین'), el('option', { value: 'old' }, 'قدیمی‌ترین'), el('option', { value: 'title' }, 'عنوان'));
      sortSel.value = state.sort;
      const addBtn = el('button', { class: 'btn btn-primary', onclick: async () => { if (await memories.editor()) refresh(); } }, '➕ خاطره جدید');
      root.appendChild(NW.ui.pageHead('📸', 'گالری خاطرات', 'لحظه‌هایی که نمی‌خوایم هیچ‌وقت یادمون بره', addBtn));
      root.appendChild(el('div', { class: 'toolbar' }, el('div', { class: 'search' }, search), catSel, sortSel));
      root.appendChild(grid);

      let all = [];
      async function refresh() {
        all = await memories.all();
        const cats = [...new Set(all.map(m => m.category).filter(Boolean))];
        const cur = catSel.value;
        catSel.innerHTML = ''; catSel.appendChild(el('option', { value: '' }, 'همه دسته‌ها'));
        cats.forEach(c => catSel.appendChild(el('option', { value: c }, c)));
        catSel.value = cats.includes(cur) ? cur : '';
        draw();
      }
      function draw() {
        const q = state.q.trim().toLowerCase();
        let list = all.filter(m => (!catSel.value || m.category === catSel.value) &&
          (!q || (m.title + ' ' + (m.desc || '') + ' ' + (m.category || '') + ' ' + J.pretty(m.date)).toLowerCase().includes(q)));
        list = memories.sort(list, sortSel.value);
        grid.innerHTML = '';
        if (!all.length) { grid.appendChild(NW.ui.empty('📷', 'هنوز خاطره‌ای ثبت نشده', 'اولین عکس قشنگت رو اضافه کن!', el('button', { class: 'btn btn-primary', onclick: addBtn.onclick }, '➕ افزودن اولین خاطره'))); return; }
        if (!list.length) { grid.appendChild(NW.ui.empty('🔍', 'چیزی پیدا نشد', 'یه کلمه دیگه رو امتحان کن.')); return; }
        list.forEach((m, i) => {
          const card = el('figure', { class: 'mem-card reveal', style: { animationDelay: Math.min(i, 12) * 40 + 'ms' }, tabindex: '0' },
            el('img', { src: NW.ui.blobURL(m.image), alt: m.title, loading: 'lazy' }),
            el('figcaption', null, el('strong', null, m.title), el('span', null, J.pretty(m.date)), m.category ? el('span', { class: 'chip' }, m.category) : null));
          const open = () => memories.lightbox(list, i, refresh);
          card.onclick = open; card.onkeydown = e => { if (e.key === 'Enter') open(); };
          grid.appendChild(card);
        });
      }
      search.oninput = NW.ui.debounce(() => { state.q = search.value; draw(); }, 200);
      catSel.onchange = draw;
      sortSel.onchange = () => { NW.local.set('mem_sort', sortSel.value); draw(); };
      await refresh();
    }
  };
  NW.memories = memories;
})();
