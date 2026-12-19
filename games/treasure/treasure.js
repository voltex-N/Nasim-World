/* Treasure Hunt — گنج قایم‌شده را با راهنمای گرم/سرد پیدا کن */
(function () {
  const NW = window.NW; const { el, fa } = NW.ui;
  NW.games.register({
    id: 'treasure', icon: '🗺️', title: 'Treasure Hunt', color: '#c8cdff',
    desc: 'گنج عشق رو تو نقشه پیدا کن.',
    howto: 'یه صندوقچه گنج 💎 تو این نقشه ۸×۸ قایم شده. ۱۲ بار می‌تونی بکنی. بعد از هر بار، می‌گم چقدر نزدیکی (🔥 داغ تا 🧊 یخ). ۳ تا قلب 💜 هم قایمه که یه فرصت اضافه بهت می‌دن!',
    mount(api) {
      const N = 8; let tx, ty, digs, hearts;
      return {
        start() {
          tx = Math.floor(Math.random() * N); ty = Math.floor(Math.random() * N);
          digs = 12; hearts = new Set();
          while (hearts.size < 3) { const h = Math.floor(Math.random() * N * N); if (h !== ty * N + tx) hearts.add(h); }
          const grid = el('div', { class: 'tr-grid', style: { gridTemplateColumns: `repeat(${N}, 1fr)` } });
          const hint = el('div', { class: 'tr-hint' }, 'یه خونه رو انتخاب کن تا بکنیم ⛏️');
          for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
            const c = el('button', { class: 'tr-cell', 'aria-label': `خانه ${x + 1}، ${y + 1}` }, '🌿');
            c.onclick = () => dig(c, x, y);
            grid.appendChild(c);
          }
          api.stage.append(hint, grid);
          upd();
          function upd() { api.status(`⛏️ ${fa(digs)} بار کندن باقی مونده`); }
          function dig(c, x, y) {
            if (api.ended || c.disabled) return;
            c.disabled = true; digs--;
            if (x === tx && y === ty) {
              c.textContent = '💎'; c.classList.add('found');
              api.setScore(300 + digs * 100);
              api.win(`گنج رو با ${fa(12 - digs)} بار کندن پیدا کردی!`);
              return;
            }
            const idx = y * N + x;
            if (hearts.has(idx)) { hearts.delete(idx); digs++; api.addScore(50); c.textContent = '💜'; c.classList.add('heart'); hint.textContent = '💜 یه قلب پیدا کردی! یه فرصت اضافه گرفتی.'; upd(); return; }
            const d = Math.abs(x - tx) + Math.abs(y - ty);
            const lv = d <= 1 ? ['🔥', 'داغِ داغ! خیلی نزدیکی', 'hot'] : d <= 3 ? ['♨️', 'گرمه!', 'warm'] : d <= 5 ? ['🌤️', 'یه کم دوره', 'cool'] : ['🧊', 'یخ‌زده! خیلی دوری', 'cold'];
            c.textContent = lv[0]; c.classList.add(lv[2]);
            hint.textContent = lv[0] + ' ' + lv[1];
            upd();
            if (digs <= 0) {
              const t = grid.children[ty * N + tx]; t.textContent = '💎'; t.classList.add('reveal-t');
              api.lose('گنج اینجا بود 💎 دفعه بعد پیداش می‌کنی!');
            }
          }
        },
        stop() { }
      };
    }
  });
})();
