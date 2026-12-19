/* =========================================================
   games.js — چارچوب مشترک بازی‌ها (امتیاز، رکورد، برد/باخت)
   هر بازی در پوشه games/<name>/ خودش را ثبت می‌کند.
   ========================================================= */
(function () {
  'use strict';
  const NW = window.NW;
  const { el, fa } = NW.ui;

  const records = () => NW.local.get('games', {});
  const games = {
    list: [],
    register(def) { games.list.push(def); },
    get: id => games.list.find(g => g.id === id),
    record: id => records()[id] || { best: 0, plays: 0, wins: 0 },
    completedCount: () => games.list.filter(g => (records()[g.id] || {}).wins > 0).length,
    save(id, patch) {
      const all = records();
      all[id] = Object.assign({ best: 0, plays: 0, wins: 0 }, all[id], patch);
      NW.local.set('games', all);
    }
  };

  let active = null;
  NW.views = NW.views || {};
  NW.views.games = {
    title: 'بازی‌ها',
    render(root, params) {
      if (params[0] && games.get(params[0])) return renderGame(root, games.get(params[0]));
      root.appendChild(NW.ui.pageHead('🎮', 'بازی‌ها', `${fa(games.completedCount())} از ${fa(games.list.length)} بازی تکمیل شده — برای تکمیل، هر بازی رو یه بار ببر!`));
      const grid = el('div', { class: 'games-grid' });
      games.list.forEach((g, i) => {
        const r = games.record(g.id);
        grid.appendChild(el('a', { class: `game-card reveal ${r.wins ? 'done' : ''}`, href: '#/games/' + g.id, style: { animationDelay: i * 40 + 'ms', '--gc': g.color || '#c8d3ff' } },
          r.wins ? el('span', { class: 'game-done', title: 'تکمیل شده' }, '✓') : null,
          el('div', { class: 'game-ic' }, g.icon),
          el('h3', null, g.title),
          el('p', null, g.desc),
          el('div', { class: 'game-meta' }, el('span', null, '🏆 رکورد: ' + fa(r.best || 0)), el('span', null, '🎲 ' + fa(r.plays || 0) + ' بار'))));
      });
      root.appendChild(grid);
    },
    destroy() { if (active && active.stop) { try { active.stop(); } catch (e) { /* */ } } active = null; }
  };

  function renderGame(root, g) {
    const scoreEl = el('strong', null, '۰');
    const bestEl = el('strong', null, fa(games.record(g.id).best || 0));
    const statusEl = el('div', { class: 'game-status' }, '');
    const stage = el('div', { class: 'game-stage' });
    const startBtn = el('button', { class: 'btn btn-primary' }, '▶ شروع بازی');
    const restartBtn = el('button', { class: 'btn btn-soft', hidden: true }, '🔄 شروع مجدد');
    let score = 0, ended = false, started = false;

    const api = {
      stage,
      get score() { return score; },
      setScore(n) { score = Math.max(0, Math.round(n)); scoreEl.textContent = fa(score); scoreEl.classList.remove('bump'); void scoreEl.offsetWidth; scoreEl.classList.add('bump'); },
      addScore(n) { api.setScore(score + n); },
      status(t) { statusEl.textContent = t || ''; },
      get ended() { return ended; },
      win(msg) { finish(true, msg); },
      lose(msg) { finish(false, msg); },
      draw(msg) { finish(null, msg); }
    };
    const inst = g.mount(api);
    active = inst;

    function intro() {
      stage.innerHTML = '';
      stage.appendChild(el('div', { class: 'game-intro' },
        el('div', { class: 'game-intro-ic' }, g.icon),
        el('h2', null, g.title),
        el('p', null, g.howto || g.desc),
        el('button', { class: 'btn btn-primary btn-lg', onclick: start }, '▶ شروع')));
    }
    function start() {
      ended = false; started = true;
      api.setScore(0); api.status('');
      stage.innerHTML = '';
      stage.classList.remove('won', 'lost');
      startBtn.hidden = true; restartBtn.hidden = false;
      const r = games.record(g.id);
      games.save(g.id, { plays: (r.plays || 0) + 1 });
      NW.ach.unlock('first_game');
      inst.start();
    }
    function finish(won, msg) {
      if (ended) return; ended = true;
      inst.stop && inst.stop();
      const r = games.record(g.id);
      const isRecord = score > (r.best || 0);
      const patch = {};
      if (isRecord) patch.best = score;
      if (won) patch.wins = (r.wins || 0) + 1;
      games.save(g.id, patch);
      bestEl.textContent = fa(Math.max(score, r.best || 0));
      if (won) {
        const n = games.completedCount();
        if (n >= 5) NW.ach.unlock('five_games');
        if (n >= games.list.length) NW.ach.unlock('all_games');
      }
      stage.classList.add(won === false ? 'lost' : 'won');
      const ov = el('div', { class: `game-over ${won === true ? 'win' : won === false ? 'lose' : 'draw'}` },
        el('div', { class: 'go-ic' }, won === true ? '🏆' : won === false ? '💔' : '🤝'),
        el('h2', null, won === true ? 'بردی! 🎉' : won === false ? 'این دفعه نشد…' : 'مساوی!'),
        msg ? el('p', null, msg) : null,
        el('p', { class: 'go-score' }, 'امتیاز: ', el('strong', null, fa(score)), isRecord && score > 0 ? el('span', { class: 'chip' }, '✨ رکورد جدید!') : null),
        el('div', { class: 'row', style: { justifyContent: 'center' } },
          el('button', { class: 'btn btn-primary', onclick: start }, '🔄 دوباره'),
          el('a', { class: 'btn btn-ghost', href: '#/games' }, 'بازی‌های دیگه')));
      stage.appendChild(ov);
      document.dispatchEvent(new CustomEvent('nw:stats'));
    }
    startBtn.onclick = start;
    restartBtn.onclick = () => { inst.stop && inst.stop(); start(); };

    root.appendChild(el('div', { class: 'game-top' },
      el('a', { href: '#/games', class: 'btn btn-ghost btn-sm' }, '→ همه بازی‌ها'),
      el('div', { class: 'game-name' }, el('span', null, g.icon), el('h1', null, g.title)),
      el('div', { class: 'scoreboard' },
        el('div', { class: 'sb' }, el('small', null, 'امتیاز'), scoreEl),
        el('div', { class: 'sb' }, el('small', null, 'رکورد'), bestEl))));
    root.appendChild(el('div', { class: 'game-bar' }, startBtn, restartBtn, statusEl));
    root.appendChild(stage);
    intro();
  }

  NW.games = games;
})();
