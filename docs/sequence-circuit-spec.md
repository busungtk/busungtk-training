# 시퀀스 회로 실습 — 설계 정본

> 2026-12-02 사장님 확인(기획·설계). 화면 `sequence.html`. 새 설비를 붙일 때도 이 문서의 「6. 설비 회로」 형식을 따른다.
> 사장님 결정: 쓰는 사람 = 신입 + 기존 직원 / 기초 회로는 직접 잇고 설비 회로는 읽기·고장 찾기 / 설비 회로는 초안을 그린 뒤 사장님이 검수하고, 검수 전에는 「미검수」로 표시한다.

## 1. 파일

| 파일 | 역할 |
|---|---|
| `sequence-engine.js` | 회로 계산. 화면(DOM)을 모른다. 브라우저에서는 `window.BTSeq`, node 에서는 `module.exports` |
| `sequence-data.js` | 부품 설명·과제·설비 회로 자료. `window.BTSeqData` / `module.exports` |
| `sequence-ui.js` | 화면 그리기와 조작. `BTSeq`·`BTSeqData`·`BTTrack` 을 쓴다 |
| `sequence.html` | 화면 틀. 절 3개(`#parts` `#basic` `#equip`) |
| `scripts/sequence-test.mjs` | node 시험. 모범 답과 틀린 답은 여기에만 둔다(`scripts/` 는 배포에서 빠진다) |

빌드 없음. 모듈 문법(`import`/`export`)을 쓰지 않는다(시험 파일만 `.mjs`). 두 자료 파일은 맨 끝에 아래 꼴로 내보낸다.

```js
if (typeof module !== 'undefined' && module.exports) module.exports = X; else window.NAME = X;
```

## 2. 회로를 적는 방식 (칸 배치)

회로는 사다리 꼴이다. 왼쪽 세로선(전원)에서 오른쪽 세로선(N)까지 가로 줄이 여러 개 있고, 줄마다 왼쪽부터 칸(접점)이 직렬로 놓이고 맨 오른쪽에 부하가 있다.

```js
layout = {
  feed: ['ELB:a', 'SW:a'],          // 모든 줄 앞에 직렬로 걸리는 공통 접점. 없으면 []
  rungs: [
    { slots: [ { c: 'STOP:b', p: null }, { c: 'START:a', p: 'R:a' } ], loads: ['R'] },
    { slots: [ { c: 'R:a', p: null } ], loads: ['L1'] }
  ]
}
```

- 접점 표기 `'부품id:a'` 또는 `'부품id:b'`. a = 그 부품이 동작하면 닫힘, b = 동작하면 열림.
- 칸 `{ c, p }`: `c` = 그 칸의 접점(없으면 `null` = 전선, 그냥 통과). `p` = 그 칸과 나란히(병렬) 붙인 접점(없으면 `null`).
- 칸이 통하는 조건 = `c` 가 닫힘(또는 `c` 가 null) **또는** `p` 가 닫힘.
- `loads` = 그 줄 끝에 나란히 붙은 부하·코일 id 목록(1개 이상).

### 부품 종류 (`devices[id].kind`)

| kind | 「동작」 상태가 되는 때 | 비고 |
|---|---|---|
| `switch` | `state.inputs[id] === true` | 유지형. `default: true` 면 처음부터 켜짐 |
| `push` | `state.inputs[id] === true` | 누르는 동안만 |
| `sensor` | `state.env[cond] === true` | `cond` 는 환경 조건 이름(`water`, `hot`) |
| `trip` | `state.tripped[id] === true` | 과전류 계전기. `trip` 으로 걸리고 `reset` 까지 유지 |
| `relay` | 코일에 전기가 와서 켜진 뒤(다음 계산 걸음부터) | 릴레이·마그네트 |
| `timer` | 코일에 전기가 `delay` 초 끊기지 않고 온 뒤 | 코일 전기가 끊기면 바로 복귀, 시간도 0 으로 |
| `fuse` | 항상 동작(= a 접점이 항상 닫힘) | 고장으로만 열린다 |
| `lamp` `heater` `motor` | 접점이 없다(부하) | `color: 'green' | 'red'` 는 램프만 |

### 고장 (`faults` 배열의 원소 `{ dev, mode }`)

- `open` — 그 부품의 모든 접점이 항상 열림
- `closed` — 그 부품의 모든 접점이 항상 닫힘
- `dead` — 부하·코일에 전기가 와도 동작하지 않음(히터 단선, 램프 불량, 코일 단선)

## 3. 계산 규칙 (`sequence-engine.js`)

### 상태

```js
state = { inputs: {}, env: {}, tripped: {}, coil: {}, timers: { T: { tenths: 0, done: false } } }
```

### 한 걸음 계산 `scan`

1. 왼쪽 선: `feed` 접점이 모두 닫혀 있으면 전기가 온다(`rail = true`).
2. 줄마다 왼쪽 칸부터: 칸에 들어온 전기(`in`)가 있고 칸이 통하면 나간다(`out`).
3. 줄 끝의 전기 = 마지막 칸의 `out`(칸이 0개면 `rail`). 그 줄의 `loads` 모두 `powered = 줄 끝 전기`.
4. `on[id] = powered[id] && dead 고장 아님`.
5. 접점은 **이번 걸음을 시작할 때의** 코일·타이머 상태로 본다. 모든 줄을 다 계산한 뒤 코일 상태를 한꺼번에 바꾼다(릴레이가 한 번 움직이는 것 = 한 걸음).

### 안정될 때까지 `settle`

`scan` → 코일(`relay`) 상태를 `on` 값으로 갱신 → 전기가 끊긴 타이머는 `tenths = 0, done = false` → 바뀐 것이 없을 때까지 되풀이. 50 걸음 안에 안 멈추면 `unstable: true`(릴레이가 떨리는 회로).

### 시간 `wait`

0.1초씩 나눠 진행한다. 걸음마다: 코일에 전기가 와 있고(`on`) 아직 `done` 이 아닌 타이머는 `tenths += 1`, `tenths >= delay * 10` 이면 `done = true` → `settle`. 시간은 정수(0.1초 단위)로 센다(소수 오차 방지).

### 내보내는 함수

```js
BTSeq.parseContact('R:a')                      // → { dev: 'R', k: 'a' }
BTSeq.initState(devices, env)                  // → state. switch 는 default 값, env 는 복사
BTSeq.settle(layout, devices, state, faults)   // → result (state 를 직접 바꾼다)
BTSeq.apply(layout, devices, state, action, faults)  // → result
BTSeq.missionLayout(mission, placement)        // → layout (preset 과 placement 를 합침)
BTSeq.canPlace(mission, rungIndex, contact)    // → true/false (줄의 allow 목록)
BTSeq.runChecks(mission, placement)            // → { pass, failedIndex, message, unstable }
```

`runChecks` 는 시나리오를 돌리기 전에 배치를 먼저 본다. 그 줄의 `allow`(없으면 tray)에 없는 접점이 들어 있으면 `{ pass: false, failedIndex: -1, message: 그 줄의 allowMsg }` 를 돌려준다.

`action`: `['on','SW']` `['off','SW']` `['toggle','SW']` `['press','PB']` `['release','PB']` `['env','water',true]` `['trip','OL']` `['reset','OL']` `['wait', 초]`

```js
result = {
  state,
  rail: true,
  feed: [ { c: 'ELB:a', in: true, closed: true, out: true } ],
  rungs: [ { out: true, slots: [ { in: true, out: true, c: { closed: true } /* 또는 null */, p: { closed: false } /* 또는 null */ } ] } ],
  powered: { H1: true },   // 전기가 닿는가
  on: { H1: true },        // 실제로 동작하는가 (릴레이·타이머 코일 포함)
  active: { R: true },     // 접점을 움직이는 「동작」 상태 (2절 표)
  timers: { T: { elapsed: 1.2, delay: 3, done: false } },
  unstable: false
}
```

`runChecks`: 처음 상태(`initState(mission.devices, mission.env)`)에서 `checks` 를 순서대로 돈다(상태는 다음 check 로 이어진다). check 마다 `do` 의 action 을 차례로 적용한 뒤 `expect` 의 모든 id 에 대해 `result.on[id] === 기대값` 인지 본다. 처음 틀린 check 의 번호(0부터)와 `fail` 문장을 돌려준다. `fail` 이 없으면 `'기대한 동작과 다릅니다.'`. 도중에 `unstable` 이면 `pass: false, message: '릴레이가 붙었다 떨어졌다를 되풀이합니다. 자기 코일의 b접점을 자기 줄에 넣지 않았는지 보세요.'`.

## 4. 과제 8개 (`BTSeqData.missions`)

과제 꼴:

```js
{
  id: 'm4', title: '자기유지', goal: '…', learn: '…',
  devices: { … }, env: { … },                      // env 는 sensor 가 있을 때만
  rungs: [ { slots: 2, loads: ['R'], allow: null, allowMsg: null, preset: null } ],
  tray: ['START:a', 'STOP:b', 'R:a', 'R:b'],       // 부품 상자. 같은 접점을 여러 번 넣을 수 있다
  controls: ['START', 'STOP'],                     // 전원을 넣은 뒤 직접 눌러 볼 것
  checks: [ { do: [ … ], expect: { L1: true }, fail: '…' } ]
}
```

- `rungs[i].slots` = 직렬 칸 수. 모든 칸에 나란히 칸(`p`)을 하나씩 붙일 수 있다.
- `rungs[i].allow` = 그 줄에 넣을 수 있는 접점 목록(없으면 tray 전부). `allowMsg` = 못 넣을 때 보여 줄 문장.
- `rungs[i].preset` = 미리 넣어 두고 못 바꾸는 칸. 예 `{ 0: { c: 'R1:a' } }`.
- 배치(`placement`) 키: `'줄.칸'` = 그 칸의 `c`, `'줄.칸p'` = 그 칸의 `p`. 예 `{ '0.0': 'STOP:b', '0.1': 'START:a', '0.1p': 'R:a' }`.

부품 이름(label)과 문장은 아래 그대로 쓴다.

### m1 램프 켜기
- goal: 스위치를 켜면 램프가 켜지고, 끄면 꺼지게 하세요.
- learn: 전기는 전원에서 나와 접점을 지나 부하를 거쳐 돌아갑니다. 중간에 한 곳이라도 열려 있으면 흐르지 않습니다.
- devices: `SW` switch 「스위치」, `L1` lamp green 「램프」
- rungs: `[{ slots: 2, loads: ['L1'] }]` · tray: `SW:a` `SW:b` · controls: `SW`
- checks:
  0. do 없음 → `L1:false` · fail: 스위치를 켜지 않았는데 램프가 켜져 있습니다. 전원과 램프 사이에 스위치 a접점을 넣으세요.
  1. `on SW` → `L1:true` · fail: 스위치를 켰는데 램프가 안 켜집니다.
  2. `off SW` → `L1:false` · fail: 스위치를 껐는데 램프가 안 꺼집니다.

### m2 a접점 · b접점
- goal: 버튼을 누르는 동안 초록 램프가 켜지고 빨간 램프는 꺼지게 하세요. 손을 떼면 반대가 됩니다.
- learn: a접점은 평소에 떨어져 있다가 동작하면 붙고, b접점은 평소에 붙어 있다가 동작하면 떨어집니다.
- devices: `PB` push 「누름 버튼」, `L1` lamp green 「초록 램프」, `L2` lamp red 「빨간 램프」
- rungs: `[{ slots: 1, loads: ['L1'] }, { slots: 1, loads: ['L2'] }]` · tray: `PB:a` `PB:b` · controls: `PB`
- checks:
  0. do 없음 → `L1:false, L2:true` · fail: 버튼을 누르지 않았을 때는 빨간 램프만 켜져 있어야 합니다.
  1. `press PB` → `L1:true, L2:false` · fail: 버튼을 누르면 초록 램프가 켜지고 빨간 램프가 꺼져야 합니다.
  2. `release PB` → `L1:false, L2:true` · fail: 손을 떼면 처음 상태로 돌아와야 합니다.

### m3 릴레이로 켜기
- goal: 스위치는 릴레이 코일만 켜고, 히터는 릴레이 접점이 켜게 하세요.
- learn: 스위치에는 작은 전기만 흐르고, 큰 전기는 릴레이(마그네트) 접점이 켜고 끕니다. 큰 부하를 작은 스위치로 다루는 방법입니다.
- devices: `SW` switch 「스위치」, `R` relay 「릴레이 R」, `H1` heater 「히터」
- rungs: `[{ slots: 1, loads: ['R'], allow: ['SW:a', 'SW:b'], allowMsg: '이 줄은 릴레이 코일을 켜는 줄입니다. 스위치를 넣으세요.' }, { slots: 1, loads: ['H1'], allow: ['R:a', 'R:b'], allowMsg: '히터 줄에는 큰 전기가 흐릅니다. 스위치 대신 릴레이 접점을 넣으세요.' }]`
- tray: `SW:a` `SW:b` `R:a` `R:b` · controls: `SW`
- checks:
  0. do 없음 → `H1:false` · fail: 스위치를 켜지 않았는데 히터가 켜져 있습니다.
  1. `on SW` → `H1:true` · fail: 스위치를 켰는데 히터가 안 켜집니다.
  2. `off SW` → `H1:false` · fail: 스위치를 껐는데 히터가 안 꺼집니다.
  3. do 없음 → `R:false` · fail: 스위치가 꺼져 있는데 릴레이 코일에 전기가 와 있습니다. 코일 줄에는 스위치 a접점을 넣으세요.

### m4 자기유지
- goal: 시작 버튼에서 손을 떼도 램프가 계속 켜져 있게 만드세요. 정지 버튼을 누르면 꺼져야 합니다.
- learn: 릴레이가 자기 a접점으로 자기 코일을 붙잡는 것이 자기유지입니다. 제어반의 기동·정지 회로가 거의 다 이 꼴입니다.
- devices: `START` push 「시작 버튼」, `STOP` push 「정지 버튼」, `R` relay 「릴레이 R」, `L1` lamp green 「램프」
- rungs: `[{ slots: 2, loads: ['R'] }, { slots: 1, loads: ['L1'] }]` · tray: `START:a` `STOP:b` `R:a` `R:b` · controls: `START` `STOP`
- checks:
  0. do 없음 → `L1:false` · fail: 아무것도 누르지 않았는데 램프가 켜져 있습니다.
  1. `press START` → `L1:true` · fail: 시작 버튼을 눌러도 램프가 안 켜집니다.
  2. `release START` → `L1:true` · fail: 손을 떼면 램프가 꺼집니다. 시작 버튼과 나란히 무엇을 넣어야 할까요?
  3. `press STOP` → `L1:false` · fail: 정지 버튼을 눌러도 안 꺼집니다. 정지 버튼은 눌렀을 때 회로가 끊겨야 합니다.
  4. `release STOP` → `L1:false` · fail: 정지 버튼에서 손을 떼자 다시 켜졌습니다.
  5. `press STOP`, `press START` → `L1:false` · fail: 정지 버튼을 누른 채 시작 버튼을 누르면 켜집니다. 정지 버튼 접점은 다른 접점과 나란히 두지 말고 혼자 한 칸에 넣으세요.

### m5 인터록
- goal: 둘이 동시에 켜지면 안 되는 회로입니다. 먼저 켠 쪽만 켜지고, 나중에 켠 쪽은 안 켜지게 하세요.
- learn: 상대 릴레이의 b접점을 내 줄에 넣으면, 상대가 켜져 있는 동안 나는 켜지지 않습니다. 이것이 인터록입니다.
- devices: `SW1` switch 「스위치 1」, `SW2` switch 「스위치 2」, `R1` relay 「릴레이 R1」, `R2` relay 「릴레이 R2」, `L1` lamp green 「램프 1」, `L2` lamp red 「램프 2」
- rungs: `[{ slots: 2, loads: ['R1'] }, { slots: 2, loads: ['R2'] }, { slots: 1, loads: ['L1'], preset: { 0: { c: 'R1:a' } } }, { slots: 1, loads: ['L2'], preset: { 0: { c: 'R2:a' } } }]`
- tray: `SW1:a` `SW2:a` `R1:a` `R1:b` `R2:a` `R2:b` · controls: `SW1` `SW2`
- checks:
  0. do 없음 → `L1:false, L2:false` · fail: 아무것도 켜지 않았는데 램프가 켜져 있습니다.
  1. `on SW1` → `L1:true, L2:false` · fail: 스위치 1을 켜면 램프 1만 켜져야 합니다.
  2. `on SW2` → `L1:true, L2:false` · fail: 둘이 동시에 켜졌습니다. 상대 릴레이의 b접점을 내 줄에 넣으면 막힙니다.
  3. `off SW1` → `L1:false, L2:true` · fail: 먼저 켠 쪽을 껐는데 다른 쪽이 안 켜집니다.
  4. `on SW1` → `L1:false, L2:true` · fail: 램프 2가 켜져 있는 동안에는 램프 1이 켜지면 안 됩니다.
  5. `off SW2` → `L1:true, L2:false` · fail: 스위치 2를 끄면 기다리던 램프 1이 켜져야 합니다.

### m6 타이머
- goal: 스위치를 켜고 3초 뒤에 램프가 켜지게 하세요.
- learn: 타이머는 코일에 전기가 온 뒤 정한 시간이 지나야 접점이 바뀝니다. 제상이나 순서대로 켜는 회로에 씁니다.
- devices: `SW` switch 「스위치」, `T` timer delay 3 「타이머 T (3초)」, `L1` lamp green 「램프」
- rungs: `[{ slots: 1, loads: ['T'] }, { slots: 1, loads: ['L1'] }]` · tray: `SW:a` `T:a` `T:b` · controls: `SW`
- checks:
  0. do 없음 → `L1:false` · fail: 스위치를 켜지 않았는데 램프가 켜져 있습니다.
  1. `on SW` → `L1:false` · fail: 스위치를 켜자마자 램프가 켜졌습니다. 램프 줄에는 타이머 접점을 넣으세요.
  2. `wait 2` → `L1:false` · fail: 3초가 되기 전에 램프가 켜졌습니다.
  3. `wait 1.5` → `L1:true` · fail: 3초가 지나도 램프가 안 켜집니다.
  4. `off SW` → `L1:false` · fail: 스위치를 껐는데 램프가 안 꺼집니다.
  5. do 없음 → `T:false` · fail: 스위치가 꺼져 있는데 타이머 코일에 전기가 와 있습니다. 타이머 줄에는 스위치 a접점만 넣으세요.

### m7 온도로 히터 끊기
- goal: 물이 설정 온도보다 차가우면 히터가 켜지고, 설정 온도에 닿으면 꺼지게 하세요. 작동램프는 히터와 같이 켜지고 꺼집니다.
- learn: 온도조절기는 온도에 따라 접점이 붙고 떨어지는 스위치입니다. 보온배식대가 이 방식입니다.
- devices: `SW` switch 「스위치」, `TC` sensor cond hot 「온도조절기」, `H1` heater 「히터」, `L1` lamp red 「작동램프」
- `TC.contactLabel`: `{ a: '설정 온도에 닿으면 닫힘', b: '설정 온도 아래면 닫힘' }` · env: `{ hot: false }` · `envLabels: { hot: '설정 온도에 도달' }`
- rungs: `[{ slots: 2, loads: ['H1', 'L1'] }]` · tray: `SW:a` `TC:a` `TC:b` · controls: `SW` `env:hot`
- checks:
  0. do 없음 → `H1:false, L1:false` · fail: 스위치를 켜지 않았는데 히터가 켜져 있습니다.
  1. `on SW` → `H1:true, L1:true` · fail: 물이 차가운데 히터가 안 켜집니다. 온도조절기 접점 종류를 보세요.
  2. `env hot true` → `H1:false, L1:false` · fail: 설정 온도에 닿았는데 히터가 안 꺼집니다. 이대로면 물이 끓습니다.
  3. `env hot false` → `H1:true, L1:true` · fail: 물이 식었는데 히터가 다시 안 켜집니다.
  4. `off SW` → `H1:false, L1:false` · fail: 스위치를 껐는데 히터가 안 꺼집니다.

### m8 과부하 정지
- goal: 모터를 자기유지로 돌리다가, 과부하가 걸리면 스스로 멈추게 하세요. 과부하를 풀어도 사람이 다시 누르기 전에는 돌지 않아야 합니다.
- learn: 과전류 계전기의 b접점을 마그네트 코일 줄에 직렬로 넣습니다. 과부하가 걸리면 코일이 꺼지고 자기유지도 풀립니다.
- devices: `START` push 「시작 버튼」, `STOP` push 「정지 버튼」, `OL` trip 「과전류 계전기」, `MC` relay 「마그네트 MC」, `M` motor 「팬 모터」
- rungs: `[{ slots: 3, loads: ['MC'] }, { slots: 1, loads: ['M'], allow: ['MC:a', 'MC:b'], allowMsg: '모터 줄에는 큰 전기가 흐릅니다. 마그네트 접점을 넣으세요.' }]`
- tray: `START:a` `STOP:b` `OL:a` `OL:b` `MC:a` `MC:b` · controls: `START` `STOP` `trip:OL`
- checks:
  0. do 없음 → `M:false` · fail: 아무것도 누르지 않았는데 모터가 돕니다.
  1. `press START`, `release START` → `M:true` · fail: 시작 버튼에서 손을 떼면 모터가 멈춥니다. 자기유지가 빠졌습니다.
  2. `trip OL` → `M:false` · fail: 과부하가 걸렸는데 모터가 계속 돕니다. 이대로면 모터가 탑니다.
  3. `reset OL` → `M:false` · fail: 과부하를 풀자마자 모터가 혼자 다시 돕니다. 사람이 다시 눌러야 돌아야 합니다.
  4. `press START`, `release START` → `M:true` · fail: 과부하를 푼 뒤 시작 버튼을 눌러도 모터가 안 돕니다.
  5. `press STOP`, `release STOP` → `M:false` · fail: 정지 버튼을 눌러도 모터가 안 멈춥니다.
  6. `trip OL`, `press START` → `M:false` · fail: 과부하가 걸린 채 시작 버튼을 누르면 모터가 돕니다. 과전류 계전기 접점은 다른 접점과 나란히 두지 말고 혼자 한 칸에 넣으세요.
  7. `release START`, `reset OL`, `press STOP`, `press START` → `M:false` · fail: 정지 버튼을 누른 채 시작 버튼을 누르면 모터가 돕니다. 정지 버튼 접점은 다른 접점과 나란히 두지 말고 혼자 한 칸에 넣으세요.

> 2026-12-02 독립 검수 뒤 보탠 것: m3 의 3번, m4 의 5번, m6 의 5번, m8 의 6·7번. 앞의 시나리오만으로는 「꺼져 있을 때 코일에 전기가 와 있는 회로」와 「정지·과부하 접점을 돌아가는 회로」가 통과했다. 보탠 뒤에는 통과하는 모든 배치가 모범 답과 똑같이 움직인다. 모든 칸 조합을 대입해 확인했다 — m5 를 뺀 7개는 입력·코일의 모든 조합에서 같고, m5(통과 1,024개)는 스위치를 하나씩 바꿔 실제로 닿는 상태에서 같다(두 릴레이가 동시에 붙은, 닿지 않는 상태에서만 계산이 다른 배치가 768개 있다). 과제를 새로 만들 때도 같은 대입을 한다.

## 5. 부품 설명 15개 (`BTSeqData.parts`)

꼴 `{ id, name, alias, does, where, note }`. `sym` = 화면에 그릴 기호 종류(`contact-a` `contact-b` `coil` `lamp` `heater` `motor` `breaker` `switch` `push` `timer` `sensor` `fuse`).

| id | name | alias | sym | does | where | note |
|---|---|---|---|---|---|---|
| elb | 누전차단기 | ELB | breaker | 전기가 새거나 너무 많이 흐르면 스스로 떨어져 전기를 끊습니다. | 보온배식대 · 온장고 · 소독고 · 워크인 | 자꾸 떨어지면 다시 올리기 전에 원인부터 찾습니다. |
| sw | 스위치 | 유지형 스위치 | switch | 켜면 켜진 채로, 끄면 꺼진 채로 있습니다. | 보온배식대 방수 스위치 · 국솥 전원 스위치 | |
| pb | 누름 버튼 | 푸시버튼 | push | 누르는 동안만 접점이 바뀌고, 손을 떼면 돌아옵니다. | 제어반의 기동 · 정지 버튼 | |
| ca | a접점 | 평소 열림 | contact-a | 평소에 떨어져 있다가 동작하면 붙습니다. | 모든 스위치 · 릴레이 | 기동 쪽에 씁니다. |
| cb | b접점 | 평소 닫힘 | contact-b | 평소에 붙어 있다가 동작하면 떨어집니다. | 모든 스위치 · 릴레이 | 정지 · 보호 쪽에 씁니다. |
| relay | 릴레이 | 계전기 | coil | 코일에 작은 전기를 주면 접점이 움직입니다. | 소독고 파워 릴레이 · 콤프 기동 릴레이 | |
| mc | 마그네트 | 전자접촉기 · MC | coil | 릴레이와 같은 원리로 히터 · 콤프 · 모터 같은 큰 전기를 켜고 끕니다. | 워크인 · 테이블 냉장고 · 보온배식대(일부 기종) | 접점이 닳으면 전기는 오는데 안 돌고, 붙어 버리면 안 꺼집니다. |
| timer | 타이머 | | timer | 코일에 전기가 온 뒤 정한 시간이 지나면 접점이 바뀝니다. | 소독고 타이머 · 제상 타이머 · 온장고 가동 타이머 | |
| eocr | 과전류 계전기 | EOCR | sensor | 모터 · 콤프에 전기가 너무 많이 흐르면 접점을 떼어 마그네트를 끕니다. | 워크인 | 설정값을 올려서 안 떨어지게 하지 않습니다. 떨어진 원인을 찾습니다. |
| tc | 온도조절기 | 서모스탯 | sensor | 온도에 따라 접점이 붙고 떨어집니다. | 보온배식대 · 온장고 · 냉장고 | |
| float | 플로트 스위치 | 수위 스위치 | sensor | 물 높이에 따라 뜨개가 오르내리며 접점이 바뀝니다. | 보온배식대 · 제빙기 | 석회나 기름에 걸리면 물이 있어도 없다고 읽습니다. |
| door | 도어 스위치 | 리미트 스위치 | sensor | 문이 열리면 접점이 바뀝니다. | 소독고 안전 스위치 · 쇼케이스 | 소독고는 문이 열리면 UV 램프가 꺼져야 합니다. |
| hlps | 고저압 스위치 | 압력 스위치 | sensor | 냉매 압력이 너무 높거나 낮으면 접점이 떨어져 콤프를 멈춥니다. | 워크인 · 테이블 냉장고 · 쇼케이스 | 리셋을 누르기 전에 원인부터 봅니다. |
| tco | 과열방지 퓨즈 | TCO | fuse | 너무 뜨거워지면 끊어지는 마지막 안전장치입니다. 한 번 끊기면 바꿔야 합니다. | 보온배식대 · 온장고 | 퓨즈만 바꾸고 끝내지 않습니다. 왜 과열됐는지(조절기 · 마그네트)를 같이 봅니다. |
| lamp | 표시 램프 | 전원램프 · 작동램프 | lamp | 전원램프(녹색)는 전기가 들어와 있음을, 작동램프(적색)는 히터에 전기가 가고 있음을 알려 줍니다. | 보온배식대 · 온장고 · 국솥 | 램프만 죽어도 고장으로 접수됩니다. |

## 6. 설비 회로 (`BTSeqData.equip`)

설비 하나 = 원소 하나. 새 설비를 붙일 때: ① 주방닥터 점검 표준의 부품 이름을 그대로 쓴다 ② 회로 초안을 그린다 ③ `verified: false` 로 올린다 ④ 사장님 검수를 받으면 `verified: true`, `verifiedAt` 을 적는다. **검수 전에는 화면에 「미검수 · 초안」이 보여야 한다.**

### 보온배식대 (id `bain-marie`)

```js
{
  id: 'bain-marie',
  title: '보온배식대',
  variant: '습식 · 히터 2개 · 조절기가 히터를 직접 끊는 기종',
  verified: false, verifiedAt: null,
  draftNote: '부품 목록과 점검 표준으로 그린 초안입니다. 플로트 · 온도조절기 · 과열퓨즈의 자리는 검수 전입니다.',
  source: '주방닥터 점검 표준(보온배식대). 2026-09-09 확정: 플로트식 · 히터 병렬 · 조절기 감지부는 수조 바닥면',
  devices: {
    ELB: { kind: 'switch', label: '누전차단기', default: true },
    SW:  { kind: 'switch', label: '스위치', default: false },
    FS:  { kind: 'sensor', label: '플로트 스위치', cond: 'water' },
    TC:  { kind: 'sensor', label: '온도조절기', cond: 'hot' },
    FU:  { kind: 'fuse',   label: '과열퓨즈' },
    GL:  { kind: 'lamp',   label: '전원램프', color: 'green' },
    H1:  { kind: 'heater', label: '히터 1' },
    H2:  { kind: 'heater', label: '히터 2' },
    RL:  { kind: 'lamp',   label: '작동램프', color: 'red' }
  },
  env: { water: true, hot: false },
  envLabels: { water: '수조에 물 있음', hot: '설정 온도에 도달' },
  controls: ['SW', 'env:water', 'env:hot'],
  layout: {
    feed: ['ELB:a', 'SW:a'],
    rungs: [
      { slots: [], loads: ['GL'] },
      { slots: [ { c: 'FS:a', p: null }, { c: 'TC:b', p: null }, { c: 'FU:a', p: null } ], loads: ['H1', 'H2', 'RL'] }
    ]
  },
  read: [
    '전원에서 누전차단기와 스위치를 지나면 전원램프(녹색)가 켜집니다.',
    '히터 줄은 플로트(물 있음) → 온도조절기(설정 온도 아래) → 과열퓨즈를 모두 지나야 전기가 갑니다.',
    '히터 2개와 작동램프(적색)는 나란히 붙어 있습니다. 히터에 전기가 가는 동안 작동램프가 켜집니다.',
    '안 데워지는데 작동램프가 켜져 있으면 히터 쪽을, 꺼져 있으면 그 앞(플로트 · 온도조절기 · 과열퓨즈)을 봅니다.'
  ],
  faults: [ /* 아래 표 */ ],
  quiz: ['h1-open', 'fs-open', 'tc-closed', 'rl-dead', 'sw-open', 'no-water']
}
```

고장 목록(`faults`): `{ id, label, fault, env, explain }`. `fault` 가 null 이면 고장이 아닌 상황이다.

| id | label | fault | env(문제 시작 때) | explain |
|---|---|---|---|---|
| h1-open | 히터 1 단선 | `{dev:'H1',mode:'dead'}` | | 작동램프는 켜지는데 히터가 하나만 가열해 물이 미지근합니다. 히터를 하나씩 재면 한쪽이 끊겨 있습니다. |
| fs-open | 플로트가 아래로 걸림 | `{dev:'FS',mode:'open'}` | | 물이 있는데도 없다고 읽어 히터가 안 켜집니다. 플로트 앞까지는 전기가 오고 뒤로는 안 갑니다. |
| fs-closed | 플로트가 위로 걸림 | `{dev:'FS',mode:'closed'}` | | 물이 없어도 히터가 켜집니다. 이대로 두면 히터가 탑니다. |
| tc-closed | 온도조절기 접점이 붙음 | `{dev:'TC',mode:'closed'}` | | 설정 온도에 닿아도 히터가 안 꺼집니다. 물이 끓습니다. |
| tc-open | 온도조절기가 안 붙음 | `{dev:'TC',mode:'open'}` | | 물이 차가운데도 히터가 안 켜집니다. 조절기 앞까지는 전기가 오고 뒤로는 안 갑니다. |
| fu-open | 과열퓨즈 끊김 | `{dev:'FU',mode:'open'}` | | 퓨즈 앞까지는 전기가 오고 뒤로는 안 갑니다. 퓨즈만 바꾸지 말고 왜 과열됐는지 같이 봅니다. |
| rl-dead | 작동램프 불량 | `{dev:'RL',mode:'dead'}` | | 히터는 가열하는데 작동램프만 꺼져 있습니다. 기계는 정상이고 램프만 바꿉니다. |
| gl-dead | 전원램프 불량 | `{dev:'GL',mode:'dead'}` | | 히터와 작동램프는 정상인데 전원램프만 꺼져 있습니다. |
| sw-open | 스위치 접점 불량 | `{dev:'SW',mode:'open'}` | | 스위치를 켜도 전원램프가 안 켜집니다. 스위치 앞까지는 전기가 오고 뒤로는 안 갑니다. |
| no-water | 고장 아님 · 물이 없음 | `null` | `{water:false}` | 기계는 정상입니다. 수조에 물이 없어 플로트가 히터를 막고 있습니다. 물을 채우고 켜도록 안내합니다. |

## 7. 화면 (`sequence.html` + `sequence-ui.js`)

틀은 `products.html` 을 따른다: `brand.css`, 머리 띠(`b-mast`), 붙박이 목차(`toc`), 절(`section.section`), 맨 끝에 supabase CDN → `curriculum.js` → `cases-data.js` → `tracker.js defer`. 그 뒤에 `sequence-engine.js` → `sequence-data.js` → `sequence-ui.js`.
기록 장치(`tracker.js`)는 `curriculum.js` 에 등록된 단원의 `anchor` 와 같은 id 의 절을 찾아 「왜 배우나」·시간 측정·「다 봤어요」를 스스로 붙인다. **절을 `display:none` 으로 숨기는 탭을 쓰지 않는다**(세 절을 세로로 쌓는다).

### 머리 띠
- 돌아가기 「← 교육 홈」(`index.html`) · 작은 제목 「기술 교육 · 전기」 · 큰 제목 「시퀀스 회로 실습」
- 설명: 제어반 안에서 전기가 어떤 순서로 흐르는지, 화면에서 직접 이어 보고 켜 봅니다.
- 알림 2개: 「**화면 실습입니다.** 실물 제어반 결선은 선임과 함께합니다.」 / 「**설비 회로에는 검수 전 초안이 있습니다.** 「미검수」 표시를 확인하세요.」

### 절 1 `#parts` 부품 알기
- 제목 「부품 알기」, 한 줄 「우리 설비 제어반에 실제로 나오는 부품입니다.」
- 맨 위에 눌러 보는 작은 본보기 1개: 버튼을 누르고 있는 동안 a접점은 붙고 b접점은 떨어지는 것을 기호로 보여 준다.
- 부품 15개를 줄 목록으로(장식 카드 금지): 기호(SVG) · 이름과 다른 이름 · 하는 일 · 우리 설비 어디에 · 주의(있을 때만).

### 절 2 `#basic` 기초 회로 잇기
- 왼쪽: 과제 목록 8개(통과한 과제에 체크). 오른쪽: 과제 문장(goal) → 회로판 → 부품 상자 → 버튼 줄 → 판정 문장.
- 회로판은 SVG. 왼쪽 세로선, 줄마다 칸, 줄 끝에 부하(여러 개면 세로로 나란히), 오른쪽 세로선. 접점은 기호(a접점 `┤├`, b접점 `┤/├`)와 이름을 같이 보여 준다. 코일은 원, 램프는 원 안에 ×, 히터는 지그재그 상자, 모터는 원 안에 M.
- 넣기: 부품 상자에서 접점을 누르면 고른 상태가 되고, 빈 칸을 누르면 들어간다. 고른 것 없이 채워진 칸을 누르면 빠진다. 칸 아래의 「＋ 나란히」를 누르면 그 칸과 나란히 넣는다. 끌어다 놓기는 쓰지 않는다(터치 화면).
- `allow` 에 없는 접점을 넣으려 하면 `allowMsg` 를 판정 문장 자리에 보여 주고 넣지 않는다. `preset` 칸은 바꿀 수 없다.
- 「전원 넣기」: 켜 보는 상태가 된다. 전기가 닿는 선과 부품을 주황(`--accent`)으로, 켜진 램프는 제 색, 가열 중인 히터는 따뜻한 색, 도는 모터는 「도는 중」 글자로. `controls` 의 조작 단추가 나온다 — `push` 는 누르는 동안만(pointerdown / pointerup · pointerleave · pointercancel), `switch` 는 누를 때마다 바뀜, `env:이름` 은 체크, `trip:id` 는 「과부하 걸기 / 풀기」. 타이머가 있으면 0.1초마다 `wait 0.1` 을 적용하고 「지난 시간 / 설정 시간」(예: `1.5 / 3초`)을 보여 준다(화면을 떠나면 멈춘다). 「고치기」를 누르면 넣는 상태로 돌아간다.
- 「채점」: `BTSeq.runChecks`. 통과면 초록 상자에 「통과」와 `learn` 문장, 아니면 `message`.
- 「비우기」: 그 과제의 배치를 지운다.
- 배치는 과제마다 `localStorage` 키 `bt-seq-board-<과제id>` 에 둔다.
- 기록: 채점할 때마다 학습자가 골라져 있으면(`BTTrack.getWho()`) `BTTrack.update(이름, fn)` 으로 `l.quiz['seq:basic#' + 과제id]` 를 `{ ok, tries(+1), last(ISO 시각), unit: 'seq:basic' }` 로 적는다. 학습자가 없으면 저장하지 않고 「학습자를 고르면 기록이 남습니다.」를 보여 준다. 화면을 열 때 `BTTrack.fetchLearn(이름)` 으로 통과한 과제를 읽어 체크한다. **`tracker.js` 는 고치지 않는다**(learn 에 새 칸을 만들면 `norm()` 이 지운다 — 그래서 quiz 칸을 쓴다).

### 절 3 `#equip` 우리 설비 회로
- 설비 고르기(지금은 보온배식대 하나). `verified: false` 면 이름 옆에 「미검수 · 초안」 표시와 `draftNote`.
- 「켜 보기」: 회로판(같은 그리기 함수, 칸은 못 바꿈) + `controls` 조작 + 읽는 순서(`read`) 번호 목록. 「고장 넣어 보기」에서 고장 하나를 고르면 회로에 걸리고 `explain` 이 보인다.
- 「고장 찾기」: `quiz` 의 6문제를 섞어서 낸다. 문제마다 숨은 고장이 걸려 있고 `env` 가 있으면 그 값으로 시작한다. **전기가 닿는 선의 색은 숨긴다.** 램프·히터의 켜짐은 보인다. 조작 단추는 그대로 쓴다. 테스터: 칸 뒤·부하 앞의 점을 누르면 그 자리에 「전기 있음 / 없음」이 찍힌다(누른 횟수를 센다). 보기(설비의 `faults` 10개 label)에서 하나를 골라 「답하기」 → 맞음/틀림과 `explain`. 기록은 `l.quiz['seq:equip#bm-' + 고장id]`, `unit: 'seq:equip'`.

### 모양
- 색은 `brand.css` 변수만. 전기 = `--accent`, 켜진 녹색 램프 = `--ok`, 켜진 적색 램프 = `--bad`, 가열 = `#f59e0b`. 그림자·그라데이션·글로우 금지. 모서리는 `--radius`·`--radius-box`.
- 움직임은 색 바뀜 150ms 뿐. `prefers-reduced-motion` 을 지킨다.
- 누를 수 있는 것은 `<button>` 이거나 `role="button" tabindex="0"` + Enter/Space. 한국어 `aria-label`.
- 화면이 좁으면 회로판은 가로로 밀어 본다(`overflow-x: auto`). 과제 목록은 위로 올라간다.

## 8. 교육 과정 등록 (`curriculum.js`)

냉동 참고 자료 묶음 뒤에 새 묶음으로 3개. `roles: ['tech']`, `topics: ['elec']`, `page: 'sequence.html'`, `ko: 0`.

| id | anchor | week | prio | studyMin | q | prereq | title |
|---|---|---|---|---|---|---|---|
| seq:parts | parts | 3 | 권장 | 20 | 0 | `['p1:day2']` | 시퀀스 회로 · 부품 알기 |
| seq:basic | basic | 3 | 권장 | 60 | 0 | `['seq:parts']` | 시퀀스 회로 · 기초 회로 잇기 |
| seq:equip | equip | 4 | 권장 | 30 | 0 | `['seq:basic']` | 시퀀스 회로 · 우리 설비 회로 읽기 |

- `q` 는 0 으로 둔다. 편성표의 시간 계산이 `studyMin + q × 4.5분`(풀이 1.5 + 간격 복습 3)인데, 과제 8개·고장 찾기 6문제에 드는 시간은 이미 `studyMin` 60·30분에 들어 있고 간격 복습 대상도 아니다. `q` 를 8·6 으로 두면 96분·57분으로 부풀어 나온다.

- why(parts): 제어반을 열었을 때 무엇이 접점이고 무엇이 부하인지 알아봐야 회로도가 읽힙니다.
- why(basic): 자기유지와 인터록을 한 번 직접 이어 보면, 처음 보는 제어반 회로도에서도 같은 꼴이 눈에 들어옵니다.
- why(equip): 전기가 어디까지 오고 어디서 끊겼는지 따라가는 것이 전기 고장 진단의 전부입니다. 화면에서 먼저 연습합니다.

검수 전 설비 회로가 섞여 있어 「필수」가 아니라 「권장」으로 둔다. `index.html` 은 고치지 않는다(다른 작업이 진행 중).
