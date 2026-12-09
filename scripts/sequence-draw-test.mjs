// 시퀀스 회로 실습 — 그리기 판의 순수 함수(BTSeqDraw.ops) 시험. 실행: node scripts/sequence-draw-test.mjs
// 화면(DOM) 없이 돈다. 선 긋기 · 조각 넣기 · 다극 자리 · 지우기 · 되돌리기 · 저장값 정리 · 그리기 빌더의 부품 표.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const D = require('../sequence-draw.js');
const ops = D.ops;

let pass = 0, total = 0;
function t(name, cond) {
  total++;
  if (cond) pass++;
  console.log((cond ? '통과 ' : '실패 ') + name);
}
const J = (x) => JSON.stringify(x);
const same = (a, b) => J(a) === J(b);

const MSG_AXIS = '선은 가로나 세로로만 긋습니다.';
const MSG_SPACE = '옆에 자리가 없습니다.';

const DEVS = {
  CB2: { kind: 'switch', label: '2극 차단기 1', poles: 2, 'default': true },
  CB3: { kind: 'switch', label: '3극 차단기 1', poles: 3, 'default': true },
  SW1: { kind: 'switch', label: '스위치 1' },
  PB1: { kind: 'push', label: '누름 버튼 1' },
  MC1: { kind: 'relay', label: '마그네트 MC1', tag: 'MC1', main: 3 },
  TH1: { kind: 'trip', label: '열동 계전기 TH1', main: 3 },
  FU1: { kind: 'fuse', label: '과열퓨즈 1' },
  GL1: { kind: 'lamp', label: '녹색 램프 1', color: 'green' },
  GL2: { kind: 'lamp', label: '녹색 램프 2', color: 'green' },
  M31: { kind: 'motor3', label: '3상 모터 1', volt: 380 }
};
const E = () => ops.emptyDrawing(8, 6, ['R', 'N']);   // 꼴 v 3 빈 판: 단자 없음
// 단자를 놓은 빈 판(꼴 v 3)
const ET = (terms, src) => Object.assign(ops.emptyDrawing(8, 6, src || ['R', 'N']), { terms: terms.map(([name, x, y]) => ({ name, x, y })) });
const wire = (d, a, b) => ops.addWire(d, a, b, DEVS);
const place = (d, s, target) => ops.placePart(d, DEVS, s, target, {});
const CELL = (x, y, dir) => ({ kind: 'cell', x, y, dir });
const PT = (x, y) => ({ kind: 'pt', x, y });

// (가) 선 긋기
let r = wire(E(), [1, 0], [3, 0]);
t('선: 가로로 두 칸 긋기', r.changed && same(r.drawing.wires, ['1,0,2,0', '2,0,3,0']));
r = wire(E(), [2, 3], [2, 1]);
t('선: 아래에서 위로 그어도 칸 이름은 작은 점이 앞', same(r.drawing.wires, ['2,2,2,3', '2,1,2,2']));
r = wire(E(), [1, 1], [2, 2]);
t('선: 대각선은 막고 안내', !r.changed && r.msg === MSG_AXIS);
r = wire(E(), [1, 1], [1, 1]);
t('선: 같은 점이면 아무 일도 없음', !r.changed && r.msg === '');
r = wire(E(), [0, 0], [9, 0]);
t('선: 판 밖은 막음', !r.changed);
let d1 = wire(E(), [1, 0], [3, 0]).drawing;
r = wire(d1, [2, 0], [4, 0]);
t('선: 이미 있는 칸은 겹쳐 쌓지 않고 새 칸만 더함', same(r.drawing.wires, ['1,0,2,0', '2,0,3,0', '3,0,4,0']));
r = wire(d1, [1, 0], [3, 0]);
t('선: 같은 선을 다시 그으면 바뀐 것 없음', !r.changed);
t('선: 원본 그림은 바뀌지 않음', same(d1.wires, ['1,0,2,0', '2,0,3,0']));

// (나) 조각 넣기: 선 – 부품 – 선
let d2 = wire(E(), [1, 0], [4, 0]).drawing;
r = place(d2, 'SW1:a', CELL(2, 0, 'h'));
t('조각: 선 위 칸을 누르면 그 칸이 부품으로 바뀜', r.changed && r.drawing.parts.length === 1 && !r.drawing.wires.includes('2,0,3,0') && r.drawing.wires.length === 2);
t('조각: 놓인 조각의 자리와 방향', same(r.drawing.parts[0], { s: 'SW1:a', x: 2, y: 0, d: 'h' }));
let withSw = r.drawing;
r = place(withSw, 'SW1:a', CELL(2, 0, 'h'));
t('조각: 같은 자리에 같은 조각을 또 놓으면 바뀐 것 없음', !r.changed);
r = place(withSw, 'SW1:b', CELL(2, 0, 'h'));
t('조각: 같은 칸에 다른 조각을 놓으면 바뀜(부품 한 개)', r.changed && r.drawing.parts.length === 1 && r.drawing.parts[0].s === 'SW1:b');
r = place(withSw, 'SW1:a', CELL(4, 0, 'h'));
t('조각: 접점은 몇 번이든 놓을 수 있음', r.changed && r.drawing.parts.length === 2);
r = place(E(), 'SW1:a', CELL(0, 5, 'v'));
t('조각: 세로 칸이 판 밖으로 나가면 놓지 않음', !r.changed);
r = place(E(), 'NOPE:a', CELL(1, 1, 'h'));
t('조각: 없는 부품의 조각은 놓지 않음', !r.changed && same(r.drawing, E()));

// (다) 하나뿐인 부하
r = place(E(), 'load:GL1', CELL(1, 1, 'h'));
let lamp1 = r.drawing;
t('부하: 램프를 칸에 놓음', r.changed && same(lamp1.parts, [{ s: 'load:GL1', x: 1, y: 1, d: 'h' }]));
r = place(lamp1, 'load:GL1', CELL(4, 3, 'v'));
t('부하: 같은 부하를 다른 곳에 놓으면 자리를 옮기고 안내', r.changed && r.drawing.parts.length === 1 && r.drawing.parts[0].x === 4 && r.msg === '「녹색 램프 1」는 하나뿐인 부품이라 자리를 옮겼습니다.');
r = place(lamp1, 'load:GL2', CELL(4, 3, 'v'));
t('부하: 다른 부하는 따로 놓임', r.drawing.parts.length === 2);

// (라) 다극 조각
r = place(E(), 'CB2:a', CELL(1, 0, 'v'));
t('다극: 2극 차단기를 세로 칸에 놓으면 오른쪽으로 두 칸', same(ops.partCells(r.drawing.parts[0], DEVS), ['1,0,1,1', '2,0,2,1']));
r = place(E(), 'CB3:a', CELL(1, 1, 'h'));
t('다극: 3극 차단기를 가로 칸에 놓으면 아래로 세 칸', same(ops.partCells(r.drawing.parts[0], DEVS), ['1,1,2,1', '1,2,2,2', '1,3,2,3']));
r = place(E(), 'CB3:a', CELL(6, 0, 'v'));
t('다극: 오른쪽에 자리가 없으면 「옆에 자리가 없습니다.」', !r.changed && r.msg === MSG_SPACE);
r = place(E(), 'CB3:a', CELL(1, 4, 'h'));
t('다극: 아래에 자리가 없어도 같은 안내', !r.changed && r.msg === MSG_SPACE);
r = place(E(), 'MC1:m', CELL(1, 0, 'v'));
t('다극: 마그네트 주접점 :m 은 세 극', ops.partCells(r.drawing.parts[0], DEVS).length === 3);
r = place(E(), 'TH1:m', CELL(1, 0, 'v'));
t('다극: 열동 계전기 주회로 :m 도 세 극', ops.partCells(r.drawing.parts[0], DEVS).length === 3);
let d3 = wire(E(), [1, 0], [1, 1]).drawing;
d3 = wire(d3, [2, 0], [2, 1]).drawing;
r = place(d3, 'CB2:a', CELL(1, 0, 'v'));
t('다극: 극이 차지하는 칸의 선은 모두 부품으로 바뀜', r.drawing.wires.length === 0);
r = place(r.drawing, 'SW1:a', CELL(2, 0, 'v'));
t('다극: 한 극 칸에 다른 조각을 놓으면 다극 조각 전체가 빠짐', r.drawing.parts.length === 1 && r.drawing.parts[0].s === 'SW1:a');
t('다극: 다극이 아닌 스위치의 :a 는 한 칸', ops.partSpan('SW1:a', DEVS).poles === 1 && ops.partSpan('CB2:a', DEVS).poles === 2);

// (마) 3상 부하
r = place(E(), 'load3:M31', PT(1, 1));
t('3상 부하: 점을 누르면 가로 세 점 U V W', r.changed && same(ops.partPoints(r.drawing.parts[0], DEVS), [[1, 1], [2, 1], [3, 1]]) && r.drawing.parts[0].d === 'h');
r = place(E(), 'load3:M31', PT(6, 1));
t('3상 부하: 오른쪽에 점 세 개가 없으면 「옆에 자리가 없습니다.」', !r.changed && r.msg === MSG_SPACE);
r = place(E(), 'load3:M31', CELL(1, 1, 'h'));
t('3상 부하: 칸을 누르면 점을 누르라고 안내', !r.changed && r.msg.indexOf('점') >= 0);
let m3 = place(E(), 'load3:M31', PT(1, 1)).drawing;
r = place(m3, 'load3:M31', PT(3, 3));
t('3상 부하: 다른 곳에 다시 놓으면 옮겨짐(하나뿐)', r.drawing.parts.length === 1 && r.drawing.parts[0].x === 3);

// (바) 지우기
let full = wire(E(), [1, 0], [4, 0]).drawing;
full = place(full, 'SW1:a', CELL(2, 0, 'h')).drawing;
r = ops.erase(full, DEVS, CELL(1, 0, 'h'));
t('지우기: 선 한 칸', r.changed && same(r.drawing.wires, ['3,0,4,0']) && r.drawing.parts.length === 1);
r = ops.erase(full, DEVS, CELL(2, 0, 'h'));
t('지우기: 부품 칸을 누르면 부품이 사라짐', r.changed && r.drawing.parts.length === 0);
r = ops.erase(full, DEVS, CELL(5, 4, 'h'));
t('지우기: 아무것도 없는 칸은 바뀐 것 없음', !r.changed);
let cb = place(E(), 'CB3:a', CELL(1, 1, 'h')).drawing;
r = ops.erase(cb, DEVS, CELL(1, 2, 'h'));
t('지우기: 다극 조각은 어느 극을 눌러도 통째로 지움', r.changed && r.drawing.parts.length === 0);
r = ops.erase(m3, DEVS, PT(2, 1));
t('지우기: 3상 부하는 U V W 점 어디를 눌러도 지움', r.changed && r.drawing.parts.length === 0);
r = ops.erase(m3, DEVS, { kind: 'part', i: 0 });
t('지우기: 부품 번호로도 지움', r.changed && r.drawing.parts.length === 0);
t('지우기: 선을 지워도 전원 단자는 남음', same(ops.erase(wire(ET([['R', 0, 0]]), [0, 0], [3, 0]).drawing, DEVS, CELL(1, 0, 'h')).drawing.terms, [{ name: 'R', x: 0, y: 0 }]));

// (사) 되돌리기 30번
let past = [], cur = E();
for (let i = 0; i < 35; i++) { past = ops.pushUndo(past, cur); cur = wire(cur, [i % 7, 1], [i % 7 + 1, 1]).drawing; }
t('되돌리기: 30번까지만 남김', past.length === 30 && ops.UNDO_MAX === 30);
let p1 = ops.popUndo([JSON.stringify(E())]);
t('되돌리기: 한 걸음 전 그림과 남은 목록', p1 && same(p1.drawing, E()) && p1.past.length === 0);
t('되돌리기: 쌓인 것이 없으면 null', ops.popUndo([]) === null);
let h0 = E(), hist = ops.pushUndo([], h0);
let h1 = wire(h0, [0, 0], [1, 0]).drawing;
t('되돌리기: 되돌린 그림은 고치기 전과 같음', same(ops.popUndo(hist).drawing, h0) && !same(h1, h0));

// (아) 저장값 정리
const OPT = { devices: DEVS, w: 8, h: 6, src: ['R', 'N'] };
const clean = (raw, o) => ops.cleanDrawing(raw, Object.assign({}, OPT, o || {}));
let c = clean({ v: 1, w: 8, h: 6, src: ['R', 'N'], wires: ['1,0,2,0', '2,0,1,0', '1,0,2,0', '1,1,2,2', '0,0,0,9', 'x', 5, '7,5,8,5', '1,0,1,0'], parts: [] });
t('정리: 모양이 틀린 선 · 대각선 · 판 밖 · 중복 · 거꾸로 쓴 선 처리', same(c.wires, ['1,0,2,0']));
c = clean({ wires: [], parts: [{ s: 'SW1:a', x: 1, y: 1, d: 'h' }, { s: 'SW1:a', x: 7, y: 1, d: 'h' }, { s: 'NOPE:a', x: 1, y: 2, d: 'h' }, { s: 'SW1:a', x: 1, y: 3, d: 'x' }, 'x', { s: 'SW1:a', x: 'a', y: 1, d: 'h' }] });
t('정리: 판 밖 · 없는 부품 · 방향 오류 · 숫자가 아닌 자리 조각을 버림', same(c.parts, [{ s: 'SW1:a', x: 1, y: 1, d: 'h' }]));
c = clean({ wires: [], parts: [{ s: 'CB3:a', x: 6, y: 0, d: 'v' }, { s: 'CB3:a', x: 1, y: 1, d: 'h' }] });
t('정리: 다극 조각의 자리가 모자라면 버리고 되면 남김', c.parts.length === 1 && c.parts[0].x === 1);
c = clean({ wires: [], parts: [{ s: 'SW1:a', x: 1, y: 1, d: 'h' }, { s: 'SW1:b', x: 1, y: 1, d: 'h' }, { s: 'CB2:a', x: 1, y: 0, d: 'v' }] });
t('정리: 겹친 조각은 먼저 놓인 것만 남김', same(c.parts.map((x) => x.s), ['SW1:a', 'CB2:a']));
c = clean({ wires: ['1,1,2,1', '5,2,6,2'], parts: [{ s: 'SW1:a', x: 1, y: 1, d: 'h' }] });
t('정리: 부품 칸과 겹치는 선은 버림', same(c.wires, ['5,2,6,2']));
c = clean({ wires: [], parts: [{ s: 'load:GL1', x: 1, y: 1, d: 'h' }, { s: 'load:GL1', x: 3, y: 3, d: 'h' }] });
t('정리: 부하는 하나만 남김', c.parts.length === 1 && c.parts[0].x === 1);
c = clean({ wires: [], parts: [{ s: 'load3:M31', x: 6, y: 1, d: 'h' }, { s: 'load3:M31', x: 2, y: 1, d: 'v' }] });
t('정리: 3상 부하는 자리가 되는 것만 남기고 방향은 h 로', c.parts.length === 1 && c.parts[0].d === 'h' && c.parts[0].x === 2);
c = clean({ wires: [], parts: [{ s: 'FU1:b', x: 1, y: 1, d: 'h' }, { s: 'SW1:m', x: 1, y: 2, d: 'v' }, { s: 'GL1:a', x: 1, y: 3, d: 'h' }, { s: 'CB2:b', x: 1, y: 4, d: 'v' }] });
t('정리: 부품 종류에 안 맞는 조각(퓨즈 b · 스위치 :m · 램프 접점 · 다극 b)을 버림', c.parts.length === 0);
c = clean({ wires: [], parts: [{ s: 'SW1:a', x: 1, y: 1, d: 'h' }, { s: 'SW1:b', x: 3, y: 1, d: 'h' }] }, { pieces: ['SW1:a'] });
t('정리: 허용 조각 목록에 없는 조각을 버림', c.parts.length === 1 && c.parts[0].s === 'SW1:a');
c = clean({ v: 9, w: 99, h: 1, src: ['X', 'R', 'R', 'N'], wires: 'oops', parts: 3 }, { w: undefined, h: undefined, src: undefined });
t('정리: 판 크기 · 전원 이름 · 틀린 자료를 바로잡음(늘 꼴 v 3, 옛 규칙 단자 중 판 안 · 쓸 수 있는 것만)', c.v === 3 && c.w === 64 && c.h === 2 && same(c.src, ['R', 'N']) && same(c.wires, []) && same(c.parts, []) && same(c.terms, [{ name: 'R', x: 0, y: 1 }]));
t('정리: 정리한 결과는 새 사본(원본과 다른 객체)', clean(d1) !== d1 && same(clean(d1).wires, d1.wires));
t('정리: 이미 깨끗한 그림은 그대로(두 번 거쳐도 같음)', same(clean(clean(full)), clean(full)) && same(clean(full), full));
t('정리: BTSeqNet 이 없을 때 clean 은 같은 규칙으로 정리', same(ops.clean(full, OPT), clean(full)));

// (자) 말로 읽어 주기 · 안내
let desc = place(wire(E(), [1, 0], [1, 2]).drawing, 'load:MC1', CELL(1, 1, 'v')).drawing;
t('읽기: 가로 · 세로 · 선 · 부품', ops.describe(desc, DEVS, 1, 1) === '가로 2 · 세로 2 · 선 1개 · MC1 코일' && ops.describe(desc, DEVS, 1, 0).indexOf('선 1개') > 0);
// 옛 꼴 저장 그림을 정리하면 꼴 v 3 으로 바뀌고 단자가 옛 자리에 놓인다: v 1 = 왼쪽 세로, v 2(단상) = R 왼쪽 위 · N 오른쪽 위
const RAW1 = () => ({ v: 1, w: 8, h: 6, src: ['R', 'N'], wires: [], parts: [] });
const RAW2 = () => ({ v: 2, w: 8, h: 6, src: ['R', 'N'], wires: [], parts: [] });
const E1 = () => clean(RAW1());
const E2 = () => clean(RAW2());
t('읽기: 전원 단자 점(옛 꼴 v 1 → 왼쪽 세로)', ops.describe(E1(), DEVS, 0, 1) === '가로 1 · 세로 2 · 전원 단자 N');
t('읽기: 전원 단자 점(옛 꼴 v 2 → R 왼쪽 위 · N 오른쪽 위)', ops.describe(E2(), DEVS, 0, 0) === '가로 1 · 세로 1 · 전원 단자 R' && ops.describe(E2(), DEVS, 7, 0) === '가로 8 · 세로 1 · 전원 단자 N' && ops.describe(E2(), DEVS, 0, 1) === '가로 1 · 세로 2');
t('읽기: 새 판(단자 없음)에는 단자 말이 없음', ops.describe(E(), DEVS, 0, 0) === '가로 1 · 세로 1');
t('읽기: 3상 부하 U', ops.describe(m3, DEVS, 1, 1).indexOf('3상 모터 1 U') > 0);
t('안내: 접점만 놓고 코일을 안 놓으면 알려 줌', ops.hints(place(E(), 'MC1:a', CELL(1, 1, 'h')).drawing, DEVS).length === 1 && ops.hints(desc, DEVS).length === 0);

// (차) 그리기 빌더 부품 표
const types = ops.partTypes();
t('빌더: 부품 꺼내기는 11절 16가지에 더한 것까지 26가지(마그네트는 주접점 포함 한 가지)', types.length === 26);
t('빌더: 새 종류(2·3·4극 차단기 · 열동 · 3상 · 전자변 · 부저 · 황색 · 백색)가 있음', ['cb2', 'cb3', 'cb4', 'th', 'm3', 'h3', 'sv', 'bz', 'yl', 'wl'].every((k) => types.some((x) => x.type === k)));
let pl = ops.addPart([], 'mc').parts;
t('빌더: 마그네트는 코일 · 주접점 3극 · a · b 조각', same(ops.piecesOf(pl[0]).map((x) => x.s), ['load:MC1', 'MC1:m', 'MC1:a', 'MC1:b']) && ops.piecesOf(pl[0])[1].poles === 3);
let dv = ops.devicesOf(pl).devices;
t('빌더: 마그네트 정의는 relay + main 3 + 코일 220V + 이름표', dv.MC1.kind === 'relay' && dv.MC1.main === 3 && dv.MC1.volt === 220 && dv.MC1.tag === 'MC1');
let pt = ops.addPart([], 'th').parts;
t('빌더: 열동 계전기는 trip + main 3, 조각은 주회로 3극 · a · b', ops.devicesOf(pt).devices.TH1.main === 3 && same(ops.piecesOf(pt[0]).map((x) => x.s), ['TH1:m', 'TH1:a', 'TH1:b']));
let pc = ops.addPart([], 'cb3').parts;
t('빌더: 3극 차단기는 switch + poles 3, 조각은 3극 하나', ops.devicesOf(pc).devices.CB3P1.poles === 3 && ops.devicesOf(pc).devices.CB3P1['default'] === true && same(ops.piecesOf(pc[0]).map((x) => [x.s, x.poles]), [['CB3P1:a', 3]]));
let p3 = ops.addPart([], 'm3').parts;
t('빌더: 3상 모터는 380V 3상 부하 조각 하나', ops.devicesOf(p3).devices['3M1'].volt === 380 && same(ops.piecesOf(p3[0]).map((x) => x.s), ['load3:3M1']));
let pyl = ops.addPart(ops.addPart([], 'yl').parts, 'wl').parts;
t('빌더: 황색 · 백색 램프의 색', ops.devicesOf(pyl).devices.YL1.color === 'yellow' && ops.devicesOf(pyl).devices.WL1.color === 'white');
let many = [];
for (let i = 0; i < 4; i++) many = ops.addPart(many, 'sw').parts;
t('빌더: 번호는 비어 있는 가장 작은 수, 같은 종류는 4개까지', same(many.map((x) => x.id), ['SW1', 'SW2', 'SW3', 'SW4']) && ops.addPart(many, 'sw').msg === '같은 부품은 4개까지입니다.');
let tmr = ops.addPart([], 't').parts;
t('빌더: 타이머는 기본 3초 · 이름에 시간이 붙음', tmr[0].delay === 3 && ops.partLabel(tmr[0]) === '타이머 T1 (3초)');
let sens = ops.devicesOf(ops.addPart([], 'tc').parts);
t('빌더: 온도조절기는 환경값 · 조작 문장이 따라 나옴', sens.env.TC1 === false && sens.envLabels.TC1 === '온도조절기 1 · 설정 온도에 도달');
let ctl = ops.addPart(ops.addPart(ops.addPart(ops.addPart([], 'sw').parts, 'pb').parts, 'tc').parts, 'gl').parts;
let dd = place(E(), 'load:GL1', CELL(1, 1, 'h')).drawing;
dd = place(dd, 'SW1:a', CELL(2, 1, 'h')).drawing;
dd = place(dd, 'PB1:a', CELL(3, 1, 'h')).drawing;
t('빌더: 조작 단추는 판에 놓인 부품만, 내 부품 순서로', same(ops.controlsOf(ctl, dd), ['SW1', 'PB1']));
let rm = ops.removePart(ctl, dd, 'SW1');
t('빌더: 부품을 빼면 그림에서도 빠짐', rm.parts.length === 3 && rm.drawing.parts.every((x) => x.s.indexOf('SW1') !== 0) && rm.drawing.parts.length === 2);

// (카) 되살리기: 표에서 다시 만든다
let w = ops.restoreWork({ power: 'three', size: 'big', parts: [{ id: 'MC1', type: 'mc' }, { id: 'MC1', type: 'mc' }, { id: 'BAD', type: 'sw' }, { id: 'SW9', type: 'sw' }, { id: 'X1', type: 'constructor' }, { id: 'SW2', type: 'sw' }], drawing: { v: 1, w: 32, h: 20, src: ['R', 'S', 'T'], wires: ['1,0,2,0'], parts: [{ s: 'MC1:m', x: 1, y: 1, d: 'v' }, { s: 'GL1:a', x: 1, y: 6, d: 'v' }] } });
t('되살리기: 판 크기를 읽고 옛 전원 값은 버림 · 모르는 부품 · 겹친 이름 · 범위 밖 번호를 버림', !('power' in w) && w.size === 'big' && same(w.parts.map((x) => x.id), ['MC1', 'SW2']) && w.drawing.w === 32 && w.drawing.h === 20 && same(w.drawing.src, ['R', 'S', 'T', 'N']));
t('되살리기: 옛 삼상 그림(v 1)은 R · S · T 단자를 왼쪽 세로 그 자리에 놓아 엶', w.drawing.v === 3 && same(w.drawing.terms, [{ name: 'R', x: 0, y: 0 }, { name: 'S', x: 0, y: 1 }, { name: 'T', x: 0, y: 2 }]));
t('되살리기: 그림도 정리(없는 조각은 버리고 마그네트 주접점은 남김)', w.drawing.parts.length === 1 && w.drawing.parts[0].s === 'MC1:m');
w = ops.restoreWork(null);
t('되살리기: 아무것도 없으면 작게 · 단자 없는 빈 판(쓸 수 있는 단자는 R · S · T · N)', w.size === 'small' && w.parts.length === 0 && w.drawing.w === 16 && w.drawing.h === 12 && same(w.drawing.src, ['R', 'S', 'T', 'N']) && same(w.drawing.terms, []));
w = ops.restoreWork({ power: 'toString', size: '__proto__', parts: 'x', drawing: 7 });
t('되살리기: 깨진 저장값에도 멈추지 않음', w.size === 'small' && w.parts.length === 0 && same(w.drawing.terms, []));
t('빌더: 전원 단자 네 가지 · 판 크기 2가지(전원 고르기는 없음)', same(ops.terms, ['R', 'S', 'T', 'N']) && !('powers' in ops) && ops.sizes.big.w === 32 && ops.sizes.big.h === 20 && ops.sizes.small.w === 16);

// (타) 계산 쪽 파일이 이미 있으면 맞물려 본다 — 램프 한 개
try {
  const N = require('../sequence-net.js');
  let lamp = ops.placeTerm(ops.placeTerm(E(), DEVS, 'R', 0, 0).drawing, DEVS, 'N', 0, 1).drawing;   // 단자를 직접 놓는다
  lamp = wire(lamp, [0, 0], [1, 0]).drawing;
  lamp = wire(lamp, [0, 1], [1, 1]).drawing;
  lamp = wire(lamp, [1, 0], [3, 0]).drawing;
  lamp = wire(lamp, [1, 1], [3, 1]).drawing;
  lamp = wire(lamp, [3, 0], [3, 1]).drawing;
  lamp = place(lamp, 'load:GL1', CELL(3, 0, 'v')).drawing;
  const devs = { GL1: { kind: 'lamp', label: '램프', color: 'green' } };
  const cleaned = ops.clean(lamp, { devices: devs, w: 8, h: 6, src: ['R', 'N'] });
  const st = N.initState(devs, {});
  const rs = N.settle(cleaned, devs, st, []);
  t('맞물림: 그린 램프 회로가 BTSeqNet 에서 켜짐', rs.on.GL1 === true && rs.points['0,0'] === 'R' && rs.points['0,1'] === 'N');
  // 옛 위쪽 꼴(v 2)을 정리한 판: R (0,0) · N (7,0) 에서 램프까지 L자로 잇는다
  let top = E2();
  top = ops.lWire(top, [0, 0], [3, 2], devs).drawing;      // 가로 먼저(3 >= 2): (0,0)→(3,0)→(3,2)
  top = ops.lWire(top, [7, 0], [4, 3], devs).drawing;      // 가로 먼저(3 >= 3): (7,0)→(4,0)→(4,3)
  top = place(ops.lWire(top, [3, 2], [3, 3], devs).drawing, 'load:GL1', CELL(3, 2, 'v')).drawing;
  top = ops.lWire(top, [3, 3], [4, 3], devs).drawing;
  const rt = N.settle(ops.clean(top, { devices: devs, w: 8, h: 6, src: ['R', 'N'] }), devs, N.initState(devs, {}), []);
  t('맞물림: 옛 v 2 를 정리한 램프 회로 — R 은 왼쪽 위, N 은 오른쪽 위에서 와서 켜짐', top.v === 3 && rt.points['0,0'] === 'R' && rt.points['7,0'] === 'N' && rt.on.GL1 === true);
  const tpCases = [RAW1(), RAW2(), { v: 2, w: 8, h: 6, src: ['R', 'S', 'T'] }, { v: 1, w: 8, h: 6, src: ['R', 'S', 'T', 'N'] }, { v: 2, w: 8, src: ['N', 'R'] }, null,
    { v: 3, w: 8, h: 6, terms: [{ name: 'N', x: 2, y: 5 }, { name: 'R', x: 0, y: 0 }, { name: 'R', x: 3, y: 3 }, { name: 'X', x: 1, y: 1 }, { name: 'S', x: 2, y: 5 }, { name: 'T', x: 8, y: 0 }, { name: 'S', x: 1.5, y: 1 }, 'x'] }];
  t('맞물림: BTSeqNet.termPoints 와 같은 자리(v 1 · v 2 · 삼상 · 깨진 값 · v 3)', tpCases.every((dd) => same(N.termPoints(dd), ops.termPointsLocal(dd))));
  // 정리 규칙도 같다(BTSeqNet.clean = 여기 cleanDrawing). 키 순서만 다를 수 있어 값으로 견준다
  const canon = (d) => J({ v: d.v, w: d.w, h: d.h, src: d.src, terms: d.terms, wires: d.wires, parts: d.parts, dots: d.dots });
  const clCases = [null, {}, RAW1(), RAW2(), { v: 2, w: 12, h: 10, src: ['R', 'N'], wires: ['0,0,1,0'], parts: [] }, { v: 1, w: 40, src: ['R', 'S', 'T', 'N'], wires: [] },
    { v: 3, terms: [{ name: 'S', x: 1, y: 1 }, { name: 'N', x: 7, y: 5 }, { name: 'R', x: 9, y: 0 }] }, { v: 9, w: 99, h: 1, src: ['X', 'R', 'R', 'N'] }];
  t('맞물림: BTSeqNet.clean 과 같은 정리(단자 옮김 · 버림 포함)', clCases.every((raw) => canon(N.clean(raw, OPT)) === canon(ops.cleanDrawing(raw, OPT))));
} catch (e) {
  console.log('건너뜀 BTSeqNet 맞물림(' + (e && e.message) + ')');
}


// (파) 접속점(교차점) — 선 네 칸이 만나는 점에만 찍는다
let X = E();
X = wire(X, [0, 2], [4, 2]).drawing;
X = wire(X, [2, 0], [2, 4]).drawing;
t('접속점: 가로 · 세로로 긋기만 하면 점은 비어 있음(건너감)', same(X.dots, []));
r = ops.toggleDot(X, 2, 2);
t('접속점: 선 네 칸이 만나는 점에 찍힘', r.changed && same(r.drawing.dots, ['2,2']) && r.msg === '');
let DX = r.drawing;
r = ops.toggleDot(DX, 2, 2);
t('접속점: 다시 누르면 빠짐', r.changed && same(r.drawing.dots, []));
r = ops.toggleDot(X, 1, 2);
t('접속점: 선 네 칸이 아닌 점은 안내하고 안 찍음', !r.changed && r.msg === '네 방향이 만나는 점에만 찍습니다.');
r = ops.toggleDot(X, 9, 9);
t('접속점: 판 밖은 바뀐 것 없음', !r.changed);
t('접속점: 원본 그림은 바뀌지 않음', same(X.dots, []) && same(DX.dots, ['2,2']));
let ds = ops.pushUndo([], X);
t('접속점: 되돌리기에 포함(찍기 전 그림으로 돌아감)', same(ops.popUndo(ds).drawing.dots, []) && ops.popUndo(ops.pushUndo([], DX)).drawing.dots.length === 1);
r = ops.erase(DX, DEVS, CELL(2, 2, 'h'));
t('접속점: 점에 닿은 선을 지우면 점도 같이 빠짐', r.changed && same(r.drawing.dots, []));
r = place(DX, 'SW1:a', CELL(1, 2, 'h'));
t('접속점: 점에 닿은 칸에 부품을 놓아 선이 없어지면 점도 빠짐', r.changed && same(r.drawing.dots, []));
c = clean({ wires: DX.wires, dots: ['2,2', '2,2', '1,2', '99,99', 'x', 5], parts: [] });
t('정리: 접속점 중 판 밖 · 선 네 칸이 아닌 점 · 중복 · 틀린 모양을 버림', same(c.dots, ['2,2']));
c = clean({ wires: ['1,2,2,2'], dots: ['2,2'], parts: [] });
t('정리: 선이 모자라 네 칸이 아니면 접속점을 버림', same(c.dots, []));
c = clean({ wires: DX.wires, parts: [] });
t('정리: dots 가 없는 옛 저장값은 빈 목록', same(c.dots, []));
t('정리: 접속점 있는 그림은 두 번 정리해도 같음', same(clean(clean(DX)), clean(DX)) && same(clean(DX).dots, ['2,2']));
t('읽기: 접속점이 말로 나옴', ops.describe(DX, DEVS, 2, 2).indexOf('접속점') > 0);
t('빈 그림에 dots 자리가 있음', same(E().dots, []));

// (하) 검수 뒤 고친 것
t('읽기: 선 네 칸만 만나는 점은 「건너감」', ops.describe(X, DEVS, 2, 2).indexOf('건너감') > 0 && ops.describe(DX, DEVS, 2, 2).indexOf('건너감') < 0);
t('읽기: T자 점은 건너감이 아님', ops.describe(wire(E(), [0, 3], [4, 3]).drawing, DEVS, 2, 3).indexOf('건너감') < 0);
c = clean({ wires: DX.wires, dots: ['02,2', '2,2'], parts: [] });
t('정리: 접속점 키를 숫자로 다시 적음(\'02,2\' → \'2,2\', 겹치면 하나)', same(c.dots, ['2,2']));
let L3 = wire(E(), [1, 4], [5, 4]).drawing;
r = place(L3, 'load3:M31', PT(2, 4));
t('3상 부하: 이미 그은 가로선 위에 놓으면 U · V · W 사이 선은 지워짐', r.changed &&
  r.drawing.wires.indexOf('2,4,3,4') < 0 && r.drawing.wires.indexOf('3,4,4,4') < 0 &&
  r.drawing.wires.indexOf('1,4,2,4') >= 0 && r.drawing.wires.indexOf('4,4,5,4') >= 0);
r = wire(r.drawing, [1, 4], [5, 4]);
t('3상 부하: U · V · W 사이로는 선을 다시 긋지 않음', !r.changed);

// (거) 자유 형식 화면의 화면 없이 도는 부분 — 단계 정하기 · 저장 판 정리 · 시간으로 끊어 돌리기
t('단계: 저장 표시와 기록 중 큰 쪽(저장 1 · 기록 2 → 통과 2, 지금 단계 3번째)', same(ops.pickStage(1, 2, 4), { passed: 2, cur: 2, done: false }));
t('단계: 저장 3 · 기록 0 → 통과 3', ops.pickStage(3, 0, 4).passed === 3 && ops.pickStage(3, 0, 4).cur === 3);
t('단계: 아무것도 없으면 첫 단계', same(ops.pickStage(0, 0, 4), { passed: 0, cur: 0, done: false }));
t('단계: 모두 통과하면 마지막 단계에 머물고 done', same(ops.pickStage(4, 0, 4), { passed: 4, cur: 3, done: true }));
t('단계: 깨진 값(글자 · 음수 · 단계 수보다 큼)은 바로잡음', ops.pickStage('x', undefined, 4).passed === 0 && ops.pickStage(-3, 1, 4).passed === 1 && ops.pickStage(9, 0, 4).passed === 4);
{
  const o = { devices: DEVS, pieces: ['SW1:a', 'load:GL1'], w: 8, h: 6, src: ['R', 'N'] };
  const raw = JSON.stringify({ v: 1, w: 8, h: 6, src: ['R', 'N'], wires: ['1,0,2,0', '9,9,9,10'], dots: [], parts: [{ s: 'SW1:a', x: 3, y: 0, d: 'h' }, { s: 'SW1:b', x: 3, y: 2, d: 'h' }, { s: 'load:GL2', x: 1, y: 4, d: 'v' }, { s: 'load:GL1', x: 1, y: 3, d: 'v' }] });
  const pb = ops.parseBoard(raw, o);
  t('저장 판: 판 밖 선 · 이 단계에 없는 조각(SW1:b · GL2)을 버리고 나머지는 남김', same(pb.wires, ['1,0,2,0']) && same(pb.parts.map((x) => x.s), ['SW1:a', 'load:GL1']));
  t('저장 판: 깨진 글자 · 없음은 빈 판(크기 · 전원은 단계 설정대로)', same(ops.parseBoard('{oops', o), emptyLike(o)) && same(ops.parseBoard(null, o), emptyLike(o)));
  t('저장 판: 정리한 판을 다시 정리해도 같음', same(ops.parseBoard(JSON.stringify(pb), o), pb));
}
// 저장된 그림이 없을 때 parseBoard 는 BTSeqNet.clean 과 같은 규칙(그림이 없으면 단자 없는 v 3 빈 판)을 따른다
function emptyLike(o) { return ops.emptyDrawing(o.w, o.h, o.src); }

// 시간으로 끊어 돌린 결과 = runTable 의 결과(엔진의 tableRunner · 청솔 3단계, 모범 판과 빈 판)
{
  const S = require('../sequence-engine.js');
  const DATA = require('../sequence-data.js');
  const cs = DATA.walkin.find((w) => w.id === 'cs');
  const clone = (o) => JSON.parse(JSON.stringify(o));
  let inputs = [], loads = [];
  cs.stages.forEach((st) => { inputs = inputs.concat(st.inputs); loads = loads.concat(st.loads); });
  const task3 = { devices: cs.devices, env: cs.env, inputs, loads, explain: cs.stages[2].explain, expect: cs.stages[2].expect };
  const bad = { feed: ['NFB:a'], rungs: [] };
  // 가짜 시계: 부를 때마다 10ms 가 지난다. 숨 돌릴 자리는 줄 세워 놓고 한꺼번에 비운다
  function drive(layout, budget) {
    let clock = 0, waits = 0, got = null, prog = [];
    const queue = [];
    const task = clone(task3); task.devices = cs.devices; task.explain = task3.explain; task.expect = task3.expect;
    ops.sliceRun(S.tableRunner(task, layout), {
      total: 1 << inputs.length, budget, now: () => (clock += 10), wait: (fn) => { waits++; queue.push(fn); },
      onProgress: (f) => prog.push(f), onDone: (r) => { got = r; }
    });
    while (queue.length) queue.shift()();
    return { got, waits, prog };
  }
  const okRun = drive(cs.layout, 40), want = S.runTable(task3, cs.layout);
  t('끊어 돌리기: 모범 판 결과가 runTable 과 같다(통과)', okRun.got && okRun.got.pass === true && same(okRun.got, want));
  t('끊어 돌리기: 한 번에 다 돌지 않고 여러 번 숨을 돌린다', okRun.waits > 20);
  t('끊어 돌리기: 진행은 0~1 사이로 늘기만 하고 끝에 1', okRun.prog.every((f, i) => f >= 0 && f <= 1 && (i === 0 || f >= okRun.prog[i - 1])) && okRun.prog[okRun.prog.length - 1] === 1);
  const badRun = drive(bad, 40), badWant = S.runTable(task3, bad);
  t('끊어 돌리기: 어긋난 판은 같은 자리에서 멈추고 같은 문장', badRun.got && badRun.got.pass === false && badRun.got.at === badWant.at && badRun.got.message === badWant.message && same(badRun.got.v, badWant.v));
  t('끊어 돌리기: 예산을 크게 잡으면 숨 돌림이 줄어도 결과는 같다', same(drive(cs.layout, 4000).got, okRun.got) && drive(cs.layout, 4000).waits < okRun.waits);
  // 멈추기
  let calls = 0, fin = 0; const q = [];
  const job = ops.sliceRun({ step: () => { calls++; return null; } }, { total: 100, budget: 5, now: () => (calls * 10), wait: (fn) => q.push(fn), onDone: () => fin++ });
  q.shift()();
  const afterFirst = calls;
  job.cancel();
  while (q.length) q.shift()();
  t('끊어 돌리기: cancel 하면 더 돌지 않고 끝 알림도 없다', calls === afterFirst && fin === 0);
}

// 그림 계산 · 그림 자료 파일이 있으면 맞물려 본다(없으면 건너뜀)
try {
  const DDATA = require('../sequence-draw-data.js');
  const N2 = require('../sequence-net.js');
  if (!DDATA || typeof N2.tableRunner !== 'function') throw new Error('아직 없음');
  const wk = DDATA.walkin('ds');
  const st4 = wk.stages[wk.stages.length - 1];
  const dr = wk.model;
  let clock2 = 0; const q2 = []; let got2 = null;
  ops.sliceRun(N2.tableRunner(st4.task, dr), { total: 1 << st4.task.inputs.length, now: () => (clock2 += 7), wait: (fn) => q2.push(fn), onDone: (r) => { got2 = r; } });
  while (q2.length) q2.shift()();
  t('맞물림: 동신 ④ 모범 그림을 끊어 돌린 결과가 runTable 과 같다(통과)', got2 && got2.pass === true && same(got2, N2.runTable(st4.task, dr)));
  t('맞물림: 단계마다 그림 자료의 부품 상자 · 조작이 있고 자료 꼴이 맞다', wk.stages.length === 4 && wk.stages.every((s) => Array.isArray(s.pieces) && Array.isArray(s.controls) && s.task) && ops.clean(wk.model, { devices: wk.devices, w: wk.w, h: wk.h, src: wk.src }).parts.length === wk.model.parts.length);
} catch (e) {
  console.log('건너뜀 그림 자료 맞물림(' + (e && e.message) + ')');
}

// (너) 도구 단추 없는 조작 — 순수 함수: L자 선 · 자동 멈춤 · 칸 고르기 · 단자 자리 · 그림 꼴 v · 글자 내리기
// L자로 잇기: 같은 줄이면 곧게, 아니면 움직임이 큰 축 먼저(같으면 가로 먼저)
r = ops.lWire(E(), [1, 1], [4, 1], DEVS);
t('L자: 같은 가로줄이면 곧게 잇는다', r.changed && same(r.drawing.wires, ['1,1,2,1', '2,1,3,1', '3,1,4,1']));
r = ops.lWire(E(), [1, 1], [3, 2], DEVS);
t('L자: 가로가 더 크면 가로 먼저 꺾어 세로로(두 다리 세 칸)', r.changed && same(r.drawing.wires, ['1,1,2,1', '2,1,3,1', '3,1,3,2']));
r = ops.lWire(E(), [1, 1], [2, 4], DEVS);
t('L자: 세로가 더 크면 세로 먼저', r.changed && same(r.drawing.wires, ['1,1,1,2', '1,2,1,3', '1,3,1,4', '1,4,2,4']));
r = ops.lWire(E(), [1, 1], [3, 3], DEVS);
t('L자: 가로 · 세로가 같으면 가로 먼저', r.changed && r.drawing.wires.indexOf('1,1,2,1') >= 0 && r.drawing.wires.indexOf('3,1,3,2') >= 0 && r.drawing.wires.length === 4);
r = ops.lWire(E(), [3, 3], [1, 1], DEVS);
t('L자: 오른쪽 아래에서 왼쪽 위로 끌어도 같은 규칙(가로 먼저 꺾음)', r.changed && same(r.drawing.wires.slice().sort(), ['1,1,1,2', '1,2,1,3', '2,3,3,3', '1,3,2,3'].sort()));
r = ops.lWire(E(), [1, 1], [1, 1], DEVS);
t('L자: 같은 점이면 바뀐 것 없음', !r.changed);
let lbase = ops.lWire(E(), [1, 1], [3, 2], DEVS).drawing;
r = ops.lWire(lbase, [1, 1], [3, 2], DEVS);
t('L자: 이미 있는 선을 다시 따라 끌면 바뀐 것 없음', !r.changed && same(r.drawing, lbase));
r = ops.lWire(E(), [1, 1], [9, 3], DEVS);
t('L자: 판 밖 점이 끼면 바뀐 것 없음', !r.changed);
let lpart = place(wire(E(), [1, 1], [4, 1]).drawing, 'SW1:a', CELL(2, 1, 'h')).drawing;
r = ops.lWire(lpart, [1, 1], [3, 2], DEVS);
t('L자: 부품이 있는 칸은 건너뛰고 나머지 칸만 놓는다', r.changed && r.drawing.wires.indexOf('2,1,3,1') < 0 && r.drawing.wires.indexOf('3,1,3,2') >= 0 && r.drawing.parts.length === 1);
t('L자: 원본 그림은 바뀌지 않음', same(E().wires, []) && lbase !== E());

// 점을 하나씩 눌러 잇다가 멈추는 판정(잇기 전 판 기준)
let sx = wire(E(), [2, 1], [2, 3]).drawing;
t('멈춤: 선이 이미 있는 점', ops.autoStop(sx, DEVS, [2, 2]) === true && ops.autoStop(sx, DEVS, [2, 1]) === true);
t('멈춤: 빈 점은 계속(새 시작 고리)', ops.autoStop(sx, DEVS, [4, 4]) === false);
t('멈춤: 전원 단자(옛 v 2 → R · N 위 양끝)', ops.autoStop(E2(), DEVS, [0, 0]) === true && ops.autoStop(E2(), DEVS, [7, 0]) === true && ops.autoStop(E2(), DEVS, [0, 1]) === false);
t('멈춤: 전원 단자(옛 v 1 → 왼쪽 세로)', ops.autoStop(E1(), DEVS, [0, 1]) === true && ops.autoStop(E1(), DEVS, [7, 0]) === false);
t('멈춤: 직접 놓은 단자 점 · 새 판의 빈 점', ops.autoStop(ET([['N', 3, 5]]), DEVS, [3, 5]) === true && ops.autoStop(E(), DEVS, [0, 0]) === false);
let sp1 = place(E(), 'SW1:a', CELL(3, 3, 'h')).drawing;
t('멈춤: 부품의 끝(칸 양쪽 점)', ops.autoStop(sp1, DEVS, [3, 3]) === true && ops.autoStop(sp1, DEVS, [4, 3]) === true && ops.autoStop(sp1, DEVS, [5, 3]) === false);
let sp3 = place(E(), 'load3:M31', PT(1, 4)).drawing;
t('멈춤: 3상 부하의 U · V · W 점', ops.autoStop(sp3, DEVS, [2, 4]) === true && ops.autoStop(sp3, DEVS, [4, 4]) === false);
t('멈춤: 접속점(선 네 칸이 만나는 점)', ops.autoStop(DX, DEVS, [2, 2]) === true);
t('멈춤: 선만 네 칸 지나가는 점도 선이 있으니 멈춘다', ops.autoStop(X, DEVS, [2, 2]) === true);

// 칸 고르기: 선 · 부품 · 3상 부하 몸통
let pk = ops.pickAt(sx, DEVS, CELL(2, 1, 'v'));
t('고르기: 선이 있는 칸 → 누른 그 한 칸(정본 20절)', same(pk, { kind: 'cell', x: 2, y: 1, dir: 'v' }));
t('고르기: 선도 부품도 없는 칸 → 없음', ops.pickAt(sx, DEVS, CELL(5, 4, 'h')) === null && ops.pickAt(sx, DEVS, null) === null);
t('고르기: 부품이 있는 칸 → 부품 번호', same(ops.pickAt(sp1, DEVS, CELL(3, 3, 'h')), { kind: 'part', i: 0 }));
let cb3 = place(E(), 'CB3:a', CELL(1, 1, 'h')).drawing;
t('고르기: 다극 부품은 어느 극 칸을 눌러도 같은 부품', same(ops.pickAt(cb3, DEVS, CELL(1, 3, 'h')), { kind: 'part', i: 0 }));
t('고르기: 3상 부하는 U · V · W 점이나 부품 번호로 고른다', same(ops.pickAt(sp3, DEVS, PT(3, 4)), { kind: 'part', i: 0 }) && same(ops.pickAt(sp3, DEVS, { kind: 'part', i: 0 }), { kind: 'part', i: 0 }) && ops.pickAt(sp3, DEVS, { kind: 'part', i: 5 }) === null && ops.pickAt(sp3, DEVS, PT(5, 4)) === null);
r = ops.erase(sx, DEVS, ops.pickAt(sx, DEVS, CELL(2, 1, 'v')));
t('고르기: 고른 선 한 칸을 지우면 그 칸만 사라지고 이어진 칸은 남음', r.changed && same(r.drawing.wires, ['2,2,2,3']));
r = ops.erase(sp3, DEVS, ops.pickAt(sp3, DEVS, PT(2, 4)));
t('고르기: 고른 3상 부하를 지우면 부품이 사라짐', r.changed && r.drawing.parts.length === 0);
r = ops.erase(cb3, DEVS, ops.pickAt(cb3, DEVS, CELL(1, 2, 'h')));
t('고르기: 고른 다극 부품을 지우면 통째로 사라짐', r.changed && r.drawing.parts.length === 0);
let bx = ops.pickBox(sx, DEVS, { kind: 'cell', x: 2, y: 1, dir: 'v' });
t('고르기: 테두리는 칸을 감싸는 사각형(viewBox 좌표)', bx && bx.x < 56 + 2 * 32 && bx.x + bx.w > 56 + 2 * 32 && bx.y < 30 + 32 && bx.y + bx.h > 30 + 64);
t('고르기: 고른 선 칸의 테두리 = 그 칸(지우기 단추를 그 옆에 띄움)', same(ops.pickBox(sx, DEVS, pk), bx));
let bxp = ops.pickBox(cb3, DEVS, { kind: 'part', i: 0 });
t('고르기: 다극 부품의 테두리는 세 극을 모두 감쌈', bxp && bxp.y < 30 + 32 && bxp.y + bxp.h > 30 + 3 * 32 && ops.pickBox(sx, DEVS, null) === null && ops.pickBox(sx, DEVS, { kind: 'part', i: 3 }) === null);
let bxl = ops.pickBox(sp3, DEVS, { kind: 'part', i: 0 });
t('고르기: 3상 부하의 테두리는 U · V · W 점과 몸통을 감쌈', bxl && bxl.x < 56 + 32 && bxl.x + bxl.w > 56 + 3 * 32 && bxl.y < 30 + 4 * 32 && bxl.y + bxl.h > 30 + 4 * 32 + 46);

// 전원 단자 자리(대체 함수 = BTSeqNet.termPoints 와 같은 규칙). 옛 꼴은 저장값 변환에만 쓴다
const TP = (d) => ops.termPointsLocal(d);
t('단자(옛 꼴): v 1 단상은 왼쪽 세로 (0,0) (0,1)', same(TP(RAW1()), [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: 0, y: 1 }]));
t('단자(옛 꼴): v 2 단상은 R (0,0) · N (w-1,0)', same(TP(RAW2()), [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: 7, y: 0 }]));
t('단자(옛 꼴): 삼상(R S T)은 v 2 여도 왼쪽 세로', same(TP({ v: 2, w: 8, h: 6, src: ['R', 'S', 'T'] }), [{ name: 'R', x: 0, y: 0 }, { name: 'S', x: 0, y: 1 }, { name: 'T', x: 0, y: 2 }]));
t('단자(옛 꼴): 워크인 네 개(R S T N)는 v 와 상관없이 왼쪽 세로', same(TP({ v: 1, w: 8, src: ['R', 'S', 'T', 'N'] }), TP({ v: 2, w: 8, src: ['R', 'S', 'T', 'N'] })) && TP({ v: 2, w: 8, src: ['R', 'S', 'T', 'N'] })[3].y === 3);
t('단자(옛 꼴): 순서가 N R 이면 위쪽 꼴이 아니라 왼쪽 세로', same(TP({ v: 2, w: 8, h: 6, src: ['N', 'R'] }), [{ name: 'N', x: 0, y: 0 }, { name: 'R', x: 0, y: 1 }]));
t('단자(옛 꼴): 모양이 틀린 자료에도 멈추지 않고 기본(R N 왼쪽 세로)', same(TP(null), [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: 0, y: 1 }]));
t('단자 v 3: terms 그대로(이름 R · S · T · N, 이름 · 점 겹침 · 판 밖 · 정수 아님은 버림)', same(TP({ v: 3, w: 8, h: 6, terms: [{ name: 'N', x: 2, y: 5 }, { name: 'R', x: 0, y: 0 }, { name: 'R', x: 3, y: 3 }, { name: 'X', x: 1, y: 1 }, { name: 'S', x: 2, y: 5 }, { name: 'T', x: 8, y: 0 }, { name: 'S', x: 1.5, y: 1 }, null] }), [{ name: 'N', x: 2, y: 5 }, { name: 'R', x: 0, y: 0 }]));
t('단자 v 3: 새 판은 단자 없음 · terms 가 없거나 깨져도 빈 목록', same(ops.termPoints(E()), []) && same(TP({ v: 3 }), []) && same(TP({ v: 3, terms: 'x' }), []));

// 그림 꼴 v 3(정본 18.2)
t('꼴 v 3: emptyDrawing 은 늘 v 3 · 단자 없음', ops.emptyDrawing(4, 4).v === 3 && same(ops.emptyDrawing(4, 4).terms, []) && ops.emptyDrawing(4, 4, ['R', 'N'], 1).v === 3);
const old1 = { v: 1, w: 8, h: 6, src: ['R', 'N'], wires: ['0,0,1,0'], dots: [], parts: [] };
t('꼴 v 3: copyD 는 옛 그림의 단자를 terms 로 옮기고, v 3 은 단자를 새 사본으로', ops.copyD(old1).v === 3 && same(ops.copyD(old1).terms, [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: 0, y: 1 }]) && ops.copyD(E2()).terms !== E2().terms && same(ops.copyD(E2()).terms, E2().terms));
t('꼴 v 3: 선을 긋고 부품을 놓아도 단자가 그대로', same(wire(E2(), [1, 1], [3, 1]).drawing.terms, E2().terms) && same(place(E1(), 'SW1:a', CELL(1, 1, 'h')).drawing.terms, E1().terms));
t('꼴 v 3: 정리는 늘 v 3(opts.v 는 읽지 않음)', clean({ v: 2 }, { v: 1 }).v === 3 && clean({ v: 1 }).v === 3 && clean({}).v === 3 && ops.cleanDrawing(null, OPT).v === 3);
t('꼴 v 3: 그림이 없으면 단자 없는 빈 판, 빈 저장값({})은 옛 규칙 기본 자리', same(ops.cleanDrawing(null, OPT).terms, []) && same(ops.cleanDrawing(undefined, OPT).terms, []) && same(clean({}).terms, [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: 0, y: 1 }]));
t('꼴 v 3: 옛 v 2 그림은 그 그림 자신의 너비로 N 자리를 구함(12 × 10 → 16 × 10 판에서 N (11,0))', same(ops.cleanDrawing({ v: 2, w: 12, h: 10, src: ['R', 'N'], wires: [], parts: [] }, { w: 16, h: 10, src: ['R', 'N'] }).terms, [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: 11, y: 0 }]));
t('꼴 v 3: 이 판에서 못 쓰는 이름 · 판 밖 단자는 버림', same(clean({ v: 3, terms: [{ name: 'S', x: 1, y: 1 }, { name: 'N', x: 7, y: 5 }, { name: 'R', x: 9, y: 0 }] }).terms, [{ name: 'N', x: 7, y: 5 }]));
t('꼴 v 3: 쓸 수 있는 단자 수는 판 높이와 상관없음(2줄 판에 R S T N)', same(ops.cleanDrawing(null, { w: 4, h: 2, src: ['R', 'S', 'T', 'N'] }).src, ['R', 'S', 'T', 'N']));
t('꼴 v 3: 정리한 뒤 다시 정리해도 같음', same(clean(clean(old1)), clean(old1)) && same(clean(E2()), E2()));
t('꼴 v 3: 빌더 되살리기 — 옛 단상 v 2 그림은 R (0,0) · N (15,0) 단자째, 저장 글자로 오가도 그대로', same(ops.restoreWork({ drawing: { v: 2, w: 16, h: 12, src: ['R', 'N'], wires: [], parts: [] } }).drawing.terms, [{ name: 'R', x: 0, y: 0 }, { name: 'N', x: 15, y: 0 }]) && same(ops.restoreWork(JSON.parse(JSON.stringify(ops.restoreWork({ drawing: { v: 2, wires: ['1,1,2,1'] } })))).drawing, ops.restoreWork({ drawing: { v: 2, wires: ['1,1,2,1'] } }).drawing));

// 글자 아래로 내리기: 바로 위 칸(같은 x, y-1 의 가로 칸)에 다른 부품이 있을 때만
let lb = place(E(), 'SW1:a', CELL(2, 2, 'h')).drawing;
lb = place(lb, 'PB1:a', CELL(2, 3, 'h')).drawing;
lb = place(lb, 'GL1:a', CELL(5, 3, 'h')).drawing;
const lbp = (s, i) => lb.parts[lb.parts.findIndex((p) => p.s === s)];
t('글자: 바로 위 칸에 부품이 있으면 아래로(PB1 은 SW1 아래 칸)', ops.labelBelow(lb, DEVS, lbp('PB1:a')) === true);
t('글자: 위에 부품이 없으면 그대로 위(SW1 · 한참 떨어진 칸)', ops.labelBelow(lb, DEVS, lbp('SW1:a')) === false && ops.labelBelow(lb, DEVS, lbp('GL1:a')) === false);
let lv = place(place(E(), 'SW1:a', CELL(2, 2, 'h')).drawing, 'PB1:a', CELL(3, 3, 'h')).drawing;
t('글자: x 가 다르면(옆 칸 위) 내리지 않음', ops.labelBelow(lv, DEVS, lv.parts[1]) === false);
let lvv = place(place(E(), 'SW1:a', CELL(2, 2, 'v')).drawing, 'PB1:a', CELL(2, 3, 'h')).drawing;
t('글자: 위 칸이 세로 부품이면 가로 칸이 아니므로 내리지 않음', ops.labelBelow(lvv, DEVS, lvv.parts[1]) === false);
t('글자: 세로 부품 · 3상 부하 · 없는 값은 늘 false', ops.labelBelow(lvv, DEVS, lvv.parts[0]) === false && ops.labelBelow(sp3, DEVS, sp3.parts[0]) === false && ops.labelBelow(lb, DEVS, null) === false);
let lm = place(place(E(), 'CB2:a', CELL(2, 1, 'h')).drawing, 'SW1:a', CELL(2, 3, 'h')).drawing;
t('글자: 위의 다극 부품이 그 칸까지 내려와 있어도 센다(2극 아래 칸)', ops.labelBelow(lm, DEVS, lm.parts[1]) === true && ops.labelBelow(lm, DEVS, lm.parts[0]) === false);

// 글자 자리 고르기(labelSides): 먼저 놓은 글자 · 다른 부품 몸통과 겹치지 않는 쪽
const ls1 = ops.labelSides(lb, DEVS);
t('글자 자리: 바로 위에 부품이 있으면 아래(PB1), 없으면 위(SW1)', lbp('PB1:a') && ls1[lb.parts.indexOf(lbp('PB1:a'))] === true && !ls1[lb.parts.indexOf(lbp('SW1:a'))]);
// 자기유지 꼴(m4 를 손으로 그린 판과 같은 자리): 시작(4,2) 바로 아래 유지 접점(4,3), 그 아래 줄 왼쪽 옆(3,4)에 램프 줄 접점
// — 둘째 글자는 아래(위는 시작 접점 몸통에 걸림), 셋째는 위에 쓰면 둘째 글자와 겹치므로 아래, 떨어진 넷째는 위
let lh = place(E(), 'SW1:a', CELL(4, 2, 'h')).drawing;
lh = place(lh, 'SW1:b', CELL(4, 3, 'h')).drawing;
lh = place(lh, 'FU1:a', CELL(3, 4, 'h')).drawing;
lh = place(lh, 'PB1:a', CELL(6, 4, 'h')).drawing;
const ls2 = ops.labelSides(lh, DEVS);
t('글자 자리: 위아래로 붙은 세 줄 — 둘째 · 셋째는 아래, 떨어진 넷째는 위', lh.parts.length === 4 && !ls2[0] && ls2[1] === true && ls2[2] === true && !ls2[3]);
// 위아래 둘 다 걸리면 겹치는 넓이가 작은 쪽 — 위가 몸통에 조금 걸리고 아래가 더 많이 걸리면 위
let lt = place(E(), 'SW1:a', CELL(4, 2, 'h')).drawing;
lt = place(lt, 'PB1:a', CELL(4, 3, 'h')).drawing;
lt = place(lt, 'FU1:a', CELL(3, 4, 'h')).drawing;
const ls3 = ops.labelSides(lt, DEVS);
t('글자 자리: 둘 다 걸리면 덜 걸리는 쪽(누름 버튼 1 은 위)', lt.parts.length === 3 && !ls3[1]);
t('글자 자리: 부품이 없으면 빈 표', Object.keys(ops.labelSides(E(), DEVS)).length === 0);
// 단자 이름 글자 자리를 먼저 잡는다 — 왼쪽에 선이 와서 R 글자가 위로 가면, 바로 오른쪽 칸 부품 이름은 R 글자를 피해 아래로
let lr = wire(ET([['R', 3, 2]]), [2, 2], [3, 2]).drawing;
lr = place(lr, 'SW1:a', CELL(3, 2, 'h')).drawing;
const lrNo = place(wire(E(), [2, 2], [3, 2]).drawing, 'SW1:a', CELL(3, 2, 'h')).drawing;
t('글자 자리: 위로 간 단자 글자를 피해 부품 이름이 아래, 단자가 없으면 위', lr.parts.length === 1 && ops.labelSides(lr, DEVS)[0] === true && lrNo.parts.length === 1 && !ops.labelSides(lrNo, DEVS)[0]);

// (더) 선 한 칸 지우기 · 지우개(정본 20절): 누른 칸만, 문지른 칸만 지운다
const P = (x, y) => ({ x: 56 + x * 32, y: 30 + y * 32 });   // 점 (x, y) 의 판 좌표(viewBox)
const srt = (a) => a.slice().sort();
let rL = ops.lWire(E(), [1, 1], [4, 3], DEVS).drawing;   // (1,1)→(4,1)→(4,3) 꺾인 선 5칸
t('한 칸: 꺾인 선의 한 칸을 지우면 그 칸만 빠지고 나머지 4칸은 남음', rL.wires.length === 5 && (r = ops.erase(rL, DEVS, ops.pickAt(rL, DEVS, CELL(2, 1, 'h'))), r.changed && same(srt(r.drawing.wires), srt(['1,1,2,1', '3,1,4,1', '4,1,4,2', '4,2,4,3']))));
let rT = wire(wire(E(), [0, 2], [6, 2]).drawing, [3, 2], [3, 5]).drawing;   // T자: (3,2) 에서 아래로 갈라짐
r = ops.rub(rL, DEVS, { x: P(1, 1).x + 4, y: P(1, 1).y }, { x: P(3, 1).x - 4, y: P(3, 1).y });
t('지우개: 선을 따라 문지른 두 칸만 지우고 꺾인 뒤쪽은 남음', r.changed && same(srt(r.drawing.wires), srt(['3,1,4,1', '4,1,4,2', '4,2,4,3'])));
r = ops.rub(rL, DEVS, P(1, 1), P(4, 1));
t('지우개: 중간 짚음 없이 한 번에 세 칸을 끌어도 셋 다 지움(꺾인 뒤 세로 두 칸은 남음)', r.changed && same(srt(r.drawing.wires), srt(['4,1,4,2', '4,2,4,3'])));
r = ops.rub(ops.rub(rL, DEVS, P(1, 1), { x: P(2, 1).x + 16, y: P(2, 1).y }).drawing, DEVS, { x: P(2, 1).x + 16, y: P(2, 1).y }, P(4, 1), rL);
t('지우개: 끄는 도중 두 번에 나눠 지워도(시작 판 기준) 한 번에 끈 것과 같음', r.changed && same(srt(r.drawing.wires), srt(['4,1,4,2', '4,2,4,3'])));
r = ops.rub(rT, DEVS, P(3, 2), { x: P(3, 2).x, y: P(3, 4).y + 4 });
t('지우개: T자 아래 가지를 세로로 문지르면 그 가지만(가로선은 남음)', r.changed && same(srt(r.drawing.wires), srt(['0,2,1,2', '1,2,2,2', '2,2,3,2', '3,2,4,2', '4,2,5,2', '5,2,6,2', '3,4,3,5'])));
t('지우개: 갈림점 바로 위만 누르면 어느 칸인지 모호해 아무것도 안 지움', !ops.rub(rT, DEVS, P(3, 2), { x: P(3, 2).x + 3, y: P(3, 2).y + 3 }).changed);
const rEmpty = ops.rub(rT, DEVS, { x: P(0, 3).x + 16, y: P(0, 3).y + 16 }, { x: P(2, 4).x + 16, y: P(2, 4).y + 16 });
t('지우개: 선이 없는 빈 곳을 문지르면 바뀐 것 없음', !rEmpty.changed && rEmpty.drawing === rT);
const hLine = wire(E(), [0, 2], [6, 2]).drawing;   // 가로선 하나
const cross = (dx) => ops.rub(hLine, DEVS, { x: P(3, 2).x + dx, y: P(3, 1).y }, { x: P(3, 2).x + dx, y: P(3, 3).y });   // 점 (3,2) 옆을 세로로 가로지름
t('지우개: 점 가까이(옆 0 · 3 · 5)를 세로로 가로질러도 가로선 한 칸을 지움', [0, 3, 5].every((dx) => { const q = cross(dx); return q.changed && same(srt(q.drawing.wires), srt(hLine.wires.filter((k) => k !== '3,2,4,2'))); }));
t('지우개: 점 왼쪽 3 을 가로지르면 왼쪽 칸을 지움', (() => { const q = cross(-3); return q.changed && same(srt(q.drawing.wires), srt(hLine.wires.filter((k) => k !== '2,2,3,2'))); })());
r = ops.rub(rT, DEVS, { x: P(2, 3).x + 16, y: P(3, 3).y + 3 }, { x: P(3, 3).x + 16, y: P(3, 3).y + 3 });
t('지우개: 세로선의 점 바로 아래(3)를 가로로 가로질러도 세로 한 칸을 지움', r.changed && same(srt(r.drawing.wires), srt(rT.wires.filter((k) => k !== '3,3,3,4'))));
t('지우개가 지울 것: 점 바로 위는 없음 · 선 칸 · 빈 칸은 없음 · 판 밖은 없음', ops.rubTarget(rT, DEVS, P(3, 2)) === null && same(ops.rubTarget(rT, DEVS, { x: P(1, 2).x + 16, y: P(1, 2).y }), { kind: 'cell', x: 1, y: 2, dir: 'h' }) && ops.rubTarget(rT, DEVS, { x: P(1, 4).x + 16, y: P(1, 4).y }) === null && ops.rubTarget(rT, DEVS, { x: -200, y: -200 }) === null);
let rP = place(wire(E(), [0, 1], [6, 1]).drawing, 'SW1:a', CELL(3, 1, 'h')).drawing;   // 선 – 스위치 – 선
r = ops.rub(rP, DEVS, { x: P(2, 1).x + 10, y: P(2, 1).y }, { x: P(5, 1).x - 10, y: P(5, 1).y });
t('지우개: 지나간 자리의 부품도 지움(선 – 스위치 – 선)', r.changed && r.drawing.parts.length === 0 && same(srt(r.drawing.wires), srt(['0,1,1,1', '1,1,2,1', '5,1,6,1'])));
let rR = wire(ET([['R', 2, 0]]), [0, 0], [5, 0]).drawing;
r = ops.rub(rR, DEVS, P(0, 0), P(5, 0));
t('지우개: 전원 단자는 지우지 않음(선만 다 지워지고 R 은 남음)', r.changed && same(r.drawing.wires, []) && same(r.drawing.terms, [{ name: 'R', x: 2, y: 0 }]));
r = ops.rub(sp3, DEVS, { x: P(2, 4).x, y: P(2, 4).y + 26 }, { x: P(2, 4).x, y: P(2, 4).y + 26 });
t('지우개: 3상 부하 몸통을 누르면 그 부하를 지움', r.changed && r.drawing.parts.length === 0);
r = ops.rub(DX, DEVS, { x: P(1, 2).x + 4, y: P(1, 2).y }, { x: P(2, 2).x - 8, y: P(2, 2).y });
t('지우개: 접속점에 닿은 칸을 지우면 접속점도 빠짐(나머지 7칸은 남음)', r.changed && same(r.drawing.dots, []) && r.drawing.wires.length === DX.wires.length - 1);
t('지우개: 판 · 자리가 없으면 바뀐 것 없음', !ops.rub(rT, DEVS, null, P(1, 1)).changed && !ops.rub(rT, DEVS, P(1, 1), null).changed);
t('칸 찾기: 선에서 13 넘게 떨어지면 칸이 아님(누를 때 · 지울 때 같은 폭)', same(ops.cellNear(E(), { x: P(1, 1).x + 16, y: P(1, 1).y + 12 }, 13), { kind: 'cell', x: 1, y: 1, dir: 'h' }) && ops.cellNear(E(), { x: P(1, 1).x + 16, y: P(1, 1).y + 15 }, 13) === null);

// (러) 전원 단자 놓기 · 옮기기 · 지우기(정본 18.2)
r = ops.placeTerm(E(), DEVS, 'R', 0, 0);
t('단자 놓기: 점에 놓임', r.changed && same(r.drawing.terms, [{ name: 'R', x: 0, y: 0 }]) && r.msg === '');
r = ops.placeTerm(r.drawing, DEVS, 'R', 0, 3);
t('단자 놓기: 같은 이름을 다시 놓으면 옮기고 안내', r.changed && same(r.drawing.terms, [{ name: 'R', x: 0, y: 3 }]) && r.msg === 'R 단자를 옮겼습니다.');
r = ops.placeTerm(ET([['R', 0, 0]]), DEVS, 'N', 0, 0);
t('단자 놓기: 다른 단자가 있는 점에는 못 놓고 안내', !r.changed && r.msg === '그 점에는 이미 R 단자가 있습니다.');
t('단자 놓기: 같은 자리에 같은 단자는 바뀐 것 없음', !ops.placeTerm(ET([['R', 0, 0]]), DEVS, 'R', 0, 0).changed);
t('단자 놓기: 이 판에서 못 쓰는 이름(단상 판의 S) · 판 밖은 못 놓음', !ops.placeTerm(E(), DEVS, 'S', 1, 1).changed && !ops.placeTerm(E(), DEVS, 'R', 8, 0).changed && !ops.placeTerm(E(), DEVS, 'R', 1.5, 0).changed);
r = ops.placeTerm(sp3, DEVS, 'R', 2, 4);
t('단자 놓기: 3상 부하 U · V · W 점에는 못 놓고 안내', !r.changed && r.msg === '3상 부하의 U · V · W 점에는 단자를 놓지 않습니다.');
r = ops.placeTerm(ops.placeTerm(ET([], ['R', 'S', 'T', 'N']), DEVS, 'N', 0, 3).drawing, DEVS, 'R', 0, 0);
t('단자 놓기: 단자 목록은 R · S · T · N 순서로', same(r.drawing.terms.map((x) => x.name), ['R', 'N']));
t('단자 놓기: 선 · 부품 끝 점에도 놓을 수 있음(선을 그은 뒤 단자)', ops.placeTerm(rP, DEVS, 'R', 3, 1).changed && ops.placeTerm(rL, DEVS, 'N', 1, 1).changed);
r = ops.erase(ET([['R', 0, 0], ['N', 0, 5]]), DEVS, { kind: 'term', name: 'R' });
t('단자 지우기: 그 단자만 빠짐', r.changed && same(r.drawing.terms, [{ name: 'N', x: 0, y: 5 }]));
t('단자 지우기: 없는 단자는 바뀐 것 없음', !ops.erase(E(), DEVS, { kind: 'term', name: 'R' }).changed);
t('단자 고르기: 이름으로 고르면 자리와 함께', same(ops.pickAt(ET([['N', 2, 5]]), DEVS, { kind: 'term', name: 'N' }), { kind: 'term', name: 'N', x: 2, y: 5 }) && ops.pickAt(E(), DEVS, { kind: 'term', name: 'N' }) === null);
t('단자: 아직 놓지 않은 이름(src 순서)', same(ops.missingTerms(E()), ['R', 'N']) && same(ops.missingTerms(ET([['N', 0, 5]])), ['R']) && same(ops.missingTerms(ET([['R', 0, 0], ['N', 0, 5]])), []) && same(ops.missingTerms(ET([], ['R', 'S', 'T', 'N'])), ['R', 'S', 'T', 'N']));
t('단자: 되돌리기로 놓기 전 판에 돌아감', same(ops.popUndo(ops.pushUndo([], E())).drawing.terms, []));
// 이름 글자 자리: 점 왼쪽이 기본, 왼쪽 칸에 선 · 부품이 있으면 위 → 아래 → 오른쪽
const TL = (d, name) => ops.termLabel(d, ops.termPoints(d).find((x) => x.name === name), DEVS);
t('단자 글자: 기본은 점 왼쪽(오른쪽 끝 맞춤)', TL(ET([['R', 0, 0]]), 'R').anchor === 'end' && TL(ET([['R', 0, 0]]), 'R').box.x2 < 56);
t('단자 글자: 왼쪽에 선이 오면 위', TL(wire(ET([['R', 3, 2]]), [1, 2], [3, 2]).drawing, 'R').anchor === 'middle' && TL(wire(ET([['R', 3, 2]]), [1, 2], [3, 2]).drawing, 'R').box.y2 < 30 + 2 * 32);
t('단자 글자: 왼쪽 칸에 부품이 있어도 위', TL(place(ET([['R', 3, 2]]), 'SW1:a', CELL(2, 2, 'h')).drawing, 'R').box.y2 < 30 + 2 * 32);
let tlBox = wire(wire(ET([['R', 3, 2]]), [1, 2], [3, 2]).drawing, [3, 0], [3, 2]).drawing;
t('단자 글자: 왼쪽 · 위가 막히면 아래', TL(tlBox, 'R').box.y1 > 30 + 2 * 32);

// 독립 검수(12-07) 뒤 고친 것
r = place(ET([['R', 4, 4]]), 'load3:M31', PT(3, 4));
t('3상 부하: 단자가 있는 점(U · V · W 자리)에는 못 놓고 안내', !r.changed && r.msg === '전원 단자가 있는 점에는 3상 부하를 놓지 않습니다. 단자를 비켜 다른 점에 놓으세요.' && same(r.drawing.parts, []));
t('3상 부하: 단자 옆 점에는 놓임', place(ET([['R', 4, 4]]), 'load3:M31', PT(5, 4)).changed && place(ET([['R', 4, 4]]), 'load3:M31', PT(1, 4)).changed);
const SRC4 = ['R', 'S', 'T', 'N'];
t('단자: 요구 이름을 주면 그 이름만 모자람으로 셈(워크인 ①~③ 은 R · N)', same(ops.missingTerms(ET([['R', 0, 0]], SRC4), ['R', 'N']), ['N']) && same(ops.missingTerms(ET([['R', 0, 0], ['N', 0, 3]], SRC4), ['R', 'N']), []) && same(ops.missingTerms(ET([['R', 0, 0], ['N', 0, 3]], SRC4), SRC4), ['S', 'T']) && same(ops.missingTerms(ET([], SRC4), null), SRC4));
{
  const N = require('../sequence-net.js');
  const o = { devices: DEVS, w: 8, h: 6, src: ['R', 'N'] };
  const cn = (d) => J({ v: d.v, w: d.w, h: d.h, src: d.src, terms: d.terms, wires: d.wires, parts: d.parts, dots: d.dots });
  t('저장값이 배열이면 단자 없는 빈 판(그리기 · 계산 쪽 같음)', [[], [1, 2]].every((raw) => same(ops.cleanDrawing(raw, o).terms, []) && cn(N.clean(raw, o)) === cn(ops.cleanDrawing(raw, o))));
}

// 선 위를 눌러도 선 긋기(정본 21절): 누른 자리 → 그 선에서 가장 가까운 점
const WP = (d, b) => ops.wirePointAt(d, b);
t('선 위 누르기: 가로선 한 칸 왼쪽 쪽 · 오른쪽 쪽은 각각 가까운 끝 점', same(WP(hLine, { x: P(1, 2).x + 10, y: P(1, 2).y }), PT(1, 2)) && same(WP(hLine, { x: P(1, 2).x + 20, y: P(1, 2).y + 6 }), PT(2, 2)));
t('선 위 누르기: 세로선(T자 아래 가지)도 가까운 점', same(WP(rT, { x: P(3, 3).x - 5, y: P(3, 3).y + 10 }), PT(3, 3)) && same(WP(rT, { x: P(3, 4).x + 4, y: P(3, 4).y + 20 }), PT(3, 5)));
t('선 위 누르기: 선에서 13 넘게 떨어지면 · 빈 칸 · 판 밖 · 빈 값은 없음', WP(hLine, { x: P(1, 2).x + 16, y: P(1, 2).y + 14 }) === null && WP(rT, { x: P(1, 4).x + 16, y: P(1, 4).y }) === null && WP(hLine, { x: -200, y: -200 }) === null && WP(null, P(1, 2)) === null && WP(hLine, null) === null);
t('선 위 누르기: 부품 칸은 선이 아님(부품은 고르기)', WP(rP, { x: P(3, 1).x + 16, y: P(3, 1).y }) === null && same(WP(rP, { x: P(1, 1).x + 20, y: P(1, 1).y }), PT(2, 1)));
t('선 위 누르기: 선 끝 점 바로 위(왼쪽에만 선)도 그 점', same(WP(hLine, P(6, 2)), PT(6, 2)) && same(WP(rT, P(3, 5)), PT(3, 5)));
r = ops.lWire(hLine, [2, 2], [2, 4], DEVS);
t('선 위 누르기: 고른 점에서 아래로 그으면 가로선에 T자로 붙음(가로선은 그대로)', r.changed && hLine.wires.every((k) => r.drawing.wires.indexOf(k) >= 0) && r.drawing.wires.indexOf('2,2,2,3') >= 0 && r.drawing.wires.indexOf('2,3,2,4') >= 0);

console.log('통과 ' + pass + ' / 전체 ' + total);
if (pass !== total) process.exit(1);
