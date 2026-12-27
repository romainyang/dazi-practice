/* 打字引擎：文本 → 单元格（汉字带拼音 / 英文 / 标点），并负责按键判定 */
(function (global) {
  'use strict';

  // 带调字母 → 输入字母（ü 系列按 v 输入）
  var TONE_MAP = {
    'ā': 'a', 'á': 'a', 'ǎ': 'a', 'à': 'a',
    'ē': 'e', 'é': 'e', 'ě': 'e', 'è': 'e', 'ê': 'e',
    'ī': 'i', 'í': 'i', 'ǐ': 'i', 'ì': 'i',
    'ō': 'o', 'ó': 'o', 'ǒ': 'o', 'ò': 'o',
    'ū': 'u', 'ú': 'u', 'ǔ': 'u', 'ù': 'u',
    'ǖ': 'v', 'ǘ': 'v', 'ǚ': 'v', 'ǜ': 'v', 'ü': 'v',
    'ń': 'n', 'ň': 'n', 'ǹ': 'n', 'ḿ': 'm'
  };

  // 中文标点 → 键盘上的英文标点
  var PUNCT_MAP = {
    '，': ',', '。': '.', '！': '!', '？': '?', '：': ':', '；': ';',
    '、': '\\', '“': '"', '”': '"', '‘': "'", '’': "'",
    '（': '(', '）': ')', '《': '<', '》': '>', '〈': '<', '〉': '>',
    '—': '-', '…': '.', '～': '~', '·': '`',
    '「': '[', '」': ']', '【': '[', '】': ']',
    '％': '%', '＋': '+', '－': '-', '＝': '=', '／': '/', '　': ' '
  };

  function stripTone(str) {
    var out = '';
    var chars = Array.from(str);
    for (var i = 0; i < chars.length; i++) {
      var c = chars[i];
      if (TONE_MAP[c]) { out += TONE_MAP[c]; continue; }
      // 兜底：去掉组合音标
      var base = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      if (base === 'ü') base = 'v';
      out += base;
    }
    return out;
  }

  function toHalfWidth(ch) {
    var code = ch.charCodeAt(0);
    if (code >= 0xff01 && code <= 0xff5e) return String.fromCharCode(code - 0xfee0);
    return ch;
  }

  function isAsciiAlnum(ch) { return /^[A-Za-z0-9]$/.test(ch); }

  /**
   * 把文本切成单元格数组。
   * cell: { kind, ch, disp[], targets[], need, pinyin }
   *  kind: 'han' | 'ascii' | 'punct' | 'space' | 'break' | 'skip'
   */
  function normalizeText(text) {
    return String(text || '')
      .replace(/\r\n?/g, '\n')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  /**
   * 长文本分段：按段落/句末/逗号边界切，每段约 size 个字（约 2KB），
   * 避免整篇一次生成拼音和 DOM 把页面卡死。返回字符串数组。
   */
  function splitChunks(text, size) {
    var clean = normalizeText(text);
    size = size || 700;
    var chars = Array.from(clean);
    var total = chars.length;
    if (!total) return [];
    if (total <= Math.round(size * 1.4)) return [clean];

    var chunks = [];
    var start = 0;
    while (start < total) {
      var end = Math.min(total, start + size);
      if (end < total) {
        var minEnd = start + Math.floor(size * 0.5);
        var cut = -1, i;
        for (i = end - 1; i >= minEnd; i--) {
          if (chars[i] === '\n') { cut = i + 1; break; }
        }
        if (cut < 0) {
          for (i = end - 1; i >= minEnd; i--) {
            if ('。！？!?；;…'.indexOf(chars[i]) !== -1) { cut = i + 1; break; }
          }
        }
        if (cut < 0) {
          for (i = end - 1; i >= minEnd; i--) {
            if ('，,、：:'.indexOf(chars[i]) !== -1) { cut = i + 1; break; }
          }
        }
        if (cut < 0) cut = end;
        end = cut;
      }
      var piece = chars.slice(start, end).join('').trim();
      if (piece) chunks.push(piece);
      start = end;
    }
    return chunks;
  }

  var HAN_RE = /[\u3005\u3007\u4e00-\u9fff]/;

  /** 快速统计需要输入的字符数（不生成拼音，用于长文进度显示） */
  function countNeedText(text) {
    var chars = Array.from(normalizeText(text));
    var n = 0;
    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      if (ch === '\n') continue;
      if (/\s/.test(ch)) {
        var p = i - 1; while (p >= 0 && /\s/.test(chars[p])) p--;
        var q = i + 1; while (q < chars.length && /\s/.test(chars[q])) q++;
        if (p >= 0 && q < chars.length && isAsciiAlnum(chars[p]) && isAsciiAlnum(chars[q])) n++;
        continue;
      }
      if (HAN_RE.test(ch)) { n++; continue; }
      var half = toHalfWidth(ch);
      if (/^[\x21-\x7e]$/.test(half)) { n++; continue; }
      if (PUNCT_MAP[ch]) { n++; continue; }
    }
    return n;
  }

  function buildCells(text) {
    var clean = normalizeText(text);

    var chars = Array.from(clean);
    var pyAll = [];
    var hasPinyin = global.pinyinPro && typeof global.pinyinPro.pinyin === 'function';
    if (hasPinyin) {
      try { pyAll = global.pinyinPro.pinyin(clean, { type: 'all' }) || []; } catch (e) { pyAll = []; }
    }

    var cells = [];
    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      var info = pyAll[i];

      if (ch === '\n') { cells.push({ kind: 'break', ch: '\n', disp: [], targets: [], need: false }); continue; }

      if (/^\s$/.test(ch)) { cells.push({ kind: 'space', ch: ' ', disp: [], targets: [' '], need: false }); continue; }

      if (info && info.isZh && info.pinyin) {
        var disp = Array.from(info.pinyin);
        var primary = stripTone(info.pinyin);
        var targets = [primary];
        var poly = info.polyphonic || [];
        for (var p = 0; p < poly.length; p++) {
          var alt = stripTone(poly[p]);
          if (alt && targets.indexOf(alt) === -1) targets.push(alt);
        }
        cells.push({ kind: 'han', ch: ch, disp: disp, targets: targets, need: true, pinyin: info.pinyin });
        continue;
      }

      var half = toHalfWidth(ch);
      if (isAsciiAlnum(half) || /^[\x21-\x7e]$/.test(half)) {
        var kind = isAsciiAlnum(half) ? 'ascii' : 'punct';
        cells.push({
          kind: kind,
          ch: ch,
          disp: kind === 'punct' ? [half] : [],
          targets: [half],
          need: true
        });
        continue;
      }

      if (PUNCT_MAP[ch]) {
        var key = PUNCT_MAP[ch];
        cells.push({ kind: 'punct', ch: ch, disp: [key], targets: [key], need: true });
        continue;
      }

      // emoji、全角空格等无法键入的字符：保留显示但自动跳过
      cells.push({ kind: 'skip', ch: ch, disp: [], targets: [], need: false });
    }

    // 空格规则：只有英文单词之间才需要按空格
    for (var s = 0; s < cells.length; s++) {
      if (cells[s].kind !== 'space') continue;
      var prev = null, next = null;
      for (var a = s - 1; a >= 0; a--) { if (cells[a].kind !== 'space') { prev = cells[a]; break; } }
      for (var b = s + 1; b < cells.length; b++) { if (cells[b].kind !== 'space') { next = cells[b]; break; } }
      var need = !!(prev && next && prev.kind === 'ascii' && next.kind === 'ascii' &&
        isAsciiAlnum(prev.ch) && isAsciiAlnum(next.ch));
      cells[s].need = need;
    }

    return cells;
  }

  /** 判定器：维护当前单元格与已输入前缀 */
  function Matcher(cells) {
    this.cells = cells;
    this.reset();
  }

  Matcher.prototype.reset = function () {
    for (var i = 0; i < this.cells.length; i++) {
      this.cells[i].result = null;
      this.cells[i].typedLen = 0;
    }
    this.idx = 0;
    this.typed = '';
    this.cellError = false;
    this.done = false;
    this._skipAuto();
  };

  Matcher.prototype._skipAuto = function () {
    while (this.idx < this.cells.length && !this.cells[this.idx].need) this.idx++;
    if (this.idx >= this.cells.length) this.done = true;
  };

  Matcher.prototype.current = function () { return this.done ? null : this.cells[this.idx]; };

  /** 下一个应按的键（用于键盘提示） */
  Matcher.prototype.nextKey = function () {
    var c = this.current();
    if (!c) return '';
    var t = this.typed;
    for (var i = 0; i < c.targets.length; i++) {
      var cand = c.targets[i];
      if (cand.length > t.length && cand.indexOf(t) === 0) return cand.charAt(t.length);
    }
    return c.targets[0] ? c.targets[0].charAt(0) : '';
  };

  /** 返回 'ok' | 'err' | 'done' */
  Matcher.prototype.key = function (key) {
    if (this.done) return 'done';
    var cell = this.cells[this.idx];
    var t = this.typed + key;
    var cands = cell.targets;
    var extendsMore = false, exact = false;
    for (var i = 0; i < cands.length; i++) {
      if (cands[i].indexOf(t) === 0) {
        if (cands[i].length === t.length) exact = true; else extendsMore = true;
      }
    }

    if (exact && (!extendsMore || t === cands[0])) {
      this.typed = t;
      this._complete();
      return 'ok';
    }
    if (extendsMore) { this.typed = t; return 'ok'; }

    // 当前已输入部分本身就是完整读音 → 先收尾，再把这一键交给下一个字
    if (cands.indexOf(this.typed) !== -1) {
      this._complete();
      return this.key(key);
    }

    this.cellError = true;
    return 'err';
  };

  Matcher.prototype.backspace = function () {
    if (this.done || !this.typed) return false;
    this.typed = this.typed.slice(0, -1);
    return true;
  };

  Matcher.prototype._complete = function () {
    var cell = this.cells[this.idx];
    cell.result = this.cellError ? 'corrected' : 'correct';
    cell.typedLen = this.typed.length;
    this.typed = '';
    this.cellError = false;
    this.idx++;
    this._skipAuto();
  };

  global.DaziEngine = {
    buildCells: buildCells,
    splitChunks: splitChunks,
    countNeedText: countNeedText,
    normalizeText: normalizeText,
    Matcher: Matcher,
    stripTone: stripTone,
    PUNCT_MAP: PUNCT_MAP,
    TONE_MAP: TONE_MAP
  };
})(typeof window !== 'undefined' ? window : globalThis);
