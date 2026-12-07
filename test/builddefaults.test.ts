/** 构建期预置线路解析与登录屏预填（src/builddefaults.ts）：纯逻辑，不依赖网络与原生模块。 */
import { strict as assert } from 'node:assert';
import { BUILTIN_DEFAULT_PORT, loginPrefill, parseDefaultLines, splitList } from '../src/builddefaults';

const HOSTS = ['mc61.example.net', 'mc62.example.net', 'zhangjiakou.example.net', 'chengdu.example.net'];
const NAMES = ['一服', '二服', '张家口', '成都'];
const PORTS = ['44444', '44444', '44444', '44444'];
// 只有二服在说明里提示游戏端口，用于验证各数组按位置一一对应
const TAGS = ['', '游戏端口 55555', '', ''];

/** 四条线路按注入顺序解析，主机与名称不串位。 */
function testOrderAndNames() {
  const lines = parseDefaultLines(HOSTS, NAMES, PORTS, TAGS, BUILTIN_DEFAULT_PORT);
  assert.equal(lines.length, 4, '四条线路全部保留');
  assert.deepEqual(lines.map((l) => l.host), HOSTS, '主机顺序与注入顺序一致');
  assert.deepEqual(lines.map((l) => l.name), NAMES, '名称按位置对应');
  assert.equal(BUILTIN_DEFAULT_PORT, '44444', '缺省端口为 App 平面默认端口');
  console.log('PASS  预置线路按注入顺序解析');
}

/** 说明缺项时不写空串字段，保证界面可据此判断是否有说明。 */
function testTagPosition() {
  const lines = parseDefaultLines(HOSTS, NAMES, PORTS, TAGS, BUILTIN_DEFAULT_PORT);
  assert.equal(lines[0].tag, undefined);
  assert.equal(lines[1].tag, '游戏端口 55555');
  assert.equal(lines[2].tag, undefined);
  assert.equal(lines[3].tag, undefined);
  console.log('PASS  说明按位置对应且不串位');
}

/** 名称缺项回退主机名，不出现空名字。 */
function testNameFallback() {
  const lines = parseDefaultLines(HOSTS, ['一服'], PORTS, [], BUILTIN_DEFAULT_PORT);
  assert.equal(lines[0].name, '一服');
  assert.equal(lines[1].name, 'mc62.example.net');
  assert.equal(lines[3].name, 'chengdu.example.net');
  console.log('PASS  名称缺项回退主机名');
}

/** 端口缺项回退默认端口，回退值可按构建配置覆盖。 */
function testPortFallback() {
  const lines = parseDefaultLines(['a.example', 'b.example'], [], ['', '44544'], [], BUILTIN_DEFAULT_PORT);
  assert.equal(lines[0].port, '44444', '空端口位回退默认端口');
  assert.equal(lines[1].port, '44544', '显式端口按位置生效');
  const custom = parseDefaultLines(['a.example'], [], [], [], '44545');
  assert.equal(custom[0].port, '44545', '回退端口由调用方传入');
  console.log('PASS  端口缺项回退默认端口');
}

/** IPv6 字面量缺说明时自动标注线路形态，显式说明优先。 */
function testIpv6Tag() {
  const lines = parseDefaultLines(['2001:db8::1'], [], [], [], BUILTIN_DEFAULT_PORT);
  assert.equal(lines[0].tag, 'IPv6 线');
  const explicit = parseDefaultLines(['2001:db8::1'], [], [], ['专线'], BUILTIN_DEFAULT_PORT);
  assert.equal(explicit[0].tag, '专线', '显式说明优先于自动标注');
  console.log('PASS  IPv6 字面量自动补说明');
}

/** 空主机位丢弃，后续名称不跟着前移。 */
function testEmptyHostDropped() {
  const lines = parseDefaultLines(['a.example', '', 'c.example'], ['甲', '乙', '丙'], [], [], BUILTIN_DEFAULT_PORT);
  assert.equal(lines.length, 2, '空主机位不留下只有名字的空白行');
  assert.deepEqual(lines.map((l) => l.name), ['甲', '丙'], '丢弃空位后名称仍与主机对应');
  assert.deepEqual(parseDefaultLines([], [], [], [], BUILTIN_DEFAULT_PORT), [], '完全不注入时没有预置线路');
  console.log('PASS  空主机位丢弃');
}

/** 逗号串去空白；中间空位保留，各数组才能按位置对应。 */
function testSplitList() {
  assert.deepEqual(splitList(' a , b ,, c '), ['a', 'b', '', 'c']);
  assert.deepEqual(splitList(undefined), []);
  assert.deepEqual(splitList(''), []);
  console.log('PASS  逗号串解析去空白并保留空位');
}

/** 无上次连接记录时按第一条预置线路预填，TLS 默认开启，账号名留空。 */
function testPrefillFromBuiltin() {
  const lines = parseDefaultLines(HOSTS, NAMES, PORTS, TAGS, BUILTIN_DEFAULT_PORT);
  const prefill = loginPrefill(null, lines);
  assert.ok(prefill, '有预置线路时必须给出预填');
  assert.equal(prefill!.host, 'mc61.example.net');
  assert.equal(prefill!.port, '44444', '登录屏端口为文本框，预填值转字符串');
  assert.equal(prefill!.name, '', '预置线路不带账号名');
  assert.equal(prefill!.tls, true, '预置线路默认启用 TLS');
  assert.equal(prefill!.line?.name, '一服', '带回来源线路供界面提示');
  console.log('PASS  无记录时预填第一条预置线路');
}

/** 有上次连接记录时行为不变：原样带入，只有明确关闭过才保持明文。 */
function testPrefillFromLast() {
  const lines = parseDefaultLines(HOSTS, NAMES, PORTS, TAGS, BUILTIN_DEFAULT_PORT);
  const plain = loginPrefill({ host: 'last.example', port: 44544, name: '账号甲', tls: false }, lines);
  assert.deepEqual(plain, { host: 'last.example', port: '44544', name: '账号甲', tls: false, line: null });
  const legacy = loginPrefill({ host: 'last.example', port: 44444, name: '账号乙' }, lines);
  assert.equal(legacy!.tls, true, '旧记录未写 tls 时按启用处理');
  assert.equal(legacy!.line, null, '上次记录优先于预置线路');
  console.log('PASS  有记录时保持原行为');
}

/** 既无记录也无预置线路时返回 null，登录屏保持空表单。 */
function testPrefillEmpty() {
  assert.equal(loginPrefill(null, []), null);
  console.log('PASS  无记录且无预置线路时不预填');
}

/** 多条线路只取第一条用于预填。 */
function testPrefillFirstOnly() {
  const lines = parseDefaultLines(HOSTS, NAMES, PORTS, TAGS, BUILTIN_DEFAULT_PORT);
  const prefill = loginPrefill(null, lines);
  assert.equal(prefill!.host, HOSTS[0]);
  assert.equal(prefill!.port, PORTS[0]);
  console.log('PASS  多条线路只取第一条');
}

function runAll() {
  testOrderAndNames();
  testTagPosition();
  testNameFallback();
  testPortFallback();
  testIpv6Tag();
  testEmptyHostDropped();
  testSplitList();
  testPrefillFromBuiltin();
  testPrefillFromLast();
  testPrefillEmpty();
  testPrefillFirstOnly();
  console.log('== builddefaults tests: all passed ==');
}

runAll();
