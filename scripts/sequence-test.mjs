// 시퀀스 회로 엔진·자료 시험. 실행: node scripts/sequence-test.mjs
// 모범 답과 틀린 답은 이 파일에만 둔다(scripts/ 는 배포에서 빠진다).
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const S = require('../sequence-engine.js');
const D = require('../sequence-data.js');

let pass = 0, total = 0;
function t(name, cond) {
  total++;
  if (cond) pass++;
  console.log((cond ? '통과 ' : '실패 ') + name);
}
const M = Object.fromEntries(D.missions.map(m => [m.id, m]));
const bm = D.equip[0];

// (가) 자료 수
t('자료: parts 15', D.parts.length === 15);
t('자료: missions 8', D.missions.length === 8);
t('자료: equip 1', D.equip.length === 1);
t('자료: 보온배식대 faults 10', bm.faults.length === 10);
t('자료: 보온배식대 quiz 6', bm.quiz.length === 6);
t('자료: quiz id 가 모두 faults 에 있음', bm.quiz.every(q => bm.faults.some(f => f.id === q)));

// (나) 모범 답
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
for (const id of Object.keys(GOOD)) {
  t('모범 답 통과: ' + id, S.runChecks(M[id], GOOD[id]).pass === true);
}

// (다) 빈 배치
for (const m of D.missions) {
  t('빈 배치 실패: ' + m.id, S.runChecks(m, {}).pass === false);
}

// (라) 틀린 답이 정해진 번호에서 떨어짐
const BAD = [
  ['m1', { '0.0': 'SW:b' }, 0],
  ['m2', { '0.0': 'PB:b', '1.0': 'PB:a' }, 0],
  ['m3', { '0.0': 'SW:a', '1.0': 'R:b' }, 0],
  ['m4', { '0.0': 'STOP:b', '0.1': 'START:a', '1.0': 'R:a' }, 2],
  ['m4', { '0.0': 'STOP:b', '0.0p': 'R:a', '0.1': 'START:a', '1.0': 'R:a' }, 2],
  ['m5', { '0.0': 'SW1:a', '1.0': 'SW2:a' }, 2],
  ['m6', { '0.0': 'SW:a', '1.0': 'SW:a' }, 1],
  ['m7', { '0.0': 'SW:a', '0.1': 'TC:a' }, 1],
  ['m7', { '0.0': 'SW:a' }, 2],
  ['m8', { '0.0': 'STOP:b', '0.2': 'START:a', '0.2p': 'MC:a', '1.0': 'MC:a' }, 2],
  ['m8', { '0.0': 'STOP:b', '0.1': 'OL:b', '0.1p': 'MC:a', '0.2': 'START:a', '1.0': 'MC:a' }, 1],
  // 2026-12-02 독립 검수에서 통과하던 배치 — 보탠 시나리오에서 떨어져야 한다
  ['m3', { '0.0': 'SW:b', '1.0': 'R:b' }, 3],                                                            // 꺼져 있을 때 코일이 켜져 있음
  ['m4', { '0.0': 'STOP:b', '0.0p': 'START:a', '0.1': 'START:a', '0.1p': 'R:a', '1.0': 'R:a' }, 5],      // 시작 버튼이 정지 버튼을 돌아감
  ['m6', { '0.0': 'T:b', '0.0p': 'SW:a', '1.0': 'T:a' }, 5],                                             // 스위치 없이 타이머가 혼자 돎
  ['m8', { '0.0': 'MC:a', '0.0p': 'START:a', '0.1': 'START:a', '0.1p': 'OL:b', '0.2': 'STOP:b', '1.0': 'MC:a' }, 6],   // 과부하 걸린 채 시작하면 돎
  ['m8', { '0.0': 'STOP:b', '0.0p': 'START:a', '0.1': 'OL:b', '0.2': 'START:a', '0.2p': 'MC:a', '1.0': 'MC:a' }, 7]    // 시작 버튼이 정지 버튼을 돌아감
];
BAD.forEach(([id, pl, idx], n) => {
  const r = S.runChecks(M[id], pl);
  const label = id + ' 틀린 답 #' + (n + 1) + ' ' + JSON.stringify(pl);
  t(label + ' → failedIndex ' + idx, r.pass === false && r.failedIndex === idx);
  t(label + ' → 정본 fail 문장', r.message === M[id].checks[idx].fail);
});

// 정지를 누른 채 시작을 누르면 릴레이가 떨리는 배치(정지 버튼과 나란히 릴레이 b접점)
{
  const r = S.runChecks(M.m4, { '0.0': 'STOP:b', '0.0p': 'R:b', '0.1': 'START:a', '0.1p': 'R:a', '1.0': 'R:a' });
  t('m4 정지 버튼 옆 R b접점 → 통과 못 함(떨림)', r.pass === false && r.unstable === true);
}

// (마) 칸 순서를 바꾼 답
t('칸 순서를 바꾼 m4 답도 통과',
  S.runChecks(M.m4, { '0.0': 'START:a', '0.0p': 'R:a', '0.1': 'STOP:b', '1.0': 'R:a' }).pass === true);

// (바) canPlace
t('canPlace m3 줄1 SW:a → false', S.canPlace(M.m3, 1, 'SW:a') === false);
t('canPlace m3 줄1 R:a → true', S.canPlace(M.m3, 1, 'R:a') === true);
t('canPlace m3 줄0 R:a → false', S.canPlace(M.m3, 0, 'R:a') === false);
{
  const r = S.runChecks(M.m3, { '0.0': 'SW:a', '1.0': 'SW:a' });
  t('runChecks m3 줄1 SW:a → pass false, failedIndex -1', r.pass === false && r.failedIndex === -1);
}

// (사) 떨림
{
  const devices = { R: { kind: 'relay' }, L: { kind: 'lamp' } };
  const layout = { feed: [], rungs: [{ slots: [{ c: 'R:b', p: null }], loads: ['R'] }] };
  const st = S.initState(devices, {});
  const r = S.settle(layout, devices, st, null);
  t('떨림 회로 settle → unstable', r.unstable === true);
}

// (아) 타이머
{
  const m = M.m6;
  const layout = S.missionLayout(m, GOOD.m6);
  const st = S.initState(m.devices, m.env);
  S.settle(layout, m.devices, st, null);
  let r = S.apply(layout, m.devices, st, ['on', 'SW'], null);
  r = S.apply(layout, m.devices, st, ['wait', 2.9], null);
  t('타이머: 2.9초 뒤 L1 꺼짐', r.on.L1 === false);
  r = S.apply(layout, m.devices, st, ['wait', 0.1], null);
  t('타이머: 3.0초 뒤 L1 켜짐', r.on.L1 === true);
  r = S.apply(layout, m.devices, st, ['off', 'SW'], null);
  t('타이머: 스위치 끄면 L1 꺼짐', r.on.L1 === false);
  S.apply(layout, m.devices, st, ['on', 'SW'], null);
  r = S.apply(layout, m.devices, st, ['wait', 2.9], null);
  t('타이머: 다시 켜고 2.9초 뒤 꺼짐(0 부터 다시 셈)', r.on.L1 === false);
}

// (자) 보온배식대
function bmRun(faultId, extra) {
  const f = bm.faults.find(x => x.id === faultId);
  const env = Object.assign({}, bm.env, f && f.env ? f.env : {});
  const st = S.initState(bm.devices, env);
  const faults = f && f.fault ? [f.fault] : null;
  let r = S.settle(bm.layout, bm.devices, st, faults);
  if (extra) extra(st);
  r = S.apply(bm.layout, bm.devices, st, ['on', 'SW'], faults);
  return r;
}
function onIs(r, want) {
  return ['GL', 'H1', 'H2', 'RL'].every(id => (r.on[id] === true) === want.includes(id));
}
{
  let r = bmRun(null);
  t('보온배식대 정상: 넷 다 on', onIs(r, ['GL', 'H1', 'H2', 'RL']));

  const st = S.initState(bm.devices, bm.env);
  S.apply(bm.layout, bm.devices, st, ['on', 'SW'], null);
  r = S.apply(bm.layout, bm.devices, st, ['off', 'SW'], null);
  t('보온배식대 SW 끔: 넷 다 off, rail false', onIs(r, []) && r.rail === false);

  r = bmRun(null);
  const st2 = S.initState(bm.devices, bm.env);
  S.apply(bm.layout, bm.devices, st2, ['on', 'SW'], null);
  r = S.apply(bm.layout, bm.devices, st2, ['env', 'water', false], null);
  t('보온배식대 water false: GL 만 on', onIs(r, ['GL']));

  const st3 = S.initState(bm.devices, bm.env);
  S.apply(bm.layout, bm.devices, st3, ['on', 'SW'], null);
  r = S.apply(bm.layout, bm.devices, st3, ['env', 'hot', true], null);
  t('보온배식대 hot true: GL 만 on', onIs(r, ['GL']));

  r = bmRun('h1-open');
  t('보온배식대 h1-open: GL H2 RL on, H1 off, powered.H1 true', onIs(r, ['GL', 'H2', 'RL']) && r.powered.H1 === true);

  r = bmRun('fs-open');
  t('보온배식대 fs-open: GL 만 on', onIs(r, ['GL']));

  const f1 = bm.faults.find(x => x.id === 'fs-closed').fault;
  const st4 = S.initState(bm.devices, bm.env);
  S.apply(bm.layout, bm.devices, st4, ['on', 'SW'], [f1]);
  r = S.apply(bm.layout, bm.devices, st4, ['env', 'water', false], [f1]);
  t('보온배식대 fs-closed + water false: H1 H2 RL on', onIs(r, ['GL', 'H1', 'H2', 'RL']));

  const f2 = bm.faults.find(x => x.id === 'tc-closed').fault;
  const st5 = S.initState(bm.devices, bm.env);
  S.apply(bm.layout, bm.devices, st5, ['on', 'SW'], [f2]);
  r = S.apply(bm.layout, bm.devices, st5, ['env', 'hot', true], [f2]);
  t('보온배식대 tc-closed + hot true: H1 H2 RL on', onIs(r, ['GL', 'H1', 'H2', 'RL']));

  r = bmRun('tc-open');
  t('보온배식대 tc-open: GL 만 on', onIs(r, ['GL']));

  r = bmRun('fu-open');
  const sl = r.rungs[1].slots[2];
  t('보온배식대 fu-open: GL 만 on, 퓨즈 칸 in true / out false', onIs(r, ['GL']) && sl.in === true && sl.out === false);

  r = bmRun('rl-dead');
  t('보온배식대 rl-dead: GL H1 H2 on, RL off, powered.RL true', onIs(r, ['GL', 'H1', 'H2']) && r.powered.RL === true);

  r = bmRun('gl-dead');
  t('보온배식대 gl-dead: GL off, powered.GL true, 나머지 on', onIs(r, ['H1', 'H2', 'RL']) && r.powered.GL === true);

  r = bmRun('sw-open');
  t('보온배식대 sw-open: rail false, 넷 다 off', r.rail === false && onIs(r, []));
}

// (차) 설비 직접 만들기 — runLayoutChecks · 자유 판 (정본 9~12절)
const build = bm.build;
const task = { devices: bm.devices, env: bm.env, checks: build.checks };
const slot = c => ({ c, p: null });
const GOOD_BOARD = {
  feed: ['ELB:a', 'SW:a'],
  rungs: [
    { slots: [], loads: ['GL'] },
    { slots: [slot('FS:a'), slot('TC:b'), slot('FU:a')], loads: ['H1', 'H2', 'RL'] }
  ]
};
const withBoard = (mod) => { const b = JSON.parse(JSON.stringify(GOOD_BOARD)); mod(b); return b; };

t('상수: LIMITS', JSON.stringify(S.LIMITS) === JSON.stringify({ feed: 3, rungs: 8, slots: 6, loads: 4 }));
t('자료: 직접 만들기 checks 64', build.checks.length === 64);
t('자료: checks 는 함수 없는 순수 객체', JSON.stringify(build.checks).length > 0 && build.checks.every(c => Object.values(c).every(v => typeof v !== 'function')));
t('자료: FS·TC contactLabel',
  bm.devices.FS.contactLabel.a === '물이 있으면 닫힘' && bm.devices.FS.contactLabel.b === '물이 없으면 닫힘' &&
  bm.devices.TC.contactLabel.a === '설정 온도에 닿으면 닫힘' && bm.devices.TC.contactLabel.b === '설정 온도 아래면 닫힘');
t('자료: build 부품 목록', build.once === true && build.contacts.length === 7 && build.loads.join() === 'GL,H1,H2,RL');
t('runLayoutChecks: 모범 판이 64개를 모두 통과', S.runLayoutChecks(task, GOOD_BOARD).pass === true);
t('runChecks 와 runLayoutChecks 가 같은 결과(기존 과제 m4 모범 답)',
  JSON.stringify(S.runChecks(M.m4, GOOD.m4)) === JSON.stringify(S.runLayoutChecks(M.m4, S.missionLayout(M.m4, GOOD.m4))));

// checks 가 지나는 상태: 입력을 직접 되짚어 16가지를 센다
{
  const st = S.initState(bm.devices, bm.env);
  const lay = GOOD_BOARD;
  const visit = [[], []];
  build.checks.forEach((ck, n) => {
    (ck.do || []).forEach(a => S.apply(lay, bm.devices, st, a, null));
    const isStateStart = n < 48 ? n % 3 === 0 : true;
    if (isStateStart) {
      const mask = (st.inputs.SW ? 1 : 0) | (st.env.hot ? 2 : 0) | (st.env.water ? 0 : 4) | (st.inputs.ELB ? 0 : 8);
      visit[n < 48 ? 0 : 1].push(mask);
    }
  });
  const sixteen = a => a.length === 16 && new Set(a).size === 16;
  t('checks: 앞 16걸음이 16가지 상태를 한 번씩', sixteen(visit[0]));
  t('checks: 뒤 16걸음이 16가지 상태를 한 번씩', sixteen(visit[1]));
  t('checks: 앞 16걸음 check 는 faults 없음, 뒤 16개는 모두 과열퓨즈 끊김',
    build.checks.slice(0, 48).every(c => !c.faults) &&
    build.checks.slice(48).every(c => c.faults && c.faults.length === 1 && c.faults[0].dev === 'FU' && c.faults[0].mode === 'open'));
  t('checks: 첫 걸음은 do 없음, 한 걸음에 action 하나', build.checks[0].do.length === 0 && [3, 6, 9, 45].every(k => build.checks[k].do.length === 1));
}

// 틀린 판 8가지 — 처음 떨어지는 번호와 정본 fail 문장
const F = {
  glOff: '차단기와 스위치가 켜져 있는데 전원램프가 안 켜집니다. 전원램프를 판에 넣었는지, 그 줄에 다른 접점이 들어 있지 않은지 보세요.',
  glElb: '차단기가 내려가 있는데 전원램프가 켜져 있습니다. 차단기는 왼쪽 세로선(전원선)에 넣으세요.',
  heatOff: '차단기와 스위치가 켜져 있고, 물이 있고, 설정 온도 아래인데 히터가 안 켜집니다. 히터 2개가 모두 판에 있는지, 접점의 a · b 를 바르게 골랐는지 보세요.',
  heatWater: '수조에 물이 없는데 히터가 켜집니다. 이대로면 히터가 탑니다. 플로트 스위치 접점이 히터 줄에 직렬로 들어 있는지, a · b 를 바르게 골랐는지 보세요.',
  rl: '작동램프는 히터에 전기가 가는 동안만 켜져야 합니다. 히터와 같은 줄 끝에 나란히 붙이세요.',
  fuse: '과열퓨즈가 끊어졌는데 히터나 작동램프에 전기가 갑니다. 과열퓨즈 접점이 히터 줄에 직렬로 들어 있는지 보세요. 다른 접점과 나란히 두면 전기가 그쪽으로 돌아갑니다.'
};
const BAD_BOARDS = [
  ['온도조절기 a접점', withBoard(b => { b.rungs[1].slots[1].c = 'TC:a'; }), 4, F.heatOff],
  ['플로트 없음', withBoard(b => { b.rungs[1].slots.splice(0, 1); }), 19, F.heatWater],
  ['플로트 b접점', withBoard(b => { b.rungs[1].slots[0].c = 'FS:b'; }), 4, F.heatOff],
  ['과열퓨즈 없음', withBoard(b => { b.rungs[1].slots.splice(2, 1); }), 62, F.fuse],
  ['작동램프를 전원램프 줄에', withBoard(b => { b.rungs[0].loads.push('RL'); b.rungs[1].loads = ['H1', 'H2']; }), 8, F.rl],
  ['차단기를 전원선에서 뺌', withBoard(b => { b.feed = ['SW:a']; }), 27, F.glElb],
  ['히터 2 없음', withBoard(b => { b.rungs[1].loads = ['H1', 'RL']; }), 4, F.heatOff],
  ['전원램프 줄에 플로트', withBoard(b => { b.rungs[0].slots = [slot('FS:a')]; b.rungs[1].slots.splice(0, 1); }), 15, F.glOff]
];
BAD_BOARDS.forEach(([name, board, idx, msg]) => {
  const r = S.runLayoutChecks(task, board);
  t('틀린 판 ' + name + ' → failedIndex ' + idx, r.pass === false && r.failedIndex === idx);
  t('틀린 판 ' + name + ' → 정본 fail 문장', r.message === msg && build.checks[idx].fail === msg);
});

// check 의 faults 는 다음 check 로 넘어가지 않는다
{
  const fuseOpen = [{ dev: 'FU', mode: 'open' }];
  const dev = bm.devices, env = bm.env;
  const r1 = S.runLayoutChecks({ devices: dev, env, checks: [
    { do: [['on', 'SW']], faults: fuseOpen, expect: { H1: false, RL: false } },
    { do: [], expect: { H1: true, RL: true } }
  ] }, GOOD_BOARD);
  t('faults: 끊긴 check 다음 check 는 faults 없이 다시 계산(히터가 켜짐)', r1.pass === true);
  const r2 = S.runLayoutChecks({ devices: dev, env, checks: [
    { do: [['on', 'SW']], expect: { H1: true } },
    { do: [], faults: fuseOpen, expect: { H1: false } },
    { do: [], expect: { H1: true } }
  ] }, GOOD_BOARD);
  t('faults: do 가 빈 check 의 판정에도 걸리고 그다음엔 풀림', r2.pass === true);
  const r3 = S.runLayoutChecks({ devices: dev, env, checks: [
    { do: [['on', 'SW']], faults: fuseOpen, expect: { H1: true }, fail: 'x' }
  ] }, GOOD_BOARD);
  t('faults: 끊긴 채로는 히터가 안 켜짐(기대 true 면 실패)', r3.pass === false && r3.failedIndex === 0);
}

// cleanBoard 다섯 가지
{
  const dv = bm.devices;
  t('cleanBoard: 판이 객체가 아니거나 feed·rungs 가 배열이 아니면 빈 판',
    [null, 3, 'x', {}, { feed: [] }, { feed: {}, rungs: [] }].every(b => { const c = S.cleanBoard(b, dv); return c.feed.length === 0 && c.rungs.length === 0; }));
  const dirty = {
    feed: ['ELB:a', 'XX:a', 'GL:a', 'SW:c', 'FU:b', 'FU:a', 7],
    rungs: [
      { slots: [{ c: 'FS:a', p: null }, { c: 'NO:a', p: null }, { c: 'H1:a', p: 'TC:b' }], loads: ['H1', 'H1', 'FS', 'ZZ', 'RL'] },
      { slots: [], loads: ['H1', 'GL'] },
      { slots: [{ c: null, p: 'TC:a' }, { c: null, p: null }], loads: [] },
      { slots: [{ c: 'XX:a', p: null }], loads: ['XX'] },
      { slots: [{ c: 'SW:a', p: null }], loads: [] }
    ]
  };
  const snapshot = JSON.stringify(dirty);
  const c = S.cleanBoard(dirty, dv);
  t('cleanBoard: 없는 부품·부하 자리의 접점·a b 아닌 접점·퓨즈 b접점을 버린다', JSON.stringify(c.feed) === JSON.stringify(['ELB:a', 'FU:a']));
  t('cleanBoard: 부하 자리는 램프·히터·모터·코일만, 두 번 나온 부하는 처음 것만',
    JSON.stringify(c.rungs[0].loads) === JSON.stringify(['H1', 'RL']) && JSON.stringify(c.rungs[1].loads) === JSON.stringify(['GL']));
  t('cleanBoard: c 가 비고 p 만 있는 칸은 p 를 올리고, 둘 다 빈 칸은 뺀다',
    JSON.stringify(c.rungs[0].slots) === JSON.stringify([{ c: 'FS:a', p: null }, { c: 'TC:b', p: null }]) &&
    JSON.stringify(c.rungs[2].slots) === JSON.stringify([{ c: 'TC:a', p: null }]));
  t('cleanBoard: 칸도 부하도 없는 줄은 빼고, 칸만 있고 부하가 없는 줄은 남긴다',
    c.rungs.length === 4 && c.rungs[3].loads.length === 0 && c.rungs[3].slots[0].c === 'SW:a' && c.rungs.every(r => r.slots.length || r.loads.length));
  t('cleanBoard: 원본을 바꾸지 않는다', JSON.stringify(dirty) === snapshot && c.rungs !== dirty.rungs);
  const many = {
    feed: ['ELB:a', 'SW:a', 'FS:a', 'FS:b', 'TC:a'],
    rungs: Array.from({ length: 10 }, (_, i) => ({ slots: Array.from({ length: 8 }, () => ({ c: 'SW:a', p: null })), loads: i === 0 ? ['GL', 'H1', 'H2', 'RL', 'MX'] : [] }))
  };
  const big = Object.assign({}, bm.devices, { MX: { kind: 'heater', label: '히터 3' } });
  const cm = S.cleanBoard(many, big);
  t('cleanBoard: LIMITS 를 넘는 것은 뒤에서부터 버린다',
    cm.feed.join() === 'ELB:a,SW:a,FS:a' && cm.rungs.length === 8 && cm.rungs.every(r => r.slots.length === 6) && cm.rungs[0].loads.join() === 'GL,H1,H2,RL');
}

// 채점과 따로 잰 진리표 — 접점 7개·부하 4개를 모든 자리에 놓는 판 254,016개
{
  const t0 = Date.now();
  const devices = bm.devices, env = bm.env;
  const fuseOpen = [{ dev: 'FU', mode: 'open' }];
  // 자리: 0 전원선 · 1 줄 1 · 2 줄 2
  const opt = (cs) => { const o = [null]; cs.forEach(c => [0, 1, 2].forEach(w => o.push({ c, w }))); return o; };
  const contactOpts = [opt(['ELB:a']), opt(['SW:a']), opt(['FS:a', 'FS:b']), opt(['TC:a', 'TC:b']), opt(['FU:a'])];
  // ELB·SW·FU 는 안 씀 + 3자리 = 4가지, FS·TC 는 안 씀 + (a|b)×3자리 = 7가지
  const loadIds = ['GL', 'H1', 'H2', 'RL'];
  const direct = (layout) => {
    for (let fz = 0; fz < 2; fz++) {
      for (let mask = 0; mask < 16; mask++) {
        const sw = (mask & 1) !== 0, hot = (mask & 2) !== 0, water = (mask & 4) === 0, elb = (mask & 8) === 0;
        const st = S.initState(devices, env);
        st.inputs.ELB = elb; st.inputs.SW = sw; st.env.hot = hot; st.env.water = water;
        const r = S.settle(layout, devices, st, fz ? fuseOpen : null);
        const heat = elb && sw && water && !hot && !fz;
        if ((r.on.H1 === true) !== heat || (r.on.H2 === true) !== heat || (r.on.RL === true) !== heat) return false;
        if (!fz && (r.on.GL === true) !== (elb && sw)) return false;
      }
    }
    return true;
  };
  let boards = 0, passed = 0, directOk = 0, disagree = 0;
  const total5 = contactOpts.map(o => o.length);
  for (let a = 0; a < total5[0]; a++) for (let b = 0; b < total5[1]; b++) for (let c = 0; c < total5[2]; c++)
  for (let d = 0; d < total5[3]; d++) for (let e = 0; e < total5[4]; e++) {
    const chosen = [contactOpts[0][a], contactOpts[1][b], contactOpts[2][c], contactOpts[3][d], contactOpts[4][e]];
    const feed = [], s1 = [], s2 = [];
    chosen.forEach(o => { if (!o) return; (o.w === 0 ? feed : o.w === 1 ? s1 : s2).push(o.w === 0 ? o.c : slot(o.c)); });
    for (let l = 0; l < 81; l++) {
      const l1 = [], l2 = [];
      let x = l;
      for (let k = 0; k < 4; k++) { const v = x % 3; x = (x - v) / 3; if (v === 1) l1.push(loadIds[k]); else if (v === 2) l2.push(loadIds[k]); }
      const layout = { feed, rungs: [{ slots: s1, loads: l1 }, { slots: s2, loads: l2 }] };
      boards++;
      const ok = S.runLayoutChecks(task, layout).pass;
      const dr = direct(layout);
      if (ok) passed++;
      if (dr) directOk++;
      if (ok !== dr) disagree++;
    }
  }
  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  console.log('진리표 대입: 판 ' + boards + '개, 통과 ' + passed + '개, 직접 잰 진리표가 기대값과 같은 판 ' + directOk + '개, 어긋난 판 ' + disagree + '개, ' + sec + '초');
  t('진리표: 대입한 판 254016개', boards === 254016);
  t('진리표: 통과한 판이 1개 이상', passed >= 1);
  t('진리표: 통과 ⇔ 직접 잰 진리표가 기대값과 같음(모든 판)', disagree === 0 && passed === directOk);
}

console.log(pass + '/' + total + ' 통과');
if (pass !== total) process.exit(1);
