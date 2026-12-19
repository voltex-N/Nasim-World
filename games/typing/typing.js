/* Typing Speed — سرعت تایپ جمله‌های عاشقانه */
(function () {
  const NW = window.NW; const { el, fa, shuffle } = NW.ui;
  const SENTENCES = [
    'تو قشنگ‌ترین اتفاق زندگی منی و هر روز بیشتر دوستت دارم',
    'هیچ آهنگی به قشنگی خنده‌های تو نیست',
    'با تو حتی یه روز معمولی هم شبیه جشن می‌شه',
    'دنیای نسیم کوچیکه ولی پر از عشق و خاطره‌ست',
    'یه چلنجر بنفش و یه جاده بی‌انتها و آهنگ مورد علاقه‌مون',
    'هر ستاره آسمون یه دلیل برای دوست داشتن توئه',
    'کنار تو بودن امن‌ترین و آروم‌ترین جای دنیاست'
  ];
  NW.games.register({
    id: 'typing', icon: '⌨️', title: 'Typing Speed', color: '#e8ffe8',
    desc: 'جمله‌های عاشقانه رو سریع تایپ کن.',
    howto: '۳ جمله نشونت می‌دم؛ هر کدوم رو دقیق و سریع تایپ کن. سرعت (کلمه در دقیقه) و دقتت حساب می‌شه. با دقت بالای ۹۰٪ و سرعت حداقل ۱۵ کلمه در دقیقه برنده‌ای!',
    mount(api) {
      let list, i, t0, typedChars, errors, input, timer;
      return {
        start() {
          list = shuffle(SENTENCES).slice(0, 3); i = 0; t0 = null; typedChars = 0; errors = 0;
          show();
          timer = setInterval(stat, 300);
        },
        stop() { clearInterval(timer); }
      };
      function wpm() { if (!t0) return 0; const min = (Date.now() - t0) / 60000; return Math.round((typedChars / 5) / Math.max(min, 1 / 60)); }
      function acc() { return typedChars ? Math.max(0, Math.round((typedChars - errors) / typedChars * 100)) : 100; }
      function stat() { api.status(`⚡ ${fa(wpm())} کلمه/دقیقه · 🎯 دقت ${fa(acc())}٪ · جمله ${fa(i + 1)} از ${fa(list.length)}`); }
      function show() {
        const target = list[i];
        const txt = el('div', { class: 'ty-target' });
        [...target].forEach(ch => txt.appendChild(el('span', null, ch)));
        input = el('textarea', { class: 'textarea ty-input', placeholder: 'اینجا تایپ کن…', rows: 2, autocomplete: 'off', spellcheck: 'false' });
        let prevLen = 0;
        input.oninput = () => {
          if (!t0) t0 = Date.now();
          const v = input.value;
          if (v.length > prevLen) { typedChars += v.length - prevLen; for (let k = prevLen; k < v.length; k++) if (v[k] !== target[k]) errors++; }
          prevLen = v.length;
          const spans = txt.children;
          for (let k = 0; k < spans.length; k++) spans[k].className = k < v.length ? (v[k] === target[k] ? 'ok' : 'bad') : (k === v.length ? 'cur' : '');
          if (v === target) {
            api.setScore(wpm() * acc() / 10);
            i++;
            if (i < list.length) show();
            else {
              clearInterval(timer); stat();
              const w = wpm(), a = acc();
              api.setScore(w * a / 10);
              (a >= 90 && w >= 15) ? api.win(`${fa(w)} کلمه در دقیقه با دقت ${fa(a)}٪ ⚡`) : api.lose(`${fa(w)} کلمه در دقیقه با دقت ${fa(a)}٪ — یه کم دیگه تمرین!`);
            }
          }
        };
        input.onpaste = e => e.preventDefault();
        api.stage.innerHTML = '';
        api.stage.appendChild(el('div', { class: 'ty-box' }, txt, input));
        setTimeout(() => input.focus(), 50);
      }
    }
  });
})();
