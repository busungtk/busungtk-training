// 시퀀스 회로 실습 — 그리기 판 계산 시험. 실행: node scripts/sequence-net-test.mjs
// 틀린 답은 이 파일에만 둔다(scripts/ 는 배포에서 빠진다). 기초 과제 모범 답은 sequence-data.js 의 answer 에도 있다(답 · 해설 보기).
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const S = require('../sequence-engine.js');
const N = require('../sequence-net.js');
const D = require('../sequence-data.js');
const DD = require('../sequence-draw-data.js');

let pass = 0, total = 0;
function t(name, cond) {
  total++;
  if (cond) pass++;
  console.log((cond ? '통과 ' : '실패 ') + name);
}
const M = Object.fromEntries(D.missions.map(m => [m.id, m]));
const bm = D.equip[0];

// ---------- 그림 만들기 도우미 ----------
function B(w, h, src) {
  const wires = new Set();
  const parts = [];
  const o = {
    line(x1, y1, x2, y2) {
      if (x1 === x2) for (let y = Math.min(y1, y2); y < Math.max(y1, y2); y++) wires.add(`${x1},${y},${x1},${y + 1}`);
      else for (let x = Math.min(x1, x2); x < Math.max(x1, x2); x++) wires.add(`${x},${y1},${x + 1},${y1}`);
      return o;
    },
    poly(...pts) { for (let i = 0; i + 1 < pts.length; i++) o.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]); return o; },
    part(s, x, y, d) { parts.push({ s, x, y, d }); return o; },
    out() { return { v: 1, w, h, src, wires: [...wires], parts }; }
  };
  return o;
}
function settle(dr, dev, env, faults) {
  const st = N.initState(dev, env || {});
  return { st, r: N.settle(dr, dev, st, faults || null) };
}

// ---------- 사다리 판 → 그림 ----------
// 단자 R(0,0) · N(0,1). 공통 접점은 맨 위 가로줄, 줄마다 아래로 한 줄씩(나란히 접점이 있으면 두 줄), 부하는 줄 끝에 세로로 나란히, 오른쪽 N 선.
// src 가 ['R','N'] 이 아닌 판(워크인 R S T N 등)은 지금도 이 모양이다(꼴만 v 3 · terms (0, i) · dots []). ['R','N'] 판의 새 모양(전원선 가로)은 아래 (차) 에서 따로 본다.
function toDrawingOld(layout, src) {
  src = src || ['R', 'N'];
  const rR = Math.max(0, src.indexOf('R')), rN = Math.max(0, src.indexOf('N'));
  const top = Math.max(rR, rN);
  const nf = layout.feed.length;
  const xr = nf + 1;
  const parts = [];
  const wires = [];
  const line = (...a) => wires.push(a);
  line(0, rR, 1, rR);
  layout.feed.forEach((c, i) => parts.push({ s: c, x: 1 + i, y: rR, d: 'h' }));
  let y = top + 1;
  let maxXe = xr;
  const rungs = [];
  layout.rungs.forEach(rg => {
    const nl = rg.loads.length;
    const hasP = rg.slots.some(s => s.c && s.p);
    const height = Math.max(nl, hasP ? 2 : 1, 1);
    let xi = xr;
    rg.slots.forEach(s => {
      if (s.c) {
        parts.push({ s: s.c, x: xi, y, d: 'h' });
        if (s.p) {
          parts.push({ s: s.p, x: xi, y: y + 1, d: 'h' });
          line(xi, y, xi, y + 1);
          line(xi + 1, y, xi + 1, y + 1);
        }
      } else line(xi, y, xi + 1, y);
      xi += 1;
    });
    rungs.push({ y, xe: xi, loads: rg.loads });
    maxXe = Math.max(maxXe, xi);
    y += height;
  });
  const hb = y;
  const xn = maxXe + 2;
  line(xr, rR, xr, hb - 1);
  line(0, rN, 0, hb);
  line(0, hb, xn, hb);
  line(xn, top + 1, xn, hb);
  rungs.forEach(rg => {
    const nl = rg.loads.length;
    if (nl > 1) line(rg.xe, rg.y, rg.xe, rg.y + nl - 1);
    rg.loads.forEach((id, k) => {
      parts.push({ s: 'load:' + id, x: rg.xe, y: rg.y + k, d: 'h' });
      line(rg.xe + 1, rg.y + k, xn, rg.y + k);
    });
  });
  const ws = new Set();
  wires.forEach(([x1, y1, x2, y2]) => {
    if (x1 === x2) for (let yy = Math.min(y1, y2); yy < Math.max(y1, y2); yy++) ws.add(`${x1},${yy},${x1},${yy + 1}`);
    else for (let xx = Math.min(x1, x2); xx < Math.max(x1, x2); xx++) ws.add(`${xx},${y1},${xx + 1},${y1}`);
  });
  // 부품이 앉은 칸의 선은 뺀다
  parts.forEach(p => ws.delete(`${p.x},${p.y},${p.x + 1},${p.y}`));
  return { v: 3, w: xn + 1, h: hb + 1, src: src.slice(), terms: src.map((name, i) => ({ name, x: 0, y: i })), wires: [...ws], parts, dots: [] };
}
const toDrawing = layout => N.fromLayout(layout);
function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

// ---------- (가) 기본 계산 ----------
const lampDev = { SW: { kind: 'switch', label: '스위치' }, L: { kind: 'lamp', label: '램프' } };
function lampCircuit(withSw) {
  const b = B(6, 3, ['R', 'N']);
  b.line(0, 0, 1, 0);
  if (withSw) b.part('SW:a', 1, 0, 'h'); else b.line(1, 0, 2, 0);
  b.part('load:L', 2, 0, 'h');
  b.poly([3, 0], [3, 1], [0, 1]);
  return b.out();
}
{
  const { r } = settle(lampCircuit(false), lampDev);
  t('R–N 사이 램프: 켜짐', r.on.L === true && r.powered.L === true && r.short === null);
}
{
  const dr = lampCircuit(true);
  const { st, r } = settle(dr, lampDev);
  t('스위치 a접점: 꺼져 있으면 램프 꺼짐', r.on.L === false);
  const r2 = N.apply(dr, lampDev, st, ['on', 'SW'], null);
  t('스위치를 켜면 램프 켜짐', r2.on.L === true);
  const r3 = N.apply(dr, lampDev, st, ['off', 'SW'], null);
  t('스위치를 다시 열면 램프 꺼짐', r3.on.L === false);
}
{
  const dr = lampCircuit(true);
  const { st } = settle(dr, lampDev);
  const r = N.apply(dr, lampDev, st, ['on', 'SW'], null);
  t('points: 키 개수 = 점 개수', Object.keys(r.points).length === dr.w * dr.h);
  t('points: 단자 점 R · N', r.points['0,0'] === 'R' && r.points['0,1'] === 'N');
  t('points: 닫힌 접점 뒤는 R, 램프 오른쪽은 N', r.points['2,0'] === 'R' && r.points['3,0'] === 'N' && r.points['1,0'] === 'R');
  t('points: 아무 데도 안 닿은 점은 null', r.points['5,2'] === null);
  const r2 = N.apply(dr, lampDev, st, ['off', 'SW'], null);
  t('points: 열린 접점 뒤는 null', r2.points['2,0'] === null);
  t('closed: 부품 순서대로 극마다 · 부하는 []', same(r.closed, [[true], []]) && same(r2.closed, [[false], []]));
}
{
  const { r } = settle(lampCircuit(true), lampDev);
  t('result 꼴: state · on · powered · active · short · over · phaseLoss · rotate · series · points · closed · timers · unstable',
    ['state', 'on', 'powered', 'active', 'short', 'over', 'phaseLoss', 'rotate', 'series', 'points', 'closed', 'timers', 'unstable'].every(k => k in r) &&
    r.active.SW === false && r.unstable === false);
}
{
  const dev = { SW: { kind: 'switch' }, L: { kind: 'lamp' } };
  const { r } = settle(lampCircuit(false), dev, {}, [{ dev: 'L', mode: 'dead' }]);
  t('dead 고장: 전기가 와도 꺼짐', r.on.L === false && r.powered.L === true);
}

// ---------- (나) 단락 ----------
function shortCircuit() {
  const b = B(7, 5, ['R', 'N']);
  b.poly([0, 0], [3, 0]);
  b.part('load:L', 3, 0, 'h');
  b.poly([4, 0], [5, 0]);
  b.poly([0, 1], [0, 3], [5, 3], [5, 0]);
  b.line(1, 0, 1, 1);
  b.part('SW:a', 1, 1, 'v');
  b.line(1, 2, 1, 3);
  return b.out();
}
{
  const dr = shortCircuit();
  const { st, r } = settle(dr, lampDev);
  t('단락 회로: 스위치가 열려 있으면 램프 켜짐', r.on.L === true && r.short === null);
  const r2 = N.apply(dr, lampDev, st, ['on', 'SW'], null);
  t('접점 하나로 R–N 직결 = 단락', same(r2.short, ['R', 'N']) && r2.on.L === false);
  t('단락: points 에 R+N', r2.points['1,0'] === 'R+N');
  t('단락: state.shorted 에 남는다', same(st.shorted, ['R', 'N']));
  const r3 = N.apply(dr, lampDev, st, ['off', 'SW'], null);
  t('단락: 스위치를 열어도 rearm 전까지 모든 부하 꺼짐', r3.on.L === false && same(r3.short, ['R', 'N']));
  const r4 = N.apply(dr, lampDev, st, ['rearm'], null);
  t('rearm: 단락이 없으면 다시 켜짐', r4.short === null && r4.on.L === true && st.shorted === null);
  const r5 = N.apply(dr, lampDev, st, ['on', 'SW'], null);
  t('rearm 뒤 다시 닫으면 또 단락', same(r5.short, ['R', 'N']));
  const r6 = N.apply(dr, lampDev, st, ['rearm'], null);
  t('단락이 그대로면 rearm 해도 곧바로 다시 떨어짐', same(r6.short, ['R', 'N']) && r6.on.L === false);
}
{
  const task = { devices: lampDev, env: {}, checks: [{ do: [['on', 'SW']], expect: { L: true }, fail: '정본 fail' }] };
  const r = N.runChecks(task, shortCircuit());
  t('runChecks: 단락은 fail 보다 먼저 · 정해진 문장', r.pass === false && r.failedIndex === 0 && r.message !== '정본 fail' &&
    r.message.startsWith('차단기가 떨어집니다. 스위치를 켠 상태에서 R 과 N 이 부하 없이 바로 이어졌습니다(단락).') &&
    r.message.endsWith('닫힌 접점만 지나 두 단자가 만나는 곳을 찾으세요.'));
}

// ---------- (다) 과전압 · 직렬 · 3상 ----------
const phaseSrc = ['R', 'S', 'T', 'N'];
{
  const dev = { K: { kind: 'lamp', label: '표시등', tag: 'PL' }, K2: { kind: 'lamp', volt: 380 } };
  const b = B(6, 5, phaseSrc);
  b.line(0, 0, 2, 0);
  b.part('load:K', 2, 0, 'h');
  b.poly([3, 0], [3, 1], [0, 1]);
  const { r } = settle(b.out(), dev);
  t('220V 부하를 R–S 에 = 과전압(켜짐 + over)', r.over.K === true && r.on.K === true && r.powered.K === true);
  const task = { devices: dev, env: {}, checks: [{ do: [], expect: { K: true }, fail: 'F' }] };
  const rc = N.runChecks(task, b.out());
  t('runChecks: 과전압 문장', rc.pass === false && rc.message === '표시등(PL)에 380V 가 걸립니다. 이 부품은 220V 입니다. 한쪽 끝을 N 에 이으세요.');
  const b2 = B(6, 5, phaseSrc);
  b2.line(0, 0, 2, 0);
  b2.part('load:K2', 2, 0, 'h');
  b2.poly([3, 0], [3, 1], [0, 1]);
  const r2 = settle(b2.out(), dev).r;
  t('380V 부하를 R–S 에 = 정상 켜짐', r2.on.K2 === true && !r2.over.K2);
  const b3 = B(6, 5, phaseSrc);
  b3.line(0, 0, 2, 0);
  b3.part('load:K2', 2, 0, 'h');
  b3.poly([3, 0], [3, 3], [0, 3]);
  const r3 = settle(b3.out(), dev).r;
  t('380V 부하를 R–N 에 = 전압 모자라 꺼짐', r3.on.K2 === false && r3.powered.K2 === true && !r3.over.K2);
}
{
  const dev = { L1: { kind: 'lamp' }, L2: { kind: 'lamp' } };
  const b = B(6, 3, ['R', 'N']);
  b.line(0, 0, 1, 0);
  b.part('load:L1', 1, 0, 'h');
  b.line(2, 0, 3, 0);
  b.part('load:L2', 3, 0, 'h');
  b.poly([4, 0], [4, 1], [0, 1]);
  const { r } = settle(b.out(), dev);
  t('부하 둘 직렬 = 둘 다 꺼짐 + series', r.on.L1 === false && r.on.L2 === false && r.series.L1 === true && r.series.L2 === true);
}

// 3상 모터 회로: 단자 R S T N → (차단기 Q · 마그네트 주접점 K · 열동 OL 주회로) → 모터 M(U V W)
const mDev = {
  Q: { kind: 'switch', label: '메인 차단기', poles: 3, 'default': true },
  SW: { kind: 'switch', label: '스위치' },
  OL: { kind: 'trip', label: '열동 계전기', tag: '51C', main: 3 },
  K: { kind: 'relay', label: '마그네트', tag: '52C', main: 3 },
  M: { kind: 'motor3', label: '압축기 모터', tag: 'C', dir: 'fwd' }
};
// mode: 'fwd' 단자 아래로 한 바퀴 돌아 U V W 에 아래에서 들어감 / 'rev' 위에서 들어감(두 상이 바뀜) / 'loss' 두 상만
function motorCircuit(mode, inline, control) {
  const b = B(24, 14, phaseSrc);
  const xs = inline.map(([, x]) => x);
  for (let k = 0; k < 3; k++) for (let x = 0; x < 10; x++) if (!xs.includes(x)) b.line(x, k, x + 1, k);
  inline.forEach(([s, x]) => b.part(s, x, 0, 'h'));
  if (mode === 'rev') {
    b.poly([10, 0], [16, 0], [16, 6]);
    b.poly([10, 1], [15, 1], [15, 6]);
    b.poly([10, 2], [14, 2], [14, 6]);
  } else {
    b.poly([10, 0], [21, 0], [21, 10], [14, 10], [14, 6]);
    b.poly([10, 1], [20, 1], [20, 9], [15, 9], [15, 6]);
    if (mode === 'fwd') b.poly([10, 2], [19, 2], [19, 8], [16, 8], [16, 6]);
    else b.line(10, 2, 11, 2);
  }
  b.part('load3:M', 14, 6, 'h');
  if (control) {
    b.line(3, 2, 3, 3);   // 차단기 뒤 · 마그네트 앞에서 T 를 갈라 제어 회로로
    b.part('SW:a', 3, 3, 'v');
    b.part('OL:b', 3, 4, 'v');
    b.part('load:K', 3, 5, 'v');
    b.poly([0, 3], [0, 6], [3, 6]);
  }
  return b.out();
}
const MAIN_K = [['Q:a', 1], ['K:m', 4], ['OL:m', 7]];
{
  const dr = motorCircuit('fwd', MAIN_K, true);
  const { st, r } = settle(dr, mDev);
  t('3상: 스위치 전 모터 꺼짐', r.on.M === false && r.on.K === false);
  const r2 = N.apply(dr, mDev, st, ['on', 'SW'], null);
  t('3상 모터 R S T → U V W 정회전', r2.on.M === true && r2.rotate.M === 'fwd' && r2.on.K === true);
  t('다극 조각: 마그네트 주접점 K:m 이 코일 켜짐과 함께 닫힘', same(r2.closed[dr.parts.findIndex(p => p.s === 'K:m')], [true, true, true]));
  const r3 = N.apply(dr, mDev, st, ['off', 'SW'], null);
  t('마그네트 코일이 꺼지면 주접점이 열려 모터 꺼짐', r3.on.M === false && same(r3.closed[dr.parts.findIndex(p => p.s === 'K:m')], [false, false, false]));
  N.apply(dr, mDev, st, ['on', 'SW'], null);
  const r4 = N.apply(dr, mDev, st, ['off', 'Q'], null);
  t('3극 차단기: 세 극이 같이 끊겨 모터 꺼짐', r4.on.M === false && same(r4.closed[dr.parts.findIndex(p => p.s === 'Q:a')], [false, false, false]));
}
{
  const dr = motorCircuit('rev', MAIN_K, true);
  const { st } = settle(dr, mDev);
  const r = N.apply(dr, mDev, st, ['on', 'SW'], null);
  t('두 상을 바꾸면 역회전(돌기는 돈다)', r.on.M === true && r.rotate.M === 'rev');
  const task = { devices: mDev, env: {}, checks: [{ do: [['on', 'SW']], expect: { M: true }, fail: 'F' }] };
  const rc = N.runChecks(task, dr);
  t('runChecks: dir fwd 모터가 거꾸로 돌면 역회전 문장', rc.pass === false && rc.message === '압축기 모터(C)이 거꾸로 돕니다. 두 상이 바뀌어 있습니다.');
  const dev2 = Object.assign({}, mDev, { M: { kind: 'motor3', label: '압축기 모터', tag: 'C' } });
  t('runChecks: dir 이 없으면 역회전도 통과', N.runChecks(Object.assign({}, task, { devices: dev2 }), dr).pass === true);
}
{
  const dr = motorCircuit('loss', MAIN_K, true);
  const { st } = settle(dr, mDev);
  const r = N.apply(dr, mDev, st, ['on', 'SW'], null);
  t('한 상을 빼면 결상(꺼짐 + phaseLoss)', r.on.M === false && r.phaseLoss.M === true && r.powered.M === true);
  const task = { devices: mDev, env: {}, checks: [{ do: [['on', 'SW']], expect: { M: true }, fail: 'F' }] };
  const rc = N.runChecks(task, dr);
  t('runChecks: 결상 문장', rc.pass === false && rc.message === '압축기 모터(C)에 두 상만 닿습니다(결상). U · V · W 에 R · S · T 가 하나씩 오게 하세요.');
}
{
  // 3상 사이를 접점 하나로 잇기 = 상–상 단락
  const dev = { SW: { kind: 'switch' } };
  const b = B(6, 4, phaseSrc);
  b.line(0, 0, 1, 0);
  b.part('SW:a', 1, 0, 'h');
  b.line(2, 0, 2, 1);
  b.line(0, 1, 2, 1);
  const { st } = settle(b.out(), dev);
  const r = N.apply(b.out(), dev, st, ['on', 'SW'], null);
  t('R–S 를 접점 하나로 직결 = 단락 ["R","S"]', same(r.short, ['R', 'S']));
}

// 열동 계전기 · 주회로 조각 · piece 고장 (마그네트 없이: 차단기 → 열동 → 모터)
const MAIN_OL = [['Q:a', 1], ['OL:m', 7]];
{
  const dr = motorCircuit('fwd', MAIN_OL, false);
  const { st, r } = settle(dr, mDev);
  t('열동 계전기 주회로는 늘 통한다', r.on.M === true && same(r.closed[dr.parts.findIndex(p => p.s === 'OL:m')], [true, true, true]));
  const r2 = N.apply(dr, mDev, st, ['trip', 'OL'], null);
  t('열동 계전기 m 은 걸려도 통함', r2.on.M === true && same(r2.closed[dr.parts.findIndex(p => p.s === 'OL:m')], [true, true, true]));
  const f = { dev: 'OL', mode: 'open', piece: 'm' };
  const st2 = N.initState(mDev, {});
  const r3 = N.settle(dr, mDev, st2, [f]);
  t('piece 고장: OL 의 주회로 조각만 열면 모터 꺼짐', r3.on.M === false);
  const st3 = N.initState(mDev, {});
  const r4 = N.settle(dr, mDev, st3, [{ dev: 'OL', mode: 'open', piece: 'a' }]);
  t('piece 고장: 다른 조각(a)만 열면 주회로는 그대로', r4.on.M === true);
  const st4 = N.initState(mDev, {});
  const r5 = N.settle(dr, mDev, st4, [{ dev: 'OL', mode: 'open' }]);
  t('piece 없는 고장: 그 부품의 모든 조각이 열림', r5.on.M === false);
}
{
  const dr = motorCircuit('fwd', MAIN_K, true);
  const { st } = settle(dr, mDev);
  N.apply(dr, mDev, st, ['on', 'SW'], null);
  const r = N.apply(dr, mDev, st, ['trip', 'OL'], null);
  const iM = dr.parts.findIndex(p => p.s === 'OL:m');
  const iB = dr.parts.findIndex(p => p.s === 'OL:b');
  t('열동 계전기가 걸리면 보조 b 만 열림(주회로 조각은 그대로)', same(r.closed[iM], [true, true, true]) && same(r.closed[iB], [false]));
  t('열동 계전기가 걸리면 마그네트가 떨어져 모터 꺼짐', r.on.K === false && r.on.M === false);
  const st2 = N.initState(mDev, {});
  N.apply(dr, mDev, st2, ['on', 'SW'], null);
  const r2 = N.settle(dr, mDev, st2, [{ dev: 'OL', mode: 'open', piece: 'm' }]);
  t('열동 주회로 조각만 열면 코일은 붙어 있고 모터만 꺼짐', r2.on.K === true && r2.on.M === false);
}
{
  // 2P 차단기가 R · N 두 극을 같이 끊는다 (조각 하나가 두 줄을 차지)
  const dev = { Q: { kind: 'switch', label: '제어 전원', poles: 2, 'default': true }, L: { kind: 'lamp', label: '램프' } };
  const b = B(6, 3, ['R', 'N']);
  b.part('Q:a', 1, 0, 'h');
  b.line(0, 0, 1, 0).line(0, 1, 1, 1);
  b.line(2, 0, 3, 0);
  b.part('load:L', 3, 0, 'h');
  b.poly([4, 0], [4, 1], [2, 1]);
  const dr = b.out();
  const { st, r } = settle(dr, dev);
  t('2P 차단기: 올려 있으면 램프 켜짐 · 극 둘 다 닫힘', r.on.L === true && same(r.closed[0], [true, true]));
  const r2 = N.apply(dr, dev, st, ['off', 'Q'], null);
  t('2P 차단기: 내리면 두 극이 같이 열림', r2.on.L === false && same(r2.closed[0], [false, false]));
  t('2P 차단기: 내리면 램프 양쪽 모두 단자에서 끊김', r2.points['3,0'] === null && r2.points['2,1'] === null && r2.points['4,1'] === null);
}

// ---------- (라) 사다리 엔진과 같은 결과 ----------
{
  // 자기유지 · 타이머를 그림으로: 상태를 이어 가며 사다리와 한 칸씩 견준다
  const GOODm4 = { '0.0': 'STOP:b', '0.1': 'START:a', '0.1p': 'R:a', '1.0': 'R:a' };
  const m = M.m4;
  const lay = S.missionLayout(m, GOODm4);
  const dr = toDrawing(lay);
  const s1 = S.initState(m.devices, m.env);
  const s2 = N.initState(m.devices, m.env);
  let ok = true;
  [null, ['press', 'START'], ['release', 'START'], ['press', 'STOP'], ['release', 'STOP'], ['press', 'START'], ['release', 'START'], ['press', 'STOP'], ['press', 'START']].forEach(act => {
    const a = act ? S.apply(lay, m.devices, s1, act, null) : S.settle(lay, m.devices, s1, null);
    const b = act ? N.apply(dr, m.devices, s2, act, null) : N.settle(dr, m.devices, s2, null);
    if (!same(a.on, b.on) || !same(a.active, b.active)) ok = false;
  });
  t('자기유지: 같은 동작을 주면 on · active 가 사다리와 같다', ok);
}
{
  const m = M.m6;
  const GOODm6 = { '0.0': 'SW:a', '1.0': 'T:a' };
  const lay = S.missionLayout(m, GOODm6);
  const dr = toDrawing(lay);
  const st = N.initState(m.devices, m.env);
  N.settle(dr, m.devices, st, null);
  N.apply(dr, m.devices, st, ['on', 'SW'], null);
  let r = N.apply(dr, m.devices, st, ['wait', 2.9], null);
  t('타이머: 2.9초 뒤 L1 꺼짐 · timers 에 경과 시간', r.on.L1 === false && r.timers.T.elapsed === 2.9 && r.timers.T.done === false && r.on.T === true);
  r = N.apply(dr, m.devices, st, ['wait', 0.1], null);
  t('타이머: 3.0초 뒤 L1 켜짐', r.on.L1 === true && r.timers.T.done === true);
  r = N.apply(dr, m.devices, st, ['off', 'SW'], null);
  t('타이머: 스위치를 끄면 꺼지고 시간 0', r.on.L1 === false && r.timers.T.elapsed === 0 && r.timers.T.done === false);
}

const GOOD = {
  m1: { '0.0': 'SW:a' },
  m2: { '0.0': 'PB:a', '1.0': 'PB:b' },
  m3: { '0.0': 'SW:a', '1.0': 'R:a' },
  m4: { '0.0': 'STOP:b', '0.1': 'START:a', '0.1p': 'R:a', '1.0': 'R:a' },
  m5: { '0.0': 'SW1:a', '0.1': 'R2:b', '1.0': 'SW2:a', '1.1': 'R1:b' },
  m6: { '0.0': 'SW:a', '1.0': 'T:a' },
  m7: { '0.0': 'SW:a', '0.1': 'TC:b' },
  m8: { '0.0': 'STOP:b', '0.1': 'OL:b', '0.2': 'START:a', '0.2p': 'MC:a', '1.0': 'MC:a' }
};
function both(task, layout) {
  const a = S.runLayoutChecks(task, layout);
  const b = N.runChecks(task, toDrawing(layout));
  return { a, b, eq: same(a, b) };
}
const goodPass = [];
for (const id of Object.keys(GOOD)) {
  const task = M[id];
  const { a, b, eq } = both(task, S.missionLayout(task, GOOD[id]));
  t('사다리 ↔ 그림 같은 결과(모범 답 통과): ' + id, a.pass === true && b.pass === true && eq);
  if (a.pass && b.pass && eq) goodPass.push(id);
}
{
  const bmTask = { devices: bm.devices, env: bm.env, checks: bm.build.checks };
  const { a, b, eq } = both(bmTask, bm.layout);
  t('사다리 ↔ 그림 같은 결과(모범 판 통과): 보온배식대 64개 check', a.pass === true && b.pass === true && eq && bm.build.checks.length === 64);
  if (a.pass && b.pass && eq) goodPass.push('보온배식대');

  const L = bm.layout;
  const clone = x => JSON.parse(JSON.stringify(x));
  const BMBAD = [];
  { const x = clone(L); x.rungs[1].slots = x.rungs[1].slots.filter(s => s.c !== 'FU:a'); BMBAD.push(['과열퓨즈 빠짐', x]); }
  { const x = clone(L); x.rungs[1].slots[0].c = 'FS:b'; BMBAD.push(['플로트 b접점', x]); }
  { const x = clone(L); x.rungs[1].slots[1].c = 'TC:a'; BMBAD.push(['온도조절기 a접점', x]); }
  { const x = clone(L); x.rungs[1].slots[0].p = 'TC:b'; BMBAD.push(['플로트와 온도조절기를 나란히', x]); }
  { const x = clone(L); x.feed = ['ELB:a']; BMBAD.push(['스위치가 전원선에 없음', x]); }
  { const x = clone(L); x.rungs[1].loads = ['H1', 'H2']; BMBAD.push(['작동램프 빠짐', x]); }
  { const x = clone(L); x.rungs[1].loads = ['H1', 'RL']; BMBAD.push(['히터 2 빠짐', x]); }
  { const x = clone(L); x.rungs[0].slots = [{ c: 'FS:a', p: null }]; BMBAD.push(['전원램프 줄에 플로트', x]); }
  BMBAD.forEach(([name, lay]) => {
    const r = both(bmTask, lay);
    t('사다리 ↔ 그림 같은 판정(틀린 판 통과 못 함): 보온배식대 ' + name, r.a.pass === false && r.eq);
  });
}

const BAD = [
  ['m1', { '0.0': 'SW:b' }],
  ['m2', { '0.0': 'PB:b', '1.0': 'PB:a' }],
  ['m3', { '0.0': 'SW:a', '1.0': 'R:b' }],
  ['m4', { '0.0': 'STOP:b', '0.1': 'START:a', '1.0': 'R:a' }],
  ['m4', { '0.0': 'STOP:b', '0.0p': 'R:a', '0.1': 'START:a', '1.0': 'R:a' }],
  ['m4', { '0.0': 'STOP:b', '0.0p': 'R:b', '0.1': 'START:a', '0.1p': 'R:a', '1.0': 'R:a' }],
  ['m5', { '0.0': 'SW1:a', '1.0': 'SW2:a' }],
  ['m6', { '0.0': 'SW:a', '1.0': 'SW:a' }],
  ['m7', { '0.0': 'SW:a', '0.1': 'TC:a' }],
  ['m7', { '0.0': 'SW:a' }],
  ['m8', { '0.0': 'STOP:b', '0.2': 'START:a', '0.2p': 'MC:a', '1.0': 'MC:a' }],
  ['m8', { '0.0': 'STOP:b', '0.1': 'OL:b', '0.1p': 'MC:a', '0.2': 'START:a', '1.0': 'MC:a' }],
  ['m3', { '0.0': 'SW:b', '1.0': 'R:b' }],
  ['m4', { '0.0': 'STOP:b', '0.0p': 'START:a', '0.1': 'START:a', '0.1p': 'R:a', '1.0': 'R:a' }],
  ['m6', { '0.0': 'T:b', '0.0p': 'SW:a', '1.0': 'T:a' }],
  ['m8', { '0.0': 'MC:a', '0.0p': 'START:a', '0.1': 'START:a', '0.1p': 'OL:b', '0.2': 'STOP:b', '1.0': 'MC:a' }],
  ['m8', { '0.0': 'STOP:b', '0.0p': 'START:a', '0.1': 'OL:b', '0.2': 'START:a', '0.2p': 'MC:a', '1.0': 'MC:a' }]
];
BAD.forEach(([id, pl], n) => {
  const task = M[id];
  const { a, b, eq } = both(task, S.missionLayout(task, pl));
  t('사다리 ↔ 그림 같은 판정(틀린 답 #' + (n + 1) + ' ' + id + '): 통과 못 함 · failedIndex · 문장 · 떨림 모두 같다', a.pass === false && b.pass === false && eq);
});
for (const m of D.missions) {
  const { a, eq } = both(m, S.missionLayout(m, {}));
  t('사다리 ↔ 그림 같은 결과(빈 판): ' + m.id, a.pass === false && eq);
}

// ---------- (마) clean ----------
{
  const dev = {
    SW: { kind: 'switch', label: '스위치' },
    Q2: { kind: 'switch', poles: 2 },
    Q3: { kind: 'switch', poles: 3 },
    K: { kind: 'relay', main: 3 },
    R: { kind: 'relay' },
    OL: { kind: 'trip', main: 3 },
    FU: { kind: 'fuse' },
    L: { kind: 'lamp' },
    L2: { kind: 'lamp' },
    M: { kind: 'motor3' }
  };
  const w = 8, h = 6;
  const raw = {
    v: 1, w: 99, h: 99, src: ['R', 'N'],
    wires: ['3,0,2,0', '2,0,3,0', '0,0,1,0', '0,0,1,0', '5,0,6,1', '7,0,8,0', '-1,0,0,0', 'x', 5, '0,5,0,6', '4,1,4,2'],
    parts: [
      { s: 'SW:a', x: 1, y: 1, d: 'v' },          // 정상
      { s: 'SW:a', x: 1, y: 1, d: 'v' },          // 같은 자리에 겹침
      { s: 'SW:b', x: 7, y: 5, d: 'h' },          // 판 밖(오른쪽 끝)
      { s: 'GHOST:a', x: 2, y: 2, d: 'v' },       // 없는 부품
      { s: 'R:a', x: 3, y: 3, d: 'v' },           // 허용 안 된 조각(pieces 에 없음)
      { s: 'Q3:a', x: 6, y: 1, d: 'v' },          // 3극이 판 밖으로 나감
      { s: 'Q2:a', x: 5, y: 2, d: 'h' },          // 정상 2극(가로)
      { s: 'Q2:a', x: 5, y: 3, d: 'h' },          // 앞 조각의 둘째 극(5,3)과 겹침
      { s: 'load:L', x: 2, y: 4, d: 'h' },        // 정상
      { s: 'load:L', x: 4, y: 4, d: 'h' },        // 두 번 나온 부하
      { s: 'L:a', x: 0, y: 3, d: 'v' },           // 램프에 접점 없음
      { s: 'FU:b', x: 0, y: 4, d: 'v' },          // 퓨즈 b접점 없음
      { s: 'R:m', x: 0, y: 2, d: 'h' },           // main 이 없는 릴레이
      { s: 'K:m', x: 1, y: 5, d: 'h' },           // 정상 3극인데 아래로 나감
      { s: 'OL:m', x: 5, y: 0, d: 'v' },          // 정상 3극(세로)
      { s: 'load3:M', x: 6, y: 5, d: 'v' },       // 3상 부하가 오른쪽 판 밖으로 나감
      { s: 'load3:M', x: 0, y: 5, d: 'v' },       // 정상(d 는 h 로 고침)
      { s: 'SW:a', x: 1.5, y: 1, d: 'v' },        // 깨진 꼴
      null,
      { s: 'SW:a', x: 2, y: 1, d: 'x' }           // d 가 아님
    ]
  };
  const before = JSON.stringify(raw);
  const out = N.clean(raw, { devices: dev, pieces: ['SW:a', 'SW:b', 'Q2:a', 'Q3:a', 'load:L', 'L:a', 'FU:b', 'R:m', 'K:m', 'OL:m', 'load3:M', 'GHOST:a'], w, h, src: ['R', 'N'] });
  t('clean: 원본을 바꾸지 않는다', JSON.stringify(raw) === before && out !== raw && out.parts !== raw.parts);
  t('clean: 꼴 { v: 3, w, h, src, terms } · 옛 v 1 그림의 단자는 (0,0) · (0,1) 에 놓인다', out.v === 3 && out.w === w && out.h === h && same(out.src, ['R', 'N']) && same(out.terms, [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: 0, y: 1 }]));
  t('clean: 선 정규화(x1<=x2)·중복 제거·판 밖/깨진 꼴/대각선 제거', same(out.wires, ['2,0,3,0', '0,0,1,0', '4,1,4,2']));
  const ss = out.parts.map(p => p.s + '@' + p.x + ',' + p.y);
  t('clean: 정상 조각만 남는다(겹침·판 밖·없는 부품·허용 안 됨·접점 없는 종류·main 없음·깨진 꼴 제거)',
    same(ss, ['SW:a@1,1', 'Q2:a@5,2', 'load:L@2,4', 'OL:m@5,0', 'load3:M@0,5']));
  t('clean: 다극 조각이 판 밖으로 나가면 버린다(Q3 · K:m · 가로 3상)', !ss.some(s => s.startsWith('Q3') || s.startsWith('K:m')));
  t('clean: 3상 부하 d 는 h 로', out.parts.find(p => p.s === 'load3:M').d === 'h');
  const noPieces = N.clean(raw, { devices: dev, w, h });
  t('clean: pieces 가 없으면 허용 목록을 보지 않는다', noPieces.parts.some(p => p.s === 'R:a'));
  const covered = N.clean({ w: 6, h: 3, wires: ['1,1,2,1', '2,1,3,1'], parts: [{ s: 'SW:a', x: 1, y: 1, d: 'h' }] }, { devices: dev });
  t('clean: 부품이 앉은 칸의 선은 부품이 대신한다', same(covered.wires, ['2,1,3,1']) && covered.parts.length === 1);
  const broken = N.clean('엉터리', { devices: dev, w: 4, h: 4 });
  t('clean: 깨진 자료는 빈 그림(단자도 없다)', same(broken.wires, []) && same(broken.parts, []) && broken.w === 4 && same(broken.src, ['R', 'N']) && same(broken.terms, []) && broken.v === 3);
  const again = N.clean(out, { devices: dev, w, h });
  t('clean: 한 번 정리한 것을 또 정리해도 같다', same(again, out));
}

// ---------- (사) 교차점 ----------
// 세 상 선을 가로로 깔고 R → U, S → V, T → W 로 건너 내려 잇는다
function crossDrawing(dots, rEnd) {
  const b = B(10, 8, phaseSrc);
  b.line(0, 0, 4, 0);
  b.line(0, 1, 5, 1);
  b.line(0, 2, 6, 2);
  b.line(4, 0, 4, rEnd === undefined ? 5 : rEnd);
  b.line(5, 1, 5, 5);
  b.line(6, 2, 6, 5);
  b.part('load3:M', 4, 5, 'h');
  const d = b.out();
  d.dots = dots || [];
  return d;
}
{
  const dr = crossDrawing();
  const { r } = settle(dr, mDev);
  t('교차점: 세 상 선을 건너 내려 R→U · S→V · T→W 정회전 · 단락 없음', r.short === null && r.on.M === true && r.rotate.M === 'fwd');
  t('교차점: points 는 가로 쪽 | 세로 쪽', r.points['4,1'] === 'S|R' && r.points['4,2'] === 'T|R' && r.points['5,2'] === 'T|S');
  t('교차점: 건너가는 점이 아닌 점은 값 하나', r.points['4,0'] === 'R' && r.points['5,1'] === 'S' && r.points['6,2'] === 'T');
}
{
  const { r } = settle(crossDrawing(['4,1']), mDev);
  t('검은 점을 찍으면 이어져 단락', same(r.short, ['R', 'S']));
  const { r: r2 } = settle(crossDrawing(['4,1', '9,9', 'x']), mDev);
  t('검은 점: 선 네 칸이 아닌 점의 것은 효과 없음 · 있는 것은 효과 있음', same(r2.short, ['R', 'S']));
  const { r: r3 } = settle(crossDrawing(['0,5']), mDev);
  t('쓸모없는 검은 점은 계산에 영향 없음', r3.short === null && r3.on.M === true);
}
{
  const { r } = settle(crossDrawing([], 1), mDev);
  t('T자(선 세 칸)는 늘 이어짐: R 이 S 선에 닿으면 단락', same(r.short, ['R', 'S']));
}
{
  const dev = { M: { kind: 'motor3', dir: 'fwd' } };
  const b = B(8, 6, ['R', 'S']);
  b.line(0, 0, 2, 0).line(2, 0, 2, 3);
  b.line(0, 1, 4, 1);
  b.line(1, 2, 3, 2);
  b.part('load3:M', 2, 2, 'h');
  const dr = b.out();
  const { r } = settle(dr, dev);
  t('건너가는 점에 조각 끝(3상 부하 단자)이 닿으면 이어짐', r.points['2,2'] === 'R' && r.points['1,2'] === 'R' && r.points['3,2'] === 'R' && r.points['2,1'] === 'S|R');
  const dr2 = JSON.parse(JSON.stringify(dr));
  dr2.parts = [];
  const { r: r2 } = settle(dr2, dev);
  t('조각 끝이 없으면 같은 점이 건너감(4칸 → 가로 · 세로 따로)', r2.points['2,2'] === '|R' &&r2.points['1,2'] === null);
}
{
  const raw = { w: 6, h: 5, src: ['R', 'N'], wires: ['0,1,1,1', '1,1,2,1', '1,0,1,1', '1,1,1,2', '4,4,4,3'], parts: [], dots: ['1,1', '1,1', '1,2', '9,9', '4,4', 'x', 5, '-1,0'] };
  const before = JSON.stringify(raw);
  const out = N.clean(raw, { devices: {}, w: 6, h: 5 });
  t('clean: dots 정리(선 네 칸인 점만 · 중복 · 판 밖 · 깨진 꼴 제거) · 원본 그대로', same(out.dots, ['1,1']) && JSON.stringify(raw) === before);
  t('clean: dots 가 없으면 []', same(N.clean({ w: 3, h: 3 }, { devices: {} }).dots, []));
}

// ---------- (아) 전기 흐름 flow ----------
{
  const dr = lampCircuit(true);
  const { st } = settle(dr, lampDev);
  const r = N.apply(dr, lampDev, st, ['on', 'SW'], null);
  const fl = r.flow;
  t('flow 꼴: segs · parts(조각마다 극 수만큼)', typeof fl.segs === 'object' && fl.parts.length === dr.parts.length && fl.parts[0].length === 1 && fl.parts[1].length === 1);
  t('flow: R → 접점 → 램프 → N 방향', fl.segs['0,0,1,0'] === 1 && fl.parts[0][0] === 1 && fl.parts[1][0] === 1 && fl.segs['3,0,3,1'] === 1 && fl.segs['2,1,3,1'] === -1 && fl.segs['0,1,1,1'] === -1);
  const r2 = N.apply(dr, lampDev, st, ['off', 'SW'], null);
  t('flow: 스위치를 열면 흐름 없음', Object.keys(r2.flow.segs).length === 0 && same(r2.flow.parts, [[0], [0]]));
}
{
  // 열린 접점 뒤 막다른 갈래: R 선에서 갈라진 갈래 끝에 열린 접점이 있고 그 뒤로 선이 이어짐
  const b = B(8, 5, ['R', 'N']);
  b.line(0, 0, 3, 0);
  b.part('load:L', 3, 0, 'h');
  b.poly([4, 0], [4, 1], [0, 1]);
  b.line(1, 0, 1, 2);
  b.part('SW:a', 1, 2, 'v');
  b.line(1, 3, 3, 3);
  const dr = b.out();
  const { r } = settle(dr, lampDev);
  t('flow: 램프는 켜졌고 막다른 갈래(열린 접점 앞 · 뒤)에는 흐름 없음', r.on.L === true && r.flow.segs['0,0,1,0'] === 1 &&
    r.flow.segs['1,0,1,1'] === undefined && r.flow.segs['1,1,1,2'] === undefined && r.flow.parts[1][0] === 0 && r.flow.segs['1,3,2,3'] === undefined);
  t('flow: 막다른 갈래에도 전압은 있다(points 는 R)', r.points['1,2'] === 'R' && r.points['3,3'] === null);
}
{
  // 같은 묶음의 켜진 부하 둘: 각각의 길에 흐름
  const dev = { L1: { kind: 'lamp' }, L2: { kind: 'lamp' } };
  const b = B(8, 6, ['R', 'N']);
  b.line(0, 0, 2, 0);
  b.line(2, 0, 2, 2);
  b.part('load:L1', 2, 0, 'h');
  b.part('load:L2', 2, 2, 'h');
  b.line(2, 0, 2, 0);
  b.poly([3, 0], [4, 0], [4, 4]);
  b.line(3, 2, 4, 2);
  b.poly([0, 1], [0, 4], [4, 4]);
  const dr = b.out();
  const { r } = settle(dr, dev);
  t('flow: 같은 묶음의 켜진 부하 둘에 각각 흐름', r.on.L1 === true && r.on.L2 === true &&
    r.flow.segs['0,0,1,0'] === 1 && r.flow.segs['2,0,2,1'] === 1 && r.flow.segs['2,1,2,2'] === 1 &&
    same(r.flow.parts, [[1], [1]]) && r.flow.segs['4,0,4,1'] === 1 && r.flow.segs['4,3,4,4'] === 1 && r.flow.segs['3,2,4,2'] === 1);
}
{
  const dr = crossDrawing();
  const { r } = settle(dr, mDev);
  t('flow: 3상 모터 세 선 모두 모터 쪽(건너가는 점 포함)', same(r.flow.parts[0], [1, 1, 1]) &&
    r.flow.segs['4,0,4,1'] === 1 && r.flow.segs['4,1,4,2'] === 1 && r.flow.segs['4,4,4,5'] === 1 &&
    r.flow.segs['5,1,5,2'] === 1 && r.flow.segs['5,4,5,5'] === 1 && r.flow.segs['6,2,6,3'] === 1 && r.flow.segs['6,4,6,5'] === 1 &&
    r.flow.segs['3,1,4,1'] === 1 && r.flow.segs['4,1,5,1'] === 1 && r.flow.segs['4,2,5,2'] === 1 && r.flow.segs['5,2,6,2'] === 1);
}
{
  const dr = shortCircuit();
  const { st } = settle(dr, lampDev);
  const r = N.apply(dr, lampDev, st, ['on', 'SW'], null);
  t('flow: 단락이면 흐름 없음', r.short !== null && Object.keys(r.flow.segs).length === 0 && r.flow.parts.every(a => a.every(v => v === 0)));
  const r2 = N.apply(dr, lampDev, st, ['off', 'SW'], null);
  t('flow: 단락이 남아 있는 동안도 흐름 없음', Object.keys(r2.flow.segs).length === 0);
}
{
  // 사다리 판을 그림으로 옮긴 보온배식대: 켜진 부하 넷과 지나는 접점마다 흐름
  const dr = toDrawing(bm.layout);
  const st = N.initState(bm.devices, bm.env);
  N.settle(dr, bm.devices, st, null);
  const r = N.apply(dr, bm.devices, st, ['on', 'SW'], null);
  const idx = id => dr.parts.findIndex(p => p.s === id);
  t('flow: 보온배식대 히터 둘 · 램프 둘 · 직렬 접점 모두 R → N 방향 1', ['load:GL', 'load:H1', 'load:H2', 'load:RL', 'ELB:a', 'SW:a', 'FS:a', 'TC:b', 'FU:a'].every(s => r.flow.parts[idx(s)][0] === 1));
}

// ---------- (자) 검수 뒤 고친 것: 직렬 딱지 · 나란히 두 길 흐름 · 정리 크기 ----------
{
  const { r } = settle(lampCircuit(true), lampDev);
  t('직렬 아님: 스위치가 열려 한 끝이 빈 램프에는 series 없음', r.on.L === false && !r.series.L);
}
{
  // 스위치 뒤에 램프 둘이 나란히(둘 다 N 으로) — 스위치가 열려도 직렬이 아니다
  const dev = { SW: { kind: 'switch' }, L1: { kind: 'lamp' }, L2: { kind: 'lamp' } };
  const b = B(8, 6, ['R', 'N']);
  b.line(0, 0, 1, 0);
  b.part('SW:a', 1, 0, 'h');
  b.line(2, 0, 2, 2);
  b.part('load:L1', 2, 0, 'h');
  b.part('load:L2', 2, 2, 'h');
  b.poly([3, 0], [4, 0], [4, 4]);
  b.line(3, 2, 4, 2);
  b.poly([0, 1], [0, 4], [4, 4]);
  const dr = b.out();
  const { st, r } = settle(dr, dev);
  t('직렬 아님: 열린 스위치 뒤 나란히 붙은 램프 둘에 series 없음', !r.series.L1 && !r.series.L2 && r.on.L1 === false);
  const r2 = N.apply(dr, dev, st, ['on', 'SW'], null);
  t('나란히 램프 둘: 스위치를 켜면 둘 다 켜지고 series 없음', r2.on.L1 === true && r2.on.L2 === true && !r2.series.L1 && !r2.series.L2);
}
{
  // 부하 셋 직렬(R–L1–L2–L3–N): 단자 없는 이음점 둘을 건너도 셋 다 직렬
  const dev = { L1: { kind: 'lamp' }, L2: { kind: 'lamp' }, L3: { kind: 'lamp' } };
  const b = B(10, 4, ['R', 'N']);
  b.line(0, 0, 1, 0);
  b.part('load:L1', 1, 0, 'h');
  b.line(2, 0, 3, 0);
  b.part('load:L2', 3, 0, 'h');
  b.line(4, 0, 5, 0);
  b.part('load:L3', 5, 0, 'h');
  b.poly([6, 0], [6, 1], [0, 1]);
  const { r } = settle(b.out(), dev);
  t('부하 셋 직렬: 셋 다 series · 꺼짐', r.series.L1 === true && r.series.L2 === true && r.series.L3 === true && r.on.L2 === false);
}
{
  // 나란히 닫힌 두 길(짧은 길 · 긴 길)에 모두 흐름: R(0,0)–(1,0) 갈라짐 → 위 길 A 접점 · 아래로 돌아가는 길 B 접점 → (5,0) 합침 → 램프 → N
  const dev = { A: { kind: 'switch', default: true }, Bk: { kind: 'switch', default: true }, L: { kind: 'lamp' } };
  const b = B(10, 6, ['R', 'N']);
  b.line(0, 0, 2, 0);
  b.part('A:a', 2, 0, 'h');
  b.line(3, 0, 5, 0);
  b.poly([1, 0], [1, 3], [2, 3]);
  b.part('Bk:a', 2, 3, 'h');
  b.poly([3, 3], [5, 3], [5, 0]);
  b.part('load:L', 5, 0, 'h');
  b.poly([6, 0], [7, 0], [7, 5], [0, 5], [0, 1]);
  const dr = b.out();
  const { st, r } = settle(dr, dev);
  const pi = s => dr.parts.findIndex(p => p.s === s);
  t('나란히 두 길: 램프 켜짐', r.on.L === true);
  t('나란히 두 길: 짧은 길 접점 · 긴 길 접점 모두 흐름(→ 쪽)', r.flow.parts[pi('A:a')][0] === 1 && r.flow.parts[pi('Bk:a')][0] === 1);
  t('나란히 두 길: 긴 길의 선도 방향대로(내려감 · 오른쪽 · 올라감)', r.flow.segs['1,0,1,1'] === 1 && r.flow.segs['1,2,1,3'] === 1 &&
    r.flow.segs['3,3,4,3'] === 1 && r.flow.segs['5,2,5,3'] === -1 && r.flow.segs['5,0,5,1'] === -1);
  const r2 = N.apply(dr, dev, st, ['off', 'A'], null);
  t('나란히 두 길: 짧은 길을 열면 긴 길로만 흐름', r2.on.L === true && r2.flow.parts[pi('A:a')][0] === 0 && r2.flow.parts[pi('Bk:a')][0] === 1 &&
    r2.flow.segs['2,0,3,0'] === undefined && r2.flow.segs['3,0,4,0'] === undefined);
}
{
  const out = N.clean({ w: 100000, h: 100000, src: ['X', 'R', 'R', 'N'], wires: [], parts: [] }, { devices: {} });
  t('정리: 크기는 64 까지 · 단자는 R S T N 만 겹침 없이', out.w === 64 && out.h === 64 && same(out.src, ['R', 'N']));
  const out2 = N.clean({ w: 1, h: 'x', src: 'R' }, {});
  t('정리: 크기가 깨졌으면 2 이상 · 기본 단자', out2.w === 2 && out2.h === 12 && same(out2.src, ['R', 'N']));
}
{
  // 채점(runChecks)은 흐름을 구하지 않아도 결과가 같다 — 보온배식대 모범 답이 통과
  const dr = toDrawing(bm.layout);
  const rc = N.runChecks({ devices: bm.devices, env: bm.env, checks: bm.build.checks }, dr);
  t('채점: 흐름을 빼도 보온배식대 모범 그림 통과(검사 ' + bm.build.checks.length + '개)', bm.build.checks.length > 0 && rc.pass === true);
}

// ---------- (바) 큰 그림 ----------
{
  // 릴레이 12개가 차례로 붙는 회로: 줄마다 접점 5개 + 코일, 조각 72개, 점 40 × 24
  const devices = { SW: { kind: 'switch' } };
  const rungs = [];
  for (let i = 1; i <= 12; i++) {
    devices['R' + i] = { kind: 'relay' };
    const prev = i === 1 ? 'SW:a' : 'R' + (i - 1) + ':a';
    rungs.push({ slots: [{ c: prev, p: null }, { c: 'SW:a', p: null }, { c: 'SW:a', p: null }, { c: 'SW:a', p: null }, { c: 'SW:a', p: null }], loads: ['R' + i] });
  }
  const dr = N.fromLayout({ feed: [], rungs }, { w: 40, h: 24 });
  let ms = 0, r;
  for (let i = 0; i < 20; i++) {
    const st = N.initState(devices, {});
    N.settle(dr, devices, st, null);
    const t0 = process.hrtime.bigint();
    r = N.apply(dr, devices, st, ['on', 'SW'], null);
    const t1 = process.hrtime.bigint();
    ms += Number(t1 - t0) / 1e6;
  }
  console.log('큰 그림(점 ' + dr.w + '×' + dr.h + ' · 조각 ' + dr.parts.length + '개 · 릴레이 12개가 12걸음에 걸쳐 붙음) 한 번 settle 평균 ' + (ms / 20).toFixed(2) + 'ms');
  t('큰 그림: 12개 릴레이가 끝까지 붙고 안정됨', r.unstable === false && r.on.R12 === true && r.short === null);
  t('큰 그림: settle 한 번이 100ms 안', ms / 20 < 100);
}


// ---------- (차) fromLayout: 시험 파일에서 옮겨 왔어도 그림이 한 글자도 다르지 않다 ----------
{
  const layouts = [];
  for (const id of Object.keys(GOOD)) layouts.push([id, S.missionLayout(M[id], GOOD[id])]);
  for (const m of D.missions) layouts.push([m.id + ' 빈 판', S.missionLayout(m, {})]);
  layouts.push(['보온배식대', bm.layout]);
  D.walkin.forEach(w => layouts.push(['워크인 ' + w.id, w.layout]));
  const S4 = ['R', 'S', 'T', 'N'];
  const bad = layouts.filter(([, lay]) => !same(N.fromLayout(lay, { src: S4 }), toDrawingOld(lay, S4))).map(([n]) => n);
  t('fromLayout: src R S T N 판은 옛 모양 그대로 · 꼴만 v 3 · terms (0, i) (' + layouts.length + '개 판)', bad.length === 0 && layouts.every(([, lay]) => { const d = N.fromLayout(lay, { src: S4 }); return d.v === 3 && same(d.terms, S4.map((name, i) => ({ name, x: 0, y: i }))) && same(d.dots, []); }));
  const withSrc = N.fromLayout(bm.layout, { src: ['R', 'N'] });
  t('fromLayout: opts.src 를 줘도 기본과 같다', same(withSrc, N.fromLayout(bm.layout)));
  // ['R','N'] 새 모양(정본 18.3): v 3 · R (0,0) · N (0, 맨 아래 줄) 이 선이나 부품 끝에 닿음 · 위쪽 R 선 · 아래쪽 N 선이 가로로 있음
  const touch = (dr, x, y) => dr.wires.some(k => { const q = k.split(',').map(Number); return (q[0] === x && q[1] === y) || (q[2] === x && q[3] === y); }) ||
    dr.parts.some(p => (p.x === x && p.y === y) || (p.d === 'v' ? (p.x === x && p.y + 1 === y) : (p.x + 1 === x && p.y === y)));
  const badNew = [];
  layouts.forEach(([n, lay]) => {
    const dr = N.fromLayout(lay);
    const yN = dr.h - 1;
    const ok = dr.v === 3 && dr.src.join() === 'R,N' && same(dr.terms, [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: 0, y: yN }]) && same(dr.dots, []) &&
      touch(dr, 0, 0) && touch(dr, 0, yN) && dr.wires.includes('0,0,1,0') && (dr.parts.some(p => p.x === 1 && p.y === yN && p.d === 'h') || dr.wires.includes('0,' + yN + ',1,' + yN));
    if (!ok) badNew.push(n);
  });
  t('fromLayout: R N 판은 v 3 · R (0,0) · N (0, 맨 아래 줄) 이 선이나 부품 끝에 닿음 · R 선 · N 선이 가로(' + layouts.length + '개 판)', badNew.length === 0);
  {
    const lay = { feed: [], rungs: [{ slots: [{ c: 'SW:a', p: null }], loads: ['L'] }] };
    const dr = N.fromLayout(lay);
    t('fromLayout: R N 판 크기 — 기본 h = 접점 줄 수 + 위 · 아래 선 + 1 · 가지는 R 선에서 내려와 접점 → 부하 → N 선', dr.h === 4 && dr.parts.length === 2 &&
      same(dr.parts.map(p => [p.s, p.x, p.y, p.d]), [['SW:a', 1, 1, 'v'], ['load:L', 1, 2, 'v']]) && touch(dr, 1, 3) && dr.wires.includes('1,0,1,1') && dr.wires.includes('0,3,1,3'));
    const big = N.fromLayout(lay, { w: 16, h: 10 });
    t('fromLayout: opts.w · opts.h 는 그 크기(N 선은 맨 아래 줄), 자리가 모자라면 계산한 크기', big.w === 16 && big.h === 10 && same(big.terms[1], { name: 'N', x: 0, y: 9 }) && big.parts.find(p => p.s === 'load:L').y === 8 &&
      N.fromLayout(lay, { w: 1, h: 1 }).w === dr.w && N.fromLayout(lay, { w: 1, h: 1 }).h === dr.h);
    const two = N.fromLayout({ feed: ['ELB:a', 'SW:a'], rungs: lay.rungs }, { feedN: ['ELB:a'], w: 16, h: 10 });
    const ep = two.parts.filter(p => p.s === 'ELB:a');
    t('fromLayout: feed 는 R 선 위 가로 부품(사이 한 칸 띄움) · feedN 은 N 선 위 같은 x 가로 부품 · 가지는 그 오른쪽', ep.length === 2 && same(ep.map(p => [p.x, p.y, p.d]), [[1, 0, 'h'], [1, 9, 'h']]) &&
      same(two.parts.filter(p => p.s === 'SW:a' && p.d === 'h').map(p => [p.x, p.y]), [[3, 0]]) && two.parts.find(p => p.s === 'load:L').x === 5 && two.parts.find(p => p.s === 'load:L').y === 8);
  }
}

// ---------- (카) 컨트롤러 부품이 compile · clean 에서 살아남는다 ----------
const ctlDev = {
  TIC: { kind: 'ctrl', tag: 'TIC1', label: '컨트롤러' },
  COMP: { kind: 'out', ctrl: 'TIC', tag: 'COMP', label: '냉각 출력' },
  SV: { kind: 'valve', tag: 'SV', label: '전자변' },
  BZ: { kind: 'buzzer', tag: 'B/Z', label: '부저' },
  U1: { kind: 'unit', tag: 'U1', label: '전원 장치' }
};
{
  const lay = { feed: [], rungs: [{ slots: [], loads: ['TIC'] }, { slots: [{ c: 'COMP:a', p: null }], loads: ['SV'] }, { slots: [], loads: ['BZ'] }, { slots: [], loads: ['U1'] }] };
  const dr = N.fromLayout(lay);
  const cl = N.clean(dr, { devices: ctlDev });
  t('clean: out(a) · ctrl · valve · buzzer · unit 조각이 살아남는다', same(cl.parts.map(p => p.s), dr.parts.map(p => p.s)) && cl.parts.length === 5);
  const clB = N.clean({ w: 6, h: 4, wires: [], parts: [{ s: 'COMP:b', x: 1, y: 1, d: 'h' }, { s: 'COMP:a', x: 3, y: 1, d: 'h' }] }, { devices: ctlDev });
  t('clean: out 의 b접점은 버린다', clB.parts.length === 1 && clB.parts[0].s === 'COMP:a');
  const st = N.initState(ctlDev, {});
  const r0 = N.settle(dr, ctlDev, st, null);
  t('compile: 컨트롤러 · 부저 · 전원 장치는 전기가 오면 켜지고, 출력은 닫기 전에는 전자변이 꺼짐', r0.on.TIC === true && r0.on.BZ === true && r0.on.U1 === true && r0.on.SV === false);
  const r1 = N.apply(dr, ctlDev, st, ['on', 'COMP'], null);
  t('settle: 컨트롤러가 켜진 뒤 출력을 닫으면 전자변이 켜짐(ctrl 도 코일처럼 state.coil)', r1.on.SV === true && st.coil.TIC === true && r1.active.COMP === true);
  const r2 = N.apply(dr, ctlDev, st, ['off', 'COMP'], null);
  t('출력을 열면 전자변이 꺼짐', r2.on.SV === false);
}

// ---------- (타) tableRunner · runTable ----------
const WK = D.walkin;
function stageTask(w, k) {
  const sts = w.stages.slice(0, k + 1);
  return {
    devices: w.devices, env: w.env, envLabels: w.envLabels,
    inputs: [].concat(...sts.map(x => x.inputs)), loads: [].concat(...sts.map(x => x.loads)),
    expect: sts[k].expect, explain: sts[k].explain
  };
}
function stageLayout(w, k, drop) {
  const allowed = [].concat(...w.stages.slice(0, k + 1).map(x => x.loads));
  const rungs = JSON.parse(JSON.stringify(w.layout.rungs)).filter(rg => rg.loads.every(l => allowed.includes(l)));
  if (drop != null) rungs[drop[0]].slots.splice(drop[1], 1);
  return { feed: w.layout.feed.slice(), rungs };
}
for (const w of WK) {
  for (let k = 0; k < 3; k++) {
    const task = stageTask(w, k);
    const lay = stageLayout(w, k);
    const a = S.runTable(task, lay);
    const b = N.runTable(task, N.fromLayout(lay));
    t('표 채점: 사다리 ↔ 그림 같은 결과 · 모범 ' + w.id + ' ' + (k + 1) + '단계', a.pass === true && b.pass === true);
    let diffs = 0, cnt = 0;
    lay.rungs.forEach((rg, ri) => rg.slots.forEach((sl, si) => {
      const l2 = stageLayout(w, k, [ri, si]);
      const l2k = l2.rungs.length === lay.rungs.length ? l2 : null;
      if (!l2k) return;
      const x = S.runTable(task, l2), y = N.runTable(task, N.fromLayout(l2));
      cnt++;
      if (x.pass !== y.pass || x.at !== y.at || x.message !== y.message) diffs++;
    }));
    t('표 채점: 사다리 ↔ 그림 pass · 처음 어긋난 at · 문장이 같다(접점 하나씩 뺀 판 ' + cnt + '개) ' + w.id + ' ' + (k + 1) + '단계', cnt > 0 && diffs === 0);
  }
}
{
  // step(n): 끊어 돌려도 같은 결과, 끝나기 전에는 null
  const w = WK[0], task = stageTask(w, 0), dr = N.fromLayout(stageLayout(w, 0));
  const run = N.tableRunner(task, dr);
  let r = run.step(10), steps = 1;
  const early = r;
  while (!r) { r = run.step(10); steps++; }
  t('tableRunner: step(10) 은 끝나기 전 null, 끝나면 { pass: true }', early === null && r.pass === true && steps === Math.ceil(128 / 10));
}

// 세로 부품 이름 상자(draw.js renderContent 와 같은 자리: 부품 가운데에서 오른쪽 +16px, 폭은 한글 11 · 그 밖 6.4) · 부품 몸통(칸 가운데 ±11) · 선
// 모범 그림의 글자가 옆 가지 선 · 부품 · 다른 이름과 겹치지 않는지 잰다(칸 32px)
function labelOverlaps(model, devices, only) {
  const STEP = 32, bad = [];
  const polesOf = p => {
    const c = p.s.split(':'), k = c[c.length - 1], dv = devices[c[0]];
    if (p.s.startsWith('load3:')) return 0;
    if (k === 'm') return 3;
    return k === 'a' && dv && dv.kind === 'switch' && dv.poles >= 2 ? dv.poles : 1;
  };
  const names = [], bodies = [];
  model.parts.forEach((p, i) => {
    const n = polesOf(p);
    for (let k = 0; k < n; k++) {
      const cx = p.d === 'v' ? (p.x + k + 0) * STEP : (p.x + 0.5) * STEP, cy = p.d === 'v' ? (p.y + 0.5) * STEP : (p.y + k) * STEP;
      bodies.push({ i, x1: cx - 11, x2: cx + 11, y1: cy - 11, y2: cy + 11 });
    }
    if (p.d !== 'v' || n === 0 || (only && !only(p))) return;
    const w = N.nameWidth(p.s, devices);
    if (!w) return;
    const cx = (p.x + n - 1) * STEP, cy = (p.y + 0.5) * STEP;
    names.push({ i, s: p.s, x1: cx + 16, x2: cx + 16 + w, y1: cy - 5, y2: cy + 6 });
  });
  const hit = (a, b) => Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1) > 0 && Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1) > 0;
  names.forEach((a, ai) => {
    names.forEach((b, bi) => { if (bi > ai && hit(a, b)) bad.push(a.s + ' ↔ ' + b.s + ' (이름끼리)'); });
    bodies.forEach(q => { if (q.i !== a.i && hit(a, q)) bad.push(a.s + ' ↔ ' + model.parts[q.i].s + ' (몸통)'); });
    model.wires.forEach(k => {
      const [x1, y1, x2, y2] = k.split(',').map(Number);
      const wr = { x1: x1 * STEP, x2: Math.max(x2 * STEP, x1 * STEP + 0.01), y1: y1 * STEP, y2: Math.max(y2 * STEP, y1 * STEP + 0.01) };
      if (hit(a, wr)) bad.push(a.s + ' ↔ 선 ' + k);
    });
  });
  return bad;
}

// ---------- (파) 자유 형식 자료: pieces · basic · equip ----------
const SYMS = ['contact-a', 'contact-b', 'sensor', 'push', 'coil', 'timer', 'lamp', 'heater', 'motor', 'breaker', 'switch', 'fuse', 'valve', 'buzzer', 'ctrl', 'unit'];
function goodPieces(list) {
  return list.every(p => typeof p.s === 'string' && SYMS.includes(p.sym) && typeof p.text === 'string' && typeof p.sub === 'string' &&
    typeof p.part === 'string' && typeof p.partLabel === 'string' && Number.isInteger(p.poles) && p.poles >= 1);
}
{
  const dv = { Q: { kind: 'switch', poles: 3, label: '차단기' }, K: { kind: 'relay', main: 3, label: '마그네트' }, OL: { kind: 'trip', main: 3, label: '열동' }, M: { kind: 'motor3', label: '모터' }, T: { kind: 'timer', label: '타이머' }, X: { kind: 'ctrl', label: '컨트롤러' }, O: { kind: 'out', ctrl: 'X', label: '출력' }, L: { kind: 'lamp', label: '램프' } };
  const ps = DD.pieces(dv, ['Q:a', 'K:a', 'K:b', 'K:m', 'OL:m', 'OL:b', 'O:a'], ['K', 'M', 'T', 'X', 'L']);
  const by = Object.fromEntries(ps.map(p => [p.s, p]));
  t('pieces: 다극 차단기 · 주접점 · 3상 부하 · 코일 · 본체 · 출력 조각 꼴', goodPieces(ps) && by['Q:a'].sym === 'breaker' && by['Q:a'].text === '3극' && by['Q:a'].poles === 3 &&
    by['K:m'].poles === 3 && by['OL:m'].sub === '늘 통함' && by['load3:M'].poles === 3 && by['load:K'].text === '코일' && by['load:T'].text === '코일' &&
    by['load:X'].sym === 'ctrl' && by['load:X'].text === '본체' && by['O:a'].sym === 'contact-a' && by['K:a'].text === 'a접점' && by['load:L'].text === '부하');
}
for (const m of D.missions) {
  const bs = DD.basic(m);
  const have = new Set(bs.pieces.map(p => p.s));
  const needs = [...m.tray, ...m.rungs.flatMap(r => r.loads.map(id => 'load:' + id))];
  t('basic(' + m.id + '): 꼴 · 부품 상자에 tray 와 부하가 다 있다', bs.src.join() === 'R,N' && bs.v === 3 && bs.w === 16 && bs.h === 10 && goodPieces(bs.pieces) && needs.every(c => have.has(c)) &&
    bs.task.checks === m.checks && same(bs.controls, m.controls));
  const dr = N.fromLayout(S.missionLayout(m, GOOD[m.id]));
  t('basic(' + m.id + '): 모범 그림이 runChecks 통과', N.runChecks(bs.task, dr).pass === true);
  t('basic(' + m.id + '): 답 · 해설용 model 이 runChecks 통과', !!bs.model && N.runChecks(bs.task, bs.model).pass === true);
  // 학습자가 답 그림을 칸 그대로 자기 판(16 × 10)에 옮겨 그려도 잘리는 것 없이 통과해야 한다(2026-12-04 검수: m5 가 9 × 12 로 넘쳤음)
  if (bs.model) {
    const onBoard = N.clean(bs.model, { devices: bs.devices, pieces: bs.pieces.map(p => p.s), w: bs.w, h: bs.h, src: bs.src });
    t('basic(' + m.id + '): 답 그림이 학습자 판 ' + bs.w + ' × ' + bs.h + ' 에 그대로 들어가고 통과', bs.model.w <= bs.w && bs.model.h <= bs.h &&
      onBoard.parts.length === bs.model.parts.length && onBoard.wires.length === bs.model.wires.length && N.runChecks(bs.task, onBoard).pass === true);
  }
}
{
  const eq = DD.equip(bm);
  t('equip(bm): 꼴 · 모범 그림이 runChecks 통과', goodPieces(eq.pieces) && eq.src.join() === 'R,N' && eq.task.checks.length === 65 && bm.build.checks.length === 64 && eq.v === 3 && eq.model.v === 3 && eq.model.w === 16 && eq.model.h === 10 && N.runChecks(eq.task, eq.model).pass === true);
}

{
  // 기초 8개 · 보온배식대: 모범 그림 v 3 · 16 × 10 · R (0,0) · N (0, 맨 아래 줄) · 학습자 판 옵션으로 정리해도 통과(정본 18.3)
  const eq0 = DD.equip(bm);
  const all = D.missions.map(m => ({ n: m.id, b: DD.basic(m) })).concat([{ n: '보온배식대', b: eq0 }]);
  const bad = all.filter(({ b }) => {
    const mdl = b.model, onBoard = N.clean(mdl, { devices: b.devices, pieces: b.pieces.map(p => p.s), w: b.w, h: b.h, src: b.src });
    return !(b.v === 3 && mdl.v === 3 && mdl.w === 16 && mdl.h === 10 && onBoard.v === 3 && N.runChecks(b.task, onBoard).pass === true &&
      same(mdl.terms, [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: 0, y: 9 }]) && same(onBoard.terms, mdl.terms) && same(mdl.dots, []));
  });
  t('기초 8개 · 보온배식대: 모범 그림 v 3 · 16 × 10 · R (0,0) · N (0, 9) · clean 을 거쳐도 단자째 통과' + (bad.length ? ' — ' + bad.map(x => x.n).join() : ''), D.missions.length === 8 && bad.length === 0);
  const yMax = m => Math.max(...m.parts.map(p => p.y + (p.d === 'v' ? 1 : 0)), ...m.wires.map(k => +k.split(',')[3]));
  t('기초 8개 · 보온배식대: N 단자 y 가 그림의 맨 아래 줄(어느 부품 · 선도 그 아래로 안 간다) · 위쪽 R 선 · 아래쪽 N 선', all.every(({ b }) => yMax(b.model) === b.model.terms[1].y &&
    b.model.wires.includes('0,0,1,0') && (b.model.wires.includes('0,9,1,9') || b.model.parts.some(p => p.x === 1 && p.y === 9 && p.d === 'h'))));
  t('기초 8개 · 보온배식대: 모든 부하가 같은 높이(N 선 바로 위 줄)', all.every(({ b }) => { const ys = b.model.parts.filter(p => p.s.startsWith('load:')).map(p => p.y); return ys.length > 0 && ys.every(y => y === 8); }));
  t('기초 8개 · 보온배식대: 접점은 가로(공통 접점) 또는 세로(가지) 부품 · 부하는 세로', all.every(({ b }) => b.model.parts.every(p => p.s.startsWith('load:') ? p.d === 'v' : (p.y === 0 || p.y === 9 ? p.d === 'h' : p.d === 'v'))));
  const ov = all.map(({ n, b }) => [n, labelOverlaps(b.model, b.devices)]).filter(([, l]) => l.length);
  t('기초 8개 · 보온배식대: 세로 부품 이름이 다른 이름 · 몸통 · 옆 가지 선과 겹치지 않는다' + (ov.length ? ' — ' + JSON.stringify(ov) : ''), ov.length === 0);
  // 겹침 시험이 정말 겹침을 잡는지: 가지 두 개를 한 칸으로 붙이면 걸린다
  const squeezed = JSON.parse(JSON.stringify(DD.basic(D.missions.find(m => m.id === 'm8')).model));
  squeezed.parts.forEach(p => { if (p.x >= 4) p.x -= 3; });
  t('겹침 시험: 가지를 이름 폭보다 좁게 붙인 그림은 겹침으로 잡힌다', labelOverlaps(squeezed, DD.basic(D.missions.find(m => m.id === 'm8')).devices).length > 0);
  // 문장(정본 19.3): 빈칸 넣기 · 그리기 판 모두 「위쪽 R 전원선」. 「왼쪽 세로선」은 어디에도 없다
  const eqT = DD.equip(bm);
  const fails = eqT.task.checks.map(c => c.fail || '');
  t('보온배식대: 그리기 · 빈칸 넣기 문장 모두 「위쪽 R 전원선」 · 「왼쪽 세로선」이 남지 않는다', fails.every(f => !f.includes('왼쪽 세로선')) && new Set(fails.filter(f => f.includes('위쪽 R 전원선'))).size === 4 &&
    bm.build.checks.every(c => !(c.fail || '').includes('왼쪽 세로선')) && new Set(bm.build.checks.map(c => c.fail || '').filter(f => f.includes('위쪽 R 전원선'))).size === 4 && fails.includes('차단기가 내려가 있는데 전원램프가 켜져 있습니다. 차단기는 위쪽 R 전원선에 넣으세요.'));
  t('보온배식대: 그리기 checks = 빈칸 넣기 checks 그대로(같은 순서) + 끝에 isolate 1개', eqT.task.checks.length === bm.build.checks.length + 1 &&
    bm.build.checks.every((c, i) => eqT.task.checks[i] === c) && Array.isArray(eqT.task.checks[eqT.task.checks.length - 1].isolate));
  // 보온배식대: 모범 그림이 isolate 검사까지 통과 · N 쪽(또는 R 쪽)만 선으로 바꾼 그림은 isolate 문장으로 떨어짐
  const eq = DD.equip(bm);
  const wireOf = (p) => p.d === 'v' ? p.x + ',' + p.y + ',' + p.x + ',' + (p.y + 1) : p.x + ',' + p.y + ',' + (p.x + 1) + ',' + p.y;
  const without = (pick) => {
    const m = JSON.parse(JSON.stringify(eq.model));
    const p = m.parts.find(pick);
    m.parts = m.parts.filter(q => q !== p);
    m.wires.push(wireOf(p));
    return m;
  };
  const isoMsg = eq.task.checks[eq.task.checks.length - 1].fail;
  const noN = without(p => p.s === 'ELB:a' && p.y === eq.model.h - 1);
  const noR = without(p => p.s === 'ELB:a' && p.y === 0);
  const rN = N.runChecks(eq.task, noN), rR = N.runChecks(eq.task, noR);
  t('보온배식대: 모범 그림에 ELB 접점이 R 선 위 · N 선 위 같은 x 에 하나씩 있다', eq.model.parts.filter(p => p.s === 'ELB:a').map(p => p.x + ',' + p.y).sort().join(' ') === '1,0 1,9' && eq.pieces.some(p => p.s === 'ELB:a' && p.text === '접점' && p.sub === 'R · N 에 하나씩'));
  t('보온배식대: N 쪽 누전차단기 접점을 선으로 바꾸면 isolate 문장으로 떨어짐', rN.pass === false && rN.message === isoMsg && rN.failedIndex === eq.task.checks.length - 1);
  t('보온배식대: R 쪽만 선으로 바꿔도 isolate 문장으로 떨어짐', rR.pass === false && rR.message === isoMsg);
  // 문장 없이 isolate 만 둔 check 는 기본 문장(undefined 가 아니라)
  const last = eq.task.checks.length - 1;
  const noMsgTask = Object.assign({}, eq.task, { checks: eq.task.checks.map((c, i) => i === last ? Object.assign({}, c, { fail: undefined }) : c) });
  const rD = N.runChecks(noMsgTask, noN);
  t('isolate 문장이 없으면 기본 문장으로 떨어짐', rD.pass === false && rD.failedIndex === last && typeof rD.message === 'string' && rD.message.length > 0);
}
{
  // termPoints · clean 의 v 지키기 · reach
  // termPoints v 3: terms 그대로. 이름 R S T N 만 · 이름 겹침 버림 · 점 겹침 버림 · 정수 아님 버림 · w h 가 있으면 판 밖 버림
  t('termPoints: v 3 은 terms 그대로(순서 그대로, 판 크기 없으면 판 밖 검사 안 함)', same(N.termPoints({ v: 3, terms: [{ name: 'N', x: 0, y: 9 }, { name: 'R', x: 5, y: 2 }] }), [{ name: 'N', x: 0, y: 9 }, { name: 'R', x: 5, y: 2 }]) &&
    same(N.termPoints({ v: 3, w: 16, h: 10, terms: [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: 0, y: 9 }] }), [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: 0, y: 9 }]));
  t('termPoints: v 3 은 src 를 보지 않는다 · terms 가 없으면 단자 없음', same(N.termPoints({ v: 3, src: ['R', 'S', 'T', 'N'], terms: [{ name: 'R', x: 3, y: 1 }] }), [{ name: 'R', x: 3, y: 1 }]) && same(N.termPoints({ v: 3, src: ['R', 'N'] }), []) &&
    same(N.termPoints({ v: 3, terms: 'x' }), []));
  t('termPoints: v 3 은 R S T N 이 아닌 이름 · 같은 이름 · 같은 점 · 정수 아닌 자리 · 판 밖(w h 가 있을 때)을 버린다', same(N.termPoints({ v: 3, w: 6, h: 4, terms: [
    { name: 'X', x: 1, y: 1 }, { name: 'R', x: 0, y: 0 }, { name: 'R', x: 2, y: 2 }, { name: 'S', x: 0, y: 0 }, { name: 'T', x: 1.5, y: 1 }, { name: 'N', x: 6, y: 0 }, { name: 'N', x: 0, y: 4 }, { name: 'N', x: -1, y: 0 }, null, 'x', { name: 'N', x: 5, y: 3 }
  ] }), [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: 5, y: 3 }]));
  t('termPoints: 옛 꼴(v 1 · v 없음 · v 2)은 17.3 규칙 그대로', same(N.termPoints({ v: 2, w: 12, src: ['R', 'N'] }), [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: 11, y: 0 }]) &&
    same(N.termPoints({ v: 1, w: 12, src: ['R', 'N'] }), [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: 0, y: 1 }]) && same(N.termPoints({ w: 12, src: ['R', 'N'] }), N.termPoints({ v: 1, w: 12, src: ['R', 'N'] })) &&
    same(N.termPoints({ v: 2, w: 12, src: ['R', 'S', 'T', 'N'] }).map(q => [q.x, q.y]), [[0, 0], [0, 1], [0, 2], [0, 3]]));
  // clean: 늘 v 3. 옛 그림(v 1 · v 2)은 그 그림 자신의 w · v · src 로 구한 자리에 단자를 놓는다
  const cv = N.clean({ v: 2, w: 12, h: 4, src: ['R', 'N'] }, { devices: {}, w: 16, h: 10, src: ['R', 'N'] });
  t('clean: 늘 v 3 (v 1 · v 2 · v 3 · v 없음 · null 모두)', [{ v: 1, w: 6, h: 4 }, { v: 2, w: 6, h: 4 }, { v: 3, w: 6, h: 4, terms: [] }, { w: 6, h: 4 }, null, '엉터리'].every(d => N.clean(d).v === 3 && N.clean(d, { v: 1 }).v === 3));
  t('clean: 옛 v 2 그림(w 12 · R N)은 R (0,0) · N (11,0) 에 단자를 놓는다(옵션 판 크기가 더 커도 그림 자신의 w 로)', same(cv.terms, [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: 11, y: 0 }]) && cv.w === 16 && cv.h === 10);
  t('clean: 옛 v 1 그림은 src 순서대로 왼쪽 세로 (0, i) · v 없는 그림도 같다', same(N.clean({ v: 1, w: 6, h: 4, src: ['R', 'S', 'T', 'N'] }, { devices: {}, src: ['R', 'S', 'T', 'N'] }).terms, [{ name: 'R', x: 0, y: 0 }, { name: 'S', x: 0, y: 1 }, { name: 'T', x: 0, y: 2 }, { name: 'N', x: 0, y: 3 }]) &&
    same(N.clean({ w: 6, h: 4 }, { devices: {} }).terms, [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: 0, y: 1 }]));
  t('clean: opts.src 에 없는 이름의 단자는 버린다(옛 그림도 v 3 그림도)', same(N.clean({ v: 1, w: 6, h: 4, src: ['R', 'S', 'T', 'N'] }, { devices: {}, src: ['R', 'N'] }).terms, [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: 0, y: 3 }]) &&
    same(N.clean({ v: 3, w: 6, h: 4, terms: [{ name: 'R', x: 0, y: 0 }, { name: 'S', x: 0, y: 1 }] }, { devices: {}, src: ['R', 'N'] }).terms, [{ name: 'R', x: 0, y: 0 }]));
  t('clean: 판 밖 단자 · 점이 겹친 단자 · 이름이 겹친 단자는 버린다', same(N.clean({ v: 3, w: 8, h: 6, terms: [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: 9, y: 0 }, { name: 'S', x: 0, y: 0 }, { name: 'R', x: 1, y: 1 }, { name: 'T', x: 2, y: 9 }] }, { devices: {}, w: 6, h: 4, src: ['R', 'S', 'T', 'N'] }).terms, [{ name: 'R', x: 0, y: 0 }]) &&
    same(N.clean({ v: 3, w: 8, h: 6, terms: [{ name: 'N', x: 7, y: 5 }] }, { devices: {}, w: 6, h: 4 }).terms, []));
  t('clean: v 3 그림의 단자는 옵션에 판 크기가 안 닿아도 그대로 남고 한 번 더 정리해도 같다', same(N.clean({ v: 3, w: 16, h: 10, src: ['R', 'N'], terms: [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: 0, y: 9 }], wires: [], parts: [], dots: [] }, { devices: {} }).terms, [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: 0, y: 9 }]) &&
    same(N.clean(N.clean(cv, { devices: {}, w: 16, h: 10, src: ['R', 'N'] }), { devices: {}, w: 16, h: 10, src: ['R', 'N'] }), cv));
  const dv = { SW: { kind: 'switch', label: '스위치' }, L: { kind: 'lamp', label: '램프' } };
  const dr = N.fromLayout({ feed: [], rungs: [{ slots: [{ c: 'SW:a', p: null }], loads: ['L'] }] });
  const st = N.initState(dv, {});
  const r0 = N.settle(dr, dv, st, null);
  t('solve: reach — 스위치가 꺼지면 N 쪽만, 켜지면 R · N 이 나온다', same(r0.reach.L, ['N']) &&
    (() => { const s2 = N.initState(dv, {}); N.apply(dr, dv, s2, ['on', 'SW'], null); return same(N.settle(dr, dv, s2, null).reach.L.slice().sort(), ['N', 'R']); })());
}

// ---------- (하) 워크인 자유 형식 ----------
const SPEC = {};
for (const id of ['cs', 'ds']) SPEC[id] = DD.walkin(id);
t('walkin: 자료 꼴(단계 4개 · 모범 그림 4장 · 판 40 × 24 · 단자 R S T N)', ['cs', 'ds'].every(id => {
  const w = SPEC[id];
  return w.stages.length === 4 && w.models.length === 4 && w.model === w.models[3] && w.w === 40 && w.h === 24 && w.src.join() === 'R,S,T,N' &&
    w.stages.every(st => goodPieces(st.pieces) && Array.isArray(st.controls) && st.task.mode === 'draw' && st.rules.length > 0 && st.goal && st.learn) &&
    w.read.length > 5 && w.diff.length > 5 && w.devices.NFB.poles === 2;
}));
t('walkin: 없는 도면은 null', DD.walkin('zz') === null);
t('walkin: 부품 상자 · 조작이 단계마다 늘어난다', ['cs', 'ds'].every(id => {
  const sts = SPEC[id].stages;
  return sts.every((st, k) => k === 0 || (st.pieces.length > sts[k - 1].pieces.length && st.controls.length >= sts[k - 1].controls.length));
}));
t('walkin: ④ 주회로 부품 · 부하', SPEC.cs.devices.MB.poles === 3 && SPEC.ds.devices.MB.poles === 4 && SPEC.cs.devices.WL !== undefined && SPEC.ds.devices.WL.color === 'white' &&
  SPEC.cs.stages[3].task.loads.includes('WL') && SPEC.ds.stages[3].task.loads.filter(l => l === 'WL').length === 1 && SPEC.cs.devices.C.dir === 'fwd' && SPEC.cs.devices.DH.dir === undefined &&
  SPEC.cs.stages[3].task.after.length === 5 && SPEC.cs.stages[3].pieces.some(p => p.s === 'C52:m' && p.poles === 3) && SPEC.cs.stages[3].pieces.some(p => p.s === 'load3:C'));
for (const id of ['cs', 'ds']) {
  const w = SPEC[id];
  for (let k = 0; k < 4; k++) {
    const r = N.runTable(w.stages[k].task, w.models[k]);
    t('워크인 ' + id + ': 모범 그림 ' + (k + 1) + ' 이 단계 ' + (k + 1) + ' 통과' + (r.pass ? '' : ' — ' + r.message), r.pass === true);
  }
  for (let k = 0; k < 3; k++) {
    const r = N.runTable(w.stages[k + 1].task, w.models[k]);
    t('워크인 ' + id + ': 모범 그림 ' + (k + 1) + ' 은 단계 ' + (k + 2) + ' 에서 떨어진다', r.pass === false && typeof r.message === 'string' && r.message.length > 0);
  }
  // ①~③ 은 R · N 만 놓고도 넘어간다(전원 넣기 · 채점 전에 요구하는 단자 = 단계의 terms)
  t('워크인 ' + id + ': 단계가 요구하는 단자 ①~③ R · N, ④ R · S · T · N', w.stages.every((st, k) => Array.isArray(st.terms) && st.terms.join() === (k < 3 ? 'R,N' : 'R,S,T,N')));
  for (let k = 0; k < 3; k++) {
    const m = JSON.parse(JSON.stringify(w.models[k]));
    m.terms = m.terms.filter(x => x.name === 'R' || x.name === 'N');
    const r = N.runTable(w.stages[k].task, N.clean(m, { devices: w.devices, w: w.w, h: w.h, src: w.src }));
    t('워크인 ' + id + ': 모범 그림 ' + (k + 1) + ' 은 S · T 단자 없이도 단계 ' + (k + 1) + ' 통과' + (r.pass ? '' : ' — ' + r.message), r.pass === true);
  }
  const clean = N.clean(w.models[3], { devices: w.devices, w: w.w, h: w.h, src: w.src });
  t('워크인 ' + id + ': 모범 그림 ④ 가 정리(clean)를 거쳐도 그대로', same(clean.parts, w.models[3].parts) && same(clean.wires.slice().sort(), w.models[3].wires.slice().sort()) && same(clean.dots, []));
  // 정본 18.3: 모범 그림 네 장 모두 v 3 · 단자 R S T N 이 (0,0..3) · 판 안에 다 들어감 · 제어 회로는 주회로 아래(NFB 가 12 줄) · 제어 회로 이름 글자가 안 겹침
  w.models.forEach((m, k) => {
    const nfb = m.parts.find(p => p.s === 'NFB:a');
    const right = Math.max(...m.parts.map(p => { const wd = N.nameWidth(p.s, w.devices); return p.s.startsWith('load3:') ? (p.x + 2) * 32 + 12 : p.d === 'v' ? p.x * 32 + 16 + wd : (p.x + 1) * 32; }));
    const ctlOv = labelOverlaps(m, w.devices, p => p.y >= 12);
    t('워크인 ' + id + ': 모범 그림 ' + (k + 1) + ' — v 3 · ' + m.w + ' × ' + m.h + ' · 단자 R S T N (0,0..3) · 제어 회로는 주회로 아래 · 판 안 · 제어 회로 글자 겹침 0' + (ctlOv.length ? ' — ' + ctlOv.join(' / ') : ''),
      m.v === 3 && m.w === w.w && m.h === w.h && same(m.terms, [{ name: 'R', x: 0, y: 0 }, { name: 'S', x: 0, y: 1 }, { name: 'T', x: 0, y: 2 }, { name: 'N', x: 0, y: 3 }]) && same(m.dots, []) &&
      !!nfb && nfb.y === 12 && nfb.d === 'h' && m.parts.every(p => p.x >= 0 && p.y >= 0 && p.x < m.w && p.y < m.h) &&
      m.parts.filter(p => p.s.startsWith('load:') && p.y >= 12).every(p => p.y === Math.max(...m.parts.filter(q => q.s.startsWith('load:') && q.y >= 12).map(q => q.y))) &&
      (right - 48) / 32 + 1 <= m.w && ctlOv.length === 0);
  });
  const pieceNames = new Set(w.stages[3].pieces.map(p => p.s));
  t('워크인 ' + id + ': 모범 그림 ④ 의 조각이 모두 ④ 부품 상자에 있다(NFB 2극 · 메인 차단기 · 주접점 포함)', w.models[3].parts.every(p => pieceNames.has(p.s)));
}

// 틀린 그림 5개 (정본 16절)
const WRONG_SHORT_SW = { cs: 'SW1:a', ds: 'LOCK:a' };
for (const id of ['cs', 'ds']) {
  const w = SPEC[id];
  const task = w.stages[3].task;
  const cName = '압축기 모터(C)';
  let r = N.runTable(task, DD._model(id, { nFrom: 'S' }));
  t('틀린 그림 ' + id + ': 제어 전원을 R–S 에 걸면 과전압 문장', r.pass === false && r.message.includes('380V 가 걸립니다. 이 부품은 220V 입니다. 한쪽 끝을 N 에 이으세요.'));
  r = N.runTable(task, DD._model(id, { perm: [1, 0, 2] }));
  t('틀린 그림 ' + id + ': 압축기 모터 두 상을 바꾸면 역회전 문장', r.pass === false && r.message === cName + '이 거꾸로 돕니다. 두 상이 바뀌어 있습니다.');
  r = N.runTable(task, DD._model(id, { no51: 'C' }));
  t('틀린 그림 ' + id + ': 51C 주회로 소자를 빼면 정해진 문장', r.pass === false && r.message === cName + ' 앞에 51C 의 주회로 소자가 세 상 모두 들어 있는지 보세요.');
  r = N.runTable(task, DD._model(id, { noPhase: 2 }));
  t('틀린 그림 ' + id + ': 모터에 두 상만 이으면 결상 문장', r.pass === false && r.message === cName + '에 두 상만 닿습니다(결상). U · V · W 에 R · S · T 가 하나씩 오게 하세요.');
  r = N.runTable(task, DD._model(id, { shortWith: WRONG_SHORT_SW[id] }));
  t('틀린 그림 ' + id + ': 제어 회로 R 과 N 을 접점 하나로 이으면 단락 문장', r.pass === false && r.message.startsWith('차단기가 떨어집니다. ') && r.message.includes('R 과 N 이 부하 없이 바로 이어졌습니다(단락).'));
  // 2P 차단기의 한 극만 R 에 걸고 N 은 차단기를 거치지 않게
  const dev1 = JSON.parse(JSON.stringify(w.devices));
  delete dev1.NFB.poles;
  const m1 = JSON.parse(JSON.stringify(w.models[3]));
  const nfb = m1.parts.find(p => p.s === 'NFB:a');
  m1.wires.push(nfb.x + ',' + (nfb.y + 1) + ',' + (nfb.x + 1) + ',' + (nfb.y + 1));
  const rr = N.runTable(Object.assign({}, task, { devices: dev1 }), m1);
  t('2P 차단기 한 극만 R 에 걸고 N 은 거치지 않으면 차단기 isolate 문장으로 떨어진다 ' + id, rr.pass === false && rr.message.startsWith('제어 전원 차단기를 내려도 전기가 이어진 부하가 있습니다.') && rr.after === 4);
  // N 극 옆으로 돌아가는 선(극 왼쪽 점 → 한 칸 아래 → 오른쪽 점)을 더한 모범 그림
  const m2 = JSON.parse(JSON.stringify(w.models[3]));
  const nf = m2.parts.find(p => p.s === 'NFB:a');
  m2.wires.push(nf.x + ',' + (nf.y + 1) + ',' + nf.x + ',' + (nf.y + 2), nf.x + ',' + (nf.y + 2) + ',' + (nf.x + 1) + ',' + (nf.y + 2));
  const r2 = N.runTable(task, m2);
  t('제어 전원 차단기 N 극을 비켜 가는 선을 더하면 차단기 isolate 문장으로 떨어진다 ' + id, r2.pass === false && r2.message.startsWith('제어 전원 차단기를 내려도 전기가 이어진 부하가 있습니다.'));
  // 모범 그림은 네 단계 모두 isolate 포함해 통과(위 (하) 에서 확인) · 단계 1~3 에도 같은 항목이 있다
  t('워크인 ' + id + ': 네 단계 task 모두 차단기 isolate after 항목이 있고 3상 부하는 뺀다', w.stages.every(st => st.task.after.some(a => a.faults && a.faults[0].dev === 'NFB' && Array.isArray(a.isolate) && !['C', 'DH', 'CF', 'UF'].some(l => a.isolate.includes(l)) && (id !== 'cs' || !a.isolate.includes('WL')))) &&
    (id !== 'ds' || w.stages[3].task.after.some(a => a.faults && a.faults[0].dev === 'MB' && a.isolate.length === w.stages[3].task.loads.length)));
}
{
  // 정본 976줄 문장 · 세 모터 모두(CF · UF 도 주회로 소자를 빼면 같은 꼴 문장)
  const w = SPEC.cs;
  const rCF = N.runTable(w.stages[3].task, DD._model('cs', { no51: 'CF' }));
  const rUF = N.runTable(w.stages[3].task, DD._model('cs', { no51: 'UF' }));
  t('틀린 그림 cs: 51CF · 51UF 주회로 소자를 빼도 각자 문장', rCF.message === '응축기 팬 모터(CF) 앞에 51CF 의 주회로 소자가 세 상 모두 들어 있는지 보세요.' && rUF.message === '쿨러 팬 모터(UF) 앞에 51UF 의 주회로 소자가 세 상 모두 들어 있는지 보세요.');
}
{
  // after: 표 채점(상태마다 문장)이 먼저, 그다음에 after
  const w = SPEC.ds;
  const r = N.runTable(w.stages[3].task, DD._model('ds', { no51: 'C' }));
  t('after 결과: pass false · at 은 표 상태 수 이후 · after 번호', r.pass === false && r.at === Math.pow(2, w.stages[3].task.inputs.length) && r.after === 0);
}

// 12-03 독립 검수 1 · 2 · 3번: 자기유지 · 열동 소자 한 상만 · 메인 차단기 건너뛰기
{
  const w = SPEC.cs, st2 = w.stages[1];
  const cs = D.walkin.find(x => x.id === 'cs');
  const loads = []; for (let i = 0; i <= 1; i++) cs.stages[i].loads.forEach(l => { if (!loads.includes(l)) loads.push(l); });
  const lay = { feed: ['NFB:a'], rungs: cs.layout.rungs.filter(r => r.loads.every(l => loads.includes(l))).map(r => ({ slots: r.slots.map(s => ({ c: s.c, p: s.p })), loads: r.loads.slice() })) };
  const opts = { devices: w.devices, w: w.w, h: w.h, src: w.src, pieces: st2.pieces.map(p => p.s) };
  // 이 판은 NFB 를 한 극짜리 접점으로 앞에 놓은 약식 그림이라 N 이 차단기를 거치지 않는다. 자기유지 시험은 코일 고리만 보므로 차단기 isolate after 는 뺀 task 로 돌린다.
  const st2task = Object.assign({}, st2.task, { after: [] });
  const toDraw = (l) => { const d = N.fromLayout(l, { src: w.src }); d.w = w.w; d.h = w.h; return N.clean(d, opts); };
  const good = toDraw(lay);
  t('자기유지(그림): 사다리 모범 판을 옮긴 그림은 고리 없음 · 단계 2 통과', N.loopCoils(good, w.devices).length === 0 && N.runTable(st2task, good).pass === true);
  lay.rungs.find(x => x.loads.includes('C52')).slots.find(s => s.c === 'COMP:a').p = 'C52:a';
  const bad = toDraw(lay);
  const r = N.runTable(st2task, bad);
  t('자기유지(그림): 52C 자기유지를 넣은 그림은 C52 를 고리로 고르고 자기유지 문장으로 떨어짐', JSON.stringify(N.loopCoils(bad, w.devices)) === '["C52"]' && r.pass === false && r.message.startsWith(S.LATCH_MSG + ' '));
  t('자기유지(그림): 모범 그림 8장에는 코일 고리가 없다', ['cs', 'ds'].every(id => SPEC[id].models.every(m => N.loopCoils(m, SPEC[id].devices).length === 0)));
}
for (const id of ['cs', 'ds']) {
  const w = SPEC[id], st4 = w.stages[3];
  const opts = { devices: w.devices, w: w.w, h: w.h, src: w.src, pieces: st4.pieces.map(p => p.s) };
  // 51C 소자를 한 상에만 걸고 나머지 두 상은 소자를 거치지 않게
  const m = DD._model(id, { no51: 'C' });
  const cx = m.parts.find(p => p.s === 'load3:C').x;
  // 소자 세 극을 모터 가지 왼쪽(cx-2 · cx-1 · cx)에 세워 마지막 극만 R 상(cx) 자리에 오게 한다
  const y1 = m.parts.find(p => p.s === 'C52:m').y + 2;
  const seg = cx + ',' + y1 + ',' + cx + ',' + (y1 + 1);
  const one = JSON.parse(JSON.stringify(m));
  one.wires = one.wires.filter(k => k !== seg);
  one.parts.push({ s: 'C51:m', x: cx - 2, y: y1, d: 'v' });
  const oneC = N.clean(one, opts);
  const rOne = m.wires.includes(seg) && oneC.parts.some(q => q.s === 'C51:m') ? N.runTable(st4.task, oneC) : null;
  t('틀린 그림 ' + id + ': 51C 소자를 한 상에만 걸면 떨어짐', !!rOne && rOne.pass === false && rOne.message === '압축기 모터(C) 앞에 51C 의 주회로 소자가 세 상 모두 들어 있는지 보세요.');
  // 메인 차단기 자리를 맨 선으로
  const mb = JSON.parse(JSON.stringify(w.model));
  const p = mb.parts.find(q => q.s === 'MB:a');
  mb.parts = mb.parts.filter(q => q !== p);
  for (let k = 0; k < w.devices.MB.poles; k++) mb.wires.push(p.x + ',' + (p.y + k) + ',' + (p.x + 1) + ',' + (p.y + k));
  const rMb = N.runTable(st4.task, N.clean(mb, opts));
  t('틀린 그림 ' + id + ': 메인 차단기를 빼고 선으로 이으면 떨어짐', rMb.pass === false && rMb.after === 3 && rMb.message.includes('거쳐 가는지 보세요.'));
}

// 채점 시간
{
  const times = {};
  for (const id of ['cs', 'ds']) {
    const w = SPEC[id];
    const t0 = process.hrtime.bigint();
    const r = N.runTable(w.stages[3].task, w.models[3]);
    times[id] = Number(process.hrtime.bigint() - t0) / 1e6;
    t('채점 시간: ' + id + ' ④ 모범 그림 runTable(' + Math.pow(2, w.stages[3].task.inputs.length) + '가지)이 3초 안 — ' + times[id].toFixed(0) + 'ms', r.pass === true && times[id] < 3000);
  }
  console.log('runTable 시간: 청솔 ④ ' + times.cs.toFixed(0) + 'ms · 동신 ④ ' + times.ds.toFixed(0) + 'ms');
}

console.log('사다리 ↔ 그림 같은 결과 확인한 모범 답: ' + goodPass.join(' '));
console.log(pass + '/' + total + ' 통과');
if (pass !== total) process.exit(1);
