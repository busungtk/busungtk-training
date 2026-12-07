/* 시퀀스 회로 실습 — 자유 형식(그리기) 자료 (sequence-draw-data.js)
 * 기초 과제 · 보온배식대 · 워크인 냉동 시퀀스를 점 · 선 · 부품으로 그려서 푸는 판에 넘길 자료를 만든다. 화면을 모른다.
 * 브라우저에서는 전역 BTSeqDrawData, node 에서는 module.exports. 파일을 읽는 순간에는 아무것도 만지지 않고,
 * 불릴 때 BTSeqData(sequence-data.js) · BTSeqNet(sequence-net.js) · BTSeq(sequence-engine.js, 기초 과제 답 그림)를 읽는다.
 * 정본: docs/sequence-circuit-spec.md 13 · 15.5 ~ 15.7 */
(function () {
  'use strict';

  function seqData() { return (typeof module !== 'undefined' && module.exports) ? require('./sequence-data.js') : window.BTSeqData; }
  function seqNet() { return (typeof module !== 'undefined' && module.exports) ? require('./sequence-net.js') : window.BTSeqNet; }
  function seqEngine() { return (typeof module !== 'undefined' && module.exports) ? require('./sequence-engine.js') : window.BTSeq; }

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function merge(a, b) { var r = {}, k; for (k in a) if (has(a, k)) r[k] = a[k]; for (k in b) if (has(b, k)) r[k] = b[k]; return r; }

  function splitC(c) { var i = c.lastIndexOf(':'); return { dev: c.slice(0, i), k: c.slice(i + 1) }; }

  // ---------- 부품 상자 조각 ----------
  // contacts = 'ID:a' · 'ID:b' · 'ID:m' 꼴, loads = 부품 id. 조각 꼴은 그리기 빌더의 piecesAll() 과 같다.
  function pieces(devices, contacts, loads) {
    var byDev = {}, order = [];
    function slot(id) { if (!byDev[id]) { byDev[id] = { c: [], load: false }; order.push(id); } return byDev[id]; }
    (contacts || []).forEach(function (c) { var p = splitC(c); slot(p.dev).c.push(p.k); });
    (loads || []).forEach(function (id) { slot(id).load = true; });
    var out = [];
    order.forEach(function (id) {
      var d = devices[id] || {};
      var label = d.label || id;
      var ks = byDev[id].c;
      var plain = ks.filter(function (k) { return k !== 'm'; });
      ks.forEach(function (k) {
        if (k === 'm') {
          out.push({ s: id + ':m', sym: 'contact-a', text: '주접점 3극', sub: d.kind === 'trip' ? '늘 통함' : '코일이 켜지면 닫힘', part: id, partLabel: label, poles: 3 });
        } else if (k === 'a' && d.kind === 'switch' && d.poles >= 2) {
          out.push({ s: id + ':a', sym: 'breaker', text: d.poles + '극', sub: '', part: id, partLabel: label, poles: d.poles });
        } else if (k === 'a' && d.pair && !(d.poles >= 2)) {
          out.push({ s: id + ':a', sym: 'contact-a', text: '접점', sub: 'R · N 에 하나씩', part: id, partLabel: label, poles: 1 });
        } else {
          out.push({ s: id + ':' + k, sym: k === 'b' ? 'contact-b' : 'contact-a', text: plain.length > 1 ? k + '접점' : '접점',
            sub: (plain.length > 1 && d.contactLabel && d.contactLabel[k]) || '', part: id, partLabel: label, poles: 1 });
        }
      });
      if (byDev[id].load) {
        if (d.kind === 'motor3' || d.kind === 'heater3') {
          out.push({ s: 'load3:' + id, sym: d.kind === 'motor3' ? 'motor' : 'heater', text: '3상 부하', sub: 'U · V · W', part: id, partLabel: label, poles: 3 });
        } else if (d.kind === 'relay' || d.kind === 'timer') {
          out.push({ s: 'load:' + id, sym: 'coil', text: '코일', sub: '', part: id, partLabel: label, poles: 1 });
        } else if (d.kind === 'ctrl') {
          out.push({ s: 'load:' + id, sym: 'ctrl', text: '본체', sub: '', part: id, partLabel: label, poles: 1 });
        } else {
          out.push({ s: 'load:' + id, sym: d.kind, text: '부하', sub: '', part: id, partLabel: label, poles: 1 });
        }
      }
    });
    return out;
  }

  // ---------- 기초 과제 · 보온배식대 ----------
  function addUnique(list, seen, c) { if (c && !seen[c]) { seen[c] = true; list.push(c); } }

  function basic(m) {
    var contacts = [], seen = {}, loads = [];
    (m.tray || []).forEach(function (c) { addUnique(contacts, seen, c); });
    m.rungs.forEach(function (rd) {
      if (rd.preset) Object.keys(rd.preset).forEach(function (k) { addUnique(contacts, seen, rd.preset[k].c); addUnique(contacts, seen, rd.preset[k].p); });
      rd.loads.forEach(function (id) { if (loads.indexOf(id) === -1) loads.push(id); });
    });
    var devices = clone(m.devices), env = clone(m.env || {}), envLabels = clone(m.envLabels || {});
    return {
      v: 3, src: ['R', 'N'], w: 16, h: 10, devices: devices, env: env, envLabels: envLabels,
      pieces: pieces(devices, contacts, loads), controls: (m.controls || []).slice(),
      task: { devices: devices, env: env, envLabels: envLabels, checks: m.checks },
      // 답 · 해설 보기에 쓰는 모범 그림(빈칸 넣기 모범 배치를 그림으로 옮긴 것)
      model: m.answer ? seqNet().fromLayout(seqEngine().missionLayout(m, m.answer), { devices: devices, w: 16, h: 10 }) : null
    };
  }

  function equip(eq) {
    var b = eq.build;
    var devices = clone(eq.devices), env = clone(eq.env || {}), envLabels = clone(eq.envLabels || {});
    // 누전차단기는 R · N 을 같이 끊는 2극: pair 가 있는 접점은 오른쪽(N) 세로줄에도 하나 더 놓는다
    var feedN = (eq.layout.feed || []).filter(function (c) { var d = devices[splitC(c).dev]; return d && d.pair; });
    // 끊어짐 검사: 스위치를 켜고 누전차단기를 내리면 어느 부하도 단자에 닿지 않아야 한다(한 극만 끊은 그림을 거른다). 원본 checks 는 빈칸 넣기도 쓰므로 바꾸지 않는다.
    // 그리기 판의 문장: 빈칸 넣기의 「왼쪽 세로선(전원선)」은 그리기에서 「위쪽 R 전원선」이다(정본 18.3)
    var checks = (b.checks || []).map(function (c) {
      return typeof c.fail === 'string' ? merge(c, { fail: c.fail.replace('왼쪽 세로선(전원선)', '위쪽 R 전원선') }) : c;
    }).concat([{
      'do': [['on', 'SW'], ['off', 'ELB']], expect: {}, isolate: ['GL', 'H1', 'H2', 'RL'],
      fail: '누전차단기를 내려도 전기가 이어진 부하가 있습니다. 누전차단기는 R · N 두 선을 같이 끊습니다. R 쪽과 N 쪽에 누전차단기 접점을 하나씩 넣으세요.'
    }]);
    return {
      v: 3, src: ['R', 'N'], w: 16, h: 10, devices: devices, env: env, envLabels: envLabels,
      pieces: pieces(devices, b.contacts, b.loads), controls: (b.controls || []).slice(),
      task: { devices: devices, env: env, envLabels: envLabels, checks: checks },
      model: seqNet().fromLayout(eq.layout, { devices: devices, w: 16, h: 10, feedN: feedN })
    };
  }

  // ---------- 워크인 자유 형식 ----------
  // 그리기용 부품: 빈칸 넣기 부품 복사 + 제어 전원 차단기 2극 + ④ 주회로 부품(정본 15.7)
  // 제어 회로는 주회로(0~10 줄) 아래에 그린다: 제어 전원 차단기(2극)가 이 줄과 다음 줄을 차지한다(정본 18.3)
  var CTRL_Y = 12;
  var MAIN = {
    cs: {
      mb: { kind: 'switch', 'default': true, poles: 3, tag: 'NFB', label: '메인 차단기' },
      ufLabel: '쿨러 팬 모터', wl: true,
      geo: { cR: 2, cN: 1, ox: 4, oy: CTRL_Y, mbx: 16 }
    },
    ds: {
      mb: { kind: 'switch', 'default': true, poles: 4, tag: 'ELB', label: '메인 누전차단기' },
      ufLabel: '증발기 팬 모터', wl: false,
      geo: { cR: 5, cN: 4, ox: 7, oy: CTRL_Y, mbx: 1 }
    }
  };
  var BRANCHES = [
    { load: 'C', mag: 'C52', ol: 'C51', x: 18 },
    { load: 'DH', mag: 'H52', ol: null, x: 22 },
    { load: 'CF', mag: 'CF52', ol: 'CF51', x: 26 },
    { load: 'UF', mag: 'UF52', ol: 'UF51', x: 30 }
  ];
  var BOARD_W = 40, BOARD_H = 24;
  var SRC4 = ['R', 'S', 'T', 'N'];

  function drawDevices(id, wk) {
    var sp = MAIN[id];
    var dv = clone(wk.devices);
    dv.NFB.poles = 2;
    ['C52', 'CF52', 'H52', 'UF52', 'C51', 'CF51', 'UF51'].forEach(function (k) { dv[k].main = 3; });
    dv.MB = clone(sp.mb);
    dv.C = { kind: 'motor3', dir: 'fwd', volt: 380, tag: 'C', label: '압축기 모터' };
    dv.DH = { kind: 'heater3', volt: 380, tag: 'DH', label: '제상 히터' };
    dv.CF = { kind: 'motor3', dir: 'fwd', volt: 380, tag: 'CF', label: '응축기 팬 모터' };
    dv.UF = { kind: 'motor3', dir: 'fwd', volt: 380, tag: 'UF', label: sp.ufLabel };
    if (sp.wl) dv.WL = { kind: 'lamp', color: 'white', tag: 'WL', label: '전원램프' };
    return dv;
  }

  // ④ 주회로 새 부하의 explain 문장 (13.7 말투 — 함수가 아니라 글로 두고 함수는 고르기만 한다)
  function nameOf(devices, id) { return devices[id].label + '(' + devices[id].tag + ')'; }
  var RUN_CS = '운전 스위치가 켜져 있고 보호 장치가 모두 정상이고';
  var TEXTS4 = {
    cs: {
      C: { cond: RUN_CS + ' 컨트롤러가 냉각 출력을 내고 있는데',
        hint: '메인 차단기 → 52C 주접점 → 51C 주회로 소자 순서로 R · S · T 세 상이 모터 U · V · W 에 이어져 있는지 보세요.',
        offWhy: '압축기 마그네트(52C)가 떨어져 있는데', offHint: '52C 주접점이 모터 앞에 직렬로 들어 있는지, 세 상 모두 거치는지 보세요.' },
      DH: { cond: RUN_CS + ' 컨트롤러가 제상 출력을 내고 히터 쪽 온도가 설정 아래인데',
        hint: '메인 차단기 → 52H 주접점 순서로 R · S · T 세 상이 히터 U · V · W 에 이어져 있는지 보세요.',
        offWhy: '제상 히터 마그네트(52H)가 떨어져 있는데', offHint: '52H 주접점이 히터 앞에 직렬로 들어 있는지, 세 상 모두 거치는지 보세요.' },
      CF: { cond: RUN_CS + ' 컨트롤러가 냉각 출력을 내고 응축 압력이 올라갔는데',
        hint: '메인 차단기 → 52CF 주접점 → 51CF 주회로 소자 순서로 R · S · T 세 상이 모터 U · V · W 에 이어져 있는지 보세요.',
        offWhy: '응축기 팬 마그네트(52CF)가 떨어져 있는데', offHint: '52CF 주접점이 모터 앞에 직렬로 들어 있는지, 세 상 모두 거치는지 보세요.' },
      UF: { cond: RUN_CS + ' 컨트롤러가 팬 출력을 내는데',
        hint: '메인 차단기 → 52UF 주접점 → 51UF 주회로 소자 순서로 R · S · T 세 상이 모터 U · V · W 에 이어져 있는지 보세요.',
        offWhy: '쿨러 팬 마그네트(52UF)가 떨어져 있는데', offHint: '52UF 주접점이 모터 앞에 직렬로 들어 있는지, 세 상 모두 거치는지 보세요.' },
      WL: { cond: '전원 단자에는 늘 전기가 있는데',
        hint: '전원램프는 메인 차단기 앞에서 전원 단자 R 과 N 에 바로 이어져 있는지 보세요.',
        offWhy: '', offHint: '' }
    },
    ds: {
      C: { cond: '차단기가 올라가 있고 컨트롤러가 냉각 출력을 내고 흡입 압력이 설정 이상인데',
        hint: '메인 누전차단기 → 52C 주접점 → 51C 주회로 소자 순서로 R · S · T 세 상이 모터 U · V · W 에 이어져 있는지 보세요.',
        offWhy: '압축기 마그네트(52C)가 떨어져 있는데', offHint: '52C 주접점이 모터 앞에 직렬로 들어 있는지, 세 상 모두 거치는지 보세요.' },
      DH: { cond: '차단기가 올라가 있고 컨트롤러가 제상 출력을 내고 히터 쪽 온도가 설정 아래인데',
        hint: '메인 누전차단기 → 52H 주접점 순서로 R · S · T 세 상이 히터 U · V · W 에 이어져 있는지 보세요.',
        offWhy: '제상 히터 마그네트(52H)가 떨어져 있는데', offHint: '52H 주접점이 히터 앞에 직렬로 들어 있는지, 세 상 모두 거치는지 보세요.' },
      CF: { cond: '차단기가 올라가 있고 컨트롤러가 냉각 출력을 내고 흡입 압력이 설정 이상이고 응축 압력이 올라갔는데',
        hint: '메인 누전차단기 → 52CF 주접점 → 51CF 주회로 소자 순서로 R · S · T 세 상이 모터 U · V · W 에 이어져 있는지 보세요.',
        offWhy: '응축기 팬 마그네트(52CF)가 떨어져 있는데', offHint: '52CF 주접점이 모터 앞에 직렬로 들어 있는지, 세 상 모두 거치는지 보세요.' },
      UF: { cond: '차단기가 올라가 있고 컨트롤러가 증발기 팬 출력을 내는데',
        hint: '메인 누전차단기 → 52UF 주접점 → 51UF 주회로 소자 순서로 R · S · T 세 상이 모터 U · V · W 에 이어져 있는지 보세요.',
        offWhy: '증발기 팬 마그네트(52UF)가 떨어져 있는데', offHint: '52UF 주접점이 모터 앞에 직렬로 들어 있는지, 세 상 모두 거치는지 보세요.' }
    }
  };

  function explain4(id, devices, baseExplain) {
    var texts = TEXTS4[id];
    return function (lid, want, v, mode) {
      if (!has(texts, lid)) return baseExplain(lid, want, v, mode);
      var t = texts[lid], name = nameOf(devices, lid);
      if (want) return t.cond + ' ' + name + '에 전기가 안 갑니다. ' + t.hint;
      return t.offWhy + ' ' + name + '에 전기가 갑니다. ' + t.offHint;
    };
  }

  // 열동 계전기 주회로 소자가 그 모터 앞에 있는지: 모든 출력을 켠 채 51 의 주회로 조각만 열면 모터가 꺼져야 한다(정본 15.7)
  function afterTests(id, devices, allLoads) {
    var cs = id === 'cs';
    var list = [
      { ol: 'C51', load: 'C', set: cs ? { SW1: true, COMP: true } : { COMP: true } },
      { ol: 'CF51', load: 'CF', set: cs ? { SW1: true, COMP: true, FHPC: true } : { COMP: true, HPC: true } },
      { ol: 'UF51', load: 'UF', set: cs ? { SW1: true, FAN: true } : { UFM: true } }
    ];
    var out = list.map(function (a) {
      var ex = {};
      ex[a.load] = false;
      return {
        set: a.set,
        faults: [{ dev: a.ol, mode: 'open', piece: 'm' }],
        expect: ex,
        noPhase: [a.load],
        message: nameOf(devices, a.load) + ' 앞에 ' + devices[a.ol].tag + ' 의 주회로 소자가 세 상 모두 들어 있는지 보세요.'
      };
    });
    // 메인 차단기를 내리면 3상 부하에 어느 상도 닿지 않아야 한다(차단기를 건너뛴 그림을 거른다).
    // 동신은 제어 회로도 메인 누전차단기 뒤에서 받으므로 전원등 · 컨트롤러도 꺼져야 한다.
    out.push({
      set: cs ? { SW1: true, COMP: true, FHPC: true, FAN: true, HEAT: true } : { COMP: true, HPC: true, UFM: true, DEF: true },
      faults: [{ dev: 'MB', mode: 'open' }],
      expect: cs ? {} : { WL: false, CTRL: false },
      isolate: cs ? undefined : allLoads,
      noPhase: ['C', 'DH', 'CF', 'UF'],
      message: cs
        ? '메인 차단기를 내려도 모터 · 히터에 전기가 닿습니다. R · S · T 세 상이 모두 메인 차단기를 거쳐 가는지 보세요.'
        : '메인 누전차단기를 내려도 전기가 남는 곳이 있습니다. R · S · T · N 이 모두 메인 누전차단기를 거쳐 가는지 보세요.'
    });
    return out;
  }

  // 제어 전원 차단기를 내리면 제어 부하가 어느 단자에도 닿지 않아야 한다(R · N 이 모두 차단기를 거쳐야 통과)
  function nfbItem(loads) {
    return {
      set: {}, faults: [{ dev: 'NFB', mode: 'open' }], isolate: loads,
      message: '제어 전원 차단기를 내려도 전기가 이어진 부하가 있습니다. 제어 전원 차단기는 R · N 을 같이 끊습니다. R · N 이 모두 차단기를 거쳐 가는지 보세요.'
    };
  }
  var PHASE3 = ['C', 'DH', 'CF', 'UF'];
  function ctrlLoads(id, list) {
    return list.filter(function (l) { return PHASE3.indexOf(l) === -1 && !(id === 'cs' && l === 'WL'); });
  }

  // 입력 id → 조작 단추 이름(switch · out 은 그 id, sensor 는 env:조건, trip 은 trip:id)
  function controlsOf(devices, inputs) {
    return inputs.map(function (id) {
      var d = devices[id];
      if (d.kind === 'sensor') return 'env:' + d.cond;
      if (d.kind === 'trip') return 'trip:' + id;
      return id;
    });
  }

  // ---------- 모범 그림 만들기 ----------
  function Board(devices) {
    var cells = {}, order = [], parts = [];
    var o = {
      line: function (x1, y1, x2, y2) {
        var q;
        if (x1 === x2) for (q = Math.min(y1, y2); q < Math.max(y1, y2); q++) o.cell(x1, q, x1, q + 1);
        else for (q = Math.min(x1, x2); q < Math.max(x1, x2); q++) o.cell(q, y1, q + 1, y1);
        return o;
      },
      cell: function (x1, y1, x2, y2) {
        var key = x1 + ',' + y1 + ',' + x2 + ',' + y2;
        if (!cells[key]) { cells[key] = true; order.push(key); }
      },
      part: function (s, x, y, d) { parts.push({ s: s, x: x, y: y, d: d || 'h' }); return o; },
      // 부품이 앉은 칸의 선은 부품이 대신한다
      out: function () {
        parts.forEach(function (p) {
          var n = 1, m;
          if (/^load3:/.test(p.s)) return;
          if (!/^load:/.test(p.s)) {
            m = splitC(p.s);
            if (m.k === 'm') n = 3;
            else if (m.k === 'a' && devices[m.dev] && devices[m.dev].kind === 'switch' && devices[m.dev].poles >= 2) n = devices[m.dev].poles;
          }
          for (var k = 0; k < n; k++) {
            cells[p.d === 'v' ? (p.x + k) + ',' + p.y + ',' + (p.x + k) + ',' + (p.y + 1) : p.x + ',' + (p.y + k) + ',' + (p.x + 1) + ',' + (p.y + k)] = false;
          }
        });
        return { v: 3, w: BOARD_W, h: BOARD_H, src: SRC4.slice(), terms: SRC4.map(function (name, i) { return { name: name, x: 0, y: i }; }), wires: order.filter(function (k) { return cells[k]; }), parts: parts, dots: [] };
      }
    };
    return o;
  }

  // 제어 회로(정본 18.3): 2극 차단기 NFB 를 (ox, oy) 에 놓고, 그 뒤로 제어 R 선(oy 줄)과 제어 N 선(맨 아래 줄)을 가로로 긋는다.
  // 사다리 줄 하나가 가지 하나로 두 선 사이를 세로로 내려가고 부하는 N 선 바로 위 같은 높이에 선다(ladderH).
  // NFB 의 N 극은 ox+1 에서 곧장 내려가 아래 N 선으로 간다. 제어 전원을 끌어오는 R · N 선은 model() 이 긋는다.
  function controlBlock(b, rungs, g, devices, shortWith) {
    var ox = g.ox, oy = g.oy;
    var L = seqNet().ladderH(rungs, { devices: devices, x0: ox + 2, yR: oy });
    var yN = L.yN;
    // 틀린 그림용: 두 선 끝을 접점 하나로 바로 잇는다
    var endR = shortWith ? L.nextBx : L.lastBx, endN = shortWith ? L.nextBx : L.lastLx;
    b.part('NFB:a', ox, oy, 'h');
    b.line(ox + 1, oy, endR, oy);
    b.line(ox + 1, oy + 1, ox + 1, yN);
    b.line(ox + 1, yN, endN, yN);
    L.lines.forEach(function (a) { b.line(a[0], a[1], a[2], a[3]); });
    L.parts.forEach(function (p) { b.part(p.s, p.x, p.y, p.d); });
    if (shortWith) {
      b.line(L.nextBx, oy, L.nextBx, yN - 1);
      b.part(shortWith, L.nextBx, yN - 1, 'v');
    }
  }

  // 주회로 가지 하나: 모선(R S T 줄 0 1 2)에서 내려와 마그네트 주접점 → 열동 주회로 소자 → 3상 부하
  function branch(b, br, opt) {
    var perm = opt.perm && br.load === 'C' ? opt.perm : [0, 1, 2];
    var k, y = 4;
    for (k = 0; k < 3; k++) {
      if (opt.noPhase && br.load === 'C' && k === opt.noPhase) continue;
      b.line(br.x + k, perm[k], br.x + k, y);
    }
    b.part(br.mag + ':m', br.x, y, 'v');
    var yb = y + 1;   // 부품은 두 줄(y, y+1)을 차지한다
    if (br.ol) {
      for (k = 0; k < 3; k++) b.line(br.x + k, yb, br.x + k, yb + 1);
      if (opt.no51 && br.load === opt.no51) for (k = 0; k < 3; k++) b.line(br.x + k, yb + 1, br.x + k, yb + 2);
      else b.part(br.ol + ':m', br.x, yb + 1, 'v');
      yb += 2;
    }
    y = yb + 1;
    for (k = 0; k < 3; k++) b.line(br.x + k, yb, br.x + k, y);
    b.part('load3:' + br.load, br.x, y, 'h');
  }

  // 한 단계까지의 모범 그림. stageLoads = 그 단계까지의 부하 id 목록, main = ④ 주회로까지 그릴지
  function model(id, wk, devices, stageLoads, main, opt) {
    opt = opt || {};
    var sp = MAIN[id], g = sp.geo;
    var b = Board(devices);
    var rungs = wk.layout.rungs.filter(function (rg) { return rg.loads.every(function (l) { return stageLoads.indexOf(l) >= 0; }); });
    controlBlock(b, rungs, g, devices, opt.shortWith || null);
    var last = BRANCHES[BRANCHES.length - 1].x;
    var endX = [last, last + 1, last + 2];
    var k;
    if (main) {
      if (id === 'cs') {
        // 단자 → (제어 전원 · 전원램프가 갈라짐) → 메인 차단기 3극 → 모선
        for (k = 0; k < 3; k++) { b.line(0, k, g.mbx, k); b.line(g.mbx + 1, k, endX[k], k); }
        b.part('MB:a', g.mbx, 0, 'h');
        b.line(0, 3, 15, 3);
        b.line(14, 0, 14, 4);
        b.part('load:WL', 14, 4, 'h');
        b.line(15, 3, 15, 4);
      } else {
        // 단자 → 메인 누전차단기 4극 → 모선 · N 선(제어 전원이 그 뒤에서 갈라짐)
        for (k = 0; k < 4; k++) b.line(0, k, g.mbx, k);
        b.part('MB:a', g.mbx, 0, 'h');
        for (k = 0; k < 3; k++) b.line(g.mbx + 1, k, endX[k], k);
        if (opt.nFrom !== 'S') b.line(g.mbx + 1, 3, g.cN, 3);
      }
      BRANCHES.forEach(function (br) { branch(b, br, opt); });
    } else {
      b.line(0, 0, g.cR, 0);
      b.line(0, 3, g.cN, 3);
    }
    // 제어 전원을 끌어오는 선: R 은 R 선에서, N 은 N 선(틀린 그림은 S 선)에서 곧장 아래로 내려 차단기 두 극에 닿는다. N 이 R 보다 왼쪽이라 서로 안 겹친다.
    b.line(g.cR, 0, g.cR, g.oy);
    b.line(g.cR, g.oy, g.ox, g.oy);
    b.line(g.cN, opt.nFrom === 'S' ? 1 : 3, g.cN, g.oy + 1);
    b.line(g.cN, g.oy + 1, g.ox, g.oy + 1);
    return b.out();
  }

  function walkin(id) {
    var wk = null;
    seqData().walkin.forEach(function (w) { if (w.id === id) wk = w; });
    if (!wk || !has(MAIN, id)) return null;
    var sp = MAIN[id];
    var devices = drawDevices(id, wk);
    var env = clone(wk.env), envLabels = clone(wk.envLabels);
    var base = wk.stages[2];

    var contacts = [], loads = [], inputs = [];
    var stages = [];
    var stageLoadList = [];
    wk.stages.forEach(function (st, si) {
      contacts = contacts.concat(st.contacts);
      loads = loads.concat(st.loads);
      inputs = inputs.concat(st.inputs);
      var rules = st.rules.slice();
      if (si === 0) {
        rules[0] = id === 'cs'
          ? '제어 전원 차단기(NFB)는 2극 차단기입니다. 단자 R · N 을 같이 끊습니다. 컨트롤러(TIC1)와 압축기 EOCR 전원(51C)은 차단기만 거쳐 전원을 받습니다. 그 앞에는 접점을 넣지 않습니다.'
          : '제어 전원 차단기(NFB)는 2극 차단기입니다. 단자 R · N 을 같이 끊습니다. 전원램프 · 모터 과열 방지기 · 컨트롤러는 차단기만 거쳐 전원을 받습니다. 그 앞에는 접점을 넣지 않습니다.';
        rules[rules.length - 1] = '부하와 코일은 판에 하나씩뿐입니다. 접점은 같은 것을 여러 번 쓸 수 있고, 선을 갈라 한 접점 뒤에 부하 여러 개를 이어도 됩니다.';
      }
      stageLoadList.push(loads.slice());
      stages.push({
        title: st.title, goal: st.goal, rules: rules, learn: st.learn, terms: ['R', 'N'],   // ①~③ 제어 회로는 R · N 만 쓴다(전원 넣기 · 채점 전에 놓을 단자)
        pieces: pieces(devices, contacts, loads), controls: controlsOf(devices, inputs),
        task: { devices: devices, env: env, envLabels: envLabels, inputs: inputs.slice(), loads: loads.slice(), expect: st.expect, explain: st.explain, mode: 'draw', after: [nfbItem(ctrlLoads(id, loads))] }
      });
    });

    // ④ 주회로
    var contacts4 = contacts.concat(['MB:a', 'C52:m', 'C51:m', 'H52:m', 'CF52:m', 'CF51:m', 'UF52:m', 'UF51:m']);
    var loads4 = loads.concat(['C', 'DH', 'CF', 'UF']);
    if (sp.wl) loads4.push('WL');
    function expect4(v) {
      var e = base.expect(v);
      var r = merge(e, { C: e.C52, DH: e.H52, CF: e.CF52, UF: e.UF52 });
      if (sp.wl) r.WL = true;
      return r;
    }
    var cs = id === 'cs';
    stages.push({
      title: '주회로', terms: SRC4.slice(),
      goal: cs
        ? '전원 단자에서 380V 주회로를 이어, 마그네트가 붙으면 압축기 모터 · 제상 히터 · 응축기 팬 모터 · 쿨러 팬 모터에 세 상이 모두 닿게 하세요. 모터는 정회전이어야 합니다. 전원램프는 메인 차단기 앞에서 R 과 N 에 바로 이어 늘 켜져 있어야 합니다.'
        : '전원 단자에서 메인 누전차단기를 거쳐 380V 주회로를 이어, 마그네트가 붙으면 압축기 모터 · 제상 히터 · 응축기 팬 모터 · 증발기 팬 모터에 세 상이 모두 닿게 하세요. 모터는 정회전이어야 합니다.',
      rules: (cs ? [
        '메인 차단기(NFB 3극)는 전원 단자 R · S · T 바로 뒤에 넣습니다. 제어 전원 차단기(2극)는 단자 쪽에서 따로 갈라지므로 메인 차단기를 거치지 않습니다.'
      ] : [
        '메인 누전차단기(ELB 4극)는 전원 단자 R · S · T · N 바로 뒤에 넣습니다. 제어 전원 차단기(2극)는 메인 누전차단기 뒤에서 갈라집니다.'
      ]).concat([
        '압축기 모터(C) · 제상 히터(DH) · 응축기 팬 모터(CF) · ' + (cs ? '쿨러' : '증발기') + ' 팬 모터(UF)는 저마다 마그네트 주접점(3극)을 거칩니다. 주접점은 코일이 붙으면 닫힙니다.',
        '모터 앞에는 열동 계전기의 주회로 소자(3극)도 넣습니다(압축기 51C · 응축기 팬 51CF · ' + (cs ? '쿨러' : '증발기') + ' 팬 51UF). 제상 히터에는 넣지 않습니다. 주회로 소자는 걸려도 늘 통하고, 걸리면 제어 회로의 보조 접점만 바뀝니다.',
        'R · S · T 가 모터의 U · V · W 에 차례로 오게 이으세요. 두 상이 바뀌면 거꾸로 돕니다.'
      ]).concat(cs ? ['전원램프(WL)는 전원 단자 R · N 에 바로(메인 차단기 앞) 이어 늘 켜져 있게 합니다.'] : []),
      learn: cs
        ? '모터 앞에는 마그네트 주접점과 열동 계전기(EOCR) 주회로 소자가 직렬로 들어 있습니다. 코일이 붙어야 주접점이 닫히고, 과전류가 걸리면 51C 의 보조 접점이 제어 회로를 끊어 마그네트가 떨어집니다.'
        : '모터 앞에는 마그네트 주접점과 열동 계전기 주회로 소자가 직렬로 들어 있습니다. 코일이 붙어야 주접점이 닫힙니다. 열동 계전기가 걸리면 컨트롤러 이상 입력이 끊기고, 멈출지는 컨트롤러가 정합니다.',
      pieces: pieces(devices, contacts4, loads4),
      controls: controlsOf(devices, inputs),
      task: {
        devices: devices, env: env, envLabels: envLabels, inputs: inputs.slice(), loads: loads4.slice(),
        expect: expect4, explain: explain4(id, devices, base.explain), mode: 'draw', after: afterTests(id, devices, loads4.slice()).concat([nfbItem(ctrlLoads(id, loads4))])
      }
    });

    var models = [
      model(id, wk, devices, stageLoadList[0], false),
      model(id, wk, devices, stageLoadList[1], false),
      model(id, wk, devices, stageLoadList[2], false),
      model(id, wk, devices, loads4, true)
    ];

    // 켜 보기 읽는 순서 · 도면과 견주기: 빈칸 넣기 것에 ④ 주회로 줄을 더한다
    var read = wk.read.slice();
    read.push(cs
      ? '주회로는 메인 차단기(3극)를 지나 R · S · T 가 마그네트 주접점(52C · 52H · 52CF · 52UF)과 열동 계전기 주회로 소자(51C · 51CF · 51UF)를 거쳐 압축기 모터 · 제상 히터 · 응축기 팬 모터 · 쿨러 팬 모터로 갑니다. 마그네트가 붙어야 주접점이 닫힙니다.'
      : '주회로는 메인 누전차단기(4극)를 지나 R · S · T 가 마그네트 주접점(52C · 52H · 52CF · 52UF)과 열동 계전기 주회로 소자(51C · 51CF · 51UF)를 거쳐 압축기 모터 · 제상 히터 · 응축기 팬 모터 · 증발기 팬 모터로 갑니다. 마그네트가 붙어야 주접점이 닫힙니다.');
    if (cs) read.push('전원램프(WL)는 메인 차단기 앞에서 전원 단자 R · N 에 바로 이어져 늘 켜져 있습니다.');

    var diff = [];
    var srcLine = null;
    wk.diff.forEach(function (t, i) {
      if (t.indexOf('원본 도면 파일') === 0) { srcLine = t; return; }
      if (t.indexOf('주회로(') === 0) return;
      if (i === 0) {
        diff.push('도면처럼 한 접점 뒤에서 선을 갈라 여러 부하를 이을 수 있습니다. 선 번호와 단자대 번호는 붙이지 않습니다.');
        return;
      }
      diff.push(t);
    });
    diff.push('열동 계전기 · 과전류 계전기는 「과부하 걸기」 단추로 떨어뜨립니다. 주회로 소자는 걸려도 늘 통하고, 걸리면 제어 회로의 보조 접점만 바뀝니다(실물과 같습니다).');
    diff.push(cs
      ? '제어 전원 차단기 NFB 는 2P 15A 로 R · N 을 같이 끊습니다(도면 R101 · N100). R · N 이 모두 차단기를 거쳐야 통과합니다.'
      : '제어 전원 ELB 는 2P 15A(CONTROL POWER)로 R · N 을 같이 끊습니다. R · N 이 모두 차단기를 거쳐야 통과합니다.');
    diff.push(cs
      ? '주회로: 전원 단자 → 메인 차단기 NFB 3P(1구) → 52C 주접점 → 51C 주회로 소자 → 압축기 모터 C · 52H 주접점 → 제상 히터 DH · 52CF 주접점 → 51CF → 응축기 팬 모터 CF · 52UF 주접점 → 51UF → 쿨러 팬 모터 UF. 제어 전원 NFB 2P 는 전원 단자 쪽에서 따로 갈라집니다. 전원램프 WL 은 전원 단자 R · N 에 바로(차단기 앞) 이어집니다.'
      : '주회로: 전원 단자 → ELB 4P → 52C → 51C → 압축기 모터 C · 52H → 제상 히터 DH · 52CF → 51CF → 응축기 팬 모터 CF · 52UF → 51UF → 증발기 팬 모터 UF. 제어 ELB 2P 는 ELB 4P 뒤에서 갈라집니다.');
    diff.push(cs
      ? '넣지 않은 것: 고내등 · 자기 발열 선(LAMP · SELF HEAT / HEATING CABLE)용 차단기, 2구.'
      : '넣지 않은 것: 고내등 · 자기 발열 선(LAMP · SELF HEAT / HEATING CABLE)용 차단기.');
    diff.push('램프 색: ' + (cs ? '전원램프(WL)는 도면에 색이 적혀 있지 않아 흰색으로 그립니다.' : '전원램프(WL)는 도면에 색이 적혀 있지 않아 흰색으로 그립니다.'));
    if (srcLine) diff.push(srcLine);

    return {
      id: wk.id, title: wk.title, variant: wk.variant, verified: wk.verified, draftNote: wk.draftNote, source: wk.source,
      src: SRC4.slice(), w: BOARD_W, h: BOARD_H, devices: devices, env: env, envLabels: envLabels,
      stages: stages, models: models, model: models[3], read: read, diff: diff
    };
  }

  var BTSeqDrawData = {
    pieces: pieces, basic: basic, equip: equip, walkin: walkin,
    // 시험용: 틀린 그림을 만든다(opt: perm · noPhase · no51 · nFrom · shortWith). 학습자 화면은 쓰지 않는다.
    _model: function (id, opt) {
      var wk = null;
      seqData().walkin.forEach(function (w) { if (w.id === id) wk = w; });
      var devices = drawDevices(id, wk);
      var loads = [];
      wk.stages.forEach(function (st) { loads = loads.concat(st.loads); });
      loads = loads.concat(['C', 'DH', 'CF', 'UF']);
      if (MAIN[id].wl) loads.push('WL');
      return model(id, wk, devices, loads, true, opt);
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BTSeqDrawData; else window.BTSeqDrawData = BTSeqDrawData;
})();
