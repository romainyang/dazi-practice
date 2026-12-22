/* 文件解析：txt / docx / pdf / 图片（OCR），全部在浏览器本地完成 */
(function (global) {
  'use strict';

  var OCR_LANGS = ['chi_sim', 'eng'];
  var ocrWorker = null;

  // ---------- 按需加载解析库（避免首屏下载几 MB） ----------
  var LIB_MAP = {
    mammoth: 'vendor/mammoth.browser.min.js',
    pdfjsLib: 'vendor/pdf.min.js',
    Tesseract: 'vendor/tesseract/tesseract.min.js'
  };
  var libPromises = {};

  function ensureLib(globalName) {
    if (global[globalName]) return Promise.resolve(global[globalName]);
    if (libPromises[globalName]) return libPromises[globalName];
    libPromises[globalName] = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = LIB_MAP[globalName];
      s.onload = function () {
        if (global[globalName]) resolve(global[globalName]);
        else reject(new Error(globalName + ' 加载后未就绪'));
      };
      s.onerror = function () { reject(new Error('组件加载失败：' + LIB_MAP[globalName])); };
      document.head.appendChild(s);
    });
    return libPromises[globalName];
  }

  function setStatus(text, kind) {
    var el = document.getElementById('status');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'parse-status' + (kind ? ' is-' + kind : '');
  }

  function setProgress(p) {
    var bar = document.getElementById('load-bar');
    var fill = document.getElementById('load-fill');
    if (!bar || !fill) return;
    if (p === null) { bar.classList.remove('is-on'); fill.style.width = '0%'; return; }
    bar.classList.add('is-on');
    fill.style.width = Math.max(0, Math.min(100, p * 100)).toFixed(1) + '%';
  }

  function readArrayBuffer(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(fr.result); };
      fr.onerror = function () { reject(new Error('读取文件失败')); };
      fr.readAsArrayBuffer(file);
    });
  }

  // ---------- TXT ----------
  function parseTxt(buf) {
    var u8 = new Uint8Array(buf);
    // UTF-8 BOM
    if (u8.length >= 3 && u8[0] === 0xef && u8[1] === 0xbb && u8[2] === 0xbf) {
      return new TextDecoder('utf-8').decode(u8.subarray(3));
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(u8);
    } catch (e) {
      try { return new TextDecoder('gbk').decode(u8); } catch (e2) {
        return new TextDecoder('utf-8').decode(u8);
      }
    }
  }

  // ---------- DOCX ----------
  async function parseDocx(buf) {
    var mammoth = await ensureLib('mammoth');
    var res = await mammoth.extractRawText({ arrayBuffer: buf });
    return (res.value || '').replace(/\n{3,}/g, '\n\n').trim();
  }

  // ---------- PDF ----------
  async function parsePdf(buf, onProgress) {
    var pdfjs = await ensureLib('pdfjsLib');
    pdfjs.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';

    var pdf = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
    var pages = [];
    var total = pdf.numPages;

    for (var p = 1; p <= total; p++) {
      var page = await pdf.getPage(p);
      var tc = await page.getTextContent();
      var lines = [];
      var line = '';
      var lastY = null;
      for (var i = 0; i < tc.items.length; i++) {
        var it = tc.items[i];
        if (typeof it.str !== 'string') continue;
        var y = it.transform ? it.transform[5] : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
          lines.push(line); line = '';
        }
        line += it.str;
        if (it.hasEOL) { lines.push(line); line = ''; }
        lastY = y;
      }
      if (line) lines.push(line);
      pages.push(lines.join('\n'));
      if (onProgress) onProgress(p / total * 0.5);
    }

    var text = pages.join('\n\n').replace(/[ \t]{2,}/g, ' ').trim();
    if (text.replace(/\s+/g, '').length >= 10) return text;

    // 扫描版 PDF：没有文字层，改走 OCR
    setStatus('这份 PDF 没有文字层，正在逐页识别…');
    var out = [];
    for (var q = 1; q <= total; q++) {
      var pg = await pdf.getPage(q);
      var base = pg.getViewport({ scale: 1 });
      var scale = Math.max(1, Math.min(4, 2700 / base.width));
      var viewport = pg.getViewport({ scale: scale });
      var canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await pg.render({ canvasContext: ctx, viewport: viewport }).promise;
      var t = await ocrImage(canvas, function (r) {
        if (onProgress) onProgress(0.5 + ((q - 1) + r) / total * 0.5);
      });
      out.push(t);
    }
    return out.join('\n\n').trim();
  }

  // ---------- 图片 OCR ----------
  async function getWorker(onProgress) {
    if (ocrWorker) return ocrWorker;
    var Tesseract = await ensureLib('Tesseract');
    setStatus('正在加载识别引擎与语言包（首次约 5MB）…');
    ocrWorker = await Tesseract.createWorker(OCR_LANGS, 1, {
      workerPath: 'vendor/tesseract/worker.min.js',
      corePath: 'vendor/tesseract/core',
      langPath: 'vendor/tesseract/lang-data',
      logger: function (m) {
        if (m && typeof m.progress === 'number') {
          setProgress(m.progress);
          if (onProgress) onProgress(m.progress);
        }
      }
    });
    return ocrWorker;
  }

  /** 预处理：放大到约 2700px 宽 + 灰度（实测比加对比度识别更准） */
  function preprocess(source) {
    var w = source.naturalWidth || source.width;
    var h = source.naturalHeight || source.height;
    if (!w || !h) return source;
    var scale = Math.max(1, Math.min(3, 2700 / w));
    var canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    try {
      var img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      var d = img.data;
      for (var i = 0; i < d.length; i += 4) {
        var g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        d[i] = d[i + 1] = d[i + 2] = g;
      }
      ctx.putImageData(img, 0, 0);
    } catch (e) { /* 跨域图片无法处理像素，直接返回 */ }
    return canvas;
  }

  function loadImageFromBlob(blob) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('图片解码失败')); };
      img.src = url;
    });
  }

  async function ocrImage(source, onProgress) {
    var worker = await getWorker(onProgress);
    var input = source;
    if (source instanceof HTMLImageElement) input = preprocess(source);
    var res = await worker.recognize(input);
    return cleanOcr((res && res.data && res.data.text ? res.data.text : ''));
  }

  /** 识别结果清理：去掉汉字之间被误插入的空格，压缩空行 */
  function cleanOcr(text) {
    return String(text || '')
      .replace(/\r\n?/g, '\n')
      .replace(/([\u4e00-\u9fa5])[ \t]+(?=[\u4e00-\u9fa5])/g, '$1')
      .replace(/([\u4e00-\u9fa5])[ \t]+(?=[\u3000-\u303f\uff00-\uffef])/g, '$1')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  async function parseImage(file, onProgress) {
    var img = await loadImageFromBlob(file);
    return ocrImage(img, onProgress);
  }

  // ---------- 统一入口 ----------
  async function parseFile(file, onProgress) {
    var name = (file.name || '').toLowerCase();
    var ext = name.slice(name.lastIndexOf('.') + 1);
    var buf = await readArrayBuffer(file);

    if (['txt', 'md', 'csv', 'log'].indexOf(ext) !== -1) return parseTxt(buf);
    if (ext === 'docx') return parseDocx(buf);
    if (ext === 'doc') throw new Error('暂不支持老版 .doc，请先另存为 .docx');
    if (ext === 'pdf') return parsePdf(buf, onProgress);
    if (['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif'].indexOf(ext) !== -1) return parseImage(file, onProgress);

    if (file.type === 'application/pdf') return parsePdf(buf, onProgress);
    if (file.type && file.type.indexOf('image/') === 0) return parseImage(file, onProgress);
    if (file.type === 'text/plain') return parseTxt(buf);
    throw new Error('不支持的文件类型：' + (file.name || '未知'));
  }

  global.DaziParse = {
    parseFile: parseFile,
    parseTxt: parseTxt,
    parseDocx: parseDocx,
    parsePdf: parsePdf,
    parseImage: parseImage,
    setStatus: setStatus,
    setProgress: setProgress
  };
})(window);
