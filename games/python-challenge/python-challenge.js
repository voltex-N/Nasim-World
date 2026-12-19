/* Python Challenge — خروجی کد پایتون رو حدس بزن */
(function () {
  const NW = window.NW; const { el, fa, shuffle } = NW.ui;

  /* هر سؤال: کد، گزینه‌ها، جواب درست (اندیس) و یه توضیح کوتاه */
  const BANK = [
    { code: 'print("Nasim" * 2)', o: ['NasimNasim', 'Nasim2', 'Nasim Nasim', 'Error'], a: 0, why: 'ضرب رشته در عدد، رشته رو تکرار می‌کنه.' },
    { code: 'print(len("love"))', o: ['3', '4', '5', 'love'], a: 1, why: 'رشته love چهار حرف داره.' },
    { code: 'x = [1, 2, 3]\nx.append(4)\nprint(x[-1])', o: ['1', '3', '4', '[4]'], a: 2, why: 'اندیس ‎-1‎ یعنی آخرین عضو لیست.' },
    { code: 'print(7 // 2, 7 % 2)', o: ['3.5 1', '3 1', '3 0', '4 1'], a: 1, why: '‎//‎ تقسیم صحیح و ‎%‎ باقیمانده‌ست.' },
    { code: 'print("heart"[::-1])', o: ['heart', 'traeh', 'h', 'Error'], a: 1, why: '‎[::-1]‎ رشته رو برعکس می‌کنه.' },
    { code: 'print(type(3.0).__name__)', o: ['int', 'float', 'str', 'double'], a: 1, why: '3.0 یه عدد اعشاری (float) ـه.' },
    { code: 'print(bool(""), bool("💜"))', o: ['True True', 'False True', 'False False', 'True False'], a: 1, why: 'رشته خالی False و رشته غیرخالی True حساب می‌شه.' },
    { code: 's = {1, 2, 2, 3, 3, 3}\nprint(len(s))', o: ['6', '3', '1', '4'], a: 1, why: 'set عضو تکراری نگه نمی‌داره.' },
    { code: 'print(2 ** 3 ** 2)', o: ['64', '512', '36', '18'], a: 1, why: 'توان از راست به چپ حساب می‌شه: 2 ** 9.' },
    { code: 'd = {"a": 1}\nprint(d.get("b", 0))', o: ['None', 'KeyError', '0', '1'], a: 2, why: 'get اگه کلید نباشه مقدار پیش‌فرض رو می‌ده.' },
    { code: 'print([i * 2 for i in range(3)])', o: ['[0, 2, 4]', '[2, 4, 6]', '[0, 1, 2]', '[1, 2, 3]'], a: 0, why: 'range(3) یعنی 0، 1، 2.' },
    { code: 'print("Hi" + str(3))', o: ['Hi3', 'Hi 3', 'Error', '"Hi3"'], a: 0, why: 'str(3) عدد رو به رشته تبدیل می‌کنه.' },
    { code: 'a = [1, 2]\nb = a\nb.append(3)\nprint(a)', o: ['[1, 2]', '[1, 2, 3]', '[3]', 'Error'], a: 1, why: 'a و b به یه لیست اشاره می‌کنن.' },
    { code: 'print(round(2.5), round(3.5))', o: ['3 4', '2 4', '2 3', '3 3'], a: 1, why: 'پایتون به نزدیک‌ترین عدد زوج گرد می‌کنه.' },
    { code: 'print(sum(range(1, 5)))', o: ['10', '15', '4', '5'], a: 0, why: '1+2+3+4 = 10' },
    { code: 'print("a,b,c".split(","))', o: ["['a', 'b', 'c']", 'a b c', "('a','b','c')", 'abc'], a: 0, why: 'split رشته رو به لیست تبدیل می‌کنه.' },
    { code: 'print(max("nasim"))', o: ['n', 's', 'm', 'i'], a: 1, why: 'بزرگ‌ترین حرف از نظر الفبایی s ـه.' },
    { code: 'x = 5\nx += 3\nx *= 2\nprint(x)', o: ['16', '13', '11', '10'], a: 0, why: '(5+3)*2 = 16' },
    { code: 'print(10 / 4)', o: ['2', '2.5', '2.0', '3'], a: 1, why: 'تقسیم معمولی در پایتون ۳ همیشه float می‌ده.' },
    { code: 'print("💜".join(["I", "U"]))', o: ['I💜U', 'IU💜', '💜I💜U💜', "['I','U']"], a: 0, why: 'join رشته وسط عضوها می‌ذاره.' }
  ];
  const ROUNDS = 10, TIME = 25, PASS = 7;

  NW.games.register({
    id: 'python-challenge', icon: '🐍', title: 'Python Challenge', color: '#d6f5e3',
    desc: 'خروجی کدهای پایتون رو حدس بزن.',
    howto: `${fa(ROUNDS)} تا کد کوچولوی پایتون می‌بینی. حدس بزن خروجی‌شون چیه! هر سؤال ${fa(TIME)} ثانیه وقت داره و جواب سریع‌تر امتیاز بیشتری داره. با ${fa(PASS)} جواب درست برنده‌ای 🐍`,
    mount(api) {
      let qs, i, correct, timer, left;
      return {
        start() { qs = shuffle(BANK).slice(0, ROUNDS); i = 0; correct = 0; ask(); },
        stop() { clearInterval(timer); }
      };
      function ask() {
        clearInterval(timer);
        api.stage.innerHTML = '';
        if (i >= qs.length) {
          const msg = `${fa(correct)} از ${fa(ROUNDS)} جواب درست`;
          return correct >= PASS ? api.win(msg + ' — یه پایتونیست واقعی! 🐍💜') : api.lose(msg + ` — برای بردن ${fa(PASS)} تا لازمه.`);
        }
        const q = qs[i];
        left = TIME;
        const bar = el('div', { class: 'quiz-timer' }, el('div'));
        const order = shuffle(q.o.map((o, k) => ({ o, k })));
        const opts = el('div', { class: 'quiz-opts py-opts' });
        const fb = el('div', { class: 'py-why' });
        order.forEach(({ o, k }) => opts.appendChild(el('button', { class: 'quiz-opt en', onclick: e => answer(k, e.currentTarget) }, o)));
        api.stage.appendChild(el('div', { class: 'quiz-box' },
          el('div', { class: 'quiz-prog' }, `سؤال ${fa(i + 1)} از ${fa(ROUNDS)}`),
          bar,
          el('p', { class: 'quiz-q' }, 'خروجی این کد چیه؟'),
          el('pre', { class: 'py-code', dir: 'ltr' }, el('code', null, q.code)),
          opts, fb));
        const tick = () => {
          left -= 0.1;
          bar.firstChild.style.width = Math.max(0, left / TIME * 100) + '%';
          if (left <= 0) answer(-1, null);
        };
        timer = setInterval(tick, 100);
        let done = false;
        function answer(k, btn) {
          if (done || api.ended) return; done = true;
          clearInterval(timer);
          const buttons = [...opts.children];
          buttons.forEach((b, n) => { b.disabled = true; if (order[n].k === q.a) b.classList.add('right'); });
          if (k === q.a) {
            correct++;
            api.addScore(100 + Math.round(left * 4));
            fb.textContent = '✅ آفرین! ' + q.why;
          } else {
            if (btn) btn.classList.add('wrong');
            fb.textContent = (k === -1 ? '⏰ وقت تموم شد! ' : '❌ نه… ') + q.why;
          }
          api.status(`✅ ${fa(correct)} درست`);
          fb.classList.add('show');
          setTimeout(() => { i++; ask(); }, 1900);
        }
      }
    }
  });
})();
