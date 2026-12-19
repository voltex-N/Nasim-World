/* Word Scramble — حروف درهم را مرتب کن */
(function () {
  const NW = window.NW; const { el, fa, shuffle } = NW.ui;

  const WORDS = [
    { w: 'عشق', h: 'قشنگ‌ترین حس دنیا' }, { w: 'نسیم', h: 'اسم قشنگ‌ترین دختر دنیا' }, { w: 'قلب', h: 'برای تو می‌تپه 💓' },
    { w: 'بوسه', h: 'یه هدیه کوچولو از لب‌ها' }, { w: 'خاطره', h: 'چیزی که تو گالری جمعش می‌کنیم' }, { w: 'ستاره', h: 'تو آسمون شب چشمک می‌زنه' },
    { w: 'گلبرگ', h: 'تیکه‌ای از گل' }, { w: 'لبخند', h: 'قشنگ‌ترین چیز روی صورتت' }, { w: 'آهنگ', h: 'تو اتاق موسیقی پخش می‌شه' },
    { w: 'رویا', h: 'تو خواب می‌بینیمش' }, { w: 'ماشین', h: 'Dodge Challenger یکی از اینه' }, { w: 'دلتنگی', h: 'وقتی از هم دوریم' },
    { w: 'شکلات', h: 'خوراکی شیرین قهوه‌ای' }, { w: 'پروانه', h: 'تو دلم پرواز می‌کنن وقتی می‌بینمت' }, { w: 'آغوش', h: 'امن‌ترین جای دنیا' },
    { w: 'LOVE', h: 'به انگلیسی: عشق' }, { w: 'HEART', h: 'به انگلیسی: قلب' }, { w: 'PYTHON', h: 'زبان برنامه‌نویسی آزمایشگاه' },
    { w: 'DODGE', h: 'برند ماشین مورد علاقه نسیم' }, { w: 'FOREVER', h: 'به انگلیسی: برای همیشه' }
  ];
  const ROUNDS = 8, TIME = 120, PASS = 6;
  const split = w => Array.from(w);

  NW.games.register({
    id: 'word-scramble', icon: '🔤', title: 'Word Scramble', color: '#c4c9ff',
    desc: 'حروف قاطی‌شده رو مرتب کن.',
    howto: `${fa(ROUNDS)} کلمه که حروفش قاطی شده! روی حروف بزن تا به ترتیب درست کنار هم بچینیشون (برای برداشتن، روی حرف بالایی بزن). ${fa(TIME)} ثانیه وقت داری و با ${fa(PASS)} جواب درست برنده‌ای. راهنما هم داری، ولی امتیاز کم می‌کنه 😉`,
    mount(api) {
      let words, idx, correct, timer, left, cur;
      return {
        start() {
          words = shuffle(WORDS).slice(0, ROUNDS); idx = 0; correct = 0; left = TIME;
          timer = setInterval(() => {
            left--; upd();
            if (left <= 0) { clearInterval(timer); finish(); }
          }, 1000);
          round();
        },
        stop() { clearInterval(timer); }
      };
      function upd() { api.status(`⏱ ${fa(left)} ثانیه · ✅ ${fa(correct)} از ${fa(ROUNDS)}`); }
      function finish() {
        const msg = `${fa(correct)} کلمه از ${fa(ROUNDS)} رو درست چیدی`;
        correct >= PASS ? api.win(msg + ' 🔤💜') : api.lose(msg + ` — برای بردن ${fa(PASS)} تا لازمه.`);
      }
      function round() {
        if (idx >= words.length) { clearInterval(timer); return finish(); }
        upd();
        const q = words[idx];
        const letters = split(q.w);
        let pool;
        do { pool = shuffle(letters.map((c, i) => ({ c, i }))); } while (letters.length > 1 && pool.map(p => p.c).join('') === q.w);
        cur = { picked: [], hints: 0 };
        const isEn = /[A-Z]/.test(q.w);
        const slots = el('div', { class: 'ws-slots', dir: isEn ? 'ltr' : 'rtl' });
        const tiles = el('div', { class: 'ws-tiles', dir: isEn ? 'ltr' : 'rtl' });
        const fb = el('div', { class: 'ws-fb' });
        api.stage.innerHTML = '';
        api.stage.appendChild(el('div', { class: 'ws-box' },
          el('div', { class: 'quiz-prog' }, `کلمه ${fa(idx + 1)} از ${fa(ROUNDS)}`),
          el('p', { class: 'ws-hint' }, '💡 ', q.h),
          slots, tiles, fb,
          el('div', { class: 'row', style: { justifyContent: 'center' } },
            el('button', { class: 'btn btn-soft btn-sm', onclick: hint }, '💡 راهنما (−۲۰)'),
            el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { cur.picked.slice().forEach(unpick); } }, '↺ پاک کردن'),
            el('button', { class: 'btn btn-ghost btn-sm', onclick: skip }, 'رد کردن ⏭'))));
        const tileEls = pool.map(p => {
          const b = el('button', { class: 'ws-tile' }, p.c);
          b.onclick = () => pick(p, b);
          tiles.appendChild(b);
          return { p, b };
        });
        function render() {
          slots.innerHTML = '';
          for (let k = 0; k < letters.length; k++) {
            const it = cur.picked[k];
            slots.appendChild(el('button', { class: `ws-slot ${it ? 'full' : ''} ${it && it.locked ? 'locked' : ''}`, onclick: () => it && !it.locked && unpick(it) }, it ? it.p.c : ''));
          }
        }
        function pick(p, b) {
          if (api.ended || b.disabled) return;
          b.disabled = true;
          cur.picked.push({ p, b });
          render(); check();
        }
        function unpick(it) {
          if (it.locked) return;
          cur.picked.splice(cur.picked.indexOf(it), 1);
          it.b.disabled = false; render();
        }
        function hint() {
          // حرف درست بعدی رو قفل کن
          cur.picked.filter(x => !x.locked).forEach(it => { it.b.disabled = false; });
          cur.picked = cur.picked.filter(x => x.locked);
          const k = cur.picked.length;
          if (k >= letters.length) return;
          const want = letters[k];
          const t = tileEls.find(x => !x.b.disabled && x.p.c === want);
          if (!t) return;
          t.b.disabled = true;
          cur.picked.push({ p: t.p, b: t.b, locked: true });
          cur.hints++; api.addScore(-20);
          render(); check();
        }
        function skip() { fb.textContent = `جواب: ${q.w}`; fb.className = 'ws-fb bad'; lockAll(); setTimeout(() => { idx++; round(); }, 1200); }
        function lockAll() { tileEls.forEach(t => t.b.disabled = true); }
        function check() {
          if (cur.picked.length !== letters.length) { fb.textContent = ''; fb.className = 'ws-fb'; return; }
          const word = cur.picked.map(x => x.p.c).join('');
          if (word === q.w) {
            correct++;
            api.addScore(Math.max(20, 100 + letters.length * 10 - cur.hints * 10));
            fb.textContent = 'آفرین! درسته 🎉'; fb.className = 'ws-fb good';
            slots.classList.add('ok'); lockAll(); upd();
            setTimeout(() => { idx++; round(); }, 900);
          } else {
            fb.textContent = 'نه… یه جای کار می‌لنگه 🤔'; fb.className = 'ws-fb bad';
            slots.classList.remove('shake'); void slots.offsetWidth; slots.classList.add('shake');
          }
        }
        render();
      }
    }
  });
})();
