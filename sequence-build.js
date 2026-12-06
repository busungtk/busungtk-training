/* 시퀀스 회로 실습 — 자유 판(부품을 놓아 회로를 만드는 판) · 설비 직접 만들기 · 회로 빌더.
   화면 없이 도는 순수 함수는 BTSeqBuild.ops (node 시험 대상). 화면은 window.BTSeqUI(sequence-ui.js)의 그리기·켜 보기를 쓴다.
   파일을 읽는 순간에는 window·document 를 만지지 않는다. BTSeq·BTSeqUI 는 함수가 불릴 때 window 에서 읽는다.
   설계 정본: docs/sequence-circuit-spec.md 9~11절 */
var BTSeqBuild = (function () {
  'use strict';

  var DEFAULT_LIMITS = { feed: 3, rungs: 8, slots: 6, loads: 4 };
  var MAX_SAME = 4, MAX_PARTS = 24, MAX_SAVES = 20, NAME_MAX = 30;
  var DELAYS = [1, 3, 5, 10];
  var WORK_KEY = 'bt-seq-builder-v1';
  var SAVES_KEY = 'bt-seq-builder-saves-v1';
  var EQUIP_UNIT = 'seq:equip';
  var UNSTABLE_TEXT = '릴레이가 붙었다 떨어졌다를 되풀이합니다.';

  var MSG = {
    needPick: '부품 상자에서 넣을 부품을 먼저 고르세요.',
    loadOnly: '부하 자리에는 램프 · 히터 · 모터 · 코일을 넣습니다.',
    contactOnly: '칸에는 접점을 넣습니다. 램프 · 히터 · 모터 · 코일은 줄 끝의 부하 자리에 넣으세요.',
    slots: '한 줄에 칸은 6개까지입니다.',
    rungs: '줄은 8개까지입니다.',
    loads: '한 줄에 부하는 4개까지입니다.',
    feed: '전원선에는 접점이 3개까지입니다.',
    noLoadRung: '부하가 없는 줄이 있습니다. 그 줄은 아무 일도 하지 않습니다.',
    sameKind: '같은 부품은 4개까지입니다.',
    totalParts: '부품은 모두 24개까지입니다.',
    needName: '회로 이름을 적어 주세요.',
    noParts: '저장할 회로가 없습니다.',
    saveFull: '저장은 20개까지입니다. 안 쓰는 회로를 지운 뒤 저장하세요.'
  };

  function U() { return window.BTSeqUI; }
  function E() { return window.BTSeq; }

  // ───────── 작은 도구 ─────────
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function isStr(x) { return typeof x === 'string'; }
  function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function parseC(c) {
    if (!isStr(c)) return null;
    var i = c.lastIndexOf(':');
    return { dev: c.slice(0, i), k: c.slice(i + 1) };
  }
  function devOf(c) { var p = parseC(c); return p ? p.dev : null; }
  function emptyBoard() { return { feed: [], rungs: [] }; }
  function copyBoard(board) {
    var b = board || {};
    return {
      feed: (b.feed || []).slice(),
      rungs: (b.rungs || []).map(function (r) {
        return {
          slots: (r.slots || []).map(function (s) { return { c: s.c || null, p: s.p || null }; }),
          loads: (r.loads || []).slice()
        };
      })
    };
  }
  // 빈 칸·빈 줄을 정리한다: 나란히 접점만 남은 칸은 올리고, 칸도 부하도 없는 줄은 뺀다
  function tidy(b) {
    b.feed = b.feed.filter(function (c) { return !!c; });
    b.rungs.forEach(function (r) {
      var out = [];
      r.slots.forEach(function (s) {
        var c = s.c || null, p = s.p || null;
        if (!c && p) { c = p; p = null; }
        if (c) out.push({ c: c, p: p });
      });
      r.slots = out;
    });
    b.rungs = b.rungs.filter(function (r) { return r.slots.length || r.loads.length; });
    return b;
  }
  function overLimit(b, lim) {
    if (b.feed.length > lim.feed) return MSG.feed;
    if (b.rungs.length > lim.rungs) return MSG.rungs;
    for (var i = 0; i < b.rungs.length; i++) {
      if (b.rungs[i].slots.length > lim.slots) return MSG.slots;
      if (b.rungs[i].loads.length > lim.loads) return MSG.loads;
    }
    return '';
  }
  // 저장해 둔 판의 모양만 걸러 낸다(글자가 아닌 칸, 배열이 아닌 줄 등). 부품·종류는 cleanBoard 가 본다
  function sanitizeShape(rb) {
    var out = emptyBoard();
    if (!isObj(rb)) return out;
    if (Array.isArray(rb.feed)) out.feed = rb.feed.filter(isStr);
    if (Array.isArray(rb.rungs)) {
      rb.rungs.forEach(function (r) {
        if (!isObj(r)) return;
        var slots = [];
        (Array.isArray(r.slots) ? r.slots : []).forEach(function (s) {
          if (!isObj(s)) return;
          slots.push({ c: isStr(s.c) ? s.c : null, p: isStr(s.p) ? s.p : null });
        });
        out.rungs.push({ slots: slots, loads: (Array.isArray(r.loads) ? r.loads : []).filter(isStr) });
      });
    }
    return out;
  }

  // ───────── 부품 꺼내기 16가지 (11절 표) ─────────
  var PART_TYPES = [
    { type: 'elb', group: '전원 · 조작', button: '누전차단기', kind: 'switch', prefix: 'ELB', sym: 'breaker', def: true, pair: true,
      label: function (n) { return '누전차단기 ' + n; } },
    { type: 'sw', group: '전원 · 조작', button: '스위치', kind: 'switch', prefix: 'SW', sym: 'switch',
      label: function (n) { return '스위치 ' + n; } },
    { type: 'pb', group: '전원 · 조작', button: '누름 버튼', kind: 'push', prefix: 'PB', sym: 'push',
      label: function (n) { return '누름 버튼 ' + n; } },
    { type: 'tc', group: '감지 · 보호', button: '온도조절기', kind: 'sensor', prefix: 'TC', sym: 'sensor', env: false, envText: '설정 온도에 도달',
      a: '설정 온도에 닿으면 닫힘', b: '설정 온도 아래면 닫힘', label: function (n) { return '온도조절기 ' + n; } },
    { type: 'fs', group: '감지 · 보호', button: '플로트 스위치', kind: 'sensor', prefix: 'FS', sym: 'sensor', env: true, envText: '물 있음',
      a: '물이 있으면 닫힘', b: '물이 없으면 닫힘', label: function (n) { return '플로트 스위치 ' + n; } },
    { type: 'ds', group: '감지 · 보호', button: '도어 스위치', kind: 'sensor', prefix: 'DS', sym: 'sensor', env: false, envText: '문 열림',
      a: '문이 열리면 닫힘', b: '문이 닫혀 있으면 닫힘', label: function (n) { return '도어 스위치 ' + n; } },
    { type: 'ps', group: '감지 · 보호', button: '고저압 스위치', kind: 'sensor', prefix: 'PS', sym: 'sensor', env: false, envText: '압력 이상',
      a: '압력이 벗어나면 닫힘', b: '압력이 정상이면 닫힘', label: function (n) { return '고저압 스위치 ' + n; } },
    { type: 'ol', group: '감지 · 보호', button: '과전류 계전기', kind: 'trip', prefix: 'OL', sym: 'sensor',
      a: '과부하가 걸리면 닫힘', b: '정상이면 닫힘', label: function (n) { return '과전류 계전기 ' + n; } },
    { type: 'fu', group: '감지 · 보호', button: '과열퓨즈', kind: 'fuse', prefix: 'FU', sym: 'fuse', onlyA: true,
      label: function (n) { return '과열퓨즈 ' + n; } },
    { type: 'r', group: '릴레이', button: '릴레이', kind: 'relay', prefix: 'R', sym: 'coil', coil: true,
      label: function (n) { return '릴레이 R' + n; } },
    { type: 'mc', group: '릴레이', button: '마그네트', kind: 'relay', prefix: 'MC', sym: 'coil', coil: true,
      label: function (n) { return '마그네트 MC' + n; } },
    { type: 't', group: '릴레이', button: '타이머', kind: 'timer', prefix: 'T', sym: 'timer', coil: true,
      a: '시간이 지나면 닫힘', b: '시간이 지나면 열림', label: function (n, d) { return '타이머 T' + n + ' (' + d + '초)'; } },
    { type: 'gl', group: '부하', button: '녹색 램프', kind: 'lamp', color: 'green', prefix: 'GL', sym: 'lamp', load: true,
      label: function (n) { return '녹색 램프 ' + n; } },
    { type: 'rl', group: '부하', button: '적색 램프', kind: 'lamp', color: 'red', prefix: 'RL', sym: 'lamp', load: true,
      label: function (n) { return '적색 램프 ' + n; } },
    { type: 'h', group: '부하', button: '히터', kind: 'heater', prefix: 'H', sym: 'heater', load: true,
      label: function (n) { return '히터 ' + n; } },
    { type: 'm', group: '부하', button: '모터', kind: 'motor', prefix: 'M', sym: 'motor', load: true,
      label: function (n) { return '모터 ' + n; } }
  ];
  var TYPE_BY = Object.create(null);   // 저장값의 type 이 constructor 같은 이름이어도 걸리지 않게
  PART_TYPES.forEach(function (t) { TYPE_BY[t.type] = t; });

  function numOf(p, t) { return parseInt(String(p.id).slice(t.prefix.length), 10) || 0; }
  function delayOf(p) { return DELAYS.indexOf(p.delay) >= 0 ? p.delay : 3; }
  function partLabel(p) {
    var t = TYPE_BY[p.type];
    return t ? t.label(numOf(p, t), delayOf(p)) : String(p.id);
  }

  // ───────── 판 고치기 (순수 함수) ─────────
  function press(board, target, sel, opts) {
    opts = opts || {};
    var lim = opts.limits || DEFAULT_LIMITS;
    var devices = opts.devices || {};
    var b = copyBoard(board);
    function fail(msg) { return { board: board, msg: msg || '', moved: false }; }
    var selLoad = (isStr(sel) && sel.indexOf('load:') === 0) ? sel.slice(5) : null;
    var selContact = (isStr(sel) && selLoad === null) ? sel : null;
    var MARK = {};   // 지금 넣는 자리를 가리키는 표(다른 곳의 같은 부품을 지울 때 이 자리는 남긴다)

    function finish(moved, msg) {
      tidy(b);
      var over = overLimit(b, lim);
      if (over) return fail(over);
      return { board: b, msg: msg || '', moved: !!moved };
    }
    // once: 이 부품의 접점이 표 말고 다른 곳에 있으면 거기서 뺀다. 센 개수를 돌려준다
    function removeOthers(dev) {
      var n = 0;
      b.feed = b.feed.filter(function (c) {
        if (c !== MARK && devOf(c) === dev) { n++; return false; }
        return true;
      });
      b.rungs.forEach(function (r) {
        r.slots.forEach(function (s) {
          if (s.c !== MARK && devOf(s.c) === dev) { s.c = null; n++; }
          if (s.p !== MARK && devOf(s.p) === dev) { s.p = null; n++; }
        });
      });
      return n;
    }
    function fillMark(value) {
      b.feed = b.feed.map(function (c) { return c === MARK ? value : c; });
      b.rungs.forEach(function (r) {
        r.slots.forEach(function (s) {
          if (s.c === MARK) s.c = value;
          if (s.p === MARK) s.p = value;
        });
      });
    }
    function placeContact() {
      var moved = false, msg = '';
      if (opts.once) {
        var dev = devOf(selContact);
        if (removeOthers(dev) > 0) {
          moved = true;
          msg = '「' + ((devices[dev] && devices[dev].label) || dev) + '」는 하나뿐인 부품이라 자리를 옮겼습니다.';
        }
      }
      fillMark(selContact);
      return finish(moved, msg);
    }

    if (target.kind === 'feed') {
      var fi = target.i;
      if (fi < 0 || fi > b.feed.length) return fail('');
      if (selLoad !== null) return fail(MSG.contactOnly);
      if (selContact === null) {
        if (fi >= b.feed.length) return fail(MSG.needPick);
        b.feed.splice(fi, 1);
        return finish(false, '');
      }
      if (b.feed[fi] === selContact) return fail('');
      if (fi === b.feed.length) b.feed.push(MARK); else b.feed[fi] = MARK;
      return placeContact();
    }

    if (target.kind === 'slot') {
      var ri = target.ri, si = target.si, which = target.which === 'p' ? 'p' : 'c';
      if (ri < 0 || ri > b.rungs.length) return fail('');
      if (ri === b.rungs.length) b.rungs.push({ slots: [], loads: [] });
      var rg = b.rungs[ri];
      if (si < 0 || si > rg.slots.length) return fail('');
      if (si === rg.slots.length) rg.slots.push({ c: null, p: null });
      var sl = rg.slots[si];
      if (selLoad !== null) return fail(MSG.contactOnly);
      if (selContact === null) {
        if (!sl[which]) return fail(MSG.needPick);
        sl[which] = null;
        return finish(false, '');
      }
      if (sl[which] === selContact) return fail('');
      sl[which] = MARK;
      return placeContact();
    }

    if (target.kind === 'load') {
      var lri = target.ri, lj = target.j;
      if (lri < 0 || lri > b.rungs.length) return fail('');
      if (lri === b.rungs.length) b.rungs.push({ slots: [], loads: [] });
      var lr = b.rungs[lri];
      if (lj < -1 || lj >= lr.loads.length) return fail('');
      if (selContact !== null) return fail(MSG.loadOnly);
      if (selLoad === null) {
        if (lj < 0) return fail(MSG.needPick);
        lr.loads.splice(lj, 1);
        return finish(false, '');
      }
      if (lj >= 0 && lr.loads[lj] === selLoad) return fail('');
      if (lj >= 0) lr.loads[lj] = MARK; else lr.loads.push(MARK);
      var moved = false;
      b.rungs.forEach(function (r) {
        r.loads = r.loads.filter(function (x) {
          if (x === selLoad) { moved = true; return false; }
          return true;
        });
      });
      lr.loads = lr.loads.map(function (x) { return x === MARK ? selLoad : x; });
      return finish(moved, '');
    }
    return fail('');
  }

  // 그리기용 판: 고치는 동안 빈 자리를 덧붙인다(저장하지 않는다). 한도에 닿은 곳에는 붙이지 않는다
  function display(board, limits) {
    var lim = limits || DEFAULT_LIMITS;
    var d = copyBoard(board);
    if (d.feed.length < lim.feed) d.feed.push(null);
    d.rungs.forEach(function (r) { if (r.slots.length < lim.slots) r.slots.push({ c: null, p: null }); });
    if (d.rungs.length < lim.rungs) d.rungs.push({ slots: [{ c: null, p: null }], loads: [] });
    return d;
  }

  function hints(board, devices) {
    var out = [];
    var b = board || {};
    var rungs = b.rungs || [];
    devices = devices || {};
    if (rungs.some(function (r) { return !r.loads || !r.loads.length; })) out.push(MSG.noLoadRung);
    var inLoads = {}, used = {};
    rungs.forEach(function (r) {
      (r.loads || []).forEach(function (id) { inLoads[id] = true; });
      (r.slots || []).forEach(function (s) {
        if (s.c) used[devOf(s.c)] = true;
        if (s.p) used[devOf(s.p)] = true;
      });
    });
    (b.feed || []).forEach(function (c) { if (c) used[devOf(c)] = true; });
    var names = [];
    Object.keys(devices).forEach(function (id) {
      var d = devices[id];
      if ((d.kind === 'relay' || d.kind === 'timer') && used[id] && !inLoads[id]) names.push(d.label || id);
    });
    if (names.length) out.push('코일을 판에 넣지 않은 부품이 있습니다: ' + names.join(', ') + '. 코일이 없으면 접점이 움직이지 않습니다.');
    return out;
  }

  // 설비 직접 만들기: 되살린 판에서 contacts·loads 에 없는 것을 버린다
  function restrictBoard(board, contacts, loads) {
    var b = copyBoard(board);
    var okC = function (c) { return !!c && contacts.indexOf(c) >= 0; };
    b.feed = b.feed.filter(okC);
    b.rungs.forEach(function (r) {
      r.slots.forEach(function (s) { if (!okC(s.c)) s.c = null; if (!okC(s.p)) s.p = null; });
      r.loads = r.loads.filter(function (id) { return loads.indexOf(id) >= 0; });
    });
    return tidy(b);
  }

  // ───────── 부품 (내 부품) ─────────
  function addPart(parts, type) {
    var t = TYPE_BY[type];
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

  function removePart(parts, board, id) {
    var b = copyBoard(board);
    b.feed = b.feed.filter(function (c) { return devOf(c) !== id; });
    b.rungs.forEach(function (r) {
      r.slots.forEach(function (s) {
        if (devOf(s.c) === id) s.c = null;
        if (devOf(s.p) === id) s.p = null;
      });
      r.loads = r.loads.filter(function (x) { return x !== id; });
    });
    tidy(b);
    return { parts: parts.filter(function (p) { return p.id !== id; }), board: b };
  }

  // 표(PART_TYPES)에서 다시 만든다 — 저장된 글자를 믿지 않는다
  function devicesOf(parts) {
    var devices = {}, env = {}, envLabels = {};
    parts.forEach(function (p) {
      var t = TYPE_BY[p.type];
      if (!t) return;
      var id = p.id, label = partLabel(p);
      var d = { kind: t.kind, label: label };
      if (t.def) d['default'] = true;
      if (t.pair) d.pair = true;
      if (t.kind === 'sensor') {
        d.cond = id;
        d.contactLabel = { a: t.a, b: t.b };
        env[id] = t.env;
        envLabels[id] = label + ' · ' + t.envText;
      }
      if (t.kind === 'trip') d.contactLabel = { a: t.a, b: t.b };
      if (t.kind === 'timer') { d.delay = delayOf(p); d.contactLabel = { a: t.a, b: t.b }; }
      if (t.kind === 'lamp') d.color = t.color;
      devices[id] = d;
    });
    return { devices: devices, env: env, envLabels: envLabels };
  }

  // 판에 놓인 부품만, 「내 부품」 순서로 조작 단추를 만든다
  function controlsOf(parts, board) {
    var used = {};
    var b = board || {};
    (b.feed || []).forEach(function (c) { if (c) used[devOf(c)] = true; });
    (b.rungs || []).forEach(function (r) {
      (r.slots || []).forEach(function (s) {
        if (s.c) used[devOf(s.c)] = true;
        if (s.p) used[devOf(s.p)] = true;
      });
      (r.loads || []).forEach(function (id) { used[id] = true; });
    });
    var out = [];
    parts.forEach(function (p) {
      var t = TYPE_BY[p.type];
      if (!t || !used[p.id]) return;
      if (t.kind === 'switch' || t.kind === 'push') out.push(p.id);
      else if (t.kind === 'sensor') out.push('env:' + p.id);
      else if (t.kind === 'trip') out.push('trip:' + p.id);
      else if (t.kind === 'fuse') out.push('fuse:' + p.id);
    });
    return out;
  }

  // 부품 하나의 조각(고를 수 있는 것): { sel, sym, text, sub }
  function piecesOf(part) {
    var t = TYPE_BY[part.type];
    var out = [];
    if (!t) return out;
    var id = part.id;
    if (t.load) return [{ sel: 'load:' + id, sym: t.sym, text: '부하', sub: '' }];
    if (t.coil) out.push({ sel: 'load:' + id, sym: 'coil', text: '코일', sub: '' });
    out.push({ sel: id + ':a', sym: 'contact-a', text: t.onlyA ? '접점' : 'a접점', sub: t.a || '' });
    if (!t.onlyA) out.push({ sel: id + ':b', sym: 'contact-b', text: 'b접점', sub: t.b || '' });
    return out;
  }

  // ───────── 저장한 작업·저장 목록 ─────────
  function restoreWork(raw) {
    var parts = [], board = emptyBoard();
    if (!isObj(raw)) return { parts: parts, board: board };
    var seen = {}, perType = {};
    (Array.isArray(raw.parts) ? raw.parts : []).forEach(function (p) {
      if (!isObj(p) || !isStr(p.id)) return;
      var t = TYPE_BY[p.type];
      if (!t) return;
      if (p.id.indexOf(t.prefix) !== 0 || !/^[1-4]$/.test(p.id.slice(t.prefix.length))) return;
      if (seen[p.id] || (perType[p.type] || 0) >= MAX_SAME || parts.length >= MAX_PARTS) return;
      seen[p.id] = true;
      perType[p.type] = (perType[p.type] || 0) + 1;
      var item = { id: p.id, type: p.type };
      if (t.kind === 'timer') item.delay = delayOf(p);
      parts.push(item);
    });
    board = E().cleanBoard(sanitizeShape(raw.board), devicesOf(parts).devices);
    return { parts: parts, board: board };
  }

  function cleanSaves(raw) {
    var out = [], seen = Object.create(null);
    if (!Array.isArray(raw)) return out;
    raw.forEach(function (e) {
      if (out.length >= MAX_SAVES || !isObj(e) || !isStr(e.name)) return;
      var name = e.name.trim().slice(0, NAME_MAX);
      if (!name || seen[name]) return;
      seen[name] = true;
      out.push({
        name: name,
        at: isStr(e.at) ? e.at : '',
        parts: Array.isArray(e.parts) ? e.parts : [],
        board: isObj(e.board) ? e.board : {}
      });
    });
    return out;
  }

  // 같은 이름이 있으면 덮어쓴 결과를 돌려주되 needConfirm: true — 부르는 쪽이 물어본 뒤 받아들인다
  function saveInto(list, name, parts, board, nowIso) {
    var nm = String(name == null ? '' : name).trim().slice(0, NAME_MAX);
    if (!nm) return { list: list, msg: MSG.needName, needConfirm: false };
    if (!parts || !parts.length) return { list: list, msg: MSG.noParts, needConfirm: false };
    var exists = list.some(function (e) { return e.name === nm; });
    if (!exists && list.length >= MAX_SAVES) return { list: list, msg: MSG.saveFull, needConfirm: false };
    var entry = { name: nm, at: nowIso, parts: clone(parts), board: clone(board || emptyBoard()) };
    var next = [entry].concat(list.filter(function (e) { return e.name !== nm; }));
    return { list: next, msg: '「' + nm + '」 회로를 저장했습니다.', needConfirm: exists };
  }

  function removeSave(list, name) {
    return list.filter(function (e) { return e.name !== name; });
  }

  var ops = {
    display: display, press: press, hints: hints, restrictBoard: restrictBoard,
    partTypes: PART_TYPES, addPart: addPart, removePart: removePart, devicesOf: devicesOf,
    controlsOf: controlsOf, piecesOf: piecesOf, partLabel: partLabel,
    restoreWork: restoreWork, saveInto: saveInto, removeSave: removeSave, cleanSaves: cleanSaves
  };

  // ───────── 화면 도구 ─────────
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function lsJson(k) { try { return JSON.parse(lsGet(k) || 'null'); } catch (e) { return null; } }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtAt(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  // 단추를 다시 만들 때, 초점이 그 안에 있었으면 같은 순번으로 되돌린다(키보드 사용)
  function focusIndex(box) {
    var a = document.activeElement;
    return (a && box.contains(a)) ? Array.prototype.indexOf.call(box.querySelectorAll('button, select'), a) : -1;
  }
  function refocus(box, i) {
    if (i < 0) return;
    var b = box.querySelectorAll('button, select')[i];
    if (b && !b.disabled) { try { b.focus(); } catch (e) {} }
  }
  // 조각 단추 줄
  function pieceButtons(parent, pieces, label, selNow, disabled, onPick, onBoard) {
    var u = U(), h = u.h;
    pieces.forEach(function (pc) {
      var b = h('button', 'sq-piece', parent);
      b.type = 'button';
      b.appendChild(u.partSym(pc.sym));
      h('span', null, b, pc.text);
      if (pc.sub) h('span', 'sq-pl', b, pc.sub);
      var placed = !!(onBoard && onBoard(pc));
      var ob = h('span', 'sq-onboard', b, '판에 있음');
      if (!placed) { ob.style.visibility = 'hidden'; ob.setAttribute('aria-hidden', 'true'); }
      b.setAttribute('aria-pressed', selNow === pc.sel ? 'true' : 'false');
      b.setAttribute('aria-label', label + ' ' + pc.text + (pc.sub ? ' ' + pc.sub : '') + (placed ? ' (판에 있음)' : '') + ' 고르기');
      b.disabled = !!disabled;
      b.addEventListener('click', function () { onPick(pc.sel); });
    });
  }
  function onBoardCheck(board) {
    var seen = {};
    (board.feed || []).forEach(function (c) { if (c) seen[c] = true; });
    (board.rungs || []).forEach(function (r) {
      (r.slots || []).forEach(function (s) { if (s.c) seen[s.c] = true; if (s.p) seen[s.p] = true; });
      (r.loads || []).forEach(function (id) { seen['load:' + id] = true; });
    });
    return function (pc) { return !!seen[pc.sel]; };
  }

  // ───────── 자유 판 ─────────
  // cfg: { host, devices, env, envLabels, controls(배열 또는 판을 받는 함수), limits, once, checks, board,
  //        onUpdate(self)  — 판·고른 조각·상태가 바뀔 때, onGrade(result, self) — 「채점」을 누를 때(checks 가 있을 때만 단추가 나온다) }
  function FreeBoard(cfg) {
    var u = U(), h = u.h, el = u.el;
    var self = {};
    var limits = cfg.limits || (E() && E().LIMITS) || DEFAULT_LIMITS;
    var devices = cfg.devices || {}, env = cfg.env || {}, envLabels = cfg.envLabels || {};
    var board = cfg.board || emptyBoard();
    var sel = null, mode = 'edit', panel = null;
    var host = cfg.host;

    h('p', 'sq-freenote', host, '왼쪽 세로선(전원선)에 넣은 접점은 모든 줄에 걸립니다.');
    var wrap = h('div', 'sq-boardwrap', host);
    var svg = el('svg', { 'class': 'sq-svg' }, wrap);
    var btns = h('div', 'sq-btns', host);
    var bPower = h('button', 'b-btn b-pri', btns, '전원 넣기'); bPower.type = 'button';
    var bFix = h('button', 'b-btn', btns, '고치기'); bFix.type = 'button'; bFix.hidden = true;
    var bGrade = null;
    if (cfg.checks) { bGrade = h('button', 'b-btn', btns, '채점'); bGrade.type = 'button'; }
    var bClear = h('button', 'b-btn', btns, '판 비우기'); bClear.type = 'button';
    var ctrlEl = h('div', 'sq-ctrls', host); ctrlEl.hidden = true;
    ctrlEl.setAttribute('aria-label', '조작 단추');
    var judge = u.makeJudge(host);
    var hintEl = h('div', 'sq-hints', host);

    function notify() { if (cfg.onUpdate) cfg.onUpdate(self); }
    function stopPanel() { if (panel) { panel.destroy(); panel = null; } }
    function renderHints() {
      hintEl.textContent = '';
      if (mode !== 'edit') return;
      ops.hints(board, devices).forEach(function (t) { h('p', null, hintEl, t); });
    }
    function cleanNow() { return E().cleanBoard(board, devices, limits); }

    function keyExists(d, key) {
      var m = /^([fcpl])\.(.*)$/.exec(key);
      if (!m) return false;
      var parts = m[2].split('.');
      if (m[1] === 'f') return +parts[0] < d.feed.length;
      var rg = d.rungs[+parts[0]];
      if (!rg) return false;
      if (m[1] === 'c' || m[1] === 'p') return parseInt(parts[1], 10) < rg.slots.length;
      var j = +parts[1];
      if (j === -1) return rg.loads.length === 0 || rg.loads.length < limits.loads;
      return j < rg.loads.length;
    }
    // 다시 그린 뒤 초점: 누른 자리, 사라졌으면 그 줄의 빈 칸
    function focusKeyFor(target, nb) {
      var d = display(nb, limits);
      var key = target.kind === 'feed' ? 'f.' + target.i
        : target.kind === 'load' ? 'l.' + target.ri + '.' + target.j
        : (target.which === 'p' ? 'p.' : 'c.') + target.ri + '.' + target.si + (target.which === 'p' ? 'p' : '');
      if (keyExists(d, key)) return key;
      if (target.kind === 'feed') return 'f.' + (d.feed.length - 1);
      if (!d.rungs.length) return 'f.' + (d.feed.length - 1);
      var r = Math.min(target.ri, d.rungs.length - 1);
      return 'c.' + r + '.' + (d.rungs[r].slots.length - 1);
    }

    function drawEdit(focusKey) {
      u.drawLadder(svg, display(board, limits), devices, null, {
        editable: true, focusKey: focusKey || null,
        onSlot: function (ri, si, which, e) { pressAt({ kind: 'slot', ri: ri, si: si, which: which }, e); },
        free: {
          maxLoads: limits.loads,
          onFeed: function (i, e) { pressAt({ kind: 'feed', i: i }, e); },
          onLoad: function (ri, j, e) { pressAt({ kind: 'load', ri: ri, j: j }, e); }
        }
      });
      renderHints();
    }
    function pressAt(target, e) {
      if (mode !== 'edit') return;
      var r = ops.press(board, target, sel, { once: !!cfg.once, devices: devices, limits: limits });
      var changed = r.board !== board;
      if (r.msg) judge.show(changed || r.msg === MSG.needPick ? '' : 'warn', '', r.msg);
      else if (changed) judge.clear();
      if (!changed) return;
      board = r.board;
      drawEdit(e && e.type === 'keydown' ? focusKeyFor(target, board) : null);
      notify();
    }

    function setMode(next) {
      mode = next;
      bPower.hidden = next === 'live';
      bFix.hidden = next !== 'live';
      ctrlEl.hidden = next !== 'live';
      renderHints();
      notify();
    }
    function startLive() {
      var cleaned = cleanNow();
      if (!cleaned.rungs.some(function (r) { return r.loads.length; })) {
        judge.show('warn', '', '부하가 하나도 없습니다. 줄 끝에 램프나 히터를 넣으세요.');
        return;
      }
      stopPanel();
      judge.clear();
      setMode('live');
      panel = u.LivePanel({
        svg: svg, ctrlEl: ctrlEl, layout: cleaned, devices: devices, env: env, envLabels: envLabels,
        controls: typeof cfg.controls === 'function' ? cfg.controls(cleaned) : (cfg.controls || []), showLive: true,
        onRender: function (r) {
          if (r.unstable) judge.show('warn', '', UNSTABLE_TEXT);
          else if (judge.kind === 'warn') judge.clear();
        }
      });
    }
    function backToEdit() {
      stopPanel();
      judge.clear();
      setMode('edit');
      drawEdit(null);
    }

    bPower.addEventListener('click', startLive);
    bFix.addEventListener('click', backToEdit);
    if (bGrade) bGrade.addEventListener('click', function () {
      var r = E().runLayoutChecks({ devices: devices, env: env, checks: cfg.checks }, cleanNow());
      if (cfg.onGrade) cfg.onGrade(r, self);
    });
    bClear.addEventListener('click', function () { self.setBoard(emptyBoard()); });

    self.btns = btns;
    self.judge = judge;
    self.getBoard = function () { return board; };
    self.getCleanBoard = cleanNow;
    self.getSel = function () { return sel; };
    self.getMode = function () { return mode; };
    self.setSel = function (s) { sel = s || null; judge.clear(); notify(); };
    self.setBoard = function (b) {
      board = b;
      stopPanel();
      judge.clear();
      if (mode === 'live') setMode('edit');
      drawEdit(null);
      notify();
    };
    self.update = function (o) {
      if (o.devices) devices = o.devices;
      if (o.env) env = o.env;
      if (o.envLabels) envLabels = o.envLabels;
      if (mode === 'edit') drawEdit(null);
    };
    self.destroy = stopPanel;
    // 화면에서 숨길 때(형식 바꾸기): 켜 보던 판은 고치기로 돌려 타이머를 멈춘다
    self.pause = function () { if (mode === 'live') backToEdit(); };
    drawEdit(null);
    return self;
  }

  // ───────── 설비 직접 만들기 (절 3) ─────────
  function equipBuild(host, eq, hooks) {
    var u = U(), h = u.h;
    var b = eq.build;
    var KEY = 'bt-seq-build-' + eq.id;
    var sub = h('div', 'sq-sub', host);
    h('h3', null, sub, '직접 만들기');
    h('p', 'sq-goal', sub, b.goal);
    if (b.rules && b.rules.length) {
      var ul = h('ul', 'sq-rules', sub);
      b.rules.forEach(function (t) { h('li', null, ul, t); });
    }
    h('div', 'sq-trayhead', sub, '부품 상자');
    var tray = h('div', 'sq-myparts', sub);
    var fbHost = h('div', null, sub);
    var note = h('p', 'sq-note', sub);

    var start = ops.restrictBoard(
      E().cleanBoard(sanitizeShape(lsJson(KEY)), eq.devices), b.contacts, b.loads);
    var lastSaved = JSON.stringify(start);
    var warnedStore = false;
    var REC_KEY = EQUIP_UNIT + '#bm-build';

    function piecesFor(id) {
      var dev = eq.devices[id] || {};
      var out = [];
      var cs = b.contacts.filter(function (c) { return devOf(c) === id; });
      cs.forEach(function (c) {
        var k = parseC(c).k;
        out.push({ sel: c, sym: k === 'b' ? 'contact-b' : 'contact-a', text: cs.length > 1 ? k + '접점' : '접점',
          sub: (cs.length > 1 && dev.contactLabel && dev.contactLabel[k]) || '' });
      });
      if (b.loads.indexOf(id) >= 0) {
        var sym = dev.kind === 'relay' || dev.kind === 'timer' ? 'coil' : dev.kind;
        out.push({ sel: 'load:' + id, sym: sym, text: '부하', sub: '' });
      }
      return out;
    }
    function renderTray(fb) {
      var fi = focusIndex(tray);
      tray.textContent = '';
      var mark = onBoardCheck(fb.getBoard());
      Object.keys(eq.devices).forEach(function (id) {
        var pcs = piecesFor(id);
        if (!pcs.length) return;
        var label = eq.devices[id].label || id;
        var row = h('div', 'sq-mypart', tray);
        h('span', 'sq-pname', row, label);
        var box = h('div', 'sq-pieces', row);
        pieceButtons(box, pcs, label, fb.getSel(), fb.getMode() === 'live', function (s) {
          fb.setSel(fb.getSel() === s ? null : s);
        }, mark);
      });
      refocus(tray, fi);
    }

    var fb = FreeBoard({
      host: fbHost, devices: eq.devices, env: eq.env || {}, envLabels: eq.envLabels || {},
      limits: E().LIMITS, once: !!b.once, controls: b.controls || [], checks: b.checks, board: start,
      onUpdate: function (self) {
        renderTray(self);
        var s = JSON.stringify(self.getBoard());
        if (s !== lastSaved) {
          lastSaved = s;
          if (!lsSet(KEY, s) && !warnedStore) {
            warnedStore = true;
            h('p', 'sq-note', sub, '이 기기에 저장하지 못했습니다. 새로 고치면 판이 비워집니다.');
          }
        }
      },
      onGrade: function (r) {
        if (r.pass) fb.judge.show('ok', '통과', b.learn + ' 아래에 완성 회로가 열렸습니다. 만든 회로와 견주어 보세요.');
        else fb.judge.show('bad', '', r.message);
        // 통과한 뒤에는 기록을 건드리지 않는다(만든 판으로 이것저것 해 보다가 통과가 오답으로 덮이지 않게)
        if (!u.isPassed(REC_KEY)) u.record(EQUIP_UNIT, REC_KEY, !!r.pass, note, true);
        if (r.pass && hooks && hooks.onPass) hooks.onPass();
      }
    });
    renderTray(fb);
    return { destroy: function () { fb.destroy(); } };
  }

  // ───────── 회로 빌더 ─────────
  function initBuilder(root) {
    var u = U(), h = u.h;
    var work0 = restoreSafe(lsJson(WORK_KEY));
    var parts = work0.parts;
    var saves = cleanSaves(lsJson(SAVES_KEY));
    var lastWork = '';
    var warnedStore = false;

    function restoreSafe(raw) {
      try { return restoreWork(raw); } catch (e) { return restoreWork(null); }
    }

    root.textContent = '';
    var grid = h('div', 'sq-bld', root);
    var pick = h('aside', 'sq-bld-pick', grid);
    pick.setAttribute('aria-label', '부품 꺼내기');
    h('h3', null, pick, '부품 꺼내기');
    var work = h('div', 'sq-bld-work', grid);
    h('h3', null, work, '내 부품');
    var mine = h('div', 'sq-myparts', work);
    var fbHost = h('div', null, work);

    // 부품 꺼내기 단추
    var pickButtons = [];
    var lastGroup = '', groupBox = null;
    PART_TYPES.forEach(function (t) {
      if (t.group !== lastGroup) {
        lastGroup = t.group;
        var g = h('div', 'sq-pickgroup', pick);
        h('h4', null, g, t.group);
        groupBox = h('div', 'sq-pickbtns', g);
      }
      var bt = h('button', null, groupBox, t.button);
      bt.type = 'button';
      bt.setAttribute('aria-label', t.button + ' 꺼내기');
      bt.addEventListener('click', function () { addOne(t.type); });
      pickButtons.push(bt);
    });

    function devs() { return devicesOf(parts); }
    function persistWork() {
      var s = JSON.stringify({ v: 1, parts: parts, board: fb.getBoard() });
      if (s === lastWork) return;
      lastWork = s;
      if (!lsSet(WORK_KEY, s) && !warnedStore) {
        warnedStore = true;
        sj.show('warn', '', '이 기기에 저장하지 못했습니다.');
      }
    }

    function renderMine(live) {
      var fi = focusIndex(mine);
      mine.textContent = '';
      if (!parts.length) {
        h('p', 'sq-emptyline', mine, '왼쪽에서 부품을 꺼내 판에 놓으세요.');
        return;
      }
      parts.forEach(function (p) {
        var t = TYPE_BY[p.type];
        var label = partLabel(p);
        var row = h('div', 'sq-mypart', mine);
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
        pieceButtons(box, piecesOf(p), label, fb.getSel(), live, function (s) {
          fb.setSel(fb.getSel() === s ? null : s);
        }, null);
        row.className += ' sq-hasdel';
        var del = h('button', 'sq-del', row, '×');
        del.type = 'button';
        del.setAttribute('aria-label', label + ' 빼기');
        del.disabled = !!live;
        del.addEventListener('click', function () { dropOne(p.id); });
      });
      refocus(mine, fi);
    }
    function setPickDisabled(live) { pickButtons.forEach(function (b) { b.disabled = !!live; }); }

    function addOne(type) {
      var r = addPart(parts, type);
      if (r.msg) { fb.judge.show('warn', '', r.msg); return; }
      parts = r.parts;
      var d = devs();
      fb.update(d);
      renderMine(fb.getMode() === 'live');
      persistWork();
    }
    function dropOne(id) {
      var s = fb.getSel();
      if (s && (s === 'load:' + id || devOf(s) === id)) fb.setSel(null);
      var r = removePart(parts, fb.getBoard(), id);
      parts = r.parts;
      fb.update(devs());
      fb.setBoard(r.board);
      persistWork();
    }
    function setDelay(id, d) {
      parts = parts.map(function (p) { return p.id === id ? { id: p.id, type: p.type, delay: d } : p; });
      fb.update(devs());
      renderMine(false);
      persistWork();
    }

    var fb = FreeBoard({
      host: fbHost, devices: devs().devices, env: devs().env, envLabels: devs().envLabels,
      limits: E().LIMITS, once: false, board: work0.board,
      controls: function (cleaned) { return controlsOf(parts, cleaned); },
      onUpdate: function (self) {
        var live = self.getMode() === 'live';
        renderMine(live);
        setPickDisabled(live);
        persistWork();
      }
    });

    var bAll = h('button', 'b-btn', fb.btns, '모두 치우기');
    bAll.type = 'button';
    bAll.addEventListener('click', function () {
      if (parts.length && !window.confirm('꺼낸 부품과 판을 모두 치울까요?')) return;
      parts = [];
      fb.setSel(null);
      fb.update(devs());
      fb.setBoard(emptyBoard());
      persistWork();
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
        var count = restoreSafe(e).parts.length;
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
      var nm = nameIn.value.trim();
      var r = ops.saveInto(saves, nm, parts, fb.getBoard(), new Date().toISOString());
      if (r.list === saves) { sj.show('warn', '', r.msg); return; }
      if (r.needConfirm && !window.confirm('「' + nm + '」 회로가 이미 있습니다. 덮어쓸까요?')) return;
      var before = saves;
      saves = r.list;
      if (!persistSaves()) { saves = before; return; }
      renderSaves();
      sj.show('ok', '', r.msg);
    });
    function loadSave(e) {
      if (parts.length && !window.confirm('지금 판을 치우고 「' + e.name + '」 회로를 불러올까요?')) return;
      var w = restoreSafe(e);
      parts = w.parts;
      fb.setSel(null);
      fb.update(devs());
      fb.setBoard(w.board);
      nameIn.value = e.name;
      persistWork();
      sj.show('', '', '「' + e.name + '」 회로를 불러왔습니다.');
    }
    function dropSave(name) {
      if (!window.confirm('「' + name + '」 회로를 지울까요?')) return;
      var before = saves;
      var at = 0;
      saves.forEach(function (e, i) { if (e.name === name) at = i; });
      saves = ops.removeSave(saves, name);
      if (!persistSaves()) { saves = before; return; }
      renderSaves();
      // 줄을 다시 그리면 누른 단추가 없어지므로 초점을 다음 줄(없으면 이름 칸)로 옮긴다
      var dels = listEl.querySelectorAll('.sq-sbtns button:last-child');
      var next = dels[Math.min(at, dels.length - 1)] || nameIn;
      try { next.focus(); } catch (e2) {}
    }

    renderMine(false);
    renderSaves();
    // 페이지를 떠날 때 고치기로 돌려 둔다(뒤로 가기로 돌아오면 「켜진 채 멈춤」이 되지 않게)
    window.addEventListener('pagehide', function () { fb.pause(); fb.destroy(); });
    root.addEventListener('sq-pane-hide', function () { fb.pause(); });
  }

  return { ops: ops, FreeBoard: FreeBoard, equipBuild: equipBuild, initBuilder: initBuilder };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = BTSeqBuild; else window.BTSeqBuild = BTSeqBuild;
