/* =========================================================
   letters.js — نامه‌های مخفی
   ========================================================= */
(function () {
  'use strict';
  const NW = window.NW;
  const { el, fa } = NW.ui;

  const letters = {
    data: [],
    async load() {
      letters.data = await NW.db.kvGet('letters', null);
      if (!Array.isArray(letters.data)) {
        letters.data = NW.DEFAULTS.letters.map(l => ({ ...l }));
        await NW.db.kvSet('letters', letters.data);
      }
      letters.final = await NW.db.kvGet('final_letter', null);
      return letters.data;
    },
    final: null,
    finalText() { return letters.final || NW.DEFAULTS.finalLetter; },
    async saveFinal(t) { letters.final = t && t.trim() ? t : null; await NW.db.kvSet('final_letter', letters.final); },
    allFound: () => letters.total() > 0 && letters.foundCount() >= letters.total(),
    /** نامه‌ی اصلی — فقط بعد از پیدا کردن همه‌ی نامه‌ها */
    openFinal(preview) {
      const lines = letters.finalText().split('\n');
      const sign = lines.length > 1 && /^\s*-/.test(lines[lines.length - 1]) ? lines.pop() : '';
      const wrap = el('div', { class: 'final-letter' },
        el('div', { class: 'fl-seal' }, '💜'),
        el('h2', null, 'نامه‌ی اصلی'),
        el('div', { class: 'fl-text' }, lines.map(t => el('p', null, t))),
        sign ? el('div', { class: 'fl-sign' }, '— ' + sign.replace(/^\s*-\s*/, '') + ' 💜') : null);
      if (!preview) { NW.local.set('final_seen', true); NW.ach.unlock('final_letter'); }
      return NW.ui.modal(wrap, { class: 'modal-final', noFocus: true });
    },
    async save(list) { letters.data = list; await NW.db.kvSet('letters', list); document.dispatchEvent(new CustomEvent('nw:stats')); },
    found: () => NW.local.get('letters_found', []),
    foundCount: () => letters.data.filter(l => letters.found().includes(l.id)).length,
    total: () => letters.data.length,
    unfoundCount: () => letters.total() - letters.foundCount(),
    markFound(id) {
      const f = letters.found();
      if (f.includes(id)) return;
      f.push(id); NW.local.set('letters_found', f);
      const n = letters.foundCount();
      NW.ach.unlock('first_letter');
      if (n >= 5) NW.ach.unlock('five_letters');
      if (n >= letters.total() && letters.total() > 0) NW.ach.unlock('all_letters');
      document.dispatchEvent(new CustomEvent('nw:stats'));
    },
    /** قرار دادن پاکت‌های پیدا‌نشده در صفحه فعلی */
    place(view, root) {
      const f = letters.found();
      letters.data.forEach(l => {
        if (l.view !== view || f.includes(l.id)) return;
        const btn = el('button', { class: `envelope-spot pos-${l.pos || 'br'}`, 'aria-label': 'یه چیز کوچولو اینجاست…', title: '💌' }, el('span', { class: 'env-mini' }));
        btn.addEventListener('click', e => {
          e.stopPropagation();
          btn.classList.add('taken');
          letters.markFound(l.id);
          setTimeout(() => btn.remove(), 400);
          letters.open(l);
        });
        root.appendChild(btn);
      });
    },
    /** نمایش نامه با انیمیشن باز شدن پاکت */
    open(l) {
      const idx = letters.data.indexOf(l) + 1;
      const wrap = el('div', { class: 'letter-scene' },
        el('div', { class: 'big-envelope' },
          el('div', { class: 'env-back' }),
          el('div', { class: 'env-paper' },
            el('div', { class: 'paper-num' }, `نامه شماره ${fa(idx)}`),
            el('p', { class: 'paper-text' }, l.text),
            el('div', { class: 'paper-sign' }, '💜')),
          el('div', { class: 'env-front' }),
          el('div', { class: 'env-flap' }),
          el('div', { class: 'env-seal' }, '💜')),
        el('p', { class: 'muted center letter-count' }, `${fa(letters.foundCount())} از ${fa(letters.total())} نامه پیدا شده`));
      const m = NW.ui.modal(wrap, { class: 'modal-letter', noFocus: true, onClose: () => {
        if (letters.allFound() && !NW.local.get('final_seen', false)) setTimeout(letters.openFinal, 500);
      } });
      setTimeout(() => wrap.classList.add('opening'), 350);
      setTimeout(() => { wrap.classList.add('opened'); }, 1100);
      return m;
    }
  };

  /* صفحه صندوق نامه‌ها */
  NW.views = NW.views || {};
  NW.views.letters = {
    title: 'صندوق نامه‌ها',
    render(root) {
      const f = letters.found();
      root.appendChild(NW.ui.pageHead('💌', 'صندوق نامه‌ها', `${fa(letters.foundCount())} از ${fa(letters.total())} نامه پیدا شده — بقیه گوشه‌کنار دنیای نسیم قایم شدن!`));
      const grid = el('div', { class: 'letters-grid' });
      letters.data.forEach((l, i) => {
        const isFound = f.includes(l.id);
        const card = el('button', { class: `letter-card ${isFound ? 'found' : 'hidden-l'}`, disabled: !isFound },
          el('div', { class: 'lc-env' }, isFound ? '💌' : '✉️'),
          el('strong', null, `نامه ${fa(i + 1)}`),
          el('small', null, isFound ? 'برای خوندن دوباره بزن' : `جایی در «${NW.DEFAULTS.letterViews[l.view] || '؟'}»`));
        if (isFound) card.onclick = () => letters.open(l);
        grid.appendChild(card);
      });
      const done = letters.allFound();
      const fin = el('button', { class: `letter-card final ${done ? 'found' : 'hidden-l'}`, disabled: !done },
        el('div', { class: 'lc-env' }, done ? '💜' : '🔒'),
        el('strong', null, 'نامه‌ی اصلی'),
        el('small', null, done ? 'برای خوندن بزن' : 'با پیدا کردن همه‌ی نامه‌ها باز می‌شه'));
      if (done) fin.onclick = () => letters.openFinal();
      grid.appendChild(fin);
      root.appendChild(grid);
      if (done) root.appendChild(el('div', { class: 'card center celebrate' }, el('h3', null, '🎉 همه نامه‌ها رو پیدا کردی!'), el('p', null, 'تو بهترین کارآگاه دنیایی 💜')));
    }
  };
  NW.letters = letters;
})();
