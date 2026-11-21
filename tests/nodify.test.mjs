import test from 'node:test';
import assert from 'node:assert/strict';
import {windows,checkedSpans,relate,mapProposals,meaning} from '../functions/nodify.mjs';

test('windows cover the text on line boundaries', () => {
  const text = ('가'.repeat(99) + '\n').repeat(80), w = windows(text);
  assert.equal(w[0][0], 0); assert.equal(w.at(-1)[1], text.length);
  for (let i = 1; i < w.length; i++) assert.equal(w[i][0], w[i - 1][1]);
  assert.ok(w.slice(0, -1).every(([, e]) => text[e - 1] === '\n'));
});

test('only verbatim spans with a known label survive', () => {
  const r = checkedSpans({spans: [{label: '기능', text: '투표', occurrence: 2}, {label: '기능', text: '없는 말'}, {label: '모름', text: '투표'}]}, '투표 기능, 투표', 100);
  assert.deepEqual(r.spans, [{label: '기능', text: '투표', start: 107, end: 109}]); assert.equal(r.dropped, 2);
});

test('discussion rows set the current state and stage 3 turns a dropped judgment into a drop proposal', async () => {
  const text = '아이디어 4: 게임 만들기\n4는 이제 바로 그냥 나가리고\n아이디어 2: 테스트 생성기\n2번으로 결정!';
  const at = s => text.indexOf(s), sp = (label, s) => ({label, text: s, start: at(s), end: at(s) + s.length});
  const spans = [sp('만들 것', '게임 만들기'), sp('버림', '4는 이제 바로 그냥 나가리고'), sp('만들 것', '테스트 생성기'), sp('확정', '2번으로 결정!')];
  // fake judge: a row is about the idea it names; ideas are not linked to each other
  const judge = async ({questions}) => ({scores: Object.fromEntries(Object.keys(questions).map(id => {
    const [kind, a, b] = id.split(':'); return [id, kind === 't' && ((a === 'd1' && b === 'n1') || (a === 'd2' && b === 'n2')) ? .9 : kind === 's' ? (a === 'n1' ? .9 : .1) : .1];
  }))});
  const rel = await relate(spans, judge);
  assert.deepEqual(rel.nodes.map(n => n.state), ['버림', '확정']);
  assert.deepEqual(rel.followUps, []);
  const map = await mapProposals(rel, [{id: 'm1', role: 'solution', content: '게임 만들기'}], judge);
  assert.deepEqual(map.proposals.map(p => [p.node, p.kind, p.mapId]), [['n1', 'drop', 'm1'], ['n2', 'add', undefined]]);
});

test('relation meaning comes from the two types and the direction', () => {
  assert.equal(meaning('불편', '만들 것'), 'A를 풀려고 만드는 것');
  assert.equal(meaning('만들 것', '불편'), null);
  assert.equal(meaning('기능', '기능'), 'B는 A를 더 잘게 나눈 것');
});

test('a judgment left with an objection or question becomes a follow-up; a later 찬성 closes it', async () => {
  const text = '로그인은 구글로 하자\n근데 학교 계정은 막혀 있지 않나?\n저장은 매일 밤에 하자\n그게 좋을 듯\n음 근데 그럼 늦지 않나요';
  const at = s => text.indexOf(s), sp = (label, s) => ({label, text: s, start: at(s), end: at(s) + s.length});
  const spans = [sp('작동 방식', '로그인은 구글로 하자'), sp('질문', '근데 학교 계정은 막혀 있지 않나?'), sp('작동 방식', '저장은 매일 밤에 하자'), sp('찬성', '그게 좋을 듯'), sp('반대', '음 근데 그럼 늦지 않나요')];
  const rel = await relate(spans, async ({questions}) => ({scores: Object.fromEntries(Object.keys(questions).map(id => [id, .1]))}));
  // nearest-node fallback: the question is about n1; the 찬성 then the 반대 are about n2, and the 반대 comes last
  assert.deepEqual(rel.followUps.map(f => f.node), ['n1', 'n2']);
  assert.ok(rel.nodes.every(n => n.state === '제안'));
});

test('the callable reads the app envelope {action, input, expectedUid}', async () => {
  const {handleNodify} = await import('../functions/nodify-handler.mjs');
  const pid = 'a'.repeat(32), runs = {orderBy: () => ({limit: () => ({get: async () => ({docs: []})})})};
  const db = {collection: () => ({doc: () => ({get: async () => ({exists: true, data: () => ({memberIds: ['u1']})}), collection: () => runs})})};
  const call = (data, uid = 'u1') => handleNodify({auth: {uid}, data}, db, {});
  assert.deepEqual(await call({action: 'nodify.list', input: {projectId: pid}, expectedUid: 'u1'}), {runs: []});
  await assert.rejects(call({action: 'nodify.list', input: {projectId: pid}, expectedUid: 'u2'}), {code: 'permission-denied'});
  await assert.rejects(call({action: 'nodify.list', input: {projectId: pid}, expectedUid: 'u2'}, 'u2'), {code: 'permission-denied'});
});

test('only the person who started a running record can cancel it', async () => {
  const {handleNodify} = await import('../functions/nodify-handler.mjs');
  const pid = 'a'.repeat(32), rid = 'b'.repeat(24), doc = {by: 'u1', status: 'running'};
  const runs = {doc: () => ({get: async () => ({exists: true, data: () => doc}), update: async x => Object.assign(doc, x)})};
  const jobs = {j1: {runId: rid, uid: 'u1'}, j2: {runId: 'c'.repeat(24), uid: 'u1'}};
  const db = {collection: () => ({doc: () => ({get: async () => ({exists: true, data: () => ({memberIds: ['u1', 'u2']})}), collection: () => runs})}),
    runTransaction: async fn => fn({get: async () => ({data: () => ({deckRequests: jobs})}), update: (_, x) => { Object.keys(jobs).forEach(k => { if (!x.deckRequests[k]) delete jobs[k]; }); }})};
  const call = uid => handleNodify({auth: {uid}, data: {action: 'nodify.cancel', input: {projectId: pid, runId: rid}, expectedUid: uid}}, db, {});
  await call('u2');assert.equal(doc.status, 'running');
  await call('u1');assert.equal(doc.status, 'cancelled');
  // The runner's request for that record goes too (내 AI 정리), others stay.
  assert.deepEqual(Object.keys(jobs), ['j2']);
});

test('my AI record answer becomes a run result the wrap-up lists and meetings.finish can add', async () => {
  const {recordResult} = await import('../functions/ai-jobs.mjs');
  const {nodifyAdditions, pickable} = await import('../functions/nodify-map.mjs');
  const map = [{id: 'sol1', kind: '해결법', text: '회의록 정리'}];
  const r = recordResult({judgments: [
    {id: 'a', type: '기능', text: '회의록 업로드', parent: 'sol1'},
    {id: 'b', type: '처리 방식', text: '파일을 나눠 읽기', parent: 'a', alt: '읽는 방식'},
    {id: 'c', type: '처리 방식', text: '한 번에 읽기', parent: 'a', alt: '읽는 방식'},
    {id: 'd', type: '기술', text: '돌고 도는 연결', parent: 'e'},
    {id: 'e', type: '기술', text: '돌고 도는 연결 2', parent: 'd'},
    {id: 'f', type: '기대효과', text: '정리 시간 단축', updates: 'sol1'}
  ]}, map, 12);
  assert.deepEqual(r.links, [{from: 'n1', to: 'n2'}, {from: 'n1', to: 'n3'}, {from: 'n4', to: 'n5'}]);
  assert.deepEqual(r.clusters[0], {id: 'c1', top: 'n1', nodes: ['n1', 'n2', 'n3'], anchors: [{mapId: 'sol1'}]});
  assert.deepEqual(r.sets, [{kind: 'alt', nodes: ['n2', 'n3'], topic: '읽는 방식'}]);
  assert.ok(pickable(r, 'n1') && !pickable(r, 'n6'));
  assert.equal(r.stats.seconds, 12);
  const added = nodifyAdditions(r, ['n1', 'n2'], (kind, from) => 'added:' + from, {c1: 'sol1'});
  assert.deepEqual([added.nodes['added:n1'].from, added.nodes['added:n2'].from], [['sol1'], ['added:n1']]);
  assert.throws(() => recordResult({judgments: [{id: 'a', type: '없는 종류', text: 'x'}]}, map));
});

test('picked judgments become map nodes linked as in the record and to the map node their parent matched', async () => {
  const {nodifyAdditions} = await import('../functions/nodify-map.mjs');
  const result = {
    nodes: [{id: 'n1', type: '만들 것', text: '회의록 정리 앱'}, {id: 'n2', type: '기능', text: '할 일 목록'}, {id: 'n3', type: '만들다 생긴 문제', text: '녹음이 길면 느림'}, {id: 'n4', type: '작동 방식', text: '구글 로그인'}],
    links: [{from: 'n1', to: 'n2'}, {from: 'n2', to: 'n3'}, {from: 'n1', to: 'n4'}],
    proposals: [{node: 'n1', kind: 'same', mapId: 'purpose:x'}, {node: 'n2', kind: 'add'}, {node: 'n3', kind: 'new-type'}, {node: 'n4', kind: 'add'}],
  };
  const out = nodifyAdditions(result, ['n1', 'n2', 'n3'], (kind, id) => `${kind}-${id}`);
  // n1 is already on the map (not pickable) but still anchors n2; n4 was not picked. Every v6 type is a map role.
  assert.deepEqual(out.nodes, {'node-n2': {role: 'feature', content: '할 일 목록', from: ['purpose:x'], to: []}, 'node-n3': {role: 'issue', content: '녹음이 길면 느림', from: ['node-n2'], to: []}});
  assert.deepEqual(out.memos, {});
});

test('a streamed answer hands over each span as soon as its object is complete', async () => {
  const {qwenEngine, finishedSpans} = await import('../functions/nodify.mjs');
  assert.deepEqual(finishedSpans('{"spans": [{"label": "기능", "text": "투표를 \\"연다\\"", "occurrence": 1}, {"label": "기'), [{label: '기능', text: '투표를 "연다"', occurrence: 1}]);
  const pieces = ['{"spans": [{"label": "기능", "text": "투표', '를 연다", "occurrence": 1}, {"label": "규칙", ', '"text": "익명", "occurrence": 1}]}'];
  const sse = pieces.map(c => `data: ${JSON.stringify({choices: [{delta: {content: c}}]})}\n\n`).join('') + 'data: [DONE]\n\n';
  const body = new ReadableStream({start(c) { for (let i = 0; i < sse.length; i += 7) c.enqueue(new TextEncoder().encode(sse.slice(i, i + 7))); c.close(); }});
  const seen = [];
  const out = await qwenEngine({url: 'x', idToken: async () => 'k', format: 'json', fetcher: async () => ({ok: true, status: 200, body})})('투표를 연다 익명', p => seen.push(p.spans.length));
  assert.deepEqual(seen, [1, 2]);
  assert.equal(out.spans.length, 2);
});

test('compact answer rows point back to exact text: whole line, anchors, written out, several lines', async () => {
  const {decodeRows, numberLines} = await import('../functions/nodify-compact.mjs');
  const text = '# 회의\n- 로그인은 구글로 하자\n회의록을 올리면 할 일 목록을 만들어 주는 기능을 넣자. 좋아요.\n채팅기능은 나중에';
  assert.equal(numberLines('a\nb'), '1| a\n2| b');
  assert.deepEqual(decodeRows(text, '기술 2\n기능 3 회의록을 올…기능을 넣자.\n범위 4 =채팅기능\n없음\n만들 것 9'), [
    {label: '기술', text: '로그인은 구글로 하자', occurrence: 1},
    {label: '기능', text: '회의록을 올리면 할 일 목록을 만들어 주는 기능을 넣자.', occurrence: 1},
    {label: '범위', text: '채팅기능', occurrence: 1}]);
});

test('with a compact adapter the engine numbers the lines and reads rows, streaming each finished row', async () => {
  const {qwenEngine} = await import('../functions/nodify.mjs');
  const chunk = '- 로그인은 구글로\n할 일 목록 기능을 넣자';let sent;
  const sse = ['기술 1\n기', '능 2\n'].map(c => `data: ${JSON.stringify({choices: [{delta: {content: c}}]})}\n\n`).join('') + 'data: [DONE]\n\n';
  const body = new ReadableStream({start(c) { c.enqueue(new TextEncoder().encode(sse)); c.close(); }});
  const seen = [];
  const out = await qwenEngine({url: 'x', idToken: async () => 'k', format: 'compact', fetcher: async (u, o) => { sent = JSON.parse(o.body); return {ok: true, status: 200, body}; }})(chunk, p => seen.push(p.spans.map(s => s.label)));
  assert.match(sent.messages[1].content, /1\| - 로그인은 구글로\n2\| 할 일 목록/);
  assert.deepEqual(out.spans.map(s => [s.label, s.text]), [['기술', '로그인은 구글로'], ['기능', '할 일 목록 기능을 넣자']]);
  assert.deepEqual(seen.at(-1), ['기술', '기능']);
});

test('the text outline links a judgment to the one it is listed under; Jev pairs stay inside one heading', async () => {
  const {structureLinks} = await import('../functions/nodify.mjs');
  const text = '# 회의록\n\n## 1) 아이돌 앱\n\n### 기능\n\n- 명예의 전당\n  - 월별로 뽑는다.\n- 보상체계\n  - 영상을 찍어준다.\n\n### 왕국\n\n- 왕국을 만든다.';
  const at = (type, t, i) => ({id: 'n' + i, type, text: t, start: text.indexOf(t), end: text.indexOf(t) + t.length});
  const nodes = [at('만들 것', '아이돌 앱', 1), at('기능', '명예의 전당', 2), at('작동 방식', '월별로 뽑는다.', 3), at('기능', '보상체계', 4), at('기능', '영상을 찍어준다.', 5), at('기능', '왕국을 만든다.', 6)];
  const {links, section} = structureLinks(nodes, text);
  assert.deepEqual(links.map(l => l.from + '>' + l.to), ['n1>n2', 'n2>n3', 'n1>n4', 'n4>n5', 'n1>n6']);
  assert.equal(section.n2, section.n5);assert.notEqual(section.n2, section.n6);
});

test('found judgments are grouped by their links; each group gets up to three map nodes it could hang under, weighed by kind pairs', async () => {
  const {clusterAnchors} = await import('../functions/nodify.mjs');
  const {linkable} = await import('../functions/graph-rules.mjs');
  const rel = {nodes: [{id: 'n1', type: '기능', text: '명예의 전당'}, {id: 'n2', type: '작동 방식', text: '월별로 뽑는다'}, {id: 'n3', type: '규칙', text: '익명'}], links: [{from: 'n1', to: 'n2'}]};
  const map = [{id: 's1', role: 'solution', content: '팬 앱'}, {id: 's2', role: 'solution', content: '다른 앱'}, {id: 'p1', role: 'problem', content: '팬 활동이 흩어진다'}];
  const judge = async ({questions}) => ({scores: Object.fromEntries(Object.keys(questions).map((k, i) => [k, i === 0 ? .3 : .8]))});
  const {clusters} = await clusterAnchors(rel, map, judge, linkable);
  assert.deepEqual(clusters.map(c => [c.top, c.nodes]), [['n1', ['n1', 'n2']], ['n3', ['n3']]]);
  assert.deepEqual(clusters[0].anchors.map(a => a.mapId), ['s2', 's1', 'p1'], 'Jev score times kind-pair share: a 기능 under a 해결법 is common, under a 문제 rare but still offered');
  assert.equal(clusters[1].anchors.length, 3, 'no kind grammar filter: a 규칙 still gets places');
});

test('anchor questions also show the passage the group top sits in', async () => {
  const {clusterAnchors} = await import('../functions/nodify.mjs');
  const {linkable} = await import('../functions/graph-rules.mjs');
  const text = '## 명예의 전당\n그거 실시간으로 하자';
  const rel = {nodes: [{id: 'n1', type: '기능', text: '그거 실시간으로', start: 10, end: 18}], links: []};
  let seen;
  const judge = async q => {seen = q; return {scores: Object.fromEntries(Object.keys(q.questions).map(k => [k, .8]))};};
  await clusterAnchors(rel, [{id: 's1', role: 'solution', content: '팬 앱'}], judge, linkable, undefined, null, text);
  assert.ok(seen.nodes.some(n => n.role === '원문' && n.content.includes('명예의 전당')));
  assert.match(Object.values(seen.questions)[0].ask, /원문/);
});

test('a picked group top hangs under the map node chosen for it, recommended or picked on the map', async () => {
  const {nodifyAdditions} = await import('../functions/nodify-map.mjs');
  const result = {nodes: [{id: 'n1', type: '기능', text: '명예의 전당'}, {id: 'n2', type: '작동 방식', text: '월별'}], links: [{from: 'n1', to: 'n2'}],
    proposals: [{node: 'n1', kind: 'add'}, {node: 'n2', kind: 'add'}], clusters: [{id: 'c1', top: 'n1', nodes: ['n1', 'n2'], anchors: [{mapId: 's1', score: .8}]}]};
  const id = (k, x) => `new-${x}`;
  assert.deepEqual(nodifyAdditions(result, ['n1', 'n2'], id, {c1: 's1'}).nodes['new-n1'].from, ['s1']);
  assert.deepEqual(nodifyAdditions(result, ['n1', 'n2'], id, {c1: 'elsewhere'}).nodes['new-n1'].from, ['elsewhere'], 'a node picked on the map (meetings.finish checks it)');
  assert.deepEqual(nodifyAdditions(result, ['n1', 'n2'], id).nodes['new-n2'].from, ['new-n1']);
});
test('issue spans Jev judges as user-side become 불편; others and failed batches keep the extractor label', async () => {
  const {recheckIssues} = await import('../functions/nodify.mjs');
  const spans = [{label: '만들다 생긴 문제', text: '잠버릇을 확인할 방도가 없음'}, {label: '만들다 생긴 문제', text: '녹음 취소 후 대기를 보장하지 않음'}, {label: '기능', text: '알림'}];
  const judge = async ({questions}) => ({scores: Object.fromEntries(Object.keys(questions).map(id => [id, questions[id].ask.startsWith('i0') ? .9 : .2]))});
  const r = await recheckIssues(spans, judge);
  assert.deepEqual(r.spans.map(x => x.label), ['불편', '만들다 생긴 문제', '기능']);assert.equal(r.changed, 1);
  const down = await recheckIssues(spans, async () => { throw Error('down'); });
  assert.deepEqual(down.spans.map(x => x.label), ['만들다 생긴 문제', '만들다 생긴 문제', '기능']);assert.equal(down.failed, 2);
});
test('found groups are tabbed by the idea-map root they hang under; unattached groups share one tab', async () => {
  const {rootGroups} = await import('../public/nodify-view.mjs');
  const base = {nodes: [{id: 's1'}, {id: 'f1'}, {id: 's2'}], edges: [{from: 's1', to: 'f1'}]};
  const groups = [{id: 'c1'}, {id: 'c2'}, {id: 'c3'}, {id: 'c4'}];
  const {rootKey, roots} = rootGroups(groups, {c1: 's1', c2: 'f1', c3: null, c4: 'gone'}, base);
  assert.equal(rootKey(groups[1]), 's1', 'a child of a root shares its tab');assert.equal(rootKey(groups[0]), 's1');
  assert.ok(rootGroups([{id: 'c'}], {c: 'a'}, {nodes: [{id: 'a'}, {id: 'b'}], edges: [{from: 'a', to: 'b'}, {from: 'b', to: 'a'}]}).roots.length, 'a cycle ends');
  assert.equal(rootKey(groups[2]), '');assert.equal(rootKey(groups[3]), '', 'an anchor no longer on the map counts as unattached');
  assert.equal(roots.length, 2);assert.equal(roots.at(-1), '');
});
test('link questions carry the passage the two judgments sit in; without the text they stay as they were', async () => {
  const {relate, excerpt} = await import('../functions/nodify.mjs');
  const text = '# 회의\n일정 앱을 만든다. 알림 보내기도 된다.\n푸시로';
  const at = s => ({start: text.indexOf(s), end: text.indexOf(s) + s.length});
  const spans = [{label: '만들 것', text: '일정 앱을 만든다', ...at('일정 앱을 만든다')}, {label: '기능', text: '알림 보내기', ...at('알림 보내기')}];
  const asked = [];
  await relate(spans, async q => {asked.push(q);return {scores: {}};}, undefined, text);
  const link = asked.flatMap(q => Object.entries(q.questions)).find(([id]) => id.startsWith('l:'));
  assert.ok(link, 'a link question is asked');assert.match(link[1].ask, /원문\(x\d+/);assert.ok(asked.some(q => q.nodes.some(n => n.role === '원문')));
  assert.equal(excerpt(text, at('푸시로').start, at('푸시로').end).role, '원문');
});
test('a map node is described by its line of parents and a few nodes under it, like the map Markdown', async () => {
  const {mapPassage} = await import('../functions/nodify.mjs');
  const graph = {nodes: [{id: 'p', role: 'problem', content: '일정 맞추기가 어렵다'}, {id: 's', role: 'solution', content: '단체 일정 앱'}, {id: 'f', role: 'feature', content: '투표'}, {id: 'x', role: 'feature', content: '알림'}], edges: [{from: 'p', to: 's'}, {from: 's', to: 'f'}, {from: 's', to: 'x'}]};
  const text = mapPassage(graph, 's', r => ({problem: '해결할 문제', solution: '해결법', feature: '기능'})[r]);
  assert.equal(text, '- 해결할 문제: 일정 맞추기가 어렵다\n  - (이 노드) 해결법: 단체 일정 앱\n    - 기능: 투표\n    - 기능: 알림');
  assert.equal(mapPassage({nodes: [{id: 'a', role: 'r', content: 'A'}], edges: [{from: 'a', to: 'a'}]}, 'a'), '- (이 노드) r: A\n  - r: A', 'a loop ends');
});
test('the record shows as Markdown with the found spans highlighted, a span split at line ends and kept off list markers', async () => {
  const {markedSource} = await import('../public/nodify-view.mjs');
  const text = '# 3차 회의\n\n- **알림** 보내기\n- 푸시로\n\n<script>x</script> 끝';
  const at = s => ({start: text.indexOf(s), end: text.indexOf(s) + s.length});
  const html = markedSource(text, [{label: '기능', ...at('- **알림** 보내기\n- 푸시로')}], () => '<mark>', () => '<sup>기능</sup>');
  assert.match(html, /<h1>3차 회의<\/h1>/);assert.match(html, /<li><mark><sup>기능<\/sup><strong>알림<\/strong> 보내기<\/mark><\/li>/);
  assert.match(html, /<li><mark>푸시로<\/mark><\/li>/, 'the second line gets its own mark without the label');
  assert.doesNotMatch(html, /<script>/);assert.doesNotMatch(html, /[-]/);
});

test('a v8d answer: nodes take their summary as text and keep their quote; no discussion layer', async () => {
  const {v8dResult} = await import('../functions/nodify-v8d.mjs');
  const text = '주제 후보: 투표 앱, 일정 앱.\n투표 앱으로 하자.\n로그인은 다음에 정하자.';
  const o = {nodes: [{nid: 'N1', type: '해결법', summary: '투표 앱을 만든다', text: '투표 앱으로 하자'}, {nid: 'N3', type: '기능', summary: '', text: '로그인'},
                     {nid: 'N9', type: '기능', summary: '없는 글', text: '원문에 없는 글'}],
    links: [{from: 'N1', to: 'N3'}, {from: 'N1', to: 'N9'}], materials: []};
  const r = v8dResult(o, text);
  assert.equal(r.stats.dropped, 1, 'a node not in the record is dropped, with its link');
  assert.deepEqual(r.nodes.map(n => [n.text, n.quote, n.state]), [['투표 앱을 만든다', '투표 앱으로 하자', '제안'], ['로그인', '로그인', '제안']], 'an empty summary falls back to the quote');
  assert.deepEqual(r.links, [{from: 'n1', to: 'n2'}]);
  assert.deepEqual([r.discussion, r.followUps], [[], []]);
});

test('the grouper joins nodes of one type into one node with its summary; bad groups are left out', async () => {
  const {applyGroups} = await import('../functions/nodify-v8d.mjs');
  const rel = {nodes: [{id: 'n1', type: '해결법', text: '아이돌 팬 앱', start: 0, end: 3}, {id: 'n2', type: '기능', text: '영상 찍기', start: 10, end: 14},
                       {id: 'n3', type: '기능', text: '목소리 녹음', start: 5, end: 9}, {id: 'n4', type: '화면과 흐름', text: '메인 피드', start: 20, end: 24}],
    links: [{from: 'n1', to: 'n2'}, {from: 'n1', to: 'n3'}, {from: 'n1', to: 'n4'}], materials: [{id: 'm1', node: 'n2'}], stats: {}};
  const r = applyGroups(rel, [{ids: ['n2', 'n3'], summary: '아이돌의 영상과 목소리를 받는다'}, {ids: ['n4', 'n1'], summary: '종류가 다름'}, {ids: ['n2'], summary: '하나뿐'}]);
  const g = r.nodes.find(n => n.grouped);
  assert.equal(g.id, 'n3', 'the first member in record order keeps its id');
  assert.equal(g.text, '아이돌의 영상과 목소리를 받는다');
  assert.deepEqual(g.blocks.map(b => b.text), ['목소리 녹음', '영상 찍기']);
  assert.deepEqual(r.links, [{from: 'n1', to: 'n3'}, {from: 'n1', to: 'n4'}]);
  assert.equal(r.materials[0].node, 'n3');
  assert.equal(r.nodes.length, 3);
});

test('with no 해결할 문제 anywhere, each added 해결법 that hangs from nothing gets its own problem gap', async () => {
  const {problemGaps} = await import('../functions/nodify-map.mjs');
  const added = () => ({a: {role: 'solution', content: '매칭 서비스', from: [], to: []}, b: {role: 'feature', content: '공강 입력', from: ['a'], to: []},
                        c: {role: 'solution', content: '앱', from: ['m1'], to: []}, d: {role: 'solution', content: '알림 봇', from: [], to: []}});
  let n = 0, nodes = added(), gaps = problemGaps(nodes, {nodes: [{id: 'm1', kind: 'element', role: 'solution'}]}, () => 'added:g' + (++n));
  assert.deepEqual(gaps, [1, 2].map(i => ({id: 'added:g' + i, node: {role: 'problem', gap: true, content: '', from: [], to: []}})));
  assert.deepEqual([nodes.a.from, nodes.b.from, nodes.c.from, nodes.d.from], [['added:g1'], ['a'], ['m1'], ['added:g2']]);
  nodes = added();
  assert.deepEqual(problemGaps(nodes, {nodes: [{id: 'p', kind: 'element', span: {label: 'problem'}}]}, () => 'x'), [], 'a problem on the map: no gap');
  assert.deepEqual(nodes.a.from, []);
  assert.deepEqual(problemGaps({p: {role: 'problem', from: [], to: []}}, {nodes: []}, () => 'x'), [], 'an added problem: no gap');
});

test('MeetMap nodes the model judges become cards with a map type; dialogue links follow the types the map allows', async () => {
  const {judgedResult} = await import('../functions/meetmap.mjs'), {ROLE_OF} = await import('../functions/nodify-map.mjs'), {linkable} = await import('../functions/graph-rules.mjs');
  const dialogue = {turns: [], topics: [{id: 'topic1', title: '주문'}], nodes: [
    {id: 'd1', tag: 'Question', summary: '전단지 찾기 번거로움', quote: '전단지를 찾아야 해서 번거로워', start: 0, end: 15, topicId: 'topic1'},
    {id: 'd2', tag: 'Position', summary: '메뉴를 앱에 모으기', quote: '메뉴를 앱에 모으자', start: 16, end: 26, topicId: 'topic1'},
    {id: 'd3', tag: 'Pro', summary: '편해서', quote: '편하니까', start: 27, end: 31, topicId: 'topic1'}],
    links: [{from: 'd2', to: 'd1'}, {from: 'd3', to: 'd2'}]};
  const out = judgedResult({nodes: [{id: 'd1', judgment: true, type: '해결할 문제'}, {id: 'd2', judgment: true, type: '해결법'}, {id: 'd3', judgment: false, type: ''}, {id: 'zz', judgment: true, type: '기능'}]}, dialogue, linkable, ROLE_OF);
  assert.deepEqual(out.nodes.map(n => [n.type, n.text, n.dialogueSources[0]]), [['해결할 문제', '전단지 찾기 번거로움', 'd1'], ['해결법', '메뉴를 앱에 모으기', 'd2']]);
  assert.deepEqual(out.links, [{from: 'n1', to: 'n2'}], 'the problem leads to the solution that answers it');
  assert.equal(out.dialogueMap, dialogue);
});

test('only Questions and Positions are asked for a judgment; Pro and Con are reasons', async () => {
  const {meetmapEngine} = await import('../functions/meetmap.mjs'), {ROLE_OF} = await import('../functions/nodify-map.mjs'), {linkable} = await import('../functions/graph-rules.mjs');
  let asked;
  const e = meetmapEngine({request: async (stage, input) => { asked = input.nodes.map(n => n.id); return {nodes: input.nodes.map(n => ({id: n.id, judgment: true, type: '해결법'}))}; }});
  const nodes = ['Question', 'Position', 'Pro', 'Con'].map((tag, i) => ({id: 'd' + i, tag, summary: tag, quote: tag, start: i, end: i + 1, topicId: 't'}));
  const out = await e.judge({nodes, links: [], topics: [{id: 't', title: ''}], turns: []}, linkable, ROLE_OF);
  assert.deepEqual(asked, ['d0', 'd1']);
  assert.deepEqual(out.nodes.map(n => n.dialogueSources[0]), ['d0', 'd1']);
});

test('the idea map is a tree: each node keeps the first link into it, later ones are marked extra and not drawn', async () => {
  const {asTree} = await import('../functions/preparation-graph.mjs'), {layoutOpeningGraph} = await import('../public/workspace-graph.mjs');
  const model = asTree({nodes: ['p', 's1', 's2', 'f'].map(id => ({id, kind: 'element', role: id[0] === 'p' ? 'problem' : id[0] === 's' ? 'solution' : 'feature'})),
    edges: [{from: 'p', to: 's1'}, {from: 'p', to: 's2'}, {from: 's1', to: 'f'}, {from: 's2', to: 'f'}, {from: 'p', to: 'f', memo: true}]});
  assert.deepEqual(model.edges.map(e => !!e.extra), [false, false, false, true, false]);
  assert.ok(layoutOpeningGraph(model).positions.size === 4);
});

test('a group whose place is a map gap fills that gap; its children hang under the gap', async () => {
  const {nodifyAdditions} = await import('../functions/nodify-map.mjs');
  const result = {nodes: [{id: 'n1', type: '해결할 문제', text: '전단지 찾기가 번거롭다'}, {id: 'n2', type: '해결법', text: '메뉴를 앱에 모은다'}],
    links: [{from: 'n1', to: 'n2'}], proposals: [{node: 'n1', kind: 'add'}, {node: 'n2', kind: 'add'}], clusters: [{id: 'c1', top: 'n1', nodes: ['n1', 'n2']}]};
  const out = nodifyAdditions(result, ['n1', 'n2'], (k, id) => 'new-' + id, {c1: 'gap:p'}, {}, new Set(['gap:p']));
  assert.deepEqual(out.fills, {'gap:p': {role: 'problem', content: '전단지 찾기가 번거롭다'}});
  assert.deepEqual(out.nodes, {'new-n2': {role: 'solution', content: '메뉴를 앱에 모은다', from: ['gap:p'], to: []}});
});

test('clusterAnchors also asks whether a group fills a gap of its role, and marks such anchors', async () => {
  const {clusterAnchors, CONFIG} = await import('../functions/nodify.mjs'), {linkable} = await import('../functions/graph-rules.mjs');
  const rel = {nodes: [{id: 'n1', type: '해결할 문제', text: '전단지 찾기가 번거롭다'}], links: []};
  const judge = async ({questions}) => ({scores: Object.fromEntries(Object.keys(questions).map(id => [id, id.endsWith('gap:p') ? 0.9 : 0.2]))});
  const {clusters} = await clusterAnchors(rel, [{id: 'm1', role: 'audience', content: '대학생'}], judge, linkable, {...CONFIG, anchorSource: false}, null, '', [{id: 'gap:p', role: 'problem', label: '해결할 문제'}, {id: 'gap:s', role: 'solution', label: '해결법'}]);
  assert.deepEqual(clusters[0].anchors[0], {mapId: 'gap:p', score: 0.9, fill: true});
  assert.ok(!clusters[0].anchors.some(a => a.mapId === 'gap:s'), 'a gap of another role is not asked');
});

test('gap nodes tied to no real node are dropped from the map; a gap above a real node stays', async () => {
  const {dropLoneGaps} = await import('../functions/preparation-graph.mjs');
  const g = id => ({id, kind: 'gap', temporary: true}), r = id => ({id, kind: 'element'});
  const out = dropLoneGaps({nodes: [g('g1'), g('g2'), g('g3'), r('s1')], edges: [{from: 'g1', to: 'g2'}, {from: 'g3', to: 's1'}]});
  assert.deepEqual(out.nodes.map(n => n.id), ['g3', 's1']);
  assert.deepEqual(out.edges, [{from: 'g3', to: 's1'}]);
});

test('kind-pair weights come from the labels and this project\'s own links, smoothed so no pair is ruled out', async () => {
  const {pairWeights} = await import('../functions/nodify.mjs');
  const plain = pairWeights([]), own = pairWeights([{from: 'a', to: 'b'}, {from: 'a', to: 'c'}], {a: 'problem', b: 'feature', c: 'feature'});
  assert.ok(plain('solution', 'feature') > plain('problem', 'feature'), 'labels: a 기능 sits under a 해결법 more often than under a 문제');
  assert.ok(plain('problem', 'feature') > 0, 'a pair the labels never saw still has a small weight');
  assert.ok(own('problem', 'feature') > plain('problem', 'feature'), 'this map\'s own links raise their pair');
});

test('sets from the grouper: 대안 and 같은 대상 keep known nodes, follow merges, one set per node, and hang together', async () => {
  const {applyGroups, applySets} = await import('../functions/nodify-v8d.mjs');
  const {clusterAnchors, CONFIG} = await import('../functions/nodify.mjs');
  const rel = {nodes: [{id: 'n1', type: '해결법', text: 'A 주제', start: 0, end: 1}, {id: 'n2', type: '해결법', text: 'B 주제', start: 2, end: 3}, {id: 'n3', type: '개발 중 이슈', text: '모터가 느리다', start: 4, end: 5}, {id: 'n4', type: '개발 중 이슈', text: '모터가 뜨겁다', start: 6, end: 7}, {id: 'n5', type: '개발 중 이슈', text: '모터 소음', start: 8, end: 9}], links: [], materials: [], stats: {}};
  const merged = applyGroups(rel, [{ids: ['n4', 'n5'], summary: '모터 열과 소음'}]);
  const out = applySets(merged, [{ids: ['n1', 'n2'], kind: '대안', topic: '무엇을 만들까'}, {ids: ['n3', 'n5', 'zz'], kind: '같은 대상', topic: '모터'}, {ids: ['n1', 'n3'], kind: '대안', topic: '겹침'}, {ids: ['n2'], kind: '대안', topic: '하나뿐'}]);
  assert.deepEqual(out.sets.map(s => [s.kind, s.nodes]), [['alt', ['n1', 'n2']], ['topic', ['n3', 'n4']]], 'n5 follows its merge into n4; a node in two sets and a set of one are left out');
  const judge = async ({questions}) => ({scores: Object.fromEntries(Object.keys(questions).map(k => [k, .5]))});
  const {clusters} = await clusterAnchors(out, [], judge, [], {...CONFIG, anchorSource: false});
  assert.deepEqual(clusters.map(c => c.nodes.slice().sort()), [['n1', 'n2'], ['n3', 'n4']], 'a set is one group, so it hangs in one place');
});

test('계획: planned picks become map nodes marked plan; the rest do not', async () => {
  const {nodifyAdditions} = await import('../functions/nodify-map.mjs');
  const result = {nodes: [{id: 'n1', type: '해결법', text: '앱'}, {id: 'n2', type: '확인 방법', text: '설문을 돌린다'}], links: [], proposals: [{node: 'n1', kind: 'add'}, {node: 'n2', kind: 'add'}], clusters: []};
  let k = 0;
  const {nodes} = nodifyAdditions(result, ['n1', 'n2'], () => 'added:' + (++k), {}, {}, new Set(), ['n2']);
  const by = Object.fromEntries(Object.values(nodes).map(n => [n.content, n]));
  assert.equal(by['설문을 돌린다'].plan, true);
  assert.equal(by['앱'].plan, undefined);
});

test('대안: a set keeps the map id of the picked member and the text of the others', async () => {
  const {nodifyAdditions} = await import('../functions/nodify-map.mjs');
  const result = {nodes: [{id: 'n1', type: '해결법', text: '앱'}, {id: 'n2', type: '해결법', text: '웹'}, {id: 'n3', type: '해결법', text: '키오스크'}], links: [], proposals: [1, 2, 3].map(i => ({node: 'n' + i, kind: 'add'})), clusters: [],
    sets: [{id: 's1', kind: 'alt', topic: '만들 것', nodes: ['n1', 'n2', 'n3']}]};
  const {alternatives} = nodifyAdditions(result, ['n2'], () => 'added:1');
  assert.deepEqual(alternatives, [{topic: '만들 것', nodes: [{role: 'solution', content: '앱'}, {id: 'added:1'}, {role: 'solution', content: '키오스크'}]}]);
  assert.deepEqual(nodifyAdditions(result, [], () => 'x').alternatives, []);
});

test('화면과 흐름: screens under the same upper node become one card listing each; a 대안 screen stays apart', async () => {
  const {mergeScreens} = await import('../functions/nodify-v8d.mjs');
  const S = (id, text, start) => ({id, type: '화면과 흐름', text, quote: text, start, end: start + 1});
  const rel = {nodes: [{id: 'n1', type: '해결법', text: '앱'}, S('n2', '홈 화면', 1), S('n3', '설정 화면', 2), S('n4', '알림 화면', 3), S('n5', '따로 나온 화면', 4), S('n6', '대안 화면', 5)],
    links: [{from: 'n1', to: 'n2'}, {from: 'n1', to: 'n3'}, {from: 'n3', to: 'n4'}, {from: 'n1', to: 'n6'}], sets: [{id: 's1', kind: 'alt', topic: '', nodes: ['n2', 'n6']}, {id: 's2', kind: 'topic', topic: '', nodes: ['n3', 'n5']}], materials: [{node: 'n3'}], stats: {}};
  const out = mergeScreens(rel);
  // n2 is in a 대안 set, so only n3 stays under n1 with no partner; nothing under n1 merges. n5 alone. No merge at all here.
  assert.equal(out, rel);
  const rel2 = {...rel, sets: [{id: 's2', kind: 'topic', topic: '', nodes: ['n3', 'n5']}]};
  const out2 = mergeScreens(rel2);
  assert.deepEqual(out2.nodes.map(n => n.id), ['n1', 'n2', 'n4', 'n5']);
  assert.equal(out2.nodes[1].text, '• 홈 화면\n• 설정 화면\n• 대안 화면');
  assert.deepEqual(out2.links, [{from: 'n1', to: 'n2'}, {from: 'n2', to: 'n4'}]);
  assert.deepEqual(out2.materials, [{node: 'n2'}]);
  assert.deepEqual(out2.sets, [{id: 's2', kind: 'topic', topic: '', nodes: ['n2', 'n5']}]);
});

test('anonymize masks links, e-mails, phones and names with one token per person, and restore puts them back', async () => {
  const {anonymize, restore, restoreText, cleanNames} = await import('../functions/anonymize.mjs');
  const text = '이서진: 서진이 https://github.com/a/b 올림. Jordan이 abc@x.com, 010-1234-5678로 연락.\nJordan 다시 https://github.com/a/b 확인. Jordanian은 아님. 민규는 허민규, 강민규 중 누구?';
  const {text: out, map, forms} = anonymize(text, {names: ['이서진', '서진', '민규', '허민규', '강민규', ...cleanNames(['Jordan이', 'a', 'X1'])]});
  // 서진 is the one full name 이서진; 민규 could be either 허민규 or 강민규, so it keeps its own token.
  assert.equal(out, '[PERSON_A]: [PERSON_A]이 [LINK_1] 올림. [PERSON_B]이 [EMAIL_1], [PHONE_1]로 연락.\n[PERSON_B] 다시 [LINK_1] 확인. Jordanian은 아님. [PERSON_C]는 [PERSON_D], [PERSON_E] 중 누구?');
  assert.deepEqual(map, {'[LINK_1]': 'https://github.com/a/b', '[EMAIL_1]': 'abc@x.com', '[PHONE_1]': '010-1234-5678', '[PERSON_A]': '이서진', '[PERSON_B]': 'Jordan', '[PERSON_C]': '민규', '[PERSON_D]': '허민규', '[PERSON_E]': '강민규'});
  assert.deepEqual(forms, {'[PERSON_A]': ['이서진', '서진']});
  assert.equal(restoreText(out, map, forms), text);
  assert.deepEqual(restore({nodes: [{text: '[PERSON_A]가 [LINK_1] 정리'}]}, map), {nodes: [{text: '이서진가 https://github.com/a/b 정리'}]});
  // Runs stored before forms existed still come back.
  assert.equal(restoreText('[PERSON_B] 확인', {'[PERSON_B]': 'Jordan'}), 'Jordan 확인');
});

test('map.alternative takes or leaves out each member of a meeting record\'s 대안 set and can change it back', async () => {
  const {handleWorkspace} = await import('../functions/workspace.mjs');
  const id = 'a'.repeat(32), now = 1;
  const project = {ownerId: 'owner', memberIds: ['owner', 'member'], projectType: 'problem-solving', mapRevision: 0,
    mapNodes: {'added:sol': {role: 'solution', content: '알림 앱', from: [], to: [], by: 'owner', createdAt: now}, 'added:f1': {role: 'feature', content: '소리로 알린다', from: ['added:sol'], to: [], by: 'owner', createdAt: now}},
    openingMeetings: {m1: {id: 'm1', completedAt: now, nodified: {alternatives: [{topic: '알림 방식', nodes: [{id: 'added:f1'}, {role: 'feature', content: '진동으로 알린다'}]}]}}}};
  const data = new Map([[`tmgo_projects/${id}`, project], ...['owner', 'member', 'outsider'].map(uid => ['tmgo_profiles/' + uid, {name: uid, completedAt: 1}])]);
  const doc = path => ({path, id: path.split('/').at(-1), get: async () => ({id: path.split('/').at(-1), exists: data.has(path), data: () => structuredClone(data.get(path))})});
  const db = {doc, getAll: async (...refs) => Promise.all(refs.map(r => r.get())), runTransaction: async fn => fn({get: ref => ref.get(), set: (ref, v) => data.set(ref.path, v), update: (ref, v) => data.set(ref.path, {...data.get(ref.path), ...v})})};
  const call = (uid, input) => handleWorkspace({auth: {uid}, data: {expectedUid: uid, action: 'map.alternative', input: {projectId: id, expectedRevision: data.get(`tmgo_projects/${id}`).mapRevision || 0, expectedMeetingRevision: 0, meetingId: 'm1', set: 0, ...input}}}, db);
  await assert.rejects(call('outsider', {member: 1, choice: 'adopt'}));
  await assert.rejects(call('member', {member: 5, choice: 'adopt'}), /대안/);
  // Taking the member that never reached the map adds it under the upper node of the one that did.
  let map = (await call('member', {member: 1, choice: 'adopt'})).map;
  const added = map.alternatives['m1:0'][1].nodeId, nodes = data.get(`tmgo_projects/${id}`).mapNodes;
  assert.deepEqual([nodes[added].role, nodes[added].content, nodes[added].from], ['feature', '진동으로 알린다', ['added:sol']]);
  // Leaving the first out keeps its node; only the choice is stored.
  map = (await call('member', {member: 0, choice: 'exclude'})).map;
  assert.equal(map.alternatives['m1:0'][0].status, 'exclude');assert.equal(map.alternatives['m1:0'][0].nodeId, 'added:f1');assert.ok(data.get(`tmgo_projects/${id}`).mapNodes['added:f1']);
  // Changing back does not add the taken one twice.
  await call('member', {member: 1, choice: 'exclude'});map = (await call('member', {member: 1, choice: 'adopt'})).map;
  assert.equal(map.alternatives['m1:0'][1].nodeId, added);assert.equal(Object.keys(data.get(`tmgo_projects/${id}`).mapNodes).length, 3);
  // The map's 해결법 are a set of their own: leaving one out is stored by its node id; a non-solution is refused.
  map = (await call('member', {meetingId: 'solutions', member: 'added:sol', choice: 'exclude'})).map;
  assert.equal(map.alternatives.solutions['added:sol'].status, 'exclude');
  await assert.rejects(call('member', {meetingId: 'solutions', member: 'added:f1', choice: 'exclude'}), /해결법/);
});

test('rule-guided solutions hang judgments under a 해결법 in the record and recommend a map 해결법 first', async () => {
  const {readSolutions, solutionLinks, solutionAnchors, earlierSolutions} = await import('../functions/nodify-solutions.mjs');
  const nodes = [{id: 'n1', type: '해결법', text: '손 씻기 거울'}, {id: 'n2', type: '기능', text: '타이머'}, {id: 'n3', type: '기술', text: '카메라'}, {id: 'n4', type: '해결할 문제', text: '손을 대충 씻는다'}, {id: 'n5', type: '처리 방식', text: '거품 인식'}];
  const earlier = earlierSolutions({openingMeetings: {a: {completedAt: 1, nodified: {nodes: [{id: 'm1', role: 'solution'}]}}, b: {completedAt: 2, nodified: {nodes: [{id: 'm2', role: 'solution'}, {id: 'gone', role: 'solution'}]}}}},
    [{id: 'm1', role: 'solution', content: '러닝화 추천'}, {id: 'm2', role: 'solution', content: '빵 스캔 결제'}, {id: 'x', role: 'feature', content: '...'}]);
  // The latest meeting's last solution still on the map is the previous one.
  assert.deepEqual(earlier, [{id: 'm1', text: '러닝화 추천'}, {id: 'm2', text: '빵 스캔 결제', previous: true}]);
  // Answers naming unknown ids, roots or themselves are dropped.
  const of = readSolutions({nodes: [{id: 'n2', solution: 'n1'}, {id: 'n3', solution: 'n1'}, {id: 'n5', solution: 'm2'}, {id: 'n4', solution: 'n1'}, {id: 'n2', solution: 'zz'}, {id: 'n9', solution: 'n1'}]}, nodes, earlier);
  assert.deepEqual(of, {n2: 'n1', n3: 'n1', n5: 'm2'});
  // n3 already has a parent in the record, so only n2 gets the new link.
  assert.deepEqual(solutionLinks({nodes, links: [{from: 'n2', to: 'n3'}]}, of), [{from: 'n1', to: 'n2', by: 'solution-rule'}]);
  const clusters = solutionAnchors([{id: 'c1', top: 'n5', anchors: [{mapId: 'x', score: 0.8}, {mapId: 'm2', score: 0.3}]}, {id: 'c2', top: 'n1', anchors: []}], of, new Set(earlier.map(e => e.id)));
  assert.deepEqual(clusters[0].anchors.map(a => a.mapId), ['m2', 'x']);assert.deepEqual(clusters[1].anchors, []);
});

test('a finished run keeps the 대안 sets the grouping found, so the wrap-up can ask about them', async () => {
  const {handleNodify} = await import('../functions/nodify-handler.mjs');
  const pid = 'b'.repeat(32), text = '아이디어: 소리로 알린다. 아니면 진동으로 알린다.', saved = {};
  const runDoc = id => ({create: async v => {saved[id] = v;}, set: async v => {saved[id] = v;}, update: async v => {saved[id] = {...saved[id], ...v};}, get: async () => ({exists: !!saved[id], data: () => saved[id]})});
  const project = {memberIds: ['u1'], projectType: 'problem-solving'};
  const db = {collection: () => ({doc: () => ({get: async () => ({exists: true, data: () => project}), collection: () => ({doc: runDoc})})}), doc: path => ({path}), getAll: async () => [{data: () => ({name: '팀원'})}]};
  const deps = {v8d: async () => async () => ({nodes: [{nid: 'a', type: '기능', summary: '소리 알림', text: '소리로 알린다'}, {nid: 'b', type: '기능', summary: '진동 알림', text: '진동으로 알린다'}], links: [], materials: []}),
    v8dGroup: async () => async nodes => ({groups: [], sets: [{ids: nodes.map(n => n.id), kind: '대안', topic: '알림 방식'}]}),
    judge: () => async ({questions}) => ({scores: Object.fromEntries(Object.keys(questions).map(k => [k, 0]))}), detectNames: async () => []};
  const out = await handleNodify({auth: {uid: 'u1'}, data: {action: 'nodify.run', expectedUid: 'u1', input: {projectId: pid, text, engine: 'gemini'}}}, db, deps);
  assert.equal(out.run.status, 'done');
  assert.deepEqual(out.run.result.sets?.map(s => [s.kind, s.nodes.length]), [['alt', 2]]);
});

test('원문 보기 finds a map node in its masked record and marks only its places', async () => {
  const {sourceRanges,sourceView} = await import('../public/nodify-view.mjs');
  const text = '[PERSON_A]: 알림을 줄이자.\n\n다른 말.\n\n[PERSON_A]: 요약은   주간으로.';
  const run = {text, anonymized: {'[PERSON_A]': '김민수'}, result: {nodes: [
    {id: 'n1', type: '해결법', text: '[PERSON_A]가 알림을 줄인다', quote: '알림을 줄이자.', start: 12, end: 20},
    {id: 'n2', type: '기능', text: '주간 요약', blocks: [{quote: '알림을 줄이자.'}, {quote: '요약은 주간으로.'}]}]}};
  assert.deepEqual(sourceRanges(run, '김민수가  알림을 줄인다'), [{start: 12, end: 20, label: '해결법'}]);
  const two = sourceRanges(run, '주간 요약');
  assert.equal(two.length, 2); assert.equal(text.slice(two[1].start, two[1].end), '요약은   주간으로.');
  assert.deepEqual(sourceRanges(run, '맵에서 직접 쓴 글'), []);
  const html = sourceView(run, {t: x => x, esc: x => x, focus: two});
  assert.equal(html.match(/is-source-focus/g).length, 2); assert.match(html, /김민수/); assert.doesNotMatch(html, /PERSON_A/);
});

test('map.decide puts a meeting decision on the map as the topic\'s kind under its target, rebuilt from the map', async () => {
  const {handleWorkspace} = await import('../functions/workspace.mjs');
  const id = 'd'.repeat(32);
  const project = {ownerId: 'owner', memberIds: ['owner', 'member'], projectType: 'problem-solving', mapRevision: 0, openingMeeting: {id: 'm1', phase: 'active', revision: 2},
    mapNodes: {'added:p': {role: 'problem', content: '학식 줄이 길다', from: [], to: [], by: 'owner', createdAt: 1}, 'added:s': {role: 'solution', content: '미리 주문', from: ['added:p'], to: [], by: 'owner', createdAt: 1}}};
  const data = new Map([[`tmgo_projects/${id}`, project], ...['owner', 'member', 'outsider'].map(uid => ['tmgo_profiles/' + uid, {name: uid, completedAt: 1}])]);
  data.set(`tmgo_projects/${id}/workRecords/r1`, {by: 'member', research: true, summary: '학식 대기 기사 5개', details: '대기 30분 기사', pages: [{title: '요약', text: '…', sources: ['https://news.example/a']}], items: [], topic: 'main:solution-detail:added:s'});
  const doc = path => ({path, id: path.split('/').at(-1), get: async () => ({id: path.split('/').at(-1), exists: data.has(path), data: () => structuredClone(data.get(path))}),
    collection: name => ({where: (field, op, value) => ({get: async () => ({docs: [...data.entries()].filter(([k, v]) => k.startsWith(`${path}/${name}/`) && v[field] === value).map(([k, v]) => ({id: k.split('/').at(-1), data: () => structuredClone(v)}))})})})});
  const db = {doc, getAll: async (...refs) => Promise.all(refs.map(r => r.get())), runTransaction: async fn => fn({get: ref => ref.get(), set: (ref, v) => data.set(ref.path, v), update: (ref, v) => data.set(ref.path, {...data.get(ref.path), ...v})})};
  const call = (uid, input) => handleWorkspace({auth: {uid}, data: {expectedUid: uid, action: 'map.decide', input: {projectId: id, expectedRevision: data.get(`tmgo_projects/${id}`).mapRevision || 0, ...input}}}, db);
  await assert.rejects(call('outsider', {topicId: 'main:solution-detail:added:s', text: '시간을 고른다'}));
  await assert.rejects(call('member', {topicId: 'nope', text: '시간을 고른다'}), /주제/);
  await assert.rejects(call('member', {topicId: 'main:solution-detail:added:s', text: ' '}), /정한 것/);
  const out = await call('member', {topicId: 'main:solution-detail:added:s', text: '메뉴와 받을 시간을 고른다'});
  const saved = data.get(`tmgo_projects/${id}`), node = saved.mapNodes[out.nodeId];
  assert.deepEqual([node.role, node.content, node.from, node.meetingId, node.topic], ['feature', '메뉴와 받을 시간을 고른다', ['added:s'], 'm1', 'main:solution-detail:added:s']);
  assert.equal(saved.mapRevision, 1);assert.equal(saved.mapLog.at(-1).mode, 'decide');
  const ev = Object.values(saved.mapNodes).find(n => n.role === 'evidence');
  assert.deepEqual([ev.content, ev.to, ev.work, ev.material.blocks], ['학식 대기 기사 5개', [out.nodeId], 'r1', [{kind: 'quote', quote: '대기 30분 기사', source: '자료조사'}, {kind: 'link', url: 'https://news.example/a'}]], 'what was prepared for the topic is linked to the decision as its material');
  await assert.rejects(handleWorkspace({auth: {uid: 'member'}, data: {expectedUid: 'member', action: 'map.decide', input: {projectId: id, expectedRevision: 0, topicId: 'main:problem-definition', text: 'x'}}}, db), /맵이 바뀌었어요/, 'a stale revision is refused');
  await assert.rejects(call('member', {topicId: 'compose:outline', text: '순서'}), /회의 문서/, 'a topic that is not a node kind stays in the notes');
});
