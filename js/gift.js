/* =========================================================
   gift.js — صفحه ورود و باز شدن جعبه هدیه
   ========================================================= */
(function () {
  'use strict';
  const NW = window.NW;
  const { $ } = NW.ui;

  const gift = {
    run(onEnter) {
      const screen = $('#gift-screen');
      const box = $('#gift');
      const canvas = $('#gift-particles');
      const ctx = canvas.getContext('2d');
      let W, H, raf, burst = false;
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const parts = [];
      const resize = () => { W = canvas.width = innerWidth * devicePixelRatio; H = canvas.height = innerHeight * devicePixelRatio; };
      resize(); addEventListener('resize', resize);

      const colors = ['#ffffff', '#cfd8ff', '#b9a6ff', '#9ec5ff'];
      function spawn(x, y, explode) {
        const a = Math.random() * Math.PI * 2, s = explode ? 4 + Math.random() * 10 : 0.3 + Math.random() * 0.6;
        parts.push({
          x: x ?? Math.random() * W, y: y ?? H + 20, vx: explode ? Math.cos(a) * s : (Math.random() - 0.5) * 0.6,
          vy: explode ? Math.sin(a) * s - 3 : -s * 2, life: 1, decay: explode ? 0.008 : 0.0025,
          size: 2 + Math.random() * 4, c: colors[Math.floor(Math.random() * colors.length)], explode
        });
      }
      function loop() {
        ctx.clearRect(0, 0, W, H);
        if (!parts.length) { ctx.clearRect(0, 0, W, H); raf = requestAnimationFrame(loop); return; }
        for (let i = parts.length - 1; i >= 0; i--) {
          const p = parts[i];
          p.x += p.vx * devicePixelRatio; p.y += p.vy * devicePixelRatio;
          if (p.explode) p.vy += 0.12;
          p.life -= p.decay;
          if (p.life <= 0 || p.y < -50) { parts.splice(i, 1); continue; }
          ctx.globalAlpha = Math.min(1, p.life * 1.4);
          ctx.fillStyle = p.c;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * devicePixelRatio, 0, 6.283); ctx.fill();
        }
        ctx.globalAlpha = 1;
        raf = requestAnimationFrame(loop);
      }
      loop();

      function open() {
        if (burst) return; burst = true;
        box.classList.add('opening');
        $('#gift-hint').classList.add('hide');
        setTimeout(() => {
          box.classList.add('opened');
          const r = box.getBoundingClientRect();
          const cx = (r.left + r.width / 2) * devicePixelRatio, cy = (r.top + r.height / 3) * devicePixelRatio;
          for (let i = 0; i < (reduce ? 15 : 60); i++) spawn(cx, cy, true);
        }, 650);
        setTimeout(() => screen.classList.add('welcome'), 1500);
      }
      box.addEventListener('click', open);
      box.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });

      $('#enter-world').addEventListener('click', () => {
        screen.classList.add('leave');
        setTimeout(() => {
          cancelAnimationFrame(raf);
          screen.remove();
          onEnter && onEnter();
        }, 900);
      });
    }
  };
  NW.gift = gift;
})();
