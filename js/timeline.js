/* =========================================================
   timeline.js — تایم‌لاین رابطه
   ========================================================= */
(function () {
  'use strict';
  const NW = window.NW;
  const { el, fa, toast } = NW.ui;
  const J = window.Jalali;

  const timeline = {
    async sorted() {
      const list = await NW.db.all('timeline');
      return list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || J.key(a.date) - J.key(b.date));
    },
    async autoSort() {
      const list = (await NW.db.all('timeline')).sort((a, b) => J.key(a.date) - J.key(b.date) || (a.createdAt || 0) - (b.createdAt || 0));
      for (let i = 0; i < list.length; i++) { list[i].order = i; await NW.db.put('timeline', list[i]); }
      await NW.db.kvSet('tl_manual', false);
    },
    async move(id, dir) {
      const list = await timeline.sorted();
      const i = list.findIndex(x => x.id === id), j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      for (let k = 0; k < list.length; k++) { list[k].order = k; await NW.db.put('timeline', list[k]); }
      await NW.db.kvSet('tl_manual', true);
    },
    async editor(item) {
      const isNew = !item;
      item = item ? { ...item } : { id: NW.uid(), title: '', desc: '', date: J.todayStr(), createdAt: Date.now(), order: 9999 };
      return new Promise(resolve => {
        const title = el('input', { class: 'input', value: item.title, placeholder: 'مثلاً: اولین سفرمون 🌊', maxlength: 80 });
        const desc = el('textarea', { class: 'textarea', placeholder: 'چی شد؟ چه حسی داشتیم؟' }, item.desc || '');
        const date = NW.ui.jdateInput(item.date);
        const pic = NW.ui.imagePicker(item.photo, 'افزودن عکس (اختیاری)');
        const form = el('form', null,
          el('div', { class: 'field' }, el('label', null, 'عنوان'), title),
          el('div', { class: 'field' }, el('label', null, 'تاریخ (شمسی)'), date),
          el('div', { class: 'field' }, el('label', null, 'توضیحات'), desc),
          el('div', { class: 'field' }, el('label', null, 'عکس'), pic),
          el('div', { class: 'row-end' },
            el('button', { type: 'button', class: 'btn btn-ghost', onclick: () => m.close(null) }, 'انصراف'),
            el('button', { class: 'btn btn-primary' }, isNew ? 'افزودن به تایم‌لاین' : 'ذخیره')));
        form.onsubmit = async e => {
          e.preventDefault();
          if (!title.value.trim()) { toast('عنوان رو بنویس', 'warn'); return; }
          Object.assign(item, { title: title.value.trim(), desc: desc.value.trim(), date: date.getValue(), photo: pic.getValue() || null, updatedAt: Date.now() });
          await NW.db.put('timeline', item);
          if (!(await NW.db.kvGet('tl_manual', false))) await timeline.autoSort();
          if (isNew) NW.ach.unlock('first_event');
          toast(isNew ? 'رویداد اضافه شد ✨' : 'ذخیره شد', 'success');
          m.close(item);
        };
        const m = NW.ui.modal(form, { title: isNew ? '🗓️ رویداد جدید' : '✏️ ویرایش رویداد', onClose: v => resolve(v || null) });
      });
    },
    async remove(item, after) {
      if (!await NW.ui.confirm(`رویداد «${item.title}» حذف شود؟`, { danger: true, okText: 'حذف' })) return false;
      await NW.ui.undoDelete('timeline', item, item.title, after);
      return true;
    }
  };

  NW.views = NW.views || {};
  NW.views.timeline = {
    title: 'تایم‌لاین ما',
    async render(root) {
      const add = el('button', { class: 'btn btn-primary', onclick: async () => { if (await timeline.editor()) NW.router.refresh(); } }, '➕ رویداد جدید');
      const days = J.daysSince(NW.settings.startDate);
      root.appendChild(NW.ui.pageHead('🗓️', 'تایم‌لاین ما', `از ${J.pretty(NW.settings.startDate)} تا امروز — ${fa(Math.max(0, days))} روز قصه قشنگ`, add));
      const list = await timeline.sorted();
      const wrap = el('div', { class: 'timeline' });
      if (!list.length) wrap.appendChild(NW.ui.empty('🗓️', 'هنوز رویدادی نیست', 'اولین اتفاق قشنگ رو ثبت کن.'));
      list.forEach((ev, i) => {
        const node = el('div', { class: `tl-item ${i % 2 ? 'left' : 'right'} reveal-scroll` },
          el('div', { class: 'tl-dot' }, i === 0 ? '💜' : '✦'),
          el('div', { class: 'tl-card card' },
            el('div', { class: 'tl-date' }, '🗓️ ' + J.pretty(ev.date), el('small', null, ' · ' + J.weekday(ev.date))),
            ev.photo ? el('img', { class: 'tl-photo', src: NW.ui.blobURL(ev.photo), alt: ev.title, loading: 'lazy' }) : null,
            el('h3', null, ev.title),
            ev.desc ? el('p', null, ev.desc) : null,
            el('div', { class: 'tl-acts' },
              el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => { if (await timeline.editor(ev)) NW.router.refresh(); } }, '✏️ ویرایش'),
              el('button', { class: 'btn btn-ghost btn-sm', onclick: () => timeline.remove(ev, () => NW.router.refresh()) }, '🗑️ حذف'))));
        const img = node.querySelector('.tl-photo');
        if (img) img.onclick = () => NW.memories.lightbox([{ image: ev.photo, title: ev.title, date: ev.date, desc: ev.desc }], 0);
        wrap.appendChild(node);
      });
      wrap.appendChild(el('div', { class: 'tl-item today reveal-scroll' },
        el('div', { class: 'tl-dot now' }, '📍'),
        el('div', { class: 'tl-card card tl-today' }, el('div', { class: 'tl-date' }, 'امروز · ' + J.pretty(J.todayStr())),
          el('h3', null, `${fa(Math.max(0, days))} روز با هم 💞`), el('p', { class: 'muted' }, 'و قصه ما همچنان ادامه داره…'))));
      root.appendChild(wrap);
    }
  };
  NW.timeline = timeline;
})();
