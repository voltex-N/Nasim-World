/* Love Quiz — سؤال‌های عاشقانه (قابل ویرایش در پنل ادمین) */
(function () {
  const NW = window.NW; const { el, fa, shuffle } = NW.ui;
  NW.games.register({
    id: 'quiz', icon: '💘', title: 'Love Quiz', color: '#d0d8ff',
    desc: 'چقدر دنیای ما رو می‌شناسی؟',
    howto: 'به سؤال‌ها جواب بده. هر جواب درست ۱۰۰ امتیاز داره و هرچی سریع‌تر جواب بدی، امتیاز اضافه می‌گیری. با ۷۰٪ جواب درست برنده می‌شی!',
    mount(api) {
      let qs, i, correct, t0, timer;
      return {
        async start() {
          const bank = await NW.db.kvGet('quiz', null) || NW.DEFAULTS.quiz;
          qs = shuffle(bank).slice(0, Math.min(8, bank.length));
          i = 0; correct = 0;
          if (!qs.length) { api.stage.appendChild(NW.ui.empty('❓', 'سؤالی تعریف نشده', 'از پنل ادمین سؤال اضافه کن.')); return; }
          show();
        },
        stop() { clearInterval(timer); }
      };
      function show() {
        clearInterval(timer);
        const q = qs[i];
        t0 = Date.now();
        const bar = el('div', { class: 'quiz-timer' }, el('div'));
        const opts = el('div', { class: 'quiz-opts' });
        const order = shuffle(q.options.map((o, k) => ({ o, k })));
        order.forEach(({ o, k }) => opts.appendChild(el('button', { class: 'quiz-opt', onclick: e => answer(k, e.currentTarget) }, o)));
        api.stage.innerHTML = '';
        api.stage.appendChild(el('div', { class: 'quiz-box' },
          el('div', { class: 'quiz-prog' }, `سؤال ${fa(i + 1)} از ${fa(qs.length)}`), bar,
          el('h2', { class: 'quiz-q' }, q.q), opts));
        api.status(`✅ ${fa(correct)} جواب درست`);
        const lim = 20000;
        timer = setInterval(() => {
          const left = Math.max(0, lim - (Date.now() - t0));
          bar.firstChild.style.width = (left / lim * 100) + '%';
          if (!left) { clearInterval(timer); answer(-1, null); }
        }, 100);
        function answer(k, btn) {
          clearInterval(timer);
          NW.ui.$$('.quiz-opt', opts).forEach(b => b.disabled = true);
          const right = k === q.answer;
          const rightBtn = NW.ui.$$('.quiz-opt', opts)[order.findIndex(x => x.k === q.answer)];
          rightBtn && rightBtn.classList.add('right');
          if (btn && !right) btn.classList.add('wrong');
          if (right) { correct++; api.addScore(100 + Math.max(0, Math.round((lim - (Date.now() - t0)) / 200))); }
          setTimeout(() => {
            i++;
            if (i < qs.length) show();
            else {
              const pct = correct / qs.length;
              const msg = `${fa(correct)} از ${fa(qs.length)} جواب درست`;
              pct >= 0.7 ? api.win(msg + ' — تو عاشق‌ترینی 💘') : api.lose(msg + ' — یه بار دیگه امتحان کن!');
            }
          }, 1100);
        }
      }
    }
  });
})();
