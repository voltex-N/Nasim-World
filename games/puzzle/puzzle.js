/* Puzzle — پازل کشویی ۳×۳ با یکی از عکس‌های گالری */
(function () {
  const NW = window.NW; const { el, fa } = NW.ui;
  NW.games.register({
    id: 'puzzle', icon: '🧩', title: 'Puzzle', color: '#d8f0ff',
    desc: 'تیکه‌های عکس رو مرتب کن.',
    howto: 'تیکه‌های پازل رو با زدن (کنار خونه خالی) جابه‌جا کن تا عکس کامل بشه. اگه تو گالری عکس داشته باشی، پازل از عکس‌های خودمون ساخته می‌شه! 🧩',
    mount(api) {
      const N = 3; let tiles, moves, timer, t0, src, el0;
      async function pickImage() {
        const mems = await NW.db.all('memories');
        if (mems.length) return NW.ui.blobURL(mems[Math.floor(Math.random() * mems.length)].image);
        // تصویر پیش‌فرض ساخته‌شده با Canvas
        const c = document.createElement('canvas'); c.width = c.height = 600; const g = c.getContext('2d');
        const gr = g.createLinearGradient(0, 0, 600, 600); gr.addColorStop(0, '#b3c2ff'); gr.addColorStop(.5, '#d3b8ff'); gr.addColorStop(1, '#d6d9ff');
        g.fillStyle = gr; g.fillRect(0, 0, 600, 600);
        g.font = '260px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('💜', 300, 260);
        g.font = 'bold 64px Pacifico, cursive'; g.fillStyle = '#fff'; g.fillText('Nasim', 300, 480);
        ['⭐', '🌸', '✨', '🎀'].forEach((e, i) => { g.font = '60px serif'; g.fillText(e, [80, 520, 90, 510][i], [80, 90, 520, 510][i]); });
        return c.toDataURL();
      }
      const solved = () => tiles.every((v, i) => v === i);
      return {
        async start() {
          src = await pickImage();
          tiles = [...Array(N * N).keys()]; // آخری = خانه خالی
          // بُر زدن با حرکت‌های تصادفی معتبر تا همیشه قابل حل باشد
          let empty = N * N - 1, prev = -1;
          for (let k = 0; k < 160; k++) {
            const nb = neighbors(empty).filter(n => n !== prev);
            const n = nb[Math.floor(Math.random() * nb.length)];
            [tiles[empty], tiles[n]] = [tiles[n], tiles[empty]]; prev = empty; empty = n;
          }
          if (solved()) { [tiles[0], tiles[1]] = [tiles[1], tiles[0]]; [tiles[3], tiles[4]] = [tiles[4], tiles[3]]; }
          moves = 0; t0 = Date.now();
          el0 = el('div', { class: 'pz-grid', style: { gridTemplateColumns: `repeat(${N}, 1fr)` } });
          api.stage.append(el('div', { class: 'pz-wrap' }, el0, el('div', { class: 'pz-ref' }, el('small', null, 'تصویر کامل:'), el('img', { src, alt: 'تصویر کامل' }))));
          draw();
          timer = setInterval(() => api.status(`🧩 حرکت: ${fa(moves)} · ⏱ ${fa(Math.floor((Date.now() - t0) / 1000))} ثانیه`), 500);
        },
        stop() { clearInterval(timer); }
      };
      function neighbors(i) {
        const x = i % N, y = Math.floor(i / N), r = [];
        if (x > 0) r.push(i - 1); if (x < N - 1) r.push(i + 1); if (y > 0) r.push(i - N); if (y < N - 1) r.push(i + N);
        return r;
      }
      function draw() {
        el0.innerHTML = '';
        tiles.forEach((v, i) => {
          const isEmpty = v === N * N - 1 && !api.ended;
          const t = el('button', { class: `pz-tile ${isEmpty ? 'empty' : ''}`, 'aria-label': `تیکه ${v + 1}` });
          if (!isEmpty) {
            t.style.backgroundImage = `url("${src}")`;
            t.style.backgroundSize = `${N * 100}% ${N * 100}%`;
            t.style.backgroundPosition = `${(v % N) / (N - 1) * 100}% ${Math.floor(v / N) / (N - 1) * 100}%`;
          }
          t.onclick = () => tap(i);
          el0.appendChild(t);
        });
      }
      function tap(i) {
        if (api.ended) return;
        const e = tiles.indexOf(N * N - 1);
        if (!neighbors(e).includes(i)) return;
        [tiles[e], tiles[i]] = [tiles[i], tiles[e]]; moves++;
        draw();
        if (solved()) {
          const secs = Math.floor((Date.now() - t0) / 1000);
          api.setScore(Math.max(100, 1500 - moves * 8 - secs * 3));
          draw();
          api.win(`پازل با ${fa(moves)} حرکت در ${fa(secs)} ثانیه حل شد!`);
        }
      }
    }
  });
})();
