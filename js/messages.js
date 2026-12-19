/* =========================================================
   messages.js — پیام‌های روزانه تصادفی
   ========================================================= */
(function () {
  'use strict';
  const NW = window.NW;
  const { el } = NW.ui;

  const messages = {
    data: [],
    async load() {
      messages.data = await NW.db.kvGet('messages', null);
      if (!Array.isArray(messages.data)) {
        messages.data = NW.DEFAULTS.messages.slice();
        await NW.db.kvSet('messages', messages.data);
      }
      return messages.data;
    },
    async save(list) { messages.data = list; await NW.db.kvSet('messages', list); },
    /** پیام تصادفی (تکرار پیام قبلی را تا حد امکان نمی‌دهد) */
    random() {
      const list = messages.data;
      if (!list.length) return 'دوستت دارم 💜';
      const last = NW.local.get('last_message', -1);
      let i = Math.floor(Math.random() * list.length);
      if (list.length > 1 && i === last) i = (i + 1) % list.length;
      NW.local.set('last_message', i);
      messages.current = list[i];
      return list[i];
    },
    current: '',
    /** کارت پیام هنگام ورود */
    showWelcome() {
      const text = messages.current || messages.random();
      const card = el('div', { class: 'daily-pop' },
        el('div', { class: 'daily-ic' }, '💌'),
        el('small', null, 'پیام امروزت'),
        el('p', null, text),
        el('button', { class: 'btn btn-primary btn-sm', onclick: () => close() }, 'مرسی 💜'));
      document.body.appendChild(card);
      requestAnimationFrame(() => card.classList.add('show'));
      const t = setTimeout(close, 9000);
      function close() { clearTimeout(t); card.classList.remove('show'); setTimeout(() => card.remove(), 600); }
    }
  };
  NW.messages = messages;
})();
