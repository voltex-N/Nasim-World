/* =========================================================
   diary.js — دفتر خاطرات دیجیتال (شبیه دفتر واقعی)
   ========================================================= */
(function () {
  'use strict';
  const NW = window.NW;
  const { el, fa, toast } = NW.ui;
  const J = window.Jalali;

  const diary = {
    async sorted() {
      return (await NW.db.all('diary')).sort((a, b) => J.key(a.date) - J.key(b.date) || (a.createdAt || 0) - (b.createdAt || 0));
    },
    async editor(item) {
      const isNew = !item;
      const s = NW.settings;
      item = item ? { ...item } : { id: NW.uid(), title: '', text: '', date: J.todayStr(), author: s.herName || 'نسیم', createdAt: Date.now() };
      return new Promise(resolve => {
        const title = el('input', { class: 'input', value: item.title, placeholder: 'عنوان این صفحه', maxlength: 80 });
        const text = el('textarea', { class: 'textarea diary-ta', placeholder: 'دفتر جان، امروز…' }, item.text || '');
        const date = NW.ui.jdateInput(item.date);
        const authors = [s.herName || 'نسیم', s.myName || 'من', 'هر دومون 💞'];
        const author = el('select', { class: 'input' }, [...new Set([...authors, item.author])].map(a => el('option', { value: a }, a)));
        author.value = item.author;
        const pic = NW.ui.imagePicker(item.photo, 'افزودن عکس (اختیاری)');
        const form = el('form', null,
          el('div', { class: 'field' }, el('label', null, 'عنوان'), title),
          el('div', { class: 'row' }, el('div', { class: 'field grow' }, el('label', null, 'تاریخ'), date), el('div', { class: 'field' }, el('label', null, 'نویسنده'), author)),
          el('div', { class: 'field' }, el('label', null, 'متن خاطره'), text),
          el('div', { class: 'field' }, el('label', null, 'عکس'), pic),
          el('div', { class: 'row-end' },
            el('button', { type: 'button', class: 'btn btn-ghost', onclick: () => m.close(null) }, 'انصراف'),
            el('button', { class: 'btn btn-primary' }, isNew ? 'نوشتن در دفتر ✍️' : 'ذخیره')));
        form.onsubmit = async e => {
          e.preventDefault();
          if (!text.value.trim() && !title.value.trim()) { toast('یه چیزی بنویس 🙂', 'warn'); return; }
          Object.assign(item, { title: title.value.trim(), text: text.value, date: date.getValue(), author: author.value, photo: pic.getValue() || null, updatedAt: Date.now() });
          await NW.db.put('diary', item);
          if (isNew) NW.ach.unlock('first_diary');
          toast('در دفتر ثبت شد 📔', 'success');
          m.close(item);
        };
        const m = NW.ui.modal(form, { title: isNew ? '✍️ صفحه جدید' : '✏️ ویرایش صفحه', class: 'modal-lg', onClose: v => resolve(v || null) });
      });
    },
    async remove(item, after) {
      if (!await NW.ui.confirm(`صفحه «${item.title || 'بدون عنوان'}» از دفتر حذف شود؟`, { danger: true, okText: 'حذف' })) return false;
      await NW.ui.undoDelete('diary', item, item.title || 'صفحه دفتر', after);
      return true;
    }
  };

  let cleanup = [];
  NW.views = NW.views || {};
  NW.views.diary = {
    title: 'دفتر خاطرات',
    async render(root) {
      let pages = await diary.sorted();
      let idx = 0; // اندیس اولین صفحه نمایش‌داده‌شده
      const mq = matchMedia('(max-width: 820px)');
      const per = () => (mq.matches ? 1 : 2);
      const book = el('div', { class: 'book' });
      const spread = el('div', { class: 'spread' });
      const indicator = el('span', { class: 'book-ind' });
      const prevBtn = el('button', { class: 'btn btn-soft btn-sm', onclick: () => turn(1) }, '→ ورق قبلی');
      const nextBtn = el('button', { class: 'btn btn-soft btn-sm', onclick: () => turn(-1) }, 'ورق بعدی ←');
      const search = el('input', { class: 'input', type: 'search', placeholder: 'جست‌وجو بین خاطرات…' });
      const results = el('div', { class: 'diary-results' });

      const cover = el('button', { class: 'book-cover', onclick: openBook },
        el('div', { class: 'cover-deco' }, '🎀'), el('h2', null, 'دفتر خاطرات ما'), el('p', null, 'Nasim & Me'),
        el('div', { class: 'cover-hearts' }, '💜 ✦ 💜 ✦ 💜'), el('small', null, 'برای باز کردن بزن'));
      function openBook() { book.classList.add('open'); sessionStorage.setItem('nw_diary_open', '1'); draw(); }

      const writeBtn = el('button', { class: 'btn btn-primary', onclick: async () => { const r = await diary.editor(); if (r) { pages = await diary.sorted(); const i = pages.findIndex(p => p.id === r.id); idx = i - (i % per()); if (!book.classList.contains('open')) openBook(); else draw(); } } }, '✍️ صفحه جدید');
      root.appendChild(NW.ui.pageHead('📔', 'دفتر خاطرات', 'صفحه‌هایی که با هم پرشون می‌کنیم', writeBtn));
      root.appendChild(el('div', { class: 'toolbar' }, el('div', { class: 'search' }, search)));
      root.appendChild(results);
      book.append(cover, el('div', { class: 'book-inner' }, spread, el('div', { class: 'book-nav' }, prevBtn, indicator, nextBtn)));
      root.appendChild(book);

      function pageEl(p, num) {
        if (!p) return el('div', { class: 'page blank' }, el('div', { class: 'page-lines' }), el('div', { class: 'page-blank-msg' }, pages.length ? '✦ پایان صفحه‌ها ✦' : 'این دفتر منتظر اولین خاطره‌ست…', el('br'), el('button', { class: 'btn btn-soft btn-sm', onclick: () => writeBtn.click() }, '✍️ نوشتن')), el('span', { class: 'page-num' }, fa(num)));
        return el('article', { class: 'page' },
          el('div', { class: 'page-corner' }),
          el('header', { class: 'page-head' }, el('span', { class: 'page-date' }, J.pretty(p.date)), el('span', { class: 'page-author' }, '✍️ ' + (p.author || ''))),
          p.title ? el('h3', { class: 'page-title' }, p.title) : null,
          p.photo ? el('img', { class: 'page-photo', src: NW.ui.blobURL(p.photo), alt: p.title || '' }) : null,
          el('div', { class: 'page-text' }, p.text),
          el('div', { class: 'page-acts' },
            el('button', { class: 'mini', title: 'ویرایش', onclick: async () => { if (await diary.editor(p)) { pages = await diary.sorted(); draw(); } } }, '✏️'),
            el('button', { class: 'mini', title: 'حذف', onclick: () => diary.remove(p, async () => { pages = await diary.sorted(); if (idx >= pages.length) idx = Math.max(0, pages.length - per()); draw(); }) }, '🗑️')),
          el('span', { class: 'page-num' }, fa(num)));
      }
      function draw(anim) {
        const n = per();
        idx = Math.max(0, Math.min(idx, Math.max(0, pages.length - 1)));
        idx -= idx % n;
        spread.innerHTML = '';
        spread.className = 'spread' + (anim ? ' ' + anim : '');
        for (let k = 0; k < n; k++) spread.appendChild(pageEl(pages[idx + k], idx + k + 1));
        const total = Math.max(1, Math.ceil(pages.length / n));
        indicator.textContent = `${fa(Math.floor(idx / n) + 1)} از ${fa(total)}`;
        prevBtn.disabled = idx === 0;
        nextBtn.disabled = idx + n >= pages.length;
      }
      let busy = false;
      function turn(dir) {
        // dir = -1 → ورق بعدی، 1 → ورق قبلی
        const n = per();
        const target = idx - dir * n;
        if (busy || target < 0 || target >= Math.max(pages.length, 1)) return;
        busy = true;
        spread.classList.add(dir < 0 ? 'turn-out-next' : 'turn-out-prev');
        setTimeout(() => { idx = target; draw(dir < 0 ? 'turn-in-next' : 'turn-in-prev'); setTimeout(() => { busy = false; }, 380); }, 380);
      }
      search.oninput = NW.ui.debounce(() => {
        const q = search.value.trim().toLowerCase();
        results.innerHTML = '';
        if (!q) return;
        const found = pages.map((p, i) => ({ p, i })).filter(({ p }) => ((p.title || '') + ' ' + (p.text || '') + ' ' + (p.author || '') + ' ' + J.pretty(p.date)).toLowerCase().includes(q));
        if (!found.length) { results.appendChild(el('p', { class: 'muted' }, 'چیزی پیدا نشد.')); return; }
        found.forEach(({ p, i }) => results.appendChild(el('button', {
          class: 'diary-hit', onclick: () => { idx = i; if (!book.classList.contains('open')) openBook(); else draw('turn-in-next'); search.value = ''; results.innerHTML = ''; book.scrollIntoView({ behavior: 'smooth' }); }
        }, el('strong', null, p.title || 'بدون عنوان'), el('span', null, `${J.pretty(p.date)} · صفحه ${fa(i + 1)}`))));
      }, 200);

      const keys = e => { if (!book.classList.contains('open') || /input|textarea|select/i.test(document.activeElement.tagName)) return; if (e.key === 'ArrowLeft') turn(-1); if (e.key === 'ArrowRight') turn(1); };
      document.addEventListener('keydown', keys);
      let sx = null;
      spread.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
      spread.addEventListener('touchend', e => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 60) turn(dx > 0 ? -1 : 1); sx = null; });
      const onMq = () => draw();
      mq.addEventListener ? mq.addEventListener('change', onMq) : mq.addListener(onMq);
      cleanup = [() => document.removeEventListener('keydown', keys), () => (mq.removeEventListener ? mq.removeEventListener('change', onMq) : mq.removeListener(onMq))];
      if (sessionStorage.getItem('nw_diary_open') === '1') openBook(); else draw();
    },
    destroy() { cleanup.forEach(f => f()); cleanup = []; }
  };
  NW.diary = diary;
})();
