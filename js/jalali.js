/* =========================================================
   jalali.js — تبدیل تاریخ میلادی ↔ شمسی (الگوریتم jalaali-js)
   ========================================================= */
(function () {
  'use strict';
  const breaks = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
  const div = (a, b) => ~~(a / b);
  const mod = (a, b) => a - ~~(a / b) * b;

  function jalCal(jy) {
    const bl = breaks.length, gy = jy + 621;
    let leapJ = -14, jp = breaks[0], jm, jump, leap, n, i;
    for (i = 1; i < bl; i += 1) {
      jm = breaks[i]; jump = jm - jp;
      if (jy < jm) break;
      leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
      jp = jm;
    }
    n = jy - jp;
    leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
    if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
    const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
    const march = 20 + leapJ - leapG;
    if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
    leap = mod(mod(n + 1, 33) - 1, 4);
    if (leap === -1) leap = 4;
    return { leap, gy, march };
  }
  function g2d(gy, gm, gd) {
    let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408;
    d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
    return d;
  }
  function d2g(jdn) {
    let j = 4 * jdn + 139361631;
    j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
    const i = div(mod(j, 1461), 4) * 5 + 308;
    const gd = div(mod(i, 153), 5) + 1;
    const gm = mod(div(i, 153), 12) + 1;
    const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
    return { gy, gm, gd };
  }
  function j2d(jy, jm, jd) {
    const r = jalCal(jy);
    return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
  }
  function d2j(jdn) {
    const gy = d2g(jdn).gy;
    let jy = gy - 621, jd, jm, k;
    const r = jalCal(jy);
    const jdn1f = g2d(gy, 3, r.march);
    k = jdn - jdn1f;
    if (k >= 0) {
      if (k <= 185) { jm = 1 + div(k, 31); jd = mod(k, 31) + 1; return { jy, jm, jd }; }
      k -= 186;
    } else { jy -= 1; k += 179; if (r.leap === 1) k += 1; }
    jm = 7 + div(k, 30); jd = mod(k, 30) + 1;
    return { jy, jm, jd };
  }

  const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
  const WEEKDAYS = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];
  const faDigits = '۰۱۲۳۴۵۶۷۸۹';

  const J = {
    MONTHS, WEEKDAYS,
    toJalali(date) {
      const d = date instanceof Date ? date : new Date(date);
      return d2j(g2d(d.getFullYear(), d.getMonth() + 1, d.getDate()));
    },
    toGregorian(jy, jm, jd) {
      const g = d2g(j2d(jy, jm, jd));
      return new Date(g.gy, g.gm - 1, g.gd);
    },
    isLeap(jy) { return jalCal(jy).leap === 0; },
    monthLength(jy, jm) { return jm <= 6 ? 31 : jm <= 11 ? 30 : (J.isLeap(jy) ? 30 : 29); },
    /** رشته شمسی 'YYYY/MM/DD' */
    str(jy, jm, jd) { return `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`; },
    parse(s) {
      if (!s) return null;
      const m = String(s).replace(/[۰-۹]/g, c => faDigits.indexOf(c)).match(/(\d{3,4})\D(\d{1,2})\D(\d{1,2})/);
      if (!m) return null;
      return { jy: +m[1], jm: +m[2], jd: +m[3] };
    },
    todayStr() { const t = J.toJalali(new Date()); return J.str(t.jy, t.jm, t.jd); },
    /** کلید عددی برای مرتب‌سازی */
    key(s) { const p = J.parse(s); return p ? p.jy * 10000 + p.jm * 100 + p.jd : 0; },
    /** نمایش زیبا: ۲۰ شهریور ۱۴۰۴ */
    pretty(s) {
      const p = J.parse(s); if (!p) return '';
      return `${J.fa(p.jd)} ${MONTHS[p.jm - 1]} ${J.fa(p.jy)}`;
    },
    fa(n) { return String(n).replace(/\d/g, d => faDigits[d]); },
    /** تعداد روز بین تاریخ شمسی و امروز */
    daysSince(s) {
      const p = J.parse(s); if (!p) return 0;
      const start = J.toGregorian(p.jy, p.jm, p.jd);
      const now = new Date(); now.setHours(0, 0, 0, 0);
      return Math.round((now - start) / 86400000);
    },
    weekday(s) { const p = J.parse(s); if (!p) return ''; return WEEKDAYS[J.toGregorian(p.jy, p.jm, p.jd).getDay()]; }
  };
  window.Jalali = J;
})();
