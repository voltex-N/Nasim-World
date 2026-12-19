/* =========================================================
   dashboard.js — داشبورد اصلی
   ========================================================= */
(function () {
  'use strict';
  const NW = window.NW;
  const { el, fa } = NW.ui;
  const J = window.Jalali;

  const SECTIONS = [
    { route: 'music', icon: '🚗', title: 'اتاق موسیقی', desc: 'سوار چلنجر شو و آهنگ‌هات رو پخش کن', color: 'c-night' },
    { route: 'memories', icon: '📸', title: 'گالری خاطرات', desc: 'عکس‌ها و لحظه‌های قشنگ ما', color: 'c-pink' },
    { route: 'games', icon: '🎮', title: 'بازی‌ها', desc: '۱۲ بازی کوچولو و بامزه', color: 'c-lilac' },
    { route: 'timeline', icon: '🗓️', title: 'تایم‌لاین ما', desc: 'قصه ما از روز اول تا امروز', color: 'c-cream' },
    { route: 'diary', icon: '📔', title: 'دفتر خاطرات', desc: 'صفحه‌هایی که با هم می‌نویسیم', color: 'c-rose' },
    { route: 'lab', icon: '💻', title: 'آزمایشگاه پایتون', desc: 'کدنویسی واقعی، درست تو مرورگر', color: 'c-code' },
    { route: 'letters', icon: '💌', title: 'صندوق نامه‌ها', desc: 'نامه‌هایی که پیدا کردی', color: 'c-pink' },
    { route: 'achievements', icon: '🏅', title: 'دستاوردها', desc: 'جایزه‌های کوچولوی تو', color: 'c-lilac' }
  ];

  function breakdown(startStr) {
    const p = J.parse(startStr); if (!p) return null;
    const t = J.toJalali(new Date());
    let y = t.jy - p.jy, m = t.jm - p.jm, d = t.jd - p.jd;
    if (d < 0) { m--; const pm = t.jm - 1 || 12; d += J.monthLength(pm === 12 ? t.jy - 1 : t.jy, pm); }
    if (m < 0) { y--; m += 12; }
    return { y, m, d };
  }
  function nextMonthiversary(startStr) {
    const p = J.parse(startStr); if (!p) return null;
    const t = J.toJalali(new Date());
    let jy = t.jy, jm = t.jm;
    if (t.jd >= p.jd) { jm++; if (jm > 12) { jm = 1; jy++; } }
    const day = Math.min(p.jd, J.monthLength(jy, jm));
    const target = J.toGregorian(jy, jm, day);
    const now = new Date(); now.setHours(0, 0, 0, 0);
    return Math.round((target - now) / 86400000);
  }

  NW.views = NW.views || {};
  NW.views.home = {
    title: 'داشبورد',
    async render(root) {
      const s = NW.settings;
      const days = J.daysSince(s.startDate);
      const bd = breakdown(s.startDate);
      const [memCount] = await Promise.all([NW.db.count('memories')]);
      const gamesDone = NW.games.completedCount();

      const hello = el('div', { class: 'hero card' },
        el('div', { class: 'hero-text' },
          el('p', { class: 'hero-greet' }, greet() + '، ' + (s.herName || 'نسیم') + ' 💜'),
          el('h1', null, 'به ', el('span', { class: 'brand-inline' }, 'NASIM WORLD'), ' خوش اومدی'),
          el('p', { class: 'muted' }, `امروز ${J.weekday(J.todayStr())}، ${J.pretty(J.todayStr())}`)),
        el('div', { class: 'hero-deco', 'aria-hidden': 'true' }, el('span', null, '💜'), el('span', null, '✨'), el('span', null, '🌸')));
      root.appendChild(hello);

      const stat = (icon, value, label, sub, cls = '', route) => {
        const c = el(route ? 'a' : 'div', { class: `stat card ${cls}`, href: route ? '#/' + route : null },
          el('div', { class: 'stat-ic' }, icon),
          el('div', { class: 'stat-val' }, value),
          el('div', { class: 'stat-label' }, label),
          sub ? el('div', { class: 'stat-sub' }, sub) : null);
        return c;
      };
      const mv = nextMonthiversary(s.startDate);
      const stats = el('div', { class: 'stats' },
        stat('💙', fa(days >= 0 ? days : 0), 'روزِ با هم بودن', bd && days >= 0 ? `${bd.y ? fa(bd.y) + ' سال و ' : ''}${fa(bd.m)} ماه و ${fa(bd.d)} روز · ${mv === 0 ? 'امروز ماهگرده! 🎉' : fa(mv) + ' روز تا ماهگرد'}` : '', 'stat-big', 'timeline'),
        stat('📸', fa(memCount), 'خاطره ثبت‌شده', null, '', 'memories'),
        stat('💌', fa(NW.letters.unfoundCount()), 'نامه مخفیِ پیدانشده', `${fa(NW.letters.foundCount())} پیدا شده`, '', 'letters'),
        stat('🎮', `${fa(gamesDone)}/${fa(NW.games.list.length)}`, 'بازی تکمیل‌شده', null, '', 'games'),
        stat('🏅', `${fa(NW.ach.count())}/${fa(NW.ach.total())}`, 'دستاورد', null, '', 'achievements'));
      root.appendChild(stats);

      const msgText = el('p', { class: 'daily-text' }, NW.messages.current || NW.messages.random());
      root.appendChild(el('div', { class: 'card daily-card' },
        el('div', { class: 'daily-head' }, el('span', null, '💌 پیام امروز'),
          el('button', { class: 'btn btn-soft btn-sm', onclick: () => { msgText.classList.remove('fade-in'); void msgText.offsetWidth; msgText.textContent = NW.messages.random(); msgText.classList.add('fade-in'); } }, 'یه پیام دیگه 🔄')),
        msgText));

      root.appendChild(el('h2', { class: 'section-title' }, 'بخش‌های دنیای نسیم'));
      const grid = el('div', { class: 'section-grid' });
      SECTIONS.forEach((x, i) => grid.appendChild(el('a', { class: `section-card ${x.color} reveal`, href: '#/' + x.route, style: { animationDelay: i * 50 + 'ms' } },
        el('div', { class: 'sc-ic' }, x.icon), el('h3', null, x.title), el('p', null, x.route === 'lab' && !NW.LAB_READY ? '🔒 بزودی…' : x.desc), el('span', { class: 'sc-go' }, x.route === 'lab' && !NW.LAB_READY ? 'بزودی' : '←'))));
      root.appendChild(grid);
    }
  };
  function greet() {
    const h = new Date().getHours();
    return h < 5 ? 'شب بخیر' : h < 12 ? 'صبح بخیر' : h < 17 ? 'ظهر بخیر' : h < 20 ? 'عصر بخیر' : 'شب بخیر';
  }
})();
