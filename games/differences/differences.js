/* Find the Differences — تفاوت‌های دو تصویر را پیدا کن
   هر بار یک صحنه تازه به‌صورت تصادفی ساخته می‌شود (SVG). */
(function () {
  const NW = window.NW; const { el, fa, shuffle } = NW.ui;
  const NS = 'http://www.w3.org/2000/svg';
  const DIFFS = 5, TIME = 120, MAX_MISS = 6, VB = 400;
  const COLORS = ['#6f8bff', '#ae8cf2', '#ffb347', '#6fcf97', '#56ccf2', '#9cafff', '#f2c94c', '#4561e0', '#855bd8'];
  const SHAPES = ['heart', 'star', 'circle', 'flower', 'square', 'moon', 'drop'];

  function shapePath(type, r) {
    switch (type) {
      case 'heart': return `M0 ${r * .9} C ${-r * 1.4} ${-r * .1} ${-r * .6} ${-r * 1.1} 0 ${-r * .35} C ${r * .6} ${-r * 1.1} ${r * 1.4} ${-r * .1} 0 ${r * .9}Z`;
      case 'star': { let d = ''; for (let i = 0; i < 10; i++) { const a = Math.PI / 5 * i - Math.PI / 2, rr = i % 2 ? r * .45 : r; d += (i ? 'L' : 'M') + (Math.cos(a) * rr).toFixed(1) + ' ' + (Math.sin(a) * rr).toFixed(1); } return d + 'Z'; }
      case 'square': return `M${-r * .8} ${-r * .8} h${r * 1.6} v${r * 1.6} h${-r * 1.6}Z`;
      case 'moon': return `M${r * .2} ${-r} A ${r} ${r} 0 1 0 ${r * .2} ${r} A ${r * .75} ${r * .75} 0 1 1 ${r * .2} ${-r}Z`;
      case 'drop': return `M0 ${-r} C ${r * .9} ${-r * .1} ${r * .8} ${r} 0 ${r} C ${-r * .8} ${r} ${-r * .9} ${-r * .1} 0 ${-r}Z`;
      default: return null;
    }
  }
  function draw(svg, it) {
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('transform', `translate(${it.x} ${it.y}) rotate(${it.rot}) scale(${it.scale})`);
    if (it.hidden) return null;
    if (it.type === 'circle') {
      const c = document.createElementNS(NS, 'circle'); c.setAttribute('r', it.r * .85); c.setAttribute('fill', it.color); g.appendChild(c);
    } else if (it.type === 'flower') {
      for (let k = 0; k < 5; k++) {
        const p = document.createElementNS(NS, 'ellipse'); const a = k * 72;
        p.setAttribute('rx', it.r * .38); p.setAttribute('ry', it.r * .62); p.setAttribute('fill', it.color);
        p.setAttribute('transform', `rotate(${a}) translate(0 ${-it.r * .5})`); g.appendChild(p);
      }
      const c = document.createElementNS(NS, 'circle'); c.setAttribute('r', it.r * .3); c.setAttribute('fill', '#fff3b0'); g.appendChild(c);
    } else {
      const p = document.createElementNS(NS, 'path'); p.setAttribute('d', shapePath(it.type, it.r)); p.setAttribute('fill', it.color); g.appendChild(p);
    }
    g.setAttribute('stroke', 'rgba(76, 61, 92,.25)'); g.setAttribute('stroke-width', '1.5');
    svg.appendChild(g);
    return g;
  }
  function buildScene() {
    // شبکه با جابه‌جایی تصادفی تا شکل‌ها روی هم نیفتند
    const items = [], cols = 5, rows = 5, cell = VB / cols;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      if (Math.random() < .12) continue;
      items.push({
        x: x * cell + cell / 2 + (Math.random() - .5) * cell * .35, y: y * cell + cell / 2 + (Math.random() - .5) * cell * .35,
        r: 18 + Math.random() * 12, rot: Math.round(Math.random() * 50 - 25), scale: 1,
        type: SHAPES[Math.floor(Math.random() * SHAPES.length)], color: COLORS[Math.floor(Math.random() * COLORS.length)]
      });
    }
    const changed = items.map(i => ({ ...i }));
    const picks = shuffle(changed.map((_, i) => i)).slice(0, DIFFS);
    picks.forEach(i => {
      const it = changed[i];
      const kind = ['color', 'hide', 'shape', 'size', 'rotate'][Math.floor(Math.random() * 5)];
      if (kind === 'color') it.color = shuffle(COLORS.filter(c => c !== it.color))[0];
      else if (kind === 'hide') it.hidden = true;
      else if (kind === 'shape') it.type = shuffle(SHAPES.filter(s => s !== it.type))[0];
      else if (kind === 'size') it.scale = Math.random() < .5 ? .55 : 1.45;
      else it.rot += 40 + Math.round(Math.random() * 20); // ۴۰ تا ۶۰ درجه: روی ستاره ۵پر هم دیده می‌شود
      // چرخش روی شکل‌های متقارن دیده نمی‌شود؛ رنگ را عوض کن
      if (kind === 'rotate' && ['circle', 'square', 'flower'].includes(it.type)) it.color = shuffle(COLORS.filter(c => c !== it.color))[0];
    });
    return { items, changed, diffs: picks.map(i => ({ x: items[i].x, y: items[i].y, r: Math.max(30, items[i].r * 1.5), found: false })) };
  }

  NW.games.register({
    id: 'differences', icon: '🔍', title: 'Find the Differences', color: '#dff3ff',
    desc: '۵ تفاوت بین دو تصویر رو پیدا کن.',
    howto: `دو تا تصویر تقریباً یکسان داریم، ولی ${fa(DIFFS)} تا فرق کوچیک دارن (رنگ، شکل، اندازه، چرخش یا یه چیزی که غیبش زده!). روی تفاوت‌ها تو هر کدوم از تصویرها بزن. ${fa(TIME)} ثانیه وقت داری و بیشتر از ${fa(MAX_MISS)} بار اشتباه نزن!`,
    mount(api) {
      let scene, timer, left, miss, found, svgs;
      return {
        start() {
          scene = buildScene(); left = TIME; miss = 0; found = 0;
          const mk = list => {
            const s = document.createElementNS(NS, 'svg');
            s.setAttribute('viewBox', `0 0 ${VB} ${VB}`); s.setAttribute('class', 'df-svg');
            const bg = document.createElementNS(NS, 'rect'); bg.setAttribute('width', VB); bg.setAttribute('height', VB); bg.setAttribute('fill', '#f3f4ff'); s.appendChild(bg);
            list.forEach(it => draw(s, it));
            s.addEventListener('click', onClick);
            return s;
          };
          svgs = [mk(scene.items), mk(scene.changed)];
          api.stage.appendChild(el('div', { class: 'df-wrap' },
            el('div', { class: 'df-panel' }, el('small', null, 'تصویر اصلی'), svgs[0]),
            el('div', { class: 'df-panel' }, el('small', null, 'تصویر تغییر کرده'), svgs[1])));
          timer = setInterval(() => { left--; upd(); if (left <= 0) api.lose(`${fa(found)} از ${fa(DIFFS)} تفاوت پیدا شد. وقت تموم شد ⏰`); }, 1000);
          upd();
        },
        stop() { clearInterval(timer); }
      };
      function upd() { api.status(`🔍 ${fa(found)} از ${fa(DIFFS)} · ⏱ ${fa(left)} ثانیه · ❌ ${fa(miss)} از ${fa(MAX_MISS)}`); }
      function onClick(e) {
        if (api.ended) return;
        const s = e.currentTarget, pt = s.createSVGPoint();
        pt.x = e.clientX; pt.y = e.clientY;
        const p = pt.matrixTransform(s.getScreenCTM().inverse());
        const d = scene.diffs.find(d => !d.found && Math.hypot(d.x - p.x, d.y - p.y) <= d.r);
        if (d) {
          d.found = true; found++;
          svgs.forEach(sv => {
            const c = document.createElementNS(NS, 'circle');
            c.setAttribute('cx', d.x); c.setAttribute('cy', d.y); c.setAttribute('r', d.r); c.setAttribute('class', 'df-mark');
            sv.appendChild(c);
          });
          api.addScore(100);
          upd();
          if (found === DIFFS) { api.addScore(left * 5 - miss * 20); api.win(`همه تفاوت‌ها با ${fa(TIME - left)} ثانیه پیدا شد! چشمات تیزه 👀💜`); }
        } else {
          miss++;
          api.addScore(-15);
          const x = document.createElementNS(NS, 'text');
          x.setAttribute('x', p.x); x.setAttribute('y', p.y); x.setAttribute('class', 'df-miss'); x.textContent = '✕';
          s.appendChild(x); setTimeout(() => x.remove(), 700);
          upd();
          if (miss >= MAX_MISS) api.lose('اشتباه‌ها زیاد شد… دوباره امتحان کن 🙈');
        }
      }
    }
  });
})();
