/* 统计页：总览、趋势图、易错字、历史记录、导入导出 */
(function (global) {
  'use strict';

  var UI = global.DaziUI;
  var Store = global.DaziStore;
  var PAGE = 15;
  var page = 1;

  function $(id) { return document.getElementById(id); }

  function recordsAsc() {
    return Store.getRecords().slice().sort(function (a, b) {
      return new Date(a.createdAt) - new Date(b.createdAt);
    });
  }

  function dayKey(iso) {
    var d = new Date(iso);
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function streakDays(recs) {
    if (!recs.length) return 0;
    var set = {};
    recs.forEach(function (r) { set[dayKey(r.createdAt)] = true; });
    var d = new Date();
    if (!set[dayKey(d.toISOString())]) d.setDate(d.getDate() - 1);
    var n = 0;
    while (set[dayKey(d.toISOString())] && n < 3650) {
      n++;
      d.setDate(d.getDate() - 1);
    }
    return n;
  }

  // ---------- 总览 ----------
  function renderCards(recs) {
    var total = recs.length;
    var chars = 0, ms = 0, speedSum = 0, best = 0, accSum = 0;
    recs.forEach(function (r) {
      chars += r.chars || 0;
      ms += r.durationMs || 0;
      speedSum += r.speed || 0;
      accSum += r.accuracy || 0;
      if ((r.speed || 0) > best) best = r.speed;
    });
    var avgSpeed = total ? speedSum / total : 0;
    var avgAcc = total ? accSum / total : 0;

    var items = [
      ['练习次数', total, '次'],
      ['累计字数', chars, '字'],
      ['累计时长', total ? UI.formatDuration(ms) : '—', ''],
      ['平均速度', avgSpeed.toFixed(0), '字/分'],
      ['最高速度', best.toFixed(0), '字/分'],
      ['平均准确率', avgAcc.toFixed(1), '%'],
      ['连续练习', streakDays(recs), '天']
    ];
    $('cards').innerHTML = items.map(function (it) {
      return '<div class="stat-card"><span>' + it[0] + '</span><b>' + it[1] + '</b><small>' + it[2] + '</small></div>';
    }).join('');
  }

  // ---------- 折线图 ----------
  function lineChart(host, values, labels, color) {
    if (!values.length) {
      host.innerHTML = '<div class="empty">还没有练习记录</div>';
      return;
    }
    var W = 640, H = 220, padL = 42, padR = 14, padT = 16, padB = 28;
    var max = Math.max.apply(null, values);
    var min = Math.min.apply(null, values);
    var lo = Math.max(0, Math.floor(min * 0.85));
    var hi = Math.ceil(max * 1.08) || 10;
    if (hi - lo < 4) hi = lo + 4;

    function x(i) { return padL + (values.length === 1 ? (W - padL - padR) / 2 : i / (values.length - 1) * (W - padL - padR)); }
    function y(v) { return padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB); }

    var pts = values.map(function (v, i) { return x(i).toFixed(1) + ',' + y(v).toFixed(1); });
    var area = 'M' + x(0).toFixed(1) + ',' + (H - padB) + ' L' + pts.join(' L') + ' L' + x(values.length - 1).toFixed(1) + ',' + (H - padB) + ' Z';

    var grid = '';
    for (var g = 0; g <= 4; g++) {
      var val = lo + (hi - lo) * g / 4;
      var gy = y(val).toFixed(1);
      grid += '<line x1="' + padL + '" y1="' + gy + '" x2="' + (W - padR) + '" y2="' + gy + '" stroke="rgba(151,164,186,.14)" />' +
        '<text x="' + (padL - 8) + '" y="' + (parseFloat(gy) + 4) + '" font-size="11" fill="#8994a7" text-anchor="end">' + val.toFixed(0) + '</text>';
    }

    var dots = values.map(function (v, i) {
      return '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(v).toFixed(1) + '" r="3" fill="' + color + '"><title>' +
        (labels[i] || '') + ' ' + v + '</title></circle>';
    }).join('');

    var first = labels[0] || '';
    var last = labels[labels.length - 1] || '';

    host.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="速度趋势">' +
      '<defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="' + color + '" stop-opacity=".35"/>' +
      '<stop offset="100%" stop-color="' + color + '" stop-opacity="0"/></linearGradient></defs>' +
      grid +
      '<path d="' + area + '" fill="url(#lg)"/>' +
      '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + color + '" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>' +
      dots +
      '<text x="' + padL + '" y="' + (H - 8) + '" font-size="11" fill="#8994a7">' + first + '</text>' +
      '<text x="' + (W - padR) + '" y="' + (H - 8) + '" font-size="11" fill="#8994a7" text-anchor="end">' + last + '</text>' +
      '</svg>';
  }

  // ---------- 柱状图 ----------
  function barChart(host, items) {
    var W = 460, H = 220, padL = 38, padR = 10, padT = 16, padB = 30;
    var max = Math.max.apply(null, items.map(function (d) { return d.value; })) || 10;
    var hi = Math.ceil(max * 1.1) || 10;
    var bw = (W - padL - padR) / items.length;

    var grid = '';
    for (var g = 0; g <= 4; g++) {
      var val = hi * g / 4;
      var gy = padT + (1 - g / 4) * (H - padT - padB);
      grid += '<line x1="' + padL + '" y1="' + gy.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + gy.toFixed(1) + '" stroke="rgba(151,164,186,.14)"/>' +
        '<text x="' + (padL - 6) + '" y="' + (gy + 4).toFixed(1) + '" font-size="11" fill="#8994a7" text-anchor="end">' + val.toFixed(0) + '</text>';
    }

    var bars = items.map(function (d, i) {
      var h = (d.value / hi) * (H - padT - padB);
      var bx = padL + i * bw + bw * 0.18;
      var by = H - padB - h;
      return '<rect x="' + bx.toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + (bw * 0.64).toFixed(1) + '" height="' + Math.max(0, h).toFixed(1) + '" rx="4" fill="url(#bg)"><title>' + d.label + '：' + d.value + ' 字</title></rect>' +
        (i % 2 === 0 ? '<text x="' + (bx + bw * 0.32).toFixed(1) + '" y="' + (H - 10) + '" font-size="10" fill="#8994a7" text-anchor="middle">' + d.short + '</text>' : '');
    }).join('');

    host.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="每日练习量">' +
      '<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#ff7bb8"/><stop offset="100%" stop-color="#ff4fa3"/></linearGradient></defs>' +
      grid + bars + '</svg>';
  }

  function renderCharts(recs) {
    var last = recs.slice(-30);
    lineChart($('chart-speed'),
      last.map(function (r) { return r.speed || 0; }),
      last.map(function (r) { return UI.formatDate(r.createdAt); }),
      '#ff4fa3');

    var byDay = {};
    recs.forEach(function (r) {
      var k = dayKey(r.createdAt);
      byDay[k] = (byDay[k] || 0) + (r.chars || 0);
    });
    var items = [];
    for (var i = 13; i >= 0; i--) {
      var d = new Date();
      d.setDate(d.getDate() - i);
      var k = dayKey(d.toISOString());
      items.push({
        label: k,
        short: (d.getMonth() + 1) + '/' + d.getDate(),
        value: byDay[k] || 0
      });
    }
    barChart($('chart-daily'), items);
  }

  // ---------- 易错字 ----------
  function renderErrors(recs) {
    var map = {};
    recs.forEach(function (r) {
      (r.errorChars || []).forEach(function (e) {
        map[e.ch] = (map[e.ch] || 0) + (e.count || 0);
      });
    });
    var list = Object.keys(map).map(function (ch) { return { ch: ch, count: map[ch] }; })
      .sort(function (a, b) { return b.count - a.count; }).slice(0, 15);
    var host = $('err-rank');
    if (!list.length) {
      host.innerHTML = '<div class="empty">还没有错误记录</div>';
      return;
    }
    var max = list[0].count;
    host.innerHTML = list.map(function (it) {
      return '<div class="err-rank-row"><b>' + UI.escapeHtml(it.ch) + '</b>' +
        '<div class="err-rank-bar"><i style="width:' + (it.count / max * 100).toFixed(1) + '%"></i></div>' +
        '<span class="muted">' + it.count + ' 次</span></div>';
    }).join('');
  }

  // ---------- 历史记录 ----------
  function renderTable(recs) {
    var desc = recs.slice().reverse();
    var pages = Math.max(1, Math.ceil(desc.length / PAGE));
    if (page > pages) page = pages;
    var slice = desc.slice((page - 1) * PAGE, page * PAGE);

    $('rec-count').textContent = '共 ' + desc.length + ' 条';
    var body = $('rec-body');
    if (!slice.length) {
      body.innerHTML = '<tr><td colspan="8"><div class="empty">还没有练习记录，去<a href="practice.html" style="color:#ff8cc4">练一篇</a>。</div></td></tr>';
    } else {
      body.innerHTML = slice.map(function (r) {
        return '<tr>' +
          '<td>' + UI.formatDate(r.createdAt) + '</td>' +
          '<td>' + UI.escapeHtml(r.title || '—') + '</td>' +
          '<td class="num">' + (r.speed || 0).toFixed(0) + ' 字/分</td>' +
          '<td class="num">' + (r.accuracy || 0).toFixed(1) + '%</td>' +
          '<td class="num">' + (r.chars || 0) + '</td>' +
          '<td class="num">' + UI.formatDuration(r.durationMs) + '</td>' +
          '<td class="num">' + (r.errors || 0) + '</td>' +
          '<td><button class="btn btn-sm btn-danger" data-del="' + r.id + '" type="button">删除</button></td>' +
          '</tr>';
      }).join('');
    }

    $('rec-pager').innerHTML = pages <= 1 ? '' :
      '<button class="btn btn-sm" data-page="' + (page - 1) + '"' + (page <= 1 ? ' disabled' : '') + '>上一页</button>' +
      '<span>第 ' + page + ' / ' + pages + ' 页</span>' +
      '<button class="btn btn-sm" data-page="' + (page + 1) + '"' + (page >= pages ? ' disabled' : '') + '>下一页</button>';
  }

  function renderAll() {
    var recs = recordsAsc();
    renderCards(recs);
    renderCharts(recs);
    renderErrors(recs);
    renderTable(recs);
  }

  function download(name, text) {
    var blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function init() {
    renderAll();

    $('btn-export').addEventListener('click', function () {
      var data = Store.exportAll();
      download('dazi-backup-' + dayKey(new Date().toISOString()) + '.json', JSON.stringify(data, null, 2));
      UI.toast('已导出备份文件');
    });

    $('file-import').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        try {
          Store.importAll(JSON.parse(fr.result));
          UI.toast('导入成功');
          renderAll();
        } catch (err) {
          UI.toast('导入失败：' + (err.message || '文件格式不对'));
        }
      };
      fr.readAsText(f);
      e.target.value = '';
    });

    $('btn-clear').addEventListener('click', function () {
      if (!confirm('清空全部练习记录？此操作不可撤销（建议先导出备份）。')) return;
      Store.clearRecords();
      page = 1;
      renderAll();
      UI.toast('已清空');
    });

    $('rec-body').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-del]');
      if (!btn) return;
      Store.removeRecord(btn.getAttribute('data-del'));
      renderAll();
    });

    $('rec-pager').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-page]');
      if (!btn || btn.disabled) return;
      page = parseInt(btn.getAttribute('data-page'), 10) || 1;
      renderTable(recordsAsc());
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
