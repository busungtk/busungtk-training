/* 시퀀스 회로 실습 — 그리기 판 계산 (sequence-net.js)
 * 점 · 선 · 부품으로 그린 그림을 계산한다. 화면을 모른다.
 * 브라우저에서는 전역 BTSeqNet(먼저 sequence-engine.js 가 떠 있어야 한다), node 에서는 module.exports.
 * 접점의 「동작」 상태 · 타이머 · 고장 규칙은 사다리 엔진(BTSeq)의 함수를 그대로 쓴다.
 * 정본: docs/sequence-circuit-spec.md 15.3 · 15.5, 그림 자료 꼴은 그리기 판 약속 파일(draw-contract) */
(function () {
  'use strict';

  var Eng = (typeof module !== 'undefined' && module.exports) ? require('./sequence-engine.js') : window.BTSeq;

  var MAX_SETTLE = 50;
  var CONTACT_KINDS = { 'switch': 1, push: 1, sensor: 1, trip: 1, relay: 1, timer: 1, fuse: 1 };
  var LOAD2_KINDS = { lamp: 1, heater: 1, motor: 1, relay: 1, timer: 1, valve: 1, buzzer: 1, unit: 1, ctrl: 1 };
  var LOAD3_KINDS = { motor3: 1, heater3: 1 };
  var NO_CONTACT_KINDS = { lamp: 1, heater: 1, motor: 1, valve: 1, buzzer: 1, unit: 1, ctrl: 1, out: 1, motor3: 1, heater3: 1 };
  var DOT_RE = /^(-?\d+),(-?\d+)$/;
  var WIRE_RE =/^(-?\d+),(-?\d+),(-?\d+),(-?\d+)$/;

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function isInt(n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n; }
  function copyArr(a) { return a.slice(); }

  // 조각 이름 → { t: 'c'(접점) | 'm'(주회로 3극) | 'l'(두 끝 부하) | 'l3'(3상 부하), dev, k }
  function parsePiece(s) {
    if (typeof s !== 'string') return null;
    var m = /^load3:(.+)$/.exec(s);
    if (m) return { t: 'l3', dev: m[1], k: null };
    m = /^load:(.+)$/.exec(s);
    if (m) return { t: 'l', dev: m[1], k: null };
    m = /^(.+):(a|b|m)$/.exec(s);
    if (m) return { t: m[2] === 'm' ? 'm' : 'c', dev: m[1], k: m[2] };
    return null;
  }

  // 조각이 차지하는 극 수
  function poleCount(pc, d) {
    if (pc.t === 'm' || pc.t === 'l3') return 3;
    if (pc.t === 'c' && pc.k === 'a' && d && d.kind === 'switch' && isInt(d.poles) && d.poles >= 2) return d.poles;
    return 1;
  }

  // 극 k 가 놓이는 두 점 [x1,y1,x2,y2]
  function poleCell(x, y, dir, k) {
    return dir === 'h' ? [x, y + k, x + 1, y + k] : [x + k, y, x + k, y + 1];
  }

  // ---------- 컴파일: 그림 자료 → 계산용 구조 ----------
  function compile(drawing, devices) {
    drawing = drawing && typeof drawing === 'object' ? drawing : {};
    var w = isInt(drawing.w) && drawing.w > 0 ? drawing.w : 0;
    var h = isInt(drawing.h) && drawing.h > 0 ? drawing.h : 0;
    var idx = function (x, y) { return y * w + x; };
    var inb = function (x, y) { return x >= 0 && y >= 0 && x < w && y < h; };

    var wires = [];
    (Array.isArray(drawing.wires) ? drawing.wires : []).forEach(function (s) {
      var m = WIRE_RE.exec(typeof s === 'string' ? s : '');
      if (!m) return;
      var x1 = +m[1], y1 = +m[2], x2 = +m[3], y2 = +m[4];
      if (Math.abs(x2 - x1) + Math.abs(y2 - y1) !== 1) return;
      if (!inb(x1, y1) || !inb(x2, y2)) return;
      if (x1 > x2 || y1 > y2) { var tx = x1; x1 = x2; x2 = tx; tx = y1; y1 = y2; y2 = tx; }
      wires.push([idx(x1, y1), idx(x2, y2), y1 !== y2, x1 + ',' + y1 + ',' + x2 + ',' + y2]);
    });

    var src = Array.isArray(drawing.src) ? drawing.src : ['R', 'N'];
    var terms = [];
    src.forEach(function (name, i) {
      if (typeof name === 'string' && inb(0, i)) terms.push({ name: name, idx: idx(0, i) });
    });

    var parts = [];
    (Array.isArray(drawing.parts) ? drawing.parts : []).forEach(function (p, i) {
      var cp = { i: i, ok: false };
      parts.push(cp);
      if (!p || typeof p !== 'object' || !isInt(p.x) || !isInt(p.y)) return;
      var pc = parsePiece(p.s);
      if (!pc || !devices || !has(devices, pc.dev)) return;
      var d = devices[pc.dev];
      if (pc.t === 'c' && !has(CONTACT_KINDS, d.kind)) return;
      if (pc.t === 'm' && d.kind !== 'relay' && d.kind !== 'trip') return;
      if (pc.t === 'l' && !has(LOAD2_KINDS, d.kind)) return;
      if (pc.t === 'l3' && !has(LOAD3_KINDS, d.kind)) return;
      var n = poleCount(pc, d);
      var cells = [];
      if (pc.t === 'l3') {
        var pts = [];
        for (var q = 0; q < 3; q++) {
          if (!inb(p.x + q, p.y)) return;
          pts.push(idx(p.x + q, p.y));
        }
        cp.pts = pts;
      } else {
        for (var k = 0; k < n; k++) {
          var c = poleCell(p.x, p.y, p.d, k);
          if (!inb(c[0], c[1]) || !inb(c[2], c[3])) return;
          cells.push([idx(c[0], c[1]), idx(c[2], c[3])]);
        }
      }
      cp.ok = true;
      cp.pc = pc;
      cp.dev = pc.dev;
      cp.d = d;
      cp.cells = cells;
      cp.poles = n;
    });

    // 교차점: 선 네 칸이 다 있고 조각 끝 · 단자 · 검은 점이 없는 점은 가로끼리 · 세로끼리만 잇는다(세로 쪽은 n + 점 번호)
    var mask = new Uint8Array(w * h);
    wires.forEach(function (wr) {
      if (wr[2]) { mask[wr[0]] |= 8; mask[wr[1]] |= 4; } else { mask[wr[0]] |= 2; mask[wr[1]] |= 1; }
    });
    var blocked = new Uint8Array(w * h);
    terms.forEach(function (tm) { blocked[tm.idx] = 1; });
    parts.forEach(function (cp) {
      if (!cp.ok) return;
      (cp.cells || []).forEach(function (c) { blocked[c[0]] = 1; blocked[c[1]] = 1; });
      (cp.pts || []).forEach(function (p) { blocked[p] = 1; });
    });
    (Array.isArray(drawing.dots) ? drawing.dots : []).forEach(function (s) {
      var m = DOT_RE.exec(typeof s === 'string' ? s : '');
      if (m && inb(+m[1], +m[2])) blocked[idx(+m[1], +m[2])] = 1;
    });
    var cross = new Uint8Array(w * h);
    for (var q = 0; q < w * h; q++) if (mask[q] === 15 && !blocked[q]) cross[q] = 1;
    var nn = w * h;
    wires = wires.map(function (wr) {
      return [wr[2] && cross[wr[0]] ? nn + wr[0] : wr[0], wr[2] && cross[wr[1]] ? nn + wr[1] : wr[1], wr[3]];
    });
    return { w: w, h: h, n: w * h, wires: wires, cross: cross, terms: terms, parts: parts };
  }

  // 고장: 그 조각에 걸린 open/closed. piece 가 없으면 그 부품의 모든 조각, 있으면 그 조각만.
  function pieceFault(faults, dev, k) {
    if (!faults) return null;
    for (var i = 0; i < faults.length; i++) {
      var f = faults[i];
      if (f.dev !== dev || (f.mode !== 'open' && f.mode !== 'closed')) continue;
      if (f.piece == null || f.piece === k) return f.mode;
    }
    return null;
  }

  function isDead(faults, dev) {
    if (!faults) return false;
    for (var i = 0; i < faults.length; i++) {
      if (faults[i].dev === dev && faults[i].mode === 'dead' && faults[i].piece == null) return true;
    }
    return false;
  }

  function partClosed(cp, state, faults) {
    var pc = cp.pc, d = cp.d;
    var mode = pieceFault(faults, cp.dev, pc.k);
    if (mode === 'open') return false;
    if (mode === 'closed') return true;
    if (pc.t === 'm') return d.kind === 'trip' ? true : (d.kind === 'relay' && state.coil[cp.dev] === true);
    var act = Eng.isActive(d, cp.dev, state);
    return pc.k === 'a' ? act : !act;
  }

  // ---------- 한 걸음 ----------
  // 전기 흐름: 단자마다 전위를 푼다(단자 = 1, 선 · 닫힌 극 = 같은 저항, 켜진 부하는 그 끝에서 바닥(0)으로 가는 저항).
  // 전위 차가 있는 선 · 극에만 흐름이 있다 → 나란히 닫힌 길은 모두 흐르고, 막다른 갈래는 흐르지 않는다.
  // 부하 끝도 지나가는 점이라, 한 부하 끝을 지나 다음 부하로 가는 길에도 흐름이 매겨진다.
  // 방향: 상(R · S · T)이면 단자 → 부하 쪽, N 이면 부하 → N 쪽.
  function computeFlow(comp, on, closed, termOf, flow) {
    var ends = {};   // 단자 이름 → 켜진 부하 끝 점들
    var any = false;
    comp.parts.forEach(function (cp) {
      if (!cp.ok || on[cp.dev] !== true) return;
      var pts = cp.pc.t === 'l' ? [cp.cells[0][0], cp.cells[0][1]] : (cp.pc.t === 'l3' ? cp.pts : null);
      if (!pts) return;
      pts.forEach(function (p) {
        var nm = termOf(p);
        if (!nm) return;
        (ends[nm] || (ends[nm] = [])).push(p);
        any = true;
      });
      if (cp.pc.t === 'l') {
        var na = termOf(pts[0]), nb = termOf(pts[1]);
        flow.parts[cp.i] = [na !== 'N' && nb !== 'N' ? 0 : (na !== 'N' ? 1 : -1)];
      } else {
        flow.parts[cp.i] = [1, 1, 1];
      }
    });
    if (!any) return;

    var edges = [];   // [a, b, 선 키 | null, 조각 번호, 극]
    var adj = {};
    function addEdge(a, b, key, pi, k) {
      var e = edges.length;
      edges.push([a, b, key, pi, k]);
      (adj[a] || (adj[a] = [])).push(e);
      (adj[b] || (adj[b] = [])).push(e);
    }
    comp.wires.forEach(function (wr) { addEdge(wr[0], wr[1], wr[2], -1, -1); });
    comp.parts.forEach(function (cp) {
      if (!cp.ok || cp.pc.t === 'l' || cp.pc.t === 'l3') return;
      cp.cells.forEach(function (c, k) { if (closed[cp.i][k]) addEdge(c[0], c[1], null, cp.i, k); });
    });
    function other(e, a) { return edges[e][0] === a ? edges[e][1] : edges[e][0]; }

    Object.keys(ends).forEach(function (name) {
      var sign = name === 'N' ? -1 : 1;
      var V = {}, fixed = {}, sink = {};
      comp.terms.forEach(function (tm) { if (tm.name === name) { fixed[tm.idx] = true; V[tm.idx] = 1; } });
      ends[name].forEach(function (p) { sink[p] = (sink[p] || 0) + 1; });
      // 단자에서 닿는 점들(같은 묶음)
      var seen = {}, list = [], unk = [], at = {};
      Object.keys(fixed).forEach(function (k) { seen[k] = true; list.push(+k); });
      for (var qi = 0; qi < list.length; qi++) {
        var cur = list[qi];
        if (!fixed[cur]) { at[cur] = unk.length; unk.push(cur); }
        (adj[cur] || []).forEach(function (e) {
          var nx = other(e, cur);
          if (!seen[nx]) { seen[nx] = true; list.push(nx); }
        });
      }
      // 모르는 점의 전위: 라플라스 식을 켤레기울기법으로 푼다
      var m = unk.length;
      var x = new Float64Array(m), bb = new Float64Array(m), dg = new Float64Array(m);
      unk.forEach(function (node, i) {
        dg[i] += sink[node] || 0;   // 켜진 부하 → 바닥(0)
        (adj[node] || []).forEach(function (e) {
          var nx = other(e, node);
          dg[i] += 1;
          if (fixed[nx]) bb[i] += V[nx];
        });
      });
      function mul(v, out) {
        for (var i = 0; i < m; i++) {
          var s = dg[i] * v[i];
          var es = adj[unk[i]] || [];
          for (var j = 0; j < es.length; j++) {
            var nx = other(es[j], unk[i]);
            if (!fixed[nx]) s -= v[at[nx]];
          }
          out[i] = s;
        }
      }
      if (m) {
        var r = new Float64Array(bb), p = new Float64Array(bb), Ap = new Float64Array(m);
        var rs = 0, i2;
        for (i2 = 0; i2 < m; i2++) rs += r[i2] * r[i2];
        var tol = 1e-24 * Math.max(1, rs);
        for (var it = 0; it < 4 * m + 20 && rs > tol; it++) {
          mul(p, Ap);
          var pAp = 0;
          for (i2 = 0; i2 < m; i2++) pAp += p[i2] * Ap[i2];
          if (!(pAp > 0)) break;
          var al = rs / pAp, rn = 0;
          for (i2 = 0; i2 < m; i2++) { x[i2] += al * p[i2]; r[i2] -= al * Ap[i2]; rn += r[i2] * r[i2]; }
          for (i2 = 0; i2 < m; i2++) p[i2] = r[i2] + (rn / rs) * p[i2];
          rs = rn;
        }
      }
      function pot(node) { return fixed[node] ? V[node] : x[at[node]]; }
      var dvs = [], big = 0;
      edges.forEach(function (ed, ei) {
        if (!seen[ed[0]] || !seen[ed[1]]) return;
        var dv = pot(ed[0]) - pot(ed[1]);
        dvs[ei] = dv;
        if (Math.abs(dv) > big) big = Math.abs(dv);
      });
      edges.forEach(function (ed, ei) {
        var dv = dvs[ei];
        if (dv == null || Math.abs(dv) <= big * 1e-6) return;
        var val = sign * (dv > 0 ? 1 : -1);
        if (ed[2] !== null) flow.segs[ed[2]] = val; else flow.parts[ed[3]][ed[4]] = val;
      });
    });
  }

  // 부하끼리 직렬: 단자가 없는 이음점(묶음)들을 부하로 이어 붙인 덩어리가, 바깥쪽 부하 끝으로
  // 서로 다른 단자 둘 이상에 닿으면 그 덩어리에 닿은 부하는 직렬이다(둘 다 꺼짐).
  // 스위치가 열려 한 끝이 비어 있는 부하 · 열린 스위치 뒤 나란히 붙은 부하는 단자가 하나뿐이라 직렬이 아니다.
  function markSeries(comp, find, termsAt, series) {
    var loads = [];
    comp.parts.forEach(function (cp) {
      if (!cp.ok) return;
      if (cp.pc.t === 'l') loads.push({ id: cp.dev, g: [find(cp.cells[0][0]), find(cp.cells[0][1])] });
      else if (cp.pc.t === 'l3') loads.push({ id: cp.dev, g: cp.pts.map(find) });
    });
    var free = function (g) { return !termsAt[g]; };
    var up = {};
    function top(g) { while (up[g] != null && up[g] !== g) g = up[g]; return g; }
    loads.forEach(function (ld) {
      var fr = ld.g.filter(free);
      fr.forEach(function (g) { if (up[g] == null) up[g] = g; });
      for (var i = 1; i < fr.length; i++) { var a = top(fr[0]), b = top(fr[i]); if (a !== b) up[a] = b; }
    });
    var outer = {}, touch = {};
    loads.forEach(function (ld) {
      var fr = ld.g.filter(free);
      if (!fr.length) return;
      var c = top(fr[0]);
      (touch[c] || (touch[c] = [])).push(ld.id);
      ld.g.forEach(function (g) {
        if (free(g)) return;
        var o = outer[c] || (outer[c] = []);
        termsAt[g].forEach(function (nm) { if (o.indexOf(nm) === -1) o.push(nm); });
      });
    });
    Object.keys(touch).forEach(function (c) {
      if ((outer[c] || []).length >= 2) touch[c].forEach(function (id) { series[id] = true; });
    });
  }

  function solve(comp, devices, state, faults, wantFlow) {
    var parent = new Int32Array(comp.n * 2);
    var i;
    for (i = 0; i < comp.n * 2; i++) parent[i] = i;
    function find(a) {
      while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; }
      return a;
    }
    function union(a, b) {
      var ra = find(a), rb = find(b);
      if (ra !== rb) parent[ra] = rb;
    }

    // 1. 선 · 닫힌 접점 극으로 점을 묶는다
    comp.wires.forEach(function (wr) { union(wr[0], wr[1]); });
    var closed = [];
    comp.parts.forEach(function (cp) {
      if (!cp.ok || cp.pc.t === 'l' || cp.pc.t === 'l3') { closed.push([]); return; }
      var c = partClosed(cp, state, faults);
      var arr = [];
      cp.cells.forEach(function (cell) {
        arr.push(c);
        if (c) union(cell[0], cell[1]);
      });
      closed.push(arr);
    });

    // 2. 묶음마다 닿은 단자, 단락
    var termsAt = {};
    comp.terms.forEach(function (t) {
      var r = find(t.idx);
      if (!termsAt[r]) termsAt[r] = [];
      if (termsAt[r].indexOf(t.name) === -1) termsAt[r].push(t.name);
    });
    var rawShort = null;
    Object.keys(termsAt).forEach(function (r) {
      if (!rawShort && termsAt[r].length >= 2) rawShort = copyArr(termsAt[r]);
    });
    var short = state.shorted ? copyArr(state.shorted) : rawShort;
    var termOf = function (pt) {
      var t = termsAt[find(pt)];
      return t && t.length === 1 ? t[0] : null;
    };

    var on = {}, powered = {}, over = {}, phaseLoss = {}, rotate = {}, series = {}, volts = {};
    comp.parts.forEach(function (cp) {
      if (cp.ok && (cp.pc.t === 'l' || cp.pc.t === 'l3')) on[cp.dev] = false;
    });
    if (!short) {
      comp.parts.forEach(function (cp) {
        if (!cp.ok) return;
        var id = cp.dev, d = cp.d, a, b;
        if (cp.pc.t === 'l') {
          a = termOf(cp.cells[0][0]);
          b = termOf(cp.cells[0][1]);
          var live = false;
          if (a && b && a !== b) {
            var v = (a === 'N' || b === 'N') ? 220 : 380;
            var rated = typeof d.volt === 'number' ? d.volt : 220;
            powered[id] = true;
            volts[id] = v;
            live = v >= rated;
            if (v > rated) over[id] = true;
          }
          on[id] = live && !isDead(faults, id);
        } else if (cp.pc.t === 'l3') {
          var ts = cp.pts.map(termOf);
          var seen = [];
          ts.forEach(function (t) { if ((t === 'R' || t === 'S' || t === 'T') && seen.indexOf(t) === -1) seen.push(t); });
          if (seen.length === 3) {
            powered[id] = true;
            on[id] = !isDead(faults, id);
            var fwd = (ts[0] === 'R' && ts[1] === 'S') || (ts[0] === 'S' && ts[1] === 'T') || (ts[0] === 'T' && ts[1] === 'R');
            rotate[id] = fwd ? 'fwd' : 'rev';
          } else {
            on[id] = false;
            if (seen.length === 2) { powered[id] = true; phaseLoss[id] = true; }
          }
        }
      });
      markSeries(comp, find, termsAt, series);
    }

    // 접점을 움직이는 동작 상태 · 타이머 (사다리 엔진과 같은 뜻)
    var active = {};
    var timers = {};
    Object.keys(devices).forEach(function (id) {
      var d = devices[id];
      if (has(NO_CONTACT_KINDS, d.kind)) return;
      active[id] = Eng.isActive(d, id, state);
      if (d.kind === 'timer') {
        var t = Eng.ensureTimer(state, id);
        timers[id] = { elapsed: t.tenths / 10, delay: d.delay, done: t.done };
      }
    });

    var points = {};
    for (i = 0; i < comp.n; i++) {
      var tn = termsAt[find(i)];
      var tv = tn ? tn.join('+') : null;
      if (comp.cross[i]) {
        // 건너가는 점: 가로 쪽 | 세로 쪽이 다르면 'R|S'(없는 쪽은 빈 글자), 같으면 하나만
        var tw = termsAt[find(comp.n + i)];
        var tvv = tw ? tw.join('+') : null;
        if (tv !== tvv) tv = (tv || '') + '|' + (tvv || '');
      }
      points[(i % comp.w) + ',' + Math.floor(i / comp.w)] = tv;
    }

    var flow = { segs: {}, parts: comp.parts.map(function (cp, pi) {
      if (!cp.ok) return [];
      if (cp.pc.t === 'l') return [0];
      if (cp.pc.t === 'l3') return [0, 0, 0];
      return closed[pi].map(function () { return 0; });
    }) };
    if (!short && wantFlow) computeFlow(comp, on, closed, termOf, flow);

    return {
      state: state, flow: flow, on: on, powered: powered, active: active,
      short: short, rawShort: rawShort, over: over, phaseLoss: phaseLoss, rotate: rotate, series: series,
      points: points, closed: closed, timers: timers, unstable: false, volts: volts
    };
  }

  // 안정될 때까지. 코일은 한 걸음이 끝난 뒤 한꺼번에 바꾼다. 단락이 나면 state.shorted 에 남긴다.
  function settleC(comp, devices, state, faults) {
    var r;
    for (var n = 0; n < MAX_SETTLE; n++) {
      r = solve(comp, devices, state, faults);
      var changed = false;
      if (r.rawShort && !state.shorted) { state.shorted = copyArr(r.rawShort); changed = true; }
      Object.keys(devices).forEach(function (id) {
        var d = devices[id];
        if (d.kind === 'relay') {
          var v = r.on[id] === true;
          if ((state.coil[id] === true) !== v) { state.coil[id] = v; changed = true; }
        } else if (d.kind === 'timer' && r.on[id] !== true) {
          var t = Eng.ensureTimer(state, id);
          if (t.tenths !== 0 || t.done) { t.tenths = 0; t.done = false; changed = true; }
        }
      });
      if (!changed) { r.unstable = false; return r; }
    }
    r = solve(comp, devices, state, faults);
    r.unstable = true;
    return r;
  }

  function applyC(comp, devices, state, action, faults) {
    var op = action[0];
    var id = action[1];
    if (op === 'on' || op === 'press') state.inputs[id] = true;
    else if (op === 'off' || op === 'release') state.inputs[id] = false;
    else if (op === 'toggle') state.inputs[id] = !state.inputs[id];
    else if (op === 'env') state.env[id] = action[2] === true;
    else if (op === 'trip') state.tripped[id] = true;
    else if (op === 'reset') state.tripped[id] = false;
    else if (op === 'rearm') state.shorted = null;
    else if (op === 'wait') {
      var steps = Math.round(Number(id) * 10);
      var r = settleC(comp, devices, state, faults);
      for (var s = 0; s < steps; s++) {
        Object.keys(devices).forEach(function (tid) {
          if (devices[tid].kind !== 'timer' || r.on[tid] !== true) return;
          var t = Eng.ensureTimer(state, tid);
          if (t.done) return;
          t.tenths += 1;
          if (t.tenths >= devices[tid].delay * 10) t.done = true;
        });
        r = settleC(comp, devices, state, faults);
        if (r.unstable) return r;
      }
      return r;
    }
    return settleC(comp, devices, state, faults);
  }

  function initState(devices, env) {
    var st = Eng.initState(devices, env);
    st.shorted = null;
    return st;
  }

  // ---------- 채점 ----------
  function josa(word, withFinal, withoutFinal) {
    var ch = String(word).charAt(String(word).length - 1);
    var code = ch.charCodeAt(0) - 0xAC00;
    if (code >= 0 && code < 11172) return code % 28 ? withFinal : withoutFinal;
    return withFinal + '(' + withoutFinal + ')';
  }

  function nameOf(devices, id) {
    var d = devices[id] || {};
    var label = d.label || id;
    return d.tag ? label + '(' + d.tag + ')' : label;
  }

  function describeState(act, i, task) {
    var devices = task.devices;
    if (!act) return i === 0 ? '처음 상태에서' : '지금 상태에서';
    var op = act[0], id = act[1];
    var label = devices[id] && devices[id].label ? devices[id].label : id;
    var eul = josa(label, '을', '를');
    var iga = josa(label, '이', '가');
    if (op === 'on') return label + eul + ' 켠 상태에서';
    if (op === 'off') return label + eul + ' 끈 상태에서';
    if (op === 'toggle') return label + eul + ' 바꾼 상태에서';
    if (op === 'press') return label + eul + ' 누른 상태에서';
    if (op === 'release') return label + eul + ' 뗀 상태에서';
    if (op === 'trip') return label + iga + ' 걸린 상태에서';
    if (op === 'reset') return label + iga + ' 풀린 상태에서';
    if (op === 'wait') return id + '초를 기다린 상태에서';
    if (op === 'rearm') return '차단기를 다시 올린 상태에서';
    if (op === 'env') {
      var lab = task.envLabels && task.envLabels[id] ? task.envLabels[id] : id;
      return lab + (act[2] === true ? ' 상태에서' : ' 아닌 상태에서');
    }
    return '지금 상태에서';
  }

  // 단락 · 과전압 · 결상 · 역회전 문장. 없으면 ''.
  function problemText(r, task, act, i) {
    var devices = task.devices;
    if (r.short) {
      var nm = r.short;
      var pair = nm.length === 2 ? nm[0] + ' 과 ' + nm[1] + ' 이' : nm.join(', ') + ' 가';
      return '차단기가 떨어집니다. ' + describeState(act, i, task) + ' ' + pair +
        ' 부하 없이 바로 이어졌습니다(단락). 닫힌 접점만 지나 두 단자가 만나는 곳을 찾으세요.';
    }
    var ids = Object.keys(devices);
    var j, id;
    for (j = 0; j < ids.length; j++) {
      id = ids[j];
      if (r.over[id]) {
        var rated = typeof devices[id].volt === 'number' ? devices[id].volt : 220;
        return nameOf(devices, id) + '에 ' + r.volts[id] + 'V 가 걸립니다. 이 부품은 ' + rated + 'V 입니다. 한쪽 끝을 N 에 이으세요.';
      }
    }
    for (j = 0; j < ids.length; j++) {
      id = ids[j];
      if (r.phaseLoss[id]) {
        return nameOf(devices, id) + '에 두 상만 닿습니다(결상). U · V · W 에 R · S · T 가 하나씩 오게 하세요.';
      }
    }
    for (j = 0; j < ids.length; j++) {
      id = ids[j];
      if (devices[id].dir === 'fwd' && r.rotate[id] === 'rev') {
        var full = nameOf(devices, id);
        return full + (devices[id].tag ? '이' : josa(full, '이', '가')) + ' 거꾸로 돕니다. 두 상이 바뀌어 있습니다.';
      }
    }
    return '';
  }

  // task = { devices, env, checks, envLabels? }. 사다리 runLayoutChecks 와 같은 꼴의 결과.
  function runChecks(task, drawing) {
    var comp = compile(drawing, task.devices);
    var state = initState(task.devices, task.env);
    for (var i = 0; i < task.checks.length; i++) {
      var ck = task.checks[i];
      var faults = ck.faults || null;
      var r = null;
      var acts = ck['do'] || [];
      var msg;
      for (var a = 0; a < acts.length; a++) {
        r = applyC(comp, task.devices, state, acts[a], faults);
        if (r.unstable) return { pass: false, failedIndex: i, message: Eng.UNSTABLE_MSG, unstable: true };
        msg = problemText(r, task, acts[a], i);
        if (msg) return { pass: false, failedIndex: i, message: msg, unstable: false };
      }
      if (!r) {
        r = settleC(comp, task.devices, state, faults);
        if (r.unstable) return { pass: false, failedIndex: i, message: Eng.UNSTABLE_MSG, unstable: true };
        msg = problemText(r, task, null, i);
        if (msg) return { pass: false, failedIndex: i, message: msg, unstable: false };
      }
      var ids = Object.keys(ck.expect);
      for (var e = 0; e < ids.length; e++) {
        if ((r.on[ids[e]] === true) !== ck.expect[ids[e]]) {
          return { pass: false, failedIndex: i, message: ck.fail || Eng.DEFAULT_FAIL, unstable: false };
        }
      }
    }
    return { pass: true, failedIndex: -1, message: '', unstable: false };
  }

  // ---------- 저장값 정리 ----------
  function clean(drawing, opts) {
    opts = opts || {};
    var devices = opts.devices || null;
    var d0 = drawing && typeof drawing === 'object' ? drawing : {};
    // 크기 2~64 · 단자는 R · S · T · N 만 겹침 없이(저장값을 그대로 믿지 않는다)
    var w = isInt(opts.w) ? opts.w : (isInt(d0.w) ? d0.w : 16);
    var h = isInt(opts.h) ? opts.h : (isInt(d0.h) ? d0.h : 12);
    w = Math.max(2, Math.min(64, w));
    h = Math.max(2, Math.min(64, h));
    var src = [];
    (Array.isArray(opts.src) ? opts.src : (Array.isArray(d0.src) ? d0.src : ['R', 'N'])).forEach(function (nm) {
      if ((nm === 'R' || nm === 'S' || nm === 'T' || nm === 'N') && src.indexOf(nm) === -1 && src.length < h) src.push(nm);
    });
    if (!src.length) src = ['R', 'N'];
    var out = { v: 1, w: w, h: h, src: src, wires: [], parts: [], dots: [] };
    if (!drawing || typeof drawing !== 'object') return out;
    var inb = function (x, y) { return x >= 0 && y >= 0 && x < w && y < h; };
    var cellKey = function (c) { return c.join(','); };

    var usedCell = {}, usedPt = {}, loadSeen = {};
    (Array.isArray(d0.parts) ? d0.parts : []).forEach(function (p) {
      if (!p || typeof p !== 'object' || typeof p.s !== 'string' || !isInt(p.x) || !isInt(p.y)) return;
      var pc = parsePiece(p.s);
      if (!pc) return;
      var dir = p.d;
      if (pc.t === 'l3') dir = 'h';
      if (dir !== 'h' && dir !== 'v') return;
      if (Array.isArray(opts.pieces) && opts.pieces.indexOf(p.s) === -1) return;
      var dev = null;
      if (devices) {
        if (!has(devices, pc.dev)) return;
        dev = devices[pc.dev];
        var kind = dev.kind;
        if (pc.t === 'c' && (!has(CONTACT_KINDS, kind) || (kind === 'fuse' && pc.k === 'b'))) return;
        if (pc.t === 'm' && !((kind === 'relay' || kind === 'trip') && dev.main === 3)) return;
        if (pc.t === 'l' && !has(LOAD2_KINDS, kind)) return;
        if (pc.t === 'l3' && !has(LOAD3_KINDS, kind)) return;
      }
      if ((pc.t === 'l' || pc.t === 'l3') && loadSeen[pc.dev]) return;

      var n = poleCount(pc, dev), k;
      var cells = [], pts = [];
      if (pc.t === 'l3') {
        for (k = 0; k < 3; k++) {
          if (!inb(p.x + k, p.y)) return;
          pts.push((p.x + k) + ',' + p.y);
        }
        for (k = 0; k < 3; k++) if (usedPt[pts[k]]) return;
      } else {
        for (k = 0; k < n; k++) {
          var c = poleCell(p.x, p.y, dir, k);
          if (!inb(c[0], c[1]) || !inb(c[2], c[3])) return;
          if (usedCell[cellKey(c)]) return;
          cells.push(cellKey(c));
        }
      }
      cells.forEach(function (ck) { usedCell[ck] = true; });
      pts.forEach(function (pk) { usedPt[pk] = true; });
      if (pc.t === 'l' || pc.t === 'l3') loadSeen[pc.dev] = true;
      out.parts.push({ s: p.s, x: p.x, y: p.y, d: dir });
    });

    var seen = {};
    (Array.isArray(d0.wires) ? d0.wires : []).forEach(function (s) {
      var m = WIRE_RE.exec(typeof s === 'string' ? s : '');
      if (!m) return;
      var x1 = +m[1], y1 = +m[2], x2 = +m[3], y2 = +m[4], t;
      if (x1 > x2 || (x1 === x2 && y1 > y2)) { t = x1; x1 = x2; x2 = t; t = y1; y1 = y2; y2 = t; }
      if (Math.abs(x2 - x1) + Math.abs(y2 - y1) !== 1) return;
      if (!inb(x1, y1) || !inb(x2, y2)) return;
      var key = x1 + ',' + y1 + ',' + x2 + ',' + y2;
      if (seen[key] || usedCell[key]) return;   // 부품이 앉은 칸의 선은 부품이 대신한다
      seen[key] = true;
      out.wires.push(key);
    });
    // 검은 점: 판 안이고 선 네 칸이 다 있는 점만 남긴다
    var cnt = {};
    out.wires.forEach(function (key) {
      var q = key.split(',').map(Number);
      var a = q[0] + ',' + q[1], b = q[2] + ',' + q[3];
      var horiz = q[1] === q[3];
      cnt[a] = (cnt[a] || 0) | (horiz ? 2 : 8);
      cnt[b] = (cnt[b] || 0) | (horiz ? 1 : 4);
    });
    var dseen = {};
    (Array.isArray(d0.dots) ? d0.dots : []).forEach(function (s) {
      var m = DOT_RE.exec(typeof s === 'string' ? s : '');
      if (!m) return;
      var key = (+m[1]) + ',' + (+m[2]);
      if (dseen[key] || cnt[key] !== 15 || !inb(+m[1], +m[2])) return;
      dseen[key] = true;
      out.dots.push(key);
    });
    return out;
  }

  // 화면에 내보내는 결과에만 흐름을 붙인다(채점처럼 수만 번 도는 곳에서는 구하지 않는다)
  function withFlow(comp, devices, state, faults, r) {
    var f = solve(comp, devices, state, faults, true);
    f.unstable = r.unstable;
    return f;
  }

  var BTSeqNet = {
    initState: initState,
    solve: function (drawing, devices, state, faults) { return solve(compile(drawing, devices), devices, state, faults, true); },
    settle: function (drawing, devices, state, faults) {
      var comp = compile(drawing, devices);
      return withFlow(comp, devices, state, faults, settleC(comp, devices, state, faults));
    },
    apply: function (drawing, devices, state, action, faults) {
      var comp = compile(drawing, devices);
      return withFlow(comp, devices, state, faults, applyC(comp, devices, state, action, faults));
    },
    runChecks: runChecks,
    clean: clean
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BTSeqNet; else window.BTSeqNet = BTSeqNet;
})();
