// 시퀀스 회로 실습 — 자유 판·회로 빌더의 순수 함수(BTSeqBuild.ops) 시험. 실행: node scripts/sequence-build-test.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const S = require('../sequence-engine.js');
const D = require('../sequence-data.js');
const B = require('../sequence-build.js');
// 화면 쪽 코드는 BTSeq 를 함수가 불릴 때 window 에서 읽는다
globalThis.window = { BTSeq: S };
const ops = B.ops;
const LIM = S.LIMITS;

let pass = 0, total = 0;
function t(name, cond) {
  total++;
  if (cond) pass++;
  console.log((cond ? '통과 ' : '실패 ') + name);
}
const J = (x) => JSON.stringify(x);
const same = (a, b) => J(a) === J(b);
const EMPTY = () => ({ feed: [], rungs: [] });
const press = (board, target, sel, opts) => ops.press(board, target, sel, Object.assign({ limits: LIM }, opts || {}));
const SLOT = (ri, si, which) => ({ kind: 'slot', ri, si, which: which || 'c' });
const FEED = (i) => ({ kind: 'feed', i });
const LOAD = (ri, j) => ({ kind: 'load', ri, j });
const DEVS = {
  SW1: { kind: 'switch', label: '스위치 1' }, SW2: { kind: 'switch', label: '스위치 2' },
  R1: { kind: 'relay', label: '릴레이 R1' }, R2: { kind: 'relay', label: '릴레이 R2' },
  GL1: { kind: 'lamp', label: '녹색 램프 1', color: 'green' }, H1: { kind: 'heater', label: '히터 1' }
};
const MSG_LOAD_ONLY = '부하 자리에는 램프 · 히터 · 모터 · 코일을 넣습니다.';
const MSG_CONTACT_ONLY = '칸에는 접점을 넣습니다. 램프 · 히터 · 모터 · 코일은 줄 끝의 부하 자리에 넣으세요.';
const MSG_NEED = '부품 상자에서 넣을 부품을 먼저 고르세요.';

// 하나의 줄이 있는 판
const oneRung = () => ({ feed: [], rungs: [{ slots: [{ c: 'SW1:a', p: null }], loads: ['GL1'] }] });

// (가) 넣고 빼기 — 9절 표의 아홉 줄
let r = press(EMPTY(), SLOT(0, 0), 'SW1:a');
t('접점 → 빈 칸: 들어가고, 부하 없는 줄도 남음', same(r.board, { feed: [], rungs: [{ slots: [{ c: 'SW1:a', p: null }], loads: [] }] }) && r.msg === '');
r = press(EMPTY(), FEED(0), 'SW1:a');
t('접점 → 전원선 빈 자리: 들어감', same(r.board.feed, ['SW1:a']) && r.board.rungs.length === 0);
r = press(oneRung(), SLOT(0, 0, 'p'), 'SW2:a');
t('접점 → 「＋ 나란히」: 그 칸의 p 로 들어감', r.board.rungs[0].slots[0].c === 'SW1:a' && r.board.rungs[0].slots[0].p === 'SW2:a');
r = press(oneRung(), SLOT(0, 0), 'SW1:b');
t('접점 → 채워진 칸: 바뀜', r.board.rungs[0].slots[0].c === 'SW1:b' && r.board.rungs[0].slots.length === 1);
r = press({ feed: ['SW1:a'], rungs: [] }, FEED(0), 'SW2:a');
t('접점 → 전원선 접점: 바뀜', same(r.board.feed, ['SW2:a']));
let src = oneRung();
r = press(src, LOAD(0, 0), 'SW2:a');
t('접점 → 부하 자리: 넣지 않고 안내', r.board === src && r.msg === MSG_LOAD_ONLY);
r = press(EMPTY(), LOAD(0, -1), 'load:GL1');
t('부하 → 부하 자리(빈 줄): 붙음', same(r.board, { feed: [], rungs: [{ slots: [], loads: ['GL1'] }] }));
r = press(oneRung(), LOAD(0, -1), 'load:H1');
t('부하 → 「＋ 부하」: 줄 끝에 붙음', same(r.board.rungs[0].loads, ['GL1', 'H1']));
r = press({ feed: [], rungs: [{ slots: [{ c: 'SW1:a', p: null }], loads: ['GL1'] }, { slots: [{ c: 'SW2:a', p: null }], loads: ['H1'] }] }, LOAD(1, -1), 'load:GL1');
t('부하 → 다른 곳에 있는 부하: 거기서 빼고 옮김', same(r.board.rungs[0].loads, []) && same(r.board.rungs[1].loads, ['H1', 'GL1']) && r.moved === true);
r = press({ feed: [], rungs: [{ slots: [], loads: ['GL1'] }, { slots: [], loads: ['H1'] }] }, LOAD(1, -1), 'load:GL1');
t('부하를 옮겨 빈 줄이 되면 그 줄이 사라짐', r.board.rungs.length === 1 && same(r.board.rungs[0].loads, ['H1', 'GL1']));
r = press(oneRung(), LOAD(0, 0), 'load:H1');
t('부하 → 놓여 있는 부하: 바뀜', same(r.board.rungs[0].loads, ['H1']));
src = oneRung();
r = press(src, SLOT(0, 0), 'load:H1');
t('부하 → 칸: 넣지 않고 안내', r.board === src && r.msg === MSG_CONTACT_ONLY);
src = oneRung();
r = press(src, FEED(0), 'load:H1');
t('부하 → 전원선: 넣지 않고 안내', r.board === src && r.msg === MSG_CONTACT_ONLY);
r = press({ feed: [], rungs: [{ slots: [{ c: 'SW1:a', p: 'SW2:a' }], loads: ['GL1'] }] }, SLOT(0, 0), null);
t('없음 → 채워진 칸(c): 나란히 접점이 그 칸으로 올라옴', same(r.board.rungs[0].slots, [{ c: 'SW2:a', p: null }]));
r = press({ feed: [], rungs: [{ slots: [{ c: 'SW1:a', p: null }, { c: 'SW2:a', p: null }], loads: ['GL1'] }] }, SLOT(0, 0), null);
t('없음 → 채워진 칸(c): 나란히가 없으면 칸째 사라짐', same(r.board.rungs[0].slots, [{ c: 'SW2:a', p: null }]));
r = press({ feed: [], rungs: [{ slots: [{ c: 'SW1:a', p: 'SW2:a' }], loads: ['GL1'] }] }, SLOT(0, 0, 'p'), null);
t('없음 → 나란히 접점: 뺌', same(r.board.rungs[0].slots, [{ c: 'SW1:a', p: null }]));
r = press({ feed: ['SW1:a', 'SW2:a'], rungs: [] }, FEED(0), null);
t('없음 → 전원선 접점: 뺌', same(r.board.feed, ['SW2:a']));
r = press(oneRung(), LOAD(0, 0), null);
t('없음 → 부하: 뺌(칸이 남아 있으면 줄은 남음)', same(r.board.rungs, [{ slots: [{ c: 'SW1:a', p: null }], loads: [] }]));
r = press({ feed: [], rungs: [{ slots: [], loads: ['GL1'] }] }, LOAD(0, 0), null);
t('칸도 부하도 남지 않은 줄은 사라짐', r.board.rungs.length === 0);
src = oneRung();
t('없음 → 빈 칸·빈 전원선 자리·부하 자리: 「먼저 고르세요」',
  [SLOT(0, 1), FEED(0), LOAD(0, -1)].every((tg) => { const x = press(src, tg, null); return x.board === src && x.msg === MSG_NEED; }));

// (나) once — 부품마다 하나
const BM = { SW: { kind: 'switch', label: '스위치' }, FS: { kind: 'sensor', label: '플로트 스위치', cond: 'water' } };
r = press({ feed: ['SW:a'], rungs: [] }, SLOT(0, 0), 'SW:a', { once: true, devices: BM });
t('once: 이미 있는 부품의 접점을 또 넣으면 앞의 것을 빼고 옮김', r.board.feed.length === 0 && r.board.rungs[0].slots[0].c === 'SW:a' && r.moved === true);
t('once: 옮겼을 때 안내 문장', r.msg === '「스위치」는 하나뿐인 부품이라 자리를 옮겼습니다.');
r = press({ feed: ['SW:a'], rungs: [] }, SLOT(0, 0), 'SW:b', { once: true, devices: BM });
t('once: a 를 b 로 바꿔 넣어도 옮김', r.board.feed.length === 0 && r.board.rungs[0].slots[0].c === 'SW:b');
r = press({ feed: [], rungs: [{ slots: [{ c: 'FS:a', p: null }], loads: [] }] }, SLOT(0, 0), 'FS:b', { once: true, devices: BM });
t('once: 같은 칸의 a 를 b 로 바꾸면 안내 없이 바뀜', r.board.rungs[0].slots[0].c === 'FS:b' && r.msg === '' && r.moved === false);
r = press({ feed: ['SW:a'], rungs: [] }, SLOT(0, 0), 'SW:a');
t('once 가 아니면 같은 접점을 여러 번 넣을 수 있음', r.board.feed.length === 1 && r.board.rungs[0].slots[0].c === 'SW:a' && r.msg === '');
r = press({ feed: [], rungs: [{ slots: [{ c: 'SW:a', p: null }, { c: 'FS:a', p: null }], loads: ['H1'] }] }, SLOT(0, 1), 'SW:a', { once: true, devices: BM });
t('once: 옮겨서 빈 자리가 생기면 칸이 당겨짐', same(r.board.rungs[0].slots, [{ c: 'SW:a', p: null }]));

// (다) 한도 네 가지
const six = { feed: [], rungs: [{ slots: [0, 1, 2, 3, 4, 5].map((i) => ({ c: 'SW' + i + ':a', p: null })), loads: ['GL1'] }] };
src = six;
r = press(src, SLOT(0, 6), 'SW1:a');
t('한도: 한 줄에 칸 6개', r.board === src && r.msg === '한 줄에 칸은 6개까지입니다.');
const eight = { feed: [], rungs: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ slots: [{ c: 'SW' + i + ':a', p: null }], loads: ['L' + i] })) };
r = press(eight, SLOT(8, 0), 'SW1:a');
t('한도: 줄 8개', r.board === eight && r.msg === '줄은 8개까지입니다.');
r = press(eight, LOAD(8, -1), 'load:GL1');
t('한도: 줄 8개(부하로 새 줄을 열 때도)', r.board === eight && r.msg === '줄은 8개까지입니다.');
const fourL = { feed: [], rungs: [{ slots: [], loads: ['L1', 'L2', 'L3', 'L4'] }] };
r = press(fourL, LOAD(0, -1), 'load:GL1');
t('한도: 한 줄에 부하 4개', r.board === fourL && r.msg === '한 줄에 부하는 4개까지입니다.');
const threeF = { feed: ['SW1:a', 'SW2:a', 'SW3:a'], rungs: [] };
r = press(threeF, FEED(3), 'SW4:a');
t('한도: 전원선 접점 3개', r.board === threeF && r.msg === '전원선에는 접점이 3개까지입니다.');
r = press(threeF, FEED(0), 'SW4:a');
t('한도에 닿아 있어도 바꾸기는 됨', same(r.board.feed, ['SW4:a', 'SW2:a', 'SW3:a']));

// (라) 원본을 바꾸지 않음
src = oneRung();
const before = J(src);
press(src, SLOT(0, 0), null); press(src, SLOT(0, 1), 'SW2:a'); press(src, LOAD(0, 0), 'load:H1'); press(src, FEED(0), 'SW2:a');
t('press 는 원본 판을 바꾸지 않음', J(src) === before);

// (마) display
let d = ops.display(EMPTY(), LIM);
t('display: 빈 판 = 전원선 빈 자리 1 + 빈 줄 1(빈 칸 1 · 부하 없음)', same(d, { feed: [null], rungs: [{ slots: [{ c: null, p: null }], loads: [] }] }));
d = ops.display(oneRung(), LIM);
t('display: 줄마다 끝에 빈 칸, 맨 아래 빈 줄', d.rungs.length === 2 && d.rungs[0].slots.length === 2 && d.rungs[0].slots[1].c === null && d.rungs[1].loads.length === 0 && d.feed.length === 1);
d = ops.display({ feed: ['SW1:a', 'SW2:a', 'SW3:a'], rungs: eight.rungs.map((x) => Object.assign({}, x, { slots: six.rungs[0].slots })) }, LIM);
t('display: 한도에 닿은 곳(전원선·줄 칸·줄)에는 덧붙이지 않음', d.feed.length === 3 && d.rungs.length === 8 && d.rungs.every((x) => x.slots.length === 6));
src = oneRung();
const bd = J(src); ops.display(src, LIM);
t('display 는 원본을 바꾸지 않음', J(src) === bd);

// (바) hints
t('hints: 부하가 없는 줄', same(ops.hints({ feed: [], rungs: [{ slots: [{ c: 'SW1:a', p: null }], loads: [] }] }, DEVS), ['부하가 없는 줄이 있습니다. 그 줄은 아무 일도 하지 않습니다.']));
t('hints: 코일이 판에 없는 릴레이', same(ops.hints({ feed: [], rungs: [{ slots: [{ c: 'R1:a', p: null }], loads: ['GL1'] }] }, DEVS), ['코일을 판에 넣지 않은 부품이 있습니다: 릴레이 R1. 코일이 없으면 접점이 움직이지 않습니다.']));
t('hints: 코일이 판에 있으면 알리지 않음', ops.hints({ feed: [], rungs: [{ slots: [{ c: 'R1:a', p: null }], loads: ['R1'] }] }, DEVS).length === 0);
t('hints: 두 가지가 함께 나오면 부하 알림이 먼저', ops.hints({ feed: [], rungs: [{ slots: [{ c: 'R1:a', p: null }], loads: [] }] }, DEVS).length === 2);

// (사) partTypes 16가지
const EXPECT = [
  ['elb', 'ELB1', '누전차단기 1', 'switch'], ['sw', 'SW1', '스위치 1', 'switch'], ['pb', 'PB1', '누름 버튼 1', 'push'],
  ['tc', 'TC1', '온도조절기 1', 'sensor'], ['fs', 'FS1', '플로트 스위치 1', 'sensor'], ['ds', 'DS1', '도어 스위치 1', 'sensor'],
  ['ps', 'PS1', '고저압 스위치 1', 'sensor'], ['ol', 'OL1', '과전류 계전기 1', 'trip'], ['fu', 'FU1', '과열퓨즈 1', 'fuse'],
  ['r', 'R1', '릴레이 R1', 'relay'], ['mc', 'MC1', '마그네트 MC1', 'relay'], ['t', 'T1', '타이머 T1 (3초)', 'timer'],
  ['gl', 'GL1', '녹색 램프 1', 'lamp'], ['rl', 'RL1', '적색 램프 1', 'lamp'], ['h', 'H1', '히터 1', 'heater'], ['m', 'M1', '모터 1', 'motor']
];
t('partTypes: 16가지', ops.partTypes.length === 16 && EXPECT.every((e, i) => ops.partTypes[i].type === e[0]));
EXPECT.forEach((e) => {
  const a = ops.addPart([], e[0]);
  const dv = ops.devicesOf(a.parts).devices;
  t('꺼내기 ' + e[0] + ': id ' + e[1] + ' · 이름 ' + e[2] + ' · kind ' + e[3], a.parts.length === 1 && a.parts[0].id === e[1] && dv[e[1]] && dv[e[1]].label === e[2] && dv[e[1]].kind === e[3]);
});

// (아) 번호 규칙 · 개수 한도
let p = ops.addPart([], 'r').parts;
p = ops.addPart(p, 'r').parts;
t('번호: 같은 종류는 1·2 순서로', same(p.map((x) => x.id), ['R1', 'R2']));
p = ops.removePart(p, EMPTY(), 'R1').parts;
p = ops.addPart(p, 'r').parts;
t('번호: 1 을 빼면 다음은 1(비어 있는 가장 작은 수)', same(p.map((x) => x.id), ['R2', 'R1']));
p = [];
for (let i = 0; i < 4; i++) p = ops.addPart(p, 'sw').parts;
let a5 = ops.addPart(p, 'sw');
t('한도: 같은 종류 4개까지', a5.parts === p && a5.msg === '같은 부품은 4개까지입니다.' && p.length === 4);
p = [];
['sw', 'pb', 'r', 'mc', 'h', 'm'].forEach((ty) => { for (let i = 0; i < 4; i++) p = ops.addPart(p, ty).parts; });
a5 = ops.addPart(p, 'gl');
t('한도: 모두 24개까지', p.length === 24 && a5.parts === p && a5.msg === '부품은 모두 24개까지입니다.');
t('addPart 는 모르는 종류를 받지 않음', ops.addPart([], 'zzz').parts.length === 0);

// (자) removePart 가 판에서도 뺌
let rp = { parts: [{ id: 'SW1', type: 'sw' }, { id: 'SW2', type: 'sw' }, { id: 'R1', type: 'r' }, { id: 'GL1', type: 'gl' }], board: { feed: ['SW1:a'], rungs: [
  { slots: [{ c: 'SW1:a', p: 'SW2:a' }, { c: 'R1:b', p: null }], loads: ['R1'] },
  { slots: [{ c: 'SW1:b', p: null }], loads: ['GL1'] },
  { slots: [], loads: ['R1'] }] } };
const rpBefore = J(rp);
const rm = ops.removePart(rp.parts, rp.board, 'SW1');
t('removePart: 부품 목록에서 빠짐', same(rm.parts.map((x) => x.id), ['SW2', 'R1', 'GL1']));
t('removePart: 전원선·칸·나란히 접점이 판에서도 빠지고 나란히가 올라옴', rm.board.feed.length === 0 && same(rm.board.rungs[0].slots, [{ c: 'SW2:a', p: null }, { c: 'R1:b', p: null }]) && !J(rm.board).includes('SW1:'));
t('removePart: 칸이 사라진 줄은 부하만 남고 부하도 없으면 줄째 사라짐', rm.board.rungs.length === 3 && same(rm.board.rungs[1], { slots: [], loads: ['GL1'] }));
const rm2 = ops.removePart(rp.parts, rp.board, 'R1');
t('removePart: 코일(부하)도 판에서 빠지고 빈 줄이 사라짐', rm2.board.rungs.length === 2 && !J(rm2.board).includes('R1'));
t('removePart 는 원본을 바꾸지 않음', J(rp) === rpBefore);

// (차) devicesOf
const all = [];
let pp = [];
ops.partTypes.forEach((x) => { pp = ops.addPart(pp, x.type).parts; });
const dvo = ops.devicesOf(pp);
t('devicesOf: 센서 cond = 그 부품 id · 처음값(TC false · FS true · DS false · PS false)', dvo.devices.TC1.cond === 'TC1' && dvo.devices.FS1.cond === 'FS1' && dvo.env.TC1 === false && dvo.env.FS1 === true && dvo.env.DS1 === false && dvo.env.PS1 === false);
t('devicesOf: 조작 글자(envLabels)', dvo.envLabels.TC1 === '온도조절기 1 · 설정 온도에 도달' && dvo.envLabels.FS1 === '플로트 스위치 1 · 물 있음' && dvo.envLabels.DS1 === '도어 스위치 1 · 문 열림' && dvo.envLabels.PS1 === '고저압 스위치 1 · 압력 이상');
t('devicesOf: contactLabel(센서·과전류 계전기·타이머)', same(dvo.devices.TC1.contactLabel, { a: '설정 온도에 닿으면 닫힘', b: '설정 온도 아래면 닫힘' })
  && same(dvo.devices.FS1.contactLabel, { a: '물이 있으면 닫힘', b: '물이 없으면 닫힘' })
  && same(dvo.devices.DS1.contactLabel, { a: '문이 열리면 닫힘', b: '문이 닫혀 있으면 닫힘' })
  && same(dvo.devices.PS1.contactLabel, { a: '압력이 벗어나면 닫힘', b: '압력이 정상이면 닫힘' })
  && same(dvo.devices.OL1.contactLabel, { a: '과부하가 걸리면 닫힘', b: '정상이면 닫힘' })
  && same(dvo.devices.T1.contactLabel, { a: '시간이 지나면 닫힘', b: '시간이 지나면 열림' }));
t('devicesOf: 누전차단기 default true · 스위치는 default 없음 · 램프 색 · 타이머 delay 3', dvo.devices.ELB1.default === true && dvo.devices.SW1.default === undefined && dvo.devices.GL1.color === 'green' && dvo.devices.RL1.color === 'red' && dvo.devices.T1.delay === 3);
const t5 = ops.devicesOf([{ id: 'T1', type: 't', delay: 5 }]);
t('devicesOf: 타이머 시간을 고르면 이름에 따라붙음', t5.devices.T1.delay === 5 && t5.devices.T1.label === '타이머 T1 (5초)');
const live = S.initState(dvo.devices, dvo.env);
t('devicesOf 로 만든 부품이 엔진 initState 에 그대로 들어감', live.inputs.ELB1 === true && live.inputs.SW1 === false && live.env.FS1 === true && live.timers.T1.done === false);

// (카) controlsOf
const mine = [{ id: 'SW1', type: 'sw' }, { id: 'PB1', type: 'pb' }, { id: 'TC1', type: 'tc' }, { id: 'OL1', type: 'ol' }, { id: 'FU1', type: 'fu' }, { id: 'R1', type: 'r' }, { id: 'GL1', type: 'gl' }, { id: 'SW2', type: 'sw' }];
const bd2 = { feed: ['PB1:b'], rungs: [{ slots: [{ c: 'TC1:a', p: 'SW1:a' }, { c: 'OL1:b', p: null }, { c: 'FU1:a', p: null }, { c: 'R1:a', p: null }], loads: ['R1', 'GL1'] }] };
t('controlsOf: 판에 놓인 부품만, 내 부품 순서, 종류별 조작', same(ops.controlsOf(mine, bd2), ['SW1', 'PB1', 'env:TC1', 'trip:OL1', 'fuse:FU1']));
t('controlsOf: 빈 판이면 조작 없음', ops.controlsOf(mine, EMPTY()).length === 0);
t('controlsOf: 릴레이·램프는 조작 단추가 없음', !ops.controlsOf(mine, bd2).some((c) => /R1|GL1/.test(c)));

// (타) piecesOf · restrictBoard
t('piecesOf: 릴레이 = 코일 · a접점 · b접점', same(ops.piecesOf({ id: 'R1', type: 'r' }).map((x) => x.sel), ['load:R1', 'R1:a', 'R1:b']));
t('piecesOf: 과열퓨즈 = 접점 하나, 램프 = 부하', same(ops.piecesOf({ id: 'FU1', type: 'fu' }).map((x) => x.sel), ['FU1:a']) && same(ops.piecesOf({ id: 'GL1', type: 'gl' }).map((x) => x.text), ['부하']));
const rb = ops.restrictBoard({ feed: ['ELB:a', 'ELB:b'], rungs: [{ slots: [{ c: 'FS:b', p: 'SW:a' }], loads: ['GL', 'XX'] }] }, ['ELB:a', 'SW:a'], ['GL']);
t('restrictBoard: 허용 목록에 없는 접점·부하를 버리고 나란히를 올림', same(rb, { feed: ['ELB:a'], rungs: [{ slots: [{ c: 'SW:a', p: null }], loads: ['GL'] }] }));

// (파) restoreWork
let w = ops.restoreWork({ v: 1, parts: [{ id: 'SW1', type: 'sw' }, { id: 'ZZ1', type: 'zzz' }, { id: 'T1', type: 't', delay: 7 }, { id: 'R1', type: 'r' }, { id: 'GL1', type: 'gl' }],
  board: { feed: ['SW1:a', 'NOPE:a'], rungs: [{ slots: [{ c: 'R1:a', p: null }], loads: ['GL1', 'XX'] }] } });
t('restoreWork: 모르는 종류를 버림', same(w.parts.map((x) => x.id), ['SW1', 'T1', 'R1', 'GL1']));
t('restoreWork: 타이머 시간이 표에 없으면 3초', w.parts[1].delay === 3);
t('restoreWork: 판은 cleanBoard 를 거침(없는 부품 버림)', same(w.board, { feed: ['SW1:a'], rungs: [{ slots: [{ c: 'R1:a', p: null }], loads: ['GL1'] }] }));
t('restoreWork: 사라진 부품의 접점은 판에서도 빠짐', same(ops.restoreWork({ parts: [{ id: 'SW1', type: 'sw' }], board: { feed: ['SW1:a', 'SW2:a'], rungs: [] } }).board.feed, ['SW1:a']));
t('restoreWork: 깨진 값(null · 글자 · 배열이 아닌 것)에도 빈 작업', [null, 'x', 5, [], { parts: 'a', board: 7 }, { parts: [null, 3, { id: 5 }], board: { rungs: 'a' } }].every((x) => { const o = ops.restoreWork(x); return o.parts.length === 0 && same(o.board, EMPTY()); }));
t('restoreWork: id 가 종류와 맞지 않거나 번호가 1~4 밖이면 버림', ops.restoreWork({ parts: [{ id: 'RL1', type: 'r' }, { id: 'SW9', type: 'sw' }, { id: '이상한글자', type: 'sw' }, { id: 'SW2', type: 'sw' }] }).parts.length === 1);
t('restoreWork: 같은 id 는 한 번만', ops.restoreWork({ parts: [{ id: 'SW1', type: 'sw' }, { id: 'SW1', type: 'sw' }] }).parts.length === 1);
t('restoreWork: 이름은 저장된 글자가 아니라 표에서 다시 만듦', ops.devicesOf(ops.restoreWork({ parts: [{ id: 'SW1', type: 'sw', label: '<b>가짜</b>' }] }).parts).devices.SW1.label === '스위치 1');
let many = [];
for (let i = 1; i <= 4; i++) many.push({ id: 'SW' + i, type: 'sw' }, { id: 'PB' + i, type: 'pb' }, { id: 'R' + i, type: 'r' }, { id: 'MC' + i, type: 'mc' }, { id: 'H' + i, type: 'h' }, { id: 'M' + i, type: 'm' }, { id: 'GL' + i, type: 'gl' });
t('restoreWork: 전체 24개까지', ops.restoreWork({ parts: many }).parts.length === 24);
t('restoreWork: type 이 constructor · toString 이어도 그 부품만 버림', same(ops.restoreWork({ parts: [{ id: 'undefined1', type: 'constructor' }, { id: 'SW1', type: 'sw' }, { id: 'X1', type: 'toString' }] }).parts.map((x) => x.id), ['SW1']));

// (하) saveInto · removeSave · cleanSaves
const PARTS = [{ id: 'SW1', type: 'sw' }, { id: 'GL1', type: 'gl' }];
const BOARD = { feed: ['SW1:a'], rungs: [{ slots: [], loads: ['GL1'] }] };
const NOW = '2026-12-03T05:05:00.000Z';
let list = [];
let s = ops.saveInto(list, '   ', PARTS, BOARD, NOW);
t('saveInto: 이름이 비면 안내', s.list === list && s.msg === '회로 이름을 적어 주세요.' && s.needConfirm === false);
s = ops.saveInto(list, '회로', [], BOARD, NOW);
t('saveInto: 꺼낸 부품이 없으면 안내', s.list === list && s.msg === '저장할 회로가 없습니다.');
s = ops.saveInto(list, '  자기유지  ', PARTS, BOARD, NOW);
t('saveInto: 앞뒤 빈칸을 떼고 저장 · 안내', s.list.length === 1 && s.list[0].name === '자기유지' && s.msg === '「자기유지」 회로를 저장했습니다.' && s.needConfirm === false);
t('saveInto: 저장 항목 = 이름 · 시각 · 부품 · 판(복사본)', s.list[0].at === NOW && same(s.list[0].parts, PARTS) && same(s.list[0].board, BOARD) && s.list[0].parts !== PARTS && s.list[0].board !== BOARD);
list = s.list;
s = ops.saveInto(list, '타이머', PARTS, BOARD, NOW);
t('saveInto: 새로 저장한 것이 맨 위', same(s.list.map((x) => x.name), ['타이머', '자기유지']));
list = s.list;
s = ops.saveInto(list, '자기유지', PARTS.concat([{ id: 'SW2', type: 'sw' }]), BOARD, '2026-12-04T00:00:00.000Z');
t('saveInto: 같은 이름 = needConfirm, 덮어쓴 결과가 맨 위로', s.needConfirm === true && s.list.length === 2 && s.list[0].name === '자기유지' && s.list[0].parts.length === 3 && s.msg === '「자기유지」 회로를 저장했습니다.');
t('saveInto: 원래 목록은 그대로(받아들이기 전)', list.length === 2 && list[1].name === '자기유지' && list[1].parts.length === 2);
let full = [];
for (let i = 0; i < 20; i++) full = ops.saveInto(full, '회로' + i, PARTS, BOARD, NOW).list;
t('saveInto: 20개까지 들어감', full.length === 20);
s = ops.saveInto(full, '새이름', PARTS, BOARD, NOW);
t('saveInto: 20개가 차 있고 새 이름이면 안내', s.list === full && s.msg === '저장은 20개까지입니다. 안 쓰는 회로를 지운 뒤 저장하세요.');
s = ops.saveInto(full, '회로3', PARTS, BOARD, NOW);
t('saveInto: 20개가 차 있어도 같은 이름 덮어쓰기는 됨', s.list.length === 20 && s.needConfirm === true && s.list[0].name === '회로3');
t('saveInto: 이름은 30자까지', ops.saveInto([], 'ㄱ'.repeat(40), PARTS, BOARD, NOW).list[0].name.length === 30);
t('removeSave: 그 이름만 지움', same(ops.removeSave(list, '타이머').map((x) => x.name), ['자기유지']) && list.length === 2);
const cs = ops.cleanSaves([{ name: '좋음', at: NOW, parts: [], board: {} }, null, 'x', { name: 5 }, { name: '  ' }, { name: '좋음' }, { name: '둘째', parts: 'a', board: 3 }]);
t('cleanSaves: 깨진 원소만 버림(이름이 글자가 아님 · 객체가 아님 · 빈 이름 · 같은 이름)', same(cs.map((x) => x.name), ['좋음', '둘째']) && cs[1].parts.length === 0 && same(cs[1].board, {}));
t('cleanSaves: 배열이 아니면 빈 목록', same(ops.cleanSaves(null), []) && same(ops.cleanSaves({ a: 1 }), []));
const big = []; for (let i = 0; i < 30; i++) big.push({ name: 'n' + i });
t('cleanSaves: 20개까지', ops.cleanSaves(big).length === 20);
t('cleanSaves: 이름이 constructor · toString · __proto__ 여도 남음', same(ops.cleanSaves([{ name: 'constructor' }, { name: 'toString' }, { name: '__proto__' }, { name: 'constructor' }]).map((x) => x.name), ['constructor', 'toString', '__proto__']));

// (거) 설비 직접 만들기 — press 로 만든 판이 64개 동작 검사를 통과한다(once)
const bm = D.equip[0];
function built(skip) {
  const o = { once: true, devices: bm.devices };
  let bd = EMPTY();
  const steps = [
    [FEED(0), 'ELB:a'], [FEED(1), 'SW:a'], [LOAD(0, -1), 'load:GL'],
    [SLOT(1, 0), 'FS:a'], [SLOT(1, 1), 'TC:b'], [SLOT(1, 2), 'FU:a'],
    [LOAD(1, -1), 'load:H1'], [LOAD(1, -1), 'load:H2'], [LOAD(1, -1), 'load:RL']
  ];
  steps.forEach((st, i) => { if (i === skip) return; bd = press(bd, st[0], st[1], o).board; });
  return bd;
}
const task = { devices: bm.devices, env: bm.env, checks: bm.build.checks };
const good = built(-1);
t('직접 만들기: press 로 만든 모범 판이 만들기 검사를 통과', S.runLayoutChecks(task, S.cleanBoard(good, bm.devices)).pass === true);
t('직접 만들기: 과열퓨즈를 빼면 통과하지 못함', S.runLayoutChecks(task, S.cleanBoard(built(5), bm.devices)).pass === false);
t('직접 만들기: 만든 판이 모두 만들기의 부품 목록 안', ops.restrictBoard(good, bm.build.contacts, bm.build.loads).rungs.length === good.rungs.length);


// (자) 누전차단기 = 2극(pair), 사다리 그림의 2극 자리 고르기
{
  const a = ops.addPart([], 'elb');
  const a2 = ops.addPart(a.parts, 'sw');
  t('2극: 누전차단기로 만든 장치에 pair: true', ops.devicesOf(a2.parts).devices.ELB1.pair === true);
  t('2극: 스위치 장치에는 pair 없음', ops.devicesOf(a2.parts).devices.SW1.pair === undefined);
  const saved = ops.saveInto([], '시험', a2.parts, { feed: ['ELB1:a', 'SW1:a'], rungs: [] }, '2026-12-04T00:00:00Z');
  const back = ops.restoreWork(JSON.parse(JSON.stringify(saved.list[0])));
  t('2극: 저장 → 불러오기 뒤에도 pair: true', ops.devicesOf(back.parts).devices.ELB1.pair === true);
  globalThis.document = { readyState: 'loading', addEventListener() {} };
  globalThis.window.addEventListener = () => {};
  require('../sequence-ui.js');
  const pf = globalThis.window.BTSeqUI && globalThis.window.BTSeqUI.pairFeed;
  t('2극: pairFeed 가 내놓아져 있음', typeof pf === 'function');
  t('2극: 빌더 장치 feed [ELB1:a, SW1:a] → 0번째만', same(pf(['ELB1:a', 'SW1:a'], ops.devicesOf(a2.parts).devices), [0]));
  const bmq = D.equip.find((e) => e.id === 'bain-marie');
  t('2극: 보온배식대 feed → ELB 자리(0번째)만', same(pf(bmq.layout.feed, bmq.devices), [0]));
  const basic = D.missions[0];
  t('2극: 기초 과제 feed → 없음(모든 과제)', D.missions.every((m) => pf((m.layout || {}).feed, m.devices).length === 0));
  t('2극: pair 없는 장치만 있는 feed → 없음', same(pf(['SW:a', null], { SW: { kind: 'switch' } }), []));
  t('2극: feed 가 비었거나 장치표가 없어도 깨지지 않음', same(pf([], {}), []) && same(pf(['X:a'], undefined), []));
}

console.log(pass + '/' + total + ' 통과');
if (pass !== total) process.exit(1);
