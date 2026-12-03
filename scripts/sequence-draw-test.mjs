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
const E = () => ops.emptyDrawing(8, 6, ['R', 'N']);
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
t('지우기: 전원 단자는 그림의 일부가 아니어서 남음', same(ops.erase(full, DEVS, CELL(1, 0, 'h')).drawing.src, ['R', 'N']));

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
t('정리: 판 크기 · 전원 이름 · 틀린 자료를 바로잡음', c.v === 1 && c.w === 64 && c.h === 2 && same(c.src, ['R', 'N']) && same(c.wires, []) && same(c.parts, []));
t('정리: 정리한 결과는 새 사본(원본과 다른 객체)', clean(d1) !== d1 && same(clean(d1).wires, d1.wires));
t('정리: 이미 깨끗한 그림은 그대로(두 번 거쳐도 같음)', same(clean(clean(full)), clean(full)) && same(clean(full), full));
t('정리: BTSeqNet 이 없을 때 clean 은 같은 규칙으로 정리', same(ops.clean(full, OPT), clean(full)));

// (자) 말로 읽어 주기 · 안내
let desc = place(wire(E(), [1, 0], [1, 2]).drawing, 'load:MC1', CELL(1, 1, 'v')).drawing;
t('읽기: 가로 · 세로 · 선 · 부품', ops.describe(desc, DEVS, 1, 1) === '가로 2 · 세로 2 · 선 1개 · MC1 코일' && ops.describe(desc, DEVS, 1, 0).indexOf('선 1개') > 0);
t('읽기: 전원 단자 점', ops.describe(E(), DEVS, 0, 1) === '가로 1 · 세로 2 · 전원 단자 N');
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
t('되살리기: 전원 · 판 크기를 읽고 모르는 부품 · 겹친 이름 · 범위 밖 번호를 버림', w.power === 'three' && w.size === 'big' && same(w.parts.map((x) => x.id), ['MC1', 'SW2']) && w.drawing.w === 32 && w.drawing.h === 20 && same(w.drawing.src, ['R', 'S', 'T']));
t('되살리기: 그림도 정리(없는 조각은 버리고 마그네트 주접점은 남김)', w.drawing.parts.length === 1 && w.drawing.parts[0].s === 'MC1:m');
w = ops.restoreWork(null);
t('되살리기: 아무것도 없으면 단상 · 작게 · 빈 판', w.power === 'single' && w.size === 'small' && w.parts.length === 0 && w.drawing.w === 16 && w.drawing.h === 12 && same(w.drawing.src, ['R', 'N']));
w = ops.restoreWork({ power: 'toString', size: '__proto__', parts: 'x', drawing: 7 });
t('되살리기: 깨진 저장값에도 멈추지 않음', w.power === 'single' && w.size === 'small' && w.parts.length === 0);
t('빌더: 전원 3가지 · 판 크기 2가지', Object.keys(ops.powers).length === 3 && same(ops.powers.three4.src, ['R', 'S', 'T', 'N']) && ops.sizes.big.w === 32 && ops.sizes.big.h === 20 && ops.sizes.small.w === 16);

// (타) 계산 쪽 파일이 이미 있으면 맞물려 본다 — 램프 한 개
try {
  const N = require('../sequence-net.js');
  let lamp = ops.emptyDrawing(8, 6, ['R', 'N']);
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

console.log('통과 ' + pass + ' / 전체 ' + total);
if (pass !== total) process.exit(1);
