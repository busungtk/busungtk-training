// 시퀀스 회로 실습 — 그리기 판 계산 시험. 실행: node scripts/sequence-net-test.mjs
// 모범 답과 틀린 답은 이 파일에만 둔다(scripts/ 는 배포에서 빠진다).
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const S = require('../sequence-engine.js');
const N = require('../sequence-net.js');
const D = require('../sequence-data.js');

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
function toDrawing(layout) {
  const nf = layout.feed.length;
  const xr = nf + 1;
  const b = B(1, 1, ['R', 'N']);
  const parts = [];
  const wires = [];
  const line = (...a) => wires.push(a);
  line(0, 0, 1, 0);
  layout.feed.forEach((c, i) => parts.push({ s: c, x: 1 + i, y: 0, d: 'h' }));
  let y = 2;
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
  line(xr, 0, xr, hb - 1);
  line(0, 1, 0, hb);
  line(0, hb, xn, hb);
  line(xn, 2, xn, hb);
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
  return { v: 1, w: xn + 1, h: hb + 1, src: ['R', 'N'], wires: [...ws], parts };
}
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
  t('clean: 꼴 { v, w, h, src }', out.v === 1 && out.w === w && out.h === h && same(out.src, ['R', 'N']));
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
  t('clean: 깨진 자료는 빈 그림', same(broken.wires, []) && same(broken.parts, []) && broken.w === 4 && same(broken.src, ['R', 'N']));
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
  const dr = toDrawing({ feed: [], rungs });
  dr.w = 40; dr.h = 24;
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

console.log('사다리 ↔ 그림 같은 결과 확인한 모범 답: ' + goodPass.join(' '));
console.log(pass + '/' + total + ' 통과');
if (pass !== total) process.exit(1);
