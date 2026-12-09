// 시퀀스 회로 엔진·자료 시험. 실행: node scripts/sequence-test.mjs
// 틀린 답은 이 파일에만 둔다(scripts/ 는 배포에서 빠진다). 기초 과제 모범 답은 화면의 「답 · 해설 보기」에도 쓰므로
// sequence-data.js 의 answer 에도 있다 — 아래 GOOD 과 같아야 한다(2026-12-04).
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
// (나-2) 화면에 보이는 답 · 해설
for (const m of D.missions) {
  const a = m.answer || {};
  const sameAns = Object.keys(a).length === Object.keys(GOOD[m.id]).length && Object.keys(a).every(k => a[k] === GOOD[m.id][k]);
  t('답 · 해설: ' + m.id + ' answer 가 모범 답과 같고 통과', sameAns && S.runChecks(m, a).pass === true);
  t('답 · 해설: ' + m.id + ' explain 이 글 2줄 이상', Array.isArray(m.explain) && m.explain.length >= 2 && m.explain.every(s => typeof s === 'string' && s.trim().length > 0));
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
  glElb: '차단기가 내려가 있는데 전원램프가 켜져 있습니다. 차단기는 위쪽 R 전원선에 넣으세요.',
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

// ===== 2026-12-03 냉동 시퀀스(정본 13 · 14절) =====
const clone = (o) => JSON.parse(JSON.stringify(o));
const WI = Object.fromEntries(D.walkin.map(w => [w.id, w]));

// (엔진 1) out 접점은 컨트롤러에 전원이 있을 때만 닫힌다
{
  const dev = {
    NFB: { kind: 'switch', 'default': true },
    TIC: { kind: 'ctrl', tag: 'TIC', label: '컨트롤러' },
    C: { kind: 'out', ctrl: 'TIC', tag: 'C', label: '출력' },
    L: { kind: 'lamp', label: '램프', color: 'green' }
  };
  const lay = { feed: [], rungs: [{ slots: [{ c: 'NFB:a', p: null }], loads: ['TIC'] }, { slots: [{ c: 'C:a', p: null }], loads: ['L'] }] };
  const st = S.initState(dev, {});
  st.inputs.C = true;
  const first = S.scan(lay, dev, st, null);
  t('out: 컨트롤러 코일이 서기 전 첫 걸음에는 출력 접점이 열려 있다', first.on.L === false && first.on.TIC === true && first.active.C === false);
  const r1 = S.settle(lay, dev, st, null);
  t('out: 컨트롤러에 전원이 있으면 출력이 켜지면 부하가 켜진다', r1.on.L === true && r1.active.C === true && st.coil.TIC === true);
  const r2 = S.apply(lay, dev, st, ['off', 'NFB'], null);
  t('out: 컨트롤러 전원을 끊으면 출력 접점이 열린다(출력 입력값은 켜진 채)', r2.on.L === false && st.inputs.C === true && r2.active.C === false);
  const st2 = S.initState(dev, {});
  st2.inputs.NFB = false; st2.inputs.C = true;
  t('out: 처음부터 컨트롤러 전원이 없으면 출력을 켜도 부하가 안 켜진다', S.settle(lay, dev, st2, null).on.L === false);
  const r3 = S.apply(lay, dev, st2, ['on', 'NFB'], null);
  t('out: 컨트롤러 전원이 들어오면 켜 둔 출력이 닫힌다', r3.on.L === true);
  const stf = S.initState(dev, {});
  stf.inputs.C = true;
  t('out: open 고장이면 컨트롤러에 전원이 있어도 열려 있다', S.settle(lay, dev, stf, [{ dev: 'C', mode: 'open' }]).on.L === false);
}

// (엔진 2) cleanBoard — out:b · 셋째 인자 한도 · 새 부하 종류
{
  const dev = {
    NFB: { kind: 'switch' },
    TIC: { kind: 'ctrl', tag: 'TIC', label: '컨트롤러' },
    C: { kind: 'out', ctrl: 'TIC' },
    V: { kind: 'valve' }, B: { kind: 'buzzer' }, U: { kind: 'unit' },
    L1: { kind: 'lamp' }, L2: { kind: 'lamp' }, L3: { kind: 'lamp' }
  };
  const board = {
    feed: ['NFB:a', 'C:b', 'V:a'],
    rungs: [{ slots: [{ c: 'C:b', p: 'C:a' }, { c: 'U:a', p: null }, { c: 'NFB:b', p: null }], loads: ['TIC', 'V', 'B', 'U'] }]
  };
  const cb = S.cleanBoard(board, dev);
  t('cleanBoard: out 의 b접점과 새 부하 종류의 접점을 버린다', cb.feed.join() === 'NFB:a');
  t('cleanBoard: out:b 가 빠지고 p 의 out:a 가 칸으로 올라온다', cb.rungs[0].slots.length === 2 && cb.rungs[0].slots[0].c === 'C:a' && cb.rungs[0].slots[0].p === null && cb.rungs[0].slots[1].c === 'NFB:b');
  t('cleanBoard: ctrl · valve · buzzer · unit 이 부하 자리에 남는다', cb.rungs[0].loads.join() === 'TIC,V,B,U');
  t('cleanBoard: out 은 부하 자리에 못 놓는다', S.cleanBoard({ feed: [], rungs: [{ slots: [], loads: ['C', 'L1'] }] }, dev).rungs[0].loads.join() === 'L1');
  const lim = { feed: 1, rungs: 2, slots: 1, loads: 2 };
  const wide = { feed: ['NFB:a', 'NFB:b'], rungs: [
    { slots: [{ c: 'NFB:a', p: null }, { c: 'NFB:b', p: null }], loads: ['L1', 'L2', 'L3'] },
    { slots: [], loads: ['V'] }, { slots: [], loads: ['B'] }] };
  const cw = S.cleanBoard(wide, dev, lim);
  t('cleanBoard: 셋째 인자 한도를 지킨다(feed 1 · rungs 2 · slots 1 · loads 2)',
    cw.feed.length === 1 && cw.rungs.length === 2 && cw.rungs[0].slots.length === 1 && cw.rungs[0].loads.join() === 'L1,L2');
  t('cleanBoard: 셋째 인자가 없으면 지금처럼 LIMITS(feed 3)', S.cleanBoard({ feed: ['NFB:a', 'NFB:b', 'NFB:a', 'NFB:b'], rungs: [] }, dev).feed.length === 3);
  t('LOAD_KINDS: 접점 없는 부하 7종', Object.keys(S.LOAD_KINDS).sort().join() === 'buzzer,ctrl,heater,lamp,motor,unit,valve');
}

// (runTable) 도구
function stageTask(w, k, spy) {
  let inputs = [], loads = [];
  for (let i = 0; i <= k; i++) { inputs = inputs.concat(w.stages[i].inputs); loads = loads.concat(w.stages[i].loads); }
  const st = w.stages[k];
  return { devices: w.devices, env: w.env, inputs, loads, explain: st.explain, expect: spy ? (v) => { spy(v); return st.expect(v); } : st.expect };
}
const RUNG_STAGE = {
  cs: [2, 1, 1, 1, 1, 1, 2, 2, 3, 3],
  ds: [1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3]
};
function cut(w, k) {  // 모범 판을 단계 k(1~3)까지만 남긴다
  const lay = clone(w.layout);
  lay.rungs = lay.rungs.filter((_, i) => RUNG_STAGE[w.id][i] <= k);
  return lay;
}
function grayV(w, inputs, i) {  // 처음 상태에서 비트가 선 입력을 뒤집은 v
  const g = i ^ (i >> 1);
  const init = S.initState(w.devices, w.env);
  const v = {};
  inputs.forEach((id, k) => {
    const d = w.devices[id];
    const base = d.kind === 'sensor' ? init.env[d.cond] === true : d.kind === 'trip' ? false : init.inputs[id] === true;
    v[id] = ((g >> k) & 1) ? !base : base;
  });
  return v;
}

// (runTable 1) 상태를 정확히 2^n 번, 한 번에 입력 하나씩 바꾸며 모두 지난다
for (const [id, k, n] of [['cs', 0, 7], ['cs', 1, 9], ['cs', 2, 12], ['ds', 0, 8], ['ds', 1, 12]]) {
  const w = WI[id];
  const seen = [];
  const res = S.runTable(stageTask(w, k, (v) => seen.push(clone(v))), cut(w, k + 1));
  const keys = Object.keys(seen[0]);
  const distinct = new Set(seen.map(v => keys.map(x => v[x] ? 1 : 0).join(''))).size;
  const oneStep = seen.every((v, i) => i === 0 || keys.filter(x => v[x] !== seen[i - 1][x]).length === 1);
  t('runTable: ' + id + ' 단계 ' + (k + 1) + ' 상태 정확히 2^' + n + ' = ' + (1 << n) + '번, 모두 다르고 한 번에 입력 하나만 바뀜',
    res.pass === true && seen.length === (1 << n) && distinct === (1 << n) && oneStep);
}

// (runTable 2) 처음 어긋난 상태에서 멈추고 v 가 그 상태다
{
  const w = WI.cs;
  const bad = clone(w.layout);
  bad.rungs[7].slots[3].c = 'FHPC:b';
  const task3 = stageTask(w, 2, null);
  const seen = [];
  const res = S.runTable(Object.assign({}, task3, { expect: (v) => { seen.push(1); return w.stages[2].expect(v); } }), bad);
  t('runTable: 어긋난 판은 pass false, 그 상태에서 멈춤(견준 상태 수 = at + 1)', res.pass === false && seen.length === res.at + 1 && res.at === 252);
  const want = grayV(w, task3.inputs, res.at);
  t('runTable: 결과의 v 가 그 상태(그레이 코드로 따로 계산한 값)와 같다', task3.inputs.every(x => res.v[x] === want[x]));
  t('runTable: 결과의 message 는 explain 이 고른 문장', res.message === w.stages[2].explain('CF52', false, res.v));
  // 그 앞 상태는 모두 맞았다 — 같은 판을 at 번째 앞까지만 지나며 확인
  const runner = S.tableRunner(task3, bad);
  const early = runner.step(res.at);
  t('tableRunner: step(n) 은 아직이면 null, 어긋난 상태에 닿으면 결과', early === null && runner.step(1).at === res.at);
  t('tableRunner: 끝난 뒤 step 은 같은 결과를 돌려준다', runner.step(5).at === res.at);
  const ok = S.tableRunner(stageTask(w, 0, null), cut(w, 1));
  t('tableRunner: 128가지 판은 step(100) 은 null, 이어 step(100) 은 통과', ok.step(100) === null && ok.step(100).pass === true);
}

// (runTable 3) 떨리는 판은 떨림 문장
{
  const dev = { SW: { kind: 'switch' }, R: { kind: 'relay', label: '릴레이', tag: 'R' } };
  const lay = { feed: [], rungs: [{ slots: [{ c: 'SW:a', p: null }, { c: 'R:b', p: null }], loads: ['R'] }] };
  const task = { devices: dev, env: {}, inputs: ['SW'], loads: ['R'], expect: (v) => ({ R: v.SW }), explain: () => '다른 문장' };
  const r = S.runTable(task, lay);
  t('runTable: 떨리는 판은 떨림 문장과 unstable', r.pass === false && r.unstable === true && r.message === S.UNSTABLE_MSG && r.at === 1);
  const lay2 = { feed: [], rungs: [{ slots: [{ c: 'SW:a', p: null }], loads: ['R'] }] };
  t('runTable: 맞는 판은 통과(입력 1개 = 2가지)', S.runTable(task, lay2).pass === true);
}

// (자료) 모양
t('자료: walkin 2 (cs · ds)', D.walkin.length === 2 && D.walkin[0].id === 'cs' && D.walkin[1].id === 'ds');
for (const w of D.walkin) {
  t('자료: ' + w.id + ' 미검수 · 단계 3개 · 제목 · 초안 문구 · 출처', w.verified === false && w.verifiedAt === null && w.stages.length === 3 && !!w.title && !!w.variant && !!w.draftNote && !!w.source);
  t('자료: ' + w.id + ' limits 한도(feed 3 · slots 6 · loads 4 · rungs ' + (w.id === 'cs' ? 10 : 14) + ')',
    w.limits.feed === 3 && w.limits.slots === 6 && w.limits.loads === 4 && w.limits.rungs === (w.id === 'cs' ? 10 : 14));
  t('자료: ' + w.id + ' 모범 판이 한도 안(줄 수 · 칸 수 · 부하 수)와 cleanBoard 를 거쳐도 그대로',
    JSON.stringify(S.cleanBoard(w.layout, w.devices, w.limits)) === JSON.stringify(w.layout));
  const allContacts = [].concat(...w.stages.map(s => s.contacts)), allLoads = [].concat(...w.stages.map(s => s.loads)), allInputs = [].concat(...w.stages.map(s => s.inputs));
  const ids = Object.keys(w.devices);
  t('자료: ' + w.id + ' 단계의 contacts · loads · inputs 가 겹치지 않고 부품에 있음',
    new Set(allContacts).size === allContacts.length && new Set(allLoads).size === allLoads.length && new Set(allInputs).size === allInputs.length &&
    allContacts.every(c => w.devices[S.parseContact(c).dev]) && allLoads.every(l => w.devices[l]) && allInputs.every(i => w.devices[i]));
  t('자료: ' + w.id + ' 모든 부품에 tag · label, 램프 색, out 은 ctrl 이 있는 ctrl 종류',
    ids.every(i => w.devices[i].tag && w.devices[i].label) &&
    ids.filter(i => w.devices[i].kind === 'lamp').every(i => ['green', 'red', 'yellow', 'white'].includes(w.devices[i].color)) &&
    ids.filter(i => w.devices[i].kind === 'out').every(i => w.devices[w.devices[i].ctrl].kind === 'ctrl'));
  t('자료: ' + w.id + ' 모범 판에 쓴 접점은 모두 부품 상자(단계 contacts)에 있고 부하는 모두 한 번씩',
    (() => {
      const used = [].concat(w.layout.feed, ...w.layout.rungs.map(r => [].concat(...r.slots.map(s => [s.c, s.p].filter(Boolean)))));
      const ls = [].concat(...w.layout.rungs.map(r => r.loads));
      return used.every(c => allContacts.includes(c)) && ls.length === allLoads.length && new Set(ls).size === ls.length && allLoads.every(l => ls.includes(l));
    })());
  t('자료: ' + w.id + ' read 5줄 · diff 7줄 이상 · 단계마다 goal · rules · learn',
    w.read.length === 5 && w.diff.length >= 7 && w.stages.every(s => s.goal && s.rules.length >= 2 && s.learn));
}
t('자료: 청솔 가짓수 2^7 · 2^9 · 2^12, 동신 2^8 · 2^12 · 2^15', [0, 1, 2].every(k => stageTask(WI.cs, k).inputs.length === [7, 9, 12][k]) && [0, 1, 2].every(k => stageTask(WI.ds, k).inputs.length === [8, 12, 15][k]));
t('자료: 청솔 램프 색(GL 녹 · RL 적 · YL 황 · 경광등 적), 동신 WL 흰 · 삼색등 빨강 · 노랑 · 초록',
  WI.cs.devices.GL.color === 'green' && WI.cs.devices.RL.color === 'red' && WI.cs.devices.YL.color === 'yellow' && WI.cs.devices.BL.color === 'red' &&
  WI.ds.devices.WL.color === 'white' && WI.ds.devices.TR.color === 'red' && WI.ds.devices.TY.color === 'yellow' && WI.ds.devices.TG.color === 'green');
t('자료: 처음 상태 — 동신 LPS 만 true(흡입 압력 설정 이상), 나머지 센서는 false',
  WI.ds.env.suction === true && WI.ds.env.hps === false && WI.ds.env.int === false && WI.ds.env.head === false && WI.ds.env.heat === false &&
  WI.cs.env.dps === false && WI.cs.env.head === false && WI.cs.env.heat === false);

// (모범 판) 단계 k 까지 자른 판이 단계 k 를 통과하고 k+1 에서 떨어진다
for (const w of D.walkin) {
  for (let k = 1; k <= 3; k++) {
    const r = S.runTable(stageTask(w, k - 1, null), cut(w, k));
    t('모범 판 ' + w.id + ' 단계 ' + k + ' 까지 자른 판이 단계 ' + k + ' 통과', r.pass === true);
  }
  for (let k = 1; k <= 2; k++) {
    const r = S.runTable(stageTask(w, k, null), cut(w, k));
    t('단계 ' + k + ' 판은 ' + w.id + ' 단계 ' + (k + 1) + ' 에서 떨어진다', r.pass === false && typeof r.message === 'string' && r.message.length > 0);
  }
  t('빈 판은 ' + w.id + ' 단계 1 에서 떨어진다', S.runTable(stageTask(w, 0, null), { feed: [], rungs: [] }).pass === false);
}

// (틀린 판) 청솔 8개 · 동신 6개 — 기대한 문장으로 떨어진다
const edit = (w, f) => { const l = clone(w.layout); f(l); return l; };
const CS_TIC = '차단기가 올라가 있는데 컨트롤러(TIC1)에 전기가 안 갑니다. 컨트롤러 줄에는 접점을 넣지 않습니다. 운전 스위치를 꺼도 컨트롤러는 전원을 받아야 합니다(도면에서 S/W1 은 이상 램프 줄과 운전 줄 앞에만 있습니다).';
const CS_AX1 = '차단기가 올라가 있고 보호 장치(51C · 51CF · 51UF · DPS)가 모두 정상이고 감금 스위치를 누르지 않았는데 운전 보조 릴레이(AX1)에 전기가 안 갑니다. AX1 줄에 51C · 51CF · 51UF · AX2 · DPS 의 b접점이 모두 직렬로 들어 있는지 보세요.';
const WRONG = [
  ['cs', 'S/W1 을 전원선에', l => { l.feed.push('SW1:a'); l.rungs.forEach(r => { r.slots = r.slots.filter(s => s.c !== 'SW1:a'); }); }, 0, CS_TIC],
  ['cs', 'AX2 a접점(AX1 줄)', l => { l.rungs[4].slots[3].c = 'AX2:a'; }, 0, CS_AX1],
  ['cs', 'DPS a접점(AX1 줄)', l => { l.rungs[4].slots[4].c = 'DPS:a'; }, 0, CS_AX1],
  ['cs', '이상 램프 줄에 AX1 a', l => { l.rungs[5].slots[1].c = 'AX1:a'; }, 3,
    '보호 장치가 모두 정상이어서 AX1 이 붙어 있는데 이상 램프(YL)에 전기가 갑니다. AX1 접점이 YL 앞에 직렬로 들어 있는지, a · b 를 바르게 골랐는지 보세요.'],
  ['cs', 'F.HPC b접점', l => { l.rungs[7].slots[3].c = 'FHPC:b'; }, 252,
    '응축 압력이 낮은데 응축기 팬 마그네트(52CF)에 전기가 갑니다. F.HPC 접점이 52CF 앞에 직렬로 들어 있는지, a · b 를 바르게 골랐는지 보세요.'],
  ['cs', 'CCH 줄에 52C a', l => { l.rungs[0].slots[0].c = 'C52:a'; }, 0,
    '차단기가 올라가 있고 압축기가 멈춰 있는데 크랭크케이스 히터(C.C.H)에 전기가 안 갑니다. C.C.H 줄에 52C b접점이 들어 있는지 보세요.'],
  ['cs', 'OHTC a접점', l => { l.rungs[8].slots[3].c = 'OHTC:a'; }, 515,
    '운전 스위치가 켜져 있고 보호 장치가 모두 정상이고 컨트롤러가 제상 출력을 내고 히터 쪽 온도가 설정 아래인데 제상 히터 마그네트(52H)에 전기가 안 갑니다. S/W1 · AX1 a접점 · HEAT 출력 · OHTC b접점이 든 줄에 52H · RL 이 나란히 붙어 있는지 보세요.'],
  ['cs', '컨트롤러 전원을 S/W1 뒤에', l => { l.rungs[1].slots = [{ c: 'SW1:a', p: null }]; }, 0, CS_TIC],
  ['ds', '이상 입력 줄에 51C a', l => { l.rungs[1].slots[0].c = 'C51:a'; }, 0,
    '차단기가 올라가 있고 보호 접점 다섯 개가 모두 정상인데 컨트롤러 이상 입력(7 · 8번)에 전기가 안 갑니다. 이상 입력 줄에 51C · 51CF · 51UF · HPS · 49INT 의 b접점이 모두 직렬로 들어 있는지 보세요.'],
  ['ds', 'ALARM 을 TG 줄에', l => { l.rungs[5].slots[0].c = 'ALARM:a'; }, 0,
    '차단기가 올라가 있고 이상 릴레이(AX)가 떨어져 있는데 삼색등 초록에 전기가 안 갑니다. 삼색등 초록 줄에 AX b접점이 들어 있는지 보세요.'],
  ['ds', 'LPS 를 52C 줄에서 뺌', l => { l.rungs[8].slots = [l.rungs[8].slots[0]]; }, 1024,
    '흡입 압력이 설정 아래인데 압축기 마그네트(52C)에 전기가 갑니다. LPS 접점이 52C 앞에 직렬로 들어 있는지, a · b 를 바르게 골랐는지 보세요.'],
  ['ds', 'HPC 를 52C 줄에', l => { l.rungs[8].slots.push({ c: 'HPC:a', p: null }); }, 512,
    '차단기가 올라가 있고 컨트롤러가 냉각 출력을 내고 흡입 압력이 설정 이상인데 압축기 마그네트(52C)에 전기가 안 갑니다. 52C 줄에 COMP 출력 · LPS a접점이 직렬로 들어 있는지 보세요.'],
  ['ds', 'HTC a접점', l => { l.rungs[11].slots[1].c = 'HTC:a'; }, 8192,
    '차단기가 올라가 있고 컨트롤러가 제상 출력을 내고 히터 쪽 온도가 설정 아래인데 제상 히터 마그네트(52H)에 전기가 안 갑니다. 52H 줄에 DEF 출력 · HTC b접점이 직렬로 들어 있는지 보세요.'],
  ['ds', '51CF 를 52CF 줄에도', l => { l.rungs[9].slots.push({ c: 'CF51:b', p: null }); }, 3080,
    '차단기가 올라가 있고 컨트롤러가 냉각 출력을 내고 흡입 압력이 설정 이상이고 응축 압력이 올라갔는데 응축기 팬 마그네트(52CF)에 전기가 안 갑니다. 52CF 줄에 COMP 출력 · LPS a접점 · HPC a접점이 직렬로 들어 있는지 보세요. 도면에 없는 접점이 더 들어 있지 않은지도 보세요.']
];
t('틀린 판: 청솔 8개 · 동신 6개', WRONG.filter(x => x[0] === 'cs').length === 8 && WRONG.filter(x => x[0] === 'ds').length === 6);
for (const [id, name, f, at, msg] of WRONG) {
  const w = WI[id];
  const r = S.runTable(stageTask(w, 2, null), edit(w, f));
  t('틀린 판 ' + id + ' · ' + name + ' → 상태 ' + at + ' 에서 정해 둔 문장으로 떨어짐', r.pass === false && r.at === at && r.message === msg);
}

// (문장) 모든 켜짐·꺼짐 어긋남에 까닭이 걸린다 — 만능 문장으로 새지 않는다
for (const w of D.walkin) {
  const k = 2;
  const task = stageTask(w, k, null);
  const total = 1 << task.inputs.length;
  let unmatched = 0, empty = 0, count = 0;
  for (let i = 0; i < total; i++) {
    const v = grayV(w, task.inputs, i);
    const want = w.stages[k].expect(v);
    task.loads.forEach(l => {
      const m = w.stages[k].explain(l, want[l] === true, v);  // 판이 반대로 켜졌을 때 보이는 문장
      count++;
      if (!m) empty++;
      if (m.indexOf('가면 안 되는 상태입니다') !== -1) unmatched++;
    });
  }
  t('explain ' + w.id + ': 모든 부하 · 모든 상태(' + count + '가지)에 까닭 문장이 걸리고 마지막 대비 문장으로 새지 않는다', count > 0 && unmatched === 0 && empty === 0);
  t('explain ' + w.id + ': 빈칸 넣기는 「위쪽 R 전원선」, draw 형식은 「전원 단자 바로 뒤」(정본 19.3)', (() => {
    const v = grayV(w, task.inputs, 0); v.NFB = false;
    const id = w.stages[0].loads[0];
    const a = w.stages[0].explain(id, false, v, 'grid'), b = w.stages[0].explain(id, false, v, 'draw');
    return a.indexOf('위쪽 R 전원선') !== -1 && (a + b).indexOf('왼쪽 세로선') === -1 && b.indexOf('전원 단자 바로 뒤') !== -1;
  })());
}

// (줄 순서 · 전원만 받는 셋) 모범 판을 줄 순서만 바꾼 판 · 줄마다 나눈 판도 통과한다
{
  const cs = WI.cs, ds = WI.ds;
  const rev = (w) => { const l = clone(w.layout); l.rungs.reverse(); return l; };
  const rot = (w) => { const l = clone(w.layout); l.rungs.push(l.rungs.shift(), l.rungs.shift()); return l; };
  t('줄 순서를 뒤집은 청솔 판도 단계 3 통과', S.runTable(stageTask(cs, 2, null), rev(cs)).pass === true);
  t('줄 순서를 돌린 청솔 판도 단계 3 통과', S.runTable(stageTask(cs, 2, null), rot(cs)).pass === true);
  t('줄 순서를 뒤집은 동신 판도 단계 3 통과', S.runTable(stageTask(ds, 2, null), rev(ds)).pass === true);
  const split = clone(ds.layout);
  split.rungs.splice(0, 1, { slots: [], loads: ['WL'] }, { slots: [], loads: ['INTP'] }, { slots: [], loads: ['CTRL'] });
  t('동신: 전원만 받는 셋을 줄마다 나눈 판은 14줄(한도 14)', split.rungs.length === 14 && S.cleanBoard(split, ds.devices, ds.limits).rungs.length === 14);
  t('동신: 전원만 받는 셋을 줄마다 나눈 판도 단계 3 통과', S.runTable(stageTask(ds, 2, null), split).pass === true);
  t('동신: 줄마다 나눈 14줄 판을 한도 없이(LIMITS 8줄) 정리하면 줄이 잘린다 — 도면 한도를 넘겨야 한다', S.cleanBoard(split, ds.devices).rungs.length === 8);
  const split2 = clone(cs.layout);
  split2.rungs.splice(6, 1, { slots: clone(cs.layout.rungs[6].slots), loads: ['C52'] }, { slots: clone(cs.layout.rungs[6].slots), loads: ['GL', 'SV'] });
  t('청솔: 압축기 줄을 둘로 나눈 판(같은 접점 다시 놓기, 11줄 → 한도 안에서 10줄 이하로 정리)도 통과',
    (() => { const b = S.cleanBoard(split2, cs.devices, { feed: 3, rungs: 11, slots: 6, loads: 4 }); return S.runTable(stageTask(cs, 2, null), b).pass === true; })());
}

// (자기유지) 그레이 코드 길에서 안 드러나는 자기유지 판도 떨어진다 — 12-03 독립 검수 1번
{
  const latch = (w, k, load, slotC, hold) => {
    const lay = cut(w, k + 1);
    lay.rungs.find(r => r.loads.includes(load)).slots.find(s => s.c === slotC).p = hold;
    return S.runTable(stageTask(w, k, null), S.cleanBoard(lay, w.devices, w.limits));
  };
  const LATCH = [
    ['cs', 0, 'AX1', 'DPS:b', 'AX1:a'],
    ['cs', 1, 'C52', 'COMP:a', 'C52:a'],
    ['cs', 2, 'C52', 'COMP:a', 'C52:a'],
    ['ds', 0, 'AX', 'ALARM:a', 'AX:a'],
    ['ds', 1, 'C52', 'COMP:a', 'C52:a']
  ];
  for (const [id, k, load, c, hold] of LATCH) {
    const r = latch(WI[id], k, load, c, hold);
    t('자기유지 ' + id + ' 단계 ' + (k + 1) + ': ' + c + ' 에 ' + hold + ' 를 나란히 넣은 판은 자기유지 문장으로 떨어짐', r.pass === false && r.message.startsWith(S.LATCH_MSG + ' '));
  }
  t('자기유지: 모범 판 두 장에는 코일 고리가 없다(채점 시간이 늘지 않음)', S.loopCoils(WI.cs.layout, WI.cs.devices).length === 0 && S.loopCoils(WI.ds.layout, WI.ds.devices).length === 0);
  t('자기유지: 고리에 든 코일만 고른다', JSON.stringify(S.loopCoils({ feed: ['NFB:a'], rungs: [{ slots: [{ c: 'COMP:a', p: 'C52:a' }], loads: ['C52'] }, { slots: [{ c: 'C52:b', p: null }], loads: ['CCH'] }] }, WI.cs.devices)) === '["C52"]');
  t('자기유지: 서로 붙잡는 두 계전기(AX1 ↔ C52)도 둘 다 고른다', JSON.stringify(S.loopCoils({ feed: [], rungs: [{ slots: [{ c: 'DPS:b', p: 'C52:a' }], loads: ['AX1'] }, { slots: [{ c: 'AX1:a', p: null }], loads: ['C52'] }] }, WI.cs.devices)) === '["AX1","C52"]');
}

// (채점 시간) 동신 3단계 모범 판 runTable 이 1초 안에 끝난다
{
  const w = WI.ds;
  const t0 = process.hrtime.bigint();
  const r = S.runTable(stageTask(w, 2, null), w.layout);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  console.log('runTable 시간: 동신 3단계(32,768가지 · 14줄 이하) ' + ms.toFixed(0) + 'ms');
  t('채점 시간: 동신 3단계 모범 판 runTable 1000ms 미만', r.pass === true && ms < 1000);
  const w2 = WI.cs;
  const t1 = process.hrtime.bigint();
  const r2 = S.runTable(stageTask(w2, 2, null), w2.layout);
  console.log('runTable 시간: 청솔 3단계(4,096가지) ' + (Number(process.hrtime.bigint() - t1) / 1e6).toFixed(0) + 'ms');
  t('채점: 청솔 3단계 모범 판 통과', r2.pass === true);
}

// (문장) 사다리 그림이 가로 전원선으로 바뀐 뒤(정본 19.3) 옛 낱말이 화면 파일 어디에도 남지 않는다 — 함수 안 문장까지 보려고 원문을 읽는다
{
  const fs = require('node:fs');
  const root = new URL('../', import.meta.url);
  const files = fs.readdirSync(root).filter(f => /^sequence.*\.(js|html|css)$/.test(f));
  const OLD = ['왼쪽 세로선', '세로선(전원선)', '그림 양쪽', '칸 아래에 나란히'];
  const hits = [];
  files.forEach(f => { const src = fs.readFileSync(new URL(f, root), 'utf8'); OLD.forEach(w => { if (src.includes(w)) hits.push(f + ':' + w); }); });
  t('문장: 화면 파일 ' + files.length + '개에 옛 낱말(왼쪽 세로선 · 세로선(전원선) · 그림 양쪽 · 칸 아래에 나란히)이 없다' + (hits.length ? ' — ' + hits.join(', ') : ''), files.length >= 8 && hits.length === 0);
}

console.log(pass + '/' + total + ' 통과');
if (pass !== total) process.exit(1);
