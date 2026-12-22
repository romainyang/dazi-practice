/* 文章库列表：筛选、搜索、分页、收藏 */
(function (global) {
  'use strict';

  var UI = global.DaziUI;
  var Store = global.DaziStore;
  var PAGE_SIZE = 10;

  var view = { tab: 'all', q: '', cat: '', lang: '', sort: 'new', page: 1 };

  function buildCatOptions() {
    var all = UI.allArticles();
    var cats = [];
    all.forEach(function (a) { if (cats.indexOf(a.category) === -1) cats.push(a.category); });
    var sel = document.getElementById('cat');
    sel.innerHTML = '<option value="">全部分类</option>' + cats.map(function (c) {
      return '<option value="' + UI.escapeHtml(c) + '">' + UI.escapeHtml(c) + '</option>';
    }).join('');
  }

  function filtered() {
    var all = UI.allArticles();
    var favs = Store.getFavs();

    return all.filter(function (a) {
      if (view.tab === 'fav' && favs.indexOf(a.id) === -1) return false;
      if (view.tab === 'mine' && a.builtin) return false;
      if (view.cat && a.category !== view.cat) return false;
      if (view.lang && a.lang !== view.lang) return false;
      if (view.q) {
        var hay = (a.title + ' ' + a.text).toLowerCase();
        if (hay.indexOf(view.q.toLowerCase()) === -1) return false;
      }
      return true;
    }).sort(function (a, b) {
      if (view.sort === 'hot') return (b.practices || 0) - (a.practices || 0);
      if (view.sort === 'best') return (b.bestSpeed || 0) - (a.bestSpeed || 0);
      if (view.sort === 'len') return (b.chars || 0) - (a.chars || 0);
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });
  }

  function render() {
    var list = filtered();
    var total = list.length;
    var pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (view.page > pages) view.page = pages;
    var slice = list.slice((view.page - 1) * PAGE_SIZE, view.page * PAGE_SIZE);

    document.getElementById('lib-count').textContent = '共 ' + total + ' 篇';

    var favs = Store.getFavs();
    var host = document.getElementById('list');
    if (!slice.length) {
      host.innerHTML = '<div class="empty">没有匹配的文章。换个筛选条件，或去<a href="upload.html" style="color:#ff8cc4">上传文本</a>。</div>';
    } else {
      host.innerHTML = slice.map(function (a) {
        var isFav = favs.indexOf(a.id) !== -1;
        var excerpt = a.text.replace(/\s+/g, ' ').slice(0, 120);
        var best = a.bestSpeed ? ('最佳 ' + a.bestSpeed + ' 字/分') : '还没练过';
        return '' +
          '<article class="article-item">' +
            '<div class="article-main">' +
              '<h3 class="article-title">' + UI.escapeHtml(a.title) +
                (a.builtin ? '' : ' <span class="tag tag-accent">自建</span>') +
              '</h3>' +
              '<p class="article-excerpt">' + UI.escapeHtml(excerpt) + '</p>' +
              '<div class="article-meta">' +
                '<span>分类 <b>' + UI.escapeHtml(a.category || '未分类') + '</b></span>' +
                '<span>字数 <b>' + a.chars + '</b></span>' +
                '<span>语言 <b>' + UI.escapeHtml(a.lang) + '</b></span>' +
                '<span>练习 <b>' + (a.practices || 0) + '</b> 次</span>' +
                '<span>' + UI.escapeHtml(best) + '</span>' +
                '<span>' + UI.formatDate(a.createdAt) + '</span>' +
              '</div>' +
            '</div>' +
            '<div class="article-actions">' +
              '<button class="fav-btn' + (isFav ? ' is-fav' : '') + '" data-fav="' + a.id + '" type="button" title="收藏">' + (isFav ? '★' : '☆') + '</button>' +
              '<a class="btn btn-sm btn-primary" href="practice.html?id=' + encodeURIComponent(a.id) + '">马上练习</a>' +
              (a.builtin ? '' : '<button class="btn btn-sm btn-danger" data-del="' + a.id + '" type="button">删除</button>') +
            '</div>' +
          '</article>';
      }).join('');
    }

    var pager = document.getElementById('pager');
    if (pages <= 1) {
      pager.innerHTML = '';
    } else {
      pager.innerHTML =
        '<button class="btn btn-sm" data-page="' + (view.page - 1) + '"' + (view.page <= 1 ? ' disabled' : '') + '>上一页</button>' +
        '<span>第 ' + view.page + ' / ' + pages + ' 页</span>' +
        '<button class="btn btn-sm" data-page="' + (view.page + 1) + '"' + (view.page >= pages ? ' disabled' : '') + '>下一页</button>';
    }

    ['all', 'fav', 'mine'].forEach(function (t) {
      var btn = document.getElementById('tab-' + t);
      btn.classList.toggle('btn-primary', view.tab === t);
    });
  }

  function init() {
    buildCatOptions();
    render();

    document.getElementById('q').addEventListener('input', function (e) {
      view.q = e.target.value.trim(); view.page = 1; render();
    });
    document.getElementById('cat').addEventListener('change', function (e) {
      view.cat = e.target.value; view.page = 1; render();
    });
    document.getElementById('lang').addEventListener('change', function (e) {
      view.lang = e.target.value; view.page = 1; render();
    });
    document.getElementById('sort').addEventListener('change', function (e) {
      view.sort = e.target.value; view.page = 1; render();
    });
    ['all', 'fav', 'mine'].forEach(function (t) {
      document.getElementById('tab-' + t).addEventListener('click', function () {
        view.tab = t; view.page = 1; render();
      });
    });

    document.getElementById('list').addEventListener('click', function (e) {
      var favBtn = e.target.closest('[data-fav]');
      if (favBtn) {
        var on = Store.toggleFav(favBtn.getAttribute('data-fav'));
        UI.toast(on ? '已收藏' : '已取消收藏');
        render();
        return;
      }
      var delBtn = e.target.closest('[data-del]');
      if (delBtn) {
        var id = delBtn.getAttribute('data-del');
        var a = Store.getArticle(id);
        if (!a) return;
        if (!confirm('删除《' + a.title + '》？此操作不可撤销。')) return;
        Store.removeArticle(id);
        UI.toast('已删除');
        buildCatOptions();
        render();
      }
    });

    document.getElementById('pager').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-page]');
      if (!btn || btn.disabled) return;
      view.page = parseInt(btn.getAttribute('data-page'), 10) || 1;
      render();
      global.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
