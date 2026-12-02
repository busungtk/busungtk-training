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

console.log(pass + '/' + total + ' 통과');
if (pass !== total) process.exit(1);
