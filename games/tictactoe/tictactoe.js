/* Tic Tac Toe — دوز با قلب و ستاره در برابر کامپیوتر */
(function () {
  const NW = window.NW; const { el, fa } = NW.ui;
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const ROUNDS = 5;
  const LEVELS = { easy: { t: 'آسون', err: 0.6 }, normal: { t: 'معمولی', err: 0.25 }, hard: { t: 'سخت', err: 0 } };

  function winner(b) {
    for (const l of LINES) if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[0]] === b[l[2]]) return { p: b[l[0]], line: l };
    return b.every(Boolean) ? { p: 'draw' } : null;
  }
  /* Minimax کامل برای حالت سخت */
  function minimax(b, me, turn, depth) {
    const w = winner(b);
    if (w) return w.p === me ? 10 - depth : w.p === 'draw' ? 0 : depth - 10;
    const other = me === 'O' ? 'X' : 'O';
    let best = turn === me ? -Infinity : Infinity;
    for (let i = 0; i < 9; i++) if (!b[i]) {
      b[i] = turn;
      const s = minimax(b, me, turn === 'X' ? 'O' : 'X', depth + 1);
      b[i] = null;
      best = turn === me ? Math.max(best, s) : Math.min(best, s);
    }
    return best;
  }
  function aiMove(b, level) {
    const free = b.map((v, i) => v ? -1 : i).filter(i => i >= 0);
    if (Math.random() < LEVELS[level].err) return free[Math.floor(Math.random() * free.length)];
    let best = -Infinity, moves = [];
    for (const i of free) {
      b[i] = 'O'; const s = minimax(b, 'O', 'X', 0); b[i] = null;
      if (s > best) { best = s; moves = [i]; } else if (s === best) moves.push(i);
    }
    return moves[Math.floor(Math.random() * moves.length)];
  }

  NW.games.register({
    id: 'tictactoe', icon: '⭕', title: 'Tic Tac Toe', color: '#e0e6ff',
    desc: 'دوز قلبی در برابر کامپیوتر.',
    howto: `تو 💜 هستی و کامپیوتر ⭐. ${fa(ROUNDS)} دست بازی می‌کنیم؛ هرکی دست‌های بیشتری برد، برنده‌ست. سختی رو هم خودت انتخاب کن! (تو حالت سخت، کامپیوتر هیچ‌وقت اشتباه نمی‌کنه 😈)`,
    mount(api) {
      let board, round, me, ai, draws, lock, level = NW.local.get('ttt_level', 'normal'), grid, info, timers = [];
      const later = (fn, ms) => timers.push(setTimeout(fn, ms));
      return {
        start() {
          round = 0; me = 0; ai = 0; draws = 0;
          const sel = el('div', { class: 'ttt-levels' }, Object.entries(LEVELS).map(([k, v]) =>
            el('button', { class: `chip ${k === level ? 'on' : ''}`, onclick: e => { level = k; NW.local.set('ttt_level', k); [...sel.children].forEach(c => c.classList.toggle('on', c === e.currentTarget)); } }, v.t)));
          info = el('div', { class: 'ttt-info' });
          grid = el('div', { class: 'ttt-grid' });
          api.stage.append(el('div', { class: 'ttt-wrap' }, sel, info, grid));
          newRound();
        },
        stop() { timers.forEach(clearTimeout); timers = []; }
      };
      function newRound() {
        round++;
        board = Array(9).fill(null); lock = false;
        draw();
        // دست‌های زوج رو کامپیوتر شروع می‌کنه
        if (round % 2 === 0) { lock = true; later(() => { play(aiMove(board, level), 'O'); }, 450); }
        upd();
      }
      function upd() {
        info.innerHTML = '';
        info.append(el('span', null, `دست ${fa(Math.min(round, ROUNDS))} از ${fa(ROUNDS)}`), el('strong', null, `💜 ${fa(me)} — ${fa(ai)} ⭐`), el('span', null, `مساوی: ${fa(draws)}`));
        api.status(lock ? 'نوبت کامپیوتره… 🤔' : 'نوبت توئه 💜');
      }
      function draw(line) {
        grid.innerHTML = '';
        board.forEach((v, i) => grid.appendChild(el('button', {
          class: `ttt-c ${v ? 'filled' : ''} ${line && line.includes(i) ? 'win' : ''}`, 'aria-label': `خانه ${i + 1}`,
          onclick: () => { if (!lock && !board[i] && !api.ended) play(i, 'X'); }
        }, v === 'X' ? '💜' : v === 'O' ? '⭐' : '')));
      }
      function play(i, p) {
        if (api.ended) return;
        board[i] = p;
        const w = winner(board);
        draw(w && w.line);
        if (w) return endRound(w.p);
        if (p === 'X') { lock = true; upd(); later(() => play(aiMove(board, level), 'O'), 420); }
        else { lock = false; upd(); }
      }
      function endRound(p) {
        lock = true;
        if (p === 'X') { me++; api.addScore(100 + (level === 'hard' ? 100 : level === 'normal' ? 50 : 0)); }
        else if (p === 'O') ai++;
        else { draws++; api.addScore(level === 'hard' ? 60 : 30); }
        upd();
        api.status(p === 'X' ? 'این دست رو بردی! 🎉' : p === 'O' ? 'این دست مال کامپیوتر شد ⭐' : 'مساوی 🤝');
        const remaining = ROUNDS - round;
        const decided = me > ai + remaining || ai > me + remaining;
        later(() => {
          if (round >= ROUNDS || decided) {
            const msg = `نتیجه: 💜 ${fa(me)} — ${fa(ai)} ⭐ (سختی: ${LEVELS[level].t})`;
            if (me > ai) api.win(msg); else if (ai > me) api.lose(msg); else api.draw(msg);
          } else newRound();
        }, 1300);
      }
    }
  });
})();
