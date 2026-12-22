/* 上传页：粘贴/文件 → 预览 → 保存或直接练 */
(function (global) {
  'use strict';

  var UI = global.DaziUI;
  var Store = global.DaziStore;
  var Parse = global.DaziParse;

  function $(id) { return document.getElementById(id); }

  function currentText() { return $('final').value; }

  function refreshCount() {
    var n = Store.countChars(currentText());
    $('char-count').textContent = n + ' 字';
  }

  function appendText(text, name) {
    if (!text) return;
    var final = $('final');
    var prev = final.value.trim();
    final.value = prev ? (prev + '\n\n' + text) : text;
    if (!$('title').value.trim() && name) {
      $('title').value = name.replace(/\.[^.]+$/, '').slice(0, 80);
    }
    refreshCount();
  }

  async function handleFiles(files) {
    var list = Array.prototype.slice.call(files || []);
    if (!list.length) return;
    Parse.setProgress(0);
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      Parse.setStatus('正在处理：' + f.name + '（' + (i + 1) + '/' + list.length + '）');
      try {
        var text = await Parse.parseFile(f, function (p) { Parse.setProgress(p); });
        if (!text || !text.trim()) {
          Parse.setStatus(f.name + '：没识别出文字', 'error');
        } else {
          appendText(text, f.name);
          Parse.setStatus(f.name + '：已提取 ' + Store.countChars(text) + ' 字', 'ok');
        }
      } catch (err) {
        console.error(err);
        Parse.setStatus(f.name + '：' + (err && err.message ? err.message : '解析失败'), 'error');
      }
    }
    Parse.setProgress(null);
  }

  function ensureText() {
    var text = currentText().trim();
    if (!text) {
      UI.toast('内容是空的，先粘贴或上传文本');
      $('final').focus();
      return null;
    }
    return text;
  }

  function init() {
    var dz = $('dropzone');
    var fileInput = $('file');

    $('paste').addEventListener('input', function () {
      $('final').value = $('paste').value;
      refreshCount();
    });
    $('final').addEventListener('input', refreshCount);

    dz.addEventListener('click', function () { fileInput.click(); });
    dz.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
    });
    fileInput.addEventListener('change', function () {
      handleFiles(fileInput.files);
      fileInput.value = '';
    });

    ['dragenter', 'dragover'].forEach(function (ev) {
      dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add('is-drag'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove('is-drag'); });
    });
    dz.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files) handleFiles(e.dataTransfer.files);
    });

    // 整个页面也接受拖放
    global.addEventListener('dragover', function (e) { e.preventDefault(); });
    global.addEventListener('drop', function (e) {
      e.preventDefault();
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
    });

    $('btn-save').addEventListener('click', function () {
      var text = ensureText();
      if (!text) return;
      var a = Store.addArticle({
        title: $('title').value.trim() || '未命名文本',
        category: $('category').value.trim() || '我的上传',
        source: '本地上传',
        text: text
      });
      UI.toast('已保存到文章库');
      location.href = 'practice.html?id=' + encodeURIComponent(a.id);
    });

    $('btn-save-practice').addEventListener('click', function () {
      var text = ensureText();
      if (!text) return;
      var a = Store.addArticle({
        title: $('title').value.trim() || '未命名文本',
        category: $('category').value.trim() || '我的上传',
        source: '本地上传',
        text: text
      });
      location.href = 'practice.html?id=' + encodeURIComponent(a.id);
    });

    $('btn-temp').addEventListener('click', function () {
      var text = ensureText();
      if (!text) return;
      sessionStorage.setItem('dazi.temp', JSON.stringify({
        title: $('title').value.trim() || '临时文本',
        category: $('category').value.trim() || '临时',
        text: text
      }));
      location.href = 'practice.html?temp=1';
    });

    $('btn-clear').addEventListener('click', function () {
      $('paste').value = '';
      $('final').value = '';
      $('title').value = '';
      Parse.setStatus('');
      Parse.setProgress(null);
      refreshCount();
    });

    refreshCount();
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
