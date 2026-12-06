/* 시퀀스 회로 실습 — 화면 그리기와 조작.
   계산은 window.BTSeq(sequence-engine.js), 문장·자료는 window.BTSeqData(sequence-data.js), 기록은 window.BTTrack(tracker.js).
   설계 정본: docs/sequence-circuit-spec.md */
(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var ERR_TEXT = '자료를 불러오지 못했습니다. 새로 고침 해 주세요.';
  var NO_WHO_TEXT = '학습자를 고르면 기록이 남습니다.';
  var noWhoShown = {};
  var passed = {};            // 기록 장치에서 읽은 통과 표시: { 'seq:basic#m1': true, ... }
  var passedFor = null;
  var passedListeners = [];

  // sequence-build.js 가 부를 때 읽어 가는 것들(함수 선언은 끌어올려지므로 맨 위에서 내놓는다)
  window.BTSeqUI = {
    el: el, h: h, keys: keys, parseC: parseC, partSym: partSym, drawLadder: drawLadder, pairFeed: pairFeed,
    LivePanel: LivePanel, makeJudge: makeJudge, record: record, who: who,
    isPassed: function (key) { return !!passed[key]; },
    // 듣는 함수를 빼는 함수를 돌려준다(화면을 다시 그릴 때 옛 함수가 쌓이지 않게)
    onPassed: function (fn) {
      passedListeners.push(fn);
      return function () { var i = passedListeners.indexOf(fn); if (i >= 0) passedListeners.splice(i, 1); };
    }
  };

  // ───────── 작은 도구 ─────────
  function el(tag, attrs, parent, text) {
    var n = document.createElementNS(NS, tag);
    if (attrs) for (var k in attrs) if (Object.prototype.hasOwnProperty.call(attrs, k)) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  }
  function h(tag, cls, parent, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  }
  function keys(o) { return o ? Object.keys(o) : []; }
  function parseC(c) {
    if (!c) return null;
    var i = c.lastIndexOf(':');
    return { dev: c.slice(0, i), k: c.slice(i + 1) };
  }
  function fmt1(n) { return (Math.round(n * 10) / 10).toFixed(1); }
  // 전기가 흐르는 길 한 토막: 흐르는 쪽(처음 → 끝)으로 움직이는 점선. 움직임을 줄인 화면에서는 가운데 화살표
  // (그리기 판 sequence-draw.js 의 drawFlowLine 과 같은 모양 · 같은 CSS)
  function flowLine(g, x1, y1, x2, y2) {
    var a = { x1: x1, y1: y1, x2: x2, y2: y2 };
    a['class'] = 'sq-flow-under'; el('line', a, g);
    a['class'] = 'sq-draw-flow'; el('line', a, g);
    var ux = x2 - x1, uy = y2 - y1, len = Math.sqrt(ux * ux + uy * uy) || 1;
    ux /= len; uy /= len;
    var cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, nx = -uy, ny = ux;
    var pts = (cx + ux * 6) + ',' + (cy + uy * 6) + ' ' + (cx - ux * 4 + nx * 5) + ',' + (cy - uy * 4 + ny * 5) + ' ' + (cx - ux * 4 - nx * 5) + ',' + (cy - uy * 4 - ny * 5);
    el('polygon', { points: pts, 'class': 'sq-draw-flowarrow' }, g);
  }
  function shuffle(a) {
    var r = a.slice();
    for (var i = r.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = r[i]; r[i] = r[j]; r[j] = t;
    }
    return r;
  }
  function who() {
    try { return (window.BTTrack && window.BTTrack.getWho && window.BTTrack.getWho()) || null; } catch (e) { return null; }
  }

  // ───────── 기록 ─────────
  // keepPass: 저장된 기록이 이미 통과면 덮지 않는다(이 기기가 아직 서버 기록을 못 읽었을 때도)
  function record(unit, key, ok, noteEl, keepPass) {
    if (!(keepPass && passed[key])) passed[key] = ok;
    var name = who();
    if (!name) {
      if (!noWhoShown[unit] && noteEl) { noWhoShown[unit] = true; noteEl.textContent = NO_WHO_TEXT; }
      return;
    }
    if (noteEl) noteEl.textContent = '';
    var p;
    try {
      p = window.BTTrack.update(name, function (l) {
        var q = l.quiz[key] || (l.quiz[key] = { ok: false, tries: 0, last: null, unit: unit });
        if (keepPass && q.ok === true) { passed[key] = true; return; }
        q.tries = (q.tries || 0) + 1;
        q.ok = ok;
        q.last = new Date().toISOString();
        q.unit = unit;
      });
    } catch (e) { return; }
    Promise.resolve(p).then(function (r) {
      if (r && r.ok === false && noteEl) noteEl.textContent = '기록을 서버에 올리지 못했습니다. 이 기기에는 남겨 두었습니다.';
    }).catch(function () {});
  }
  function refreshPassed() {
    var name = who();
    if (!name || name === passedFor || !window.BTTrack || !window.BTTrack.fetchLearn) return;
    passedFor = name;
    var p;
    try { p = window.BTTrack.fetchLearn(name); } catch (e) { passedFor = null; return; }
    Promise.resolve(p).then(function (r) {
      var q = (r && r.learn && r.learn.quiz) || {};
      keys(q).forEach(function (k) { if (q[k] && q[k].ok) passed[k] = true; });
      passedListeners.forEach(function (fn) { try { fn(); } catch (e) {} });
    }).catch(function () { passedFor = null; });
  }
  // 학습자를 고르거나 바꾸면(기록 장치가 bt:learner 를 쏜다) 앞사람 표시를 지우고 새로 읽는다
  function onLearnerChange() {
    passed = {};
    passedFor = null;
    noWhoShown = {};
    passedListeners.forEach(function (fn) { try { fn(); } catch (e) {} });
    refreshPassed();
  }

  // ───────── 회로판 그리기 (절 2·3 공통) ─────────
  // opts: { showLive, editable, probe, tags, locked, focusKey, onSlot(ri,si,which,e), onProbe(key,value,e),
  //         free: { onFeed(i,e), onLoad(ri,j,e), maxLoads } — 자유 판(editable 일 때만). 없으면 지금까지와 똑같이 그린다 }
  function hitGroup(parent, key, label, rect, fn) {
    var g = el('g', { 'class': 'sq-hit', 'data-k': key, role: 'button', tabindex: '0', 'aria-label': label }, parent);
    el('rect', { x: rect[0], y: rect[1], width: rect[2], height: rect[3], rx: 4, 'class': 'sq-hitrect' }, g);
    g.addEventListener('click', function (e) { fn(e); });
    g.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); fn(e); }
    });
    return g;
  }
  function contactBars(p, cx, cy, k, live) {
    var cls = 'sq-sym' + (live ? ' live' : '');
    el('line', { x1: cx - 9, y1: cy - 12, x2: cx - 9, y2: cy + 12, 'class': cls }, p);
    el('line', { x1: cx + 9, y1: cy - 12, x2: cx + 9, y2: cy + 12, 'class': cls }, p);
    if (k === 'b') el('line', { x1: cx - 12, y1: cy + 13, x2: cx + 12, y2: cy - 13, 'class': cls }, p);
  }
  // 도면 기호(tag)가 있으면 판에는 tag, 없으면 label. 부품 상자 · 조작 단추 · aria-label 은 label 을 쓴다
  function shown(dev, id) { return (dev && (dev.tag || dev.label)) || id; }
  // 부하 기호의 반너비(줄과 이어지는 선이 기호 안으로 들어가지 않게)
  function loadHalfW(kind) {
    if (kind === 'heater') return 24;
    if (kind === 'motor') return 19;
    if (kind === 'ctrl' || kind === 'valve' || kind === 'buzzer' || kind === 'unit') return 21;
    return 18;
  }
  // 동그라미 안 글자: 한글은 넓게 · 영문 숫자는 좁게 어림해 글자 크기를 정한다
  function fitText(p, cx, cy, txt, maxW, extraCls, maxFs) {
    var w = 0;
    for (var i = 0; i < txt.length; i++) w += txt.charCodeAt(i) > 127 ? 1 : 0.58;
    var fs = maxFs || 12;
    while (fs > 7 && w * fs > maxW) fs--;
    var a = { x: cx, y: cy + fs * 0.35, 'text-anchor': 'middle', 'class': 'sq-strong' + (extraCls ? ' ' + extraCls : ''), style: 'font-size:' + fs + 'px' };
    if (w * fs > maxW) { a.textLength = maxW; a.lengthAdjust = 'spacingAndGlyphs'; }
    return el('text', a, p, txt);
  }
  // 부하 기호. 돌려주는 값 = 기호 반너비
  function loadSym(p, cx, cy, dev, id, on) {
    var kind = dev && dev.kind;
    if (kind === 'lamp') {
      var white = dev.color === 'white';
      var col = dev.color === 'red' ? 'var(--bad)' : (dev.color === 'yellow' ? '#f59e0b' : 'var(--ok)');
      var cst;
      if (white) cst = on ? 'fill:#fff;stroke:var(--ink);stroke-width:5' : 'fill:#fff';
      else cst = on ? 'fill:' + col + ';stroke:' + col : 'fill:#fff';
      el('circle', { cx: cx, cy: cy, r: 16, 'class': 'sq-sym', style: cst }, p);
      var d = 11.3, xs = (on && !white) ? 'stroke:#fff' : '';
      el('line', { x1: cx - d, y1: cy - d, x2: cx + d, y2: cy + d, 'class': 'sq-sym', style: xs }, p);
      el('line', { x1: cx - d, y1: cy + d, x2: cx + d, y2: cy - d, 'class': 'sq-sym', style: xs }, p);
      return 18;
    }
    if (kind === 'heater') {
      el('rect', { x: cx - 24, y: cy - 14, width: 48, height: 28, 'class': 'sq-sym', style: on ? 'fill:#f59e0b;stroke:#b45309' : 'fill:#fff' }, p);
      el('polyline', { points: (cx - 18) + ',' + cy + ' ' + (cx - 12) + ',' + (cy - 8) + ' ' + (cx - 5) + ',' + (cy + 8) + ' ' + (cx + 2) + ',' + (cy - 8) + ' ' + (cx + 9) + ',' + (cy + 8) + ' ' + (cx + 14) + ',' + (cy - 4) + ' ' + (cx + 18) + ',' + cy, 'class': 'sq-sym', style: 'stroke-width:2' }, p);
      return 24;
    }
    if (kind === 'motor') {
      el('circle', { cx: cx, cy: cy, r: 17, 'class': 'sq-sym', style: 'fill:#fff;' + (on ? 'stroke:var(--accent);stroke-width:4' : '') }, p);
      el('text', { x: cx, y: cy + 5, 'text-anchor': 'middle', 'class': 'sq-strong', style: 'font-size:15px' }, p, 'M');
      return 19;
    }
    if (kind === 'ctrl' || kind === 'valve' || kind === 'buzzer' || kind === 'unit') {
      // 새 부하는 모두 동그라미 안에 도면 기호(tag) 글자로. 켜지면 코일처럼 주황 굵은 테두리
      el('circle', { cx: cx, cy: cy, r: 19, 'class': 'sq-sym', style: 'fill:#fff;' + (on ? 'stroke:var(--accent);stroke-width:4' : '') }, p);
      fitText(p, cx, cy, shown(dev, id), 31, '');
      return 21;
    }
    // 코일(릴레이·타이머)
    el('circle', { cx: cx, cy: cy, r: 16, 'class': 'sq-sym', style: 'fill:#fff;' + (on ? 'stroke:var(--accent);stroke-width:4' : '') }, p);
    fitText(p, cx, cy, (dev && dev.tag) ? dev.tag : String(id), 27, 'sq-sm', 11);
    return 18;
  }

  // 전원선(feed) 중 2극 차단기(장치에 pair: true)인 자리의 번호들. 이 접점은 N 세로선에도 같은 높이로 그린다
  function pairFeed(feed, devices) {
    var out = [];
    (feed || []).forEach(function (c, i) {
      var pc = parseC(c);
      var d = pc && devices && devices[pc.dev];
      if (d && d.pair === true) out.push(i);
    });
    return out;
  }
  // 글자 폭 어림(한글 · 전각은 font-size 만큼, 영문 숫자는 0.58)
  function textW(txt, fs) {
    var w = 0;
    for (var i = 0; i < txt.length; i++) w += txt.charCodeAt(i) > 127 ? 1 : 0.58;
    return w * fs;
  }

  function drawLadder(svg, layout, devices, result, opts) {
    opts = opts || {};
    var res = result || null;
    var live = !!(opts.showLive && res);
    var edit = !!opts.editable;
    var probe = !!(opts.probe && res);
    var tags = opts.tags || {};
    var locked = opts.locked || {};
    var free = (opts.free && edit) ? opts.free : null;
    devices = devices || {};
    var feed = layout.feed || [];
    var rungs = layout.rungs || [];
    var pairAt = {};
    pairFeed(feed, devices).forEach(function (i) { pairAt[i] = true; });
    var pairCuts = [];   // 2극 접점의 cy: N 세로선을 이 자리에서 끊는다

    while (svg.firstChild) svg.removeChild(svg.firstChild);

    var W = 150, FEEDH = 64, LOADGAP = 70, TOP = 30;
    var L = 40;
    var x0 = L + 34;
    var maxSlots = 0;
    rungs.forEach(function (r) { if (r.slots.length > maxSlots) maxSlots = r.slots.length; });
    // 테스터를 쓰는 판은 간격을 넓힌다: 딱지(폭 66)가 옆 점의 딱지·세로 모선·윗 부하의 이름을 가리지 않게
    var busX = x0 + maxSlots * W + (probe ? 50 : 18);
    var lx = busX + (probe ? 110 : 66);
    var Rx = lx + 84;
    var svgW = Rx + 40;

    // 줄 높이·위치
    var rungTop = [], rungH = [];
    var y = TOP + feed.length * FEEDH + (feed.length ? 14 : 4);
    rungs.forEach(function (r) {
      var anyP = r.slots.some(function (s) { return !!s.p; });
      var slotH = anyP ? 182 : (edit ? 124 : 104);
      var loadH = (r.loads.length - 1) * LOADGAP + 110;
      if (free) loadH = (Math.max(r.loads.length, 1) - 1) * LOADGAP + 110;
      var hh = Math.max(slotH, loadH);
      rungTop.push(y); rungH.push(hh);
      y += hh;
    });
    var lastR = rungs.length - 1;
    var lastLoads = lastR >= 0 ? rungs[lastR].loads.length : 0;
    if (free) lastLoads = Math.max(lastLoads, 1);
    var railEnd = lastR >= 0 ? rungTop[lastR] + 34 + (lastLoads - 1) * LOADGAP + 40 : TOP + feed.length * FEEDH + 10;
    var svgH = Math.max(y + 14, railEnd + 20);

    svg.setAttribute('viewBox', '0 0 ' + svgW + ' ' + svgH);
    svg.setAttribute('width', svgW);
    svg.setAttribute('height', svgH);
    svg.style.width = svgW + 'px';
    svg.style.height = svgH + 'px';
    svg.setAttribute('role', 'group');
    svg.setAttribute('aria-label', '회로판');

    function wire(x1, y1, x2, y2, on) {
      return el('line', { x1: x1, y1: y1, x2: x2, y2: y2, 'class': 'sq-w' + (on ? ' live' : '') }, svg);
    }

    // 세로선 이름
    el('text', { x: L, y: 14, 'text-anchor': 'middle', 'class': 'sq-sm sq-strong' }, svg, '전원');
    el('text', { x: Rx, y: 14, 'text-anchor': 'middle', 'class': 'sq-sm sq-strong' }, svg, 'N');

    // 왼쪽 세로선과 feed 접점
    var railY0 = TOP;
    feed.forEach(function (c, i) {
      var cy = TOP + i * FEEDH + FEEDH / 2;
      if (free && !c) {
        // 자유 판: 전원선 끝의 빈 자리
        wire(L, cy - FEEDH / 2, L, cy - 14, false);
        wire(L, cy + 14, L, cy + FEEDH / 2, false);
        var gE = hitGroup(svg, 'f.' + i, '전원선 빈 자리. 부품을 고른 뒤 누르면 접점을 넣습니다', [L - 20, cy - 20, 128, 40], function (e) { free.onFeed(i, e); });
        el('rect', { x: L - 20, y: cy - 14, width: 40, height: 28, rx: 4, 'class': 'sq-empty' }, gE);
        el('text', { x: L + 28, y: cy + 4, 'class': 'sq-sm' }, gE, '전원선 빈 자리');
        return;
      }
      var pc = parseC(c), dev = devices[pc.dev] || {};
      var fr = res && res.feed && res.feed[i];
      wire(L, cy - FEEDH / 2, L, cy - 10, live && fr && fr.in);
      wire(L, cy + 10, L, cy + FEEDH / 2, live && fr && fr.out);
      var fp = svg;
      var isPair = !!pairAt[i];
      if (free) fp = hitGroup(svg, 'f.' + i, '전원선 ' + (dev.label || pc.dev) + ' ' + pc.k + '접점' + (isPair ? '. R · N 두 선을 같이 끊습니다' : '') + '. 부품을 고르고 누르면 바꾸고, 고른 것 없이 누르면 뺍니다', [L - 14, cy - FEEDH / 2 + 6, 190, FEEDH - 12], function (e) { free.onFeed(i, e); });
      var g = el('g', { transform: 'translate(' + L + ',' + cy + ') rotate(90)' }, fp);
      contactBars(g, 0, 0, pc.k, live && fr && fr.out);
      el('text', { x: L + 22, y: cy - 1, 'class': 'sq-strong' }, fp, shown(dev, pc.dev));
      var cl = dev.contactLabel && dev.contactLabel[pc.k];
      if (cl) el('text', { x: L + 22, y: cy + 13, 'class': 'sq-sm' }, fp, cl);
      if (isPair) {
        // 오른쪽 N 선의 같은 접점(꾸밈) + 한 손잡이 표시 점선
        pairCuts.push(cy);
        var gN = el('g', { transform: 'translate(' + Rx + ',' + cy + ') rotate(90)', 'aria-hidden': 'true' }, svg);
        contactBars(gN, 0, 0, pc.k, false);   // N 세로선은 「전기가 와 있음」(주황)으로 칠하지 않는다 — 거울 접점도 같게
        var tw = Math.max(textW(shown(dev, pc.dev), 13), cl ? textW(cl, 11) : 0);
        var dx1 = L + 22 + tw + 10, dx2 = Rx - 16;
        if (dx1 < dx2 - 6) el('line', { x1: dx1, y1: cy, x2: dx2, y2: cy, 'class': 'sq-w', style: 'stroke-dasharray:4 4', 'aria-hidden': 'true' }, svg);
      }
    });
    var feedBottom = TOP + feed.length * FEEDH;
    if (!feed.length) wire(L, railY0, L, railEnd, live && res.rail);
    else wire(L, feedBottom, L, railEnd, live && res.rail);
    var ry = railY0;
    pairCuts.forEach(function (cy) {
      wire(Rx, ry, Rx, cy - 10, false);
      ry = cy + 10;
    });
    wire(Rx, ry, Rx, railEnd, false);

    // 줄
    rungs.forEach(function (rung, ri) {
      var yc = rungTop[ri] + 34;
      var rs = res && res.rungs && res.rungs[ri];
      var n = rung.slots.length;
      wire(L, yc, x0, yc, live && res.rail);

      rung.slots.forEach(function (slot, si) {
        var slotX = x0 + si * W, cx = slotX + W / 2;
        var rsl = rs && rs.slots && rs.slots[si];
        var inL = !!(live && rsl && rsl.in);
        var outL = !!(live && rsl && rsl.out);
        var cPass = !!(live && rsl && rsl.in && (!slot.c || (rsl.c && rsl.c.closed)));
        var pPass = !!(live && rsl && rsl.in && slot.p && rsl.p && rsl.p.closed);
        var pc = parseC(slot.c), pp = parseC(slot.p);
        var dev = pc ? (devices[pc.dev] || {}) : null;
        var keyC = ri + '.' + si, keyP = ri + '.' + si + 'p';

        // 가로선
        if (pc) {
          wire(slotX, yc, cx - 9, yc, inL);
          wire(cx + 9, yc, slotX + W - 6, yc, cPass);
          wire(slotX + W - 6, yc, slotX + W, yc, outL);
        } else {
          wire(slotX, yc, slotX + 6, yc, inL);
          wire(slotX + 6, yc, slotX + W - 6, yc, cPass);
          wire(slotX + W - 6, yc, slotX + W, yc, outL);
        }

        // 칸(c)
        var rectC = [slotX + 22, yc - 26, W - 44, 52];
        var gC;
        if (edit) {
          var lockC = !!locked[keyC];
          var labC = '줄 ' + (ri + 1) + ' 칸 ' + (si + 1) + ': ' + (pc ? ((dev.label || pc.dev) + ' ' + pc.k + '접점' + (lockC ? ', 고정됨' : (free ? '. 부품을 고르고 누르면 바꾸고, 고른 것 없이 누르면 뺍니다' : '. 누르면 뺍니다'))) : '빈 칸. 부품을 고른 뒤 누르면 넣습니다');
          gC = hitGroup(svg, 'c.' + keyC, labC, rectC, function (e) { if (opts.onSlot) opts.onSlot(ri, si, 'c', e); });
        } else {
          gC = el('g', null, svg);
        }
        if (pc) {
          contactBars(gC, cx, yc, pc.k, cPass);
          el('text', { x: cx, y: yc + 32, 'text-anchor': 'middle' }, gC, shown(dev, pc.dev));
          var cl = dev.contactLabel && dev.contactLabel[pc.k];
          if (cl) el('text', { x: cx, y: yc + 46, 'text-anchor': 'middle', 'class': 'sq-sm' }, gC, cl);
        } else if (edit) {
          el('rect', { x: cx - 36, y: yc - 20, width: 72, height: 40, rx: 4, 'class': 'sq-empty' }, gC);
          el('text', { x: cx, y: yc + 4, 'text-anchor': 'middle', 'class': 'sq-sm' }, gC, '빈 칸');
        }
        if (edit && locked[keyC]) drawLock(svg, slotX + W - 26, yc - 32);

        // 나란히 칸(p)
        var pY = yc + 86;
        if (slot.p) {
          wire(slotX + 4, yc, slotX + 4, pY, inL);
          wire(slotX + 4, pY, cx - 9, pY, inL);
          wire(cx + 9, pY, slotX + W - 4, pY, pPass);
          wire(slotX + W - 4, pY, slotX + W - 4, yc, pPass);
          var devP = devices[pp.dev] || {};
          var gP;
          if (edit) {
            var lockP = !!locked[keyP];
            var labP = '줄 ' + (ri + 1) + ' 칸 ' + (si + 1) + ' 나란히: ' + (devP.label || pp.dev) + ' ' + pp.k + '접점' + (lockP ? ', 고정됨' : (free ? '. 부품을 고르고 누르면 바꾸고, 고른 것 없이 누르면 뺍니다' : '. 누르면 뺍니다'));
            gP = hitGroup(svg, 'p.' + keyP, labP, [slotX + 22, pY - 24, W - 44, 48], function (e) { if (opts.onSlot) opts.onSlot(ri, si, 'p', e); });
          } else {
            gP = el('g', null, svg);
          }
          contactBars(gP, cx, pY, pp.k, pPass);
          el('text', { x: cx, y: pY + 30, 'text-anchor': 'middle' }, gP, shown(devP, pp.dev));
          var clP = devP.contactLabel && devP.contactLabel[pp.k];
          if (clP) el('text', { x: cx, y: pY + 44, 'text-anchor': 'middle', 'class': 'sq-sm' }, gP, clP);
          if (edit && locked[keyP]) drawLock(svg, slotX + W - 26, pY - 30);
        } else if (edit && !locked[keyP] && !(free && !slot.c)) {   // 자유 판의 빈 칸에는 나란히 자리를 그리지 않는다
          var gA = hitGroup(svg, 'p.' + keyP, '줄 ' + (ri + 1) + ' 칸 ' + (si + 1) + ' 아래에 나란히 칸 넣기', [cx - 38, yc + 56, 76, 26], function (e) { if (opts.onSlot) opts.onSlot(ri, si, 'p', e); });
          el('rect', { x: cx - 36, y: yc + 58, width: 72, height: 22, rx: 4, 'class': 'sq-addbtn' }, gA);
          el('text', { x: cx, y: yc + 73, 'text-anchor': 'middle', 'class': 'sq-sm' }, gA, '＋ 나란히');
        }
      });

      // 줄 끝 → 부하 모선
      var endLive = !!(live && (n ? (rs && rs.out) : res.rail));
      wire(x0 + n * W, yc, busX, yc, endLive);
      var nL = rung.loads.length;
      if (nL > 1) wire(busX, yc, busX, yc + (nL - 1) * LOADGAP, endLive);

      rung.loads.forEach(function (id, j) {
        var ly = yc + j * LOADGAP;
        var dev = devices[id] || {};
        var powered = !!(res && res.powered && res.powered[id]);
        var on = !!(res && res.on && res.on[id]);
        var hw = loadHalfW(dev.kind);
        wire(busX, ly, lx - hw, ly, live && powered);
        wire(lx + hw, ly, Rx, ly, live && powered);
        var lp = svg;
        if (free) lp = hitGroup(svg, 'l.' + ri + '.' + j, (dev.label || id) + ' 부하. 부품을 고르고 누르면 바꾸고, 고른 것 없이 누르면 뺍니다', [lx - 40, ly - 22, 80, 62], function (e) { free.onLoad(ri, j, e); });
        loadSym(lp, lx, ly, dev, id, on);
        el('text', { x: lx, y: ly + 34, 'text-anchor': 'middle' }, lp, shown(dev, id));
        var ty = ly + 48;
        if (res && res.timers && res.timers[id]) {
          var t = res.timers[id];
          el('text', { x: lx, y: ty, 'text-anchor': 'middle', 'class': 'sq-sm sq-strong' }, svg, fmt1(t.elapsed) + ' / ' + t.delay + '초');
          ty += 14;
        }
        if (on && dev.kind === 'motor') el('text', { x: lx, y: ty, 'text-anchor': 'middle', 'class': 'sq-onlabel' }, svg, '도는 중');
        if (probe) drawProbe(busX + 34, ly, 'l.' + id, powered, (dev.label || id) + ' 입구');
      });

      if (free) {
        if (!nL) {
          // 부하 자리(부하가 없는 줄)
          wire(busX, yc, lx - 30, yc, false);
          wire(lx + 30, yc, Rx, yc, false);
          var gS = hitGroup(svg, 'l.' + ri + '.-1', '줄 ' + (ri + 1) + ' 부하 자리. 램프 · 히터 · 모터 · 코일을 고른 뒤 누르면 넣습니다', [lx - 36, yc - 24, 72, 48], function (e) { free.onLoad(ri, -1, e); });
          el('rect', { x: lx - 30, y: yc - 20, width: 60, height: 40, rx: 4, 'class': 'sq-empty' }, gS);
          el('text', { x: lx, y: yc + 4, 'text-anchor': 'middle', 'class': 'sq-sm' }, gS, '부하 자리');
        } else if (free.maxLoads == null || nL < free.maxLoads) {
          // 마지막 부하 아래의 「＋ 부하」
          var ay = yc + (nL - 1) * LOADGAP + 42;
          var gAL = hitGroup(svg, 'l.' + ri + '.-1', '줄 ' + (ri + 1) + ' 부하 더하기. 램프 · 히터 · 모터 · 코일을 고른 뒤 누르면 넣습니다', [lx - 38, ay - 2, 76, 26], function (e) { free.onLoad(ri, -1, e); });
          el('rect', { x: lx - 36, y: ay, width: 72, height: 22, rx: 4, 'class': 'sq-addbtn' }, gAL);
          el('text', { x: lx, y: ay + 15, 'text-anchor': 'middle', 'class': 'sq-sm' }, gAL, '＋ 부하');
        }
      }

      if (probe) {
        rung.slots.forEach(function (slot, si) {
          var rsl = rs && rs.slots && rs.slots[si];
          drawProbe(x0 + (si + 1) * W, yc, 's.' + ri + '.' + si, !!(rsl && rsl.out), '줄 ' + (ri + 1) + ' 칸 ' + (si + 1) + ' 출구');
        });
      }
    });

    // 전기 흐름: 출력이 나가 켜진 부하가 있는 줄만. 전원(왼쪽) → 칸 → 켜진 부하 → N(오른쪽)
    if (live && opts.flow !== false) {
      var fsegs = [];
      var fl = function (x1, y1, x2, y2) { if (x1 !== x2 || y1 !== y2) fsegs.push([x1, y1, x2, y2]); };
      var lowRail = -1, lowN = -1;
      rungs.forEach(function (rung, ri) {
        var yc = rungTop[ri] + 34;
        var rs = res.rungs && res.rungs[ri];
        var n = rung.slots.length;
        if (!(n ? (rs && rs.out) : res.rail)) return;
        var onJ = [];
        rung.loads.forEach(function (id, j) { if (res.on && res.on[id]) onJ.push(j); });
        if (!onJ.length) return;
        lowRail = Math.max(lowRail, yc);
        fl(L, yc, x0, yc);
        rung.slots.forEach(function (slot, si) {
          var slotX = x0 + si * W, pY = yc + 86;
          var rsl = rs && rs.slots && rs.slots[si];
          var cF = !!(rsl && rsl.in && (!slot.c || (rsl.c && rsl.c.closed)));
          var pF = !!(rsl && rsl.in && slot.p && rsl.p && rsl.p.closed);
          if (cF) fl(slotX, yc, slotX + W, yc);
          else { fl(slotX, yc, slotX + 4, yc); fl(slotX + W - 4, yc, slotX + W, yc); }
          if (pF) {
            fl(slotX + 4, yc, slotX + 4, pY);
            fl(slotX + 4, pY, slotX + W - 4, pY);
            fl(slotX + W - 4, pY, slotX + W - 4, yc);
          }
        });
        fl(x0 + n * W, yc, busX, yc);
        var lastJ = onJ[onJ.length - 1];
        if (lastJ > 0) fl(busX, yc, busX, yc + lastJ * LOADGAP);
        onJ.forEach(function (j) {
          var ly = yc + j * LOADGAP;
          var dk = (devices[rung.loads[j]] || {}).kind;
          var hw = loadHalfW(dk);   // 부하 기호 안은 비워 이름이 보이게
          fl(busX, ly, lx - hw, ly);
          fl(lx + hw, ly, Rx, ly);
          if (ly > lowN) lowN = ly;
        });
      });
      if (lowRail >= 0) {
        fl(L, railY0, L, lowRail);   // 전원에서 내려와 전원선 접점을 지나 흐르는 줄까지
        fl(Rx, lowN, Rx, railY0);    // 부하에서 N 으로
        var fg = el('g', { 'class': 'sq-flowg', 'aria-hidden': 'true' }, svg);
        fsegs.forEach(function (s) { flowLine(fg, s[0], s[1], s[2], s[3]); });
      }
    }

    function drawLock(p, x, yy) {
      el('rect', { x: x, y: yy + 6, width: 12, height: 9, rx: 1, 'class': 'sq-sym', style: 'fill:#fff;stroke-width:1.5' }, p);
      el('path', { d: 'M' + (x + 2.5) + ' ' + (yy + 6) + ' v-3 a3.5 3.5 0 0 1 7 0 v3', 'class': 'sq-sym', style: 'stroke-width:1.5' }, p);
    }
    function drawProbe(px, py, key, value, name) {
      var g = hitGroup(svg, key, '테스터 ' + name + '. 누르면 전기가 있는지 잽니다', [px - 16, py - 16, 32, 32], function (e) {
        if (opts.onProbe) opts.onProbe(key, value, e);
      });
      el('circle', { cx: px, cy: py, r: 6, 'class': 'sq-probe' }, g);
      if (Object.prototype.hasOwnProperty.call(tags, key)) {
        var on = !!tags[key];
        var txt = on ? '전기 있음' : '전기 없음';
        el('rect', { x: px - 33, y: py - 38, width: 66, height: 20, rx: 3, 'class': on ? 'sq-tag-on' : 'sq-tag-off' }, svg);
        el('text', { x: px, y: py - 24, 'text-anchor': 'middle', 'class': 'sq-sm ' + (on ? 'sq-tagtxt-on' : 'sq-tagtxt-off') }, svg, txt);
      }
    }

    if (opts.focusKey) {
      var f = svg.querySelector('[data-k="' + opts.focusKey + '"]');
      if (f && f.focus) { try { f.focus(); } catch (e) {} }
    }
  }

  // ───────── 켜 보는 판 (조작 단추 + 계산 + 타이머) ─────────
  // cfg: { svg, ctrlEl, layout, devices, env, envLabels, controls, faults, init, showLive, probe, onRender, onProbe }
  var flowPref = true;   // 「흐름 보기」: 한 화면 안의 켜 보는 판끼리 같이 쓴다(처음 켜짐)
  var flowPanels = [];   // 바꾸면 살아 있는 판을 모두 다시 그린다
  function setFlowPref(v) {
    flowPref = v;
    flowPanels.slice().forEach(function (fn) { fn(); });
  }
  function LivePanel(cfg) {
    var self = {};
    var state = window.BTSeq.initState(cfg.devices, cfg.env || {});
    if (cfg.init) cfg.init(state);
    var faults = cfg.faults || [];
    var result = window.BTSeq.settle(cfg.layout, cfg.devices, state, faults);
    var tags = {};
    var timerId = null;
    var dead = false;
    var refreshers = [];
    var onFlowPref = null;

    function render(focusKey) {
      drawLadder(cfg.svg, cfg.layout, cfg.devices, result, {
        showLive: cfg.showLive, probe: cfg.probe, tags: tags, focusKey: focusKey || null, flow: flowPref,
        onProbe: function (key, val, e) {
          tags[key] = val;
          if (cfg.onProbe) cfg.onProbe();
          render(e && e.type === 'keydown' ? key : null);
        }
      });
      if (cfg.onRender) cfg.onRender(result);
    }
    function refreshCtrls() {
      var st = (result && result.state) || state;
      refreshers.forEach(function (fn) { fn(st); });
    }
    function act(action) {
      if (dead) return;   // 판을 치운 뒤 늦게 오는 손 뗌(누름 버튼)이 다른 판 위에 그리지 않게
      result = window.BTSeq.apply(cfg.layout, cfg.devices, state, action, faults);
      tags = {};
      render(null);
      refreshCtrls();
    }

    // 같은 종류의 조작 단추(trip: · fuse:)가 둘 이상이면 부품 이름을 앞에 붙여 구분한다
    function nameBefore(c, id) {
      var pre = c.slice(0, c.indexOf(':') + 1);
      var n = (cfg.controls || []).filter(function (x) { return x.indexOf(pre) === 0; }).length;
      return n > 1 ? ((cfg.devices[id] && cfg.devices[id].label) || id) + ' · ' : '';
    }
    function fuseCut(id) {
      for (var i = 0; i < faults.length; i++) if (faults[i].dev === id && faults[i].mode === 'open') return true;
      return false;
    }
    function toggleFuse(id) {
      if (dead) return;
      var next = faults.filter(function (f) { return !(f.dev === id && f.mode === 'open'); });
      if (next.length === faults.length) next.push({ dev: id, mode: 'open' });
      faults = next;
      result = window.BTSeq.settle(cfg.layout, cfg.devices, state, faults);
      tags = {};
      render(null);
      refreshCtrls();
    }

    function buildControls() {
      var host = cfg.ctrlEl;
      host.textContent = '';
      (cfg.controls || []).forEach(function (c) {
        if (c.indexOf('env:') === 0) {
          var name = c.slice(4);
          var lab = h('label', null, host);
          var cb = h('input', null, lab);
          cb.type = 'checkbox';
          h('span', null, lab, (cfg.envLabels && cfg.envLabels[name]) || name);
          cb.addEventListener('change', function () { act(['env', name, cb.checked]); });
          refreshers.push(function (st) { cb.checked = !!(st.env && st.env[name]); });
          return;
        }
        if (c.indexOf('trip:') === 0) {
          var tid = c.slice(5);
          var tpre = nameBefore(c, tid);
          var tb = h('button', null, host, tpre + '과부하 걸기');
          tb.type = 'button';
          tb.setAttribute('aria-label', ((cfg.devices[tid] && cfg.devices[tid].label) || tid) + ' 과부하 걸기 또는 풀기');
          tb.addEventListener('click', function () {
            var tripped = !!(((result && result.state) || state).tripped || {})[tid];
            act([tripped ? 'reset' : 'trip', tid]);
          });
          refreshers.push(function (st) {
            var t = !!(st.tripped && st.tripped[tid]);
            tb.textContent = tpre + (t ? '과부하 풀기' : '과부하 걸기');
            tb.setAttribute('aria-pressed', t ? 'true' : 'false');
          });
          return;
        }
        if (c.indexOf('fuse:') === 0) {
          var fid = c.slice(5);
          var fpre = nameBefore(c, fid);
          var fb = h('button', null, host, fpre + '과열퓨즈 끊기');
          fb.type = 'button';
          fb.setAttribute('aria-label', ((cfg.devices[fid] && cfg.devices[fid].label) || fid) + ' 끊기 또는 새것으로 바꾸기');
          fb.addEventListener('click', function () { toggleFuse(fid); });
          refreshers.push(function () {
            var cut = fuseCut(fid);
            fb.textContent = fpre + (cut ? '과열퓨즈 새것으로' : '과열퓨즈 끊기');
            fb.setAttribute('aria-pressed', cut ? 'true' : 'false');
          });
          return;
        }
        var dev = cfg.devices[c] || {};
        if (dev.kind === 'push') {
          var pb = h('button', 'push', host, dev.label || c);
          pb.type = 'button';
          pb.title = '누르고 있는 동안만 눌립니다';
          var down = false;
          var press = function () { if (down) return; down = true; pb.classList.add('down'); act(['press', c]); };
          var rel = function () { if (!down) return; down = false; pb.classList.remove('down'); act(['release', c]); };
          pb.addEventListener('pointerdown', function (e) { e.preventDefault(); press(); });
          pb.addEventListener('pointerup', rel);
          pb.addEventListener('pointerleave', rel);
          pb.addEventListener('pointercancel', rel);
          pb.addEventListener('keydown', function (e) {
            if (e.key === ' ' || e.key === 'Spacebar' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) press(); }
          });
          pb.addEventListener('keyup', function (e) {
            if (e.key === ' ' || e.key === 'Spacebar' || e.key === 'Enter') { e.preventDefault(); rel(); }
          });
          pb.addEventListener('blur', rel);
          pb.addEventListener('contextmenu', function (e) { e.preventDefault(); });
          return;
        }
        // switch (유지형)
        var sb = h('button', null, host);
        sb.type = 'button';
        h('span', null, sb, dev.controlLabel || dev.label || c);
        var stt = h('span', 'st', sb, '꺼짐');
        sb.addEventListener('click', function () { act(['toggle', c]); });
        refreshers.push(function (st) {
          var on = !!(st.inputs && st.inputs[c]);
          sb.setAttribute('aria-pressed', on ? 'true' : 'false');
          stt.textContent = on ? '켜짐' : '꺼짐';
        });
      });
      if (cfg.showLive) {
        // 전기 흐름 켜고 끄기 + 범례 한 줄
        var fb2 = h('button', null, host, '흐름 보기');
        fb2.type = 'button';
        var leg = h('p', 'sq-flow-legend', host, '주황 선 = 전기가 와 있음 · 움직이는 점선 = 전기가 흐르는 길(전원 → 부하 → N)');
        var syncFlow = function () {
          fb2.setAttribute('aria-pressed', flowPref ? 'true' : 'false');
          leg.textContent = flowPref
            ? '주황 선 = 전기가 와 있음 · 움직이는 점선 = 전기가 흐르는 길(전원 → 부하 → N)'
            : '주황 선 = 전기가 와 있음';
        };
        fb2.addEventListener('click', function () { setFlowPref(!flowPref); });
        refreshers.push(syncFlow);
        onFlowPref = function () { if (dead) return; syncFlow(); render(null); };
        flowPanels.push(onFlowPref);
      }
      refreshCtrls();
    }

    var hasTimer = keys(cfg.devices).some(function (k) { return cfg.devices[k].kind === 'timer'; });
    if (hasTimer) {
      timerId = setInterval(function () {
        if (document.hidden) return;
        var t = result.timers || {};
        var counting = keys(t).some(function (id) { return !t[id].done && result.on && result.on[id]; });
        if (!counting) return;
        act(['wait', 0.1]);
      }, 100);
    }

    self.setFaults = function (f) {
      faults = f || [];
      result = window.BTSeq.settle(cfg.layout, cfg.devices, state, faults);
      tags = {};
      render(null);
      refreshCtrls();
    };
    self.destroy = function () {
      dead = true;
      if (timerId) { clearInterval(timerId); timerId = null; }
      var fi = flowPanels.indexOf(onFlowPref);
      if (fi >= 0) flowPanels.splice(fi, 1);
    };
    buildControls();
    render(null);
    return self;
  }

  // ───────── 부품 기호 (절 1 목록·부품 상자·본보기) ─────────
  function partSym(sym) {
    var s = el('svg', { viewBox: '0 0 72 40', width: 72, height: 40, 'aria-hidden': 'true', focusable: 'false' });
    function L(x1, y1, x2, y2, extra) { return el('line', { x1: x1, y1: y1, x2: x2, y2: y2, 'class': 'sq-sym', style: extra || '' }, s); }
    function leads(a, b) { L(2, 20, a, 20); L(b, 20, 70, 20); }
    if (sym === 'contact-a' || sym === 'contact-b' || sym === 'push' || sym === 'sensor') {
      leads(28, 44);
      L(28, 8, 28, 32); L(44, 8, 44, 32);
      if (sym === 'contact-b') L(24, 34, 48, 6);
      if (sym === 'push') { L(36, 3, 36, 13); L(26, 3, 46, 3); }
      if (sym === 'sensor') L(24, 5, 48, 5, 'stroke-dasharray:3 3;stroke-width:2');
    } else if (sym === 'coil') {
      leads(20, 52);
      el('circle', { cx: 36, cy: 20, r: 16, 'class': 'sq-sym' }, s);
    } else if (sym === 'timer') {
      leads(20, 52);
      el('circle', { cx: 36, cy: 20, r: 16, 'class': 'sq-sym' }, s);
      L(36, 20, 36, 10, 'stroke-width:2'); L(36, 20, 43, 24, 'stroke-width:2');
    } else if (sym === 'lamp') {
      leads(20, 52);
      el('circle', { cx: 36, cy: 20, r: 16, 'class': 'sq-sym' }, s);
      L(24.7, 8.7, 47.3, 31.3); L(24.7, 31.3, 47.3, 8.7);
    } else if (sym === 'heater') {
      leads(18, 54);
      el('rect', { x: 18, y: 8, width: 36, height: 24, 'class': 'sq-sym' }, s);
      el('polyline', { points: '22,20 26,12 31,28 36,12 41,28 46,12 50,20', 'class': 'sq-sym', style: 'stroke-width:2' }, s);
    } else if (sym === 'motor') {
      leads(20, 52);
      el('circle', { cx: 36, cy: 20, r: 16, 'class': 'sq-sym' }, s);
      el('text', { x: 36, y: 26, 'text-anchor': 'middle', style: 'font-size:16px;font-weight:700' }, s, 'M');
    } else if (sym === 'valve') {
      leads(20, 52);
      el('circle', { cx: 36, cy: 20, r: 16, 'class': 'sq-sym' }, s);
      el('polygon', { points: '28,12 28,28 44,12 44,28', 'class': 'sq-sym', style: 'stroke-width:2' }, s);
    } else if (sym === 'buzzer') {
      leads(20, 52);
      el('circle', { cx: 36, cy: 20, r: 16, 'class': 'sq-sym' }, s);
      el('text', { x: 36, y: 24, 'text-anchor': 'middle', style: 'font-size:11px;font-weight:700' }, s, 'B/Z');
    } else if (sym === 'ctrl') {
      leads(16, 56);
      el('rect', { x: 16, y: 7, width: 40, height: 26, 'class': 'sq-sym' }, s);
      el('text', { x: 36, y: 24, 'text-anchor': 'middle', style: 'font-size:11px;font-weight:700' }, s, 'CTRL');
    } else if (sym === 'unit') {
      leads(20, 52);
      el('circle', { cx: 36, cy: 20, r: 16, 'class': 'sq-sym' }, s);
      el('text', { x: 36, y: 24, 'text-anchor': 'middle', style: 'font-size:11px;font-weight:700' }, s, '전원');
    } else if (sym === 'breaker') {
      leads(18, 54);
      el('rect', { x: 18, y: 6, width: 36, height: 28, 'class': 'sq-sym' }, s);
      L(24, 28, 46, 10, 'stroke-width:2'); L(24, 12, 24, 28, 'stroke-width:2');
    } else if (sym === 'switch') {
      leads(22, 50);
      el('circle', { cx: 22, cy: 20, r: 3, 'class': 'sq-sym' }, s);
      el('circle', { cx: 50, cy: 20, r: 3, 'class': 'sq-sym' }, s);
      L(22, 20, 47, 6);
    } else if (sym === 'fuse') {
      leads(20, 52);
      el('rect', { x: 20, y: 13, width: 32, height: 14, 'class': 'sq-sym' }, s);
      L(20, 20, 52, 20, 'stroke-width:2');
    } else {
      el('rect', { x: 18, y: 8, width: 36, height: 24, 'class': 'sq-sym' }, s);
    }
    return s;
  }
  // 눌러 보는 본보기의 접점: 닫힘 = 칼날이 붙음
  function bladeSym(closed) {
    var s = el('svg', { viewBox: '0 0 72 40', width: 72, height: 40, 'aria-hidden': 'true', focusable: 'false' });
    var cls = 'sq-sym' + (closed ? ' live' : '');
    el('line', { x1: 2, y1: 24, x2: 20, y2: 24, 'class': cls }, s);
    el('line', { x1: 52, y1: 24, x2: 70, y2: 24, 'class': cls }, s);
    el('circle', { cx: 20, cy: 24, r: 3, 'class': cls }, s);
    el('circle', { cx: 52, cy: 24, r: 3, 'class': cls }, s);
    if (closed) el('line', { x1: 20, y1: 24, x2: 52, y2: 24, 'class': cls }, s);
    else el('line', { x1: 20, y1: 24, x2: 48, y2: 8, 'class': cls }, s);
    return s;
  }

  // ───────── 절 1: 부품 알기 ─────────
  function initParts(root) {
    var D = window.BTSeqData;
    root.textContent = '';
    var demo = h('div', 'sq-demo', root);
    h('b', null, demo, '눌러 보기');
    h('p', 'sq-note', demo, '버튼을 누르고 있는 동안만 접점이 바뀝니다. 손을 떼면 돌아옵니다.');
    var row = h('div', 'sq-demo-row', demo);
    var btn = h('button', 'sq-demo-btn', row, '누르고 있기');
    btn.type = 'button';
    var boxA = h('div', 'sq-demo-sym', row);
    var boxB = h('div', 'sq-demo-sym', row);
    var stA = h('span', 'st', null), stB = h('span', 'st', null);
    function paint(pressed) {
      boxA.textContent = ''; boxB.textContent = '';
      boxA.appendChild(bladeSym(pressed));
      var ta = h('span', null, boxA); h('b', null, ta, 'a접점'); ta.appendChild(document.createTextNode(' '));
      stA.textContent = pressed ? '붙음' : '떨어짐'; ta.appendChild(stA);
      boxB.appendChild(bladeSym(!pressed));
      var tb = h('span', null, boxB); h('b', null, tb, 'b접점'); tb.appendChild(document.createTextNode(' '));
      stB.textContent = pressed ? '떨어짐' : '붙음'; tb.appendChild(stB);
      btn.classList.toggle('down', pressed);
    }
    var down = false;
    function press() { if (down) return; down = true; paint(true); }
    function rel() { if (!down) return; down = false; paint(false); }
    btn.addEventListener('pointerdown', function (e) { e.preventDefault(); press(); });
    btn.addEventListener('pointerup', rel);
    btn.addEventListener('pointerleave', rel);
    btn.addEventListener('pointercancel', rel);
    btn.addEventListener('keydown', function (e) {
      if (e.key === ' ' || e.key === 'Spacebar' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) press(); }
    });
    btn.addEventListener('keyup', function (e) {
      if (e.key === ' ' || e.key === 'Spacebar' || e.key === 'Enter') { e.preventDefault(); rel(); }
    });
    btn.addEventListener('blur', rel);
    paint(false);

    var list = h('div', 'sq-parts', root);
    (D.parts || []).forEach(function (p) {
      var rowEl = h('div', 'sq-part', list);
      var symBox = h('div', null, rowEl);
      symBox.appendChild(partSym(p.sym));
      var nm = h('div', null, rowEl);
      h('div', 'nm', nm, p.name);
      if (p.alias) h('div', 'al', nm, p.alias);
      var body = h('div', 'body', rowEl);
      h('p', 'does', body, p.does);
      if (p.where) { var w = h('p', 'where', body); h('span', 'lbl', w, '우리 설비 어디에'); w.appendChild(document.createTextNode(p.where)); }
      if (p.note) { var n = h('p', 'note', body); h('span', 'lbl', n, '주의'); n.appendChild(document.createTextNode(p.note)); }
    });
  }

  // ───────── 판정 문장 ─────────
  function makeJudge(parent) {
    var box = h('div', 'sq-judge', parent);
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    var api = {
      kind: '',
      show: function (kind, title, text) {
        box.className = 'sq-judge show' + (kind ? ' sq-' + kind : '');
        box.textContent = '';
        if (title) h('b', null, box, title);
        if (text) box.appendChild(document.createTextNode(text));
        api.kind = kind || 'plain';
      },
      clear: function () { box.className = 'sq-judge'; box.textContent = ''; api.kind = ''; }
    };
    return api;
  }

  // ───────── 절 2: 기초 회로 잇기 ─────────
  function initBasic(root) {
    var D = window.BTSeqData, E = window.BTSeq;
    var missions = D.missions || [];
    var cur = 0, placement = {}, mode = 'edit', sel = null, panel = null;
    var UNIT = 'seq:basic';
    root.textContent = '';

    var note = h('p', 'sq-note', null);
    var grid = h('div', 'sq-basic', root);
    var nav = h('nav', null, grid);
    nav.setAttribute('aria-label', '과제 목록');
    var ul = h('ul', 'sq-list', nav);
    var main = h('div', 'sq-main', grid);
    var title = h('h3', null, main);
    title.style.marginTop = '0';
    var goal = h('p', 'sq-goal', main);
    var boardWrap = h('div', 'sq-boardwrap', main);
    var svg = el('svg', { 'class': 'sq-svg' }, boardWrap);
    var trayHead = h('div', 'sq-trayhead', main, '부품 상자');
    var tray = h('div', 'sq-tray', main);
    var btns = h('div', 'sq-btns', main);
    var bPower = h('button', 'b-btn b-pri', btns, '전원 넣기'); bPower.type = 'button';
    var bFix = h('button', 'b-btn', btns, '고치기'); bFix.type = 'button'; bFix.hidden = true;
    var bGrade = h('button', 'b-btn', btns, '채점'); bGrade.type = 'button';
    var bClear = h('button', 'b-btn', btns, '비우기'); bClear.type = 'button';
    var ctrlEl = h('div', 'sq-ctrls', main); ctrlEl.hidden = true;
    ctrlEl.setAttribute('aria-label', '조작 단추');
    var judge = makeJudge(main);
    // 답 · 해설: 막히면 언제든 연다(과제를 바꾸면 접는다)
    var ans = h('div', 'sq-answer', main);
    var bAns = h('button', 'b-btn', ans, '답 · 해설 보기'); bAns.type = 'button';
    var ansBody = h('div', 'sq-answer-body', ans);
    ansBody.id = 'sq-basic-answer';
    bAns.setAttribute('aria-controls', ansBody.id);
    main.appendChild(note);

    function mission() { return missions[cur]; }
    function renderAnswer() {
      var m = mission();
      ansBody.textContent = '';
      ans.hidden = !m.answer;
      if (!m.answer) return;
      h('h4', null, ansBody, '답');
      h('p', 'sq-note', ansBody, '여기 보인 답은 한 가지 예입니다. 똑같이 움직이면 다르게 넣어도 통과합니다.');
      var bw = h('div', 'sq-boardwrap', ansBody);
      var s2 = el('svg', { 'class': 'sq-svg' }, bw);
      drawLadder(s2, E.missionLayout(m, m.answer), m.devices, null, {});
      s2.setAttribute('aria-label', '답 회로판');
      if (m.explain && m.explain.length) {
        h('h4', null, ansBody, '해설');
        var ol = h('ol', 'sq-read', ansBody);
        m.explain.forEach(function (t) { h('li', null, ol, t); });
      }
    }
    function setAnswerOpen(open) {
      ansBody.hidden = !open;
      bAns.textContent = open ? '답 · 해설 접기' : '답 · 해설 보기';
      bAns.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    bAns.addEventListener('click', function () { setAnswerOpen(ansBody.hidden); });
    function storeKey() { return 'bt-seq-board-' + mission().id; }
    function save() { try { localStorage.setItem(storeKey(), JSON.stringify(placement)); } catch (e) {} }
    function lockedMap(m) {
      var map = {};
      (m.rungs || []).forEach(function (r, ri) {
        var pre = r.preset || {};
        // 고정 칸은 계산에서 칸째로 고정된다(나란히 자리 포함) — 화면도 둘 다 잠근다
        keys(pre).forEach(function (idx) {
          if (!pre[idx]) return;
          map[ri + '.' + idx] = true;
          map[ri + '.' + idx + 'p'] = true;
        });
      });
      return map;
    }
    function restore(m) {
      var out = {};
      try {
        var raw = JSON.parse(localStorage.getItem('bt-seq-board-' + m.id) || 'null');
        var lk = lockedMap(m);
        if (raw && typeof raw === 'object') {
          // 지금 과제에 없는 칸·부품(옛 판에서 남은 값, 깨진 값)은 버린다
          keys(raw).forEach(function (k) {
            var mm = /^(\d+)\.(\d+)p?$/.exec(k);
            if (!mm || typeof raw[k] !== 'string' || lk[k]) return;
            var rd = m.rungs[+mm[1]];
            if (!rd || +mm[2] >= rd.slots) return;
            if (!E.canPlace(m, +mm[1], raw[k])) return;
            out[k] = raw[k];
          });
        }
      } catch (e) {}
      return out;
    }

    function stopLive() { if (panel) { panel.destroy(); panel = null; } }
    function drawEdit(focusKey) {
      var m = mission();
      var layout = E.missionLayout(m, placement);
      drawLadder(svg, layout, m.devices, null, {
        editable: true, locked: lockedMap(m), focusKey: focusKey || null,
        onSlot: onSlot
      });
    }
    function setMode(next) {
      mode = next;
      bPower.hidden = next === 'live';
      bFix.hidden = next !== 'live';
      ctrlEl.hidden = next !== 'live';
      tray.style.opacity = next === 'live' ? '.5' : '';
      trayHead.style.opacity = next === 'live' ? '.5' : '';
      Array.prototype.forEach.call(tray.querySelectorAll('button'), function (b) { b.disabled = next === 'live'; });
    }
    // 단추를 다시 만들 때, 초점이 그 안에 있었으면 같은 순번 단추로 되돌린다(키보드 사용)
    function focusedIndex(box) {
      var a = document.activeElement;
      return (a && box.contains(a)) ? Array.prototype.indexOf.call(box.querySelectorAll('button'), a) : -1;
    }
    function refocus(box, i) {
      if (i < 0) return;
      var b = box.querySelectorAll('button')[i];
      if (b && !b.disabled) { try { b.focus(); } catch (e) {} }
    }
    function renderList() {
      var fi = focusedIndex(ul);
      ul.textContent = '';
      missions.forEach(function (m, i) {
        var li = h('li', null, ul);
        var b = h('button', null, li);
        b.type = 'button';
        if (i === cur) b.setAttribute('aria-current', 'true');
        h('span', 'no', b, String(i + 1));
        h('span', null, b, m.title);
        if (passed[UNIT + '#' + m.id]) h('span', 'pass', b, '통과');
        b.addEventListener('click', function () { if (i !== cur) load(i); });
      });
      refocus(ul, fi);
    }
    function renderTray() {
      var m = mission();
      var fi = focusedIndex(tray);
      tray.textContent = '';
      (m.tray || []).forEach(function (c) {
        var pc = parseC(c), dev = m.devices[pc.dev] || {};
        var b = h('button', null, tray);
        b.type = 'button';
        b.appendChild(partSym(pc.k === 'b' ? 'contact-b' : 'contact-a'));
        h('span', null, b, (dev.label || pc.dev) + ' ' + pc.k + '접점');
        b.setAttribute('aria-pressed', sel === c ? 'true' : 'false');
        b.addEventListener('click', function () {
          sel = (sel === c) ? null : c;
          judge.clear();
          renderTray();
          setMode(mode);
        });
      });
      refocus(tray, fi);
    }
    function load(i) {
      stopLive();
      cur = i;
      var m = mission();
      placement = restore(m);
      sel = null;
      title.textContent = m.title;
      goal.textContent = m.goal;
      judge.clear();
      renderList();
      renderTray();
      setMode('edit');
      drawEdit(null);
      renderAnswer();
      setAnswerOpen(false);
    }

    function onSlot(ri, si, which, e) {
      if (mode !== 'edit') return;
      var m = mission();
      var key = ri + '.' + si + (which === 'p' ? 'p' : '');
      var fk = (which === 'p' ? 'p.' : 'c.') + key;
      var focus = e && e.type === 'keydown' ? fk : null;
      if (lockedMap(m)[key]) { judge.show('warn', '', '이 칸은 고정되어 있어 바꿀 수 없습니다.'); return; }
      if (sel) {
        if (!E.canPlace(m, ri, sel)) {
          judge.show('warn', '', m.rungs[ri].allowMsg || '이 줄에는 넣을 수 없는 부품입니다.');
          return;
        }
        placement[key] = sel;
        judge.clear();
      } else if (placement[key]) {
        delete placement[key];
        judge.clear();
      } else {
        judge.show('', '', '부품 상자에서 넣을 부품을 먼저 고르세요.');
        return;
      }
      save();
      drawEdit(focus);
    }

    function startLive() {
      stopLive();
      var m = mission();
      var layout = E.missionLayout(m, placement);
      judge.clear();
      setMode('live');
      panel = LivePanel({
        svg: svg, ctrlEl: ctrlEl, layout: layout, devices: m.devices, env: m.env || {},
        envLabels: m.envLabels || {}, controls: m.controls || [], showLive: true,
        onRender: function (r) {
          if (r.unstable) judge.show('warn', '', '릴레이가 붙었다 떨어졌다를 되풀이합니다.');
          else if (judge.kind === 'warn') judge.clear();
        }
      });
    }
    function backToEdit() {
      stopLive();
      setMode('edit');
      judge.clear();
      drawEdit(null);
    }
    function grade() {
      var m = mission();
      var r = E.runChecks(m, placement);
      if (r.pass) judge.show('ok', '통과', m.learn);
      else judge.show('bad', '', r.message);
      record(UNIT, UNIT + '#' + m.id, !!r.pass, note);
      renderList();
    }

    bPower.addEventListener('click', startLive);
    bFix.addEventListener('click', backToEdit);
    bGrade.addEventListener('click', grade);
    bClear.addEventListener('click', function () {
      placement = {};
      save();
      if (mode === 'live') { backToEdit(); } else { drawEdit(null); }
      judge.show('', '', '배치를 비웠습니다.');
    });
    passedListeners.push(renderList);
    window.addEventListener('pagehide', stopLive);
    // 형식을 바꿔 이 판이 숨겨지면 켜 보던 판을 고치기로 돌린다(타이머 멈춤)
    root.addEventListener('sq-pane-hide', function () { if (mode === 'live') backToEdit(); });
    load(0);
  }

  // ───────── 절 3: 우리 설비 회로 ─────────
  function initEquip(root) {
    var D = window.BTSeqData;
    var equips = D.equip || [];
    var UNIT = 'seq:equip';
    var eq = null, livePanel = null, quizPanel = null, buildPanel = null;
    var restHost = null;       // 켜 보기·고장 찾기를 붙이는 자리(설비에 build 가 있을 때만 따로 둔다)
    var restState = '', peeked = false;   // restState: '' 아직 · 'fold' 접힘 · 'open' 열림
    var split = null;          // 직접 만들기의 두 형식(빈칸 넣기 · 자유 형식)
    root.textContent = '';

    var note = h('p', 'sq-note', null);
    var head = h('div', 'sq-equiphead', root);
    var body = h('div', null, root);

    function destroyRest() {
      if (livePanel) { livePanel.destroy(); livePanel = null; }
      if (quizPanel) { quizPanel.destroy(); quizPanel = null; }
    }
    function destroyAll() {
      destroyRest();
      if (buildPanel) { buildPanel.destroy(); buildPanel = null; }
      if (split) { split.destroy(); split = null; }
    }
    function builtUnlocked() {
      return !!passed['seq:equip#bm-build'] || lsGet('bt-seq-built-' + eq.id) === '1';
    }
    function faultById(id) {
      for (var i = 0; i < eq.faults.length; i++) if (eq.faults[i].id === id) return eq.faults[i];
      return null;
    }

    function build(index) {
      destroyAll();
      eq = equips[index];
      head.textContent = '';
      body.textContent = '';
      if (equips.length > 1) {
        var sel = h('select', null, head);
        sel.setAttribute('aria-label', '설비 고르기');
        equips.forEach(function (x, i) { var o = h('option', null, sel, x.title); o.value = String(i); if (i === index) o.selected = true; });
        sel.addEventListener('change', function () { build(+sel.value); });
      }
      h('h3', null, head, eq.title);
      if (eq.variant) h('span', 'sq-variant', head, eq.variant);
      if (eq.verified === false) h('span', 'sq-badge', head, '미검수 · 초안');
      else h('span', 'sq-badge ok', head, '검수 완료' + (eq.verifiedAt ? ' · ' + eq.verifiedAt : ''));
      if (eq.verified === false && eq.draftNote) h('p', null, body, eq.draftNote);
      if (eq.source) h('p', 'src', body, eq.source);

      restState = ''; peeked = false;
      if (eq.build && window.BTSeqBuild) {
        // 직접 만들기 → [완성 회로 접어 두기 또는 켜 보기 → 고장 찾기]
        var onBuilt = function () {
          lsSet('bt-seq-built-' + eq.id, '1');
          settleRest();
        };
        var buildHost = h('div', null, body);
        split = splitPanes(buildHost, drawFn('equipDraw') ? function (host) { return window.BTSeqDraw.equipDraw(host, eq, { onPass: onBuilt }); } : null);
        restHost = h('div', null, body);
        buildPanel = window.BTSeqBuild.equipBuild(split.grid, eq, { onPass: onBuilt });
        // 빈칸 넣기 판이 숨겨지면 켜 보던 판을 고치기로 돌린다(equipBuild 는 pause 를 내놓지 않아 「고치기」 단추를 누른다)
        split.grid.addEventListener('sq-pane-hide', function () {
          Array.prototype.forEach.call(split.grid.querySelectorAll('.sq-btns button'), function (b) {
            if (!b.hidden && b.textContent === '고치기') b.click();
          });
        });
        settleRest();
      } else {
        restHost = body;
        buildLiveBlock();
        buildQuizBlock();
      }
      body.appendChild(note);
    }

    // 직접 만들기를 통과했는지(또는 이번에 먼저 보기로 했는지)에 따라 완성 회로를 열고 접는다
    function settleRest() {
      if (!eq.build || !window.BTSeqBuild) return;
      var want = peeked || builtUnlocked();
      if (want && restState !== 'open') {
        destroyRest();
        restHost.textContent = '';
        restState = 'open';
        buildLiveBlock();
        buildQuizBlock();
      } else if (!want && restState !== 'fold') {
        showFold();
      }
    }
    function showFold() {
      destroyRest();
      restHost.textContent = '';
      restState = 'fold';
      var fold = h('div', 'sq-fold', restHost);
      h('p', null, fold, '완성 회로와 고장 찾기는 직접 만들기를 통과하면 열립니다.');
      var pk = h('button', 'b-btn', fold, '완성 회로 먼저 보기');
      pk.type = 'button';
      pk.addEventListener('click', function () {
        peeked = true;
        settleRest();
        // 누른 단추가 없어지므로 초점을 열린 곳의 첫 제목으로 옮긴다
        var t = restHost.querySelector('h3');
        if (t) { t.setAttribute('tabindex', '-1'); try { t.focus(); } catch (e) {} }
      });
    }

    // 켜 보기
    function buildLiveBlock() {
      var sub = h('div', 'sq-sub', restHost);
      h('h3', null, sub, '켜 보기');
      var bw = h('div', 'sq-boardwrap', sub);
      var svg = el('svg', { 'class': 'sq-svg' }, bw);
      var ctrl = h('div', 'sq-ctrls', sub);
      ctrl.setAttribute('aria-label', '조작 단추');
      var fs = h('div', 'sq-faultsel', sub);
      var lab = h('label', null, fs, '고장 넣어 보기');
      var sel = h('select', null, fs);
      lab.setAttribute('for', 'sq-faultsel-' + eq.id);
      sel.id = 'sq-faultsel-' + eq.id;
      var o0 = h('option', null, sel, '고장 없음'); o0.value = '';
      eq.faults.filter(function (f) { return f.fault !== null && f.fault !== undefined; }).forEach(function (f) {
        var o = h('option', null, sel, f.label); o.value = f.id;
      });
      var explain = makeJudge(sub);
      livePanel = LivePanel({
        svg: svg, ctrlEl: ctrl, layout: eq.layout, devices: eq.devices, env: eq.env || {},
        envLabels: eq.envLabels || {}, controls: eq.controls || [], showLive: true,
        onRender: function (r) {
          if (r.unstable) explain.show('warn', '', '릴레이가 붙었다 떨어졌다를 되풀이합니다.');
        }
      });
      sel.addEventListener('change', function () {
        var f = sel.value ? faultById(sel.value) : null;
        livePanel.setFaults(f && f.fault ? [f.fault] : []);
        if (f) explain.show('', f.label, f.explain); else explain.clear();
      });
      if (eq.read && eq.read.length) {
        h('h3', null, sub, '읽는 순서');
        var ol = h('ol', 'sq-read', sub);
        eq.read.forEach(function (t) { h('li', null, ol, t); });
      }
    }

    // 고장 찾기
    function buildQuizBlock() {
      var sub = h('div', 'sq-sub', restHost);
      h('h3', null, sub, '고장 찾기');
      var area = h('div', null, sub);
      var order, idx, correct;

      // moveFocus = 「다음 문제」·「다시 풀기」로 넘어온 경우. 눌린 단추가 사라지므로 새 문제 머리로 초점을 옮긴다
      function start(moveFocus) {
        order = shuffle(eq.quiz || []);
        idx = 0; correct = 0;
        show(moveFocus === true);
      }
      function show(moveFocus) {
        if (quizPanel) { quizPanel.destroy(); quizPanel = null; }
        area.textContent = '';
        if (idx >= order.length) {
          h('div', 'sq-sum', area, order.length + '문제 중 ' + correct + '문제 맞음');
          var again = h('button', 'b-btn b-pri', area, '다시 풀기');
          again.type = 'button';
          again.addEventListener('click', function () { start(true); });
          if (moveFocus) { try { again.focus(); } catch (e) {} }
          return;
        }
        var f = faultById(order[idx]);
        var tests = 0;
        var qh = h('div', 'sq-qhead', area);
        qh.setAttribute('tabindex', '-1');
        if (moveFocus) { try { qh.focus(); } catch (e) {} }
        h('b', null, qh, '문제 ' + (idx + 1) + ' / ' + order.length);
        var testsEl = h('span', null, qh, '테스터 0번');
        if (passed[UNIT + '#bm-' + f.id]) h('span', null, qh, '이전에 맞힌 문제');
        h('p', null, area, '전기가 닿는 선은 보이지 않습니다. 램프·히터의 켜짐을 보고, 회로판의 동그란 점을 눌러 전기가 있는지 재 보세요.');
        var bw = h('div', 'sq-boardwrap', area);
        var svg = el('svg', { 'class': 'sq-svg' }, bw);
        var ctrl = h('div', 'sq-ctrls', area);
        ctrl.setAttribute('aria-label', '조작 단추');
        quizPanel = LivePanel({
          svg: svg, ctrlEl: ctrl, layout: eq.layout, devices: eq.devices, env: eq.env || {},
          envLabels: eq.envLabels || {}, controls: eq.controls || [], showLive: false, probe: true,
          faults: f.fault ? [f.fault] : [],
          init: function (st) {
            if (eq.devices.SW) st.inputs.SW = true;
            if (f.env) keys(f.env).forEach(function (k) { st.env[k] = f.env[k]; });
          },
          onProbe: function () { tests++; testsEl.textContent = '테스터 ' + tests + '번'; }
        });

        var fsEl = h('fieldset', 'sq-choices', area);
        h('legend', null, fsEl, '무엇이 문제일까요?');
        var radios = [];
        eq.faults.forEach(function (ft) {
          var lb = h('label', null, fsEl);
          var r = h('input', null, lb);
          r.type = 'radio'; r.name = 'sq-ans'; r.value = ft.id;
          h('span', null, lb, ft.label);
          radios.push(r);
        });
        var row = h('div', 'sq-btns', area);
        var bAns = h('button', 'b-btn b-pri', row, '답하기'); bAns.type = 'button';
        var bNext = h('button', 'b-btn', row, '다음 문제'); bNext.type = 'button'; bNext.hidden = true;
        var jd = makeJudge(area);
        bAns.addEventListener('click', function () {
          var chosen = null;
          radios.forEach(function (r) { if (r.checked) chosen = r.value; });
          if (!chosen) { jd.show('warn', '', '보기를 하나 고르세요.'); return; }
          var ok = chosen === f.id;
          if (ok) correct++;
          record(UNIT, UNIT + '#bm-' + f.id, ok, note);
          radios.forEach(function (r) { r.disabled = true; });
          bAns.disabled = true;
          bNext.hidden = false;
          if (ok) jd.show('ok', '맞았습니다', f.explain);
          else jd.show('bad', '틀렸습니다. 정답: ' + f.label, f.explain);
          try { bNext.focus(); } catch (e) {}
        });
        bNext.addEventListener('click', function () { idx++; show(true); });
      }
      start(false);
    }

    window.addEventListener('pagehide', destroyAll);
    if (!equips.length) { h('p', 'sq-err', root, ERR_TEXT); return; }
    passedListeners.push(function () { if (eq) settleRest(); });
    build(0);
  }

  // ───────── 만드는 방식 단추 「빈칸 넣기 | 자유 형식」 (절 2 · 3 · 4 가 같이 쓴다) ─────────
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function lsJson(k) { try { return JSON.parse(lsGet(k) || 'null'); } catch (e) { return null; } }
  // 자유 형식은 그리기 판(BTSeqDraw) · 그림 계산(BTSeqNet) · 그림 자료(BTSeqDrawData)가 모두 있을 때만 쓴다
  function drawFn(name) {
    return !!(window.BTSeqDraw && typeof window.BTSeqDraw[name] === 'function' && window.BTSeqNet && window.BTSeqDrawData);
  }

  // parent 안에 단추 줄 · 안내 줄 · 빈칸 넣기 판 · 자유 형식 판을 차례로 만든다.
  // makeDraw(host) 가 없거나 던지면 단추를 숨기고 빈칸 넣기만 둔다. 돌려주는 값: { grid, draw, ok, mount(), destroy(), pause() }
  function splitPanes(parent, makeDraw) {
    var bar = h('div', 'sq-draw-mode', parent);
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', '만드는 방식');
    var bg = h('button', null, bar, '빈칸 넣기'); bg.type = 'button'; bg.setAttribute('data-mode', 'grid');
    var bd = h('button', null, bar, '자유 형식'); bd.type = 'button'; bd.setAttribute('data-mode', 'draw');
    var note = h('p', 'sq-draw-modenote', parent);
    var grid = h('div', 'sq-pane', parent);
    var draw = h('div', 'sq-pane', parent);
    var api = { grid: grid, draw: draw, ok: false, handle: null };
    api.destroy = function () {
      if (api.handle && api.handle.destroy) { try { api.handle.destroy(); } catch (e) {} }
      api.handle = null;
    };
    api.pause = function () { if (api.handle && api.handle.pause) { try { api.handle.pause(); } catch (e) {} } };
    api.mount = function () {
      api.destroy();
      draw.textContent = '';
      try {
        api.handle = makeDraw(draw) || null;
        return true;
      } catch (e) {
        api.handle = null;
        draw.textContent = '';
        h('p', 'sq-err', draw, ERR_TEXT);
        return false;
      }
    };
    function noDraw() { bar.hidden = true; note.hidden = true; draw.hidden = true; grid.hidden = false; api.ok = false; }
    if (!makeDraw || !drawFn('initModeSwitch')) { noDraw(); return api; }
    // 그리기 쪽이 자료를 못 읽어 스스로 오류 문장을 그렸어도 숨긴다
    if (!api.mount() || draw.querySelector('.sq-err')) { api.destroy(); draw.textContent = ''; noDraw(); return api; }
    api.ok = true;
    try { window.BTSeqDraw.initModeSwitch(bar, { grid: grid, draw: draw }, note); } catch (e2) { api.destroy(); draw.textContent = ''; noDraw(); }
    return api;
  }

  // ───────── 절 4: 워크인 냉동 시퀀스 짜기 ─────────
  function initWalkin(root) {
    var D = window.BTSeqData, E = window.BTSeq, B = window.BTSeqBuild;
    var list = D.walkin || [];
    var UNIT = 'seq:walkin';
    var CHUNK = 4096;
    var CIRC = ['①', '②', '③', '④', '⑤'];
    root.textContent = '';
    if (!list.length || !B || !B.FreeBoard || !B.ops) { h('p', 'sq-err', root, ERR_TEXT); return; }

    var wk = list[0];
    var view = 0, donePassed = 0, peeked = false, restState = '';
    var fb = null, livePanel = null, busy = false, token = 0, gradeBtn = null, pendingPassed = false;
    var tray = null, stageTop = null, fbHost = null, nextRow = null, note = null, gradeJudge = null;
    var restHost = null, headHost = null, infoHost = null;
    var warnedStore = false, lastSaved = '', firstBuild = true;

    headHost = h('div', 'sq-equiphead', root);
    infoHost = h('div', null, root);
    var split = splitPanes(root, drawFn('walkinDraw') ? function (host) { return window.BTSeqDraw.walkinDraw(host, wk, {}); } : null);
    restHost = h('div', null, root);

    // ── 단계까지 쌓은 것 ──
    function nStages() { return wk.stages.length; }
    function cumList(upTo, key) {
      var out = [];
      for (var i = 0; i <= upTo && i < nStages(); i++) {
        (wk.stages[i][key] || []).forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); });
      }
      return out;
    }
    function ctrlFor(id) {
      var d = wk.devices[id] || {};
      if (d.kind === 'sensor') return 'env:' + d.cond;
      if (d.kind === 'trip') return 'trip:' + id;
      return id;
    }
    function isOutCtrl(c) { var d = wk.devices[c]; return !!(d && d.kind === 'out'); }
    // 조작 단추: 입력을 단계 차례로, 컨트롤러 출력은 맨 뒤로
    function controlsUpTo(upTo) {
      var all = cumList(upTo, 'inputs').map(ctrlFor);
      return all.filter(function (c) { return !isOutCtrl(c); }).concat(all.filter(isOutCtrl));
    }
    function groupOutputs(ctrlEl, controls) {
      var first = -1;
      controls.forEach(function (c, i) { if (first < 0 && isOutCtrl(c)) first = i; });
      if (first < 0) return;
      var ref = ctrlEl.children[first];
      if (!ref) return;
      var hint = h('p', 'sq-ctrl-hint', null, '컨트롤러가 정하는 출력을 손으로 켜 봅니다. 컨트롤러에 전원이 없으면 출력이 닫히지 않습니다.');
      var lab = h('span', 'sq-ctrl-grp', null, '컨트롤러 출력');
      ctrlEl.insertBefore(hint, ref);
      ctrlEl.insertBefore(lab, ref);
    }
    function taskFor(k) {
      var st = wk.stages[k];
      return { devices: wk.devices, env: wk.env || {}, inputs: cumList(k, 'inputs'), loads: cumList(k, 'loads'),
        expect: st.expect, explain: st.explain, mode: 'grid' };
    }

    // ── 저장 · 통과 표시 ──
    function boardKey() { return 'bt-seq-walkin-' + wk.id; }
    function stageKey() { return 'bt-seq-walkin-stage-' + wk.id; }
    function recKey(n) { return UNIT + '#' + wk.id + '-' + n; }
    function computeDone() {
      var n = parseInt(lsGet(stageKey()), 10) || 0;
      for (var i = 1; i <= nStages(); i++) if (passed[recKey(i)]) n = Math.max(n, i);
      return Math.max(0, Math.min(n, nStages()));
    }
    function restoreBoard(upTo) {
      var b = E.cleanBoard(lsJson(boardKey()), wk.devices, wk.limits);
      return B.ops.restrictBoard(b, cumList(upTo, 'contacts'), cumList(upTo, 'loads'));
    }

    // ── 부품 상자 ──
    function piecesFor(id, upTo) {
      var dev = wk.devices[id] || {};
      var cs = cumList(upTo, 'contacts').filter(function (c) { return parseC(c).dev === id; });
      var out = [];
      if (cumList(upTo, 'loads').indexOf(id) >= 0) {
        var rl = dev.kind === 'relay' || dev.kind === 'timer';
        out.push({ sel: 'load:' + id, sym: rl ? 'coil' : dev.kind, text: rl ? '코일' : (dev.kind === 'ctrl' ? '본체' : '부하'), sub: '' });
      }
      cs.forEach(function (c) {
        var k = parseC(c).k;
        out.push({ sel: c, sym: k === 'b' ? 'contact-b' : 'contact-a', text: cs.length > 1 ? k + '접점' : '접점',
          sub: (cs.length > 1 && dev.contactLabel && dev.contactLabel[k]) || '' });
      });
      return out;
    }
    function onBoardSet(board) {
      var seen = {};
      (board.feed || []).forEach(function (c) { if (c) seen[c] = true; });
      (board.rungs || []).forEach(function (r) {
        (r.slots || []).forEach(function (s) { if (s.c) seen[s.c] = true; if (s.p) seen[s.p] = true; });
        (r.loads || []).forEach(function (id) { seen['load:' + id] = true; });
      });
      return seen;
    }
    function renderTray() {
      if (!fb) return;
      var a = document.activeElement;
      var fi = (a && tray.contains(a)) ? Array.prototype.indexOf.call(tray.querySelectorAll('button'), a) : -1;
      tray.textContent = '';
      var seen = onBoardSet(fb.getBoard());
      var disabled = fb.getMode() === 'live' || busy;
      var selNow = fb.getSel();
      Object.keys(wk.devices).forEach(function (id) {
        var pcs = piecesFor(id, view);
        if (!pcs.length) return;
        var label = wk.devices[id].label || id;
        var row = h('div', 'sq-mypart', tray);
        h('span', 'sq-pname', row, label);
        var box = h('div', 'sq-pieces', row);
        pcs.forEach(function (pc) {
          var b = h('button', 'sq-piece', box);
          b.type = 'button';
          b.appendChild(partSym(pc.sym));
          h('span', null, b, pc.text);
          if (pc.sub) h('span', 'sq-pl', b, pc.sub);
          var placed = !!seen[pc.sel];
          var ob = h('span', 'sq-onboard', b, '판에 있음');
          if (!placed) { ob.style.visibility = 'hidden'; ob.setAttribute('aria-hidden', 'true'); }
          b.setAttribute('aria-pressed', selNow === pc.sel ? 'true' : 'false');
          b.setAttribute('aria-label', label + ' ' + pc.text + (pc.sub ? ' ' + pc.sub : '') + (placed ? ' (판에 있음)' : '') + ' 고르기');
          b.disabled = disabled;
          b.addEventListener('click', function () { fb.setSel(fb.getSel() === pc.sel ? null : pc.sel); });
        });
      });
      if (fi >= 0) {
        var nb = tray.querySelectorAll('button')[fi];
        if (nb && !nb.disabled) { try { nb.focus(); } catch (e) {} }
      }
    }

    // ── 단계 줄 · 단계 머리 ──
    function renderStage() {
      stageTop.textContent = '';
      var steps = h('ol', 'sq-steps', stageTop);
      steps.setAttribute('aria-label', '단계 목록');
      wk.stages.forEach(function (st, i) {
        var li = h('li', 'sq-step', steps);
        var txt = CIRC[i] + ' ' + st.title + (i < donePassed ? ' ✓' : (i > view ? ' · 잠김' : ''));
        li.textContent = txt;
        if (i === view) { li.setAttribute('aria-current', 'step'); li.className = 'sq-step cur'; }
        else if (i < donePassed) li.className = 'sq-step done';
        else li.className = 'sq-step lock';
      });
      var st = wk.stages[view];
      var hd = h('h3', null, stageTop, CIRC[view] + ' ' + st.title);
      hd.setAttribute('tabindex', '-1');
      h('p', 'sq-goal', stageTop, st.goal);
      var rules = [];
      for (var i = 0; i <= view; i++) (wk.stages[i].rules || []).forEach(function (r) { if (rules.indexOf(r) < 0) rules.push(r); });
      if (rules.length) {
        var ul = h('ul', 'sq-rules', stageTop);
        rules.forEach(function (t) { h('li', null, ul, t); });
      }
      h('div', 'sq-trayhead', stageTop, '부품 상자');
      tray = h('div', 'sq-myparts', stageTop);
      renderTray();
      return hd;
    }

    // ── 채점 ──
    function setBusy(b) {
      busy = b;
      fbHost.inert = b;
      fbHost.setAttribute('aria-busy', b ? 'true' : 'false');
      Array.prototype.forEach.call(nextRow.querySelectorAll('button'), function (x) { x.disabled = b; });
      renderTray();
    }
    function gradeNow() {
      if (busy) return;
      var my = ++token;
      var board = E.cleanBoard(fb.getBoard(), wk.devices, wk.limits);
      var k = view;
      var runner = E.tableRunner(taskFor(k), board);
      fb.judge.clear();
      setBusy(true);
      gradeJudge.show('', '', '채점 중…');
      (function tick() {
        if (my !== token) return;
        var r;
        try { r = runner.step(CHUNK); } catch (e) {
          setBusy(false); gradeJudge.clear();
          fb.judge.show('bad', '', ERR_TEXT);
          flushPassed();
          return;
        }
        if (!r) { setTimeout(tick, 0); return; }
        setBusy(false);
        gradeJudge.clear();
        finish(k, r);
        // 채점 중 판을 잠그면 채점 단추의 초점이 빠지므로 돌려놓는다
        if (gradeBtn && (!document.activeElement || document.activeElement === document.body)) { try { gradeBtn.focus(); } catch (e) {} }
        flushPassed();
      })();
    }
    function finish(k, r) {
      var ok = !!r.pass;
      // 통과한 뒤에는 그 단계 기록을 건드리지 않는다(만든 판으로 이것저것 해 보다가 통과가 오답으로 덮이지 않게)
      if (!passed[recKey(k + 1)]) record(UNIT, recKey(k + 1), ok, note, true);
      if (!ok) { fb.judge.show('bad', '', r.message); renderNext(); return; }
      var last = k >= nStages() - 1;
      lsSet(stageKey(), String(Math.max(parseInt(lsGet(stageKey()), 10) || 0, k + 1)));
      donePassed = Math.max(donePassed, k + 1);
      fb.judge.show('ok', '통과', wk.stages[k].learn + (last ? ' 아래에 완성 회로가 열렸습니다.' : ''));
      renderSteps();
      renderNext();
      settleRest();
    }
    // 「다음 단계로」는 채점 결과가 아니라 상태로 정한다 — 통과한 단계가 지금 보는 단계보다 앞서 있으면 늘 보인다
    function renderNext() {
      nextRow.textContent = '';
      if (!(donePassed > view && view < nStages() - 1)) return;
      var nb = h('button', 'b-btn b-pri', nextRow, '다음 단계로');
      nb.type = 'button';
      nb.disabled = busy;
      nb.addEventListener('click', function () {
        if (busy) return;
        view = Math.min(view + 1, nStages() - 1);
        fb.pause();
        fb.judge.clear();
        var hd = renderStage();
        renderNext();
        try { hd.focus(); } catch (e) {}
      });
    }
    function renderSteps() {
      var lis = stageTop.querySelectorAll('.sq-step');
      wk.stages.forEach(function (st, i) {
        var li = lis[i];
        if (!li) return;
        li.textContent = CIRC[i] + ' ' + st.title + (i < donePassed ? ' ✓' : (i > view ? ' · 잠김' : ''));
        li.className = 'sq-step ' + (i === view ? 'cur' : (i < donePassed ? 'done' : 'lock'));
      });
    }

    // ── 완성 회로 접어 두기 · 켜 보기 · 도면과 견주기 ──
    function destroyRest() { if (livePanel) { livePanel.destroy(); livePanel = null; } }
    function settleRest() {
      var want = peeked || donePassed >= nStages();
      if (want && restState !== 'open') {
        destroyRest();
        restHost.textContent = '';
        restState = 'open';
        buildRest();
      } else if (!want && restState !== 'fold') {
        destroyRest();
        restHost.textContent = '';
        restState = 'fold';
        var fold = h('div', 'sq-fold', restHost);
        h('p', null, fold, '완성 회로는 세 단계를 모두 통과하면 열립니다.');
        var pk = h('button', 'b-btn', fold, '완성 회로 먼저 보기');
        pk.type = 'button';
        pk.addEventListener('click', function () {
          peeked = true;
          settleRest();
          var t = restHost.querySelector('h3');
          if (t) { t.setAttribute('tabindex', '-1'); try { t.focus(); } catch (e) {} }
        });
      }
    }
    function buildRest() {
      var sub = h('div', 'sq-sub', restHost);
      h('h3', null, sub, '켜 보기');
      var bw = h('div', 'sq-boardwrap', sub);
      var svg = el('svg', { 'class': 'sq-svg' }, bw);
      var ctrl = h('div', 'sq-ctrls', sub);
      ctrl.setAttribute('aria-label', '조작 단추');
      var jd = makeJudge(sub);
      var controls = controlsUpTo(nStages() - 1);
      livePanel = LivePanel({
        svg: svg, ctrlEl: ctrl, layout: wk.layout, devices: wk.devices, env: wk.env || {},
        envLabels: wk.envLabels || {}, controls: controls, showLive: true,
        onRender: function (r) {
          if (r.unstable) jd.show('warn', '', '릴레이가 붙었다 떨어졌다를 되풀이합니다.');
          else if (jd.kind === 'warn') jd.clear();
        }
      });
      groupOutputs(ctrl, controls);
      if (wk.read && wk.read.length) {
        h('h3', null, sub, '읽는 순서');
        var ol = h('ol', 'sq-read', sub);
        wk.read.forEach(function (t) { h('li', null, ol, t); });
      }
      if (wk.diff && wk.diff.length) {
        h('h3', null, sub, '도면과 견주기');
        var dl = h('ul', 'sq-diff', sub);
        wk.diff.forEach(function (t) { h('li', null, dl, t); });
      }
    }

    // ── 도면 하나를 화면에 올린다 ──
    function destroyAll() {
      token++;
      destroyRest();
      if (fb) { fb.destroy(); fb = null; }
      busy = false;
    }
    function build(index) {
      destroyAll();
      wk = list[index];
      peeked = false; restState = ''; lastSaved = ''; warnedStore = false; pendingPassed = false;
      donePassed = computeDone();
      view = Math.min(donePassed, nStages() - 1);

      headHost.textContent = '';
      infoHost.textContent = '';
      if (list.length > 1) {
        var sel = h('select', null, headHost);
        sel.setAttribute('aria-label', '도면 고르기');
        list.forEach(function (x, i) { var o = h('option', null, sel, x.title); o.value = String(i); if (i === index) o.selected = true; });
        sel.addEventListener('change', function () { build(+sel.value); });
      }
      h('h3', null, headHost, wk.title);
      if (wk.variant) h('span', 'sq-variant', headHost, wk.variant);
      if (wk.verified === false) h('span', 'sq-badge', headHost, '미검수 · 초안');
      else h('span', 'sq-badge ok', headHost, '검수 완료' + (wk.verifiedAt ? ' · ' + wk.verifiedAt : ''));
      if (wk.verified === false && wk.draftNote) h('p', null, infoHost, wk.draftNote);
      if (wk.source) h('p', 'src', infoHost, wk.source);

      var gp = split.grid;
      gp.textContent = '';
      stageTop = h('div', null, gp);
      fbHost = h('div', null, gp);
      gradeJudge = makeJudge(gp);
      nextRow = h('div', 'sq-btns', gp);
      note = h('p', 'sq-note', gp);
      // 완성 회로(켜 보기 · 도면과 견주기)는 빈칸 넣기 판 쪽에만 둔다 — 자유 형식은 모범 그림을 따로 보인다
      gp.appendChild(restHost);

      fb = B.FreeBoard({
        host: fbHost, devices: wk.devices, env: wk.env || {}, envLabels: wk.envLabels || {},
        limits: wk.limits, once: false, board: restoreBoard(view),
        controls: function () {
          var cs = controlsUpTo(view);
          // 켜 보는 판의 조작 단추가 만들어진 직후에 컨트롤러 출력 묶음을 나눈다
          var ce = fbHost.querySelector('.sq-ctrls');
          Promise.resolve().then(function () { if (ce) groupOutputs(ce, cs); });
          return cs;
        },
        onUpdate: function (self) {
          renderTray();
          var s = JSON.stringify(self.getBoard());
          if (s !== lastSaved) {
            lastSaved = s;
            if (!lsSet(boardKey(), s) && !warnedStore) {
              warnedStore = true;
              h('p', 'sq-note', gp, '이 기기에 저장하지 못했습니다. 새로 고치면 판이 비워집니다.');
            }
          }
        }
      });
      lastSaved = JSON.stringify(fb.getBoard());
      renderStage();

      // 「전원 넣기 / 고치기 / 채점 / 판 비우기」 — 채점은 여기서 더한다(판 비우기 앞)
      var bGrade = h('button', 'b-btn', null, '채점');
      bGrade.type = 'button';
      gradeBtn = bGrade;
      var btns = fb.btns;
      btns.insertBefore(bGrade, btns.lastChild);
      bGrade.addEventListener('click', gradeNow);
      // 판 비우기는 한 번 물어본다(통과한 단계는 그대로)
      btns.addEventListener('click', function (e) {
        var t = e.target && e.target.closest ? e.target.closest('button') : null;
        if (t && t === btns.lastChild && !window.confirm('판을 모두 비울까요? 통과한 단계는 그대로입니다.')) e.stopImmediatePropagation();
      }, true);
      if (view === nStages() - 1 && donePassed >= nStages()) {
        fb.judge.show('ok', '통과', wk.stages[view].learn + ' 아래에 완성 회로가 열렸습니다.');
      }
      settleRest();
      if (split.ok && !firstBuild) split.mount();
      firstBuild = false;
    }

    // 형식을 바꿔 이 판이 숨으면 켜 보기와 채점을 멈춘다(숨은 칸에서 채점이 끝까지 돌아 기록을 남기지 않게)
    split.grid.addEventListener('sq-pane-hide', function () {
      if (!fb) return;
      fb.pause();
      if (busy) { token++; setBusy(false); gradeJudge.clear(); renderNext(); flushPassed(); }
    });
    // 채점 중에 미뤄 둔 학습자 기록 알림을 채점이 끝나거나 멈춘 뒤 한 번 반영한다
    function flushPassed() { if (pendingPassed) { pendingPassed = false; syncPassed(); } }
    window.addEventListener('pagehide', function () { destroyAll(); split.destroy(); });
    function syncPassed() {
      if (!fb) return;
      if (busy) { pendingPassed = true; return; }
      var nd = computeDone();
      if (nd === donePassed) return;
      donePassed = nd;
      var want = Math.min(nd, nStages() - 1);
      if (view < want) { view = want; fb.pause(); renderStage(); fb.judge.clear(); }
      else renderSteps();
      renderNext();
      settleRest();
    }
    passedListeners.push(syncPassed);
    build(0);
  }

  // ───────── 시작 ─────────
  function showError(id) {
    var r = document.getElementById(id);
    if (!r) return;
    r.textContent = '';
    h('p', 'sq-err', r, ERR_TEXT);
  }
  function boot() {
    if (!window.BTSeq || !window.BTSeqData) {
      ['sq-parts-root', 'sq-basic-root', 'sq-equip-root', 'sq-walkin-root', 'sq-builder-root'].forEach(showError);
      return;
    }
    var pr = document.getElementById('sq-parts-root');
    var br = document.getElementById('sq-basic-root');
    var er = document.getElementById('sq-equip-root');
    try { if (pr) initParts(pr); } catch (e) { showError('sq-parts-root'); }
    try {
      if (br) {
        br.textContent = '';
        var bs = splitPanes(br, drawFn('basicDraw') ? function (host) { return window.BTSeqDraw.basicDraw(host, {}); } : null);
        initBasic(bs.grid);
        window.addEventListener('pagehide', bs.destroy);
      }
    } catch (e2) { showError('sq-basic-root'); }
    try { if (er) initEquip(er); } catch (e3) { showError('sq-equip-root'); }
    var wr = document.getElementById('sq-walkin-root');
    try { if (wr) initWalkin(wr); } catch (e5) { showError('sq-walkin-root'); }
    var bl = document.getElementById('sq-builder-root');
    try { if (bl) window.BTSeqBuild.initBuilder(bl); } catch (e4) { showError('sq-builder-root'); }
    refreshPassed();
    window.addEventListener('load', refreshPassed);
    setTimeout(refreshPassed, 1500);
    document.addEventListener('bt:learner', onLearnerChange);
  }

  // defer 스크립트는 DOMContentLoaded 직전에 실행된다. 어느 쪽이든 한 번만 시작한다.
  var started = false;
  function start() { if (started) return; started = true; boot(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
