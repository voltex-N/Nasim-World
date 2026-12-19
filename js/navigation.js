/* =========================================================
   navigation.js — مسیریابی (Hash Router سازگار با GitHub Pages)
   ========================================================= */
(function () {
  'use strict';
  const NW = window.NW;
  const { $, el } = NW.ui;

  const NAV = [
    ['home', '🏠', 'خانه'], ['music', '🚗', 'موسیقی'], ['memories', '📸', 'خاطرات'], ['games', '🎮', 'بازی‌ها'],
    ['timeline', '🗓️', 'تایم‌لاین'], ['diary', '📔', 'دفتر'], ['lab', '💻', 'آزمایشگاه'], ['letters', '💌', 'نامه‌ها'], ['achievements', '🏅', 'دستاوردها']
  ];
  let current = null, renderToken = 0;

  function parse() {
    const h = location.hash.replace(/^#\/?/, '');
    const [name, ...params] = h.split('/').map(decodeURIComponent);
    return { name: name || 'home', params };
  }

  async function render() {
    const { name, params } = parse();
    const view = NW.views[name] || NW.views.home;
    const viewName = NW.views[name] ? name : 'home';
    const root = $('#view');
    const token = ++renderToken;
    if (current && current.destroy) { try { current.destroy(); } catch (e) { console.error(e); } }
    current = view;
    root.innerHTML = '';
    root.className = `view view-${viewName}${params.length ? ' has-param' : ''}`;
    document.body.dataset.view = viewName;
    root.appendChild(NW.ui.loading());
    closeDrawer();
    try {
      const frag = el('div', { class: 'view-inner' });
      await view.render(frag, params);
      if (token !== renderToken) return;
      root.innerHTML = '';
      root.appendChild(frag);
      if (!params.length) NW.letters.place(viewName, root);
    } catch (e) {
      console.error(e);
      if (token !== renderToken) return;
      root.innerHTML = '';
      root.appendChild(NW.ui.empty('💔', 'یه مشکلی پیش اومد', 'این بخش بارگذاری نشد. صفحه رو دوباره باز کن. (' + (e.message || e) + ')',
        el('button', { class: 'btn btn-primary', onclick: render }, 'تلاش دوباره')));
    }
    document.title = `${view.title || ''} · NASIM WORLD 💜`;
    window.scrollTo({ top: 0, behavior: 'instant' in document.documentElement.style ? 'instant' : 'auto' });
    highlight(viewName);
    if (viewName !== 'admin') NW.ach.markVisit(viewName);
    observeReveal(root);
  }

  /** انیمیشن ظاهر شدن هنگام اسکرول */
  let io;
  function observeReveal(root) {
    if (!('IntersectionObserver' in window)) { NW.ui.$$('.reveal-scroll', root).forEach(e => e.classList.add('in')); return; }
    io && io.disconnect();
    io = new IntersectionObserver(entries => entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { threshold: 0.12 });
    NW.ui.$$('.reveal-scroll', root).forEach(e => io.observe(e));
  }

  function buildNav() {
    const top = $('#topnav'), drawer = $('#drawer');
    top.innerHTML = ''; drawer.innerHTML = '';
    NAV.forEach(([r, ic, t]) => {
      top.appendChild(el('a', { href: '#/' + r, 'data-r': r, class: 'nav-link' }, el('span', null, ic), el('span', { class: 'nav-t' }, t + (r === 'lab' && !NW.LAB_READY ? ' 🔒' : ''))));
      drawer.appendChild(el('a', { href: '#/' + r, 'data-r': r, class: 'drawer-link' }, el('span', null, ic), t));
    });
    const btn = $('#menu-btn');
    btn.onclick = () => {
      const open = drawer.hidden;
      drawer.hidden = !open; btn.setAttribute('aria-expanded', String(open));
      btn.textContent = open ? '✕' : '☰';
    };
    // ورود مخفی به پنل ادمین: ۵ بار پشت‌سرهم روی لوگو بزن، یا Ctrl+Shift+A
    let taps = 0, tapT;
    $('#logo').addEventListener('click', () => {
      taps++; clearTimeout(tapT); tapT = setTimeout(() => taps = 0, 1500);
      if (taps >= 5) { taps = 0; setTimeout(() => location.hash = '#/admin', 50); }
    });
    document.addEventListener('keydown', e => {
      if (e.ctrlKey && e.shiftKey && (e.key === 'A' || e.key === 'a' || e.code === 'KeyA')) { e.preventDefault(); location.hash = '#/admin'; }
    });
  }
  function closeDrawer() { const d = $('#drawer'); if (d && !d.hidden) { d.hidden = true; $('#menu-btn').textContent = '☰'; $('#menu-btn').setAttribute('aria-expanded', 'false'); } }
  function highlight(name) {
    NW.ui.$$('[data-r]').forEach(a => a.classList.toggle('active', a.dataset.r === name));
  }

  NW.router = {
    start() { buildNav(); addEventListener('hashchange', render); render(); },
    refresh: render,
    go: h => { if (location.hash === h) render(); else location.hash = h; }
  };
})();
