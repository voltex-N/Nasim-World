/* Catch the Hearts — قلب‌ها را با سبد بگیر، از قلب شکسته فرار کن */
(function () {
  const NW = window.NW; const { el, fa } = NW.ui;
  NW.games.register({
    id: 'catch-hearts', icon: '🧺', title: 'Catch the Hearts', color: '#d6deff',
    desc: 'قلب‌های در حال افتادن رو بگیر!',
    howto: 'سبد رو با موس، انگشت یا کلیدهای ← → حرکت بده. هر قلب 💜 = ۱ امتیاز، ستاره ⭐ = ۳ امتیاز. قلب شکسته 💔 یه جون کم می‌کنه. تو ۶۰ ثانیه به ۳۰ امتیاز برسی، بردی!',
    mount(api) {
      let raf, cv, ctx, items, basket, lives, t0, last, keys, spawnT, W, H, onKey, onKeyUp, onResize;
      const GOAL = 30, DURATION = 60;
      const cache = {};
      // شکلک‌ها یک بار روی بوم کوچک کشیده و کش می‌شن (کشیدن مستقیم ایموجی در هر فریم کنده)
      const sprite = (ch, size) => {
        const k = ch + size; if (cache[k]) return cache[k];
        const c = document.createElement('canvas'); c.width = c.height = Math.ceil(size * 1.3);
        const x = c.getContext('2d'); x.font = `${size}px serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(ch, c.width / 2, c.height / 2 + size * 0.05); return (cache[k] = c);
      };
      const draw = (ch, size, x, y) => { const s = sprite(ch, Math.round(size)); ctx.drawImage(s, x - s.width / 2, y - s.height / 2); };
      return {
        start() {
          cv = el('canvas', { class: 'catch-cv' });
          api.stage.appendChild(cv);
          ctx = cv.getContext('2d');
          onResize = () => { const r = cv.getBoundingClientRect(); W = cv.width = Math.round(r.width * devicePixelRatio); H = cv.height = Math.round(r.height * devicePixelRatio); if (basket) basket.y = H - 50 * devicePixelRatio; };
          onResize(); addEventListener('resize', onResize);
          items = []; lives = 3; t0 = performance.now(); last = t0; keys = {}; spawnT = 0;
          basket = { x: W / 2, y: H - 50 * devicePixelRatio, w: 90 * devicePixelRatio };
          const move = cx => { const r = cv.getBoundingClientRect(); basket.x = (cx - r.left) / r.width * W; };
          cv.onpointermove = e => move(e.clientX);
          cv.onpointerdown = e => { move(e.clientX); cv.setPointerCapture && cv.setPointerCapture(e.pointerId); };
          cv.style.touchAction = 'none';
          onKey = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { keys[e.key] = true; e.preventDefault(); } };
          onKeyUp = e => { keys[e.key] = false; };
          addEventListener('keydown', onKey); addEventListener('keyup', onKeyUp);
          raf = requestAnimationFrame(loop);
        },
        stop() { cancelAnimationFrame(raf); removeEventListener('keydown', onKey); removeEventListener('keyup', onKeyUp); removeEventListener('resize', onResize); }
      };
      function loop(now) {
        const dt = Math.min(50, now - last) / 16.67; last = now;
        const elapsed = (now - t0) / 1000;
        const d = devicePixelRatio;
        if (keys.ArrowLeft) basket.x -= 9 * d * dt;
        if (keys.ArrowRight) basket.x += 9 * d * dt;
        basket.x = Math.max(basket.w / 2, Math.min(W - basket.w / 2, basket.x));
        spawnT -= dt;
        if (spawnT <= 0) {
          const r = Math.random();
          const type = r < 0.2 ? 'bad' : r < 0.3 ? 'star' : 'heart';
          items.push({ x: 20 * d + Math.random() * (W - 40 * d), y: -20 * d, v: (2.2 + Math.random() * 1.8 + elapsed / 20) * d, type });
          spawnT = Math.max(12, 34 - elapsed / 2);
        }
        ctx.clearRect(0, 0, W, H);
        for (let i = items.length - 1; i >= 0; i--) {
          const it = items[i]; it.y += it.v * dt;
          draw(it.type === 'bad' ? '💔' : it.type === 'star' ? '⭐' : '💜', 30 * d, it.x, it.y);
          if (it.y > basket.y - 18 * d && it.y < basket.y + 18 * d && Math.abs(it.x - basket.x) < basket.w / 2 + 6 * d) {
            items.splice(i, 1);
            if (it.type === 'bad') { lives--; cv.classList.remove('hit'); void cv.offsetWidth; cv.classList.add('hit'); }
            else api.addScore(it.type === 'star' ? 3 : 1);
          } else if (it.y > H + 30 * d) items.splice(i, 1);
        }
        draw('🧺', 46 * d, basket.x, basket.y);
        const left = Math.max(0, DURATION - elapsed);
        api.status(`⏱ ${fa(Math.ceil(left))} ثانیه · ${'❤️'.repeat(Math.max(0, lives))}${'🤍'.repeat(3 - Math.max(0, lives))} · هدف: ${fa(GOAL)}`);
        if (lives <= 0) { api.lose('سه تا قلب شکسته گرفتی 💔'); return; }
        if (api.score >= GOAL && elapsed > 1) { api.addScore(Math.round(left)); api.win(`با ${fa(Math.round(left))} ثانیه اضافه به هدف رسیدی!`); return; }
        if (left <= 0) { api.lose(`وقت تموم شد! ${fa(api.score)} از ${fa(GOAL)} امتیاز`); return; }
        raf = requestAnimationFrame(loop);
      }
    }
  });
})();
