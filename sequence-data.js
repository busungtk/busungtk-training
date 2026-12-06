/* 시퀀스 회로 실습 — 자료 (sequence-data.js)
 * 부품 설명 15개 · 과제 8개 · 설비 회로.
 * 과제마다 answer(모범 배치 한 가지)와 explain(해설)을 둔다 — 막힌 사람이 「답 · 해설 보기」로 연다(2026-12-04 사장님 「모르겠으면 봐야지. 해설지랑」).
 * 냉동 시퀀스 두 도면(walkin)은 13절.
 * 정본: docs/sequence-circuit-spec.md 4~6절. 전역은 BTSeqData 하나. */
(function () {
  'use strict';

  var parts = [
    { id: 'elb', name: '누전차단기', alias: 'ELB', sym: 'breaker', does: '전기가 새거나 너무 많이 흐르면 스스로 떨어져 전기를 끊습니다. 단상은 R · N 두 선을 같이 끊습니다(2극).', where: '보온배식대 · 온장고 · 소독고 · 워크인', note: '자꾸 떨어지면 다시 올리기 전에 원인부터 찾습니다.' },
    { id: 'sw', name: '스위치', alias: '유지형 스위치', sym: 'switch', does: '켜면 켜진 채로, 끄면 꺼진 채로 있습니다.', where: '보온배식대 방수 스위치 · 국솥 전원 스위치', note: '' },
    { id: 'pb', name: '누름 버튼', alias: '푸시버튼', sym: 'push', does: '누르는 동안만 접점이 바뀌고, 손을 떼면 돌아옵니다.', where: '제어반의 기동 · 정지 버튼', note: '' },
    { id: 'ca', name: 'a접점', alias: '평소 열림', sym: 'contact-a', does: '평소에 떨어져 있다가 동작하면 붙습니다.', where: '모든 스위치 · 릴레이', note: '기동 쪽에 씁니다.' },
    { id: 'cb', name: 'b접점', alias: '평소 닫힘', sym: 'contact-b', does: '평소에 붙어 있다가 동작하면 떨어집니다.', where: '모든 스위치 · 릴레이', note: '정지 · 보호 쪽에 씁니다.' },
    { id: 'relay', name: '릴레이', alias: '계전기', sym: 'coil', does: '코일에 작은 전기를 주면 접점이 움직입니다.', where: '소독고 파워 릴레이 · 콤프 기동 릴레이', note: '' },
    { id: 'mc', name: '마그네트', alias: '전자접촉기 · MC', sym: 'coil', does: '릴레이와 같은 원리로 히터 · 콤프 · 모터 같은 큰 전기를 켜고 끕니다.', where: '워크인 · 테이블 냉장고 · 보온배식대(일부 기종)', note: '접점이 닳으면 전기는 오는데 안 돌고, 붙어 버리면 안 꺼집니다.' },
    { id: 'timer', name: '타이머', alias: '', sym: 'timer', does: '코일에 전기가 온 뒤 정한 시간이 지나면 접점이 바뀝니다.', where: '소독고 타이머 · 제상 타이머 · 온장고 가동 타이머', note: '' },
    { id: 'eocr', name: '과전류 계전기', alias: 'EOCR', sym: 'sensor', does: '모터 · 콤프에 전기가 너무 많이 흐르면 접점을 떼어 마그네트를 끕니다.', where: '워크인', note: '설정값을 올려서 안 떨어지게 하지 않습니다. 떨어진 원인을 찾습니다.' },
    { id: 'tc', name: '온도조절기', alias: '서모스탯', sym: 'sensor', does: '온도에 따라 접점이 붙고 떨어집니다.', where: '보온배식대 · 온장고 · 냉장고', note: '' },
    { id: 'float', name: '플로트 스위치', alias: '수위 스위치', sym: 'sensor', does: '물 높이에 따라 뜨개가 오르내리며 접점이 바뀝니다.', where: '보온배식대 · 제빙기', note: '석회나 기름에 걸리면 물이 있어도 없다고 읽습니다.' },
    { id: 'door', name: '도어 스위치', alias: '리미트 스위치', sym: 'sensor', does: '문이 열리면 접점이 바뀝니다.', where: '소독고 안전 스위치 · 쇼케이스', note: '소독고는 문이 열리면 UV 램프가 꺼져야 합니다.' },
    { id: 'hlps', name: '고저압 스위치', alias: '압력 스위치', sym: 'sensor', does: '냉매 압력이 너무 높거나 낮으면 접점이 떨어져 콤프를 멈춥니다.', where: '워크인 · 테이블 냉장고 · 쇼케이스', note: '리셋을 누르기 전에 원인부터 봅니다.' },
    { id: 'tco', name: '과열방지 퓨즈', alias: 'TCO', sym: 'fuse', does: '너무 뜨거워지면 끊어지는 마지막 안전장치입니다. 한 번 끊기면 바꿔야 합니다.', where: '보온배식대 · 온장고', note: '퓨즈만 바꾸고 끝내지 않습니다. 왜 과열됐는지(조절기 · 마그네트)를 같이 봅니다.' },
    { id: 'lamp', name: '표시 램프', alias: '전원램프 · 작동램프', sym: 'lamp', does: '전원램프(녹색)는 전기가 들어와 있음을, 작동램프(적색)는 히터에 전기가 가고 있음을 알려 줍니다.', where: '보온배식대 · 온장고 · 국솥', note: '램프만 죽어도 고장으로 접수됩니다.' }
  ];

  var missions = [
    {
      id: 'm1', title: '램프 켜기',
      goal: '스위치를 켜면 램프가 켜지고, 끄면 꺼지게 하세요.',
      learn: '전기는 전원에서 나와 접점을 지나 부하를 거쳐 돌아갑니다. 중간에 한 곳이라도 열려 있으면 흐르지 않습니다.',
      devices: {
        SW: { kind: 'switch', label: '스위치' },
        L1: { kind: 'lamp', label: '램프', color: 'green' }
      },
      env: {},
      rungs: [{ slots: 2, loads: ['L1'], allow: null, allowMsg: null, preset: null }],
      tray: ['SW:a', 'SW:b'],
      controls: ['SW'],
      checks: [
        { do: [], expect: { L1: false }, fail: '스위치를 켜지 않았는데 램프가 켜져 있습니다. 전원과 램프 사이에 스위치 a접점을 넣으세요.' },
        { do: [['on', 'SW']], expect: { L1: true }, fail: '스위치를 켰는데 램프가 안 켜집니다.' },
        { do: [['off', 'SW']], expect: { L1: false }, fail: '스위치를 껐는데 램프가 안 꺼집니다.' }
      ],
      answer: { '0.0': 'SW:a' },
      explain: [
        '램프 앞에 스위치 a접점 하나를 넣습니다.',
        '스위치를 켜면 a접점이 붙어 전원 → 스위치 → 램프로 전기가 이어집니다. 끄면 접점이 떨어져 끊깁니다.',
        'b접점을 넣으면 거꾸로 됩니다. 스위치를 꺼 둔 동안 램프가 켜져 있고, 켜면 꺼집니다.'
      ]
    },
    {
      id: 'm2', title: 'a접점 · b접점',
      goal: '버튼을 누르는 동안 초록 램프가 켜지고 빨간 램프는 꺼지게 하세요. 손을 떼면 반대가 됩니다.',
      learn: 'a접점은 평소에 떨어져 있다가 동작하면 붙고, b접점은 평소에 붙어 있다가 동작하면 떨어집니다.',
      devices: {
        PB: { kind: 'push', label: '누름 버튼' },
        L1: { kind: 'lamp', label: '초록 램프', color: 'green' },
        L2: { kind: 'lamp', label: '빨간 램프', color: 'red' }
      },
      env: {},
      rungs: [
        { slots: 1, loads: ['L1'], allow: null, allowMsg: null, preset: null },
        { slots: 1, loads: ['L2'], allow: null, allowMsg: null, preset: null }
      ],
      tray: ['PB:a', 'PB:b'],
      controls: ['PB'],
      checks: [
        { do: [], expect: { L1: false, L2: true }, fail: '버튼을 누르지 않았을 때는 빨간 램프만 켜져 있어야 합니다.' },
        { do: [['press', 'PB']], expect: { L1: true, L2: false }, fail: '버튼을 누르면 초록 램프가 켜지고 빨간 램프가 꺼져야 합니다.' },
        { do: [['release', 'PB']], expect: { L1: false, L2: true }, fail: '손을 떼면 처음 상태로 돌아와야 합니다.' }
      ],
      answer: { '0.0': 'PB:a', '1.0': 'PB:b' },
      explain: [
        '초록 램프 앞에 누름 버튼 a접점, 빨간 램프 앞에 누름 버튼 b접점을 넣습니다.',
        '버튼 하나에 a접점과 b접점이 같이 들어 있어 누르면 둘이 한꺼번에 바뀝니다.',
        '누르기 전: a접점은 떨어져 있어 초록은 꺼져 있고, b접점은 붙어 있어 빨강은 켜져 있습니다.',
        '누르는 동안: a접점이 붙어 초록이 켜지고, b접점이 떨어져 빨강이 꺼집니다. 손을 떼면 처음으로 돌아옵니다.'
      ]
    },
    {
      id: 'm3', title: '릴레이로 켜기',
      goal: '스위치는 릴레이 코일만 켜고, 히터는 릴레이 접점이 켜게 하세요.',
      learn: '스위치에는 작은 전기만 흐르고, 큰 전기는 릴레이(마그네트) 접점이 켜고 끕니다. 큰 부하를 작은 스위치로 다루는 방법입니다.',
      devices: {
        SW: { kind: 'switch', label: '스위치' },
        R: { kind: 'relay', label: '릴레이 R' },
        H1: { kind: 'heater', label: '히터' }
      },
      env: {},
      rungs: [
        { slots: 1, loads: ['R'], allow: ['SW:a', 'SW:b'], allowMsg: '이 줄은 릴레이 코일을 켜는 줄입니다. 스위치를 넣으세요.', preset: null },
        { slots: 1, loads: ['H1'], allow: ['R:a', 'R:b'], allowMsg: '히터 줄에는 큰 전기가 흐릅니다. 스위치 대신 릴레이 접점을 넣으세요.', preset: null }
      ],
      tray: ['SW:a', 'SW:b', 'R:a', 'R:b'],
      controls: ['SW'],
      checks: [
        { do: [], expect: { H1: false }, fail: '스위치를 켜지 않았는데 히터가 켜져 있습니다.' },
        { do: [['on', 'SW']], expect: { H1: true }, fail: '스위치를 켰는데 히터가 안 켜집니다.' },
        { do: [['off', 'SW']], expect: { H1: false }, fail: '스위치를 껐는데 히터가 안 꺼집니다.' },
        { do: [], expect: { R: false }, fail: '스위치가 꺼져 있는데 릴레이 코일에 전기가 와 있습니다. 코일 줄에는 스위치 a접점을 넣으세요.' }
      ],
      answer: { '0.0': 'SW:a', '1.0': 'R:a' },
      explain: [
        '릴레이 R 코일 앞에 스위치 a접점, 히터 앞에 릴레이 R a접점을 넣습니다.',
        '스위치를 켜면 코일에 전기가 와서 릴레이가 붙고, 릴레이 a접점이 닫혀 히터가 켜집니다.',
        '스위치에는 코일을 움직일 작은 전기만 흐르고, 히터의 큰 전기는 릴레이 접점으로 흐릅니다.',
        '히터 앞에 릴레이 b접점을 넣으면 거꾸로, 릴레이가 쉬는 동안 히터가 켜져 있게 됩니다.'
      ]
    },
    {
      id: 'm4', title: '자기유지',
      goal: '시작 버튼에서 손을 떼도 램프가 계속 켜져 있게 만드세요. 정지 버튼을 누르면 꺼져야 합니다.',
      learn: '릴레이가 자기 a접점으로 자기 코일을 붙잡는 것이 자기유지입니다. 제어반의 기동·정지 회로가 거의 다 이 꼴입니다.',
      devices: {
        START: { kind: 'push', label: '시작 버튼' },
        STOP: { kind: 'push', label: '정지 버튼' },
        R: { kind: 'relay', label: '릴레이 R' },
        L1: { kind: 'lamp', label: '램프', color: 'green' }
      },
      env: {},
      rungs: [
        { slots: 2, loads: ['R'], allow: null, allowMsg: null, preset: null },
        { slots: 1, loads: ['L1'], allow: null, allowMsg: null, preset: null }
      ],
      tray: ['START:a', 'STOP:b', 'R:a', 'R:b'],
      controls: ['START', 'STOP'],
      checks: [
        { do: [], expect: { L1: false }, fail: '아무것도 누르지 않았는데 램프가 켜져 있습니다.' },
        { do: [['press', 'START']], expect: { L1: true }, fail: '시작 버튼을 눌러도 램프가 안 켜집니다.' },
        { do: [['release', 'START']], expect: { L1: true }, fail: '손을 떼면 램프가 꺼집니다. 시작 버튼과 나란히 무엇을 넣어야 할까요?' },
        { do: [['press', 'STOP']], expect: { L1: false }, fail: '정지 버튼을 눌러도 안 꺼집니다. 정지 버튼은 눌렀을 때 회로가 끊겨야 합니다.' },
        { do: [['release', 'STOP']], expect: { L1: false }, fail: '정지 버튼에서 손을 떼자 다시 켜졌습니다.' },
        { do: [['press', 'STOP'], ['press', 'START']], expect: { L1: false }, fail: '정지 버튼을 누른 채 시작 버튼을 누르면 켜집니다. 정지 버튼 접점은 다른 접점과 나란히 두지 말고 혼자 한 칸에 넣으세요.' }
      ],
      answer: { '0.0': 'STOP:b', '0.1': 'START:a', '0.1p': 'R:a', '1.0': 'R:a' },
      explain: [
        '릴레이 R 코일 앞에 정지 버튼 b접점 → 시작 버튼 a접점을 직렬로 넣고, 시작 버튼 a접점과 나란히 릴레이 R a접점을 넣습니다. 램프 앞에는 릴레이 R a접점을 넣습니다.',
        '시작 버튼을 누르면 코일이 붙고, 나란히 넣은 R a접점이 닫힙니다. 손을 떼도 전기가 R a접점으로 돌아 들어가 코일이 계속 붙어 있습니다. 이것이 자기유지입니다.',
        '정지 버튼 b접점은 평소 붙어 있다가, 누르면 떨어져 코일로 가는 전기를 끊습니다. 코일이 떨어지면 R a접점도 열려 자기유지가 풀립니다.',
        '정지 버튼은 혼자 한 칸에 둡니다. R a접점과 나란히 두면 그 접점으로 전기가 돌아가 정지가 안 먹고, 시작 버튼과 나란히 두면 시작 버튼을 누르고 있는 동안 정지가 안 먹습니다.'
      ]
    },
    {
      id: 'm5', title: '인터록',
      goal: '둘이 동시에 켜지면 안 되는 회로입니다. 먼저 켠 쪽만 켜지고, 나중에 켠 쪽은 안 켜지게 하세요.',
      learn: '상대 릴레이의 b접점을 내 줄에 넣으면, 상대가 켜져 있는 동안 나는 켜지지 않습니다. 이것이 인터록입니다.',
      devices: {
        SW1: { kind: 'switch', label: '스위치 1' },
        SW2: { kind: 'switch', label: '스위치 2' },
        R1: { kind: 'relay', label: '릴레이 R1' },
        R2: { kind: 'relay', label: '릴레이 R2' },
        L1: { kind: 'lamp', label: '램프 1', color: 'green' },
        L2: { kind: 'lamp', label: '램프 2', color: 'red' }
      },
      env: {},
      rungs: [
        { slots: 2, loads: ['R1'], allow: null, allowMsg: null, preset: null },
        { slots: 2, loads: ['R2'], allow: null, allowMsg: null, preset: null },
        { slots: 1, loads: ['L1'], allow: null, allowMsg: null, preset: { 0: { c: 'R1:a' } } },
        { slots: 1, loads: ['L2'], allow: null, allowMsg: null, preset: { 0: { c: 'R2:a' } } }
      ],
      tray: ['SW1:a', 'SW2:a', 'R1:a', 'R1:b', 'R2:a', 'R2:b'],
      controls: ['SW1', 'SW2'],
      checks: [
        { do: [], expect: { L1: false, L2: false }, fail: '아무것도 켜지 않았는데 램프가 켜져 있습니다.' },
        { do: [['on', 'SW1']], expect: { L1: true, L2: false }, fail: '스위치 1을 켜면 램프 1만 켜져야 합니다.' },
        { do: [['on', 'SW2']], expect: { L1: true, L2: false }, fail: '둘이 동시에 켜졌습니다. 상대 릴레이의 b접점을 내 줄에 넣으면 막힙니다.' },
        { do: [['off', 'SW1']], expect: { L1: false, L2: true }, fail: '먼저 켠 쪽을 껐는데 다른 쪽이 안 켜집니다.' },
        { do: [['on', 'SW1']], expect: { L1: false, L2: true }, fail: '램프 2가 켜져 있는 동안에는 램프 1이 켜지면 안 됩니다.' },
        { do: [['off', 'SW2']], expect: { L1: true, L2: false }, fail: '스위치 2를 끄면 기다리던 램프 1이 켜져야 합니다.' }
      ],
      answer: { '0.0': 'SW1:a', '0.1': 'R2:b', '1.0': 'SW2:a', '1.1': 'R1:b' },
      explain: [
        '릴레이 R1 코일 앞에 스위치 1 a접점 → 릴레이 R2 b접점, 릴레이 R2 코일 앞에 스위치 2 a접점 → 릴레이 R1 b접점을 넣습니다. 램프 1 앞에는 릴레이 R1 a접점, 램프 2 앞에는 릴레이 R2 a접점을 넣습니다(빈칸 넣기에서는 처음부터 들어 있습니다).',
        'R1 이 붙어 있으면 R1 b접점이 떨어져 R2 쪽이 끊깁니다. 그래서 스위치 2를 켜도 R2 는 붙지 못합니다. 반대도 같습니다.',
        '스위치 1을 끄면 R1 이 떨어지고 R1 b접점이 다시 닫혀, 켜 둔 스위치 2 쪽 R2 가 그때 붙습니다.',
        '내 쪽에 넣는 것은 「상대」의 b접점입니다. 자기 b접점을 넣으면 붙자마자 스스로 끊겨, 붙었다 떨어졌다를 되풀이합니다.'
      ]
    },
    {
      id: 'm6', title: '타이머',
      goal: '스위치를 켜고 3초 뒤에 램프가 켜지게 하세요.',
      learn: '타이머는 코일에 전기가 온 뒤 정한 시간이 지나야 접점이 바뀝니다. 제상이나 순서대로 켜는 회로에 씁니다.',
      devices: {
        SW: { kind: 'switch', label: '스위치' },
        T: { kind: 'timer', label: '타이머 T (3초)', delay: 3 },
        L1: { kind: 'lamp', label: '램프', color: 'green' }
      },
      env: {},
      rungs: [
        { slots: 1, loads: ['T'], allow: null, allowMsg: null, preset: null },
        { slots: 1, loads: ['L1'], allow: null, allowMsg: null, preset: null }
      ],
      tray: ['SW:a', 'T:a', 'T:b'],
      controls: ['SW'],
      checks: [
        { do: [], expect: { L1: false }, fail: '스위치를 켜지 않았는데 램프가 켜져 있습니다.' },
        { do: [['on', 'SW']], expect: { L1: false }, fail: '스위치를 켜자마자 램프가 켜졌습니다. 램프 줄에는 타이머 접점을 넣으세요.' },
        { do: [['wait', 2]], expect: { L1: false }, fail: '3초가 되기 전에 램프가 켜졌습니다.' },
        { do: [['wait', 1.5]], expect: { L1: true }, fail: '3초가 지나도 램프가 안 켜집니다.' },
        { do: [['off', 'SW']], expect: { L1: false }, fail: '스위치를 껐는데 램프가 안 꺼집니다.' },
        { do: [], expect: { T: false }, fail: '스위치가 꺼져 있는데 타이머 코일에 전기가 와 있습니다. 타이머 줄에는 스위치 a접점만 넣으세요.' }
      ],
      answer: { '0.0': 'SW:a', '1.0': 'T:a' },
      explain: [
        '타이머 T 코일 앞에 스위치 a접점, 램프 앞에 타이머 T a접점을 넣습니다.',
        '스위치를 켜면 타이머 코일에 전기가 오고, 3초가 지나야 T a접점이 닫혀 램프가 켜집니다.',
        '스위치를 끄면 코일 전기가 끊기고 T 접점이 바로 처음으로 돌아가 램프가 꺼집니다.',
        '램프 앞에 스위치 a접점을 넣으면 기다림 없이 바로 켜집니다. T b접점을 넣으면 거꾸로, 스위치를 켜기 전부터 켜져 있다가 켜고 3초 뒤에 꺼집니다.'
      ]
    },
    {
      id: 'm7', title: '온도로 히터 끊기',
      goal: '물이 설정 온도보다 차가우면 히터가 켜지고, 설정 온도에 닿으면 꺼지게 하세요. 작동램프는 히터와 같이 켜지고 꺼집니다.',
      learn: '온도조절기는 온도에 따라 접점이 붙고 떨어지는 스위치입니다. 보온배식대가 이 방식입니다.',
      devices: {
        SW: { kind: 'switch', label: '스위치' },
        TC: { kind: 'sensor', label: '온도조절기', cond: 'hot', contactLabel: { a: '설정 온도에 닿으면 닫힘', b: '설정 온도 아래면 닫힘' } },
        H1: { kind: 'heater', label: '히터' },
        L1: { kind: 'lamp', label: '작동램프', color: 'red' }
      },
      env: { hot: false },
      envLabels: { hot: '설정 온도에 도달' },
      rungs: [{ slots: 2, loads: ['H1', 'L1'], allow: null, allowMsg: null, preset: null }],
      tray: ['SW:a', 'TC:a', 'TC:b'],
      controls: ['SW', 'env:hot'],
      checks: [
        { do: [], expect: { H1: false, L1: false }, fail: '스위치를 켜지 않았는데 히터가 켜져 있습니다.' },
        { do: [['on', 'SW']], expect: { H1: true, L1: true }, fail: '물이 차가운데 히터가 안 켜집니다. 온도조절기 접점 종류를 보세요.' },
        { do: [['env', 'hot', true]], expect: { H1: false, L1: false }, fail: '설정 온도에 닿았는데 히터가 안 꺼집니다. 이대로면 물이 끓습니다.' },
        { do: [['env', 'hot', false]], expect: { H1: true, L1: true }, fail: '물이 식었는데 히터가 다시 안 켜집니다.' },
        { do: [['off', 'SW']], expect: { H1: false, L1: false }, fail: '스위치를 껐는데 히터가 안 꺼집니다.' }
      ],
      answer: { '0.0': 'SW:a', '0.1': 'TC:b' },
      explain: [
        '히터 · 작동램프 앞에 스위치 a접점 → 온도조절기 b접점(설정 온도 아래면 닫힘)을 직렬로 넣습니다.',
        '스위치와 온도조절기는 직렬이라 둘 다 닫혀야 히터가 켜집니다. 히터와 작동램프는 나란히 붙어 있어 같이 켜지고 같이 꺼집니다.',
        '물이 차가우면 온도조절기 b접점이 닫혀 있어 히터가 켜집니다. 설정 온도에 닿으면 접점이 열려 히터가 꺼지고, 식으면 다시 닫힙니다.',
        '온도조절기 a접점(설정 온도에 닿으면 닫힘)을 넣으면 거꾸로, 차가울 때는 안 켜지고 뜨거워져야 켜집니다.'
      ]
    },
    {
      id: 'm8', title: '과부하 정지',
      goal: '모터를 자기유지로 돌리다가, 과부하가 걸리면 스스로 멈추게 하세요. 과부하를 풀어도 사람이 다시 누르기 전에는 돌지 않아야 합니다.',
      learn: '과전류 계전기의 b접점을 마그네트 코일 줄에 직렬로 넣습니다. 과부하가 걸리면 코일이 꺼지고 자기유지도 풀립니다.',
      devices: {
        START: { kind: 'push', label: '시작 버튼' },
        STOP: { kind: 'push', label: '정지 버튼' },
        OL: { kind: 'trip', label: '과전류 계전기' },
        MC: { kind: 'relay', label: '마그네트 MC' },
        M: { kind: 'motor', label: '팬 모터' }
      },
      env: {},
      rungs: [
        { slots: 3, loads: ['MC'], allow: null, allowMsg: null, preset: null },
        { slots: 1, loads: ['M'], allow: ['MC:a', 'MC:b'], allowMsg: '모터 줄에는 큰 전기가 흐릅니다. 마그네트 접점을 넣으세요.', preset: null }
      ],
      tray: ['START:a', 'STOP:b', 'OL:a', 'OL:b', 'MC:a', 'MC:b'],
      controls: ['START', 'STOP', 'trip:OL'],
      checks: [
        { do: [], expect: { M: false }, fail: '아무것도 누르지 않았는데 모터가 돕니다.' },
        { do: [['press', 'START'], ['release', 'START']], expect: { M: true }, fail: '시작 버튼에서 손을 떼면 모터가 멈춥니다. 자기유지가 빠졌습니다.' },
        { do: [['trip', 'OL']], expect: { M: false }, fail: '과부하가 걸렸는데 모터가 계속 돕니다. 이대로면 모터가 탑니다.' },
        { do: [['reset', 'OL']], expect: { M: false }, fail: '과부하를 풀자마자 모터가 혼자 다시 돕니다. 사람이 다시 눌러야 돌아야 합니다.' },
        { do: [['press', 'START'], ['release', 'START']], expect: { M: true }, fail: '과부하를 푼 뒤 시작 버튼을 눌러도 모터가 안 돕니다.' },
        { do: [['press', 'STOP'], ['release', 'STOP']], expect: { M: false }, fail: '정지 버튼을 눌러도 모터가 안 멈춥니다.' },
        { do: [['trip', 'OL'], ['press', 'START']], expect: { M: false }, fail: '과부하가 걸린 채 시작 버튼을 누르면 모터가 돕니다. 과전류 계전기 접점은 다른 접점과 나란히 두지 말고 혼자 한 칸에 넣으세요.' },
        { do: [['release', 'START'], ['reset', 'OL'], ['press', 'STOP'], ['press', 'START']], expect: { M: false }, fail: '정지 버튼을 누른 채 시작 버튼을 누르면 모터가 돕니다. 정지 버튼 접점은 다른 접점과 나란히 두지 말고 혼자 한 칸에 넣으세요.' }
      ],
      answer: { '0.0': 'STOP:b', '0.1': 'OL:b', '0.2': 'START:a', '0.2p': 'MC:a', '1.0': 'MC:a' },
      explain: [
        '마그네트 MC 코일 앞에 정지 버튼 b접점 → 과전류 계전기 b접점 → 시작 버튼 a접점을 직렬로 넣고, 시작 버튼 a접점과 나란히 MC a접점을 넣습니다. 팬 모터 앞에는 MC a접점을 넣습니다.',
        '4번 자기유지 회로에 과전류 계전기 b접점을 하나 더 직렬로 넣은 꼴입니다.',
        '과부하가 걸리면 계전기 b접점이 떨어져 코일이 꺼지고, MC a접점도 열려 자기유지가 풀립니다. 그래서 과부하를 풀어도 시작 버튼을 다시 누르기 전에는 돌지 않습니다.',
        '과전류 계전기 접점과 정지 버튼 접점은 시작 버튼 · MC a접점과 나란히 두지 않습니다. 나란히 두면 그 접점으로 전기가 돌아가 멈추지 않습니다.'
      ]
    }
  ];

  // 보온배식대 직접 만들기의 checks 64개 (정본 10절). 입력 4개의 모든 조합을 한 번에 하나씩 바꾸며 지난다.
  function bainMarieChecks() {
    var MSG = {
      glOff: '차단기와 스위치가 켜져 있는데 전원램프가 안 켜집니다. 전원램프를 판에 넣었는지, 그 줄에 다른 접점이 들어 있지 않은지 보세요.',
      glElb: '차단기가 내려가 있는데 전원램프가 켜져 있습니다. 차단기는 왼쪽 세로선(전원선)에 넣으세요.',
      glSw: '스위치가 꺼져 있는데 전원램프가 켜져 있습니다. 스위치는 왼쪽 세로선(전원선)에 넣으세요.',
      heatOff: '차단기와 스위치가 켜져 있고, 물이 있고, 설정 온도 아래인데 히터가 안 켜집니다. 히터 2개가 모두 판에 있는지, 접점의 a · b 를 바르게 골랐는지 보세요.',
      heatElb: '차단기가 내려가 있는데 히터가 켜집니다. 차단기는 왼쪽 세로선(전원선)에 넣으세요.',
      heatSw: '스위치가 꺼져 있는데 히터가 켜집니다. 스위치는 왼쪽 세로선(전원선)에 넣으세요.',
      heatWater: '수조에 물이 없는데 히터가 켜집니다. 이대로면 히터가 탑니다. 플로트 스위치 접점이 히터 줄에 직렬로 들어 있는지, a · b 를 바르게 골랐는지 보세요.',
      heatHot: '설정 온도에 닿았는데 히터가 안 꺼집니다. 이대로면 물이 끓습니다. 온도조절기 접점이 히터 줄에 직렬로 들어 있는지, a · b 를 바르게 골랐는지 보세요.',
      rl: '작동램프는 히터에 전기가 가는 동안만 켜져야 합니다. 히터와 같은 줄 끝에 나란히 붙이세요.',
      fuse: '과열퓨즈가 끊어졌는데 히터나 작동램프에 전기가 갑니다. 과열퓨즈 접점이 히터 줄에 직렬로 들어 있는지 보세요. 다른 접점과 나란히 두면 전기가 그쪽으로 돌아갑니다.'
    };
    var out = [];
    var gray = function (i) { return i ^ (i >> 1); };
    // 입력 비트: 0 SW 켜짐 · 1 온도 도달 · 2 물 없음 · 3 차단기 내림 (처음 상태에서 뒤집을지)
    var actionFor = function (bit, mask) {
      var v = (mask & (1 << bit)) !== 0;
      if (bit === 0) return [v ? 'on' : 'off', 'SW'];
      if (bit === 1) return ['env', 'hot', v];
      if (bit === 2) return ['env', 'water', !v];
      return [v ? 'off' : 'on', 'ELB'];
    };
    var lastMask = 0;
    for (var pass = 0; pass < 2; pass++) {
      var base = lastMask; // 이번 바퀴를 시작하는 상태
      for (var i = 0; i < 16; i++) {
        var mask = base ^ gray(i);
        var act = null;
        if (i > 0) {
          var diff = gray(i) ^ gray(i - 1);
          var bit = diff === 1 ? 0 : diff === 2 ? 1 : diff === 4 ? 2 : 3;
          act = actionFor(bit, mask);
        }
        var sw = (mask & 1) !== 0;
        var hot = (mask & 2) !== 0;
        var noWater = (mask & 4) !== 0;
        var elbDown = (mask & 8) !== 0;
        var gl = !elbDown && sw;
        var heat = gl && !noWater && !hot;
        var heatOffWhy = elbDown ? MSG.heatElb : !sw ? MSG.heatSw : noWater ? MSG.heatWater : MSG.heatHot;
        if (pass === 0) {
          out.push({ 'do': act ? [act] : [], expect: { GL: gl }, fail: gl ? MSG.glOff : (elbDown ? MSG.glElb : MSG.glSw) });
          out.push({ 'do': [], expect: { H1: heat, H2: heat }, fail: heat ? MSG.heatOff : heatOffWhy });
          out.push({ 'do': [], expect: { RL: heat }, fail: MSG.rl });
        } else {
          out.push({ 'do': act ? [act] : [], faults: [{ dev: 'FU', mode: 'open' }], expect: { H1: false, H2: false, RL: false }, fail: MSG.fuse });
        }
        if (i === 15) lastMask = mask;
      }
    }
    return out;
  }

  var equip = [
    {
      id: 'bain-marie',
      title: '보온배식대',
      variant: '습식 · 히터 2개 · 조절기가 히터를 직접 끊는 기종',
      verified: false, verifiedAt: null,
      draftNote: '부품 목록과 점검 표준으로 그린 초안입니다. 플로트 · 온도조절기 · 과열퓨즈의 자리는 검수 전입니다.',
      source: '주방닥터 점검 표준(보온배식대). 2026-09-09 확정: 플로트식 · 히터 병렬 · 조절기 감지부는 수조 바닥면',
      devices: {
        ELB: { kind: 'switch', label: '누전차단기', 'default': true, pair: true },
        SW: { kind: 'switch', label: '스위치', 'default': false },
        FS: { kind: 'sensor', label: '플로트 스위치', cond: 'water', contactLabel: { a: '물이 있으면 닫힘', b: '물이 없으면 닫힘' } },
        TC: { kind: 'sensor', label: '온도조절기', cond: 'hot', contactLabel: { a: '설정 온도에 닿으면 닫힘', b: '설정 온도 아래면 닫힘' } },
        FU: { kind: 'fuse', label: '과열퓨즈' },
        GL: { kind: 'lamp', label: '전원램프', color: 'green' },
        H1: { kind: 'heater', label: '히터 1' },
        H2: { kind: 'heater', label: '히터 2' },
        RL: { kind: 'lamp', label: '작동램프', color: 'red' }
      },
      env: { water: true, hot: false },
      envLabels: { water: '수조에 물 있음', hot: '설정 온도에 도달' },
      controls: ['SW', 'env:water', 'env:hot'],
      build: {
        goal: '부품 상자의 부품으로 보온배식대 회로를 만드세요. 차단기와 스위치가 켜져 있고, 수조에 물이 있고, 물이 설정 온도보다 차가울 때만 히터 2개가 켜져야 합니다.',
        rules: [
          '전원램프(녹색)는 차단기와 스위치가 켜져 있으면 켜집니다.',
          '히터는 물이 없거나 설정 온도에 닿았거나 과열퓨즈가 끊어지면 꺼집니다.',
          '작동램프(적색)는 히터에 전기가 가는 동안만 켜집니다.',
          '부품은 하나씩뿐입니다. 차단기와 스위치를 왼쪽 세로선(전원선)에 넣으면 모든 줄에 걸립니다. 누전차단기는 R · N 을 같이 끊는 2극이라 그림 양쪽에 함께 나타납니다.'
        ],
        drawRules: [
          '전원램프(녹색)는 차단기와 스위치가 켜져 있으면 켜집니다.',
          '히터는 물이 없거나 설정 온도에 닿았거나 과열퓨즈가 끊어지면 꺼집니다.',
          '작동램프(적색)는 히터에 전기가 가는 동안만 켜집니다.',
          '누전차단기는 R · N 두 선을 같이 끊는 2극입니다. 누전차단기 접점을 R 쪽과 N 쪽에 하나씩 넣으세요.',
          '스위치는 R 쪽 전원선에 넣으면 모든 줄에 걸립니다. 부하는 하나씩뿐이고, 접점은 같은 것을 여러 번 써도 됩니다.'
        ],
        contacts: ['ELB:a', 'SW:a', 'FS:a', 'FS:b', 'TC:a', 'TC:b', 'FU:a'],
        loads: ['GL', 'H1', 'H2', 'RL'],
        once: true,
        controls: ['ELB', 'SW', 'env:water', 'env:hot', 'fuse:FU'],
        learn: '전원 쪽(차단기 · 스위치)은 모든 줄 앞에, 안전장치(플로트 · 온도조절기 · 과열퓨즈)는 히터 줄에 직렬로 들어갑니다. 하나라도 열리면 히터가 꺼집니다.',
        checks: bainMarieChecks()
      },
      layout: {
        feed: ['ELB:a', 'SW:a'],
        rungs: [
          { slots: [], loads: ['GL'] },
          { slots: [{ c: 'FS:a', p: null }, { c: 'TC:b', p: null }, { c: 'FU:a', p: null }], loads: ['H1', 'H2', 'RL'] }
        ]
      },
      read: [
        '전원에서 누전차단기(R · N 을 같이 끊는 2극)와 스위치를 지나면 전원램프(녹색)가 켜집니다.',
        '히터 줄은 플로트(물 있음) → 온도조절기(설정 온도 아래) → 과열퓨즈를 모두 지나야 전기가 갑니다.',
        '히터 2개와 작동램프(적색)는 나란히 붙어 있습니다. 히터에 전기가 가는 동안 작동램프가 켜집니다.',
        '안 데워지는데 작동램프가 켜져 있으면 히터 쪽을, 꺼져 있으면 그 앞(플로트 · 온도조절기 · 과열퓨즈)을 봅니다.'
      ],
      faults: [
        { id: 'h1-open', label: '히터 1 단선', fault: { dev: 'H1', mode: 'dead' }, env: null, explain: '작동램프는 켜지는데 히터가 하나만 가열해 물이 미지근합니다. 히터를 하나씩 재면 한쪽이 끊겨 있습니다.' },
        { id: 'fs-open', label: '플로트가 아래로 걸림', fault: { dev: 'FS', mode: 'open' }, env: null, explain: '물이 있는데도 없다고 읽어 히터가 안 켜집니다. 플로트 앞까지는 전기가 오고 뒤로는 안 갑니다.' },
        { id: 'fs-closed', label: '플로트가 위로 걸림', fault: { dev: 'FS', mode: 'closed' }, env: null, explain: '물이 없어도 히터가 켜집니다. 이대로 두면 히터가 탑니다.' },
        { id: 'tc-closed', label: '온도조절기 접점이 붙음', fault: { dev: 'TC', mode: 'closed' }, env: null, explain: '설정 온도에 닿아도 히터가 안 꺼집니다. 물이 끓습니다.' },
        { id: 'tc-open', label: '온도조절기가 안 붙음', fault: { dev: 'TC', mode: 'open' }, env: null, explain: '물이 차가운데도 히터가 안 켜집니다. 조절기 앞까지는 전기가 오고 뒤로는 안 갑니다.' },
        { id: 'fu-open', label: '과열퓨즈 끊김', fault: { dev: 'FU', mode: 'open' }, env: null, explain: '퓨즈 앞까지는 전기가 오고 뒤로는 안 갑니다. 퓨즈만 바꾸지 말고 왜 과열됐는지 같이 봅니다.' },
        { id: 'rl-dead', label: '작동램프 불량', fault: { dev: 'RL', mode: 'dead' }, env: null, explain: '히터는 가열하는데 작동램프만 꺼져 있습니다. 기계는 정상이고 램프만 바꿉니다.' },
        { id: 'gl-dead', label: '전원램프 불량', fault: { dev: 'GL', mode: 'dead' }, env: null, explain: '히터와 작동램프는 정상인데 전원램프만 꺼져 있습니다.' },
        { id: 'sw-open', label: '스위치 접점 불량', fault: { dev: 'SW', mode: 'open' }, env: null, explain: '스위치를 켜도 전원램프가 안 켜집니다. 스위치 앞까지는 전기가 오고 뒤로는 안 갑니다.' },
        { id: 'no-water', label: '고장 아님 · 물이 없음', fault: null, env: { water: false }, explain: '기계는 정상입니다. 수조에 물이 없어 플로트가 히터를 막고 있습니다. 물을 채우고 켜도록 안내합니다.' }
      ],
      quiz: ['h1-open', 'fs-open', 'tc-closed', 'rl-dead', 'sw-open', 'no-water']
    }
  ];

  // ---- 냉동 시퀀스 짜기 (정본 13절) ----
  // 켜져야 하는데 꺼짐 · 꺼져야 하는데 켜짐 문장은 부하마다 글로 적고, 함수는 고르기만 한다(13.7).
  var NFB_HINT = { grid: '차단기는 왼쪽 세로선(전원선)에 넣으세요.', draw: '차단기는 전원 단자 바로 뒤에 넣으세요.' };
  var NFB_OFF = { when: function (v) { return !v.NFB; }, why: '차단기가 내려가 있는데', nfb: true };

  function hint(grid, draw) { return { grid: grid, draw: draw }; }
  function off(when, why, contact) { return { when: when, why: why, contact: contact }; }

  // texts[id] = { cond: 켜져야 할 때의 조건 말, hint: { grid, draw }, off: [꺼져야 하는 까닭을 걸리는 순서대로] }
  // names[id] = 문장에서 쓸 이름. 없으면 label(tag). label 과 tag 가 겹치는 부하(경광등 · 삼색등 · 이상 입력)만 따로 적는다.
  function makeExplain(devices, texts, names) {
    return function (id, want, v, mode) {
      var d = devices[id];
      var t = texts[id];
      var name = (names && names[id]) || d.label + '(' + d.tag + ')';
      var m = mode === 'draw' ? 'draw' : 'grid';
      if (want) return t.cond + ' ' + name + '에 전기가 안 갑니다. ' + t.hint[m];
      for (var i = 0; i < t.off.length; i++) {
        var o = t.off[i];
        if (!o.when(v)) continue;
        if (o.nfb) return o.why + ' ' + name + '에 전기가 갑니다. ' + NFB_HINT[m];
        return o.why + ' ' + name + '에 전기가 갑니다. ' + o.contact + ' 접점이 ' + ((names && names[id]) || d.tag) + ' 앞에 직렬로 들어 있는지, a · b 를 바르게 골랐는지 보세요.';
      }
      return name + '에 전기가 가면 안 되는 상태입니다. 앞에 들어 있는 접점의 a · b 를 바르게 골랐는지 보세요.';
    };
  }

  function merge(a, b) { var r = {}; var k; for (k in a) r[k] = a[k]; for (k in b) r[k] = b[k]; return r; }

  // ---- 청솔 (cs) ----
  var csDevices = {
    NFB: { kind: 'switch', 'default': true, tag: 'NFB', label: '제어 전원 차단기', pair: true },
    SW1: { kind: 'switch', tag: 'S/W1', label: '운전 스위치' },
    LOCK: { kind: 'switch', tag: '감금', label: '감금 스위치', controlLabel: '감금 스위치 누름(걸림)' },
    C51: { kind: 'trip', tag: '51C', label: '압축기 과전류 계전기(EOCR)' },
    CF51: { kind: 'trip', tag: '51CF', label: '응축기 팬 열동 계전기' },
    UF51: { kind: 'trip', tag: '51UF', label: '쿨러 팬 열동 계전기' },
    DPS: { kind: 'sensor', cond: 'dps', tag: 'DPS', label: '고저압 스위치', contactLabel: { a: '압력이 벗어나면 닫힘', b: '압력이 정상이면 닫힘' } },
    FHPC: { kind: 'sensor', cond: 'head', tag: 'F.HPC', label: '응축기 팬 압력 스위치', contactLabel: { a: '압력이 올라가면 닫힘', b: '압력이 낮으면 닫힘' } },
    OHTC: { kind: 'sensor', cond: 'heat', tag: 'OHTC', label: '히터 온도 스위치', contactLabel: { a: '넘으면 닫힘', b: '설정 아래면 닫힘' } },
    TIC: { kind: 'ctrl', tag: 'TIC1', label: '컨트롤러' },
    COMP: { kind: 'out', ctrl: 'TIC', tag: 'COMP', label: '컨트롤러 냉각 출력' },
    HEAT: { kind: 'out', ctrl: 'TIC', tag: 'HEAT', label: '컨트롤러 제상 출력' },
    FAN: { kind: 'out', ctrl: 'TIC', tag: 'FAN', label: '컨트롤러 팬 출력' },
    E51: { kind: 'unit', tag: '51C', label: '압축기 EOCR 전원' },
    AX2: { kind: 'relay', tag: 'AX2', label: '감금 릴레이' },
    AX1: { kind: 'relay', tag: 'AX1', label: '운전 보조 릴레이' },
    BZ: { kind: 'buzzer', tag: 'B/Z', label: '감금 부저' },
    BL: { kind: 'lamp', color: 'red', tag: '경광등', label: '감금 경광등' },
    YL: { kind: 'lamp', color: 'yellow', tag: 'YL', label: '이상 램프' },
    C52: { kind: 'relay', tag: '52C', label: '압축기 마그네트' },
    CF52: { kind: 'relay', tag: '52CF', label: '응축기 팬 마그네트' },
    GL: { kind: 'lamp', color: 'green', tag: 'GL', label: '압축기 운전 램프' },
    SV: { kind: 'valve', tag: 'SV', label: '액관 전자변' },
    CCH: { kind: 'heater', tag: 'C.C.H', label: '크랭크케이스 히터' },
    H52: { kind: 'relay', tag: '52H', label: '제상 히터 마그네트' },
    RL: { kind: 'lamp', color: 'red', tag: 'RL', label: '제상 운전 램프' },
    UF52: { kind: 'relay', tag: '52UF', label: '쿨러 팬 마그네트' }
  };

  function csOk(v) { return !v.C51 && !v.CF51 && !v.UF51 && !v.LOCK && !v.DPS; }
  function csRun(v) { return v.NFB && v.SW1 && csOk(v); }

  var csRunOff = [
    NFB_OFF,
    off(function (v) { return !v.SW1; }, '운전 스위치가 꺼져 있는데', 'S/W1'),
    off(function (v) { return !csOk(v); }, '보호 장치나 감금 스위치 때문에 AX1 이 떨어져 있는데', 'AX1')
  ];
  function csRunPlus(extra) { return csRunOff.concat(extra); }
  var csCompOff = off(function (v) { return !v.COMP; }, '컨트롤러가 냉각 출력을 내지 않는데', 'COMP');
  var csHeatOff = off(function (v) { return !v.HEAT; }, '컨트롤러가 제상 출력을 내지 않는데', 'HEAT');
  var csRunOn = '운전 스위치가 켜져 있고 보호 장치가 모두 정상이고';

  var csLockOn = '차단기가 올라가 있고 감금 스위치를 눌렀는데';
  var csLockHint = hint('감금 스위치 a접점이 든 줄에 AX2 · B/Z · 경광등이 나란히 붙어 있는지 보세요.', '감금 스위치 a접점 뒤에 AX2 · B/Z · 경광등을 나란히 이어 붙였는지 보세요.');
  var csLockOff = [NFB_OFF, off(function (v) { return !v.LOCK; }, '감금 스위치를 누르지 않았는데', '감금 스위치')];
  var csCoolHint = hint('S/W1 · AX1 a접점 · COMP 출력이 든 줄에 52C · GL · SV 가 나란히 붙어 있는지 보세요.', 'S/W1 · AX1 a접점 · COMP 출력 뒤에 52C · GL · SV 를 나란히 이어 붙였는지 보세요.');
  var csHeatHint = hint('S/W1 · AX1 a접점 · HEAT 출력 · OHTC b접점이 든 줄에 52H · RL 이 나란히 붙어 있는지 보세요.', 'S/W1 · AX1 a접점 · HEAT 출력 · OHTC b접점 뒤에 52H · RL 을 나란히 이어 붙였는지 보세요.');
  var csHeatOn = csRunOn + ' 컨트롤러가 제상 출력을 내고 히터 쪽 온도가 설정 아래인데';
  var csHeatOffs = csRunPlus([csHeatOff, off(function (v) { return !!v.OHTC; }, '히터 쪽 온도가 설정을 넘었는데', 'OHTC')]);
  var csPowerOnly = hint('이 줄에는 접점을 넣지 않습니다. 컨트롤러와 마찬가지로 차단기만 거쳐 전원을 받습니다.', '이 앞에는 접점을 넣지 않습니다. 컨트롤러와 마찬가지로 차단기만 거쳐 전원을 받습니다.');
  var csCoolOffs = csRunPlus([csCompOff]);

  var csTexts = {
    TIC: { cond: '차단기가 올라가 있는데', hint: hint('컨트롤러 줄에는 접점을 넣지 않습니다. 운전 스위치를 꺼도 컨트롤러는 전원을 받아야 합니다(도면에서 S/W1 은 이상 램프 줄과 운전 줄 앞에만 있습니다).', '컨트롤러 앞에는 접점을 넣지 않습니다. 운전 스위치를 꺼도 컨트롤러는 전원을 받아야 합니다(도면에서 S/W1 은 이상 램프와 운전 쪽 부하 앞에만 있습니다).'), off: [NFB_OFF] },
    E51: { cond: '차단기가 올라가 있는데', hint: csPowerOnly, off: [NFB_OFF] },
    AX2: { cond: csLockOn, hint: hint('AX2 줄에 감금 스위치 a접점이 들어 있는지 보세요.', 'AX2 앞에 감금 스위치 a접점이 들어 있는지 보세요.'), off: csLockOff },
    BZ: { cond: csLockOn, hint: csLockHint, off: csLockOff },
    BL: { cond: csLockOn, hint: csLockHint, off: csLockOff },
    AX1: {
      cond: '차단기가 올라가 있고 보호 장치(51C · 51CF · 51UF · DPS)가 모두 정상이고 감금 스위치를 누르지 않았는데',
      hint: hint('AX1 줄에 51C · 51CF · 51UF · AX2 · DPS 의 b접점이 모두 직렬로 들어 있는지 보세요.', 'AX1 앞에 51C · 51CF · 51UF · AX2 · DPS 의 b접점이 모두 직렬로 들어 있는지 보세요.'),
      off: [NFB_OFF,
        off(function (v) { return !!v.C51; }, '압축기 과전류 계전기(51C)가 걸려 있는데', '51C'),
        off(function (v) { return !!v.CF51; }, '응축기 팬 열동 계전기(51CF)가 걸려 있는데', '51CF'),
        off(function (v) { return !!v.UF51; }, '쿨러 팬 열동 계전기(51UF)가 걸려 있는데', '51UF'),
        off(function (v) { return !!v.LOCK; }, '감금 스위치를 눌렀는데', 'AX2'),
        off(function (v) { return !!v.DPS; }, '고저압 스위치가 압력 이상을 알리는데', 'DPS')]
    },
    YL: {
      cond: '차단기가 올라가 있고 운전 스위치가 켜져 있고 AX1 이 떨어져 있는데',
      hint: hint('YL 줄에 S/W1 a접점과 AX1 b접점이 직렬로 들어 있는지 보세요.', 'YL 앞에 S/W1 a접점과 AX1 b접점이 직렬로 들어 있는지 보세요.'),
      off: [NFB_OFF,
        off(function (v) { return !v.SW1; }, '운전 스위치가 꺼져 있는데', 'S/W1'),
        off(function (v) { return csOk(v); }, '보호 장치가 모두 정상이어서 AX1 이 붙어 있는데', 'AX1')]
    },
    C52: { cond: csRunOn + ' 컨트롤러가 냉각 출력을 내고 있는데', hint: hint('52C 줄에 S/W1 · AX1 a접점 · COMP 출력이 직렬로 들어 있는지 보세요.', '52C 앞에 S/W1 · AX1 a접점 · COMP 출력이 직렬로 들어 있는지 보세요.'), off: csCoolOffs },
    GL: { cond: csRunOn + ' 컨트롤러가 냉각 출력을 내고 있는데', hint: csCoolHint, off: csCoolOffs },
    SV: { cond: csRunOn + ' 컨트롤러가 냉각 출력을 내고 있는데', hint: csCoolHint, off: csCoolOffs },
    CF52: {
      cond: csRunOn + ' 컨트롤러가 냉각 출력을 내고 응축 압력이 올라갔는데',
      hint: hint('52CF 줄에 S/W1 · AX1 a접점 · COMP 출력 · F.HPC a접점이 직렬로 들어 있는지 보세요.', '52CF 앞에 S/W1 · AX1 a접점 · COMP 출력 · F.HPC a접점이 직렬로 들어 있는지 보세요.'),
      off: csRunPlus([csCompOff, off(function (v) { return !v.FHPC; }, '응축 압력이 낮은데', 'F.HPC')])
    },
    CCH: {
      cond: '차단기가 올라가 있고 압축기가 멈춰 있는데',
      hint: hint('C.C.H 줄에 52C b접점이 들어 있는지 보세요.', 'C.C.H 앞에 52C b접점이 들어 있는지 보세요.'),
      off: [NFB_OFF, off(function (v) { return csRun(v) && !!v.COMP; }, '압축기 마그네트(52C)가 붙어 있는데', '52C')]
    },
    H52: { cond: csHeatOn, hint: csHeatHint, off: csHeatOffs },
    RL: { cond: csHeatOn, hint: csHeatHint, off: csHeatOffs },
    UF52: {
      cond: csRunOn + ' 컨트롤러가 팬 출력을 내는데',
      hint: hint('52UF 줄에 S/W1 · AX1 a접점 · FAN 출력이 직렬로 들어 있는지 보세요.', '52UF 앞에 S/W1 · AX1 a접점 · FAN 출력이 직렬로 들어 있는지 보세요.'),
      off: csRunPlus([off(function (v) { return !v.FAN; }, '컨트롤러가 팬 출력을 내지 않는데', 'FAN')])
    }
  };
  var csExplain = makeExplain(csDevices, csTexts, { BL: '감금 경광등' });

  function csExpect1(v) {
    var lock = v.NFB && v.LOCK;
    return { TIC: v.NFB, E51: v.NFB, AX2: lock, BZ: lock, BL: lock, AX1: v.NFB && csOk(v), YL: v.NFB && v.SW1 && !csOk(v) };
  }
  function csExpect2(v) {
    var comp = csRun(v) && v.COMP;
    return merge(csExpect1(v), { C52: comp, GL: comp, SV: comp, CF52: comp && v.FHPC, CCH: v.NFB && !comp });
  }
  function csExpect3(v) {
    var heat = csRun(v) && v.HEAT && !v.OHTC;
    return merge(csExpect2(v), { H52: heat, RL: heat, UF52: csRun(v) && v.FAN });
  }

  // ---- 동신 (ds) ----
  var dsDevices = {
    NFB: { kind: 'switch', 'default': true, tag: 'NFB', label: '제어 전원 차단기', pair: true },
    WL: { kind: 'lamp', color: 'white', tag: 'WL', label: '전원램프' },
    INTP: { kind: 'unit', tag: 'INTP', label: '모터 과열 방지기 전원' },
    CTRL: { kind: 'ctrl', tag: 'UC-3300B', label: '컨트롤러' },
    C51: { kind: 'trip', tag: '51C', label: '압축기 열동 계전기' },
    CF51: { kind: 'trip', tag: '51CF', label: '응축기 팬 열동 계전기' },
    UF51: { kind: 'trip', tag: '51UF', label: '증발기 팬 열동 계전기' },
    HPS: { kind: 'sensor', cond: 'hps', tag: 'HPS', label: '고압 스위치', contactLabel: { a: '넘으면 닫힘', b: '정상이면 닫힘' } },
    INT49: { kind: 'sensor', cond: 'int', tag: '49INT', label: '압축기 과열 보호 접점', contactLabel: { a: '과열이면 닫힘', b: '정상이면 닫힘' } },
    ALIN: { kind: 'unit', tag: '이상 입력', label: '컨트롤러 이상 입력(7 · 8번)' },
    ALARM: { kind: 'out', ctrl: 'CTRL', tag: 'ALARM', label: '컨트롤러 이상 출력' },
    SVO: { kind: 'out', ctrl: 'CTRL', tag: 'S/V', label: '컨트롤러 전자변 출력' },
    COMP: { kind: 'out', ctrl: 'CTRL', tag: 'COMP', label: '컨트롤러 냉각 출력' },
    UFM: { kind: 'out', ctrl: 'CTRL', tag: 'U.F.M', label: '컨트롤러 증발기 팬 출력' },
    DEF: { kind: 'out', ctrl: 'CTRL', tag: 'DEF', label: '컨트롤러 제상 출력' },
    AX: { kind: 'relay', tag: 'AX', label: '이상 릴레이' },
    LOCK: { kind: 'switch', tag: '고내감금', label: '고내 감금 스위치' },
    TR: { kind: 'lamp', color: 'red', tag: '빨강', label: '삼색등 빨강' },
    TY: { kind: 'lamp', color: 'yellow', tag: '노랑', label: '삼색등 노랑' },
    TG: { kind: 'lamp', color: 'green', tag: '초록', label: '삼색등 초록' },
    LPS: { kind: 'sensor', cond: 'suction', tag: 'LPS', label: '저압 스위치', contactLabel: { a: '설정 이상이면 닫힘', b: '설정 아래면 닫힘' } },
    HPC: { kind: 'sensor', cond: 'head', tag: 'HPC', label: '응축기 팬 압력 스위치', contactLabel: { a: '올라가면 닫힘', b: '낮으면 닫힘' } },
    HTC: { kind: 'sensor', cond: 'heat', tag: 'HTC', label: '히터 온도 스위치', contactLabel: { a: '넘으면 닫힘', b: '설정 아래면 닫힘' } },
    SV: { kind: 'valve', tag: 'SV', label: '액 전자변' },
    C52: { kind: 'relay', tag: '52C', label: '압축기 마그네트' },
    CF52: { kind: 'relay', tag: '52CF', label: '응축기 팬 마그네트' },
    UF52: { kind: 'relay', tag: '52UF', label: '증발기 팬 마그네트' },
    H52: { kind: 'relay', tag: '52H', label: '제상 히터 마그네트' },
    CCH: { kind: 'heater', tag: 'C.C.H', label: '크랭크케이스 히터' }
  };

  function dsProtOk(v) { return !v.C51 && !v.CF51 && !v.UF51 && !v.HPS && !v.INT49; }

  var dsPowerHint = hint('이 줄에는 접점을 넣지 않습니다. 차단기만 거쳐 전원을 받습니다.', '이 앞에는 접점을 넣지 않습니다. 차단기만 거쳐 전원을 받습니다.');
  var dsPowerText = { cond: '차단기가 올라가 있는데', hint: dsPowerHint, off: [NFB_OFF] };
  var dsCompOff = off(function (v) { return !v.COMP; }, '컨트롤러가 냉각 출력을 내지 않는데', 'COMP');
  var dsLpsOff = off(function (v) { return !v.LPS; }, '흡입 압력이 설정 아래인데', 'LPS');
  var dsAxOn = '차단기가 올라가 있고 이상 릴레이(AX)가 붙어 있는데';

  var dsTexts = {
    WL: dsPowerText,
    INTP: dsPowerText,
    CTRL: dsPowerText,
    ALIN: {
      cond: '차단기가 올라가 있고 보호 접점 다섯 개가 모두 정상인데',
      hint: hint('이상 입력 줄에 51C · 51CF · 51UF · HPS · 49INT 의 b접점이 모두 직렬로 들어 있는지 보세요.', '이상 입력 앞에 51C · 51CF · 51UF · HPS · 49INT 의 b접점이 모두 직렬로 들어 있는지 보세요.'),
      off: [NFB_OFF,
        off(function (v) { return !!v.C51; }, '압축기 열동 계전기(51C)가 걸려 있는데', '51C'),
        off(function (v) { return !!v.CF51; }, '응축기 팬 열동 계전기(51CF)가 걸려 있는데', '51CF'),
        off(function (v) { return !!v.UF51; }, '증발기 팬 열동 계전기(51UF)가 걸려 있는데', '51UF'),
        off(function (v) { return !!v.HPS; }, '고압이 설정을 넘었는데', 'HPS'),
        off(function (v) { return !!v.INT49; }, '압축기가 과열인데', '49INT')]
    },
    AX: {
      cond: '차단기가 올라가 있고 컨트롤러가 이상 출력을 내는데',
      hint: hint('AX 줄에 ALARM 출력이 들어 있는지 보세요.', 'AX 앞에 ALARM 출력이 들어 있는지 보세요.'),
      off: [NFB_OFF, off(function (v) { return !v.ALARM; }, '컨트롤러가 이상 출력을 내지 않는데', 'ALARM')]
    },
    TY: {
      cond: dsAxOn,
      hint: hint('삼색등 노랑 줄에 AX a접점이 들어 있는지 보세요.', '삼색등 노랑 앞에 AX a접점이 들어 있는지 보세요.'),
      off: [NFB_OFF, off(function (v) { return !v.ALARM; }, '컨트롤러가 이상 출력을 내지 않아 AX 가 떨어져 있는데', 'AX')]
    },
    TG: {
      cond: '차단기가 올라가 있고 이상 릴레이(AX)가 떨어져 있는데',
      hint: hint('삼색등 초록 줄에 AX b접점이 들어 있는지 보세요.', '삼색등 초록 앞에 AX b접점이 들어 있는지 보세요.'),
      off: [NFB_OFF, off(function (v) { return !!v.ALARM; }, '컨트롤러가 이상 출력을 내서 AX 가 붙어 있는데', 'AX')]
    },
    TR: {
      cond: '차단기가 올라가 있고 고내 감금 스위치를 눌렀는데',
      hint: hint('삼색등 빨강 줄에 고내 감금 스위치 a접점이 들어 있는지 보세요.', '삼색등 빨강 앞에 고내 감금 스위치 a접점이 들어 있는지 보세요.'),
      off: [NFB_OFF, off(function (v) { return !v.LOCK; }, '고내 감금 스위치를 누르지 않았는데', '고내 감금 스위치')]
    },
    SV: {
      cond: '차단기가 올라가 있고 컨트롤러가 전자변 출력을 내는데',
      hint: hint('SV 줄에 S/V 출력이 들어 있는지 보세요.', 'SV 앞에 S/V 출력이 들어 있는지 보세요.'),
      off: [NFB_OFF, off(function (v) { return !v.SVO; }, '컨트롤러가 전자변 출력을 내지 않는데', 'S/V')]
    },
    C52: {
      cond: '차단기가 올라가 있고 컨트롤러가 냉각 출력을 내고 흡입 압력이 설정 이상인데',
      hint: hint('52C 줄에 COMP 출력 · LPS a접점이 직렬로 들어 있는지 보세요.', '52C 앞에 COMP 출력 · LPS a접점이 직렬로 들어 있는지 보세요.'),
      off: [NFB_OFF, dsCompOff, dsLpsOff]
    },
    CF52: {
      cond: '차단기가 올라가 있고 컨트롤러가 냉각 출력을 내고 흡입 압력이 설정 이상이고 응축 압력이 올라갔는데',
      hint: hint('52CF 줄에 COMP 출력 · LPS a접점 · HPC a접점이 직렬로 들어 있는지 보세요. 도면에 없는 접점이 더 들어 있지 않은지도 보세요.', '52CF 앞에 COMP 출력 · LPS a접점 · HPC a접점이 직렬로 들어 있는지 보세요. 도면에 없는 접점이 더 들어 있지 않은지도 보세요.'),
      off: [NFB_OFF, dsCompOff, dsLpsOff, off(function (v) { return !v.HPC; }, '응축 압력이 낮은데', 'HPC')]
    },
    CCH: {
      cond: '차단기가 올라가 있고 압축기가 멈춰 있는데',
      hint: hint('C.C.H 줄에 52C b접점이 들어 있는지 보세요.', 'C.C.H 앞에 52C b접점이 들어 있는지 보세요.'),
      off: [NFB_OFF, off(function (v) { return !!v.COMP && !!v.LPS; }, '압축기 마그네트(52C)가 붙어 있는데', '52C')]
    },
    UF52: {
      cond: '차단기가 올라가 있고 컨트롤러가 증발기 팬 출력을 내는데',
      hint: hint('52UF 줄에 U.F.M 출력이 들어 있는지 보세요.', '52UF 앞에 U.F.M 출력이 들어 있는지 보세요.'),
      off: [NFB_OFF, off(function (v) { return !v.UFM; }, '컨트롤러가 증발기 팬 출력을 내지 않는데', 'U.F.M')]
    },
    H52: {
      cond: '차단기가 올라가 있고 컨트롤러가 제상 출력을 내고 히터 쪽 온도가 설정 아래인데',
      hint: hint('52H 줄에 DEF 출력 · HTC b접점이 직렬로 들어 있는지 보세요.', '52H 앞에 DEF 출력 · HTC b접점이 직렬로 들어 있는지 보세요.'),
      off: [NFB_OFF, off(function (v) { return !v.DEF; }, '컨트롤러가 제상 출력을 내지 않는데', 'DEF'), off(function (v) { return !!v.HTC; }, '히터 쪽 온도가 설정을 넘었는데', 'HTC')]
    }
  };
  var dsExplain = makeExplain(dsDevices, dsTexts, { ALIN: '컨트롤러 이상 입력(7 · 8번)', TR: '삼색등 빨강', TY: '삼색등 노랑', TG: '삼색등 초록' });

  function dsExpect1(v) {
    var n = v.NFB;
    return { WL: n, INTP: n, CTRL: n, ALIN: n && dsProtOk(v), AX: n && v.ALARM, TY: n && v.ALARM, TG: n && !v.ALARM, TR: n && v.LOCK };
  }
  function dsExpect2(v) {
    var c52 = v.NFB && v.COMP && v.LPS;
    return merge(dsExpect1(v), { SV: v.NFB && v.SVO, C52: c52, CF52: c52 && v.HPC, CCH: v.NFB && !c52 });
  }
  function dsExpect3(v) {
    return merge(dsExpect2(v), { UF52: v.NFB && v.UFM, H52: v.NFB && v.DEF && !v.HTC });
  }

  var walkin = [{
    id: 'cs', title: '워크인 냉동고 · 청솔 제어반', variant: '컨트롤러 TIC1(FOX-23AF) · 2구 가운데 1구',
    verified: false, verifiedAt: null,
    draftNote: '실물 도면을 옮긴 회로입니다. 옮겨 적은 것이 맞는지 검수 전입니다.',
    source: '(주)청솔이엔지 Control Panel Circuit Diagram (2023-02-27) · 1구',
    devices: csDevices,
    env: { dps: false, head: false, heat: false },
    envLabels: { dps: '압력 이상(너무 높거나 낮음)', head: '응축 압력이 올라감', heat: '히터 쪽 온도가 설정을 넘음' },
    limits: { feed: 3, rungs: 10, slots: 6, loads: 4 },
    stages: [
      {
        title: '보호 · 운전 허가',
        goal: '차단기가 올라가 있으면 컨트롤러와 EOCR 이 전원을 받게 하세요. 보호 장치가 모두 정상일 때만 운전 보조 릴레이(AX1)가 붙고, 운전 스위치를 켰는데 AX1 이 떨어져 있으면 이상 램프가 켜지게 만드세요. 감금 스위치를 누르면 감금 릴레이 · 부저 · 경광등이 함께 켜져야 합니다.',
        rules: [
          '차단기(NFB)는 왼쪽 세로선(전원선)에 넣습니다. 컨트롤러(TIC1)와 압축기 EOCR 전원(51C)은 차단기만 거쳐 전원을 받습니다. 그 줄에는 접점을 넣지 않습니다.',
          '운전 보조 릴레이(AX1)는 51C · 51CF · 51UF · AX2 · DPS 의 b접점을 직렬로 거쳐 붙습니다.',
          '운전 스위치(S/W1)는 전원선에 넣지 않습니다. 이상 램프 줄에서 AX1 b접점과 함께 씁니다.',
          '감금 스위치를 누르면 감금 릴레이(AX2) · 부저 · 경광등이 같은 줄에서 함께 켜집니다.',
          '부품은 하나씩뿐입니다. 같은 접점이 필요한 줄마다 다시 넣습니다(도면에서는 접점 하나 뒤에서 선이 갈라집니다).'
        ],
        contacts: ['NFB:a', 'SW1:a', 'LOCK:a', 'C51:a', 'C51:b', 'CF51:a', 'CF51:b', 'UF51:a', 'UF51:b', 'DPS:a', 'DPS:b', 'AX1:a', 'AX1:b', 'AX2:a', 'AX2:b'],
        loads: ['TIC', 'E51', 'AX2', 'BZ', 'BL', 'AX1', 'YL'],
        inputs: ['NFB', 'SW1', 'LOCK', 'C51', 'CF51', 'UF51', 'DPS'],
        expect: csExpect1, explain: csExplain,
        learn: '감금 스위치를 누르면 AX2 의 b접점이 보호 줄을 끊어 AX1 이 떨어집니다. 사람이 갇히면 냉동기가 멈추고 경광등 · 부저가 울립니다.'
      },
      {
        title: '냉각',
        goal: '운전 스위치가 켜져 있고 AX1 이 붙어 있을 때, 컨트롤러가 냉각 출력(COMP)을 내면 압축기 마그네트 · 운전 램프 · 액관 전자변이 함께 켜지게 하세요. 응축기 팬은 응축 압력이 올라갔을 때만 돕니다. 압축기가 멈춰 있는 동안에는 크랭크케이스 히터가 켜져 있어야 합니다.',
        rules: [
          '압축기 마그네트(52C) · 운전 램프(GL) · 액관 전자변(SV)은 S/W1 → AX1 a접점 → COMP 출력을 거쳐 함께 켜집니다.',
          '응축기 팬 마그네트(52CF)는 거기에 F.HPC 접점을 더 거칩니다.',
          'COMP 는 컨트롤러 출력 접점입니다. 컨트롤러에 전원이 없으면 닫히지 않습니다.',
          '크랭크케이스 히터(C.C.H)는 압축기 마그네트(52C)의 b접점으로 켭니다.'
        ],
        contacts: ['COMP:a', 'FHPC:a', 'FHPC:b', 'C52:a', 'C52:b'],
        loads: ['C52', 'GL', 'SV', 'CF52', 'CCH'],
        inputs: ['COMP', 'FHPC'],
        expect: csExpect2, explain: csExplain,
        learn: '크랭크케이스 히터는 압축기 마그네트의 b접점으로 켭니다. 압축기가 서 있는 동안 오일을 데워 둡니다.'
      },
      {
        title: '제상 · 팬',
        goal: '컨트롤러가 제상 출력(HEAT)을 내면 제상 히터 마그네트와 제상 램프가 켜지되, 히터 쪽 온도가 설정을 넘으면 꺼지게 하세요. 팬 출력(FAN)을 내면 쿨러 팬 마그네트가 켜집니다. 둘 다 운전 스위치와 AX1 을 거쳐야 합니다.',
        rules: [
          '제상 히터 마그네트(52H)와 제상 램프(RL)는 S/W1 → AX1 a접점 → HEAT 출력 → OHTC b접점을 거쳐 함께 켜집니다.',
          '쿨러 팬 마그네트(52UF)는 S/W1 → AX1 a접점 → FAN 출력을 거칩니다.'
        ],
        contacts: ['HEAT:a', 'FAN:a', 'OHTC:a', 'OHTC:b'],
        loads: ['H52', 'RL', 'UF52'],
        inputs: ['HEAT', 'FAN', 'OHTC'],
        expect: csExpect3, explain: csExplain,
        learn: '냉각 · 제상 · 팬은 모두 S/W1 → AX1 a 뒤에 있습니다. 보호 장치가 하나라도 떨어지면 셋 다 멈추고 이상 램프만 켜집니다.'
      }
    ],
    layout: {
      feed: ['NFB:a'],
      rungs: [
        { slots: [{ c: 'C52:b', p: null }], loads: ['CCH'] },
        { slots: [], loads: ['TIC'] },
        { slots: [], loads: ['E51'] },
        { slots: [{ c: 'LOCK:a', p: null }], loads: ['AX2', 'BZ', 'BL'] },
        { slots: [{ c: 'C51:b', p: null }, { c: 'CF51:b', p: null }, { c: 'UF51:b', p: null }, { c: 'AX2:b', p: null }, { c: 'DPS:b', p: null }], loads: ['AX1'] },
        { slots: [{ c: 'SW1:a', p: null }, { c: 'AX1:b', p: null }], loads: ['YL'] },
        { slots: [{ c: 'SW1:a', p: null }, { c: 'AX1:a', p: null }, { c: 'COMP:a', p: null }], loads: ['C52', 'GL', 'SV'] },
        { slots: [{ c: 'SW1:a', p: null }, { c: 'AX1:a', p: null }, { c: 'COMP:a', p: null }, { c: 'FHPC:a', p: null }], loads: ['CF52'] },
        { slots: [{ c: 'SW1:a', p: null }, { c: 'AX1:a', p: null }, { c: 'HEAT:a', p: null }, { c: 'OHTC:b', p: null }], loads: ['H52', 'RL'] },
        { slots: [{ c: 'SW1:a', p: null }, { c: 'AX1:a', p: null }, { c: 'FAN:a', p: null }], loads: ['UF52'] }
      ]
    },
    read: [
      '차단기를 올리면 컨트롤러(TIC1)와 EOCR 이 전원을 받고, 압축기가 서 있으니 크랭크케이스 히터가 켜집니다.',
      '보호 줄(51C · 51CF · 51UF · AX2 b · DPS)이 모두 닫혀 있으면 운전 보조 릴레이 AX1 이 붙습니다.',
      '운전 스위치를 켜면 AX1 a 를 지나 컨트롤러 출력 세 개(COMP · HEAT · FAN)에 전기가 대기합니다. AX1 이 떨어져 있으면 대신 이상 램프가 켜집니다.',
      'COMP 가 닫히면 압축기 마그네트 · 운전 램프 · 액관 전자변이 함께 켜지고, 응축 압력이 올라가면 응축기 팬도 돕니다.',
      'HEAT 가 닫히면 제상 히터와 제상 램프가 켜지고, 히터 쪽 온도가 넘으면 OHTC 가 끊습니다. FAN 이 닫히면 쿨러 팬이 돕니다.'
    ],
    diff: [
      '도면은 한 접점 뒤에서 선이 여러 줄로 갈라집니다(S/W1 뒤 101번 선, AX1 a 뒤 9번 선, COMP 뒤 11번 선). 판은 갈래를 그리지 못해 줄마다 같은 접점을 다시 놓습니다. 전기로는 같습니다. 실물에서는 접점이 하나이고 그 뒤에서 선을 나눕니다.',
      '컨트롤러 안쪽 판단은 흉내 내지 않습니다. 설명서를 구하지 못했습니다. 온도를 보고 냉각을 켜는 것, 제상 주기, 이상 판단은 컨트롤러 일이고, 화면에서는 출력 단추로 직접 켜고 끕니다. 다만 컨트롤러에 전원이 없으면 출력 접점은 닫히지 않습니다.',
      '주회로(차단기 → 마그네트 주접점 → 열동 계전기 → 모터 쪽)는 이번 범위가 아닙니다. 과전류 · 열동 계전기는 「과부하 걸기」 단추로 떨어뜨립니다.',
      '감금 스위치는 켜고 끄는 단추로 둡니다. 도면은 「PB(수동복귀)」로, 누르면 걸려 있고 손으로 풀어야 돌아옵니다.',
      '압축기 EOCR 전원(51C)은 전원을 받는지만 봅니다. 전원이 끊겼을 때 그 장치의 접점이 어떻게 되는지는 다루지 않습니다.',
      '램프 색은 도면대로입니다(GL 녹색 · RL 적색 · YL 황색 · 경광등 적색).',
      '원본 도면 파일: 워크인 회로도 (2).jpg(제어 회로) · 워크인 회로도 (1).jpg(주회로 · 외형)'
    ]
  }, {
    id: 'ds', title: '워크인 냉장고 · 동신 제어반', variant: '컨트롤러 UC-3300B(Rev 5.3) · 7.5HP',
    verified: false, verifiedAt: null,
    draftNote: '실물 도면을 옮긴 회로입니다. 옮겨 적은 것이 맞는지 검수 전입니다.',
    source: '동신 Control Panel 회로도 (17.11.17) · 7.5HP',
    devices: dsDevices,
    env: { hps: false, int: false, suction: true, head: false, heat: false },
    envLabels: { hps: '고압이 설정을 넘음', int: '압축기 과열', suction: '흡입 압력이 설정 이상', head: '응축 압력이 올라감', heat: '히터 쪽 온도가 설정을 넘음' },
    limits: { feed: 3, rungs: 14, slots: 6, loads: 4 },
    stages: [
      {
        title: '전원 · 보호 · 이상 표시',
        goal: '차단기가 올라가 있으면 전원램프 · 모터 과열 방지기 · 컨트롤러가 전원을 받게 하세요. 보호 접점 다섯 개는 컨트롤러 이상 입력 줄에 이어, 하나라도 떨어지면 입력이 끊기게 합니다. 컨트롤러가 이상 출력(ALARM)을 내면 이상 릴레이(AX)가 붙고 삼색등이 초록에서 노랑으로 바뀌어야 합니다. 고내 감금 스위치를 누르면 빨강이 켜집니다.',
        rules: [
          '차단기(NFB)는 왼쪽 세로선(전원선)에 넣습니다. 전원램프 · 모터 과열 방지기 · 컨트롤러는 차단기만 거쳐 전원을 받습니다. 그 줄에는 접점을 넣지 않습니다.',
          '보호 접점 다섯 개(51C · 51CF · 51UF · HPS · 49INT)는 모두 b접점으로 컨트롤러 이상 입력 줄에 직렬로 넣습니다. 냉동기 줄을 직접 끊지 않습니다.',
          '이상 릴레이(AX)는 컨트롤러 이상 출력(ALARM)으로 붙습니다. 삼색등 노랑은 AX a접점, 초록은 AX b접점을 거칩니다.',
          '고내 감금 스위치는 삼색등 빨강만 켭니다.',
          '부품은 하나씩뿐입니다. 같은 접점이 필요한 줄마다 다시 넣습니다.'
        ],
        contacts: ['NFB:a', 'LOCK:a', 'C51:a', 'C51:b', 'CF51:a', 'CF51:b', 'UF51:a', 'UF51:b', 'HPS:a', 'HPS:b', 'INT49:a', 'INT49:b', 'ALARM:a', 'AX:a', 'AX:b'],
        loads: ['WL', 'INTP', 'CTRL', 'ALIN', 'AX', 'TY', 'TG', 'TR'],
        inputs: ['NFB', 'LOCK', 'C51', 'CF51', 'UF51', 'HPS', 'INT49', 'ALARM'],
        expect: dsExpect1, explain: dsExplain,
        learn: '동신 도면에서는 보호 장치가 냉동기 줄을 직접 끊지 않습니다. 컨트롤러 이상 입력으로 들어가고, 멈출지는 컨트롤러가 정합니다. 청솔 도면(AX1 이 직접 끊음)과 다른 점입니다. 고내 감금도 삼색등 빨강만 켭니다.'
      },
      {
        title: '냉각',
        goal: '컨트롤러가 전자변 출력(S/V)을 내면 액 전자변이 열리게 하세요. 냉각 출력(COMP)은 저압 스위치를 지나 압축기 마그네트를 켜고, 응축기 팬은 거기에 더해 응축 압력이 올라갔을 때만 돕니다. 압축기가 멈춰 있는 동안에는 크랭크케이스 히터가 켜져 있어야 합니다.',
        rules: [
          '액 전자변(SV)은 S/V 출력만 거칩니다.',
          '압축기 마그네트(52C)는 COMP 출력 → LPS a접점을 거칩니다. 응축기 팬 마그네트(52CF)는 거기에 HPC a접점을 더 거칩니다.',
          'S/V · COMP 는 컨트롤러 출력 접점입니다. 컨트롤러에 전원이 없으면 닫히지 않습니다.',
          '크랭크케이스 히터(C.C.H)는 압축기 마그네트(52C)의 b접점으로 켭니다.'
        ],
        contacts: ['SVO:a', 'COMP:a', 'LPS:a', 'LPS:b', 'HPC:a', 'HPC:b', 'C52:a', 'C52:b'],
        loads: ['SV', 'C52', 'CF52', 'CCH'],
        inputs: ['SVO', 'COMP', 'LPS', 'HPC'],
        expect: dsExpect2, explain: dsExplain,
        learn: '저압 스위치는 압축기 줄과 응축기 팬 줄에 같이 걸립니다. 흡입 압력이 떨어지면 압축기와 응축기 팬이 함께 멈춥니다.'
      },
      {
        title: '제상 · 팬',
        goal: '증발기 팬 출력(U.F.M)을 내면 증발기 팬 마그네트가, 제상 출력(DEF)을 내면 제상 히터 마그네트가 켜지게 하세요. 제상 히터는 히터 쪽 온도가 설정을 넘으면 꺼져야 합니다.',
        rules: [
          '증발기 팬 마그네트(52UF)는 U.F.M 출력을 거칩니다.',
          '제상 히터 마그네트(52H)는 DEF 출력 → HTC b접점을 거칩니다.'
        ],
        contacts: ['UFM:a', 'DEF:a', 'HTC:a', 'HTC:b'],
        loads: ['UF52', 'H52'],
        inputs: ['UFM', 'DEF', 'HTC'],
        expect: dsExpect3, explain: dsExplain,
        learn: '제상 히터 줄의 히터 온도 스위치는 b접점입니다. 온도가 설정을 넘으면 열려 히터를 끊습니다.'
      }
    ],
    layout: {
      feed: ['NFB:a'],
      rungs: [
        { slots: [], loads: ['WL', 'INTP', 'CTRL'] },
        { slots: [{ c: 'C51:b', p: null }, { c: 'CF51:b', p: null }, { c: 'UF51:b', p: null }, { c: 'HPS:b', p: null }, { c: 'INT49:b', p: null }], loads: ['ALIN'] },
        { slots: [{ c: 'ALARM:a', p: null }], loads: ['AX'] },
        { slots: [{ c: 'LOCK:a', p: null }], loads: ['TR'] },
        { slots: [{ c: 'AX:a', p: null }], loads: ['TY'] },
        { slots: [{ c: 'AX:b', p: null }], loads: ['TG'] },
        { slots: [{ c: 'C52:b', p: null }], loads: ['CCH'] },
        { slots: [{ c: 'SVO:a', p: null }], loads: ['SV'] },
        { slots: [{ c: 'COMP:a', p: null }, { c: 'LPS:a', p: null }], loads: ['C52'] },
        { slots: [{ c: 'COMP:a', p: null }, { c: 'LPS:a', p: null }, { c: 'HPC:a', p: null }], loads: ['CF52'] },
        { slots: [{ c: 'UFM:a', p: null }], loads: ['UF52'] },
        { slots: [{ c: 'DEF:a', p: null }, { c: 'HTC:b', p: null }], loads: ['H52'] }
      ]
    },
    read: [
      '차단기를 올리면 전원램프 · 모터 과열 방지기 · 컨트롤러가 전원을 받고 삼색등 초록이 켜집니다.',
      '보호 접점 다섯 개는 컨트롤러 이상 입력(7 · 8번)으로 들어갑니다. 냉동기 줄을 직접 끊지 않습니다.',
      '컨트롤러가 이상 출력을 내면 AX 가 붙어 초록이 꺼지고 노랑이 켜집니다. 고내 감금 스위치는 빨강을 켭니다.',
      '냉각 출력(COMP)은 저압 스위치를 지나 압축기 마그네트를 켜고, 응축 압력이 올라가면 HPC 를 지나 응축기 팬도 켭니다.',
      '증발기 팬(U.F.M) · 제상(DEF) 출력은 각자 마그네트를 켜고, 제상 히터는 HTC 가 끊습니다.'
    ],
    diff: [
      '도면은 한 접점 뒤에서 선이 여러 줄로 갈라집니다(LPS 뒤 3-1번 선). 판은 갈래를 그리지 못해 줄마다 같은 접점을 다시 놓습니다. 전기로는 같습니다. 실물에서는 접점이 하나이고 그 뒤에서 선을 나눕니다.',
      '컨트롤러 안쪽 판단은 흉내 내지 않습니다. 설명서를 구하지 못했습니다. 온도를 보고 냉각을 켜는 것, 제상 주기, 이상 판단은 컨트롤러 일이고, 화면에서는 출력 단추로 직접 켜고 끕니다. 다만 컨트롤러에 전원이 없으면 출력 접점은 닫히지 않습니다.',
      '이상 입력 줄은 도면에서 R · N 에 닿지 않습니다. 컨트롤러 7번 단자에서 나가 51C → 51CF → 51UF → HPS → 49INT 를 지나 8번으로 돌아옵니다. 판에서는 다른 줄처럼 그리지만 실물 결선은 도면대로 합니다.',
      '주회로(차단기 → 마그네트 주접점 → 열동 계전기 → 모터 쪽)는 이번 범위가 아닙니다. 열동 계전기는 「과부하 걸기」 단추로 떨어뜨립니다.',
      '고내 감금 스위치는 켜고 끄는 단추로 둡니다. 동신 도면에는 복귀 방식이 적혀 있지 않습니다.',
      '모터 과열 방지기(INTP) 전원은 전원을 받는지만 봅니다. 전원이 끊겼을 때 그 장치의 접점이 어떻게 되는지는 다루지 않습니다.',
      '전원램프(WL)는 도면에 색이 적혀 있지 않아 흰색으로 그립니다. 그 밖의 색은 도면대로입니다(삼색등 빨강 · 노랑 · 초록).',
      '원본 도면 파일: 시스트로닉스 컨트롤러 회로도(워크인 냉장고).pdf(바로 선 사본) · 워크인 냉장고 시퀀스 회로도(동신, UC-3300B).pdf(거꾸로 스캔한 같은 도면)'
    ]
  }];

  var BTSeqData = { parts: parts, missions: missions, equip: equip, walkin: walkin };

  if (typeof module !== 'undefined' && module.exports) module.exports = BTSeqData; else window.BTSeqData = BTSeqData;
})();
