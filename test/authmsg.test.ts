/** 失败文案（src/authmsg.ts）：把错误码与客户端异常分面翻译，避免把鉴权失败说成网络问题。 */
import { strict as assert } from 'node:assert';
import { authFailText, fatalText, loginFailText } from '../src/authmsg';

/** 凭据错误必须声明服务器已连通，且不得出现连接、网络、防火墙、端口字样。 */
function testCredentialIsNotNetwork() {
  const text = authFailText('BAD_CREDENTIALS');
  assert.match(text, /已连通/, '先说明服务器已连通');
  assert.match(text, /账号与密码/, '给出可执行动作');
  assert.doesNotMatch(text, /无法连接|网络|防火墙|端口|超时/, '不把凭据问题说成连接问题');
  console.log('PASS  BAD_CREDENTIALS 区分连接与身份');
}

/** 网络与超时文案不得暗示密码，避免用户去改密码。 */
function testNetworkIsNotCredential() {
  const unreachable = loginFailText('连接超时：mc1.example.net:44444');
  assert.match(unreachable, /无法连接服务器/);
  assert.doesNotMatch(unreachable, /密码|凭据/);
  const refused = loginFailText('connect ECONNREFUSED 10.0.0.2:44444');
  assert.equal(refused, '无法连接服务器：请核对地址与端口，确认后端已启动且端口可达');
  console.log('PASS  连接失败不暗示密码');
}

/** 超时要按阶段区分：建连超时属连不上，握手与请求超时属已连通但无应答。 */
function testTimeoutStages() {
  const connectStage = loginFailText('连接超时：10.0.0.2:44444');
  const requestStage = loginFailText('预鉴权超时：account.login');
  assert.match(connectStage, /无法连接服务器/);
  assert.match(requestStage, /已连通/);
  assert.doesNotMatch(requestStage, /无法连接/);
  assert.equal(loginFailText('请求超时：account.uuids'), requestStage, 'REQ 超时与预鉴权超时同一措辞');
  assert.match(loginFailText('握手超时'), /App 平面端口/);
  assert.match(loginFailText('连接已关闭'), /关闭了连接/);
  console.log('PASS  超时按阶段区分');
}

/** 未知失败码按 AUTH_FAILED 处理，不把原始码直接抛给用户。 */
function testUnknownCode() {
  assert.equal(authFailText(undefined), authFailText('AUTH_FAILED'));
  assert.equal(authFailText('SOMETHING_NEW'), authFailText('AUTH_FAILED'));
  assert.equal(loginFailText('SOMETHING_NEW'), authFailText('AUTH_FAILED'), '登录屏同样按身份面处理未知码');
  assert.equal(loginFailText('鉴权失败'), '鉴权失败', '非码文案原样保留');
  assert.equal(loginFailText(''), '未知失败');
  console.log('PASS  未知码回退 AUTH_FAILED');
}

/** 带 detail 后缀的码按前缀识别，并把细节写进文案。 */
function testCodeDetail() {
  assert.match(authFailText('LOGIN_LOCKED:30'), /30 秒/);
  assert.match(authFailText('LOGIN_LOCKED'), /稍后/);
  assert.match(authFailText('BAD_PARAMS:name'), /name/);
  assert.match(authFailText('BAD_PARAMS'), /填写内容/);
  assert.equal(authFailText('LOGIN_LOCKED:abc'), authFailText('LOGIN_LOCKED'), '非数字后缀按通用措辞');
  console.log('PASS  码后缀解析与细节文案');
}

/** 终止性错误沿用原有可操作文案；鉴权类终止不再表述为连接终止。 */
function testFatal() {
  assert.match(fatalText('CERT_FINGERPRINT_MISMATCH'), /重置已信任证书/);
  assert.match(fatalText('PIN_STORE_FAILED'), /本地存储不可用/);
  assert.match(fatalText('TLS_FLAGS_MISMATCH'), /9\.1/);
  assert.match(fatalText('BAD_PLANE'), /44444/);
  assert.match(fatalText('VERSION_MISMATCH:server=2'), /server=2/);
  const authFatal = fatalText('AUTH_FAILED');
  assert.equal(authFatal, authFailText('AUTH_FAILED'), '凭据失效按身份面措辞');
  assert.doesNotMatch(authFatal, /连接终止/);
  assert.equal(fatalText('NEW_FATAL'), '连接终止：NEW_FATAL', '未知终止码保留原始码便于排查');
  console.log('PASS  终止性错误文案');
}

function runAll() {
  testCredentialIsNotNetwork();
  testNetworkIsNotCredential();
  testTimeoutStages();
  testUnknownCode();
  testCodeDetail();
  testFatal();
  console.log('== authmsg tests: all passed ==');
}

runAll();
