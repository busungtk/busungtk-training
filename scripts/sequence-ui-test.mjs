// 시퀀스 회로 실습 — 사다리 그림(BTSeqUI.drawLadder) 시험. 실행: node scripts/sequence-ui-test.mjs
// 빈칸 넣기 · 답 그림 · 켜 보기 · 고장 찾기 · 직접 만들기가 같이 쓰는 그림 함수를 가짜 DOM 에 그려
// (가) 누름 자리 key · 콜백 인자 · 초점 (나) 좌표에 NaN 없음 · 판 밖 없음 (다) 글자 · 테스터 딱지 · 누름 자리 겹침 0 을 센다(정본 19.5).
// 글자 폭은 그림 코드와 같은 어림(한글 1em · 그 밖 0.58em)으로 잰다 — 실제 글꼴은 브라우저에서 따로 본다.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import vm from 'node:vm';
const require = createRequire(import.meta.url);

// ── 가짜 DOM(그림 함수가 쓰는 것만) ──
let focused = null;
class Node {
  constructor(tag) { this.tagName = tag; this.attrs = {}; this.children = []; this.parentNode = null; this.style = {}; this.listeners = {}; this._text = null; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k]; }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
  removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; }
  get firstChild() { return this.children[0] || null; }
  set textContent(v) { this._text = v; if (v === '') this.children = []; }
  get textContent() { return this._text; }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  querySelector(sel) { const m = /^\[data-k="(.*)"\]$/.exec(sel); return m ? findNode(this, n => n.attrs['data-k'] === m[1]) : null; }
  focus() { focused = this; }
}
function findNode(n, pred) { for (const c of n.children) { if (pred(c)) return c; const r = findNode(c, pred); if (r) return r; } return null; }
globalThis.window = globalThis;
globalThis.document = {
  readyState: 'loading',   // 화면 시작(boot)은 돌리지 않는다
  createElementNS: (ns, t) => new Node(t), createElement: (t) => new Node(t),
  createTextNode: (s) => { const n = new Node('#text'); n._text = s; return n; },
  addEventListener() {}, getElementById() { return null; }
};
const S = require('../sequence-engine.js');
const D = require('../sequence-data.js');
const B = require('../sequence-build.js');
Object.assign(globalThis, { BTSeq: S, BTSeqData: D, BTSeqBuild: B });
vm.runInThisContext(fs.readFileSync(new URL('../sequence-ui.js', import.meta.url), 'utf8'), { filename: 'sequence-ui.js' });
const U = globalThis.BTSeqUI;

let pass = 0, total = 0;
function t(name, cond) {
  total++;
  if (cond) pass++;
  console.log((cond ? '통과 ' : '실패 ') + name);
}
const J = (x) => JSON.stringify(x);

// ── 좌표 모으기(transform 의 translate · rotate 를 풀어 판 좌표로) ──
const I = [1, 0, 0, 1, 0, 0];
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
function parseT(s) {
  let m = I;
  const re = /(translate|rotate)\(([^)]*)\)/g;
  let r;
  while ((r = re.exec(s))) {
    const a = r[2].split(/[\s,]+/).filter(Boolean).map(Number);
    if (r[1] === 'translate') { m = mul(m, [1, 0, 0, 1, a[0], a[1] || 0]); continue; }
    const th = a[0] * Math.PI / 180, c = Math.round(Math.cos(th) * 1e9) / 1e9, sn = Math.round(Math.sin(th) * 1e9) / 1e9;
    const R = [c, sn, -sn, c, 0, 0];
    m = a.length === 3 ? mul(m, mul([1, 0, 0, 1, a[1], a[2]], mul(R, [1, 0, 0, 1, -a[1], -a[2]]))) : mul(m, R);
  }
  return m;
}
const ap = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const box = (pts) => [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))];
function textW(s, fsz) { let w = 0; for (let i = 0; i < s.length; i++) w += s.charCodeAt(i) > 127 ? 1 : 0.58; return w * fsz; }

function collect(svg) {
  const items = [], bad = [];
  (function walk(node, m, hit) {
    for (const c of node.children) {
      const a = c.attrs, cls = a['class'] || '';
      for (const k in a) if (/NaN|undefined|Infinity/.test(a[k])) bad.push(c.tagName + ' ' + k + '=' + a[k]);
      const mm = a.transform ? mul(m, parseT(a.transform)) : m;
      if (c.tagName === 'g') { walk(c, mm, cls.includes('sq-hit') ? a['data-k'] : hit); continue; }
      const num = (k) => +a[k];
      let bb = null, seg = null;
      if (c.tagName === 'line') { seg = [ap(mm, num('x1'), num('y1')), ap(mm, num('x2'), num('y2'))]; bb = box(seg); }
      else if (c.tagName === 'rect') { const x = num('x'), y = num('y'), w = num('width'), h = num('height'); bb = box([ap(mm, x, y), ap(mm, x + w, y), ap(mm, x, y + h), ap(mm, x + w, y + h)]); }
      else if (c.tagName === 'circle') { const p = ap(mm, num('cx'), num('cy')), r = num('r'); bb = [p[0] - r, p[1] - r, p[0] + r, p[1] + r]; }
      else if (c.tagName === 'polyline' || c.tagName === 'polygon') bb = box(a.points.trim().split(/\s+/).map(s => s.split(',').map(Number)).map(p => ap(mm, p[0], p[1])));
      else if (c.tagName === 'text') {
        const fm = /font-size:\s*(\d+)px/.exec(a.style || '');   // 기호 안 글자(동그라미 기호 · 히터 이름)는 글자 겹침에서 뺀다
        const fsz = fm ? +fm[1] : cls.includes('sq-draw-termtxt') ? 13 : cls.includes('sq-sm') ? 11 : 12;
        const txt = String(c._text == null ? '' : c._text);
        const w = a.textLength ? +a.textLength : textW(txt, fsz) * (/sq-strong|sq-onlabel|sq-tagtxt|sq-draw-termtxt/.test(cls) ? 1.04 : 1);
        const p = ap(mm, num('x'), num('y')), anc = a['text-anchor'] || 'start';
        const x0 = anc === 'middle' ? p[0] - w / 2 : anc === 'end' ? p[0] - w : p[0];
        items.push({ kind: 'text', txt, bb: [x0, p[1] - 0.8 * fsz, x0 + w, p[1] + 0.2 * fsz], hit, inner: !!fm, tag: cls.includes('sq-tagtxt') });
        continue;
      }
      const kind = cls.includes('sq-hitrect') ? 'hit' : cls.includes('sq-tag-') ? 'tag' : cls.includes('sq-w') ? 'wire' : 'shape';
      items.push({ kind, bb, seg, hit, cls });
    }
  })(svg, I, null);
  return { items, bad };
}
const over = (a, b, tol = 0.5) => a[0] < b[2] - tol && b[0] < a[2] - tol && a[1] < b[3] - tol && b[1] < a[3] - tol;
function segInBox(s, b) {
  const [p, q] = s, k = [b[0] + 0.5, b[1] + 0.5, b[2] - 0.5, b[3] - 0.5];
  for (let u = 0; u <= 1; u += 0.02) { const x = p[0] + (q[0] - p[0]) * u, y = p[1] + (q[1] - p[1]) * u; if (x > k[0] && x < k[2] && y > k[1] && y < k[3]) return true; }
  return false;
}
// 판 하나를 재어 문제 목록을 돌려준다
function measure(svg) {
  const W = +svg.attrs.width, H = +svg.attrs.height;
  const { items, bad } = collect(svg);
  const r = { W, H, bad: bad.slice(), oob: [], text: [], tag: [], hit: [] };
  if (!(W > 0 && H > 0)) r.bad.push('판 크기 ' + W + 'x' + H);
  for (const it of items) {
    if (!it.bb) continue;
    if (!it.bb.every(Number.isFinite)) { r.bad.push(it.kind + ' 좌표가 수가 아님'); continue; }
    if (it.bb[0] < -0.5 || it.bb[1] < -0.5 || it.bb[2] > W + 0.5 || it.bb[3] > H + 0.5) r.oob.push(it.kind + (it.txt ? '「' + it.txt + '」' : '') + ' ' + it.bb.map(Math.round).join(','));
  }
  const ok = items.filter(i => i.bb && i.bb.every(Number.isFinite));
  const texts = ok.filter(i => i.kind === 'text' && !i.inner && !i.tag);
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) if (over(texts[i].bb, texts[j].bb)) r.text.push('「' + texts[i].txt + '」×「' + texts[j].txt + '」');
  const tags = ok.filter(i => i.kind === 'tag'), hits = ok.filter(i => i.kind === 'hit');
  const wires = ok.filter(i => i.kind === 'wire' && i.seg), shapes = ok.filter(i => i.kind === 'shape');
  for (const g of tags) {
    const own = [g.bb[2] + 12, (g.bb[1] + g.bb[3]) / 2];   // 딱지 오른쪽 12px 가 제 테스터 점
    texts.forEach(x => { if (over(g.bb, x.bb)) r.tag.push('딱지×글자「' + x.txt + '」'); });
    tags.forEach(o => { if (o !== g && over(g.bb, o.bb)) r.tag.push('딱지×딱지'); });
    wires.forEach(w => { if (segInBox(w.seg, g.bb)) r.tag.push('딱지×선'); });
    shapes.forEach(s => { if (over(g.bb, s.bb)) r.tag.push('딱지×기호(' + s.cls + ')'); });
    hits.forEach(h => {
      if (Math.abs((h.bb[0] + h.bb[2]) / 2 - own[0]) < 1 && Math.abs((h.bb[1] + h.bb[3]) / 2 - own[1]) < 1) return;
      if (over(g.bb, h.bb)) r.tag.push('딱지×누름 자리 ' + h.hit);
    });
  }
  for (let i = 0; i < hits.length; i++) for (let j = i + 1; j < hits.length; j++) if (hits[i].hit !== hits[j].hit && over(hits[i].bb, hits[j].bb)) r.hit.push(hits[i].hit + '×' + hits[j].hit);
  return r;
}
const problems = (r) => ['bad', 'oob', 'text', 'tag', 'hit'].reduce((n, k) => n + r[k].length, 0);
const showProblems = (r) => ['bad', 'oob', 'text', 'tag', 'hit'].filter(k => r[k].length).map(k => k + ': ' + r[k].slice(0, 4).join(' ; ')).join(' | ');

// ── 누름 자리 ──
function hitGroups(svg) {
  const out = [];
  (function w(n) { for (const c of n.children) { if (c.tagName === 'g' && (c.attrs['class'] || '').includes('sq-hit')) out.push(c); w(c); } })(svg);
  return out;
}
function wantCall(k) {
  let m;
  if ((m = /^c\.(\d+)\.(\d+)$/.exec(k))) return 'slot ' + m[1] + '.' + m[2] + ' c';
  if ((m = /^p\.(\d+)\.(\d+)p$/.exec(k))) return 'slot ' + m[1] + '.' + m[2] + ' p';
  if ((m = /^f\.(\d+)$/.exec(k))) return 'feed ' + m[1];
  if ((m = /^l\.(\d+)\.(-?\d+)$/.exec(k))) return 'load ' + m[1] + '.' + m[2];
  return 'probe ' + k + ' boolean';
}
// 고치는 판: 공통 접점(자유 판만) → 줄마다 [칸 → 나란히 자리] … → 부하(자유 판만) → 부하 더하기 자리 — 탭 순서도 이 순서
function wantEditKeys(layout, locked, free, maxLoads) {
  const ks = [];
  if (free) layout.feed.forEach((_, i) => ks.push('f.' + i));
  layout.rungs.forEach((r, ri) => {
    r.slots.forEach((s, si) => {
      ks.push('c.' + ri + '.' + si);
      const kp = ri + '.' + si + 'p';
      if (s.p || (!locked[kp] && !(free && !s.c))) ks.push('p.' + kp);
    });
    if (free) {
      r.loads.forEach((_, j) => ks.push('l.' + ri + '.' + j));
      if (!r.loads.length || r.loads.length < maxLoads) ks.push('l.' + ri + '.-1');
    }
  });
  return ks;
}
function wantProbeKeys(layout) {
  const ks = [];
  layout.rungs.forEach((r, ri) => { r.slots.forEach((s, si) => ks.push('s.' + ri + '.' + si)); r.loads.forEach(id => ks.push('l.' + id)); });
  return ks;
}
const calls = [];
const rec = {
  onSlot: (ri, si, which) => calls.push('slot ' + ri + '.' + si + ' ' + which),
  onProbe: (key, value) => calls.push('probe ' + key + ' ' + typeof value),
  free: (maxLoads) => ({ maxLoads, onFeed: (i) => calls.push('feed ' + i), onLoad: (ri, j) => calls.push('load ' + ri + '.' + j) })
};
// 누름 자리마다 click · Enter 로 눌러 콜백 하나가 맞는 인자로 불리는지
function pressAll(svg) {
  const wrong = [];
  for (const g of hitGroups(svg)) {
    const k = g.attrs['data-k'], want = wantCall(k);
    for (const ev of [{ type: 'click' }, { type: 'keydown', key: 'Enter', preventDefault() {} }]) {
      calls.length = 0;
      (g.listeners[ev.type] || []).forEach(f => f(ev));
      if (calls.length !== 1 || calls[0] !== want) wrong.push(k + ' ' + ev.type + ' → ' + (calls.join(' / ') || '없음'));
    }
    if (!g.attrs['aria-label'] || g.attrs.role !== 'button' || g.attrs.tabindex !== '0') wrong.push(k + ' 읽어 주는 말 · 역할');
  }
  return wrong;
}

function draw(layout, devices, result, opts) {
  const svg = new Node('svg');
  U.drawLadder(svg, layout, devices, result, opts);
  return svg;
}
function lockedMap(m) {   // sequence-ui.js 기초 과제와 같은 규칙: 고정 칸은 나란히 자리까지 잠근다
  const map = {};
  (m.rungs || []).forEach((r, ri) => Object.keys(r.preset || {}).forEach(idx => { if (r.preset[idx]) { map[ri + '.' + idx] = true; map[ri + '.' + idx + 'p'] = true; } }));
  return map;
}
function allOn(devices) {
  const st = S.initState(devices, {});
  Object.keys(devices).forEach(id => { const k = devices[id].kind; if (k === 'switch' || k === 'push') st.inputs[id] = true; });
  return st;
}

// ── 장면 ──
const scenes = [];
// edit: { keys, ordered } — 누름 자리 key 를 맞춰 보고, 눌러 보고, 초점까지 본다
function scene(name, layout, devices, result, opts, edit) { scenes.push({ name, layout, devices, result, opts, edit }); }
const NOOP_SLOT = { onSlot: rec.onSlot };
for (const m of D.missions) {
  const lay = S.missionLayout(m, m.answer), empty = S.missionLayout(m, {}), lk = lockedMap(m);
  scene(m.id + ' 답 그림', lay, m.devices, null, {});
  scene(m.id + ' 빈칸 넣기(빈 판)', empty, m.devices, null, Object.assign({ editable: true, locked: lk }, NOOP_SLOT), { keys: wantEditKeys(empty, lk, false), ordered: true });
  scene(m.id + ' 빈칸 넣기(답을 넣은 판)', lay, m.devices, null, Object.assign({ editable: true, locked: lk }, NOOP_SLOT), { keys: wantEditKeys(lay, lk, false), ordered: true });
  scene(m.id + ' 켜 보기(입력 전부 켬)', lay, m.devices, S.settle(lay, m.devices, allOn(m.devices), []), { showLive: true });
  scene(m.id + ' 켜 보기(처음 상태)', lay, m.devices, S.settle(lay, m.devices, S.initState(m.devices, m.env || {}), []), { showLive: true });
}
const freeBoards = [];
for (const eq of D.equip) {
  const r = S.settle(eq.layout, eq.devices, allOn(eq.devices), []);
  scene(eq.id + ' 켜 보기', eq.layout, eq.devices, r, { showLive: true });
  const tags = {}; wantProbeKeys(eq.layout).forEach((k, i) => { tags[k] = i % 2 === 0; });
  scene(eq.id + ' 고장 찾기(딱지 전부)', eq.layout, eq.devices, r, { probe: true, tags, onProbe: rec.onProbe }, { keys: wantProbeKeys(eq.layout), ordered: false });
  scene(eq.id + ' 고장 찾기(딱지 없음)', eq.layout, eq.devices, r, { probe: true, tags: {}, onProbe: rec.onProbe }, { keys: wantProbeKeys(eq.layout), ordered: false });
  freeBoards.push([eq.id, eq.layout, eq.devices, S.LIMITS]);
}
for (const w of D.walkin) {
  const r = S.settle(w.layout, w.devices, allOn(w.devices), []);
  scene(w.id + ' 켜 보기(입력 전부 켬)', w.layout, w.devices, r, { showLive: true });
  // 지금 워크인에는 고장 찾기가 없지만, 줄이 많고 이름이 긴 판이라 테스터 딱지 간격을 여기서 잰다(정본 19.6)
  const tags = {}; wantProbeKeys(w.layout).forEach(k => { tags[k] = true; });
  scene(w.id + ' 테스터(딱지 전부, 시험용)', w.layout, w.devices, r, { probe: true, tags, onProbe: rec.onProbe }, { keys: wantProbeKeys(w.layout), ordered: false });
  freeBoards.push([w.id, w.layout, w.devices, w.limits]);
}
for (const [id, layout, devices, lim] of freeBoards) {
  const disp = B.ops.display(S.cleanBoard(layout, devices, lim), lim);
  const empty = B.ops.display({ feed: [], rungs: [] }, lim);
  scene(id + ' 직접 만들기(답 + 빈 자리)', disp, devices, null, { editable: true, onSlot: rec.onSlot, free: rec.free(lim.loads) }, { keys: wantEditKeys(disp, {}, true, lim.loads), ordered: true });
  scene(id + ' 직접 만들기(빈 판)', empty, devices, null, { editable: true, onSlot: rec.onSlot, free: rec.free(lim.loads) }, { keys: wantEditKeys(empty, {}, true, lim.loads), ordered: true });
}
// 경계: 줄 없음 · 칸 없는 줄 · 부하 없는 줄(자유 판 아님)
{
  const m = D.missions.find(x => x.id === 'm4');
  const lay = S.missionLayout(m, m.answer);
  const noSlots = JSON.parse(J(lay)); noSlots.rungs[0].slots = [];
  const noLoads = JSON.parse(J(lay)); noLoads.rungs[0].loads = [];
  const none = { feed: [], rungs: [] };
  scene('경계: 줄 없음(보기)', none, m.devices, null, {});
  scene('경계: 줄 없음(테스터)', none, m.devices, null, { probe: true, tags: {}, onProbe: rec.onProbe }, { keys: [], ordered: false });
  scene('경계: 칸 없는 줄(켜 보기)', noSlots, m.devices, S.settle(noSlots, m.devices, allOn(m.devices), []), { showLive: true });
  scene('경계: 부하 없는 줄(보기)', noLoads, m.devices, null, {});
}

// ── 재기 ──
const summary = [];
for (const sc of scenes) {
  let svg, err = null;
  try { svg = draw(sc.layout, sc.devices, sc.result, sc.opts); } catch (e) { err = e; }
  if (err) { t(sc.name + ': 그리다 멈추지 않는다 — ' + err.message, false); continue; }
  const r = measure(svg);
  summary.push(sc.name + ' ' + Math.round(r.W) + 'x' + Math.round(r.H));
  t(sc.name + ': NaN · 판 밖 · 글자 겹침 · 딱지 겹침 · 누름 자리 겹침 0' + (problems(r) ? ' — ' + showProblems(r) : ''), problems(r) === 0);
  if (!sc.edit) continue;
  const got = hitGroups(svg).map(g => g.attrs['data-k']);
  const want = sc.edit.keys;
  const sameKeys = sc.edit.ordered ? J(got) === J(want) : J(got.slice().sort()) === J(want.slice().sort());
  t(sc.name + ': 누름 자리 key ' + want.length + '개' + (sc.edit.ordered ? '(탭 순서까지)' : '') + ' 가 약속과 같다' + (sameKeys ? '' : ' — 그림 ' + J(got) + ' / 약속 ' + J(want)), sameKeys && new Set(got).size === got.length);
  const wrong = pressAll(svg);
  t(sc.name + ': 누름 자리마다 click · Enter 가 콜백 하나를 맞는 인자로 부른다 · 읽어 주는 말이 있다' + (wrong.length ? ' — ' + wrong.slice(0, 4).join(' ; ') : ''), wrong.length === 0);
  const lost = want.filter(k => { focused = null; draw(sc.layout, sc.devices, sc.result, Object.assign({}, sc.opts, { focusKey: k })); return !focused || focused.attrs['data-k'] !== k; });
  t(sc.name + ': focusKey 로 다시 그리면 그 자리에 초점' + (lost.length ? ' — 못 찾음 ' + lost.join(', ') : ''), lost.length === 0);
}
t('장면 수: 기초 8과제 × 5 + 보온배식대 3 + 워크인 2 × 2 + 직접 만들기 3 × 2 + 경계 4', scenes.length === 8 * 5 + 3 * D.equip.length + 2 * D.walkin.length + 2 * freeBoards.length + 4 && D.walkin.length === 2);

// ── 재는 쪽이 정말 잡는지(일부러 겹친 그림) ──
{
  const m = D.missions.find(x => x.id === 'm4');
  const base = () => draw(S.missionLayout(m, m.answer), m.devices, null, { editable: true, locked: lockedMap(m), onSlot: rec.onSlot });
  const svgT = base();
  const firstText = findNode(svgT, n => n.tagName === 'text' && !(n.attrs['class'] || '').includes('termtxt'));
  const dupT = new Node('text'); Object.assign(dupT.attrs, firstText.attrs); dupT._text = firstText._text; svgT.appendChild(dupT);
  t('재는 쪽: 같은 자리에 글자를 하나 더 놓으면 글자 겹침으로 잡힌다', measure(svgT).text.length > 0);
  const svgO = base();
  const far = new Node('rect'); Object.assign(far.attrs, { x: +svgO.attrs.width + 4, y: 10, width: 8, height: 8 }); svgO.appendChild(far);
  t('재는 쪽: 판 밖 사각형은 판 밖으로 잡힌다', measure(svgO).oob.length > 0);
  const svgH = base();
  const h0 = hitGroups(svgH)[0], h1 = hitGroups(svgH)[1];
  const r0 = h0.children.find(c => c.tagName === 'rect'), r1 = h1.children.find(c => c.tagName === 'rect');
  Object.assign(r1.attrs, { x: r0.attrs.x, y: r0.attrs.y });
  t('재는 쪽: 누름 자리를 옆 자리 위로 옮기면 누름 자리 겹침으로 잡힌다', measure(svgH).hit.length > 0);
  const w = D.walkin[0];
  const tags = {}; wantProbeKeys(w.layout).forEach(k => { tags[k] = true; });
  const svgP = draw(w.layout, w.devices, S.settle(w.layout, w.devices, allOn(w.devices), []), { probe: true, tags, onProbe: rec.onProbe });
  const other = hitGroups(svgP)[1].children.find(c => c.tagName === 'rect');
  const fake = new Node('rect'); Object.assign(fake.attrs, { x: other.attrs.x, y: other.attrs.y, width: 20, height: 20, 'class': 'sq-tag-on' }); svgP.appendChild(fake);
  t('재는 쪽: 딱지가 남의 테스터 누름 자리를 덮으면 딱지 겹침으로 잡힌다', measure(svgP).tag.some(s => s.startsWith('딱지×누름 자리')));
}

console.log('판 크기: ' + summary.filter(s => /^m4 (빈칸|켜 보기\(입력)|^(bain-marie|cs|ds) (켜 보기|고장 찾기\(딱지 전부|직접 만들기\(답)/.test(s)).join(' · '));
console.log(pass + '/' + total + ' 통과');
if (pass !== total) process.exit(1);
