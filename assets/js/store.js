/* 本地存储层：文章库、练习记录、设置（纯 localStorage，无后端） */
(function (global) {
  'use strict';

  var KEY_ARTICLES = 'dazi.articles.v1';
  var KEY_RECORDS = 'dazi.records.v1';
  var KEY_SETTINGS = 'dazi.settings.v1';
  var KEY_FAVS = 'dazi.favs.v1';

  function read(key, fallback) {
    try {
      var raw = global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }

  function write(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.warn('[dazi] 写入本地存储失败', e);
      return false;
    }
  }

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function countChars(text) {
    return Array.from(String(text || '').replace(/\s+/g, '')).length;
  }

  function detectLang(text) {
    var s = String(text || '');
    var zh = (s.match(/[\u4e00-\u9fa5]/g) || []).length;
    var en = (s.match(/[A-Za-z]/g) || []).length;
    if (zh === 0 && en === 0) return '中文';
    if (zh > 0 && en > zh * 0.6) return '中英';
    if (zh === 0) return '英文';
    return '中文';
  }

  var DEFAULT_SETTINGS = {
    fontSize: 'md',       // sm | md | lg
    showPinyin: true,
    showKeyboard: true,
    sound: false,
    autoNext: false
  };

  var Store = {
    uid: uid,
    countChars: countChars,
    detectLang: detectLang,

    // ---------- 文章 ----------
    getArticles: function () { return read(KEY_ARTICLES, []); },

    getArticle: function (id) {
      var list = Store.getArticles();
      for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
      return null;
    },

    addArticle: function (data) {
      var list = Store.getArticles();
      var text = String(data.text || '').trim();
      var article = {
        id: uid('art'),
        title: (data.title || '未命名文本').trim().slice(0, 80),
        category: data.category || '我的上传',
        source: data.source || '粘贴文本',
        text: text,
        chars: countChars(text),
        lang: detectLang(text),
        createdAt: new Date().toISOString(),
        practices: 0,
        bestSpeed: 0,
        bestAccuracy: 0
      };
      list.unshift(article);
      write(KEY_ARTICLES, list);
      return article;
    },

    updateArticle: function (id, patch) {
      var list = Store.getArticles();
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) {
          for (var k in patch) if (Object.prototype.hasOwnProperty.call(patch, k)) list[i][k] = patch[k];
          if (patch.text !== undefined) {
            list[i].chars = countChars(list[i].text);
            list[i].lang = detectLang(list[i].text);
          }
          write(KEY_ARTICLES, list);
          return list[i];
        }
      }
      return null;
    },

    removeArticle: function (id) {
      var list = Store.getArticles().filter(function (a) { return a.id !== id; });
      write(KEY_ARTICLES, list);
      var favs = Store.getFavs().filter(function (f) { return f !== id; });
      write(KEY_FAVS, favs);
    },

    // ---------- 收藏 ----------
    getFavs: function () { return read(KEY_FAVS, []); },
    isFav: function (id) { return Store.getFavs().indexOf(id) !== -1; },
    toggleFav: function (id) {
      var favs = Store.getFavs();
      var i = favs.indexOf(id);
      if (i === -1) favs.push(id); else favs.splice(i, 1);
      write(KEY_FAVS, favs);
      return i === -1;
    },

    // ---------- 记录 ----------
    getRecords: function () { return read(KEY_RECORDS, []); },

    addRecord: function (rec) {
      var list = Store.getRecords();
      rec.id = uid('rec');
      rec.createdAt = new Date().toISOString();
      list.push(rec);
      if (list.length > 2000) list = list.slice(list.length - 2000);
      write(KEY_RECORDS, list);
      return rec;
    },

    removeRecord: function (id) {
      write(KEY_RECORDS, Store.getRecords().filter(function (r) { return r.id !== id; }));
    },

    clearRecords: function () { write(KEY_RECORDS, []); },

    /** 记录一次练习后回写文章统计 */
    applyRecordToArticle: function (articleId, rec) {
      if (!articleId) return;
      var a = Store.getArticle(articleId);
      if (!a) return;
      var patch = {
        practices: (a.practices || 0) + 1,
        lastPracticedAt: rec.createdAt
      };
      if (rec.speed > (a.bestSpeed || 0)) patch.bestSpeed = rec.speed;
      if (rec.accuracy > (a.bestAccuracy || 0)) patch.bestAccuracy = rec.accuracy;
      Store.updateArticle(articleId, patch);
    },

    // ---------- 设置 ----------
    getSettings: function () {
      var s = read(KEY_SETTINGS, {});
      var out = {};
      for (var k in DEFAULT_SETTINGS) out[k] = (k in s) ? s[k] : DEFAULT_SETTINGS[k];
      return out;
    },
    setSetting: function (key, value) {
      var s = Store.getSettings();
      s[key] = value;
      write(KEY_SETTINGS, s);
      return s;
    },

    // ---------- 导入导出 ----------
    exportAll: function () {
      return {
        version: 1,
        exportedAt: new Date().toISOString(),
        articles: Store.getArticles(),
        records: Store.getRecords(),
        settings: Store.getSettings(),
        favs: Store.getFavs()
      };
    },

    importAll: function (data) {
      if (!data || typeof data !== 'object') throw new Error('文件格式不对');
      if (Array.isArray(data.articles)) write(KEY_ARTICLES, data.articles);
      if (Array.isArray(data.records)) write(KEY_RECORDS, data.records);
      if (Array.isArray(data.favs)) write(KEY_FAVS, data.favs);
      if (data.settings && typeof data.settings === 'object') {
        var s = Store.getSettings();
        for (var k in data.settings) if (k in DEFAULT_SETTINGS) s[k] = data.settings[k];
        write(KEY_SETTINGS, s);
      }
    }
  };

  global.DaziStore = Store;
})(window);
