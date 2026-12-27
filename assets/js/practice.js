/* 练习页：拼音/英文打字、计时、成绩结算 */
(function (global) {
  'use strict';

  var UI = global.DaziUI;
  var Store = global.DaziStore;
  var Engine = global.DaziEngine;

  var KB_ROWS = [
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
    ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
    ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
    ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', ';', "'", '"', '?', '!', ':', '\\', '(', ')', '-'],
    [' ']
  ];

  // 每段约 700 字（约 2KB，5~6 屏），长文分段载入，避免一次性渲染整篇卡死
  var CHUNK_SIZE = 700;

  var state = {
    article: null,
    chunks: [],
    chunkIndex: 0,
    cells: [],
    matcher: null,
    cellEls: [],
    letterEls: [],
    running: false,
    finished: false,
    startAt: 0,
    elapsedMs: 0,
    timer: null,
    keystrokes: 0,
    errors: 0,
    errorChars: {},
    totalNeed: 0,
    pageNeed: 0,
    doneCount: 0
  };

  function qs(name) {
    var m = new RegExp('[?&]' + name + '=([^&]*)').exec(location.search);
    return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : '';
  }

  function loadArticle() {
    var id = qs('id');
    if (id) {
      var a = UI.findArticle(id);
      if (a) return a;
    }
    if (qs('temp') === '1') {
      try {
        var raw = sessionStorage.getItem('dazi.temp');
        if (raw) {
          var t = JSON.parse(raw);
          return {
            id: '', title: t.title || '临时文本', category: t.category || '我的上传',
            source: '临时', text: t.text, chars: Store.countChars(t.text),
            lang: Store.detectLang(t.text), builtin: false, practices: 0
          };
        }
      } catch (e) { /* ignore */ }
    }
    var list = UI.allArticles();
    return list[0] || null;
  }

  // ---------- 渲染 ----------
  function render() {
    var grid = document.getElementById('prompt-grid');
    grid.innerHTML = '';
    state.cellEls = [];
    state.letterEls = [];

    var frag = document.createDocumentFragment();
    for (var i = 0; i < state.cells.length; i++) {
      var c = state.cells[i];
      if (c.kind === 'break') {
        var br = document.createElement('div');
        br.className = 'line-break';
        frag.appendChild(br);
        state.cellEls.push(null);
        state.letterEls.push(null);
        continue;
      }

      var el = document.createElement('span');
      el.className = 'pinyin-cell is-' + c.kind;
      if (c.kind === 'punct') el.classList.add('is-punct');

      var py = document.createElement('span');
      py.className = 'pinyin-text';
      var letters = [];
      for (var j = 0; j < c.disp.length; j++) {
        var ls = document.createElement('span');
        ls.className = 'pinyin-letter';
        ls.textContent = c.disp[j];
        py.appendChild(ls);
        letters.push(ls);
      }
      if (c.kind === 'space' && c.need) {
        var sp = document.createElement('span');
        sp.className = 'pinyin-letter';
        sp.textContent = '␣';
        py.appendChild(sp);
        letters.push(sp);
      }

      var hz = document.createElement('span');
      hz.className = 'hanzi-text';
      hz.textContent = c.kind === 'space' ? (c.need ? '␣' : ' ') : c.ch;

      el.appendChild(py);
      el.appendChild(hz);
      frag.appendChild(el);
      state.cellEls.push(el);
      state.letterEls.push(letters);
    }
    grid.appendChild(frag);
  }

  function paintCell(i) {
    var el = state.cellEls[i];
    if (!el) return;
    var c = state.cells[i];
    var letters = state.letterEls[i] || [];
    var isCurrent = (i === state.matcher.idx) && !state.matcher.done;
    var typed = isCurrent ? state.matcher.typed : '';

    el.classList.toggle('is-current', isCurrent);
    el.classList.toggle('is-correct', c.result === 'correct');
    el.classList.toggle('is-corrected', c.result === 'corrected');

    for (var j = 0; j < letters.length; j++) {
      var l = letters[j];
      l.classList.remove('is-correct', 'is-corrected', 'is-error', 'is-current');
      if (isCurrent) {
        if (j < typed.length) l.classList.add(state.matcher.cellError ? 'is-corrected' : 'is-correct');
        else if (j === typed.length) l.classList.add('is-current');
      } else if (c.result) {
        l.classList.add(c.result === 'corrected' ? 'is-corrected' : 'is-correct');
      }
    }
  }

  function paintAll() {
    for (var i = 0; i < state.cells.length; i++) paintCell(i);
  }

  // ---------- 自动翻页滚动 ----------
  var autoScroll = { raf: 0, target: 0 };
  var reduceMotion = false;
  try { reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  function stopAutoScroll() {
    if (autoScroll.raf) {
      cancelAnimationFrame(autoScroll.raf);
      autoScroll.raf = 0;
    }
  }

  function scrollWrapTo(wrap, target) {
    var max = Math.max(0, wrap.scrollHeight - wrap.clientHeight);
    target = Math.max(0, Math.min(max, target));
    if (reduceMotion) { wrap.scrollTop = target; return; }
    autoScroll.target = target;
    if (autoScroll.raf) return; // 已有缓动，只更新目标，避免连击重置
    var step = function () {
      var cur = wrap.scrollTop;
      var diff = autoScroll.target - cur;
      if (Math.abs(diff) < 0.6) {
        wrap.scrollTop = autoScroll.target;
        autoScroll.raf = 0;
        return;
      }
      wrap.scrollTop = cur + diff * 0.18;
      autoScroll.raf = requestAnimationFrame(step);
    };
    autoScroll.raf = requestAnimationFrame(step);
  }

  function scrollToCurrent() {
    var el = state.cellEls[state.matcher.idx];
    if (!el) return;
    var wrap = document.getElementById('prompt-wrap');
    var wr = wrap.getBoundingClientRect();
    var er = el.getBoundingClientRect();
    var viewH = wrap.clientHeight;
    if (!viewH) return;
    var lineH = el.offsetHeight || 56;
    var margin = Math.min(120, Math.max(48, lineH + 20)); // 底部安全区约一行高
    var below = er.bottom > wr.bottom - margin;           // 当前字压到底部安全区，往下翻
    var above = er.bottom < wr.top;                        // 当前字滚出视野上方，拉回来
    if (!below && !above) return;
    var contentTop = wrap.scrollTop + (er.top - wr.top) - wrap.clientTop;
    scrollWrapTo(wrap, contentTop - viewH * 0.3);          // 当前行落到视口上方约 1/3 处
  }

  // ---------- 键盘提示 ----------
  function renderKeyboard() {
    var host = document.getElementById('keyboard');
    if (!host) return;
    host.innerHTML = '';
    KB_ROWS.forEach(function (row) {
      var r = document.createElement('div');
      r.className = 'kb-row';
      row.forEach(function (k) {
        var key = document.createElement('span');
        key.className = 'kb-key' + (k === ' ' ? ' is-wide' : '');
        key.textContent = k === ' ' ? '空格' : k;
        key.setAttribute('data-key', k);
        r.appendChild(key);
      });
      host.appendChild(r);
    });
  }

  function highlightKey(next) {
    var keys = document.querySelectorAll('#keyboard .kb-key');
    for (var i = 0; i < keys.length; i++) {
      keys[i].classList.toggle('is-next', keys[i].getAttribute('data-key') === next);
    }
  }

  // ---------- HUD ----------
  function speed() {
    if (!state.elapsedMs) return 0;
    return state.doneCount / (state.elapsedMs / 60000);
  }

  function accuracy() {
    if (!state.keystrokes) return 100;
    return Math.max(0, (state.keystrokes - state.errors) / state.keystrokes * 100);
  }

  function paintHud() {
    var sec = Math.floor(state.elapsedMs / 1000);
    document.getElementById('hud-speed').textContent = speed().toFixed(0);
    document.getElementById('hud-acc').textContent = accuracy().toFixed(1);
    document.getElementById('hud-time').textContent =
      Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
    document.getElementById('hud-progress').textContent = state.doneCount + ' / ' + state.totalNeed;
    document.getElementById('hud-errors').textContent = state.errors;
    var pct = state.totalNeed ? Math.min(100, state.doneCount / state.totalNeed * 100) : 0;
    document.getElementById('progress-bar').style.width = pct.toFixed(2) + '%';
  }

  function tick() {
    if (!state.running) return;
    state.elapsedMs = performance.now() - state.startAt;
    paintHud();
  }

  function start() {
    if (state.running || state.finished) return;
    state.running = true;
    state.startAt = performance.now() - state.elapsedMs;
    state.timer = setInterval(tick, 200);
    document.getElementById('overlay').style.display = 'none';
    document.getElementById('prompt-wrap').classList.add('is-focused');
  }

  function pause() {
    if (!state.running) return;
    state.running = false;
    clearInterval(state.timer);
    document.getElementById('overlay').style.display = 'grid';
    document.getElementById('overlay-title').textContent = '已暂停';
    document.getElementById('overlay-tip').textContent = '点击或按任意键继续';
  }

  // ---------- 按键 ----------
  function onKeyDown(e) {
    if (document.querySelector('.modal.is-open')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Tab'].indexOf(e.key) !== -1) return;

    if (e.key === 'Escape') { pause(); return; }

    if (state.finished) return;

    if (e.isComposing || e.key === 'Process' || e.keyCode === 229) {
      UI.toast('检测到中文输入法，请切到英文输入状态');
      return;
    }

    if (e.key === 'Backspace') {
      e.preventDefault();
      if (state.matcher.backspace()) {
        paintCell(state.matcher.idx);
        highlightKey(state.matcher.nextKey());
      }
      return;
    }

    if (e.key.length !== 1) return;
    e.preventDefault();

    if (!state.running) start();

    var cell = state.matcher.current();
    if (!cell) return;
    var key = e.key;
    if (cell.kind === 'han') key = key.toLowerCase();

    state.keystrokes++;
    var before = state.matcher.idx;
    var res = state.matcher.key(key);

    if (res === 'err') {
      state.errors++;
      var ch = cell.ch;
      state.errorChars[ch] = (state.errorChars[ch] || 0) + 1;
      paintCell(before);
    } else {
      if (state.matcher.idx !== before || state.matcher.done) {
        // 刚完成一个字
        state.doneCount++;
        paintCell(before);
      }
      paintCell(state.matcher.idx);
      scrollToCurrent();
    }

    highlightKey(state.matcher.nextKey());
    paintHud();

    if (state.matcher.done) {
      if (state.chunkIndex < state.chunks.length - 1) {
        // 当前段打完：自动载入下一段，计时和统计不中断
        var next = state.chunkIndex + 1;
        loadChunk(next);
        UI.toast('已载入第 ' + (next + 1) + ' / ' + state.chunks.length + ' 段');
      } else {
        finish();
      }
    }
  }

  // ---------- 结算 ----------
  function finish() {
    state.running = false;
    state.finished = true;
    clearInterval(state.timer);
    state.elapsedMs = performance.now() - state.startAt;
    paintHud();

    var rec = {
      articleId: state.article.id || '',
      title: state.article.title,
      category: state.article.category || '',
      mode: 'pinyin',
      chars: state.doneCount,
      totalChars: state.doneCount,
      durationMs: Math.round(state.elapsedMs),
      speed: Math.round(speed() * 10) / 10,
      accuracy: Math.round(accuracy() * 10) / 10,
      keystrokes: state.keystrokes,
      errors: state.errors,
      errorChars: Object.keys(state.errorChars).map(function (ch) {
        return { ch: ch, count: state.errorChars[ch] };
      }).sort(function (a, b) { return b.count - a.count; }).slice(0, 20)
    };
    Store.addRecord(rec);
    Store.applyRecordToArticle(rec.articleId, rec);
    showResult(rec);
  }

  function showResult(rec) {
    document.getElementById('res-title').textContent = '练习完成 · ' + rec.title;
    document.getElementById('res-speed').textContent = rec.speed.toFixed(0);
    document.getElementById('res-acc').textContent = rec.accuracy.toFixed(1);
    document.getElementById('res-time').textContent = UI.formatDuration(rec.durationMs);
    document.getElementById('res-chars').textContent = rec.chars;
    document.getElementById('res-errors').textContent = rec.errors;

    var chips = document.getElementById('res-err-chips');
    chips.innerHTML = '';
    if (rec.errorChars.length) {
      rec.errorChars.slice(0, 12).forEach(function (item) {
        var s = document.createElement('span');
        s.className = 'err-chip';
        s.textContent = item.ch + ' ×' + item.count;
        chips.appendChild(s);
      });
      document.getElementById('res-err-box').style.display = 'block';
    } else {
      document.getElementById('res-err-box').style.display = 'none';
    }
    document.getElementById('result-modal').classList.add('is-open');
  }

  function updateMeta() {
    var a = state.article;
    var meta = (a.category || '未分类') + ' · ' + Store.countChars(a.text) + ' 字 · ' + Store.detectLang(a.text);
    if (state.chunks.length > 1) {
      meta += ' · 第 ' + (state.chunkIndex + 1) + ' / ' + state.chunks.length + ' 段';
    }
    document.getElementById('article-meta').textContent = meta;
  }

  // 载入第 index 段：只构建并渲染这一段，长文不再整篇生成 DOM
  function loadChunk(index) {
    stopAutoScroll();
    state.chunkIndex = index;
    state.cells = Engine.buildCells(state.chunks[index]);
    state.matcher = new Engine.Matcher(state.cells);
    state.pageNeed = state.cells.filter(function (c) { return c.need; }).length;
    render();
    paintAll();
    paintHud();
    highlightKey(state.matcher.nextKey());
    document.getElementById('prompt-wrap').scrollTop = 0;
    updateMeta();
  }

  function restart() {
    clearInterval(state.timer);
    stopAutoScroll();
    state.running = false;
    state.finished = false;
    state.startAt = 0;
    state.elapsedMs = 0;
    state.keystrokes = 0;
    state.errors = 0;
    state.errorChars = {};
    state.doneCount = 0;
    document.getElementById('result-modal').classList.remove('is-open');
    document.getElementById('overlay').style.display = 'grid';
    document.getElementById('overlay-title').textContent = '点击这里或按任意键开始';
    document.getElementById('overlay-tip').textContent = '按 Esc 暂停 · 汉字打拼音字母（不敲声调，ü 用 v）· 中文标点打对应英文标点';
    loadChunk(0);
  }

  // ---------- 初始化 ----------
  function init() {
    var article = loadArticle();
    if (!article || !article.text) {
      document.getElementById('prompt-grid').innerHTML = '<div class="empty">没有可练习的文本，先去<a href="upload.html" style="color:#ff8cc4">上传一篇</a>。</div>';
      document.getElementById('overlay').style.display = 'none';
      return;
    }
    state.article = article;
    document.title = article.title + ' · 打字练习';
    document.getElementById('article-title').textContent = article.title;

    state.chunks = Engine.splitChunks(article.text, CHUNK_SIZE);
    state.totalNeed = Engine.countNeedText(article.text);

    renderKeyboard();
    restart();

    document.addEventListener('keydown', onKeyDown);
    var wrap = document.getElementById('prompt-wrap');
    document.getElementById('overlay').addEventListener('click', start);
    // 用户手动滚动时立即停掉自动缓动，避免抢滚动条
    ['wheel', 'touchstart', 'mousedown'].forEach(function (evt) {
      wrap.addEventListener(evt, stopAutoScroll, { passive: true });
    });
    document.getElementById('btn-restart').addEventListener('click', restart);
    document.getElementById('btn-again').addEventListener('click', restart);
    document.getElementById('btn-pause').addEventListener('click', function () {
      if (state.running) pause(); else start();
    });
    document.getElementById('res-close').addEventListener('click', function () {
      document.getElementById('result-modal').classList.remove('is-open');
    });

    // 设置
    var s = Store.getSettings();
    var fontSel = document.getElementById('set-font');
    fontSel.value = s.fontSize;
    fontSel.addEventListener('change', function () {
      Store.setSetting('fontSize', fontSel.value);
      UI.applySettings();
    });
    var pyChk = document.getElementById('set-pinyin');
    pyChk.checked = s.showPinyin;
    pyChk.addEventListener('change', function () {
      Store.setSetting('showPinyin', pyChk.checked);
      UI.applySettings();
    });
    var kbChk = document.getElementById('set-keyboard');
    kbChk.checked = s.showKeyboard;
    var kbHost = document.getElementById('keyboard');
    kbHost.style.display = s.showKeyboard ? 'grid' : 'none';
    kbChk.addEventListener('change', function () {
      Store.setSetting('showKeyboard', kbChk.checked);
      kbHost.style.display = kbChk.checked ? 'grid' : 'none';
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
