/* Hidden Objects — اشیای قایم‌شده در صحنه شلوغ را پیدا کن */
(function () {
  const NW = window.NW; const { el, fa, shuffle } = NW.ui;
  const TARGETS = 6, TIME = 90, CLUTTER = 46;
  const POOL = [
    ['🧸', 'خرس عروسکی'], ['🎀', 'پاپیون'], ['🍓', 'توت‌فرنگی'], ['🚗', 'ماشین'], ['🎧', 'هدفون'], ['💍', 'انگشتر'],
    ['🌙', 'ماه'], ['🦄', 'اسب تک‌شاخ'], ['🍩', 'دونات'], ['📷', 'دوربین'], ['🔑', 'کلید'], ['🎈', 'بادکنک'],
    ['🌷', 'لاله'], ['🐱', 'گربه'], ['🍰', 'کیک'], ['💌', 'نامه عاشقانه'], ['🕯️', 'شمع'], ['🎁', 'هدیه'],
    ['👑', 'تاج'], ['🦋', 'پروانه'], ['☕', 'فنجون قهوه'], ['🍭', 'آبنبات'], ['🐰', 'خرگوش'], ['🌈', 'رنگین‌کمان'],
    ['⏰', 'ساعت'], ['🎸', 'گیتار'], ['📚', 'کتاب'], ['🍒', 'گیلاس'], ['🧁', 'کاپ‌کیک'], ['🐻', 'خرس'],
    ['🌻', 'آفتابگردان'], ['🍉', 'هندونه'], ['⚽', 'توپ'], ['🎨', 'پالت رنگ'], ['💄', 'رژ لب'], ['🧩', 'پازل']
  ];

  NW.games.register({
    id: 'hidden-objects', icon: '🔎', title: 'Hidden Objects', color: '#ede3ff',
    desc: 'وسایل قایم‌شده تو اتاق شلوغ رو پیدا کن.',
    howto: `اتاق نسیم حسابی شلوغ شده! ${fa(TARGETS)} تا چیزی که پایین صفحه نوشته شده رو بین این همه وسیله پیدا کن و روشون بزن. ${fa(TIME)} ثانیه وقت داری. اگه گیر کردی، از راهنما کمک بگیر (امتیاز کم می‌کنه).`,
    mount(api) {
      let timer, left, found, targets, room, listEl, hintsUsed;
      return {
        start() {
          left = TIME; found = 0; hintsUsed = 0;
          const pool = shuffle(POOL);
          targets = pool.slice(0, TARGETS).map(([e, n]) => ({ e, n, found: false }));
          const decoys = pool.slice(TARGETS);
          room = el('div', { class: 'ho-room' });
          // جاگذاری با شبکه نامنظم تا همه‌چیز داخل کادر و کمی روی هم باشد
          const spots = [];
          const cols = 9, rows = 7;
          for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) spots.push([(x + .5) / cols * 100, (y + .5) / rows * 100]);
          const places = shuffle(spots);
          const items = [];
          targets.forEach((t, i) => items.push({ e: t.e, target: t, p: places[i] }));
          for (let k = 0; k < CLUTTER && TARGETS + k < places.length; k++) items.push({ e: decoys[k % decoys.length][0], p: places[TARGETS + k] });
          items.forEach(it => {
            const jx = (Math.random() - .5) * 7, jy = (Math.random() - .5) * 8;
            const b = el('button', {
              class: 'ho-item', 'aria-label': 'شیء',
              style: { left: `calc(${Math.min(95, Math.max(5, it.p[0] + jx))}% - 1em)`, top: `calc(${Math.min(93, Math.max(6, it.p[1] + jy))}% - .6em)`, fontSize: (1.3 + Math.random() * 1.1).toFixed(2) + 'rem', transform: `rotate(${Math.round(Math.random() * 70 - 35)}deg)`, opacity: (0.75 + Math.random() * .25).toFixed(2) }
            }, it.e);
            b.onclick = e => { e.stopPropagation(); tap(it, b); };
            if (it.target) it.target.btn = b;
            room.appendChild(b);
          });
          room.onclick = () => { if (!api.ended) { api.addScore(-5); room.classList.remove('miss'); void room.offsetWidth; room.classList.add('miss'); } };
          listEl = el('div', { class: 'ho-list' });
          api.stage.append(room, listEl,
            el('div', { class: 'row', style: { justifyContent: 'center', marginTop: '.6rem' } }, el('button', { class: 'btn btn-soft btn-sm', onclick: hint }, '💡 راهنما (−۵۰)')));
          renderList();
          timer = setInterval(() => { left--; upd(); if (left <= 0) api.lose(`${fa(found)} از ${fa(TARGETS)} پیدا شد. وقت تموم شد ⏰`); }, 1000);
          upd();
        },
        stop() { clearInterval(timer); }
      };
      function upd() { api.status(`🔎 ${fa(found)} از ${fa(TARGETS)} · ⏱ ${fa(left)} ثانیه`); }
      function renderList() {
        listEl.innerHTML = '';
        targets.forEach(t => listEl.appendChild(el('span', { class: `ho-target ${t.found ? 'got' : ''}` }, el('b', null, t.e), t.n)));
      }
      function tap(it, b) {
        if (api.ended) return;
        if (it.target && !it.target.found) {
          it.target.found = true; found++;
          b.classList.add('found'); b.disabled = true;
          api.addScore(100);
          renderList(); upd();
          if (found === TARGETS) { api.addScore(left * 4); api.win(`همه رو با ${fa(TIME - left)} ثانیه پیدا کردی${hintsUsed ? ` (با ${fa(hintsUsed)} راهنما)` : ''}! 🔎💜`); }
        } else if (!it.target) {
          api.addScore(-10);
          b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope');
        }
      }
      function hint() {
        if (api.ended) return;
        const t = targets.find(x => !x.found); if (!t) return;
        hintsUsed++; api.addScore(-50);
        t.btn.classList.add('hint'); setTimeout(() => t.btn && t.btn.classList.remove('hint'), 2200);
      }
    }
  });
})();
