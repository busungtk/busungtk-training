/* 시퀀스 회로 실습 — 점 · 선 · 부품을 직접 그리는 판(DrawBoard)과 그리기 빌더.
   화면 없이 도는 순수 함수는 BTSeqDraw.ops (node 시험 대상). 파일을 읽는 순간에는 window·document 를 만지지 않는다.
   계산은 window.BTSeqNet(sequence-net.js), 그리기 도우미는 window.BTSeqUI(sequence-ui.js)를 함수가 불릴 때 읽는다.
   설계 정본: docs/sequence-circuit-spec.md 15절 · 약속 파일: 그림 자료 꼴(v 3 · w · h · src · terms · wires · parts · dots, 정본 18.2) */
var BTSeqDraw = (function () {
  'use strict';

  var STEP = 32, OX = 56, OY = 30;          // 점 간격 · 판 왼쪽 여백(전원 단자 이름) · 위 여백
  var ZOOMS = [0.5, 0.75, 1, 1.25, 1.5];
  var RUB_GAP = 6, RUB_TOL = 13, RUB_DEAD = 5;   // 지우개: 끈 자리를 6 마다 짚는다 · 칸의 선에서 13 안쪽을 지운다(누를 때와 같은 폭) · 점에서 5 안쪽은 건너뜀
  var HOLD_MS = 150;   // 손가락: 점을 이만큼 누르고 있어야 끌기가 선이 된다(바로 밀면 페이지 스크롤)
  function coarse() { try { return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches); } catch (e) { return false; } }
  var UNDO_MAX = 30;
  var NAME_MAX = 30, MAX_SAME = 4, MAX_PARTS = 24, MAX_SAVES = 20;
  var DELAYS = [1, 3, 5, 10];
  var WORK_KEY = 'bt-seq-drawbuilder-v1';
  var SAVES_KEY = 'bt-seq-drawbuilder-saves-v1';
  var MODE_KEY = 'bt-seq-mode';
  var ERR_TEXT = '자료를 불러오지 못했습니다. 새로 고침 해 주세요.';
  var UNSTABLE_TEXT = '릴레이가 붙었다 떨어졌다를 되풀이합니다.';
  var AMBER = '#f59e0b';                    // 가열 · 황색 램프(정본 7절의 예외 색)
  var TERMS = ['R', 'S', 'T', 'N'];
  var SIZES = { small: { w: 16, h: 12, text: '작게 16 × 12' }, big: { w: 32, h: 20, text: '크게 32 × 20' } };

  var MSG = {
    axis: '선은 가로나 세로로만 긋습니다.',
    noSpace: '옆에 자리가 없습니다.',
    needPick: '부품 상자에서 넣을 부품을 먼저 고르세요.',
    load3Pt: '3상 부하는 가로로 이웃한 점 세 개에 놓습니다. 점을 누르세요.',
    cellPiece: '이 부품은 선 위의 칸에 놓습니다. 칸을 누르세요.',
    keyCell: '칸에 넣으려면 Shift 를 누른 채 화살표를 누르세요.',
    dotOnly: '네 방향이 만나는 점에만 찍습니다.',
    noLoad: '부하가 하나도 없습니다. 램프나 모터를 그려 넣으세요.',
    noCoil: '코일을 판에 넣지 않은 부품이 있습니다: ',
    noCoilTail: '. 코일이 없으면 접점이 움직이지 않습니다.',
    needName: '회로 이름을 적어 주세요.',
    noParts: '저장할 회로가 없습니다.',
    sameKind: '같은 부품은 4개까지입니다.',
    totalParts: '부품은 모두 24개까지입니다.',
    saveFull: '저장은 20개까지입니다. 안 쓰는 회로를 지운 뒤 저장하세요.',
    confirmReset: '판을 비우고 바꿀까요?',
    noteWire: '점이나 선 위에서 끌면 선이 그어집니다(선 위면 가장 가까운 점부터). 점 · 선을 하나씩 눌러도 이어지고, 선이나 부품이 있는 점에 닿으면 멈춥니다. 부품 · 단자 글자를 누르면 골라서 지울 수 있습니다. 선은 「지우개」를 켜고 누르거나 문질러 지웁니다.',
    noteWireTouch: '점이나 선 위를 잠깐 누르고 있다가 끌면 선이 그어집니다(선 위면 가장 가까운 점부터). 점 · 선을 하나씩 눌러도 이어지고, 선이나 부품이 있는 점에 닿으면 멈춥니다. 부품 · 단자 글자를 누르면 골라서 지울 수 있습니다. 선은 「지우개」를 켜고 누르거나 문질러 지웁니다.',
    notePart: '넣을 칸(선 한 칸)을 누르세요. 넣으면 다시 선 긋기로 돌아갑니다.',
    notePart3: '넣을 점을 누르세요. 가로로 이웃한 점 세 개에 놓이고 넣으면 다시 선 긋기로 돌아갑니다.',
    noteTerm: '단자를 놓을 점을 누르세요. 놓으면 다시 선 긋기로 돌아갑니다.',
    pickCell: '선 한 칸을 골랐습니다. 지우기 단추나 Delete 로 지웁니다.',
    pickTerm: '# 단자를 골랐습니다. 지우기 단추나 Delete 로 지웁니다.',
    pickPartHead: '「',
    pickPartTail: '」 부품을 골랐습니다. 지우기 단추나 Delete 로 지웁니다.',
    termTaken: '그 점에는 이미 # 단자가 있습니다.',
    termMoved: '# 단자를 옮겼습니다.',
    termLoad3: '3상 부하의 U · V · W 점에는 단자를 놓지 않습니다.',
    load3Term: '전원 단자가 있는 점에는 3상 부하를 놓지 않습니다. 단자를 비켜 다른 점에 놓으세요.',
    termRow: '전원 단자',
    needTerms: '전원 단자 # 먼저 놓으세요. 부품 상자 맨 위 「전원 단자」에서 골라 판의 점에 놓습니다.',
    noTerms: '전원 단자를 아직 놓지 않았습니다. 「내 부품」 맨 위 「전원 단자」에서 골라 판의 점에 놓으세요.',
    del: '지우기',
    erase: '지우개',
    noteErase: '지우개가 켜져 있습니다. 선이나 부품 위를 누르거나 문지르면 지나간 칸이 지워집니다(전원 단자는 안 지워짐). 잘못 지웠으면 「되돌리기」. 다 지웠으면 「지우개」를 다시 눌러 끕니다.',
    eraseOn: '지우개를 켰습니다.',
    eraseOff: '지우개를 껐습니다.',
    eraseKey: '지우개는 마우스 · 손가락으로 씁니다. 키보드로는 Shift 와 화살표로 칸을 골라 Delete 로 지웁니다.',
    boardLabel: '회로 그리기 판. 점이나 선 위에서 끌거나 눌러 선을 긋습니다. 화살표로 점을 옮기고 Enter 로 누릅니다. Shift 와 화살표는 그 칸을 고릅니다. 부품이나 단자를 골라 두었으면 그 칸이나 점에 넣습니다. 고른 것은 Delete 로 지우고, 단자 점에서 Delete 를 누르면 그 단자를 지웁니다.'
  };
  // 「R · N 을」 · 「R · S · T 를」: 끝 글자 읽는 소리로 을 · 를
  function namesObj(list) {
    var last = list[list.length - 1];
    return list.join(' · ') + ((last === 'S' || last === 'T') ? ' 를' : ' 을');
  }

  function U() { return window.BTSeqUI; }
  function NET() { return (typeof window !== 'undefined' && window.BTSeqNet) || null; }

  // ───────── 작은 도구 ─────────
  function hasOwn(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
  function isStr(x) { return typeof x === 'string'; }
  function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function isInt(n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function fmt1(n) { return (Math.round(n * 10) / 10).toFixed(1); }

  var CONTACT_KINDS = ['switch', 'push', 'sensor', 'trip', 'relay', 'timer', 'fuse', 'out'];
  var TAG_CIRCLE_KINDS = ['ctrl', 'valve', 'buzzer', 'unit'];   // 동그라미 안에 tag 글자(정본 13.3)
  var LOAD_KINDS = ['lamp', 'heater', 'motor', 'relay', 'timer', 'valve', 'buzzer', 'unit', 'ctrl'];
  var LOAD3_KINDS = ['motor3', 'heater3'];
  function inList(list, x) { return list.indexOf(x) >= 0; }

  // 조각 이름 → { t: 'c' | 'load' | 'load3', dev, k }
  function parseS(s) {
    if (!isStr(s)) return null;
    var i = s.indexOf(':');
    if (i <= 0) return null;
    var head = s.slice(0, i), rest = s.slice(i + 1);
    if (head === 'load' || head === 'load3') return rest ? { t: head, dev: rest } : null;
    var j = s.lastIndexOf(':');
    var k = s.slice(j + 1);
    if (k !== 'a' && k !== 'b' && k !== 'm') return null;
    return { t: 'c', dev: s.slice(0, j), k: k };
  }
  // 조각이 차지하는 것: { kind: 'contact' | 'load' | 'load3', poles, dev(id), def(부품 정의 또는 null), k }
  function partSpan(s, devices) {
    var p = parseS(s);
    if (!p) return null;
    var def = hasOwn(devices, p.dev) ? devices[p.dev] : null;
    if (p.t === 'load3') return { kind: 'load3', poles: 3, dev: p.dev, def: def, k: '' };
    if (p.t === 'load') return { kind: 'load', poles: 1, dev: p.dev, def: def, k: '' };
    var poles = 1;
    if (p.k === 'm') poles = 3;
    else if (p.k === 'a' && def && def.kind === 'switch' && def.poles > 1) poles = Math.min(def.poles | 0, 4);
    return { kind: 'contact', poles: poles, dev: p.dev, def: def, k: p.k };
  }

  function wkey(x1, y1, x2, y2) { return x1 + ',' + y1 + ',' + x2 + ',' + y2; }
  function cellFrom(x, y, dir) {
    return dir === 'v' ? { x1: x, y1: y, x2: x, y2: y + 1 } : { x1: x, y1: y, x2: x + 1, y2: y };
  }
  function ckey(c) { return wkey(c.x1, c.y1, c.x2, c.y2); }
  // 놓인 조각 하나가 차지하는 칸(선 한 칸 단위) 목록. 3상 부하는 점만 차지한다
  function partCellList(part, devices) {
    var sp = partSpan(part.s, devices);
    if (!sp || sp.kind === 'load3') return [];
    var out = [];
    for (var k = 0; k < sp.poles; k++) {
      out.push(part.d === 'v' ? cellFrom(part.x + k, part.y, 'v') : cellFrom(part.x, part.y + k, 'h'));
    }
    return out;
  }
  function partCells(part, devices) { return partCellList(part, devices).map(ckey); }
  function partPoints(part, devices) {
    var sp = partSpan(part.s, devices);
    if (!sp) return [];
    if (sp.kind === 'load3') return [[part.x, part.y], [part.x + 1, part.y], [part.x + 2, part.y]];
    var out = [];
    partCellList(part, devices).forEach(function (c) { out.push([c.x1, c.y1]); out.push([c.x2, c.y2]); });
    return out;
  }

  // ───────── 그림 자료 ─────────
  // 그림 꼴 v 3(정본 18.2): 전원 단자를 terms 에 적는다. src = 이 판에서 쓸 수 있는 단자 이름. 새 판에는 단자가 없다
  function emptyDrawing(w, hh, src) {
    return { v: 3, w: w, h: hh, src: (src || ['R', 'N']).slice(), terms: [], wires: [], dots: [], parts: [] };
  }
  // 사본. 옛 꼴(v 1 · 2) 그림이 들어와도 단자 자리를 terms 로 옮겨 v 3 으로 낸다
  function copyD(d) {
    return {
      v: 3, w: d.w, h: d.h, src: d.src.slice(),
      terms: termPts(d).map(function (t) { return { name: t.name, x: t.x, y: t.y }; }),
      wires: d.wires.slice(), dots: (d.dots || []).slice(),
      parts: d.parts.map(function (p) { return { s: p.s, x: p.x, y: p.y, d: p.d }; })
    };
  }
  // 전원 단자 자리. 계산 쪽(BTSeqNet.termPoints)이 있으면 그것을, 없으면 같은 규칙의 아래 함수를 쓴다.
  // v 3 = terms(이름 R · S · T · N, 이름 · 점 겹침 없음, 판 안). 옛 꼴: v 2 이고 src 가 정확히 R · N 이면 R 왼쪽 위 · N 오른쪽 위,
  // 그 밖은 src 순서대로 왼쪽 세로 (0, i)
  function termPointsLocal(d) {
    d = isObj(d) ? d : {};
    if (d.v === 3) {
      var out = [], byName = {}, byPt = {}, sized = isInt(d.w) && isInt(d.h);
      (Array.isArray(d.terms) ? d.terms : []).forEach(function (t) {
        if (!isObj(t) || !inList(TERMS, t.name) || !isInt(t.x) || !isInt(t.y)) return;
        if (t.x < 0 || t.y < 0 || (sized && (t.x >= d.w || t.y >= d.h))) return;
        var pk = t.x + ',' + t.y;
        if (byName[t.name] || byPt[pk]) return;
        byName[t.name] = true; byPt[pk] = true;
        out.push({ name: t.name, x: t.x, y: t.y });
      });
      return out;
    }
    var src = Array.isArray(d.src) ? d.src : ['R', 'N'];
    if (d.v === 2 && src.length === 2 && src[0] === 'R' && src[1] === 'N') {
      return [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: (isInt(d.w) ? d.w : 1) - 1, y: 0 }];
    }
    return src.map(function (name, i) { return { name: name, x: 0, y: i }; });
  }
  function termPts(d) {
    var N = NET();
    if (N && typeof N.termPoints === 'function') {
      try { return N.termPoints(d); } catch (e) { /* 아래 대체 함수로 */ }
    }
    return termPointsLocal(d);
  }
  function termAt(d, x, y) {
    var found = null;
    termPts(d).forEach(function (t) { if (t.x === x && t.y === y) found = t; });
    return found;
  }
  // 단자 이름 글자 자리: 점 왼쪽이 기본. 왼쪽 칸에 선이나 부품이 있으면 위 → 아래 → 오른쪽 순으로 비어 있는 쪽.
  // → { x, y(글자 바닥선), anchor, box: { x1, x2, y1, y2 } } (viewBox 좌표, 누르면 단자가 골라지는 자리)
  function termLabel(d, t, devices) {
    var px = OX + t.x * STEP, py = OY + t.y * STEP, tw = tagW(t.name);
    var has = {};
    d.wires.forEach(function (k) { has[k] = true; });
    d.parts.forEach(function (p) { partCells(p, devices || {}).forEach(function (k) { has[k] = true; }); });
    var left = t.x > 0 && has[wkey(t.x - 1, t.y, t.x, t.y)];
    var up = t.y > 0 && has[wkey(t.x, t.y - 1, t.x, t.y)];
    var dn = has[wkey(t.x, t.y, t.x, t.y + 1)];
    var right = has[wkey(t.x, t.y, t.x + 1, t.y)];
    var side = !left ? 'l' : !up ? 'u' : !dn ? 'd' : !right ? 'r' : 'l';
    var o;
    if (side === 'l') o = { x: px - 11, y: py + 4, anchor: 'end', box: { x1: px - 11 - tw, x2: px - 11, y1: py - 6, y2: py + 5 } };
    else if (side === 'r') o = { x: px + 11, y: py + 4, anchor: 'start', box: { x1: px + 11, x2: px + 11 + tw, y1: py - 6, y2: py + 5 } };
    else if (side === 'u') o = { x: px, y: py - 11, anchor: 'middle', box: { x1: px - tw / 2, x2: px + tw / 2, y1: py - 21, y2: py - 10 } };
    else o = { x: px, y: py + 21, anchor: 'middle', box: { x1: px - tw / 2, x2: px + tw / 2, y1: py + 11, y2: py + 22 } };
    return o;
  }

  function inBoard(d, x, y) { return x >= 0 && y >= 0 && x < d.w && y < d.h; }
  function cellInBoard(d, c) { return inBoard(d, c.x1, c.y1) && inBoard(d, c.x2, c.y2); }

  // 선 네 칸(위 · 아래 · 왼쪽 · 오른쪽)이 모두 있는 점인가
  function fourWires(wires, x, y) {
    var set = {};
    wires.forEach(function (k) { set[k] = true; });
    return !!(set[wkey(x - 1, y, x, y)] && set[wkey(x, y, x + 1, y)] && set[wkey(x, y - 1, x, y)] && set[wkey(x, y, x, y + 1)]);
  }
  function pruneDots(d) {
    var seen = {}, out = [];
    (d.dots || []).forEach(function (k) {
      if (!isStr(k) || !/^[0-9]+,[0-9]+$/.test(k)) return;
      var n = k.split(',').map(Number);
      var key = n[0] + ',' + n[1];   // '02,2' 같은 꼴은 '2,2' 로 다시 적는다(계산과 같은 키)
      if (seen[key] || !inBoard(d, n[0], n[1]) || !fourWires(d.wires, n[0], n[1])) return;
      seen[key] = true;
      out.push(key);
    });
    d.dots = out;
    return d;
  }
  // 접속점 찍기 · 빼기
  function toggleDot(d, x, y) {
    if (!inBoard(d, x, y)) return res(d, false);
    var k = x + ',' + y, nd = copyD(d), i = nd.dots.indexOf(k);
    if (i >= 0) { nd.dots.splice(i, 1); return res(nd, true); }
    if (!fourWires(nd.wires, x, y)) return res(d, false, MSG.dotOnly);
    nd.dots.push(k);
    return res(nd, true);
  }

  // 저장값 정리(약속 파일 3절 clean 과 같은 규칙). opts = { devices, pieces(허용 조각 목록), w, h, src }
  function cleanDrawing(raw, opts) {
    opts = opts || {};
    var given = isObj(raw);   // 그림이 없으면 단자 없는 빈 판
    raw = given ? raw : {};
    var devices = isObj(opts.devices) ? opts.devices : null;
    var w = isInt(opts.w) ? opts.w : (isInt(raw.w) ? raw.w : 16);
    var hh = isInt(opts.h) ? opts.h : (isInt(raw.h) ? raw.h : 12);
    w = Math.max(2, Math.min(64, w));
    hh = Math.max(2, Math.min(64, hh));
    var src = [];
    (Array.isArray(opts.src) ? opts.src : (Array.isArray(raw.src) ? raw.src : ['R', 'N'])).forEach(function (n) {
      if (inList(TERMS, n) && src.indexOf(n) < 0) src.push(n);
    });
    if (!src.length) src = ['R', 'N'];
    // BTSeqNet.clean 과 같은 규칙: 늘 v 3. 옛 꼴(v 1 · 2)은 그 그림 자신의 크기 · 꼴 · 단자 이름으로 구한 자리에 단자를 놓는다
    var out = emptyDrawing(w, hh, src);
    var oldTerms = raw.v === 3
      ? termPointsLocal({ v: 3, terms: raw.terms })
      : termPointsLocal({ v: raw.v, w: isInt(raw.w) ? raw.w : w, src: Array.isArray(raw.src) ? raw.src : ['R', 'N'] });
    var tName = {}, tPt = {};
    if (given) oldTerms.forEach(function (t) {
      var pk = t.x + ',' + t.y;
      if (src.indexOf(t.name) < 0 || !inBoard(out, t.x, t.y) || tName[t.name] || tPt[pk]) return;
      tName[t.name] = true; tPt[pk] = true;
      out.terms.push({ name: t.name, x: t.x, y: t.y });
    });
    var allowed = null;
    if (Array.isArray(opts.pieces)) {
      allowed = {};
      opts.pieces.forEach(function (p) { var s = isStr(p) ? p : (p && p.s); if (isStr(s)) allowed[s] = true; });
    }
    function goodS(s) {
      var p = parseS(s);
      if (!p) return false;
      if (allowed && !allowed[s]) return false;
      if (!devices) return true;
      if (!hasOwn(devices, p.dev)) return false;
      var d = devices[p.dev];
      if (p.t === 'load3') return inList(LOAD3_KINDS, d.kind);
      if (p.t === 'load') return inList(LOAD_KINDS, d.kind);
      if (!inList(CONTACT_KINDS, d.kind)) return false;
      if (p.k === 'b' && (d.kind === 'fuse' || d.kind === 'out')) return false;
      if (p.k === 'b' && d.kind === 'switch' && d.poles > 1) return false;
      if (p.k === 'm') return (d.kind === 'relay' || d.kind === 'trip') && d.main === 3;
      return true;
    }

    // 조각: 판 안 · 겹침 · 하나뿐인 부하
    var cellTaken = {}, ptTaken = {}, loadSeen = {};
    (Array.isArray(raw.parts) ? raw.parts : []).forEach(function (p) {
      if (!isObj(p) || !isInt(p.x) || !isInt(p.y) || !goodS(p.s)) return;
      var sp = partSpan(p.s, devices || {});
      var dir = sp.kind === 'load3' ? 'h' : p.d;
      if (dir !== 'h' && dir !== 'v') return;
      var part = { s: p.s, x: p.x, y: p.y, d: dir };
      if (sp.kind !== 'contact') {
        if (loadSeen[p.s]) return;
      }
      if (sp.kind === 'load3') {
        if (p.y < 0 || p.y >= hh || p.x < 0 || p.x + 2 >= w) return;
        var pts = [p.x + ',' + p.y, (p.x + 1) + ',' + p.y, (p.x + 2) + ',' + p.y];
        if (pts.some(function (k) { return ptTaken[k]; })) return;
        pts.forEach(function (k) { ptTaken[k] = true; });
      } else {
        var cs = partCellList(part, devices || {});
        if (!cs.every(function (c) { return cellInBoard(out, c); })) return;
        var keys = cs.map(ckey);
        if (keys.some(function (k) { return cellTaken[k]; })) return;
        keys.forEach(function (k) { cellTaken[k] = true; });
      }
      if (sp.kind !== 'contact') loadSeen[p.s] = true;
      out.parts.push(part);
    });

    // 선: 모양 · 이웃한 점 · 판 안 · 중복 · 조각이 차지한 칸이 아닌 것
    var seen = {};
    (Array.isArray(raw.wires) ? raw.wires : []).forEach(function (s) {
      if (!isStr(s) || !/^\d+,\d+,\d+,\d+$/.test(s)) return;
      var n = s.split(',').map(Number);
      var a = [n[0], n[1]], b = [n[2], n[3]];
      if (a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])) { var t = a; a = b; b = t; }
      if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1) return;
      if (!inBoard(out, a[0], a[1]) || !inBoard(out, b[0], b[1])) return;
      var key = wkey(a[0], a[1], b[0], b[1]);
      if (seen[key] || cellTaken[key]) return;
      seen[key] = true;
      out.wires.push(key);
    });
    out.dots = (Array.isArray(raw.dots) ? raw.dots : []).slice();
    pruneDots(out);
    return out;
  }
  // 약속 파일의 BTSeqNet.clean 이 있으면 그것을, 없으면 같은 규칙의 위 함수를 쓴다
  function clean(raw, opts) {
    var N = NET();
    if (N && typeof N.clean === 'function') {
      try {
        var cd = N.clean(raw, opts);
        if (cd && !Array.isArray(cd.dots)) { cd.dots = (isObj(raw) && Array.isArray(raw.dots)) ? raw.dots.slice() : []; pruneDots(cd); }
        return cd;
      } catch (e) { /* 아래 정리로 */ }
    }
    return cleanDrawing(raw, opts);
  }

  // ───────── 판 고치기 (순수 함수) ─────────
  function res(d, changed, msg) { return { drawing: d, msg: msg || '', changed: !!changed }; }

  // 점 a 에서 점 b 까지 같은 가로줄 · 세로줄이면 한 칸씩 선을 놓는다(이미 선이나 부품이 있는 칸은 건너뜀)
  function addWire(d, a, b, devices) {
    if (!a || !b) return res(d, false);
    if (a[0] !== b[0] && a[1] !== b[1]) return res(d, false, MSG.axis);
    if (!inBoard(d, a[0], a[1]) || !inBoard(d, b[0], b[1])) return res(d, false);
    if (a[0] === b[0] && a[1] === b[1]) return res(d, false);
    var nd = copyD(d);
    var have = {};
    nd.wires.forEach(function (k) { have[k] = true; });
    nd.parts.forEach(function (p) {
      partCells(p, devices || {}).forEach(function (k) { have[k] = true; });
      // 3상 부하의 U · V · W 사이에는 선을 놓지 않는다(놓으면 상끼리 바로 이어져 단락)
      var sp = partSpan(p.s, devices || {});
      if (sp && sp.kind === 'load3') { have[wkey(p.x, p.y, p.x + 1, p.y)] = true; have[wkey(p.x + 1, p.y, p.x + 2, p.y)] = true; }
    });
    var dx = Math.sign(b[0] - a[0]), dy = Math.sign(b[1] - a[1]);
    var x = a[0], y = a[1], added = 0;
    while (x !== b[0] || y !== b[1]) {
      var nx = x + dx, ny = y + dy;
      var key = (nx < x || ny < y) ? wkey(nx, ny, x, y) : wkey(x, y, nx, ny);
      if (!have[key]) { have[key] = true; nd.wires.push(key); added++; }
      x = nx; y = ny;
    }
    return added ? res(nd, true) : res(d, false);
  }

  // 점 a 에서 점 b 까지. 같은 줄이 아니면 L자 두 다리(움직임이 큰 축 먼저, 같으면 가로 먼저)로 놓는다
  function lWire(d, a, b, devices) {
    if (!a || !b) return res(d, false);
    if (a[0] === b[0] || a[1] === b[1]) return addWire(d, a, b, devices);
    var corner = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? [b[0], a[1]] : [a[0], b[1]];
    var r1 = addWire(d, a, corner, devices);
    var r2 = addWire(r1.drawing, corner, b, devices);
    return res(r2.drawing, r1.changed || r2.changed);
  }
  // 이 점에 이미 선 · 전원 단자 · 부품 끝 · 접속점 중 하나가 있는가(점을 눌러 잇다가 닿으면 멈추는 판정)
  function autoStop(d, devices, p) {
    var x = p[0], y = p[1];
    if (termAt(d, x, y)) return true;
    if ((d.dots || []).indexOf(x + ',' + y) >= 0) return true;
    var hit = d.wires.some(function (k) {
      var n = k.split(',').map(Number);
      return (n[0] === x && n[1] === y) || (n[2] === x && n[3] === y);
    });
    if (hit) return true;
    return d.parts.some(function (q) {
      return partPoints(q, devices).some(function (pt) { return pt[0] === x && pt[1] === y; });
    });
  }
  // 칸(또는 3상 부하 몸통 · 점 · 단자 글자)을 눌렀을 때 고르는 것:
  // { kind: 'cell', x, y, dir }(선 한 칸, 정본 20절) | { kind: 'part', i } | { kind: 'term', name, x, y } | null.
  // target = { kind: 'cell', x, y, dir } | { kind: 'part', i } | { kind: 'pt', x, y }(3상 부하의 U · V · W 점) | { kind: 'term', name }
  function pickAt(d, devices, target) {
    if (!target) return null;
    if (target.kind === 'part') return (target.i >= 0 && target.i < d.parts.length) ? { kind: 'part', i: target.i } : null;
    if (target.kind === 'term') {
      var tf = null;
      termPts(d).forEach(function (t) { if (t.name === target.name) tf = t; });
      return tf ? { kind: 'term', name: tf.name, x: tf.x, y: tf.y } : null;
    }
    var i;
    if (target.kind === 'pt') {
      for (i = 0; i < d.parts.length; i++) {
        var sp = partSpan(d.parts[i].s, devices);
        if (sp && sp.kind === 'load3' && d.parts[i].y === target.y && target.x >= d.parts[i].x && target.x <= d.parts[i].x + 2) return { kind: 'part', i: i };
      }
      return null;
    }
    if (target.kind !== 'cell') return null;
    var dir = target.dir === 'v' ? 'v' : 'h';
    var key = ckey(cellFrom(target.x, target.y, dir));
    if (d.wires.indexOf(key) >= 0) return { kind: 'cell', x: target.x, y: target.y, dir: dir };
    for (i = 0; i < d.parts.length; i++) {
      if (partCells(d.parts[i], devices).indexOf(key) >= 0) return { kind: 'part', i: i };
    }
    return null;
  }
  // 고른 것을 둘러싸는 사각형(viewBox 좌표). 없으면 null
  function pickBox(d, devices, pick) {
    if (!pick) return null;
    var PAD = 8;
    function px(x) { return OX + x * STEP; }
    function py(y) { return OY + y * STEP; }
    if (pick.kind === 'cell') {
      var c = cellFrom(pick.x, pick.y, pick.dir);
      return { x: px(c.x1) - PAD, y: py(c.y1) - PAD, w: px(c.x2) - px(c.x1) + 2 * PAD, h: py(c.y2) - py(c.y1) + 2 * PAD };
    }
    if (pick.kind === 'term') {
      var tt = termAt(d, pick.x, pick.y);
      if (!tt || tt.name !== pick.name) return null;
      var lb = termLabel(d, tt, devices).box;
      var bx1 = Math.min(lb.x1, px(tt.x) - 7) - 4, bx2 = Math.max(lb.x2, px(tt.x) + 7) + 4;
      var by1 = Math.min(lb.y1, py(tt.y) - 7) - 4, by2 = Math.max(lb.y2, py(tt.y) + 7) + 4;
      return { x: bx1, y: by1, w: bx2 - bx1, h: by2 - by1 };
    }
    var p = d.parts[pick.i];
    var sp = p && partSpan(p.s, devices);
    if (!sp) return null;
    if (sp.kind === 'load3') return { x: px(p.x) - 12 - 2, y: py(p.y) - PAD, w: 2 * STEP + 24 + 4, h: 46 + 2 * PAD };
    var cs = partCellList(p, devices);
    var x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    cs.forEach(function (c2) {
      x1 = Math.min(x1, c2.x1); y1 = Math.min(y1, c2.y1); x2 = Math.max(x2, c2.x2); y2 = Math.max(y2, c2.y2);
    });
    return { x: px(x1) - PAD, y: py(y1) - PAD, w: px(x2) - px(x1) + 2 * PAD, h: py(y2) - py(y1) + 2 * PAD };
  }
  // 가로 부품의 이름 글자를 부품 아래로 내릴까: 바로 위 칸(같은 x, y-1 의 가로 칸)에 다른 부품이 있으면 그렇다
  function labelBelow(d, devices, p) {
    if (!p || p.d === 'v') return false;
    var sp = partSpan(p.s, devices);
    if (!sp || sp.kind === 'load3') return false;
    var key = ckey(cellFrom(p.x, p.y - 1, 'h'));
    return d.parts.some(function (q) { return q !== p && partCells(q, devices).indexOf(key) >= 0; });
  }
  // 글자 폭 어림(11px 글씨: 한글은 11, 영문 · 숫자 · 기호는 6.4)
  function tagW(txt) {
    var w = 0;
    for (var i = 0; i < txt.length; i++) w += txt.charCodeAt(i) > 127 ? 11 : 6.4;
    return w;
  }
  function overlap(a, b) {
    var w = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1), hh = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1);
    return w > 0 && hh > 0 ? w * hh : 0;
  }
  // 가로 부품의 이름 글자를 위 · 아래 어디에 쓸지 고른다 → { 조각 번호: true(아래) }.
  // 위 줄부터 · 왼쪽부터 차례로 정한다. 위에 써서 먼저 놓은 글자나 다른 부품 몸통과 겹치지 않으면 위,
  // 겹치면 겹치는 넓이(글자끼리는 3배로 친다)가 더 작은 쪽.
  function labelSides(d, devices) {
    var px = function (x) { return OX + x * STEP; };
    var py = function (y) { return OY + y * STEP; };
    var bodies = [], placed = [], items = [], below = {};
    // 전원 단자 이름 글자(기본은 점 왼쪽) 자리를 먼저 잡는다 — 옆 칸 부품 이름이 R · N 을 덮지 않게
    termPts(d).forEach(function (t) { placed.push(termLabel(d, t, devices).box); });
    d.parts.forEach(function (p, i) {
      var sp = partSpan(p.s, devices);
      if (!sp) return;
      if (sp.kind === 'load3') {
        bodies.push({ i: i, x1: px(p.x) - 12, x2: px(p.x + 2) + 12, y1: py(p.y), y2: py(p.y) + 46 });
        return;
      }
      var cells = partCellList(p, devices);
      cells.forEach(function (c) {
        var cx = (px(c.x1) + px(c.x2)) / 2, cy = (py(c.y1) + py(c.y2)) / 2;
        var hw = 11, hh = 11;   // 몸통(접점 막대 · 동그라미)만. 양옆 짧은 선은 가운데 높이라 글자와 안 만난다
        bodies.push({ i: i, x1: cx - hw, x2: cx + hw, y1: cy - hh, y2: cy + hh });
      });
      var def = sp.def || {};
      var name = tagInside(def) ? '' : String(def.tag || def.label || sp.dev);
      if (!name) return;
      var w = tagW(name), last = cells[cells.length - 1], first = cells[0];
      if (p.d === 'v') {   // 세로 부품 글자는 늘 오른쪽 — 자리를 먼저 잡아 둔다
        var lx = (px(last.x1) + px(last.x2)) / 2 + 16, ly = (py(last.y1) + py(last.y2)) / 2 + 4;
        placed.push({ x1: lx, x2: lx + w, y1: ly - 9, y2: ly + 2 });
        return;
      }
      items.push({ i: i, w: w, first: first, last: last, y: first.y1, x: first.x1 });
    });
    items.sort(function (a, b) { return a.y - b.y || a.x - b.x; });
    items.forEach(function (it) {
      var ax = (px(it.first.x1) + px(it.first.x2)) / 2, ay = py(it.first.y1) - 14;
      var bx = (px(it.last.x1) + px(it.last.x2)) / 2, by = py(it.last.y1) + 26;
      var up = { x1: ax - it.w / 2, x2: ax + it.w / 2, y1: ay - 9, y2: ay + 2 };
      var dn = { x1: bx - it.w / 2, x2: bx + it.w / 2, y1: by - 9, y2: by + 2 };
      function score(b2) {
        var s = 0;
        placed.forEach(function (q) { s += 3 * overlap(q, b2); });
        bodies.forEach(function (q) { if (q.i !== it.i) s += overlap(q, b2); });
        return s;
      }
      var su = score(up);
      var useDn = su > 0 && score(dn) < su;
      if (useDn) below[it.i] = true;
      placed.push(useDn ? dn : up);
    });
    return below;
  }

  // 조각을 놓는다. target = { kind: 'cell', x, y, dir: 'h' | 'v' }(선 한 칸) 또는 { kind: 'pt', x, y }(3상 부하)
  function placePart(d, devices, s, target, opts) {
    var sp = partSpan(s, devices);
    if (!sp || !sp.def || !target) return res(d, false);
    var nd = copyD(d);
    var movedLabel = '';
    var label = (sp.def && sp.def.label) || sp.dev;
    var i;

    if (sp.kind === 'load3') {
      if (target.kind !== 'pt') return res(d, false, MSG.load3Pt);
      var x3 = target.x, y3 = target.y;
      if (!isInt(x3) || !isInt(y3) || x3 < 0 || y3 < 0 || y3 >= nd.h || x3 >= nd.w) return res(d, false);
      if (x3 + 2 >= nd.w) return res(d, false, MSG.noSpace);
      // 단자가 있는 점은 U · V · W 자리로 쓰지 않는다(반대 방향은 placeTerm 이 막는다)
      if (nd.terms.some(function (t) { return t.y === y3 && t.x >= x3 && t.x <= x3 + 2; })) return res(d, false, MSG.load3Term);
      for (i = 0; i < nd.parts.length; i++) {
        if (nd.parts[i].s === s && nd.parts[i].x === x3 && nd.parts[i].y === y3) return res(d, false);
      }
      nd.parts = nd.parts.filter(function (p) {
        if (p.s === s) { movedLabel = label; return false; }
        var ps = partSpan(p.s, devices);
        return !(ps && ps.kind === 'load3' && p.y === y3 && Math.abs(p.x - x3) < 3);
      });
      nd.parts.push({ s: s, x: x3, y: y3, d: 'h' });
      // U · V · W 사이에 있던 가로선은 부하가 대신한다(두 끝 부품을 선 위에 놓을 때와 같게)
      var inner = [wkey(x3, y3, x3 + 1, y3), wkey(x3 + 1, y3, x3 + 2, y3)];
      nd.wires = nd.wires.filter(function (k) { return inner.indexOf(k) === -1; });
      pruneDots(nd);
      return res(nd, true, movedLabel ? moved(movedLabel) : '');
    }

    if (target.kind !== 'cell') return res(d, false, MSG.cellPiece);
    var dir = target.dir === 'v' ? 'v' : 'h';
    var x = target.x, y = target.y;
    if (!isInt(x) || !isInt(y)) return res(d, false);
    var part = { s: s, x: x, y: y, d: dir };
    var cells = partCellList(part, devices);
    if (!cells.length || !cellInBoard(d, cells[0])) return res(d, false);
    if (!cells.every(function (c) { return cellInBoard(d, c); })) return res(d, false, MSG.noSpace);
    for (i = 0; i < nd.parts.length; i++) {
      var q = nd.parts[i];
      if (q.s === s && q.x === x && q.y === y && q.d === dir) return res(d, false);
    }
    var keys = {};
    cells.forEach(function (c) { keys[ckey(c)] = true; });
    nd.wires = nd.wires.filter(function (k) { return !keys[k]; });
    nd.parts = nd.parts.filter(function (p) {
      var pcs = partCells(p, devices);
      if (pcs.some(function (k) { return keys[k]; })) return false;
      if (sp.kind === 'load' && p.s === s) { movedLabel = label; return false; }
      return true;
    });
    nd.parts.push(part);
    pruneDots(nd);
    return res(nd, true, movedLabel ? moved(movedLabel) : '');
  }
  function moved(label) { return '「' + label + '」는 하나뿐인 부품이라 자리를 옮겼습니다.'; }

  // 전원 단자를 점 (x, y)에 놓는다(정본 18.2). 이 판에서 쓸 수 있는 이름(src)만, 이름마다 하나 — 다시 놓으면 옮긴다.
  // 다른 단자가 있는 점 · 3상 부하의 U · V · W 점에는 못 놓는다
  function placeTerm(d, devices, name, x, y) {
    if (!inList(d.src || [], name) || !isInt(x) || !isInt(y) || !inBoard(d, x, y)) return res(d, false);
    var nd = copyD(d), here = null, had = false;
    nd.terms.forEach(function (t) {
      if (t.x === x && t.y === y) here = t;
      if (t.name === name) had = true;
    });
    if (here && here.name === name) return res(d, false);
    if (here) return res(d, false, MSG.termTaken.replace('#', here.name));
    var onLoad3 = nd.parts.some(function (p) {
      var sp = partSpan(p.s, devices || {});
      return sp && sp.kind === 'load3' && p.y === y && x >= p.x && x <= p.x + 2;
    });
    if (onLoad3) return res(d, false, MSG.termLoad3);
    nd.terms = nd.terms.filter(function (t) { return t.name !== name; });
    nd.terms.push({ name: name, x: x, y: y });
    nd.terms.sort(function (a, b) { return TERMS.indexOf(a.name) - TERMS.indexOf(b.name); });
    return res(nd, true, had ? MSG.termMoved.replace('#', name) : '');
  }
  // 이 판에서 아직 놓지 않은 단자 이름(src 순서). need 를 주면 그 이름만 본다(워크인 ①~③ 은 R · N 만)
  function missingTerms(d, need) {
    var have = {};
    termPts(d).forEach(function (t) { have[t.name] = true; });
    return (d.src || []).filter(function (n) { return !have[n] && (!need || inList(need, n)); });
  }

  // 지우기. target = { kind: 'cell', x, y, dir }(선 한 칸, 부품이 든 칸이면 그 부품)
  //   | { kind: 'pt', x, y }(3상 부하) | { kind: 'part', i } | { kind: 'term', name }
  function erase(d, devices, target) {
    if (!target) return res(d, false);
    var nd = copyD(d);
    if (target.kind === 'term') {
      var before = nd.terms.length;
      nd.terms = nd.terms.filter(function (t) { return t.name !== target.name; });
      return nd.terms.length < before ? res(nd, true) : res(d, false);
    }
    if (target.kind === 'part') {
      if (!(target.i >= 0 && target.i < nd.parts.length)) return res(d, false);
      nd.parts.splice(target.i, 1);
      return res(nd, true);
    }
    if (target.kind === 'pt') {
      for (var i = 0; i < nd.parts.length; i++) {
        var p = nd.parts[i], sp = partSpan(p.s, devices);
        if (sp && sp.kind === 'load3' && p.y === target.y && target.x >= p.x && target.x <= p.x + 2) {
          nd.parts.splice(i, 1);
          return res(nd, true);
        }
      }
      return res(d, false);
    }
    if (target.kind === 'cell') {
      var key = ckey(cellFrom(target.x, target.y, target.dir === 'v' ? 'v' : 'h'));
      var wi = nd.wires.indexOf(key);
      if (wi >= 0) { nd.wires.splice(wi, 1); pruneDots(nd); return res(nd, true); }
      for (var j = 0; j < nd.parts.length; j++) {
        if (partCells(nd.parts[j], devices).indexOf(key) >= 0) { nd.parts.splice(j, 1); return res(nd, true); }
      }
    }
    return res(d, false);
  }

  // 판 좌표 b(viewBox) 에서 가장 가까운 칸 → { kind: 'cell', x, y, dir } | null. tol 을 주면 칸의 선에서 tol 안쪽만
  function cellNear(d, b, tol) {
    var fx = (b.x - OX) / STEP, fy = (b.y - OY) / STEP;
    var hx = Math.floor(fx), hy = Math.round(fy);
    var vx = Math.round(fx), vy = Math.floor(fy);
    var dh = Math.hypot(fx - (hx + 0.5), fy - hy), dv = Math.hypot(fx - vx, fy - (vy + 0.5));
    var c = dh <= dv ? { kind: 'cell', x: hx, y: hy, dir: 'h' } : { kind: 'cell', x: vx, y: vy, dir: 'v' };
    if (!cellInBoard(d, cellFrom(c.x, c.y, c.dir))) return null;
    if (tol && (c.dir === 'h' ? Math.abs(fy - c.y) : Math.abs(fx - c.x)) * STEP > tol) return null;
    return c;
  }
  // 판 좌표 b 가 3상 부하 몸통 안이면 → { kind: 'part', i } | null
  function load3Under(d, devices, b) {
    for (var i = 0; i < d.parts.length; i++) {
      var p = d.parts[i], sp = partSpan(p.s, devices || {});
      if (!sp || sp.kind !== 'load3') continue;
      var x0 = OX + p.x * STEP - 12, x1 = OX + (p.x + 2) * STEP + 12, y0 = OY + p.y * STEP + 10;
      if (b.x >= x0 && b.x <= x1 && b.y >= y0 && b.y <= y0 + 36) return { kind: 'part', i: i };
    }
    return null;
  }
  // 지우개가 판 좌표 p 에서 지울 것 → { kind: 'part', i }(3상 부하 몸통) | { kind: 'cell', x, y, dir } | null.
  // 점 바로 위(RUB_DEAD 안쪽)는 어느 칸인지 모호해 건너뛴다. 그 밖은 가로 · 세로 두 칸 가운데 선에서 RUB_TOL 안쪽이고
  // 실제로 선이나 부품이 든 칸을, 둘 다면 선에 더 가까운 쪽을 고른다(점 가까이를 가로질러도 선을 놓치지 않게)
  function rubTarget(d, devices, p) {
    var l3 = load3Under(d, devices, p);
    if (l3) return l3;
    var fx = (p.x - OX) / STEP, fy = (p.y - OY) / STEP;
    var gx = Math.round(fx), gy = Math.round(fy);
    if (Math.abs(fx - gx) * STEP <= RUB_DEAD && Math.abs(fy - gy) * STEP <= RUB_DEAD) return null;
    var best = null, bestD = Infinity;
    [{ kind: 'cell', x: Math.floor(fx), y: gy, dir: 'h', dist: Math.abs(fy - gy) * STEP },
     { kind: 'cell', x: gx, y: Math.floor(fy), dir: 'v', dist: Math.abs(fx - gx) * STEP }].forEach(function (c) {
      if (c.dist > RUB_TOL || c.dist >= bestD) return;
      if (!cellInBoard(d, cellFrom(c.x, c.y, c.dir)) || !pickAt(d, devices, c)) return;   // 선도 부품도 없는 칸
      best = { kind: 'cell', x: c.x, y: c.y, dir: c.dir };
      bestD = c.dist;
    });
    return best;
  }
  // 선 위를 누른 자리 b → 그 선에서 가장 가까운 점 { kind: 'pt', x, y } | null (정본 21절 — 선 위를 눌러도 선 긋기가 시작된다).
  // 가로 줄(선에서 RUB_TOL 안쪽)이나 세로 줄 가운데 실제로 선이 든 칸 위면, 가장 가까운 점은 어느 쪽이든 반올림한 점 하나다.
  // 점 바로 위(정수 자리)면 그 점 양쪽 칸을 다 본다. 부품 칸은 보지 않는다(부품은 누르면 고르기)
  function wirePointAt(d, b) {
    if (!d || !b) return null;
    var fx = (b.x - OX) / STEP, fy = (b.y - OY) / STEP, gx = Math.round(fx), gy = Math.round(fy);
    function has(x, y, dir) { return d.wires.indexOf(ckey(cellFrom(x, y, dir))) >= 0; }
    var onH = Math.abs(fy - gy) * STEP <= RUB_TOL && (has(Math.floor(fx), gy, 'h') || has(Math.ceil(fx) - 1, gy, 'h'));
    var onV = Math.abs(fx - gx) * STEP <= RUB_TOL && (has(gx, Math.floor(fy), 'v') || has(gx, Math.ceil(fy) - 1, 'v'));
    return (onH || onV) ? { kind: 'pt', x: gx, y: gy } : null;
  }
  // 지우개(정본 20절): 판 좌표 a 에서 b 까지 문지른 자리의 선 칸과 부품을 지운다. 전원 단자는 지우지 않는다.
  // 빨리 끌어 움직임 사이가 멀어도 RUB_GAP 마다 짚어 칸을 건너뛰지 않는다.
  // 무엇을 지울지는 끌기를 시작한 판(base, 없으면 d)을 보고 고른다 — 방금 지운 칸 옆의 다른 선이 「가장 가까운 선」이 되어 딸려 지워지지 않게
  function rub(d, devices, a, b, base) {
    if (!d || !a || !b) return res(d, false);
    base = base || d;
    var n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / RUB_GAP));
    var cur = d, changed = false;
    for (var i = 0; i <= n; i++) {
      var p = { x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n };
      var t = rubTarget(base, devices, p);
      if (!t) continue;
      if (t.kind === 'part') t = { kind: 'pt', x: base.parts[t.i].x, y: base.parts[t.i].y };   // 3상 부하는 자리로(지우는 동안 번호가 밀리므로)
      var r = erase(cur, devices, t);
      if (r.changed) { cur = r.drawing; changed = true; }
    }
    return res(cur, changed);
  }

  // 되돌리기: 판 사본(글자)을 30번까지 쌓는다
  function pushUndo(past, d) { return past.concat([JSON.stringify(d)]).slice(-UNDO_MAX); }
  function popUndo(past) {
    if (!past.length) return null;
    return { drawing: JSON.parse(past[past.length - 1]), past: past.slice(0, -1) };
  }

  // 점 하나에 닿은 것을 말로: 「가로 5 · 세로 3 · 선 2개 · 52C 코일」
  function describe(d, devices, x, y) {
    var out = ['가로 ' + (x + 1), '세로 ' + (y + 1)];
    var term = termAt(d, x, y);
    if (term) out.push('전원 단자 ' + term.name);
    var wn = 0;
    d.wires.forEach(function (k) {
      var n = k.split(',').map(Number);
      if ((n[0] === x && n[1] === y) || (n[2] === x && n[3] === y)) wn++;
    });
    if (wn) out.push('선 ' + wn + '개');
    if ((d.dots || []).indexOf(x + ',' + y) >= 0) out.push('접속점');
    d.parts.forEach(function (p) {
      var sp = partSpan(p.s, devices);
      if (!sp) return;
      var name = (sp.def && (sp.def.tag || sp.def.label)) || sp.dev;
      if (sp.kind === 'load3') {
        var at = x - p.x;
        if (p.y === y && at >= 0 && at <= 2) out.push(name + ' ' + ['U', 'V', 'W'][at]);
        return;
      }
      var touch = partPoints(p, devices).some(function (q) { return q[0] === x && q[1] === y; });
      if (!touch) return;
      var role;
      if (sp.kind === 'load') role = (sp.def && (sp.def.kind === 'relay' || sp.def.kind === 'timer')) ? '코일' : (sp.def && sp.def.kind === 'ctrl') ? '본체' : '부하';
      else role = sp.k === 'm' ? '주접점' : sp.k + '접점';
      out.push(name + ' ' + role);
    });
    // 선 네 칸만 만나는 점(조각 끝 · 단자 · 접속점 없음)은 이어지지 않고 건너간다
    var onlyWires = out.length === 3 && wn === 4 && (d.dots || []).indexOf(x + ',' + y) < 0;
    if (onlyWires && !term) out.push('건너감(가로 · 세로 따로)');
    return out.join(' · ');
  }

  // 접점은 놓았는데 코일을 놓지 않은 릴레이 · 타이머 안내
  function hints(d, devices) {
    var used = {}, coil = {}, names = [];
    d.parts.forEach(function (p) {
      var sp = partSpan(p.s, devices);
      if (!sp) return;
      if (sp.kind === 'contact') used[sp.dev] = true;
      else if (sp.kind === 'load') coil[sp.dev] = true;
    });
    Object.keys(devices || {}).forEach(function (id) {
      var def = devices[id];
      if ((def.kind === 'relay' || def.kind === 'timer') && used[id] && !coil[id]) names.push(def.label || id);
    });
    return names.length ? [MSG.noCoil + names.join(', ') + MSG.noCoilTail] : [];
  }

  // ───────── 그리기 빌더 부품 표 ─────────
  function baseTypes() {
    var B = (typeof window !== 'undefined' && window.BTSeqBuild) || null;
    if (!B && typeof module !== 'undefined' && typeof require === 'function') {
      try { B = require('./sequence-build.js'); } catch (e) { B = null; }
    }
    return (B && B.ops && B.ops.partTypes) || [];
  }
  function mcLabel(prefix, word) { return function (n) { return word + ' ' + prefix + n; }; }
  // 11절 16가지(마그네트는 주접점 3극을 갖춘 것으로 바꿈) + 다극 차단기 · 열동 계전기 · 3상 부하 · 전자변 · 부저 · 램프 2색
  var extraTypes = [
    { type: 'cb2', group: '전원 · 조작', button: '2극 차단기', kind: 'switch', prefix: 'CB2P', sym: 'breaker', def: true, poles: 2,
      label: function (n) { return '2극 차단기 ' + n; } },
    { type: 'cb3', group: '전원 · 조작', button: '3극 차단기', kind: 'switch', prefix: 'CB3P', sym: 'breaker', def: true, poles: 3,
      label: function (n) { return '3극 차단기 ' + n; } },
    { type: 'cb4', group: '전원 · 조작', button: '4극 차단기', kind: 'switch', prefix: 'CB4P', sym: 'breaker', def: true, poles: 4,
      label: function (n) { return '4극 차단기 ' + n; } },
    { type: 'th', group: '감지 · 보호', button: '열동 계전기', kind: 'trip', prefix: 'TH', sym: 'sensor', main: 3, tag: true,
      a: '과부하가 걸리면 닫힘', b: '정상이면 닫힘', label: mcLabel('TH', '열동 계전기') },
    { type: 'yl', group: '부하', button: '황색 램프', kind: 'lamp', color: 'yellow', prefix: 'YL', sym: 'lamp', load: true,
      label: function (n) { return '황색 램프 ' + n; } },
    { type: 'wl', group: '부하', button: '백색 램프', kind: 'lamp', color: 'white', prefix: 'WL', sym: 'lamp', load: true,
      label: function (n) { return '백색 램프 ' + n; } },
    { type: 'm3', group: '부하', button: '3상 모터', kind: 'motor3', prefix: '3M', sym: 'motor', load3: true,
      label: function (n) { return '3상 모터 ' + n; } },
    { type: 'h3', group: '부하', button: '3상 히터', kind: 'heater3', prefix: '3H', sym: 'heater', load3: true,
      label: function (n) { return '3상 히터 ' + n; } },
    { type: 'sv', group: '부하', button: '전자변', kind: 'valve', prefix: 'SV', sym: 'valve', load: true,
      label: function (n) { return '전자변 ' + n; } },
    { type: 'bz', group: '부하', button: '부저', kind: 'buzzer', prefix: 'BZ', sym: 'buzzer', load: true,
      label: function (n) { return '부저 ' + n; } }
  ];
  var tableCache = null;
  function typeTable() {
    if (tableCache && tableCache.hasBase) return tableCache;   // 칸 빌더 부품 목록을 아직 못 읽었으면 다음에 다시 읽는다
    var list = [];
    var base = baseTypes();
    base.forEach(function (t) {
      if (t.type === 'mc') {   // 마그네트: 주접점 3극 · 보조 a · b · 코일
        list.push({ type: 'mc', group: t.group, button: t.button, kind: 'relay', prefix: 'MC', sym: 'coil', coil: true, main: 3, tag: true,
          label: t.label });
        return;
      }
      var c = {};
      Object.keys(t).forEach(function (k) { c[k] = t[k]; });
      if (t.kind === 'relay' || t.kind === 'timer') c.tag = true;
      list.push(c);
    });
    extraTypes.forEach(function (t) { list.push(t); });
    var by = Object.create(null);
    list.forEach(function (t) { by[t.type] = t; });
    tableCache = { list: list, by: by, hasBase: base.length > 0 };
    return tableCache;
  }
  function typeOf(name) { return typeTable().by[name] || null; }

  function numOf(p, t) { return parseInt(String(p.id).slice(t.prefix.length), 10) || 0; }
  function delayOf(p) { return DELAYS.indexOf(p.delay) >= 0 ? p.delay : 3; }
  function partLabel(p) {
    var t = typeOf(p.type);
    return t ? t.label(numOf(p, t), delayOf(p)) : String(p.id);
  }

  function addPart(parts, type) {
    var t = typeOf(type);
    if (!t) return { parts: parts, msg: '' };
    var same = parts.filter(function (p) { return p.type === type; });
    if (same.length >= MAX_SAME) return { parts: parts, msg: MSG.sameKind };
    if (parts.length >= MAX_PARTS) return { parts: parts, msg: MSG.totalParts };
    var taken = {};
    same.forEach(function (p) { taken[numOf(p, t)] = true; });
    var n = 1;
    while (taken[n]) n++;
    var item = { id: t.prefix + n, type: type };
    if (t.kind === 'timer') item.delay = 3;
    return { parts: parts.concat([item]), msg: '' };
  }

  // 표(typeTable)에서 다시 만든다 — 저장된 글자를 믿지 않는다
  function devicesOf(parts) {
    var devices = {}, env = {}, envLabels = {};
    parts.forEach(function (p) {
      var t = typeOf(p.type);
      if (!t) return;
      var id = p.id, label = partLabel(p);
      var d = { kind: t.kind, label: label };
      if (t.tag) d.tag = id;
      if (t.def) d['default'] = true;
      if (t.poles) d.poles = t.poles;
      if (t.main) d.main = t.main;
      if (t.kind === 'sensor') {
        d.cond = id;
        d.contactLabel = { a: t.a, b: t.b };
        env[id] = t.env;
        envLabels[id] = label + ' · ' + t.envText;
      }
      if (t.kind === 'trip') d.contactLabel = { a: t.a, b: t.b };
      if (t.kind === 'timer') { d.delay = delayOf(p); d.contactLabel = { a: t.a, b: t.b }; }
      if (t.kind === 'lamp') d.color = t.color;
      if (t.load3) d.volt = 380;
      else if (t.load || t.coil) d.volt = 220;
      devices[id] = d;
    });
    return { devices: devices, env: env, envLabels: envLabels };
  }

  // 부품 하나의 조각(고를 수 있는 것): { s, sym, text, sub, poles }
  function piecesOf(part) {
    var t = typeOf(part.type);
    var out = [];
    if (!t) return out;
    var id = part.id;
    if (t.load) return [{ s: 'load:' + id, sym: t.sym, text: '부하', sub: '', poles: 1 }];
    if (t.load3) return [{ s: 'load3:' + id, sym: t.sym, text: '3상 부하', sub: 'U · V · W', poles: 3 }];
    if (t.coil) out.push({ s: 'load:' + id, sym: 'coil', text: '코일', sub: '', poles: 1 });
    if (t.main) out.push({ s: id + ':m', sym: 'contact-a', text: '주접점 3극', sub: t.kind === 'trip' ? '늘 통함' : '코일이 켜지면 닫힘', poles: 3 });
    if (t.poles > 1) {
      out.push({ s: id + ':a', sym: 'breaker', text: t.poles + '극', sub: '', poles: t.poles });
      return out;
    }
    out.push({ s: id + ':a', sym: 'contact-a', text: t.onlyA ? '접점' : 'a접점', sub: t.a || '', poles: 1 });
    if (!t.onlyA) out.push({ s: id + ':b', sym: 'contact-b', text: 'b접점', sub: t.b || '', poles: 1 });
    return out;
  }

  function usedIds(drawing) {
    var used = {};
    drawing.parts.forEach(function (p) { var sp = parseS(p.s); if (sp) used[sp.dev] = true; });
    return used;
  }
  // 판에 놓인 부품만, 「내 부품」 순서로 조작 단추를 만든다
  function controlsOf(parts, drawing) {
    var used = usedIds(drawing), out = [];
    parts.forEach(function (p) {
      var t = typeOf(p.type);
      if (!t || !used[p.id]) return;
      if (t.kind === 'switch' || t.kind === 'push') out.push(p.id);
      else if (t.kind === 'sensor') out.push('env:' + p.id);
      else if (t.kind === 'trip') out.push('trip:' + p.id);
      else if (t.kind === 'fuse') out.push('fuse:' + p.id);
    });
    return out;
  }

  function removePart(parts, drawing, id) {
    var nd = copyD(drawing);
    nd.parts = nd.parts.filter(function (p) { var sp = parseS(p.s); return !(sp && sp.dev === id); });
    return { parts: parts.filter(function (p) { return p.id !== id; }), drawing: nd };
  }

  // 옛 저장의 power(단상 · 삼상)는 읽고 버린다(정본 18.2 — 단자를 직접 놓는다). 옛 그림은 그 꼴대로 단자를 terms 로 옮긴다
  function restoreWork(raw) {
    var size = 'small', parts = [], drawing;
    if (isObj(raw)) {
      if (hasOwn(SIZES, raw.size)) size = raw.size;
      var seen = {}, perType = {};
      (Array.isArray(raw.parts) ? raw.parts : []).forEach(function (p) {
        if (!isObj(p) || !isStr(p.id)) return;
        var t = typeOf(p.type);
        if (!t) return;
        if (p.id.indexOf(t.prefix) !== 0 || !/^[1-4]$/.test(p.id.slice(t.prefix.length))) return;
        if (seen[p.id] || (perType[p.type] || 0) >= MAX_SAME || parts.length >= MAX_PARTS) return;
        seen[p.id] = true;
        perType[p.type] = (perType[p.type] || 0) + 1;
        var item = { id: p.id, type: p.type };
        if (t.kind === 'timer') item.delay = delayOf(p);
        parts.push(item);
      });
    }
    var rawD = isObj(raw) ? raw.drawing : null;
    drawing = clean(rawD, {
      devices: devicesOf(parts).devices, pieces: allPieceNames(parts),
      w: SIZES[size].w, h: SIZES[size].h, src: TERMS
    });
    return { size: size, parts: parts, drawing: drawing };
  }
  function allPieceNames(parts) {
    var out = [];
    parts.forEach(function (p) { piecesOf(p).forEach(function (pc) { out.push(pc.s); }); });
    return out;
  }

  var ops = {
    emptyDrawing: emptyDrawing, cleanDrawing: cleanDrawing, clean: clean,
    toggleDot: toggleDot, addWire: addWire, lWire: lWire, autoStop: autoStop, pickAt: pickAt, pickBox: pickBox, labelBelow: labelBelow, labelSides: labelSides,
    termPoints: termPts, termPointsLocal: termPointsLocal, termLabel: termLabel, rub: rub, rubTarget: rubTarget, cellNear: cellNear, wirePointAt: wirePointAt, placeTerm: placeTerm, missingTerms: missingTerms,
    copyD: copyD, placePart: placePart, erase: erase, pushUndo: pushUndo, popUndo: popUndo,
    partSpan: partSpan, partCells: partCells, partPoints: partPoints, describe: describe, hints: hints,
    partTypes: function () { return typeTable().list; }, addPart: addPart, removePart: removePart, devicesOf: devicesOf,
    piecesOf: piecesOf, controlsOf: controlsOf, partLabel: partLabel, restoreWork: restoreWork,
    sizes: SIZES, terms: TERMS, UNDO_MAX: UNDO_MAX
  };

  // ───────── 화면: 그림 ─────────
  function netClass(v) {   // 점에 닿은 단자 → 색 종류
    if (!v) return 'no';
    return /[RST]/.test(v) ? 'ph' : 'nu';
  }
  function probeOne(v) {
    if (!v) return '전기 없음';
    return v.indexOf('+') >= 0 ? v.split('+').join(' · ') + '(단락)' : v;
  }
  function probeText(v) {
    if (v && v.indexOf('|') >= 0) {   // 건너가는 점: 가로 쪽 | 세로 쪽
      var s = v.split('|');
      return '가로 ' + probeOne(s[0]) + ' / 세로 ' + probeOne(s[1]);
    }
    return probeOne(v);
  }
  // 건너가는 점의 값('가로|세로')에서 선 방향 쪽만 고른다
  function sideVal(v, horiz) {
    if (!v || v.indexOf('|') < 0) return v;
    var s = v.split('|');
    return (horiz ? s[0] : s[1]) || null;
  }

  // v = { zoom, mode, result, tags, w/h 는 drawing 에서 }
  function renderContent(svg, g, d, devices, v) {
    var u = U(), el = u.el;
    var live = v.mode === 'live' && !!v.result;
    var r = v.result || {};
    var pts = (live && r.points) || {};
    var px = function (x) { return OX + x * STEP; };
    var py = function (y) { return OY + y * STEP; };
    function net(x, y) { return live ? netClass(pts[x + ',' + y]) : ''; }

    while (g.firstChild) g.removeChild(g.firstChild);

    // 점
    var yy, xx;
    for (yy = 0; yy < d.h; yy++) for (xx = 0; xx < d.w; xx++) {
      el('circle', { cx: px(xx), cy: py(yy), r: 1.8, 'class': 'sq-draw-dot' }, g);
    }

    var deg = {}, wdeg = {};
    function bump(x, y) { var k = x + ',' + y; deg[k] = (deg[k] || 0) + 1; }
    function wbump(x, y) { var k = x + ',' + y; wdeg[k] = (wdeg[k] || 0) + 1; }

    // 선
    d.wires.forEach(function (k) {
      var n = k.split(',').map(Number);
      var wc = 'sq-draw-w' + (live ? ' ' + netClass(sideVal(pts[n[0] + ',' + n[1]], n[1] === n[3])) : '');
      el('line', { x1: px(n[0]), y1: py(n[1]), x2: px(n[2]), y2: py(n[3]), 'class': wc }, g);
      bump(n[0], n[1]); bump(n[2], n[3]); wbump(n[0], n[1]); wbump(n[2], n[3]);
    });

    // 조각
    var labels = [];
    var sides = labelSides(d, devices);
    d.parts.forEach(function (p, pi) {
      var sp = partSpan(p.s, devices);
      if (!sp) return;
      var def = sp.def || {};
      var name = def.tag || def.label || sp.dev;
      var on = !!(live && r.on && r.on[sp.dev]);
      var marks = [];
      if (live) {
        if (r.over && r.over[sp.dev]) marks.push('과전압');
        if (r.phaseLoss && r.phaseLoss[sp.dev]) marks.push('결상');
        if (r.series && r.series[sp.dev]) marks.push('부하끼리 직렬');
        if (on && sp.kind === 'load3' && def.kind === 'motor3' && r.rotate && r.rotate[sp.dev]) marks.push(r.rotate[sp.dev] === 'rev' ? '역회전' : '정회전');
        if (on && def.kind === 'motor') marks.push('도는 중');
        if (r.timers && r.timers[sp.dev] && sp.kind === 'load') marks.push(fmt1(r.timers[sp.dev].elapsed) + ' / ' + r.timers[sp.dev].delay + '초');
      }
      if (sp.kind === 'load3') {
        drawLoad3(g, el, p, def, on, px, py, net);
        [0, 1, 2].forEach(function (i) { bump(p.x + i, p.y); });
        labels.push({ text: name, marks: marks, x: px(p.x + 1), y: py(p.y) + 58, anchor: 'middle' });
        return;
      }
      var cells = partCellList(p, devices);
      // 극끼리 점선
      for (var k = 0; k + 1 < cells.length; k++) {
        var c0 = cells[k], c1 = cells[k + 1];
        el('line', { x1: (px(c0.x1) + px(c0.x2)) / 2, y1: (py(c0.y1) + py(c0.y2)) / 2, x2: (px(c1.x1) + px(c1.x2)) / 2, y2: (py(c1.y1) + py(c1.y2)) / 2, 'class': 'sq-draw-link' }, g);
      }
      cells.forEach(function (c, ci) {
        bump(c.x1, c.y1); bump(c.x2, c.y2);
        var cx = (px(c.x1) + px(c.x2)) / 2, cy = (py(c.y1) + py(c.y2)) / 2;
        var rot = p.d === 'v' ? 90 : 0;
        var inner = el('g', { transform: 'translate(' + cx + ',' + cy + ') rotate(' + rot + ')' }, g);
        var c1n = net(c.x1, c.y1), c2n = net(c.x2, c.y2);
        if (sp.kind === 'contact') {
          var closed = !!(live && r.closed && r.closed[pi] && r.closed[pi][ci]);
          drawContact(el, inner, sp.k === 'b' ? 'b' : 'a', c1n, c2n, closed && (c1n === 'ph' || c2n === 'ph'));
        } else {
          drawLoad(el, g, inner, cx, cy, def, on, c1n, c2n);
        }
      });
      var first = cells[0], last = cells[cells.length - 1];
      // tag 가 동그라미 안에 들어간 부품은 판 옆에 같은 글자를 또 적지 않는다(딱지가 있으면 딱지만)
      var ltext = tagInside(def) ? '' : name;
      if (!ltext && !marks.length) return;
      if (p.d === 'v') {
        labels.push({ text: ltext, marks: marks, x: (px(last.x1) + px(last.x2)) / 2 + 16, y: (py(last.y1) + py(last.y2)) / 2 + 4, anchor: 'start' });
      } else if (sides[pi]) {
        // 위에 쓰면 다른 글자 · 부품과 겹치므로 부품(다극이면 맨 아래 극) 아래로 내린다(labelSides)
        labels.push({ text: ltext, marks: marks, x: (px(last.x1) + px(last.x2)) / 2, y: (py(last.y1) + py(last.y2)) / 2 + 26, anchor: 'middle' });
      } else {
        labels.push({ text: ltext, marks: marks, x: (px(first.x1) + px(first.x2)) / 2, y: (py(first.y1) + py(first.y2)) / 2 - 14, anchor: 'middle', below: true });
      }
    });

    // 세 갈래(T자)와 찍은 접속점은 검은 점. 선 네 칸만 만나는 점은 건너감이라 표시가 없다
    var dotSet = {};
    (d.dots || []).forEach(function (k) { dotSet[k] = true; });
    Object.keys(deg).forEach(function (k) {
      var cross = wdeg[k] === 4 && deg[k] === 4;
      if (!dotSet[k] && (deg[k] < 3 || cross)) return;
      var n = k.split(',').map(Number);
      el('circle', { cx: px(n[0]), cy: py(n[1]), r: 4.5, 'class': 'sq-draw-junc' }, g);
    });

    // 전원 단자: 이름 글자는 점 왼쪽(왼쪽에 선이 오면 비어 있는 쪽, termLabel)
    termPts(d).forEach(function (t) {
      var cls = live ? (t.name === 'N' ? 'nu' : 'ph') : '';
      var lb = termLabel(d, t, devices);
      el('circle', { cx: px(t.x), cy: py(t.y), r: 6.5, 'class': 'sq-draw-term ' + cls }, g);
      el('text', { x: lb.x, y: lb.y, 'text-anchor': lb.anchor, 'class': 'sq-draw-termtxt' }, g, t.name);
    });

    // 전기 흐름(계산 결과에 flow 가 있고 「흐름 보기」가 켜져 있을 때만)
    if (live && v.flow !== false && r.flow) {
      var fl = el('g', { 'class': 'sq-draw-flowg' }, g);
      Object.keys(r.flow.segs || {}).forEach(function (k) {
        var n = k.split(',').map(Number);
        drawFlowLine(el, fl, px(n[0]), py(n[1]), px(n[2]), py(n[3]), r.flow.segs[k]);
      });
      (r.flow.parts || []).forEach(function (arr, pi) {
        var p = d.parts[pi];
        if (!p || !arr) return;
        var sp = partSpan(p.s, devices);
        if (!sp) return;
        if (sp.kind === 'load3') {
          [0, 1, 2].forEach(function (i) { drawFlowLine(el, fl, px(p.x + i), py(p.y), px(p.x + i), py(p.y) + 10, arr[i]); });
          return;
        }
        partCellList(p, devices).forEach(function (c, ci) {
          drawFlowLine(el, fl, px(c.x1), py(c.y1), px(c.x2), py(c.y2), arr[ci]);
        });
      });
    }

    // 글자
    labels.forEach(function (lb) {
      var t = el('text', { x: lb.x, y: lb.y, 'text-anchor': lb.anchor, 'class': 'sq-draw-tag' }, g, lb.text);
      t.setAttribute('aria-hidden', 'true');
      var my = lb.below ? lb.y + 40 : lb.y + 13;
      lb.marks.forEach(function (m, i) {
        el('text', { x: lb.x, y: my + i * 12, 'text-anchor': lb.anchor, 'class': 'sq-draw-mark' }, g, m);
      });
    });

    // 테스터 딱지
    if (live && v.tags) {
      Object.keys(v.tags).forEach(function (k) {
        var n = k.split(',').map(Number);
        var txt = probeText(pts[k] || null);
        var w = Math.max(40, txt.length * 8 + 14);
        var tx = px(n[0]), ty = py(n[1]) - 24;
        var cls = netClass(pts[k]);
        el('rect', { x: tx - w / 2, y: ty - 12, width: w, height: 20, rx: 3, 'class': 'sq-draw-pill ' + cls }, g);
        el('text', { x: tx, y: ty + 2, 'text-anchor': 'middle', 'class': 'sq-draw-pilltxt ' + cls }, g, txt);
        el('circle', { cx: px(n[0]), cy: py(n[1]), r: 5, 'class': 'sq-draw-probe' }, g);
      });
    }
  }

  // 전기가 흐르는 길: 흐르는 방향으로 움직이는 점선 + (움직임을 줄인 화면용) 가운데 화살표
  function drawFlowLine(el, g, x1, y1, x2, y2, dir) {
    if (!dir) return;
    var a = dir > 0 ? [x1, y1, x2, y2] : [x2, y2, x1, y1];
    // 밑줄(진한 색) + 윗줄(흰색): 주황 선 · 검은 선 · 빈 바탕 어디서나 보이게
    el('line', { x1: a[0], y1: a[1], x2: a[2], y2: a[3], 'class': 'sq-flow-under' }, g);
    el('line', { x1: a[0], y1: a[1], x2: a[2], y2: a[3], 'class': 'sq-draw-flow' }, g);
    var ux = a[2] - a[0], uy = a[3] - a[1], len = Math.hypot(ux, uy) || 1;
    ux /= len; uy /= len;
    var cx = (a[0] + a[2]) / 2, cy = (a[1] + a[3]) / 2, nx = -uy, ny = ux;
    var pts = (cx + ux * 6) + ',' + (cy + uy * 6) + ' ' + (cx - ux * 4 + nx * 5) + ',' + (cy - uy * 4 + ny * 5) + ' ' + (cx - ux * 4 - nx * 5) + ',' + (cy - uy * 4 - ny * 5);
    el('polygon', { points: pts, 'class': 'sq-draw-flowarrow' }, g);
  }

  function leads(el, g, a, b, c1n, c2n) {   // 가운데 몸통 양옆의 짧은 선(몸통 반너비 a → 칸 반길이 16)
    el('line', { x1: -16, y1: 0, x2: -a, y2: 0, 'class': 'sq-draw-w' + (c1n ? ' ' + c1n : '') }, g);
    el('line', { x1: b, y1: 0, x2: 16, y2: 0, 'class': 'sq-draw-w' + (c2n ? ' ' + c2n : '') }, g);
  }
  function drawContact(el, g, k, c1n, c2n, live) {
    leads(el, g, 5, 5, c1n, c2n);
    var cls = 'sq-draw-sym' + (live ? ' live' : '');
    el('line', { x1: -5, y1: -10, x2: -5, y2: 10, 'class': cls }, g);
    el('line', { x1: 5, y1: -10, x2: 5, y2: 10, 'class': cls }, g);
    if (k === 'b') el('line', { x1: -9, y1: 11, x2: 9, y2: -11, 'class': cls }, g);
  }
  // 두 끝 부하 · 코일: 몸통은 돌려서 그리고 글자는 돌리지 않는다
  function drawLoad(el, outer, g, cx, cy, def, on, c1n, c2n) {
    var kind = def.kind;
    var half = 10;
    if (kind === 'heater') half = 11;
    leads(el, g, half, half, c1n, c2n);
    var sym = 'sq-draw-sym';
    if (kind === 'lamp') {
      var white = def.color === 'white';   // 켜진 흰색 = 흰 바탕에 굵은 테두리
      var col = def.color === 'red' ? 'var(--bad)' : def.color === 'yellow' ? AMBER : white ? '#fff' : 'var(--ok)';
      var stroke = white ? 'var(--ink)' : col;
      el('circle', { cx: 0, cy: 0, r: 10, 'class': sym, style: on ? 'fill:' + col + ';stroke:' + stroke + (white ? ';stroke-width:3.5' : '') : 'fill:#fff' }, g);
      var dd = 7, xs = (on && def.color !== 'white') ? 'stroke:#fff' : '';
      el('line', { x1: -dd, y1: -dd, x2: dd, y2: dd, 'class': sym, style: xs }, g);
      el('line', { x1: -dd, y1: dd, x2: dd, y2: -dd, 'class': sym, style: xs }, g);
    } else if (kind === 'heater') {
      el('rect', { x: -11, y: -8, width: 22, height: 16, 'class': sym, style: on ? 'fill:' + AMBER + ';stroke:#b45309' : 'fill:#fff' }, g);
      el('polyline', { points: '-8,0 -5,-5 -2,5 1,-5 4,5 7,-3 8,0', 'class': sym, style: 'stroke-width:1.5' }, g);
    } else if (kind === 'motor') {
      el('circle', { cx: 0, cy: 0, r: 10, 'class': sym, style: 'fill:#fff;' + (on ? 'stroke:var(--accent);stroke-width:3.5' : '') }, g);
      el('text', { x: cx, y: cy + 4, 'text-anchor': 'middle', 'class': 'sq-draw-glyph' }, outer, 'M');
    } else if (kind === 'relay' || kind === 'timer') {
      el('circle', { cx: 0, cy: 0, r: 10, 'class': sym, style: 'fill:#fff;' + (on ? 'stroke:var(--accent);stroke-width:3.5' : '') }, g);
      if (kind === 'timer') el('text', { x: cx, y: cy + 4, 'text-anchor': 'middle', 'class': 'sq-draw-glyph' }, outer, 'T');
    } else {   // ctrl · valve · buzzer · unit: 동그라미 안에 tag 글자(정본 13.3). 켜짐은 코일 · 모터와 같은 굵은 테두리
      el('circle', { cx: 0, cy: 0, r: 10, 'class': sym, style: 'fill:#fff;' + (on ? 'stroke:var(--accent);stroke-width:3.5' : '') }, g);
      if (tagInside(def)) {
        var tg = String(def.tag);
        el('text', { x: cx, y: cy + 3, 'text-anchor': 'middle', 'class': 'sq-draw-glyph', style: 'font-size:' + (tg.length <= 2 ? 10 : tg.length === 3 ? 8 : 7) + 'px' }, outer, tg);
      }
    }
  }
  // 동그라미(지름 20) 안에 들어갈 만큼 짧은 tag 가 있는 새 부하 종류인가
  function tagInside(def) {
    return !!def && inList(TAG_CIRCLE_KINDS, def.kind) && isStr(def.tag) && def.tag.length > 0 && def.tag.length <= 4;
  }
  // 3상 부하: 점 세 개 U V W, 몸통은 그 아래
  function drawLoad3(g, el, p, def, on, px, py, net) {
    var x0 = px(p.x), x2 = px(p.x + 2), y0 = py(p.y);
    [0, 1, 2].forEach(function (i) {
      el('line', { x1: px(p.x + i), y1: y0, x2: px(p.x + i), y2: y0 + 10, 'class': 'sq-draw-w' + (net(p.x + i, p.y) ? ' ' + net(p.x + i, p.y) : '') }, g);
    });
    var heater = def.kind === 'heater3';
    var st = on ? (heater ? 'fill:' + AMBER + ';stroke:#b45309' : 'fill:#fff;stroke:var(--accent);stroke-width:3.5') : 'fill:#fff';
    el('rect', { x: x0 - 12, y: y0 + 10, width: x2 - x0 + 24, height: 36, rx: 3, 'class': 'sq-draw-sym', style: st }, g);
    ['U', 'V', 'W'].forEach(function (t, i) {
      el('text', { x: px(p.x + i), y: y0 + 23, 'text-anchor': 'middle', 'class': 'sq-draw-uvw' }, g, t);
    });
    if (heater) {
      var cx = (x0 + x2) / 2;
      el('polyline', { points: (cx - 22) + ',' + (y0 + 36) + ' ' + (cx - 14) + ',' + (y0 + 28) + ' ' + (cx - 6) + ',' + (y0 + 40) + ' ' + (cx + 2) + ',' + (y0 + 28) + ' ' + (cx + 10) + ',' + (y0 + 40) + ' ' + (cx + 18) + ',' + (y0 + 31) + ' ' + (cx + 22) + ',' + (y0 + 36), 'class': 'sq-draw-sym', style: 'stroke-width:1.5' }, g);
    } else {
      el('text', { x: (x0 + x2) / 2, y: y0 + 41, 'text-anchor': 'middle', 'class': 'sq-draw-glyph' }, g, 'M');
    }
  }

  // 위에 얹는 것: 시작 고리 · 고른 것의 테두리 · 키보드 점 커서 · 마우스를 올린 자리
  function renderOverlay(g, d, o) {
    var el = U().el;
    var px = function (x) { return OX + x * STEP; };
    var py = function (y) { return OY + y * STEP; };
    while (g.firstChild) g.removeChild(g.firstChild);
    if (o.hover) {
      if (o.hover.kind === 'pt') el('circle', { cx: px(o.hover.x), cy: py(o.hover.y), r: 8, 'class': 'sq-draw-hover' }, g);
      else if ((o.hover.kind === 'term' || o.hover.kind === 'box') && o.hover.box) {   // 단자 글자 · 지우개가 지울 부품
        el('rect', { x: o.hover.box.x, y: o.hover.box.y, width: o.hover.box.w, height: o.hover.box.h, rx: 4, 'class': 'sq-draw-hover' }, g);
      } else if (o.hover.kind === 'cell') {
        var c = cellFrom(o.hover.x, o.hover.y, o.hover.dir);
        el('line', { x1: px(c.x1), y1: py(c.y1), x2: px(c.x2), y2: py(c.y2), 'class': 'sq-draw-hoverline' }, g);
      }
    }
    if (o.line) {   // 고른 선 한 칸: 굵은 주황 줄
      var lc = cellFrom(o.line.x, o.line.y, o.line.dir);
      el('line', { x1: px(lc.x1), y1: py(lc.y1), x2: px(lc.x2), y2: py(lc.y2), 'class': 'sq-draw-pickrun' }, g);
    } else if (o.pick) el('rect', { x: o.pick.x, y: o.pick.y, width: o.pick.w, height: o.pick.h, rx: 4, 'class': 'sq-draw-pick' }, g);
    if (o.start) el('circle', { cx: px(o.start[0]), cy: py(o.start[1]), r: 9, 'class': 'sq-draw-start' }, g);
    if (o.cursor && o.focused) {
      el('rect', { x: px(o.cursor.x) - 10, y: py(o.cursor.y) - 10, width: 20, height: 20, rx: 2, 'class': 'sq-draw-cursor' }, g);
    }
  }

  // ───────── 화면: 그리기 판 ─────────
  // cfg: { host, devices, env, envLabels, src(쓸 수 있는 전원 단자 이름), w, h, pieces, board, controls(배열 또는 그림을 받는 함수), tray(false 면 부품 상자를 만들지 않는다),
  //        onUpdate(self) — 그림 · 고른 조각 · 상태가 바뀔 때, onGrade(self) — 「채점」을 누를 때(있을 때만 단추가 나온다) }
  function DrawBoard(cfg) {
    var u = U(), h = u.h, el = u.el;
    var self = {};
    var host = cfg.host;
    var devices = cfg.devices || {}, env = cfg.env || {}, envLabels = cfg.envLabels || {}, pieces = cfg.pieces || [];
    var readOnly = !!cfg.readOnly, busy = false;   // cleanNow 가 읽으므로 그림을 처음 정리하기 전에 둔다
    // src = 이 판에서 쓸 수 있는 전원 단자 이름(부품 상자 「전원 단자」 묶음). 그림은 늘 꼴 v 3
    var spec = { w: cfg.w || 16, h: cfg.h || 12, src: (cfg.src || ['R', 'N']).slice() };
    var gateTerms = !!cfg.onGrade && !readOnly;   // 과제 판: 단자가 다 놓이기 전에는 전원 넣기 · 채점을 막는다(빌더는 막지 않음)
    var drawing = cleanNow(cfg.board || null);
    var sel = null, mode = 'edit';
    var picked = null;   // 눌러 고른 것: { kind: 'cell', x, y, dir }(선 한 칸) | { kind: 'part', i } | { kind: 'term', name, x, y }
    var eraser = false;  // 지우개(정본 20절): 켜 두면 누르거나 문지른 자리의 선 칸 · 부품을 지운다
    var down = null;     // 누르고 있는 중: { id, cx, cy, moved, from, last, work, changed }
    var suppressClick = false, clickTimer = 0;
    var lastPointer = 'mouse';   // 마지막으로 누른 장치(mouse · touch · pen) — 오른쪽 클릭 지우기는 마우스일 때만
    var past = [], zoom = ZOOMS.indexOf(cfg.zoom) >= 0 ? cfg.zoom : 1, start = null, hover = null, cursor = { x: 0, y: 0 }, focused = false;
    var state = null, result = null, faults = [], tags = {}, probeN = 0, timerId = null, dead = false, flowOn = true;
    var refreshers = [];

    // 모범 그림 보기(readOnly)는 조각 목록이 없다 — 목록으로 거르지 않는다
    function pieceNames() { return readOnly ? undefined : pieces.map(function (p) { return isStr(p) ? p : p.s; }); }
    function cleanNow(raw) {
      return clean(raw === undefined ? drawing : raw, { devices: devices, pieces: pieceNames(), w: spec.w, h: spec.h, src: spec.src });
    }
    function selTerm() { return (isStr(sel) && sel.indexOf('term:') === 0) ? sel.slice(5) : null; }
    // 부품 상자 「전원 단자」 묶음의 조각(이 판에서 쓸 수 있는 이름만)
    function termPieces() {
      return spec.src.map(function (n) { return { s: 'term:' + n, term: n, text: n, sub: '' }; });
    }
    function termSym(name) {
      var s = el('svg', { viewBox: '0 0 72 40', width: 72, height: 40, 'aria-hidden': 'true', focusable: 'false' });
      el('line', { x1: 28, y1: 20, x2: 70, y2: 20, 'class': 'sq-sym' }, s);
      el('circle', { cx: 24, cy: 20, r: 9, 'class': 'sq-termsym' }, s);   // 이름(R 등)은 단추 글자로 옆에 쓴다
      return s;
    }
    // 지금 과제가 요구하는 단자 이름(cfg.needTerms: 배열 또는 함수, 없으면 src 전부). 워크인은 ①~③ R · N, ④ R · S · T · N
    function needList() {
      var n = typeof cfg.needTerms === 'function' ? cfg.needTerms() : cfg.needTerms;
      return Array.isArray(n) ? n : null;
    }
    function missingNow() { return missingTerms(drawing, needList()); }
    function pieceOf(s) {
      for (var i = 0; i < pieces.length; i++) if ((isStr(pieces[i]) ? pieces[i] : pieces[i].s) === s) return pieces[i];
      return null;
    }

    // 틀
    var bar = h('div', 'sq-draw-tools', host);
    var bUndo = h('button', 'sq-draw-tool', bar, '되돌리기'); bUndo.type = 'button';
    var bErase = h('button', 'sq-draw-tool', bar, MSG.erase); bErase.type = 'button';
    bErase.setAttribute('aria-pressed', 'false');
    var bBig = h('button', 'sq-draw-tool sq-draw-zoom', bar, '크게'); bBig.type = 'button';
    var zoomTxt = h('span', 'sq-draw-zl', bar);
    var bSmall = h('button', 'sq-draw-tool', bar, '작게'); bSmall.type = 'button';
    var toolNote = h('p', 'sq-note sq-draw-note', host);
    self.trayEl = h('div', 'sq-myparts', host);
    var posEl = h('p', 'sq-draw-pos', host);
    posEl.setAttribute('role', 'status');
    posEl.setAttribute('aria-live', 'polite');
    var shortBand = h('div', 'sq-draw-short', host);
    shortBand.setAttribute('role', 'alert');
    shortBand.hidden = true;
    h('span', null, shortBand, '단락 — 차단기가 떨어졌습니다');
    var bRearm = h('button', 'b-btn', shortBand, '차단기 다시 올리기'); bRearm.type = 'button';
    var wrap = h('div', 'sq-boardwrap sq-draw-wrap', host);
    var svg = el('svg', { 'class': 'sq-svg sq-draw-svg', tabindex: '0', role: 'application' }, wrap);
    svg.setAttribute('aria-label', MSG.boardLabel);
    var content = el('g', null, svg);
    var overlay = el('g', { 'class': 'sq-draw-overlay' }, svg);
    var bDel = h('button', 'sq-draw-del', wrap, MSG.del); bDel.type = 'button'; bDel.hidden = true;   // 고른 것 옆에 뜨는 지우기 단추
    var legend = h('p', 'sq-draw-legend', host, '주황 선 = 전기가 와 있음 · 움직이는 점선 = 전기가 흐르는 길(전원 → 부하 → N)');
    legend.hidden = true;
    var btns = h('div', 'sq-btns', host);
    var bPower = h('button', 'b-btn b-pri', btns, '전원 넣기'); bPower.type = 'button';
    var bFix = h('button', 'b-btn', btns, '고치기'); bFix.type = 'button'; bFix.hidden = true;
    var bFlow = h('button', 'b-btn', btns, '흐름 보기'); bFlow.type = 'button'; bFlow.hidden = true;
    bFlow.setAttribute('aria-pressed', 'true');
    var bGrade = null;
    if (cfg.onGrade) { bGrade = h('button', 'b-btn', btns, '채점'); bGrade.type = 'button'; }
    var bClear = h('button', 'b-btn', btns, '판 비우기'); bClear.type = 'button';
    var ctrlEl = h('div', 'sq-ctrls', host); ctrlEl.hidden = true;
    ctrlEl.setAttribute('aria-label', '조작 단추');
    var judge = u.makeJudge(host);
    var hintEl = h('div', 'sq-hints', host);

    if (readOnly) {
      bar.hidden = true; toolNote.hidden = true; self.trayEl.hidden = true; bClear.hidden = true;
      if (bGrade) bGrade.hidden = true;
    }
    function notify() { if (cfg.onUpdate) cfg.onUpdate(self); }
    function baseW() { return OX + (drawing.w - 1) * STEP + 48; }
    function baseH() { return OY + (drawing.h - 1) * STEP + 84; }
    function applyZoom() {
      var W = baseW(), H = baseH();
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      svg.setAttribute('width', Math.round(W * zoom));
      svg.setAttribute('height', Math.round(H * zoom));
      svg.style.width = Math.round(W * zoom) + 'px';
      svg.style.height = Math.round(H * zoom) + 'px';
      zoomTxt.textContent = zoom + '배';
      bBig.disabled = zoom >= ZOOMS[ZOOMS.length - 1];
      bSmall.disabled = zoom <= ZOOMS[0];
    }
    function liveDrawing() { return self._live || drawing; }
    function shownDrawing() { return self._live || (down && down.work) || drawing; }   // 끌고 있는 동안은 작업용 사본을 보인다
    function paintContent() {
      applyZoom();
      renderContent(svg, content, shownDrawing(), devices, { mode: mode, result: result, tags: tags, flow: flowOn });
      paintOverlay();
    }
    function paintOverlay() {
      if (picked && (mode !== 'edit' || (picked.kind === 'part' && !(picked.i < drawing.parts.length)))) picked = null;
      var box = picked ? pickBox(drawing, devices, picked) : null;
      renderOverlay(overlay, drawing, { hover: mode === 'edit' && !(down && down.moved) ? hover : null, start: mode === 'edit' && !sel && !eraser ? start : null, pick: box,
        line: picked && picked.kind === 'cell' ? picked : null, cursor: cursor, focused: focused });
      placeDel(box);
    }
    // 지우기 단추는 고른 것의 오른쪽 위에(자리가 없으면 아래에). 판 틀(sq-draw-wrap) 안에서 움직이므로 판이 밀려도 같이 간다
    function placeDel(box) {
      if (!box) { bDel.hidden = true; return; }
      bDel.hidden = false;
      var k = (parseFloat(svg.getAttribute('width')) / baseW()) || zoom;
      var bw = bDel.offsetWidth || 64, bh = bDel.offsetHeight || 30;
      // SVG 요소에는 offsetLeft · offsetWidth 가 없다 — 판 틀 기준 자리는 화면 좌표 차이 + 밀린 만큼으로 구한다
      var wr = wrap.getBoundingClientRect(), sr = svg.getBoundingClientRect();
      var ox = sr.left - wr.left + wrap.scrollLeft - (wrap.clientLeft || 0);
      var oy = sr.top - wr.top + wrap.scrollTop - (wrap.clientTop || 0);
      var sw = sr.width || baseW() * k, sh = sr.height || baseH() * k;
      var left = Math.max(0, Math.min((box.x + box.w) * k + 4, sw - bw));
      var top = box.y * k - bh - 4;
      if (top < 0) top = (box.y + box.h) * k + 4;
      top = Math.max(0, Math.min(top, sh - bh));
      bDel.style.left = Math.round((isFinite(ox) ? ox : 0) + left) + 'px';
      bDel.style.top = Math.round((isFinite(oy) ? oy : 0) + top) + 'px';
    }
    function paintHints() {
      hintEl.textContent = '';
      if (mode !== 'edit' || readOnly) return;
      // 단자가 하나도 없을 때만 알린다(과제 판은 그 과제의 단자 이름으로)
      if (!termPts(drawing).length) h('p', null, hintEl, gateTerms ? MSG.needTerms.replace('#', namesObj(missingNow())) : MSG.noTerms);
      hints(drawing, devices).forEach(function (t) { h('p', null, hintEl, t); });
    }
    function paintTools() {
      var live = mode === 'live';
      bUndo.disabled = live || busy || !past.length;
      bErase.disabled = live || busy;
      bErase.setAttribute('aria-pressed', eraser ? 'true' : 'false');
      svg.setAttribute('class', 'sq-svg sq-draw-svg' + (eraser ? ' sq-draw-erasing' : ''));
      toolNote.textContent = live ? '' : eraser ? MSG.noteErase : (sel ? (selTerm() ? MSG.noteTerm : selIsLoad3() ? MSG.notePart3 : MSG.notePart) : (coarse() ? MSG.noteWireTouch : MSG.noteWire));
    }
    function refreshAll() {
      // 그림이 바뀌면 줄 · 단자 강조는 낡는다(지운 줄이 강조로 남지 않게). 다음 마우스 움직임에서 다시 구한다
      if (hover && (hover.kind === 'cell' || hover.kind === 'term' || hover.kind === 'box')) hover = null;
      paintContent(); paintTools(); paintHints();
      if (cfg.tray !== false) renderTray();
    }

    // 부품 상자(기본). 「내 부품」 줄을 따로 그리는 쪽은 tray: false 로 두고 trayEl 에 직접 그린다
    function renderTray() {
      var box = self.trayEl;
      var a = document.activeElement;
      var fi = (a && box.contains(a)) ? Array.prototype.indexOf.call(box.querySelectorAll('button'), a) : -1;
      box.textContent = '';
      self.termRow(box);
      var rows = [], byPart = {};
      pieces.forEach(function (p) {
        if (isStr(p)) return;
        var key = p.part || p.s;
        if (!byPart[key]) { byPart[key] = { name: p.partLabel || (devices[key] && devices[key].label) || key, list: [] }; rows.push(byPart[key]); }
        byPart[key].list.push(p);
      });
      rows.forEach(function (row) {
        var r = h('div', 'sq-mypart', box);
        h('span', 'sq-pname', r, row.name);
        var pb = h('div', 'sq-pieces', r);
        self.pieceButtons(pb, row.list, row.name);
      });
      if (fi >= 0) { var nb = box.querySelectorAll('button')[fi]; if (nb && !nb.disabled) { try { nb.focus(); } catch (e) {} } }
    }
    // 「전원 단자」 묶음 한 줄(부품 상자 맨 위. 「내 부품」 줄을 따로 그리는 쪽도 이것을 맨 위에 부른다)
    self.termRow = function (parent) {
      if (!spec.src.length) return;
      var r = h('div', 'sq-mypart sq-termrow', parent);
      h('span', 'sq-pname', r, MSG.termRow);
      self.pieceButtons(h('div', 'sq-pieces', r), termPieces(), MSG.termRow);
    };
    // 조각 단추 줄(부품 상자 · 내 부품 줄 공용)
    self.pieceButtons = function (parent, list, label) {
      list.forEach(function (pc) {
        var b = h('button', 'sq-piece', parent);
        b.type = 'button';
        b.appendChild(pc.term ? termSym(pc.term) : u.partSym(pc.sym));
        h('span', null, b, pc.text);
        if (pc.sub) h('span', 'sq-pl', b, pc.sub);
        var placed = pc.term ? termPts(drawing).some(function (t) { return t.name === pc.term; }) : drawing.parts.some(function (p) { return p.s === pc.s; });
        // 「판에 있음」은 늘 만들고 없을 때만 숨긴다(있고 없고에 따라 단추 너비가 바뀌어 줄이 밀리지 않게)
        var tagOn = h('span', 'sq-onboard' + (placed ? '' : ' is-off'), b, '판에 있음');
        if (!placed) tagOn.setAttribute('aria-hidden', 'true');
        var on = sel === pc.s;
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.setAttribute('aria-label', label + ' ' + pc.text + (pc.sub ? ' ' + pc.sub : '') + (placed ? ' (판에 있음)' : '') + ' 고르기');
        b.disabled = mode === 'live' || busy;
        b.addEventListener('click', function () { self.setSel(on ? null : pc.s); });
      });
    };

    // ── 고치기 ──
    function frozen() { return busy || (readOnly && mode !== 'live'); }
    function commit(r) {
      if (frozen()) return false;
      if (!r.changed) {
        if (r.msg) judge.show('warn', '', r.msg);
        return false;
      }
      past = pushUndo(past, drawing);
      drawing = r.drawing;
      picked = null;
      if (r.msg) judge.show('', '', r.msg); else if (judge.kind === 'warn') judge.clear();
      refreshAll();
      notify();
      return true;
    }
    function partPress(target) {
      if (!sel) { judge.show('', '', MSG.needPick); return; }
      var tn = selTerm();
      if (tn && target.kind !== 'pt') return;   // 단자는 점에만
      var was = sel, r = tn ? placeTerm(drawing, devices, tn, target.x, target.y) : placePart(drawing, devices, sel, target, {});
      if (r.changed) sel = null;   // 넣었으면 다시 선 긋기로
      if (!commit(r)) sel = was;
    }
    function selIsLoad3() { var sp = sel && partSpan(sel, devices); return !!sp && sp.kind === 'load3'; }
    function selOnPoint() { return !!selTerm() || selIsLoad3(); }   // 점에 놓는 조각(단자 · 3상 부하)

    // 점을 눌렀을 때(움직이지 않고 뗀 것 · 키보드)
    function pointTap(x, y, viaWire) {
      cursor = { x: x, y: y };
      picked = null;
      if (mode === 'live') { probe(x, y); return; }
      if (frozen()) return;
      var p = [x, y];
      // 네 방향 선이 만나는 점은 늘 접속점 찍기 · 빼기(이어 긋던 중이어도 — 거기로 긋는 선은 이미 다 있다).
      // 다만 선 한가운데를 눌러 가장 가까운 점으로 온 것(viaWire)은 찍지 않는다 — 점에서 떨어진 손이 이음 · 안 이음을 바꾸지 않게(정본 21절)
      if (!viaWire && fourWires(drawing.wires, x, y)) { start = null; commit(toggleDot(drawing, x, y)); paintOverlay(); return; }
      if (!start) {
        start = p; paintOverlay(); return;
      }
      if (start[0] === x && start[1] === y) { start = null; paintOverlay(); return; }
      var stop = autoStop(drawing, devices, p);   // 잇기 전 판에서 끝점에 이미 무엇이 있었나
      commit(lWire(drawing, start, p, devices));
      start = stop ? null : p;
      paintOverlay();
    }
    // 키보드 Enter · Space
    function activate(x, y) {
      cursor = { x: x, y: y };
      if (mode === 'live') { probe(x, y); return; }
      if (frozen()) return;
      if (eraser) { judge.show('', '', MSG.eraseKey); return; }
      if (sel) {
        if (selOnPoint()) partPress({ kind: 'pt', x: x, y: y }); else judge.show('', '', MSG.keyCell);
        return;
      }
      pointTap(x, y);
    }
    function pickText(p) {
      if (p.kind === 'cell') return MSG.pickCell;
      if (p.kind === 'term') return MSG.pickTerm.replace('#', p.name);
      var q = drawing.parts[p.i], sp = q && partSpan(q.s, devices), def = sp && sp.def;
      return MSG.pickPartHead + ((def && (def.tag || def.label)) || (sp && sp.dev) || '부품') + MSG.pickPartTail;
    }
    // 칸(선 · 부품)을 눌러 고른다. 빈 곳이면 고르기를 푼다
    function pickTap(p) {
      start = null;
      picked = p;
      if (p) posEl.textContent = pickText(p); else announce();
      paintOverlay();
    }
    function doDelete() {
      if (!picked || mode !== 'edit' || frozen()) return;
      var p = picked;
      picked = null;
      commit(erase(drawing, devices, p));
      paintOverlay();
      announce();
      try { svg.focus({ preventScroll: true }); } catch (e1) {}
    }

    // ── 마우스 · 손가락 자리 찾기 (거리는 viewBox 기준 STEP=32 단위) ──
    function toBase(e) {
      var rc = svg.getBoundingClientRect();
      var k = rc.width / baseW() || 1;
      return { x: (e.clientX - rc.left) / k, y: (e.clientY - rc.top) / k };
    }
    function nearPoint(b, r) {
      var gx = Math.round((b.x - OX) / STEP), gy = Math.round((b.y - OY) / STEP);
      if (gx < 0 || gy < 0 || gx >= drawing.w || gy >= drawing.h) return null;
      if (Math.abs(b.x - (OX + gx * STEP)) > r || Math.abs(b.y - (OY + gy * STEP)) > r) return null;
      return { kind: 'pt', x: gx, y: gy };
    }
    // 가장 가까운 칸. tight 이면 칸의 선에서 13 안쪽만(선이 있는 칸을 고를 때)
    function nearCell(b, tight) { return cellNear(drawing, b, tight ? RUB_TOL : 0); }
    function load3Body(b) { return load3Under(drawing, devices, b); }   // 3상 부하 몸통 안을 눌렀는지
    // 단자 이름 글자를 눌렀는지(글자 둘레 3 까지) → { kind: 'term', name } | null
    function termHit(b) {
      var hit = null;
      termPts(drawing).forEach(function (t) {
        var bx = termLabel(drawing, t, devices).box;
        if (b.x >= bx.x1 - 3 && b.x <= bx.x2 + 3 && b.y >= bx.y1 - 3 && b.y <= bx.y2 + 3) hit = { kind: 'term', name: t.name };
      });
      return hit;
    }
    function pickTarget(b) { return pickAt(drawing, devices, termHit(b) || load3Body(b) || nearCell(b, true)); }
    // 선 위를 누른 자리 → 그 선에서 가장 가까운 점(정본 21절 — 선 위를 눌러도 선 긋기). 단자 글자 · 부품 위는 아님(그것은 고르기)
    function wireStart(b) {
      if (termHit(b)) return null;
      var pk = pickAt(drawing, devices, load3Body(b) || nearCell(b, true));
      if (pk && pk.kind === 'part') return null;
      return wirePointAt(drawing, b);
    }
    // 누른 자리에서 선이 시작될 점 → { x, y, wire } | null. 선 위면 점에서 6 안쪽만 그 점을 누른 것(정본 18.1)이고
    // 그 밖은 선 위를 누른 것(wire — 네 방향 접속점을 바꾸지 않음). 선이 없으면 지금처럼 점에서 12 안쪽
    function startPoint(b) {
      var w = wireStart(b);
      if (w && !nearPoint(b, 6)) return { x: w.x, y: w.y, wire: true };
      var p = nearPoint(b, 12);
      return p ? { x: p.x, y: p.y, wire: false } : null;
    }
    function focusSvg() { try { svg.focus({ preventScroll: true }); } catch (e1) {} }

    // 짧게 눌렀다 뗀 것(탭). from = 누른 자리의 점(있으면), fromWire = 그 점이 선 위를 눌러 고른 점인지
    function tapAt(b, from, fromWire) {
      if (mode === 'live') {
        var lp = from ? { x: from[0], y: from[1] } : nearPoint(b, 16);
        if (lp) { focusSvg(); pointTap(lp.x, lp.y); }
        return;
      }
      if (frozen()) return;
      focusSvg();
      if (sel) {   // 고른 것 넣기: 단자는 점에, 3상 부하는 점(없으면 칸)에, 그 밖은 칸에
        var t = selTerm() ? nearPoint(b, 16) : selIsLoad3() ? (nearPoint(b, 16) || nearCell(b)) : nearCell(b);
        if (t) { if (t.kind === 'pt') cursor = { x: t.x, y: t.y }; partPress(t); }
        return;
      }
      // 단자 이름 글자 → 단자 고르기(글자 상자는 점에서 8 넘게 떨어져 있어 점 6 안쪽 탭은 늘 점 = 선 시작)
      var th = termHit(b);
      if (th) { pickTap(pickAt(drawing, devices, th)); return; }
      // 점이나 선 위면 거기서 선 긋기(startPoint). 둘 다 아니면 부품 고르기(빈 곳이면 고르기 풀기)
      var pt = from ? { x: from[0], y: from[1], wire: !!fromWire } : startPoint(b);
      if (pt) { pointTap(pt.x, pt.y, pt.wire); announce(); return; }
      pickTap(pickAt(drawing, devices, load3Body(b) || nearCell(b, true)));
    }
    // 지우개가 지울 것: 선 칸은 그 칸, 부품은 테두리 → hover 꼴
    function rubHover(b) {   // rub 과 같은 rubTarget 으로 — 강조된 것이 곧 지워질 것
      var t = rubTarget(drawing, devices, b), pk = t && pickAt(drawing, devices, t);
      if (!pk) return null;
      if (pk.kind === 'cell') return pk;
      return pk.kind === 'part' ? { kind: 'box', x: pk.i, y: -1, box: pickBox(drawing, devices, pk) } : null;
    }
    function hoverAt(b) {
      if (mode !== 'edit' || frozen()) return null;
      if (eraser) return rubHover(b);
      if (sel) return selOnPoint() ? nearPoint(b, 12) : nearCell(b);
      var th = termHit(b);   // tapAt 과 같은 차례
      if (th) {
        var tp = pickAt(drawing, devices, th);
        return tp ? { kind: 'term', x: tp.x, y: tp.y, box: pickBox(drawing, devices, tp) } : null;
      }
      var pt = nearPoint(b, 12) || wireStart(b);   // 누르면 선이 시작될 점
      if (pt) return pt;
      var tg = load3Body(b) || nearCell(b, true);
      return tg && tg.kind === 'cell' && pickAt(drawing, devices, tg) ? tg : null;
    }
    function hkey(t) { return t ? t.kind + t.x + ',' + t.y + (t.dir || '') : ''; }
    function cancelDown() {
      // 누른 채 버린 눌림(Esc · 두 손가락 · 오른쪽 클릭)은 pointerup 이 일찍 끝나므로, 뗄 때 오는 click 을 여기서 막는다(지우개가 지우지 않게).
      // 다음 pointerdown 이 풀고, 정상으로 뗀 것은 pointerup 이 다시 세운다
      if (down) { clearTimeout(down.timer); suppressClick = true; clearTimeout(clickTimer); }
      if (down && down.touch) hover = null;
      down = null;
    }

    function setEraser(on) {
      on = !!on && mode === 'edit' && !frozen();
      if (on === eraser) return;
      eraser = on;
      start = null; picked = null; hover = null; cancelDown();
      if (on && sel) { self.setSel(null); posEl.textContent = MSG.eraseOn; return; }   // setSel 이 다시 그린다
      paintTools(); paintOverlay();
      posEl.textContent = on ? MSG.eraseOn : MSG.eraseOff;
    }
    // 지우개로 문지르기: 앞 자리에서 지금 자리까지 짚어 가며 지운다(끄는 동안은 작업용 사본에)
    function rubTo(b) {
      var r = rub(down.work || drawing, devices, down.lastB, b, drawing);   // drawing = 끌기를 시작한 판(뗄 때까지 그대로)
      down.lastB = b;
      if (r.changed) { down.work = r.drawing; down.changed = true; paintContent(); }
    }

    // 끌어서 선: 점에서 12 이내나 선 위(가장 가까운 점)에서 누르면 시작. 움직일 때마다 가장 가까운 점(14 이내)까지 L자로 잇는다
    // 선 위에서 누른 끌기(정본 21.4): 누른 자리가 시작 점에서 16 까지 비켜 있어, 곧게 끌어도 점 14 안에 안 들어올 수 있다.
    // 지금 점의 세로줄(옆으로 18 안쪽)이나 가로줄(위아래 18 안쪽)을 따라 다음 점에 14 안쪽이면 잡는다 — 칸 한가운데를 눌러 곧게 내려도 선이 생기게.
    // 줄에서 비켜 난 쪽(옆 점)은 지금처럼 점 14 안쪽이어야 해서, 한가운데에서 손이 조금 흔들려도 옆으로 선이 생기지 않는다
    function straightNext(b) {
      var lx = down.last[0], ly = down.last[1], fx = (b.x - OX) / STEP, fy = (b.y - OY) / STEP;
      var gx = Math.round(fx), gy = Math.round(fy), c = null;
      if (Math.abs(fx - lx) * STEP <= 18 && gy !== ly && Math.abs(fy - gy) * STEP <= 14) c = { x: lx, y: gy };
      else if (Math.abs(fy - ly) * STEP <= 18 && gx !== lx && Math.abs(fx - gx) * STEP <= 14) c = { x: gx, y: ly };
      return c && c.x >= 0 && c.y >= 0 && c.x < drawing.w && c.y < drawing.h ? c : null;
    }
    function dragTo(b) {
      var q = nearPoint(b, 14) || (down.fromWire ? straightNext(b) : null);
      if (!q || (q.x === down.last[0] && q.y === down.last[1])) return;
      down.moved = true;
      var r = lWire(down.work || drawing, down.last, [q.x, q.y], devices);
      if (r.changed) { down.work = r.drawing; down.changed = true; start = null; paintContent(); }
      down.last = [q.x, q.y];
    }
    // 손가락은 점을 잠깐(HOLD_MS) 누르고 있다가 끌어야 선이 된다. 바로 밀면 페이지 스크롤(판 위를 지나 내려갈 수 있게)
    svg.addEventListener('pointerdown', function (e) {
      lastPointer = e.pointerType || 'mouse';   // 오른쪽 버튼도 장치는 기록한다(손가락 뒤 마우스 오른쪽 클릭)
      if (e.button !== 0 || e.isPrimary === false) return;
      if (mode === 'edit' && frozen()) return;
      cancelDown();
      suppressClick = false; clearTimeout(clickTimer);   // 새로 눌렀다 — 앞 눌림의 click 막기는 끝
      var b = toBase(e), touch = e.pointerType === 'touch';
      if (eraser && mode === 'edit') {   // 지우개: 누른 자리부터 지운다. 판이 손가락을 바로 받는다(sq-draw-erasing = touch-action: none)
        down = { id: e.pointerId, cx: e.clientX, cy: e.clientY, moved: false, rub: true, lastB: b, work: null, changed: false, touch: touch, timer: 0 };
        try { svg.setPointerCapture(e.pointerId); } catch (e0) {}
        hover = null;
        rubTo(b);
        paintOverlay();
        return;
      }
      // 점(12 안쪽)이나 선 위(가장 가까운 점, 정본 21절)에서 누르면 거기서 선을 끌 수 있다
      var q = (mode === 'edit' && !sel) ? startPoint(b) : null;
      down = { id: e.pointerId, cx: e.clientX, cy: e.clientY, moved: false, from: q ? [q.x, q.y] : null, fromWire: !!q && q.wire, last: q ? [q.x, q.y] : null, work: null, changed: false,
        touch: touch, armed: !touch, scroll: false, timer: 0 };
      // 늘 붙잡는다 — 판 밖에서 떼어도 pointerup 이 와서 누름 상태가 남지 않게
      try { svg.setPointerCapture(e.pointerId); } catch (e1) {}
      if (q && touch) {
        var d0 = down;
        d0.timer = setTimeout(function () {
          if (down !== d0 || d0.moved || d0.scroll) return;
          d0.armed = true;
          hover = { kind: 'pt', x: q.x, y: q.y };   // 잡혔다는 표시(점 테두리)
          paintOverlay();
        }, HOLD_MS);
      }
    });
    svg.addEventListener('pointermove', function (e) {
      if (down && e.pointerId === down.id) {
        if (!down.moved && Math.hypot(e.clientX - down.cx, e.clientY - down.cy) > 8) down.moved = true;
        if (down.rub) { rubTo(toBase(e)); return; }
        if (down.from && !down.armed) {   // 손가락: 잡히기 전에 움직였으면 화면 밀기 — 선은 긋지 않는다
          if (down.moved) { down.scroll = true; clearTimeout(down.timer); }
          return;
        }
        if (down.from && !down.scroll) dragTo(toBase(e));
        return;
      }
      if (e.pointerType && e.pointerType !== 'mouse') return;
      var t = hoverAt(toBase(e));
      if (hkey(t) === hkey(hover)) return;
      hover = t;
      paintOverlay();
    });
    svg.addEventListener('pointerup', function (e) {
      if (!down || e.pointerId !== down.id) return;
      var d = down;
      cancelDown();
      try { svg.releasePointerCapture(e.pointerId); } catch (e1) {}
      suppressClick = true;   // 이어서 오는 click 은 여기서 이미 처리했다
      clearTimeout(clickTimer);   // 앞 타이머가 이번 것을 일찍 풀지 않게
      clickTimer = setTimeout(function () { suppressClick = false; }, 500);
      if (d.changed) {
        if (!commit({ drawing: d.work, changed: true, msg: '' })) paintContent();
        announce();
        return;
      }
      if (d.rub) { paintOverlay(); return; }   // 지우개로 누른 자리에 지울 것이 없었다
      if (d.moved) { paintContent(); return; }
      tapAt(toBase(e), d.from, d.fromWire);
    });
    svg.addEventListener('pointercancel', function (e) {
      if (!down || e.pointerId !== down.id) return;
      cancelDown();
      paintContent();   // 끌던 작업용 사본은 버린다
    });
    svg.addEventListener('lostpointercapture', function (e) {
      // 판 안 도형이 잃은 것(손가락의 저절로 붙잡기가 판으로 옮겨 올 때)은 거품으로 올라오므로 판 자신 것만 본다
      if (e.target !== svg) return;
      if (down && e.pointerId === down.id && !down.changed) { cancelDown(); paintOverlay(); }
    });
    // 사람이 아닌 장치(화면 읽기 프로그램 등)가 보낸 click 은 pointerup 없이 오므로 여기서 받는다
    svg.addEventListener('click', function (e) {
      if (suppressClick) { suppressClick = false; return; }
      if (!e.clientX && !e.clientY) return;
      if (eraser && mode === 'edit') { if (!frozen()) commit(rub(drawing, devices, toBase(e), toBase(e))); return; }
      tapAt(toBase(e), null);
    });
    svg.addEventListener('contextmenu', function (e) {
      // 손가락 길게 누르기 · 메뉴 키(Shift+F10)는 지우지 않는다. 손가락이면 브라우저 메뉴도 막아 끌던 선이 끊기지 않게
      var touchy = (e.pointerType || lastPointer) !== 'mouse';   // 이 이벤트가 장치를 알려 주면 그것을 먼저
      if (touchy) { e.preventDefault(); return; }
      if (e.button !== 2 && !e.ctrlKey) return;
      if (mode !== 'edit' || frozen()) return;
      var cb = toBase(e), pk = eraser ? rubTarget(drawing, devices, cb) : pickTarget(cb);   // 지우개 중에는 단자를 안 지운다
      if (!pk) return;
      e.preventDefault();
      cancelDown();
      commit(erase(drawing, devices, pk));
    });
    // 손가락: 점에서 잡힌(잠깐 누른) 뒤의 움직임만 판이 받는다. 그 밖의 밀기는 막지 않아 페이지가 스크롤된다.
    // pointermove 가 같은 움직임의 touchmove 보다 먼저 와서 armed · scroll 이 이미 정해져 있다
    svg.addEventListener('touchmove', function (e) {
      if (!down || !(down.from || down.rub)) return;   // 펜도 touch 이벤트를 보내는 기기가 있다(펜은 바로 잡힘)
      if (e.touches.length > 1) { cancelDown(); paintContent(); return; }   // 두 손가락(확대)은 판이 안 받는다 — 문지르던 것도 버린다
      if ((down.rub || (down.armed && !down.scroll)) && e.cancelable) e.preventDefault();
    }, { passive: false });
    svg.addEventListener('pointerleave', function () { if (hover) { hover = null; paintOverlay(); } });
    svg.addEventListener('focus', function () { focused = true; paintOverlay(); announce(); });
    svg.addEventListener('blur', function () { focused = false; paintOverlay(); });
    bDel.addEventListener('click', doDelete);
    bErase.addEventListener('click', function () { setEraser(!eraser); });
    bar.addEventListener('keydown', function (e) { if (e.key === 'Escape' && eraser) { e.preventDefault(); setEraser(false); } });   // 단추에 초점이 있을 때도

    // ── 키보드 ──
    function announce() { posEl.textContent = describe(liveDrawing(), devices, cursor.x, cursor.y); }
    function moveCursor(dx, dy) {
      cursor = { x: Math.max(0, Math.min(drawing.w - 1, cursor.x + dx)), y: Math.max(0, Math.min(drawing.h - 1, cursor.y + dy)) };
      paintOverlay();
      announce();
      // 판이 크면 커서가 보이는 자리로 밀어 준다
      var k = parseFloat(svg.getAttribute('width')) / baseW() || 1;
      var cx = (OX + cursor.x * STEP) * k, cy = (OY + cursor.y * STEP) * k;
      if (wrap.scrollWidth > wrap.clientWidth) {
        if (cx < wrap.scrollLeft + 24) wrap.scrollLeft = Math.max(0, cx - 48);
        else if (cx > wrap.scrollLeft + wrap.clientWidth - 24) wrap.scrollLeft = cx - wrap.clientWidth + 48;
      }
      // 세로는 페이지를 밀어 커서 줄이 화면 안에 오게
      var vy = svg.getBoundingClientRect().top + cy;
      if (vy < 40) window.scrollBy(0, vy - 80);
      else if (vy > window.innerHeight - 40) window.scrollBy(0, vy - window.innerHeight + 80);
    }
    svg.addEventListener('keydown', function (e) {
      var dx = 0, dy = 0, k = e.key;
      if (k === 'ArrowLeft') dx = -1; else if (k === 'ArrowRight') dx = 1;
      else if (k === 'ArrowUp') dy = -1; else if (k === 'ArrowDown') dy = 1;
      if (dx || dy) {
        e.preventDefault();
        if (e.shiftKey && mode === 'edit' && !frozen()) {   // Shift + 화살표: 그 칸에 부품 넣기(고른 부품이 있을 때) · 그 칸 고르기
          var c = dx > 0 ? { x: cursor.x, y: cursor.y, dir: 'h' } : dx < 0 ? { x: cursor.x - 1, y: cursor.y, dir: 'h' }
            : dy > 0 ? { x: cursor.x, y: cursor.y, dir: 'v' } : { x: cursor.x, y: cursor.y - 1, dir: 'v' };
          if (cellInBoard(drawing, cellFrom(c.x, c.y, c.dir))) {
            var target = { kind: 'cell', x: c.x, y: c.y, dir: c.dir };
            if (sel) {
              if (selTerm()) judge.show('', '', MSG.noteTerm);
              else if (selIsLoad3()) judge.show('', '', MSG.load3Pt); else partPress(target);
              announce();
            } else pickTap(pickAt(drawing, devices, target));
          }
        } else moveCursor(dx, dy);
        return;
      }
      if (k === 'Enter' || k === ' ' || k === 'Spacebar') { e.preventDefault(); activate(cursor.x, cursor.y); announce(); return; }
      if ((k === 'Delete' || k === 'Backspace') && picked && !down) { e.preventDefault(); doDelete(); return; }
      // 고른 것이 없고 커서가 단자 점에 있으면 그 단자를 지운다(정본 18.2)
      if ((k === 'Delete' || k === 'Backspace') && !picked && !down && mode === 'edit' && !frozen()) {
        var ct = termAt(drawing, cursor.x, cursor.y);
        if (ct) { e.preventDefault(); start = null; commit(erase(drawing, devices, { kind: 'term', name: ct.name })); announce(); }
        return;
      }
      if (k === 'Escape') {
        if (down) { cancelDown(); paintContent(); announce(); return; }   // 끌던 선은 버린다
        if (eraser) { setEraser(false); return; }   // 지우개를 끈다(알림은 setEraser 가)
        var had = !!(start || picked || sel);
        start = null; picked = null;
        if (sel) self.setSel(null); else paintOverlay();
        if (had) announce();
      }
    });

    // ── 돌려 보기 ──
    function probe(x, y) {
      tags[x + ',' + y] = true;
      probeN++;
      paintContent();
      if (cfg.onProbe) cfg.onProbe(probeN);
    }
    function stopLive() {
      dead = true;
      if (timerId) { clearInterval(timerId); timerId = null; }
    }
    function ctrlStateRefresh() {
      var st = (result && result.state) || state;
      refreshers.forEach(function (fn) { fn(st); });
    }
    function liveRender() {
      paintContent();
      var shorted = !!(result && (result.short || (result.state && result.state.shorted) || (state && state.shorted)));
      shortBand.hidden = !shorted;
      var hasFlow = !!(result && result.flow);
      var hasN = termPts(liveDrawing()).some(function (t) { return t.name === 'N'; });   // 판에 실제로 놓인 N 기준(빌더는 src 가 늘 R · S · T · N)
      legend.textContent = '주황 선 = 전기가 와 있음 · 움직이는 점선 = 전기가 흐르는 길(전원 → 부하' + (hasN ? ' → N)' : ')');
      legend.hidden = !(hasFlow && flowOn);
      bFlow.hidden = !hasFlow;
      if (result && result.unstable) judge.show('warn', '', UNSTABLE_TEXT);
      else if (judge.kind === 'warn') judge.clear();
    }
    function act(action) {
      if (dead || mode !== 'live') return;
      result = NET().apply(liveDrawing(), devices, state, action, faults);
      tags = {};
      liveRender();
      ctrlStateRefresh();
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
      result = NET().settle(liveDrawing(), devices, state, faults);
      tags = {};
      liveRender();
      ctrlStateRefresh();
    }
    function nameBefore(list, c, id) {
      var pre = c.slice(0, c.indexOf(':') + 1);
      var n = list.filter(function (x) { return x.indexOf(pre) === 0; }).length;
      return n > 1 ? ((devices[id] && devices[id].label) || id) + ' · ' : '';
    }
    function isOutCtrl(c) { return !!(devices[c] && devices[c].kind === 'out'); }
    function buildControls(list0) {
      ctrlEl.textContent = '';
      refreshers = [];
      // 컨트롤러 출력은 따로 모아 맨 뒤에 둔다
      var list = list0.filter(function (c) { return !isOutCtrl(c); }).concat(list0.filter(isOutCtrl));
      var outNoted = false;
      list.forEach(function (c) {
        if (isOutCtrl(c) && !outNoted) {
          outNoted = true;
          var on = h('p', 'sq-note', ctrlEl);
          on.style.flex = '0 0 100%';
          on.style.margin = '4px 0 0';
          h('b', null, on, '컨트롤러 출력 ');
          on.appendChild(document.createTextNode('컨트롤러가 정하는 출력을 손으로 켜 봅니다. 컨트롤러에 전원이 없으면 출력이 닫히지 않습니다.'));
        }
        if (c.indexOf('env:') === 0) {
          var name = c.slice(4);
          var lab = h('label', null, ctrlEl);
          var cb = h('input', null, lab);
          cb.type = 'checkbox';
          h('span', null, lab, envLabels[name] || name);
          cb.addEventListener('change', function () { act(['env', name, cb.checked]); });
          refreshers.push(function (st) { cb.checked = !!(st.env && st.env[name]); });
          return;
        }
        if (c.indexOf('trip:') === 0) {
          var tid = c.slice(5), tpre = nameBefore(list, c, tid);
          var tb = h('button', null, ctrlEl, tpre + '과부하 걸기');
          tb.type = 'button';
          tb.setAttribute('aria-label', ((devices[tid] && devices[tid].label) || tid) + ' 과부하 걸기 또는 풀기');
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
          var fid = c.slice(5), fpre = nameBefore(list, c, fid);
          var fb = h('button', null, ctrlEl, fpre + '과열퓨즈 끊기');
          fb.type = 'button';
          fb.setAttribute('aria-label', ((devices[fid] && devices[fid].label) || fid) + ' 끊기 또는 새것으로 바꾸기');
          fb.addEventListener('click', function () { toggleFuse(fid); });
          refreshers.push(function () {
            var cut = fuseCut(fid);
            fb.textContent = fpre + (cut ? '과열퓨즈 새것으로' : '과열퓨즈 끊기');
            fb.setAttribute('aria-pressed', cut ? 'true' : 'false');
          });
          return;
        }
        var dev = devices[c] || {};
        if (dev.kind === 'push') {
          var pb = h('button', 'push', ctrlEl, dev.controlLabel || dev.label || c);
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
        var sb = h('button', null, ctrlEl);   // 유지형 스위치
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
      ctrlStateRefresh();
    }

    function setMode(next) {
      mode = next;
      if (next !== 'edit') eraser = false;
      bPower.hidden = next === 'live';
      bFix.hidden = next !== 'live';
      ctrlEl.hidden = next !== 'live';
      if (next !== 'live') { shortBand.hidden = true; legend.hidden = true; bFlow.hidden = true; }
      start = null; hover = null; picked = null; cancelDown();
      refreshAll();
      notify();
    }
    function startLive() {
      if (busy) return;
      var N = NET();
      if (!N || !N.settle || !N.initState || !N.apply) { judge.show('warn', '', ERR_TEXT); return; }
      var cd = cleanNow();
      if (termsShort()) return;
      var hasLoad = cd.parts.some(function (p) { var sp = partSpan(p.s, devices); return sp && sp.kind !== 'contact'; });
      if (!hasLoad) { judge.show('warn', '', MSG.noLoad); return; }
      stopLive();
      dead = false;
      judge.clear();
      self._live = cd;
      state = N.initState(devices, env);
      faults = [];
      tags = {};
      probeN = 0;
      result = N.settle(cd, devices, state, faults);
      setMode('live');
      var list = typeof cfg.controls === 'function' ? cfg.controls(cd) : (cfg.controls || []);
      buildControls(list);
      liveRender();
      var hasTimer = Object.keys(devices).some(function (k) { return devices[k].kind === 'timer'; });
      if (hasTimer) {
        timerId = setInterval(function () {
          if (document.hidden || dead) return;
          var t = (result && result.timers) || {};
          var counting = Object.keys(t).some(function (id) { return !t[id].done && result.on && result.on[id]; });
          if (counting) act(['wait', 0.1]);
        }, 100);
      }
    }
    function backToEdit() {
      stopLive();
      self._live = null;
      result = null; state = null; tags = {};
      judge.clear();
      setMode('edit');
    }

    // 과제 판에서 단자가 다 놓이지 않았으면 알리고 true(전원 넣기 · 채점을 막는다)
    function termsShort() {
      if (!gateTerms) return false;
      var miss = missingNow();
      if (!miss.length) return false;
      judge.show('warn', '', MSG.needTerms.replace('#', namesObj(miss)));
      return true;
    }
    bPower.addEventListener('click', startLive);
    bFix.addEventListener('click', backToEdit);
    bFlow.addEventListener('click', function () {
      flowOn = !flowOn;
      bFlow.setAttribute('aria-pressed', flowOn ? 'true' : 'false');
      legend.hidden = !(flowOn && result && result.flow);
      paintContent();
    });
    bRearm.addEventListener('click', function () { act(['rearm']); });
    if (bGrade) bGrade.addEventListener('click', function () {
      if (termsShort()) return;   // 켜 보기 상태로 다음 단계에 넘어와도 막는다(워크인 ③ → ④)
      cfg.onGrade(self);
    });
    function anyDrawn() { return !!(drawing.wires.length || drawing.parts.length || termPts(drawing).length); }
    bClear.addEventListener('click', function () {
      var has = anyDrawn();
      if (cfg.confirmClear && has && !window.confirm(cfg.confirmClear)) return;
      self.clear();
    });
    bUndo.addEventListener('click', function () {
      var r = popUndo(past);
      if (!r || mode !== 'edit') return;
      past = r.past;
      drawing = cleanNow(r.drawing);
      start = null; picked = null; cancelDown();
      judge.clear();
      refreshAll();
      notify();
    });
    bBig.addEventListener('click', function () { var i = ZOOMS.indexOf(zoom); if (i < ZOOMS.length - 1) { zoom = ZOOMS[i + 1]; paintContent(); } });
    bSmall.addEventListener('click', function () { var i = ZOOMS.indexOf(zoom); if (i > 0) { zoom = ZOOMS[i - 1]; paintContent(); } });

    // ── 바깥에서 쓰는 것 ──
    self.btns = btns;
    self.judge = judge;
    self.getDrawing = function () { return drawing; };
    self.getCleanDrawing = function () { return cleanNow(); };
    self.getSel = function () { return sel; };
    self.getTool = function () { return sel ? 'part' : 'wire'; };   // 바깥 호환용: 도구 단추는 없어졌다
    self.getMode = function () { return mode; };
    self.setSel = function (s) {
      sel = s || null;
      if (sel) eraser = false;   // 부품을 고르면 넣기로
      start = null; picked = null; cancelDown();
      judge.clear();
      refreshAll();
      notify();
    };
    self.setTool = function () { /* 바깥 호환용: 도구 단추는 없어졌다 */ };
    self.setDrawing = function (raw) {
      stopLive(); self._live = null; result = null; state = null; tags = {};
      drawing = cleanNow(raw || null);   // 빈 판(빌더 「모두 치우기」)은 단자도 없다
      past = []; start = null; picked = null; cancelDown();
      judge.clear();
      if (mode === 'live') setMode('edit'); else refreshAll();
      notify();
    };
    self.clear = function () {
      if (mode === 'live') backToEdit();
      if (!anyDrawn()) return;
      past = pushUndo(past, drawing);
      drawing = emptyDrawing(drawing.w, drawing.h, drawing.src);   // 단자까지 비운다(정본 18.2)
      start = null; picked = null; cancelDown();
      judge.clear();
      refreshAll();
      notify();
    };
    self.configure = function (o) {   // 판 크기 · 쓸 수 있는 단자를 바꾸면 그림은 비워진다
      if (mode === 'live') backToEdit();
      if (o.w) spec.w = o.w;
      if (o.h) spec.h = o.h;
      if (o.src) spec.src = o.src.slice();
      drawing = emptyDrawing(spec.w, spec.h, spec.src);
      past = []; start = null; picked = null; cancelDown(); cursor = { x: 0, y: 0 };
      judge.clear();
      refreshAll();
      notify();
    };
    self.update = function (o) {
      if (o.controls) cfg.controls = o.controls;
      if (o.devices) devices = o.devices;
      if (o.env) env = o.env;
      if (o.envLabels) envLabels = o.envLabels;
      if (o.pieces) pieces = o.pieces;
      if (mode === 'edit') refreshAll();
    };
    self.removeParts = function (devId) {   // 부품을 빼면 그림에서도 빠진다
      var nd = copyD(drawing);
      nd.parts = nd.parts.filter(function (p) { var sp = parseS(p.s); return !(sp && sp.dev === devId); });
      if (nd.parts.length === drawing.parts.length) return;
      past = pushUndo(past, drawing);
      drawing = nd;
      picked = null;
      refreshAll();
      notify();
    };
    // 채점이 도는 동안 그리기 · 전원 넣기 · 비우기 · 채점을 잠근다
    self.setBusy = function (b) {
      busy = !!b;
      bPower.disabled = busy;
      bClear.disabled = busy;
      if (bGrade) bGrade.disabled = busy;
      paintTools();
      if (cfg.tray !== false) renderTray();
    };
    self.destroy = stopLive;
    // 화면에서 숨길 때(형식 바꾸기): 켜 보던 판은 고치기로 돌려 타이머를 멈춘다
    self.pause = function () { if (mode === 'live') backToEdit(); };

    refreshAll();
    return self;
  }

  // ───────── 화면: 그리기 빌더 ─────────
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function lsJson(k) { try { return JSON.parse(lsGet(k) || 'null'); } catch (e) { return null; } }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtAt(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function buildOps() { return (window.BTSeqBuild && window.BTSeqBuild.ops) || null; }

  function initDrawBuilder(root) {
    var u = U(), h = u.h;
    var BO = buildOps();
    var work0 = safeRestore(lsJson(WORK_KEY));
    var size = work0.size, parts = work0.parts;
    var saves = BO ? BO.cleanSaves(lsJson(SAVES_KEY)) : [];
    var lastWork = '', warnedStore = false;

    function safeRestore(raw) {
      try { return restoreWork(raw); } catch (e) { return restoreWork(null); }
    }
    // 저장 목록의 한 칸은 { name, at, parts, board: { size, drawing } } — 칸 빌더와 같은 꼴을 빌려 쓴다(옛 power 는 읽고 버림)
    function entryWork(e) {
      var b = isObj(e.board) ? e.board : {};
      return safeRestore({ size: b.size, parts: e.parts, drawing: b.drawing });
    }

    root.textContent = '';
    // 판 크기(전원은 고르지 않는다 — 전원 단자 R · S · T · N 을 판에 직접 놓는다, 정본 18.2)
    var setup = h('div', 'sq-draw-setup', root);
    var ls = h('label', null, setup); h('span', null, ls, '판 크기 ');
    var selSize = h('select', null, ls); selSize.setAttribute('aria-label', '판 크기');
    Object.keys(SIZES).forEach(function (k) { var o = h('option', null, selSize, SIZES[k].text); o.value = k; });
    selSize.value = size;

    var grid = h('div', 'sq-bld', root);
    var pick = h('aside', 'sq-bld-pick', grid);
    pick.setAttribute('aria-label', '부품 꺼내기');
    h('h3', null, pick, '부품 꺼내기');
    var work = h('div', 'sq-bld-work', grid);
    var fbHost = h('div', null, work);

    var pickButtons = [];
    var groupBoxes = Object.create(null);   // 같은 이름 묶음은 한 곳에(그리기 판에만 있는 부품도 그 묶음 끝에)
    typeTable().list.forEach(function (t) {
      var groupBox = groupBoxes[t.group];
      if (!groupBox) {
        var g = h('div', 'sq-pickgroup', pick);
        h('h4', null, g, t.group);
        groupBox = groupBoxes[t.group] = h('div', 'sq-pickbtns', g);
      }
      var bt = h('button', null, groupBox, t.button);
      bt.type = 'button';
      bt.setAttribute('aria-label', t.button + ' 꺼내기');
      bt.addEventListener('click', function () { addOne(t.type); });
      pickButtons.push(bt);
    });

    function devs() { return devicesOf(parts); }
    function piecesAll() {
      var out = [];
      parts.forEach(function (p) {
        piecesOf(p).forEach(function (pc) {
          out.push({ s: pc.s, sym: pc.sym, text: pc.text, sub: pc.sub, poles: pc.poles, part: p.id, partLabel: partLabel(p) });
        });
      });
      return out;
    }
    function persistWork() {
      var s = JSON.stringify({ v: 1, size: size, parts: parts, drawing: fb.getDrawing() });
      if (s === lastWork) return;
      lastWork = s;
      if (!lsSet(WORK_KEY, s) && !warnedStore) {
        warnedStore = true;
        sj.show('warn', '', '이 기기에 저장하지 못했습니다.');
      }
    }

    var mine = null;
    function renderMine(live) {
      if (!mine) return;
      var a = document.activeElement;
      var fi = (a && mine.contains(a)) ? Array.prototype.indexOf.call(mine.querySelectorAll('button, select'), a) : -1;
      mine.textContent = '';
      fb.termRow(mine);   // 맨 위 「전원 단자」 R · S · T · N
      if (!parts.length) {
        h('p', 'sq-emptyline', mine, '왼쪽에서 부품을 꺼내 판에 놓으세요.');
        return;
      }
      parts.forEach(function (p) {
        var t = typeOf(p.type);
        var label = partLabel(p);
        var row = h('div', 'sq-mypart sq-hasdel', mine);
        row.appendChild(u.partSym(t.sym));
        h('span', 'sq-pname', row, label);
        if (t.kind === 'timer') {
          var sel = h('select', null, row);
          sel.setAttribute('aria-label', label + ' 시간');
          DELAYS.forEach(function (d) {
            var o = h('option', null, sel, d + '초');
            o.value = String(d);
            if (d === delayOf(p)) o.selected = true;
          });
          sel.disabled = !!live;
          sel.addEventListener('change', function () { setDelay(p.id, +sel.value); });
        }
        var box = h('div', 'sq-pieces', row);
        fb.pieceButtons(box, piecesOf(p), label);
        var del = h('button', 'sq-del', row, '×');
        del.type = 'button';
        del.setAttribute('aria-label', label + ' 빼기');
        del.disabled = !!live;
        del.addEventListener('click', function () { dropOne(p.id); });
      });
      if (fi >= 0) { var nb = mine.querySelectorAll('button, select')[fi]; if (nb && !nb.disabled) { try { nb.focus(); } catch (e) {} } }
    }
    function setPickDisabled(live) { pickButtons.forEach(function (b) { b.disabled = !!live; }); }

    function addOne(type) {
      var r = addPart(parts, type);
      if (r.msg) { fb.judge.show('warn', '', r.msg); return; }
      parts = r.parts;
      fb.update({ devices: devs().devices, env: devs().env, envLabels: devs().envLabels, pieces: piecesAll() });
      renderMine(fb.getMode() === 'live');
      persistWork();
    }
    function dropOne(id) {
      var s = fb.getSel(), sp = s && parseS(s);
      if (sp && sp.dev === id) fb.setSel(null);
      fb.removeParts(id);
      parts = parts.filter(function (p) { return p.id !== id; });
      fb.update({ devices: devs().devices, env: devs().env, envLabels: devs().envLabels, pieces: piecesAll() });
      renderMine(fb.getMode() === 'live');
      persistWork();
    }
    function setDelay(id, d) {
      parts = parts.map(function (p) { return p.id === id ? { id: p.id, type: p.type, delay: d } : p; });
      fb.update({ devices: devs().devices, pieces: piecesAll() });
      renderMine(false);
      persistWork();
    }

    var fb = DrawBoard({
      host: fbHost, devices: devs().devices, env: devs().env, envLabels: devs().envLabels,
      src: TERMS, w: SIZES[size].w, h: SIZES[size].h, pieces: piecesAll(), board: work0.drawing, tray: false,
      controls: function (cd) { return controlsOf(parts, cd); },
      onUpdate: function (self) {
        renderMine(self.getMode() === 'live');
        setPickDisabled(self.getMode() === 'live');
        persistWork();
      }
    });
    // 「내 부품」 줄은 도구 줄 아래 부품 상자 자리에 그린다
    mine = fb.trayEl;
    var mh = h('h3', null, null, '내 부품');
    mine.parentNode.insertBefore(mh, mine);

    var bAll = h('button', 'b-btn', fb.btns, '모두 치우기');
    bAll.type = 'button';
    bAll.addEventListener('click', function () {
      if (parts.length && !window.confirm('꺼낸 부품과 판을 모두 치울까요?')) return;
      parts = [];
      fb.setSel(null);
      fb.update({ devices: devs().devices, env: devs().env, envLabels: devs().envLabels, pieces: piecesAll() });
      fb.setDrawing(null);
      persistWork();
    });

    function empty() {
      var d = fb.getDrawing();
      return !parts.length && !d.wires.length && !d.parts.length && !termPts(d).length;
    }
    function applySetup() {
      fb.setSel(null);
      fb.configure({ w: SIZES[size].w, h: SIZES[size].h, src: TERMS });
      persistWork();
    }
    selSize.addEventListener('change', function () {
      if (!empty() && !window.confirm(MSG.confirmReset)) { selSize.value = size; return; }
      size = selSize.value;
      applySetup();
    });

    // 이름 붙여 저장
    var saveBox = h('div', 'sq-sub', work);
    var row = h('div', 'sq-saverow', saveBox);
    var nameIn = h('input', null, row);
    nameIn.type = 'text';
    nameIn.maxLength = NAME_MAX;
    nameIn.setAttribute('aria-label', '회로 이름');
    var bSave = h('button', 'b-btn', row, '저장');
    bSave.type = 'button';
    var sj = u.makeJudge(saveBox);
    h('p', 'sq-note', saveBox, '저장한 회로는 이 기기의 이 브라우저에만 남습니다.');
    h('h3', null, saveBox, '저장한 회로');
    var listEl = h('ul', 'sq-saves', saveBox);

    function persistSaves() {
      if (lsSet(SAVES_KEY, JSON.stringify(saves))) return true;
      sj.show('warn', '', '이 기기에 저장하지 못했습니다.');
      return false;
    }
    function renderSaves() {
      listEl.textContent = '';
      if (!saves.length) {
        var li0 = h('li', 'sq-emptyline', listEl, '저장한 회로가 없습니다.');
        li0.style.borderBottom = '0';
        return;
      }
      saves.forEach(function (e) {
        var li = h('li', 'sq-saveitem', listEl);
        h('span', 'sq-sname', li, e.name);
        var count = entryWork(e).parts.length;
        h('span', 'sq-smeta', li, (fmtAt(e.at) ? fmtAt(e.at) + ' · ' : '') + '부품 ' + count + '개');
        var bx = h('div', 'sq-sbtns', li);
        var bl = h('button', null, bx, '불러오기'); bl.type = 'button';
        bl.setAttribute('aria-label', '「' + e.name + '」 불러오기');
        bl.addEventListener('click', function () { loadSave(e); });
        var bd = h('button', null, bx, '지우기'); bd.type = 'button';
        bd.setAttribute('aria-label', '「' + e.name + '」 지우기');
        bd.addEventListener('click', function () { dropSave(e.name); });
      });
    }
    bSave.addEventListener('click', function () {
      if (!BO) { sj.show('warn', '', ERR_TEXT); return; }
      var nm = nameIn.value.trim();
      var r = BO.saveInto(saves, nm, parts, { size: size, drawing: fb.getDrawing() }, new Date().toISOString());
      if (r.list === saves) { sj.show('warn', '', r.msg); return; }
      if (r.needConfirm && !window.confirm('「' + nm + '」 회로가 이미 있습니다. 덮어쓸까요?')) return;
      var before = saves;
      saves = r.list;
      if (!persistSaves()) { saves = before; return; }
      renderSaves();
      sj.show('ok', '', r.msg);
    });
    function loadSave(e) {
      if ((parts.length || !empty()) && !window.confirm('지금 판을 치우고 「' + e.name + '」 회로를 불러올까요?')) return;
      var w = entryWork(e);
      parts = w.parts; size = w.size;
      selSize.value = size;
      fb.setSel(null);
      fb.update({ devices: devs().devices, env: devs().env, envLabels: devs().envLabels, pieces: piecesAll() });
      fb.configure({ w: SIZES[size].w, h: SIZES[size].h, src: TERMS });
      fb.setDrawing(w.drawing);   // 옛 저장 그림도 그 꼴대로 단자가 놓여 열린다(restoreWork)
      nameIn.value = e.name;
      persistWork();
      sj.show('', '', '「' + e.name + '」 회로를 불러왔습니다.');
    }
    function dropSave(name) {
      if (!window.confirm('「' + name + '」 회로를 지울까요?')) return;
      var before = saves, at = 0;
      saves.forEach(function (e, i) { if (e.name === name) at = i; });
      saves = BO.removeSave(saves, name);
      if (!persistSaves()) { saves = before; return; }
      renderSaves();
      var dels = listEl.querySelectorAll('.sq-sbtns button:last-child');
      var next = dels[Math.min(at, dels.length - 1)] || nameIn;
      try { next.focus(); } catch (e2) {}
    }

    renderMine(false);
    renderSaves();
    // 페이지를 떠날 때 고치기로 돌려 둔다(뒤로 가기로 돌아오면 「켜진 채 멈춤」이 되지 않게)
    window.addEventListener('pagehide', function () { fb.pause(); fb.destroy(); });
    root.addEventListener('sq-pane-hide', function () { fb.pause(); });
    return { destroy: fb.destroy, pause: fb.pause };
  }

  // ───────── 형식 단추 「빈칸 넣기 | 자유 형식」 ─────────
  // bar 안의 button[data-mode="grid"|"draw"] 를 켜고 끄며, panes = { grid: 요소, draw: 요소 } 를 보였다 숨긴다.
  // 한 페이지에 여러 개를 둘 수 있다: 모두 같은 값(bt-seq-mode)을 읽고, 하나를 바꾸면 문서에 'sq-mode-change' 를 쏘아 나머지도 따라 바뀐다.
  function initModeSwitch(bar, panes, note) {
    var NOTES = {
      grid: '줄과 칸에 부품을 넣어 회로를 만듭니다.',
      draw: '점과 점 사이에 선과 부품을 그려 회로를 만듭니다. 전원 단자에서부터 직접 이어야 합니다.'
    };
    var cur = lsGet(MODE_KEY) === 'draw' ? 'draw' : 'grid';
    var buttons = bar.querySelectorAll('button[data-mode]');
    function paint() {
      Array.prototype.forEach.call(buttons, function (b) {
        b.setAttribute('aria-pressed', b.getAttribute('data-mode') === cur ? 'true' : 'false');
      });
      panes.grid.hidden = cur !== 'grid';
      panes.draw.hidden = cur !== 'draw';
      if (note) note.textContent = NOTES[cur];
    }
    // 바뀐 값을 받는다(내가 눌렀든 다른 단추 줄이 눌렸든 같은 길)
    function apply(m) {
      m = m === 'draw' ? 'draw' : 'grid';
      if (m === cur) return;
      var gone = panes[cur];
      cur = m;
      paint();
      // 숨긴 쪽 판에 알린다: 켜 보던 판의 타이머를 멈추게
      try { gone.dispatchEvent(new CustomEvent('sq-pane-hide')); } catch (e) {}
    }
    document.addEventListener('sq-mode-change', function (e) { apply(e && e.detail); });
    Array.prototype.forEach.call(buttons, function (b) {
      b.addEventListener('click', function () {
        var m = b.getAttribute('data-mode') === 'draw' ? 'draw' : 'grid';
        if (m === cur) return;
        lsSet(MODE_KEY, m);
        var sent = false;
        try { document.dispatchEvent(new CustomEvent('sq-mode-change', { detail: m })); sent = true; } catch (e) {}
        if (!sent) apply(m);
      });
    });
    paint();
  }

  // ───────── 자유 형식 화면 공통 도구 ─────────
  function DD() { return (typeof window !== 'undefined' && window.BTSeqDrawData) || null; }

  // 저장 글자 → 정리한 그림(깨진 글자 · 없는 조각 · 판 밖은 버린다). opts = ops.clean 의 opts
  function parseBoard(str, opts) {
    var raw = null;
    try { raw = JSON.parse(str || 'null'); } catch (e) { raw = null; }
    return clean(raw, opts);
  }
  // 단계 정하기: 저장 표시(통과한 마지막 단계 번호)와 기록(통과한 가장 큰 단계 번호) 중 큰 쪽.
  // passed = 통과한 단계 수, cur = 지금 단계(0부터, 통과하지 않은 첫 단계 — 다 통과했으면 마지막), done = 모두 통과
  function pickStage(saved, recorded, count) {
    var a = isInt(saved) ? saved : 0, b = isInt(recorded) ? recorded : 0;
    var passed = Math.max(0, Math.min(count, Math.max(a, b)));
    return { passed: passed, cur: Math.min(passed, count - 1), done: passed >= count };
  }
  // 시간으로 끊어 돌린다. runner.step(n) 은 n 상태를 돌고 끝났으면 결과를, 아직이면 null 을 돌려준다.
  // 한 번에 budget(ms) 어치만 돌고 wait 로 숨을 돌려 주므로 화면이 얼지 않는다. o = { total, budget, chunk, now, wait, onProgress(0~1), onDone(결과) }
  function sliceRun(runner, o) {
    var budget = o.budget || 40, chunk = o.chunk || 8, total = o.total || 1, steps = 0, stopped = false;
    var now = o.now || function () { return Date.now(); };
    var wait = o.wait || function (fn) { setTimeout(fn, 0); };
    function tick() {
      if (stopped) return;
      var t0 = now(), r = null;
      do { r = runner.step(chunk); steps += chunk; } while (!r && now() - t0 < budget);
      if (r) { if (o.onProgress) o.onProgress(1); o.onDone(r); return; }
      if (o.onProgress) o.onProgress(Math.min(0.99, steps / total));
      wait(tick);
    }
    wait(tick);
    return { cancel: function () { stopped = true; } };
  }
  ops.parseBoard = parseBoard;
  ops.pickStage = pickStage;
  ops.sliceRun = sliceRun;

  function errBox(host) {
    host.textContent = '';
    var p = document.createElement('p');
    p.className = 'sq-err';
    p.textContent = ERR_TEXT;
    host.appendChild(p);
    return { destroy: function () {}, pause: function () {} };
  }
  // 숨겨질 때(sq-pane-hide 가 host 나 그 부모 · 자식에 옴) · 페이지를 떠날 때 pause 를 부른다. 돌려주는 함수가 걸어 둔 것을 푼다
  function bindHide(host, pause) {
    function onHide(e) {
      var t = e && e.target;
      if (t && t.nodeType === 1 && (t === host || t.contains(host) || host.contains(t))) pause();
    }
    function onPage() { pause(); }
    document.addEventListener('sq-pane-hide', onHide, true);
    window.addEventListener('pagehide', onPage);
    return function () {
      document.removeEventListener('sq-pane-hide', onHide, true);
      window.removeEventListener('pagehide', onPage);
    };
  }
  // 판 저장 한 벌: 바뀐 글자만 쓰고, 못 쓰면 한 번만 알린다
  function boardSaver(key, noteEl) {
    var last = null, warned = false;
    return function (drawing) {
      var s = JSON.stringify(drawing);
      if (s === last) return;
      last = s;
      if (!lsSet(key, s) && !warned) {
        warned = true;
        noteEl.textContent = '이 기기에 저장하지 못했습니다. 새로 고치면 판이 비워집니다.';
      }
    };
  }
  function pieceNamesOf(pieces) { return (pieces || []).map(function (p) { return isStr(p) ? p : p.s; }); }
  function cfgOpts(c) { return { devices: c.devices, pieces: pieceNamesOf(c.pieces), w: c.w, h: c.h, src: c.src }; }

  // ───────── 기초 과제 8개 자유 형식 ─────────
  function basicDraw(host, opts) {
    var u = U(), h = u && u.h;
    var D = window.BTSeqData, data = DD();
    if (!u || !D || !D.missions || !data || !data.basic || !NET() || !NET().runChecks) return errBox(host);
    var missions = D.missions, UNIT = 'seq:basic';
    var cur = 0, board = null, cfg = null, dead = false;
    host.textContent = '';

    var grid = h('div', 'sq-basic', host);
    var nav = h('nav', null, grid);
    nav.setAttribute('aria-label', '과제 목록');
    var ul = h('ul', 'sq-list', nav);
    var main = h('div', 'sq-main', grid);
    var title = h('h3', null, main);
    title.style.marginTop = '0';
    var goal = h('p', 'sq-goal', main);
    var boardHost = h('div', null, main);
    var note = h('p', 'sq-note', main);
    // 답 · 해설: 막히면 언제든 연다(과제를 바꾸면 접는다). 모범 그림은 열 때 만들고 닫으면 치운다
    var ans = h('div', 'sq-answer', main);
    var bAns = h('button', 'b-btn', ans, '답 · 해설 보기'); bAns.type = 'button';
    var ansBody = h('div', 'sq-answer-body', ans);
    ansBody.id = 'sq-basic-draw-answer';
    bAns.setAttribute('aria-controls', ansBody.id);
    var model = null;

    function recKey(m) { return UNIT + '#' + m.id + '-draw'; }
    function closeModel() { if (model) { model.pause(); model.destroy(); model = null; } }
    function setAnswerOpen(open) {
      closeModel();
      ansBody.textContent = '';
      ansBody.hidden = !open;
      bAns.textContent = open ? '답 · 해설 접기' : '답 · 해설 보기';
      bAns.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (!open || !cfg || !cfg.model) return;
      var m = missions[cur];
      h('h4', null, ansBody, '답');
      h('p', 'sq-note', ansBody, '여기 보인 답은 한 가지 예입니다. 똑같이 움직이면 다르게 그려도 통과합니다. 고칠 수는 없고, 전원을 넣어 켜 볼 수 있습니다.');
      model = DrawBoard({
        host: h('div', null, ansBody), readOnly: true, devices: cfg.devices, env: cfg.env, envLabels: cfg.envLabels,
        src: cfg.model.src || cfg.src, w: cfg.model.w || cfg.w, h: cfg.model.h || cfg.h,
        board: cfg.model, controls: cfg.controls || []
      });
      if (m.explain && m.explain.length) {
        h('h4', null, ansBody, '해설');
        var ol = h('ol', 'sq-read', ansBody);
        m.explain.forEach(function (t) { h('li', null, ol, t); });
      }
    }
    bAns.addEventListener('click', function () { setAnswerOpen(ansBody.hidden); });
    function renderList() {
      var a = document.activeElement;
      var fi = (a && ul.contains(a)) ? Array.prototype.indexOf.call(ul.querySelectorAll('button'), a) : -1;
      ul.textContent = '';
      missions.forEach(function (m, i) {
        var li = h('li', null, ul);
        var b = h('button', null, li);
        b.type = 'button';
        if (i === cur) b.setAttribute('aria-current', 'true');
        h('span', 'no', b, String(i + 1));
        h('span', null, b, m.title);
        if (u.isPassed(recKey(m))) h('span', 'pass', b, '통과');
        b.addEventListener('click', function () { if (i !== cur) load(i); });
      });
      if (fi >= 0) { var nb = ul.querySelectorAll('button')[fi]; if (nb) { try { nb.focus(); } catch (e) {} } }
    }
    function stopBoard() { if (board) { board.pause(); board.destroy(); board = null; } }
    function load(i) {
      stopBoard();
      cur = i;
      var m = missions[cur];
      cfg = data.basic(m);
      title.textContent = m.title;
      goal.textContent = m.goal;
      note.textContent = '';
      boardHost.textContent = '';
      var key = 'bt-seq-draw2-basic-' + m.id;   // 12-03 키 그대로(옛 v 2 그림은 그 자리 단자째 v 3 으로 열림). 옛 키(bt-seq-draw-basic-)의 그림은 읽지도 지우지도 않는다
      var save = boardSaver(key, note);
      board = DrawBoard({
        host: boardHost, devices: cfg.devices, env: cfg.env, envLabels: cfg.envLabels, src: cfg.src, w: cfg.w, h: cfg.h,
        pieces: cfg.pieces, controls: cfg.controls || [],
        board: parseBoard(lsGet(key), cfgOpts(cfg)),
        onUpdate: function (self) { save(self.getDrawing()); },
        onGrade: grade
      });
      ans.hidden = !cfg.model;
      setAnswerOpen(false);
      renderList();
    }
    function grade(self) {
      var m = missions[cur], r;
      try { r = NET().runChecks(cfg.task, self.getCleanDrawing()); } catch (e) { self.judge.show('warn', '', ERR_TEXT); return; }
      if (r.pass) self.judge.show('ok', '통과', m.learn);
      else self.judge.show('bad', '', r.message);
      // 기초 과제는 채점할 때마다 남긴다(빈칸 넣기 판과 같다)
      u.record(UNIT, recKey(m), !!r.pass, note);
      renderList();
    }
    function pause() { if (board) board.pause(); if (model) model.pause(); }
    var unbind = bindHide(host, pause);
    var offPassed = u.onPassed(function () { if (!dead) renderList(); });
    load(0);
    return {
      pause: pause,
      destroy: function () { dead = true; unbind(); stopBoard(); closeModel(); if (typeof offPassed === 'function') offPassed(); }
    };
  }

  // ───────── 보온배식대 직접 만들기 자유 형식 ─────────
  function equipDraw(host, eq, opts) {
    opts = opts || {};
    var u = U(), h = u && u.h, data = DD();
    if (!u || !eq || !eq.build || !data || !data.equip || !NET() || !NET().runChecks) return errBox(host);
    var UNIT = 'seq:equip', REC_KEY = UNIT + '#bm-build-draw';
    var cfg = data.equip(eq), dead = false, model = null, modelBox = null;
    host.textContent = '';

    h('p', 'sq-goal', host, eq.build.goal);
    var rules = eq.build.drawRules || eq.build.rules;
    if (rules && rules.length) {
      var ul = h('ul', 'sq-rules', host);
      rules.forEach(function (t) { h('li', null, ul, t); });
    }
    var boardHost = h('div', null, host);
    var note = h('p', 'sq-note', host);
    var modelHost = h('div', null, host);

    var key = 'bt-seq-draw2-equip-' + eq.id;   // 12-03 키 그대로(옛 v 2 그림은 그 자리 단자째 v 3 으로 열림). 옛 키의 그림은 읽지도 지우지도 않는다
    var save = boardSaver(key, note);
    var board = DrawBoard({
      host: boardHost, devices: cfg.devices, env: cfg.env, envLabels: cfg.envLabels, src: cfg.src, w: cfg.w, h: cfg.h,
      pieces: cfg.pieces, controls: cfg.controls || [],
      board: parseBoard(lsGet(key), cfgOpts(cfg)),
      onUpdate: function (self) { save(self.getDrawing()); },
      onGrade: grade
    });

    function showModel() {
      if (model || !cfg.model) return;
      modelBox = h('div', 'sq-sub', modelHost);
      h('h4', null, modelBox, '완성 회로');
      h('p', 'sq-note', modelBox, '모범 그림입니다. 고칠 수는 없고, 전원을 넣어 켜 볼 수 있습니다. 만든 회로와 견주어 보세요.');
      model = DrawBoard({
        host: h('div', null, modelBox), readOnly: true, devices: cfg.devices, env: cfg.env, envLabels: cfg.envLabels,
        src: cfg.model.src || cfg.src, w: cfg.model.w || cfg.w, h: cfg.model.h || cfg.h,
        board: cfg.model, controls: cfg.controls || [], zoom: 0.75
      });
    }
    function grade(self) {
      var r;
      try { r = NET().runChecks(cfg.task, self.getCleanDrawing()); } catch (e) { self.judge.show('warn', '', ERR_TEXT); return; }
      if (r.pass) self.judge.show('ok', '통과', eq.build.learn + ' 아래에 완성 회로가 열렸습니다. 만든 회로와 견주어 보세요.');
      else self.judge.show('bad', '', r.message);
      // 통과한 뒤에는 기록을 건드리지 않는다(만든 판으로 이것저것 해 보다가 통과가 오답으로 덮이지 않게)
      if (!u.isPassed(REC_KEY)) u.record(UNIT, REC_KEY, !!r.pass, note, true);
      if (r.pass) {
        showModel();
        if (opts.onPass) opts.onPass();
      }
    }
    function pause() { board.pause(); if (model) model.pause(); }
    var unbind = bindHide(host, pause);
    if (u.isPassed(REC_KEY)) showModel();
    var offPassed = u.onPassed(function () { if (!dead && u.isPassed(REC_KEY)) showModel(); });
    return {
      pause: pause,
      destroy: function () {
        dead = true; unbind(); pause(); board.destroy(); if (model) model.destroy();
        if (typeof offPassed === 'function') offPassed();
      }
    };
  }

  // ───────── 워크인 냉동 시퀀스 자유 형식 ①~④ ─────────
  var STAGE_NO = ['①', '②', '③', '④', '⑤', '⑥'];
  function walkinDraw(host, wk, opts) {
    opts = opts || {};
    var u = U(), h = u && u.h, data0 = DD();
    var data = (u && wk && data0 && data0.walkin) ? data0.walkin(wk.id) : null;
    if (!data || !data.stages || !data.stages.length || !NET() || !NET().tableRunner) return errBox(host);
    var UNIT = 'seq:walkin', stages = data.stages, n = stages.length;
    var BKEY = 'bt-seq-draw-walkin-' + wk.id, SKEY = 'bt-seq-draw-walkin-stage-' + wk.id;
    function recKey(k) { return UNIT + '#' + wk.id + '-' + k + '-draw'; }   // k = 단계 번호(1부터)
    function recordedMax() {
      var m = 0;
      for (var k = 1; k <= n; k++) if (u.isPassed(recKey(k))) m = k;
      return m;
    }
    function savedStage() { var v = parseInt(lsGet(SKEY), 10); return isFinite(v) ? v : 0; }

    var pick0 = pickStage(savedStage(), recordedMax(), n);
    var passedN = pick0.passed, cur = pick0.cur;
    var grading = false, job = null, peeked = false, dead = false, model = null;
    host.textContent = '';

    var stageList = h('ul', 'sq-list', host);
    stageList.setAttribute('aria-label', '단계');
    var goal = h('p', 'sq-goal', host);
    var rulesEl = h('ul', 'sq-rules', host);
    var boardHost = h('div', null, host);
    var note = h('p', 'sq-note', host);
    var nextRow = h('div', 'sq-btns', host);
    var bNext = h('button', 'b-btn b-pri', nextRow, '다음 단계로'); bNext.type = 'button';
    var peekRow = h('div', 'sq-btns', host);
    var bPeek = h('button', 'b-btn', peekRow, '완성 회로 먼저 보기'); bPeek.type = 'button';
    var modelHost = h('div', null, host);

    function rulesUpTo(k) {
      var out = [], seen = {};
      for (var i = 0; i <= k; i++) {
        (stages[i].rules || []).forEach(function (t) { if (!seen[t]) { seen[t] = true; out.push(t); } });
      }
      return out;
    }
    function paintStage() {
      stageList.textContent = '';
      stages.forEach(function (st, i) {
        var li = h('li', null, stageList);
        var b = h('button', null, li);
        b.type = 'button';
        b.disabled = i !== cur;   // 단계는 앞으로만 간다 — 지난 단계는 다시 열지 않는다
        if (i === cur) b.setAttribute('aria-current', 'true');
        h('span', 'no', b, STAGE_NO[i] || String(i + 1));
        h('span', null, b, st.title);
        if (i < passedN) h('span', 'pass', b, '✓');
        else if (i > cur) h('span', 'sq-note', b, '잠김');
      });
      goal.textContent = stages[cur].goal;
      rulesEl.textContent = '';
      rulesUpTo(cur).forEach(function (t) { h('li', null, rulesEl, t); });
      bNext.hidden = grading || !(passedN > cur && cur < n - 1);
      var open = passedN >= n || peeked;
      peekRow.hidden = open;
      if (open) showModel();
    }

    function showModel() {
      if (model || !data.model) return;
      var box = h('div', 'sq-sub', modelHost);
      h('h4', null, box, '완성 회로 켜 보기');
      h('p', 'sq-note', box, '모범 그림입니다. 고칠 수는 없고, 전원을 넣어 켜 볼 수 있습니다. 조작 단추는 ' + (STAGE_NO[n - 1] || n) + '단계까지의 입력입니다.');
      model = DrawBoard({
        host: h('div', null, box), readOnly: true, devices: data.devices, env: data.env, envLabels: data.envLabels,
        src: data.model.src || data.src, w: data.model.w || data.w, h: data.model.h || data.h,
        board: data.model, controls: stages[n - 1].controls || [], zoom: 0.75
      });
      if (data.read && data.read.length) {
        h('h4', null, box, '읽는 순서');
        var ol = h('ol', null, box);
        data.read.forEach(function (t) { h('li', null, ol, t); });
      }
      if (data.diff && data.diff.length) {
        h('h4', null, box, '도면과 견주기');
        var dl = h('ul', null, box);
        data.diff.forEach(function (t) { h('li', null, dl, t); });
      }
    }

    var save = boardSaver(BKEY, note);
    var board = DrawBoard({
      host: boardHost, devices: data.devices, env: data.env, envLabels: data.envLabels, src: data.src, w: data.w, h: data.h,
      pieces: stages[cur].pieces, zoom: 0.75,
      controls: function () { return stages[cur].controls || []; },
      needTerms: function () { return stages[cur].terms || null; },
      confirmClear: '판을 모두 비울까요? 통과한 단계는 그대로입니다.',
      board: parseBoard(lsGet(BKEY), { devices: data.devices, pieces: pieceNamesOf(stages[cur].pieces), w: data.w, h: data.h, src: data.src }),
      onUpdate: function (self) { save(self.getDrawing()); },
      onGrade: grade
    });

    function grade(self) {
      if (grading) return;
      var at = cur, st = stages[at], runner;
      try { runner = NET().tableRunner(st.task, self.getCleanDrawing()); } catch (e) { self.judge.show('warn', '', ERR_TEXT); return; }
      grading = true;
      self.setBusy(true);
      bNext.hidden = true;
      var total = Math.pow(2, (st.task.inputs || []).length), shown = -1;
      self.judge.show('', '', '채점 중… 0%');
      job = sliceRun(runner, {
        total: total,
        onProgress: function (f) {
          var pct = Math.floor(f * 10) * 10;   // 10% 단위로만 바꾼다(읽어 주는 장치가 너무 자주 읽지 않게)
          if (pct !== shown && f < 1) { shown = pct; self.judge.show('', '', '채점 중… ' + pct + '%'); }
        },
        onDone: function (r) { finish(r, at); }
      });
    }
    function finish(r, at) {
      job = null;
      grading = false;
      board.setBusy(false);
      var st = stages[at], k = at + 1, key = recKey(k);
      if (r.pass) {
        board.judge.show('ok', '통과', st.learn + (at === n - 1 ? ' 아래에 완성 회로가 열렸습니다. 만든 회로와 견주어 보세요.' : ''));
        passedN = Math.max(passedN, k);
        lsSet(SKEY, String(passedN));
      } else {
        board.judge.show('bad', '', r.message);
      }
      // 통과한 단계는 기록을 다시 건드리지 않는다(서버에 이미 통과가 있으면 그것도 덮지 않는다)
      if (!u.isPassed(key)) u.record(UNIT, key, !!r.pass, note, true);
      paintStage();
      if (pendingPassed) { pendingPassed = false; syncPassed(); }
    }
    function cancelGrade() {
      if (!grading) return;
      if (job) { job.cancel(); job = null; }
      grading = false;
      board.setBusy(false);
      board.judge.clear();
      paintStage();
      if (pendingPassed) { pendingPassed = false; syncPassed(); }
    }

    goal.setAttribute('tabindex', '-1');
    bNext.addEventListener('click', function () {
      if (grading || !(passedN > cur && cur < n - 1)) return;
      cur = Math.min(passedN, n - 1);
      board.update({ pieces: stages[cur].pieces });
      board.judge.clear();
      paintStage();
      // 누른 단추가 숨으므로 초점을 새 단계의 목표 글로 옮긴다
      try { goal.focus(); } catch (e) {}
    });
    bPeek.addEventListener('click', function () { peeked = true; paintStage(); });

    // 학습자를 고르면 그 사람의 기록을 읽어 온다 — 저장 표시와 기록 중 큰 쪽으로 다시 정한다
    var pendingPassed = false;
    function syncPassed() {
      if (dead) return;
      if (grading) { pendingPassed = true; return; }
      var p = pickStage(Math.max(passedN, savedStage()), recordedMax(), n);
      if (p.passed > passedN) {
        passedN = p.passed;
        if (passedN > cur) { cur = Math.min(passedN, n - 1); board.update({ pieces: stages[cur].pieces }); }
        paintStage();
      }
    }
    var offPassed = u.onPassed(syncPassed);

    function pause() {
      cancelGrade();
      board.pause();
      if (model) model.pause();
    }
    var unbind = bindHide(host, pause);
    paintStage();
    return {
      pause: pause,
      destroy: function () {
        dead = true; unbind(); pause(); board.destroy(); if (model) model.destroy();
        if (typeof offPassed === 'function') offPassed();
      }
    };
  }

  // ───────── 시작: sequence-builder.html 에서만 ─────────
  function boot() {
    var bar = document.getElementById('sq-mode');
    var dr = document.getElementById('sq-drawbuilder-root');
    var gr = document.getElementById('sq-builder-root');
    if (!dr || !window.BTSeqUI) return;
    try {
      if (!window.BTSeqBuild) throw new Error('missing');
      initDrawBuilder(dr);
    } catch (e) {
      dr.textContent = '';
      var p = document.createElement('p');
      p.className = 'sq-err';
      p.textContent = ERR_TEXT;
      dr.appendChild(p);
    }
    if (bar && gr) initModeSwitch(bar, { grid: gr, draw: dr }, document.getElementById('sq-mode-note'));
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'complete') boot();
    else document.addEventListener('DOMContentLoaded', boot);
  }

  return { ops: ops, DrawBoard: DrawBoard, initDrawBuilder: initDrawBuilder, initModeSwitch: initModeSwitch,
    basicDraw: basicDraw, equipDraw: equipDraw, walkinDraw: walkinDraw };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = BTSeqDraw; else window.BTSeqDraw = BTSeqDraw;
