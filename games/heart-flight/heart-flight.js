/* Heart Flight — قلب رو از بین ستون‌ها رد کن (سبک Flappy) */
(function () {
  const NW = window.NW; const { el, fa } = NW.ui;
  const GOAL = 15;

  NW.games.register({
    id: 'heart-flight', icon: '🪽', title: 'Heart Flight', color: '#cfd9ff',
    desc: 'قلب رو از لای ستون‌ها رد کن و به نسیم برسون!',
    howto: `با هر ضربه روی صفحه (یا کلید Space / ↑) قلب بالا می‌پره. از بین ستون‌ها رد شو و به ستون‌ها و زمین نخور. هر ستون = ۱ امتیاز، هر ستاره ⭐ = ۲ امتیاز. ${fa(GOAL)} تا ستون رد کنی، بردی!`,
    mount(api) {
      let raf, cv, ctx, W, H, d, last, onKey, onResize, state, heart, pipes, stars, passed, spawnX, groundX, sprites, t;
      const cache = {};
      function sprite(ch, size) {
        const k = ch + size;
        if (cache[k]) return cache[k];
        const c = document.createElement('canvas'); c.width = c.height = Math.ceil(size * 1.3);
        const x = c.getContext('2d'); x.font = `${size}px serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(ch, c.width / 2, c.height / 2 + size * 0.05);
        return (cache[k] = c);
      }
      function flap() {
        if (state === 'ready') state = 'play';
        if (state !== 'play') return;
        heart.vy = -7.2 * d;
      }
      return {
        start() {
          cv = el('canvas', { class: 'catch-cv flight-cv' });
          api.stage.appendChild(cv);
          ctx = cv.getContext('2d');
          onResize = () => {
            const r = cv.getBoundingClientRect(); d = Math.min(2, devicePixelRatio || 1);
            W = cv.width = Math.round(r.width * d); H = cv.height = Math.round(r.height * d);
          };
          onResize(); addEventListener('resize', onResize);
          sprites = { heart: sprite('💜', 40 * d), star: sprite('⭐', 26 * d) };
          heart = { x: W * 0.28, y: H * 0.45, vy: 0, r: 15 * d };
          pipes = []; stars = []; passed = 0; spawnX = 0; groundX = 0; t = 0; state = 'ready';
          cv.onpointerdown = e => { e.preventDefault(); flap(); };
          onKey = e => { if (e.code === 'Space' || e.key === 'ArrowUp') { e.preventDefault(); flap(); } };
          addEventListener('keydown', onKey);
          last = performance.now();
          api.status(`برای شروع روی صفحه بزن · هدف: ${fa(GOAL)} ستون`);
          raf = requestAnimationFrame(loop);
        },
        stop() { cancelAnimationFrame(raf); removeEventListener('keydown', onKey); removeEventListener('resize', onResize); }
      };

      function addPipe() {
        const gap = Math.max(150 * d, H * 0.34 - passed * 2 * d);
        const margin = 50 * d;
        const top = margin + Math.random() * (H - 70 * d - gap - margin * 2);
        pipes.push({ x: W + 40 * d, top, gap, w: 62 * d, counted: false });
        if (Math.random() < 0.55) stars.push({ x: W + 40 * d + 31 * d, y: top + gap / 2, got: false });
      }

      function roundRect(x, y, w, h, r) {
        ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
      }

      function loop(now) {
        const dt = Math.min(40, now - last) / 16.67; last = now; t += dt;
        const speed = (2.6 + Math.min(1.6, passed * 0.07)) * d;
        const ground = H - 34 * d;

        if (state === 'play') {
          heart.vy += 0.42 * d * dt;
          heart.y += heart.vy * dt;
          spawnX -= speed * dt;
          if (spawnX <= 0) { addPipe(); spawnX = 230 * d; }
          pipes.forEach(p => { p.x -= speed * dt; });
          stars.forEach(s => { s.x -= speed * dt; });
          pipes = pipes.filter(p => p.x > -p.w - 10);
          stars = stars.filter(s => s.x > -30 && !s.got);
          groundX = (groundX - speed * dt) % (40 * d);
        } else if (state === 'ready') {
          heart.y = H * 0.45 + Math.sin(t / 10) * 8 * d;
        }

        // آسمان شب
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#1b1846'); g.addColorStop(0.6, '#3b2f7a'); g.addColorStop(1, '#5a6bd8');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(255,255,255,.55)';
        for (let i = 0; i < 26; i++) {
          const sx = ((i * 97 + 13) % 100) / 100 * W, sy = ((i * 53 + 7) % 60) / 100 * H;
          ctx.fillRect(sx, sy, 1.6 * d, 1.6 * d);
        }

        // ستون‌ها
        for (const p of pipes) {
          const pg = ctx.createLinearGradient(p.x, 0, p.x + p.w, 0);
          pg.addColorStop(0, '#7c8dff'); pg.addColorStop(1, '#a17bff');
          ctx.fillStyle = pg;
          roundRect(p.x, -20, p.w, p.top + 20, 14 * d); ctx.fill();
          roundRect(p.x, p.top + p.gap, p.w, ground - p.top - p.gap + 20, 14 * d); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.18)';
          ctx.fillRect(p.x + 8 * d, 0, 6 * d, p.top - 10 * d);
          ctx.fillRect(p.x + 8 * d, p.top + p.gap + 10 * d, 6 * d, ground - p.top - p.gap - 10 * d);

          if (state === 'play') {
            if (!p.counted && p.x + p.w < heart.x) { p.counted = true; passed++; api.addScore(1); }
            const hitX = heart.x + heart.r > p.x + 4 * d && heart.x - heart.r < p.x + p.w - 4 * d;
            const hitY = heart.y - heart.r < p.top || heart.y + heart.r > p.top + p.gap;
            if (hitX && hitY) state = 'dead';
          }
        }
        // ستاره‌ها
        for (const s of stars) {
          ctx.drawImage(sprites.star, s.x - sprites.star.width / 2, s.y - sprites.star.height / 2);
          if (state === 'play' && Math.hypot(s.x - heart.x, s.y - heart.y) < heart.r + 14 * d) { s.got = true; api.addScore(2); }
        }
        // زمین
        ctx.fillStyle = '#2a2463'; ctx.fillRect(0, ground, W, H - ground);
        ctx.fillStyle = '#4a4fb8';
        for (let x = groundX; x < W; x += 40 * d) ctx.fillRect(x, ground, 20 * d, 5 * d);

        // قلب
        ctx.save();
        ctx.translate(heart.x, heart.y);
        ctx.rotate(Math.max(-0.5, Math.min(0.9, heart.vy / (12 * d))));
        ctx.drawImage(sprites.heart, -sprites.heart.width / 2, -sprites.heart.height / 2);
        ctx.restore();

        if (state === 'play' && (heart.y + heart.r > ground || heart.y < -40 * d)) state = 'dead';

        if (state === 'ready') {
          ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.font = `600 ${18 * d}px Vazirmatn, Tahoma, sans-serif`;
          ctx.textAlign = 'center'; ctx.fillText('برای پرواز روی صفحه بزن 👆', W / 2, H * 0.72);
        } else if (state === 'play') {
          api.status(`🪽 ستون‌ها: ${fa(passed)} از ${fa(GOAL)}`);
          ctx.fillStyle = '#fff'; ctx.font = `800 ${38 * d}px Vazirmatn, Tahoma, sans-serif`; ctx.textAlign = 'center';
          ctx.fillText(fa(passed), W / 2, 56 * d);
        }

        if (state === 'dead') { api.lose(`${fa(passed)} تا ستون رد کردی. یه بار دیگه!`); return; }
        if (passed >= GOAL) { api.win(`قلب سالم به نسیم رسید! 💜`); return; }
        raf = requestAnimationFrame(loop);
      }
    }
  });
})();
