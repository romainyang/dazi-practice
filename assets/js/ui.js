/* 公共 UI：导航、设置、提示条 */
(function (global) {
  'use strict';

  var NAV = [
    { href: 'index.html', label: '文章库' },
    { href: 'upload.html', label: '上传文本' },
    { href: 'stats.html', label: '成绩统计' },
    { href: 'practice.html', label: '开始练习', primary: true }
  ];

  function currentPage() {
    var p = location.pathname.split('/').pop();
    return p === '' ? 'index.html' : p;
  }

  function renderNav() {
    var host = document.querySelector('[data-nav]');
    if (!host) return;
    var cur = currentPage();
    host.innerHTML = NAV.map(function (item) {
      var cls = [];
      if (item.href === cur) cls.push('is-active');
      if (item.primary) cls.push('nav-primary');
      return '<a class="' + cls.join(' ') + '" href="' + item.href + '">' + item.label + '</a>';
    }).join('');
  }

  var toastTimer = null;
  function toast(msg, ms) {
    var el = document.querySelector('.toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, ms || 2200);
  }

  function applySettings() {
    var s = global.DaziStore.getSettings();
    document.body.setAttribute('data-font', s.fontSize || 'md');
    document.body.classList.toggle('hide-pinyin', !s.showPinyin);
    return s;
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function formatDate(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function formatDuration(ms) {
    var total = Math.max(0, Math.round((ms || 0) / 1000));
    var m = Math.floor(total / 60), s = total % 60;
    if (m >= 60) {
      var h = Math.floor(m / 60);
      return h + '时' + (m % 60) + '分';
    }
    return m + '分' + String(s).padStart(2, '0') + '秒';
  }

  /** 所有文章（内置 + 本地） */
  function allArticles() {
    var seed = (global.DaziSeed || []).map(function (a) {
      return {
        id: a.id, title: a.title, category: a.category, source: a.source, text: a.text,
        chars: global.DaziStore.countChars(a.text),
        lang: global.DaziStore.detectLang(a.text),
        createdAt: a.createdAt || '2026-01-01T00:00:00.000Z',
        practices: 0, bestSpeed: 0, bestAccuracy: 0, builtin: true
      };
    });
    return global.DaziStore.getArticles().concat(seed);
  }

  function findArticle(id) {
    var list = allArticles();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  global.DaziUI = {
    renderNav: renderNav,
    toast: toast,
    applySettings: applySettings,
    escapeHtml: escapeHtml,
    formatDate: formatDate,
    formatDuration: formatDuration,
    allArticles: allArticles,
    findArticle: findArticle
  };

  document.addEventListener('DOMContentLoaded', function () {
    renderNav();
    applySettings();
  });
})(window);
