/* 시퀀스 회로 실습 — 자료 (sequence-data.js)
 * 부품 설명 15개 · 과제 8개 · 설비 회로. 모범 답은 여기에 두지 않는다.
 * 정본: docs/sequence-circuit-spec.md 4~6절. 전역은 BTSeqData 하나. */
(function () {
  'use strict';

  var parts = [
    { id: 'elb', name: '누전차단기', alias: 'ELB', sym: 'breaker', does: '전기가 새거나 너무 많이 흐르면 스스로 떨어져 전기를 끊습니다.', where: '보온배식대 · 온장고 · 소독고 · 워크인', note: '자꾸 떨어지면 다시 올리기 전에 원인부터 찾습니다.' },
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
        ELB: { kind: 'switch', label: '누전차단기', 'default': true },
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
          '히터는 물이 없거나, 설정 온도에 닿았거나, 과열퓨즈가 끊어지면 꺼집니다.',
          '작동램프(적색)는 히터에 전기가 가는 동안만 켜집니다.',
          '부품은 하나씩뿐입니다. 차단기와 스위치를 왼쪽 세로선(전원선)에 넣으면 모든 줄에 걸립니다.'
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
        '전원에서 누전차단기와 스위치를 지나면 전원램프(녹색)가 켜집니다.',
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

  var BTSeqData = { parts: parts, missions: missions, equip: equip };

  if (typeof module !== 'undefined' && module.exports) module.exports = BTSeqData; else window.BTSeqData = BTSeqData;
})();
