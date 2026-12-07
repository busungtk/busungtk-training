/* 시퀀스 회로 실습 — 그리기 판 계산 (sequence-net.js)
 * 점 · 선 · 부품으로 그린 그림을 계산한다. 화면을 모른다.
 * 브라우저에서는 전역 BTSeqNet(먼저 sequence-engine.js 가 떠 있어야 한다), node 에서는 module.exports.
 * 접점의 「동작」 상태 · 타이머 · 고장 규칙은 사다리 엔진(BTSeq)의 함수를 그대로 쓴다.
 * 정본: docs/sequence-circuit-spec.md 15.3 · 15.5, 그림 자료 꼴은 그리기 판 약속 파일(draw-contract) */
(function () {
  'use strict';

  var Eng = (typeof module !== 'undefined' && module.exports) ? require('./sequence-engine.js') : window.BTSeq;

  var MAX_SETTLE = 50;
  var CONTACT_KINDS = { 'switch': 1, push: 1, sensor: 1, trip: 1, relay: 1, timer: 1, fuse: 1, out: 1 };
  var LOAD2_KINDS = { lamp: 1, heater: 1, motor: 1, relay: 1, timer: 1, valve: 1, buzzer: 1, unit: 1, ctrl: 1 };
  var LOAD3_KINDS = { motor3: 1, heater3: 1 };
  var NO_CONTACT_KINDS = { lamp: 1, heater: 1, motor: 1, valve: 1, buzzer: 1, unit: 1, ctrl: 1, motor3: 1, heater3: 1 };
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

  // 전원 단자 자리.
  // 꼴 v 3(정본 18.2): 학습자가 놓은 terms 그대로(이름 R · S · T · N, 이름 · 점 겹침 없음, 판 크기가 있으면 판 안).
  // 옛 꼴(옛 그림을 v 3 으로 바꿀 때만 쓴다): v 2 이고 src 가 ['R','N'] 이면 R 왼쪽 위 · N 오른쪽 위, 그 밖은 src 순서대로 왼쪽 세로 (0, i)
  var TERM_NAMES = { R: true, S: true, T: true, N: true };
  function termPoints(d) {
    d = d && typeof d === 'object' ? d : {};
    if (d.v === 3) {
      var out = [], byName = {}, byPt = {};
      var sized = isInt(d.w) && isInt(d.h);
      (Array.isArray(d.terms) ? d.terms : []).forEach(function (t) {
        if (!t || typeof t !== 'object' || typeof t.name !== 'string' || !has(TERM_NAMES, t.name) || !isInt(t.x) || !isInt(t.y)) return;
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

    var terms = [];
    termPoints(drawing).forEach(function (t) {
      if (typeof t.name === 'string' && inb(t.x, t.y)) terms.push({ name: t.name, idx: idx(t.x, t.y) });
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
    // 선은 걸음마다 바뀌지 않으므로 선으로 이어진 점을 미리 한 묶음으로 접어 둔다(걸음마다 부품 극만 잇는다)
    var base = new Int32Array(nn * 2);
    for (var bi = 0; bi < nn * 2; bi++) base[bi] = bi;
    function bfind(a) {
      while (base[a] !== a) { base[a] = base[base[a]]; a = base[a]; }
      return a;
    }
    wires.forEach(function (wr) {
      var ra = bfind(wr[0]), rb = bfind(wr[1]);
      if (ra !== rb) base[ra] = rb;
    });
    for (bi = 0; bi < nn * 2; bi++) base[bi] = bfind(bi);
    return {
      w: w, h: h, n: w * h, wires: wires, cross: cross, terms: terms, parts: parts,
      base: base, parent: new Int32Array(nn * 2), ids: devices ? Object.keys(devices) : []
    };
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
    var parent = comp.parent;
    var i;
    parent.set(comp.base);   // 선으로 이어진 묶음은 미리 접어 둔 것에서 시작
    function find(a) {
      while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; }
      return a;
    }
    function union(a, b) {
      var ra = find(a), rb = find(b);
      if (ra !== rb) parent[ra] = rb;
    }

    // 1. 닫힌 접점 극으로 점을 묶는다(선은 compile 때 끝냈다)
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
    var reach = {};
    comp.parts.forEach(function (cp) {
      if (!cp.ok) return;
      var pts = cp.pc.t === 'l' ? [cp.cells[0][0], cp.cells[0][1]] : (cp.pc.t === 'l3' ? cp.pts : null);
      if (!pts) return;
      var names = [];
      pts.forEach(function (pt) {
        (termsAt[find(pt)] || []).forEach(function (nm) { if (names.indexOf(nm) === -1) names.push(nm); });
      });
      reach[cp.dev] = names;
    });
    var short = state.shorted ? copyArr(state.shorted) : rawShort;
    var termOf = function (pt) {
      var t = termsAt[find(pt)];
      return t && t.length === 1 ? t[0] : null;
    };

    var on = {}, powered = {}, over = {}, phaseLoss = {}, rotate = {}, series = {}, volts = {}, phases = {};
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
          phases[id] = Math.max(phases[id] || 0, seen.length);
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
      if (wantFlow) markSeries(comp, find, termsAt, series);
    }

    // 접점을 움직이는 동작 상태 · 타이머 (사다리 엔진과 같은 뜻)
    var active = {};
    var timers = {};
    comp.ids.forEach(function (id) {
      var d = devices[id];
      if (has(NO_CONTACT_KINDS, d.kind)) return;
      active[id] = Eng.isActive(d, id, state);
      if (d.kind === 'timer') {
        var t = Eng.ensureTimer(state, id);
        timers[id] = { elapsed: t.tenths / 10, delay: d.delay, done: t.done };
      }
    });

    // 점 이름 · 전기 흐름은 화면에 내보내는 결과에만 붙인다(채점처럼 수만 번 도는 곳에서는 구하지 않는다)
    var points = {};
    var flow = null;
    if (wantFlow) {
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
      flow = { segs: {}, parts: comp.parts.map(function (cp, pi) {
        if (!cp.ok) return [];
        if (cp.pc.t === 'l') return [0];
        if (cp.pc.t === 'l3') return [0, 0, 0];
        return closed[pi].map(function () { return 0; });
      }) };
      if (!short) computeFlow(comp, on, closed, termOf, flow);
    }

    return {
      state: state, flow: flow, on: on, powered: powered, active: active,
      short: short, rawShort: rawShort, over: over, phaseLoss: phaseLoss, rotate: rotate, series: series, phases: phases,
      points: points, closed: closed, timers: timers, unstable: false, volts: volts, reach: reach
    };
  }

  // 안정될 때까지. 코일은 한 걸음이 끝난 뒤 한꺼번에 바꾼다. 단락이 나면 state.shorted 에 남긴다.
  function settleC(comp, devices, state, faults) {
    var r;
    for (var n = 0; n < MAX_SETTLE; n++) {
      r = solve(comp, devices, state, faults);
      var changed = false;
      if (r.rawShort && !state.shorted) { state.shorted = copyArr(r.rawShort); changed = true; }
      comp.ids.forEach(function (id) {
        var d = devices[id];
        if (d.kind === 'relay' || d.kind === 'ctrl') {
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
      var iso = Array.isArray(ck.isolate) ? ck.isolate : [];
      for (e = 0; e < iso.length; e++) {
        if (r.reach && r.reach[iso[e]] && r.reach[iso[e]].length) {
          return { pass: false, failedIndex: i, message: ck.fail || Eng.DEFAULT_FAIL, unstable: false };
        }
      }
    }
    return { pass: true, failedIndex: -1, message: '', unstable: false };
  }

  // ---------- 표 채점 (사다리 엔진 tableRunner 와 같은 꼴, 그림용) ----------
  // 입력의 「동작」 값 · 뒤집는 동작 · 값 지정(엔진의 같은 이름 함수와 같은 뜻)
  function inputValue(d, id, state) {
    if (d.kind === 'sensor') return state.env[d.cond] === true;
    if (d.kind === 'trip') return state.tripped[id] === true;
    return state.inputs[id] === true;
  }
  function flipAction(d, id, state) {
    if (d.kind === 'sensor') return ['env', d.cond, !(state.env[d.cond] === true)];
    if (d.kind === 'trip') return [state.tripped[id] === true ? 'reset' : 'trip', id];
    return ['toggle', id];
  }
  function setInput(d, id, val, state) {
    if (d.kind === 'sensor') state.env[d.cond] = val === true;
    else if (d.kind === 'trip') state.tripped[id] = val === true;
    else state.inputs[id] = val === true;
  }

  // 그림에서 고리에 든 계전기 · 컨트롤러 코일 (사다리 엔진 loopCoils 와 같은 뜻).
  // 코일에 전기가 가는지는 닫힌 극으로 이어진 점 묶음만으로 정해진다(부하는 길이 아니다).
  // 그래서 「모든 단자를 묶은 원천 → 코일 한 끝」의 단순한 길 위에 올 수 있는 극만 그 코일을 좌우한다.
  // 단순한 길 위의 변 = 블록-절단점 나무에서 두 점 사이 블록들의 변(이중 연결 성분).
  function loopCoils(comp, devices) {
    var vid = {}, nv = 1;
    function V(p) { var b = comp.base[p]; if (!has(vid, b)) vid[b] = nv++; return vid[b]; }
    var E = [];
    comp.terms.forEach(function (tm) { E.push([0, V(tm.idx), null]); });
    var coils = [];
    comp.parts.forEach(function (cp) {
      if (!cp.ok) return;
      var t = cp.pc.t, d = cp.d, dep = null;
      if (t === 'c' || t === 'm') {
        if (d.kind === 'relay' || d.kind === 'ctrl' || d.kind === 'timer') dep = cp.dev;
        else if (d.kind === 'out' && d.ctrl) dep = d.ctrl;
        cp.cells.forEach(function (c) { E.push([V(c[0]), V(c[1]), dep]); });
      } else if (t === 'l' && (d.kind === 'relay' || d.kind === 'ctrl')) {
        coils.push([cp.dev, V(cp.cells[0][0]), V(cp.cells[0][1])]);
      }
    });
    if (!coils.length) return [];
    var adj = [];
    for (var k = 0; k < nv; k++) adj.push([]);
    E.forEach(function (e, ei) {
      if (e[0] === e[1]) return;
      adj[e[0]].push([e[1], ei]);
      adj[e[1]].push([e[0], ei]);
    });
    // 이중 연결 성분(타잔) — 원천(0)에서 닿는 곳만
    var disc = new Int32Array(nv), low = new Int32Array(nv), time = 0, est = [], blocks = [];
    function dfs(u, pe) {
      disc[u] = low[u] = ++time;
      adj[u].forEach(function (a) {
        var w = a[0], ei = a[1];
        if (ei === pe) return;
        if (!disc[w]) {
          est.push(ei);
          dfs(w, ei);
          low[u] = Math.min(low[u], low[w]);
          if (low[w] >= disc[u]) {
            var bl = [], x;
            do { x = est.pop(); bl.push(x); } while (x !== ei);
            blocks.push(bl);
          }
        } else if (disc[w] < disc[u]) {
          est.push(ei);
          low[u] = Math.min(low[u], disc[w]);
        }
      });
    }
    dfs(0, -1);
    // 블록-절단점 나무: 점 v(0..nv-1) 와 블록 nv+b 를 잇고, 원천에서 넓게 훑어 부모를 적는다
    var tree = [];
    for (k = 0; k < nv + blocks.length; k++) tree.push([]);
    blocks.forEach(function (bl, b) {
      var seen = {};
      bl.forEach(function (ei) {
        [E[ei][0], E[ei][1]].forEach(function (v) {
          if (seen[v]) return;
          seen[v] = 1;
          tree[v].push(nv + b);
          tree[nv + b].push(v);
        });
      });
    });
    var parent = new Int32Array(nv + blocks.length).fill(-2);
    parent[0] = -1;
    var queue = [0];
    for (var qi = 0; qi < queue.length; qi++) {
      tree[queue[qi]].forEach(function (nx) {
        if (parent[nx] !== -2) return;
        parent[nx] = queue[qi];
        queue.push(nx);
      });
    }
    var edges = {};
    coils.forEach(function (cl) {
      [cl[1], cl[2]].forEach(function (t) {
        if (parent[t] === -2) return;
        for (var n = t; n > 0; n = parent[n]) {
          if (n < nv) continue;
          blocks[n - nv].forEach(function (ei) {
            var dep = E[ei][2];
            if (dep) (edges[dep] = edges[dep] || []).push(cl[0]);
          });
        }
      });
    });
    return Eng.coilsOnly(Eng.cycleNodes(edges), devices);
  }

  // task = { devices, env, envLabels?, inputs, loads, expect(v), explain(id, want, v, mode), mode?, after? }
  // 입력 n 개의 2^n 가지를 그레이 코드로 지나며, 상태마다 단락 · 과전압 · 결상 · 역회전을 기대값보다 먼저 본다.
  // 표를 다 지나면 task.after 를 차례로 본다: { set, faults, expect, message } — 처음 상태에서 set 의 입력을 바꾸고 고장을 건 채 부하를 견준다.
  function tableRunner(task, drawing) {
    var devices = task.devices;
    var inputs = task.inputs;
    var comp = compile(drawing, devices);
    var state = initState(devices, task.env);
    var totalStates = Math.pow(2, inputs.length);
    var i = 0;
    var result = null;
    var cands = loopCoils(comp, devices);

    function visit() {
      var r, act = null;
      if (i === 0) {
        r = settleC(comp, devices, state, null);
      } else {
        var prev = (i - 1) ^ ((i - 1) >> 1);
        var g = i ^ (i >> 1);
        var bit = 0;
        while (((prev ^ g) >> bit) !== 1) bit++;
        var id = inputs[bit];
        act = flipAction(devices[id], id, state);
        r = applyC(comp, devices, state, act, null);
      }
      var v = {};
      inputs.forEach(function (id) { v[id] = inputValue(devices[id], id, state); });
      if (r.unstable) return { pass: false, message: Eng.UNSTABLE_MSG, unstable: true, at: i, v: v };
      var pm = problemText(r, task, act, i);
      if (pm) return { pass: false, message: pm, unstable: false, at: i, v: v };
      var want = task.expect(v);
      var bad = compare(r, want, v, '');
      // 자기유지 찾기(사다리 엔진 tableRunner 와 같은 뜻): 고리에 든 코일 가운데 떨어진 것을 하나씩 붙여 본다
      for (var c = 0; !bad && c < cands.length; c++) {
        if (state.coil[cands[c]] === true) continue;
        var hr = settleC(comp, devices, Eng.withCoilOn(state, cands[c]), null);
        if (hr.unstable) return { pass: false, message: Eng.UNSTABLE_MSG, unstable: true, at: i, v: v };
        var hm = problemText(hr, task, act, i);
        if (hm) return { pass: false, message: Eng.LATCH_MSG + ' ' + hm, unstable: false, at: i, v: v };
        bad = compare(hr, want, v, Eng.LATCH_MSG);
      }
      return bad;
    }

    function compare(r, want, v, prefix) {
      for (var k = 0; k < task.loads.length; k++) {
        var lid = task.loads[k];
        var w = want[lid] === true;
        if ((r.on[lid] === true) !== w) {
          var msg = task.explain(lid, w, v, task.mode);
          return { pass: false, message: prefix ? prefix + ' ' + msg : msg, unstable: false, at: i, v: v };
        }
      }
      return null;
    }

    function runAfter() {
      var list = Array.isArray(task.after) ? task.after : [];
      for (var a = 0; a < list.length; a++) {
        var it = list[a];
        var st = initState(devices, task.env);
        Object.keys(it.set || {}).forEach(function (sid) {
          if (has(devices, sid)) setInput(devices[sid], sid, it.set[sid], st);
        });
        var r = settleC(comp, devices, st, it.faults || null);
        if (r.unstable) return { pass: false, message: Eng.UNSTABLE_MSG, unstable: true, at: totalStates + a, after: a, v: {} };
        var ids = Object.keys(it.expect || {});
        for (var e = 0; e < ids.length; e++) {
          if ((r.on[ids[e]] === true) !== it.expect[ids[e]]) {
            return { pass: false, message: it.message || Eng.DEFAULT_FAIL, unstable: false, at: totalStates + a, after: a, v: {} };
          }
        }
        // isolate: 그 부하의 끝이 어느 단자에도 닿지 않아야 한다(흐름 계산 없이 닿은 단자만 본다)
        var iso = Array.isArray(it.isolate) ? it.isolate : [];
        for (e = 0; e < iso.length; e++) {
          if (r.reach && r.reach[iso[e]] && r.reach[iso[e]].length) {
            return { pass: false, message: it.message || Eng.DEFAULT_FAIL, unstable: false, at: totalStates + a, after: a, v: {} };
          }
        }
        // noPhase: 그 3상 부하에 R · S · T 가운데 어느 상도 닿지 않아야 한다(한 상만 끊겨 꺼진 것은 통과가 아니다)
        var np = Array.isArray(it.noPhase) ? it.noPhase : [];
        for (e = 0; e < np.length; e++) {
          if ((r.phases && r.phases[np[e]]) > 0) {
            return { pass: false, message: it.message || Eng.DEFAULT_FAIL, unstable: false, at: totalStates + a, after: a, v: {} };
          }
        }
      }
      return { pass: true };
    }

    return {
      step: function (n) {
        for (var c = 0; c < n && !result; c++) {
          var bad = visit();
          if (bad) result = bad;
          else if (++i >= totalStates) result = runAfter();
        }
        return result;
      }
    };
  }

  function runTable(task, drawing) {
    var runner = tableRunner(task, drawing);
    var r = null;
    while (!r) r = runner.step(4096);
    return r;
  }

  // ---------- 사다리 판 → 그림 ----------
  // 선 조각 목록([x1,y1,x2,y2], 한 칸보다 길 수 있다)을 이웃 점 한 칸짜리 키로 풀고, 부품이 앉은 칸은 뺀다
  function wireKeys(lines, parts) {
    var ws = {};
    var order = [];
    function add(key) { if (!ws[key]) { ws[key] = true; order.push(key); } }
    lines.forEach(function (a) {
      var x1 = a[0], y1 = a[1], x2 = a[2], y2 = a[3], q;
      if (x1 === x2) for (q = Math.min(y1, y2); q < Math.max(y1, y2); q++) add(x1 + ',' + q + ',' + x1 + ',' + (q + 1));
      else for (q = Math.min(x1, x2); q < Math.max(x1, x2); q++) add(q + ',' + y1 + ',' + (q + 1) + ',' + y1);
    });
    parts.forEach(function (p) {
      ws[p.d === 'v' ? p.x + ',' + p.y + ',' + p.x + ',' + (p.y + 1) : p.x + ',' + p.y + ',' + (p.x + 1) + ',' + p.y] = false;
    });
    return order.filter(function (k) { return ws[k]; });
  }

  // 세로 부품 이름이 차지하는 폭(px). draw.js 의 tagW · tagInside 와 같은 셈(한글 11 · 그 밖 6.4, 동그라미 안에 tag 가 든 부하는 옆 글자 없음)
  var TAG_CIRCLE_KINDS = { ctrl: 1, valve: 1, buzzer: 1, unit: 1 };
  function nameWidth(s, devices) {
    var pc = parsePiece(s);
    if (!pc) return 0;
    var d = devices && has(devices, pc.dev) ? devices[pc.dev] : null;
    if (d && has(TAG_CIRCLE_KINDS, d.kind) && typeof d.tag === 'string' && d.tag.length > 0 && d.tag.length <= 4) return 0;
    var txt = String((d && (d.tag || d.label)) || pc.dev), w = 0, i;
    for (i = 0; i < txt.length; i++) w += txt.charCodeAt(i) > 127 ? 11 : 6.4;
    return w;
  }

  // 가로 전원선 사이에 가지를 세로로 내리는 사다리(정본 18.3). 줄 하나 = 가지 하나.
  // 가지는 위쪽 선(yR 줄)에서 내려와 접점(세로 부품)을 위에서 아래로 지나 부하 → 아래쪽 선(yN 줄)으로 간다.
  // 빈 칸은 선, 나란한 접점(slot.p)은 그 접점 오른쪽 옆에 세로로 두고 위 · 아래를 가로선으로 잇는다.
  // 부하는 모든 가지가 같은 높이(yN - 1 줄부터 yN 까지)에 둔다. 부하가 여럿이면 옆으로 나란히 두고 위를 가로선으로 잇는다.
  // 세로 부품 이름은 부품 오른쪽에 쓰이므로 가지 사이 · 부하 사이를 이름 폭만큼 띄운다.
  // o = { devices, x0(첫 가지 칸), yR, yN(아래쪽 선 줄 — 모자라면 필요한 만큼 아래로) }. 위 · 아래 선은 부르는 쪽이 긋는다.
  function ladderNeed(rungs) {
    var n = 0;
    rungs.forEach(function (rg) { n = Math.max(n, rg.slots.length); });
    return n + 2;   // 위쪽 선에서 아래쪽 선까지 줄 수(접점 n 줄 + 위 · 아래 한 줄씩)
  }
  function ladderH(rungs, o) {
    var dev = o.devices || {};
    var parts = [], lines = [];
    var yR = o.yR, yN = Math.max(isInt(o.yN) ? o.yN : 0, yR + ladderNeed(rungs));
    var loadY = yN - 1, bx = o.x0, lastBx = o.x0 - 1, lastLx = o.x0 - 1, extAbs = 0;
    function line(x1, y1, x2, y2) { lines.push([x1, y1, x2, y2]); }
    rungs.forEach(function (rg) {
      var ext = 16;
      line(bx, yR, bx, loadY);
      rg.slots.forEach(function (sl, i) {
        var y = yR + 1 + i;
        if (!sl.c) return;
        var w1 = nameWidth(sl.c, dev);
        parts.push({ s: sl.c, x: bx, y: y, d: 'v' });
        ext = Math.max(ext, 16 + w1);
        if (sl.p) {
          var pc = Math.ceil((16 + w1 + 13) / 32);
          parts.push({ s: sl.p, x: bx + pc, y: y, d: 'v' });
          line(bx, y, bx + pc, y);
          line(bx, y + 1, bx + pc, y + 1);
          ext = Math.max(ext, pc * 32 + 16 + nameWidth(sl.p, dev));
        }
      });
      var lx = bx;
      rg.loads.forEach(function (id, k) {
        var s = 'load:' + id, w1 = nameWidth(s, dev);
        parts.push({ s: s, x: lx, y: loadY, d: 'v' });
        ext = Math.max(ext, (lx - bx) * 32 + 16 + w1);
        if (k + 1 < rg.loads.length) {
          var step = Math.ceil((16 + w1 + 13) / 32);
          line(lx, loadY, lx + step, loadY);
          lx += step;
        }
      });
      lastBx = bx;
      lastLx = Math.max(lastLx, lx);
      extAbs = Math.max(extAbs, bx * 32 + ext);
      bx += Math.ceil((ext + 14) / 32);
    });
    return { parts: parts, lines: lines, yN: yN, lastBx: lastBx, lastLx: lastLx, nextBx: bx, extAbs: extAbs };
  }

  // 단상(R · N) 새 모양(정본 18.3): R 단자 (0,0) 에서 위쪽 가로 전원선, N 단자 (0, 맨 아래 줄) 에서 아래쪽 가로 전원선.
  // 공통 접점(layout.feed)은 R 선 위에 가로 부품으로 왼쪽부터(사이 한 칸 띄움), opts.feedN 은 N 선 위 R 쪽과 같은 x 에 가로 부품.
  // 줄 하나가 가지 하나(ladderH). opts.devices 가 있으면 그 이름 폭으로 가지 사이를 띄운다(없으면 부품 id 로 셈).
  // opts.w · opts.h 는 판 크기(그림이 안 들어가면 계산한 크기). N 선은 늘 맨 아래 줄. opts.gap 은 쓰지 않는다.
  function fromLayoutRN(layout, opts) {
    opts = opts || {};
    var feed = layout.feed || [];
    var feedN = Array.isArray(opts.feedN) ? opts.feedN : [];
    var parts = [], lines = [];
    function line(x1, y1, x2, y2) { lines.push([x1, y1, x2, y2]); }
    var H = Math.max(isInt(opts.h) ? opts.h : 0, ladderNeed(layout.rungs) + 1);
    var yN = H - 1;
    var usedN = {}, nx = feed.length;
    feed.forEach(function (c, i) {
      parts.push({ s: c, x: 1 + 2 * i, y: 0, d: 'h' });
      for (var j = 0; j < feedN.length; j++) {
        if (!usedN[j] && feedN[j] === c) { usedN[j] = true; parts.push({ s: c, x: 1 + 2 * i, y: yN, d: 'h' }); break; }
      }
    });
    feedN.forEach(function (c, j) {   // R 쪽에 짝이 없는 N 쪽 접점은 R 쪽 접점들 오른쪽에 둔다
      if (!usedN[j]) { parts.push({ s: c, x: 1 + 2 * nx, y: yN, d: 'h' }); nx++; }
    });
    var x0 = nx ? 2 * nx + 1 : 1;
    var L = ladderH(layout.rungs, { devices: opts.devices, x0: x0, yR: 0, yN: yN });
    L.parts.forEach(function (p) { parts.push(p); });
    L.lines.forEach(function (a) { lines.push(a); });
    line(0, 0, Math.max(L.lastBx, x0 - 1), 0);
    line(0, yN, Math.max(L.lastLx, x0 - 1), yN);
    var wMin = Math.max(L.lastBx, L.lastLx, x0 - 1) + 1;
    var wName = L.extAbs ? Math.ceil((L.extAbs - 48) / 32) + 1 : 0;   // 맨 오른쪽 이름이 판 오른쪽 여백(48px) 안에 들게
    var W = Math.max(isInt(opts.w) ? opts.w : 0, wMin, wName);
    return { v: 3, w: W, h: H, src: ['R', 'N'], terms: [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: 0, y: yN }], wires: wireKeys(lines, parts), parts: parts, dots: [] };
  }

  function fromLayout(layout, opts) {
    var s0 = opts && Array.isArray(opts.src) ? opts.src : ['R', 'N'];
    if (s0.length === 2 && s0[0] === 'R' && s0[1] === 'N') return fromLayoutRN(layout, opts);
    var src = opts && Array.isArray(opts.src) ? opts.src.slice() : ['R', 'N'];
    var g = opts && opts.gap >= 2 ? Math.min(4, Math.floor(opts.gap)) : 1;
    var rR = Math.max(0, src.indexOf('R')), rN = Math.max(0, src.indexOf('N'));
    var feed = layout.feed || [];
    var xr = feed.length + 1;
    var parts = [];
    var wires = [];
    function line(x1, y1, x2, y2) { wires.push([x1, y1, x2, y2]); }
    line(0, rR, 1, rR);
    feed.forEach(function (c, i) { parts.push({ s: c, x: 1 + i, y: rR, d: 'h' }); });
    // 위 · 아래는 띄우지 않는다(띄우면 기초 과제 판 12 × 10 에 안 들어가는 답 그림이 생긴다)
    var y = Math.max(rR, rN) + 1;
    var maxXe = xr, lastRow = y - 1, lastRungY = y - 1;
    var rungs = [];
    layout.rungs.forEach(function (rg) {
      var nl = rg.loads.length;
      var hasP = rg.slots.some(function (s) { return s.c && s.p; });
      var height = Math.max(nl, hasP ? 2 : 1, 1);
      var xi = xr;
      rg.slots.forEach(function (s) {
        if (s.c) {
          parts.push({ s: s.c, x: xi, y: y, d: 'h' });
          if (g > 1) line(xi + 1, y, xi + g, y);
          if (s.p) {
            parts.push({ s: s.p, x: xi, y: y + g, d: 'h' });
            line(xi, y, xi, y + g);
            line(xi + 1, y, xi + 1, y + g);
          }
        } else line(xi, y, xi + g, y);
        xi += g;
      });
      rungs.push({ y: y, xe: xi, loads: rg.loads });
      maxXe = Math.max(maxXe, xi);
      lastRungY = y;
      lastRow = y + (height - 1) * g;
      y += height * g;
    });
    var hb = lastRow + 1;
    var xn = maxXe + 1 + g;
    // 띄운 그림은 왼쪽 전원선을 마지막 줄의 첫 칸에서 끝낸다(나란히 접점 · 부하 줄로 내려가는 선은 각자 그린다 — 끝이 뜬 선이 안 남게)
    line(xr, rR, xr, g > 1 ? lastRungY : lastRow);
    line(0, rN, 0, hb);
    line(0, hb, xn, hb);
    line(xn, Math.max(rR, rN) + 1, xn, hb);
    rungs.forEach(function (rg) {
      var nl = rg.loads.length;
      if (nl > 1) line(rg.xe, rg.y, rg.xe, rg.y + (nl - 1) * g);
      rg.loads.forEach(function (id, k) {
        parts.push({ s: 'load:' + id, x: rg.xe, y: rg.y + k * g, d: 'h' });
        line(rg.xe + 1, rg.y + k * g, xn, rg.y + k * g);
      });
    });
    var ws = {};
    var order = [];
    function add(key) { if (!ws[key]) { ws[key] = true; order.push(key); } }
    wires.forEach(function (a) {
      var x1 = a[0], y1 = a[1], x2 = a[2], y2 = a[3], q;
      if (x1 === x2) for (q = Math.min(y1, y2); q < Math.max(y1, y2); q++) add(x1 + ',' + q + ',' + x1 + ',' + (q + 1));
      else for (q = Math.min(x1, x2); q < Math.max(x1, x2); q++) add(q + ',' + y1 + ',' + (q + 1) + ',' + y1);
    });
    // 부품이 앉은 칸의 선은 뺀다
    parts.forEach(function (p) { ws[p.x + ',' + p.y + ',' + (p.x + 1) + ',' + p.y] = false; });
    return { v: 3, w: xn + 1, h: hb + 1, src: src, terms: src.map(function (name, i) { return { name: name, x: 0, y: i }; }), wires: order.filter(function (k) { return ws[k]; }), parts: parts, dots: [] };
  }

  // ---------- 저장값 정리 ----------
  function clean(drawing, opts) {
    opts = opts || {};
    var devices = opts.devices || null;
    var given = !!drawing && typeof drawing === 'object' && !Array.isArray(drawing);   // 배열(깨진 저장값)은 그림 없음으로(그리기 쪽 cleanDrawing 과 같게)
    var d0 = given ? drawing : {};
    // 크기 2~64 · 단자는 R · S · T · N 만 겹침 없이(저장값을 그대로 믿지 않는다)
    var w = isInt(opts.w) ? opts.w : (isInt(d0.w) ? d0.w : 16);
    var h = isInt(opts.h) ? opts.h : (isInt(d0.h) ? d0.h : 12);
    w = Math.max(2, Math.min(64, w));
    h = Math.max(2, Math.min(64, h));
    // src = 이 판에서 쓸 수 있는 단자 이름(R · S · T · N 만, 겹침 없이)
    var src = [];
    (Array.isArray(opts.src) ? opts.src : (Array.isArray(d0.src) ? d0.src : ['R', 'N'])).forEach(function (nm) {
      if ((nm === 'R' || nm === 'S' || nm === 'T' || nm === 'N') && src.indexOf(nm) === -1) src.push(nm);
    });
    if (!src.length) src = ['R', 'N'];
    // 늘 꼴 v 3(단자를 terms 에 적음). 그림이 없으면 단자 없는 빈 판
    var out = { v: 3, w: w, h: h, src: src, terms: [], wires: [], parts: [], dots: [] };
    if (!given) return out;
    var inb = function (x, y) { return x >= 0 && y >= 0 && x < w && y < h; };
    var cellKey = function (c) { return c.join(','); };
    // 단자: v 3 은 저장값, 옛 꼴(v 1 · v 2)은 그 그림 자신의 크기 · 꼴 · 단자 이름으로 구한 자리에 놓는다(그린 것이 그대로 이어지게).
    // 이 판에서 못 쓰는 이름 · 판 밖 · 겹침은 버린다
    var oldTerms = d0.v === 3
      ? termPoints({ v: 3, terms: d0.terms })
      : termPoints({ v: d0.v, w: isInt(d0.w) ? d0.w : w, src: Array.isArray(d0.src) ? d0.src : ['R', 'N'] });
    var tName = {}, tPt = {};
    oldTerms.forEach(function (t) {
      var pk = t.x + ',' + t.y;
      if (src.indexOf(t.name) === -1 || !inb(t.x, t.y) || tName[t.name] || tPt[pk]) return;
      tName[t.name] = true; tPt[pk] = true;
      out.terms.push({ name: t.name, x: t.x, y: t.y });
    });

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
        if (pc.t === 'c' && (!has(CONTACT_KINDS, kind) || ((kind === 'fuse' || kind === 'out') && pc.k === 'b'))) return;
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
    tableRunner: tableRunner,
    runTable: runTable,
    loopCoils: function (drawing, devices) { return loopCoils(compile(drawing, devices), devices); },
    fromLayout: fromLayout,
    ladderH: ladderH,
    nameWidth: nameWidth,
    clean: clean,
    termPoints: termPoints
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BTSeqNet; else window.BTSeqNet = BTSeqNet;
})();
