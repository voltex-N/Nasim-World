/* Memory Game — جفت‌های یکسان را پیدا کن */
(function () {
  const NW = window.NW; const { el, fa, shuffle } = NW.ui;
  NW.games.register({
    id: 'memory', icon: '🧠', title: 'Memory Game', color: '#c8d3ff',
    desc: 'کارت‌ها رو برگردون و جفت‌ها رو پیدا کن.',
    howto: '۸ جفت کارت قایم شده. هر بار دو کارت رو برگردون؛ اگه یکی بودن می‌مونن. با کمترین حرکت و زمان همه رو پیدا کن تا امتیاز بیشتری بگیری!',
    mount(api) {
      let timer, first, lock, matched, moves, t0;
      const EMOJI = ['💜', '🌸', '🎀', '🧸', '🍓', '🦄', '🌙', '🚗', '🎵', '⭐', '🍰', '💌'];
      return {
        start() {
          const set = shuffle(EMOJI).slice(0, 8);
          const cards = shuffle([...set, ...set]);
          first = null; lock = false; matched = 0; moves = 0; t0 = Date.now();
          const grid = el('div', { class: 'mem-grid' });
          cards.forEach(e => {
            const c = el('button', { class: 'mem-c', 'aria-label': 'کارت' }, el('span', { class: 'mem-back' }, '💜'), el('span', { class: 'mem-front' }, e));
            c.dataset.e = e;
            c.onclick = () => flip(c);
            grid.appendChild(c);
          });
          api.stage.appendChild(grid);
          timer = setInterval(() => api.status(`⏱ ${fa(Math.floor((Date.now() - t0) / 1000))} ثانیه · حرکت: ${fa(moves)}`), 500);
          function flip(c) {
            if (lock || c.classList.contains('open') || api.ended) return;
            c.classList.add('open');
            if (!first) { first = c; return; }
            moves++;
            if (first.dataset.e === c.dataset.e) {
              first.classList.add('ok'); c.classList.add('ok'); first = null; matched++;
              api.setScore(matched * 100);
              if (matched === 8) {
                const secs = Math.floor((Date.now() - t0) / 1000);
                api.setScore(Math.max(100, 1600 - moves * 25 - secs * 4));
                api.win(`${fa(moves)} حرکت در ${fa(secs)} ثانیه 🧠💜`);
              }
            } else {
              lock = true; const a = first; first = null;
              setTimeout(() => { a.classList.remove('open'); c.classList.remove('open'); lock = false; }, 750);
            }
          }
        },
        stop() { clearInterval(timer); }
      };
    }
  });
})();
