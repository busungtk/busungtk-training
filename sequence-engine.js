/* 시퀀스 회로 실습 — 계산 엔진 (sequence-engine.js)
 * 화면을 모른다. 브라우저에서는 전역 BTSeq, node 에서는 module.exports.
 * 정본: docs/sequence-circuit-spec.md 2~3절 */
(function () {
  'use strict';

  var MAX_SETTLE = 50;
  var DEFAULT_FAIL = '기대한 동작과 다릅니다.';
  var UNSTABLE_MSG = '릴레이가 붙었다 떨어졌다를 되풀이합니다. 자기 코일의 b접점을 자기 줄에 넣지 않았는지 보세요.';
  var DEFAULT_ALLOW_MSG = '이 줄에는 넣을 수 없는 부품이 있습니다.';
  // 접점이 없는 부하 종류. 새 부하는 여기 한곳에만 적는다(정본 13.3).
  var LOAD_KINDS = { lamp: 1, heater: 1, motor: 1, valve: 1, buzzer: 1, unit: 1, ctrl: 1 };
  function isLoadKind(kind) { return Object.prototype.hasOwnProperty.call(LOAD_KINDS, kind); }

  function parseContact(s) {
    var i = String(s).lastIndexOf(':');
    return { dev: s.slice(0, i), k: s.slice(i + 1) };
  }

  function faultMode(faults, id) {
    if (!faults) return null;
    for (var i = 0; i < faults.length; i++) if (faults[i].dev === id) return faults[i].mode;
    return null;
  }

  function copyObj(o) {
    var r = {};
    for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) r[k] = o[k];
    return r;
  }

  function ensureTimer(state, id) {
    if (!state.timers) state.timers = {};
    if (!state.timers[id]) state.timers[id] = { tenths: 0, done: false };
    return state.timers[id];
  }

  function initState(devices, env) {
    var st = { inputs: {}, env: copyObj(env || {}), tripped: {}, coil: {}, timers: {} };
    Object.keys(devices).forEach(function (id) {
      var d = devices[id];
      if (d.kind === 'switch') st.inputs[id] = d['default'] === true;
      else if (d.kind === 'push' || d.kind === 'out') st.inputs[id] = false;
      else if (d.kind === 'timer') st.timers[id] = { tenths: 0, done: false };
    });
    return st;
  }

  // 부품이 「동작」 상태인가 (2절 표)
  function isActive(d, id, state) {
    switch (d.kind) {
      case 'switch':
      case 'push': return state.inputs[id] === true;
      case 'sensor': return state.env[d.cond] === true;
      case 'trip': return state.tripped[id] === true;
      case 'relay': return state.coil[id] === true;
      case 'out': return state.inputs[id] === true && state.coil[d.ctrl] === true;
      case 'timer': return !!(state.timers && state.timers[id] && state.timers[id].done);
      case 'fuse': return true;
      default: return false;
    }
  }

  function contactClosed(c, devices, state, faults) {
    var p = parseContact(c);
    var d = devices[p.dev];
    if (!d) return false;
    var mode = faultMode(faults, p.dev);
    if (mode === 'open') return false;
    if (mode === 'closed') return true;
    var act = isActive(d, p.dev, state);
    return p.k === 'a' ? act : !act;
  }

  // 한 걸음 계산. state 는 바꾸지 않는다(시작할 때의 상태로만 본다).
  function scan(layout, devices, state, faults) {
    var feedRes = [];
    var rail = true;
    (layout.feed || []).forEach(function (c) {
      var inn = rail;
      var closed = contactClosed(c, devices, state, faults);
      rail = inn && closed;
      feedRes.push({ c: c, in: inn, closed: closed, out: rail });
    });

    var powered = {};
    var rungsRes = [];
    layout.rungs.forEach(function (rung) {
      var cur = rail;
      var slotsRes = [];
      (rung.slots || []).forEach(function (slot) {
        var cc = slot.c ? { closed: contactClosed(slot.c, devices, state, faults) } : null;
        var pc = slot.p ? { closed: contactClosed(slot.p, devices, state, faults) } : null;
        var passes = (cc === null || cc.closed) || (pc !== null && pc.closed);
        var out = cur && passes;
        slotsRes.push({ in: cur, out: out, c: cc, p: pc });
        cur = out;
      });
      (rung.loads || []).forEach(function (id) { powered[id] = !!powered[id] || cur; });
      rungsRes.push({ out: cur, slots: slotsRes });
    });

    var on = {};
    Object.keys(powered).forEach(function (id) {
      on[id] = powered[id] && faultMode(faults, id) !== 'dead';
    });

    var active = {};
    var timers = {};
    Object.keys(devices).forEach(function (id) {
      var d = devices[id];
      if (isLoadKind(d.kind)) return;
      active[id] = isActive(d, id, state);
      if (d.kind === 'timer') {
        var t = ensureTimer(state, id);
        timers[id] = { elapsed: t.tenths / 10, delay: d.delay, done: t.done };
      }
    });

    return { state: state, rail: rail, feed: feedRes, rungs: rungsRes, powered: powered, on: on, active: active, timers: timers, unstable: false };
  }

  // 안정될 때까지 되풀이. 코일은 한 걸음 계산이 끝난 뒤 한꺼번에 바꾼다.
  function settle(layout, devices, state, faults) {
    var r;
    for (var i = 0; i < MAX_SETTLE; i++) {
      r = scan(layout, devices, state, faults);
      var changed = false;
      Object.keys(devices).forEach(function (id) {
        var d = devices[id];
        if (d.kind === 'relay' || d.kind === 'ctrl') {
          var v = r.on[id] === true;
          if ((state.coil[id] === true) !== v) { state.coil[id] = v; changed = true; }
        } else if (d.kind === 'timer' && r.on[id] !== true) {
          var t = ensureTimer(state, id);
          if (t.tenths !== 0 || t.done) { t.tenths = 0; t.done = false; changed = true; }
        }
      });
      if (!changed) { r.unstable = false; return r; }
    }
    r = scan(layout, devices, state, faults);
    r.unstable = true;
    return r;
  }

  function apply(layout, devices, state, action, faults) {
    var op = action[0];
    var id = action[1];
    if (op === 'on' || op === 'press') state.inputs[id] = true;
    else if (op === 'off' || op === 'release') state.inputs[id] = false;
    else if (op === 'toggle') state.inputs[id] = !state.inputs[id];
    else if (op === 'env') state.env[id] = action[2] === true;
    else if (op === 'trip') state.tripped[id] = true;
    else if (op === 'reset') state.tripped[id] = false;
    else if (op === 'wait') {
      var steps = Math.round(Number(id) * 10);
      var r = settle(layout, devices, state, faults);
      for (var s = 0; s < steps; s++) {
        Object.keys(devices).forEach(function (tid) {
          if (devices[tid].kind !== 'timer' || r.on[tid] !== true) return;
          var t = ensureTimer(state, tid);
          if (t.done) return;
          t.tenths += 1;
          if (t.tenths >= devices[tid].delay * 10) t.done = true;
        });
        r = settle(layout, devices, state, faults);
        if (r.unstable) return r;
      }
      return r;
    }
    return settle(layout, devices, state, faults);
  }

  // 과제의 줄 구성과 학습자의 배치를 합쳐 layout 을 만든다.
  function missionLayout(mission, placement) {
    placement = placement || {};
    var rungs = mission.rungs.map(function (rd) {
      var slots = [];
      for (var i = 0; i < rd.slots; i++) {
        if (rd.preset && rd.preset[i]) slots.push({ c: rd.preset[i].c || null, p: rd.preset[i].p || null });
        else slots.push({ c: null, p: null });
      }
      return { slots: slots, loads: rd.loads.slice() };
    });
    Object.keys(placement).forEach(function (key) {
      var m = /^(\d+)\.(\d+)(p?)$/.exec(key);
      if (!m) return;
      var ri = +m[1], si = +m[2];
      var rd = mission.rungs[ri];
      if (!rd || si >= rd.slots) return;
      if (rd.preset && rd.preset[si]) return;
      rungs[ri].slots[si][m[3] ? 'p' : 'c'] = placement[key] || null;
    });
    return { feed: [], rungs: rungs };
  }

  function canPlace(mission, rungIndex, contact) {
    var rd = mission.rungs[rungIndex];
    if (!rd) return false;
    var list = rd.allow ? rd.allow : mission.tray;
    return list.indexOf(contact) !== -1;
  }

  function runChecks(mission, placement) {
    placement = placement || {};
    var keys = Object.keys(placement);
    for (var k = 0; k < keys.length; k++) {
      var m = /^(\d+)\.(\d+)(p?)$/.exec(keys[k]);
      if (!m || !placement[keys[k]]) continue;
      var rd = mission.rungs[+m[1]];
      if (!rd || +m[2] >= rd.slots) continue;
      if (rd.preset && rd.preset[+m[2]]) continue;
      if (!canPlace(mission, +m[1], placement[keys[k]])) {
        return { pass: false, failedIndex: -1, message: rd.allowMsg || DEFAULT_ALLOW_MSG, unstable: false };
      }
    }
    return runLayoutChecks(mission, missionLayout(mission, placement));
  }

  // task = { devices, env, checks }. check 의 faults 는 그 check 의 do 와 판정에만 걸린다.
  function runLayoutChecks(task, layout) {
    var state = initState(task.devices, task.env);
    for (var i = 0; i < task.checks.length; i++) {
      var ck = task.checks[i];
      var faults = ck.faults || null;
      var r = null;
      var acts = ck['do'] || [];
      for (var a = 0; a < acts.length; a++) {
        r = apply(layout, task.devices, state, acts[a], faults);
        if (r.unstable) return { pass: false, failedIndex: i, message: UNSTABLE_MSG, unstable: true };
      }
      if (!r) {
        r = settle(layout, task.devices, state, faults);
        if (r.unstable) return { pass: false, failedIndex: i, message: UNSTABLE_MSG, unstable: true };
      }
      var ids = Object.keys(ck.expect);
      for (var e = 0; e < ids.length; e++) {
        if ((r.on[ids[e]] === true) !== ck.expect[ids[e]]) {
          return { pass: false, failedIndex: i, message: ck.fail || DEFAULT_FAIL, unstable: false };
        }
      }
    }
    return { pass: true, failedIndex: -1, message: '', unstable: false };
  }

  var LIMITS = { feed: 3, rungs: 8, slots: 6, loads: 4 };

  // 저장해 둔 판을 되살릴 때 쓴다. 원본은 바꾸지 않고 사본을 돌려준다.
  function cleanBoard(board, devices, limits) {
    // 일부 칸만 든 한도를 받아도 나머지는 기본 한도로 채운다(빈 칸 때문에 줄이 다 버려지지 않게)
    var lim = copyObj(LIMITS);
    if (limits) Object.keys(limits).forEach(function (k) { if (typeof limits[k] === 'number') lim[k] = limits[k]; });
    if (!board || typeof board !== 'object' || !Array.isArray(board.feed) || !Array.isArray(board.rungs)) {
      return { feed: [], rungs: [] };
    }
    function goodContact(c) {
      if (typeof c !== 'string') return false;
      var p = parseContact(c);
      if (p.k !== 'a' && p.k !== 'b') return false;
      if (!Object.prototype.hasOwnProperty.call(devices, p.dev)) return false;
      var kind = devices[p.dev].kind;
      if (isLoadKind(kind)) return false;
      if ((kind === 'fuse' || kind === 'out') && p.k === 'b') return false;
      return true;
    }
    function goodLoad(id) {
      if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(devices, id)) return false;
      var kind = devices[id].kind;
      return isLoadKind(kind) || kind === 'relay' || kind === 'timer';
    }
    var feed = [];
    board.feed.forEach(function (c) { if (goodContact(c)) feed.push(c); });
    feed = feed.slice(0, lim.feed);

    var seen = {};
    var rungs = [];
    for (var ri = 0; ri < board.rungs.length && rungs.length < lim.rungs; ri++) {
      var rg = board.rungs[ri];
      if (!rg || typeof rg !== 'object') continue;
      var slots = [];
      (Array.isArray(rg.slots) ? rg.slots : []).forEach(function (s) {
        if (!s || typeof s !== 'object') return;
        var c = goodContact(s.c) ? s.c : null;
        var p = goodContact(s.p) ? s.p : null;
        if (!c && p) { c = p; p = null; }
        if (!c) return;
        slots.push({ c: c, p: p });
      });
      slots = slots.slice(0, lim.slots);
      var loads = [];
      (Array.isArray(rg.loads) ? rg.loads : []).forEach(function (id) {
        if (goodLoad(id) && !seen[id] && loads.indexOf(id) === -1) loads.push(id);
      });
      loads = loads.slice(0, lim.loads);
      if (!slots.length && !loads.length) continue;
      loads.forEach(function (id) { seen[id] = true; });
      rungs.push({ slots: slots, loads: loads });
    }
    return { feed: feed, rungs: rungs };
  }

  // 입력의 「동작」 값 (13.3). switch · out = 켜짐, sensor = 환경 조건, trip = 걸림.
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

  // 표 채점의 기대값은 입력만으로 정해진다(앞 상태를 기억하지 않음). 그런데 그레이 코드 길은 상태마다
  // 한 번만 들르므로, 계전기가 제 접점으로 자기를 붙잡는 판(자기유지)은 그 길에서 안 드러날 수 있다.
  // 그래서 코일 사이에 고리가 있는 판은, 상태마다 고리에 든 코일 가운데 떨어져 있는 것을 하나씩
  // 붙여 놓고 다시 안정시켜 본다(정말로 붙잡히면 기대값과 어긋난다).
  // 고리가 없으면 어디서 시작해도 같은 자리에 서므로 더 볼 것이 없다(고친 판은 채점 시간이 늘지 않는다).
  // (모든 코일을 한꺼번에 붙이면 앞 계전기의 b접점이 뒤 계전기를 함께 떨어뜨려 자기유지를 놓친다.)
  var LATCH_MSG = '자기유지가 걸렸습니다. 한 번 붙은 계전기가 제 접점으로 계속 붙어 있어, 입력이 끊겨도 떨어지지 않습니다.';

  function memNode(devices, dev) {
    var d = devices[dev];
    if (!d) return null;
    if (d.kind === 'relay' || d.kind === 'ctrl' || d.kind === 'timer') return dev;
    if (d.kind === 'out' && d.ctrl) return d.ctrl;
    return null;
  }

  // edges = { 앞 코일: [그 접점이 길에 든 코일, …] } 에서 고리(제 자신 포함)에 든 코일 목록
  function cycleNodes(edges) {
    var index = {}, low = {}, onStack = {}, stack = [], n = 0, out = [];
    function strong(v) {
      index[v] = low[v] = n++;
      stack.push(v); onStack[v] = true;
      (edges[v] || []).forEach(function (w) {
        if (!(w in index)) { strong(w); low[v] = Math.min(low[v], low[w]); }
        else if (onStack[w]) low[v] = Math.min(low[v], index[w]);
      });
      if (low[v] !== index[v]) return;
      var comp = [], w;
      do { w = stack.pop(); onStack[w] = false; comp.push(w); } while (w !== v);
      if (comp.length > 1 || (edges[v] || []).indexOf(v) !== -1) comp.forEach(function (x) { out.push(x); });
    }
    Object.keys(edges).forEach(function (v) { if (!(v in index)) strong(v); });
    return out.sort();
  }

  // 사다리 판에서 고리에 든 계전기 · 컨트롤러 코일 (없으면 빈 배열)
  function loopCoils(layout, devices) {
    var edges = {};
    var feedDeps = [];
    (layout.feed || []).forEach(function (c) {
      var n = memNode(devices, parseContact(c).dev);
      if (n) feedDeps.push(n);
    });
    (layout.rungs || []).forEach(function (rg) {
      var deps = feedDeps.slice();
      (rg.slots || []).forEach(function (s) {
        [s.c, s.p].forEach(function (c) {
          if (!c) return;
          var n = memNode(devices, parseContact(c).dev);
          if (n) deps.push(n);
        });
      });
      (rg.loads || []).forEach(function (id) {
        if (memNode(devices, id) !== id) return;
        deps.forEach(function (from) { (edges[from] = edges[from] || []).push(id); });
      });
    });
    return coilsOnly(cycleNodes(edges), devices);
  }

  // 붙여 볼 수 있는 것은 계전기 · 컨트롤러 코일뿐(타이머는 시간을 기억하므로 표 채점 대상이 아니다)
  function coilsOnly(list, devices) {
    return list.filter(function (id) {
      var d = devices[id];
      return d && (d.kind === 'relay' || d.kind === 'ctrl');
    });
  }

  // 지금 상태의 사본에서 코일 하나만 붙인다
  function withCoilOn(state, id) {
    var st = { inputs: copyObj(state.inputs), env: copyObj(state.env), tripped: copyObj(state.tripped), coil: copyObj(state.coil), timers: {} };
    st.coil[id] = true;
    Object.keys(state.timers || {}).forEach(function (t) {
      st.timers[t] = { tenths: state.timers[t].tenths, done: state.timers[t].done };
    });
    if ('shorted' in state) st.shorted = state.shorted ? state.shorted.slice() : null;
    return st;
  }

  // 입력 n 개의 2^n 가지를 그레이 코드로(한 번에 입력 하나만 바꿔) 모두 지나며 부하를 견준다.
  // step(k) 는 상태를 k 개 더 돌리고, 끝났으면 결과를 아직이면 null 을 돌려준다.
  function tableRunner(task, layout) {
    var devices = task.devices;
    var inputs = task.inputs;
    var state = initState(devices, task.env);
    var totalStates = Math.pow(2, inputs.length);
    var i = 0;
    var result = null;
    var cands = loopCoils(layout, devices);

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

    function visit() {
      var r;
      if (i === 0) {
        r = settle(layout, devices, state, null);
      } else {
        var prev = (i - 1) ^ ((i - 1) >> 1);
        var g = i ^ (i >> 1);
        var bit = 0;
        while (((prev ^ g) >> bit) !== 1) bit++;
        var id = inputs[bit];
        r = apply(layout, devices, state, flipAction(devices[id], id, state), null);
      }
      var v = {};
      inputs.forEach(function (id) { v[id] = inputValue(devices[id], id, state); });
      if (r.unstable) return { pass: false, message: UNSTABLE_MSG, unstable: true, at: i, v: v };
      var want = task.expect(v);
      var bad = compare(r, want, v, '');
      for (var c = 0; !bad && c < cands.length; c++) {
        if (state.coil[cands[c]] === true) continue;
        var hr = settle(layout, devices, withCoilOn(state, cands[c]), null);
        if (hr.unstable) return { pass: false, message: UNSTABLE_MSG, unstable: true, at: i, v: v };
        bad = compare(hr, want, v, LATCH_MSG);
      }
      return bad;
    }

    return {
      step: function (n) {
        for (var c = 0; c < n && !result; c++) {
          var bad = visit();
          if (bad) result = bad;
          else if (++i >= totalStates) result = { pass: true };
        }
        return result;
      }
    };
  }

  function runTable(task, layout) {
    var runner = tableRunner(task, layout);
    var r = null;
    while (!r) r = runner.step(4096);
    return r;
  }

  var BTSeq = {
    parseContact: parseContact,
    initState: initState,
    scan: scan,
    settle: settle,
    apply: apply,
    missionLayout: missionLayout,
    canPlace: canPlace,
    runChecks: runChecks,
    runLayoutChecks: runLayoutChecks,
    cleanBoard: cleanBoard,
    LIMITS: LIMITS,
    LATCH_MSG: LATCH_MSG,
    loopCoils: loopCoils,
    cycleNodes: cycleNodes,
    coilsOnly: coilsOnly,
    withCoilOn: withCoilOn,
    LOAD_KINDS: LOAD_KINDS,
    tableRunner: tableRunner,
    runTable: runTable,
    // 그리기 계산(sequence-net.js)이 같은 규칙을 불러 쓰도록 내보내기만 더한다
    isActive: isActive,
    ensureTimer: ensureTimer,
    UNSTABLE_MSG: UNSTABLE_MSG,
    DEFAULT_FAIL: DEFAULT_FAIL
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BTSeq; else window.BTSeq = BTSeq;
})();
