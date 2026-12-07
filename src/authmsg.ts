/**
 * 失败文案：把结构化错误码与客户端异常翻译成可执行的中文提示。
 *
 * 三个失败面分别措辞：账号与参数域（authFailText）、连接与信任域（fatalText）、
 * 网络与时序域（loginFailText）。核心约束是区分「连不上」与「连上了但身份未通过」：
 * 凭据类文案不出现连接、网络、防火墙、端口字样，连接类文案不出现密码、凭据字样。
 * 错误码可带 detail 后缀（契约登记表 §3），匹配前先切分。
 */
import { BUILTIN_DEFAULT_PORT } from './builddefaults';

/** 切分「码:细节」；无后缀时细节为空串，两端空白剔除。 */
function splitCode(input: string): { code: string; detail: string } {
  const at = input.indexOf(':');
  if (at < 0) return { code: input.trim(), detail: '' };
  return { code: input.slice(0, at).trim(), detail: input.slice(at + 1).trim() };
}

/**
 * 无法判定具体成因时的凭据措辞：明确服务器已连通，把排查方向指向账号密码与会话状态。
 * AUTH_FAILED（凭据不存在、签名不匹配或跨平面使用）与未知码共用该文案。
 */
const AUTH_FALLBACK = '身份验证未通过：服务器已连通，但拒绝了该凭据。请核对账号与密码；密码刚被重设时旧会话已全部注销，需重新登录';

/** 账号与参数域的码转文案；不属于本域返回 null。 */
function authCodeText(code: string, detail: string): string | null {
  if (code === 'BAD_CREDENTIALS') return '账号或密码错误：服务器已连通，但凭据未通过验证。请核对账号与密码后重试';
  if (code === 'LOGIN_LOCKED') {
    const wait = /^\d+$/.test(detail) ? ' ' + detail + ' 秒' : '稍后';
    return '连续登录失败已锁定该账号：请' + wait + '后重试';
  }
  if (code === 'RATE_LIMITED') return '请求过于频繁，已被服务器限流：请稍后重试';
  if (code === 'NAME_TAKEN') return '该用户名已被注册：请更换用户名，或直接用该用户名登录';
  if (code === 'BAD_NAME') return '用户名不合规：长度或字符集不满足服务器要求，请调整后重试';
  if (code === 'BAD_TEXT') return '填写内容不合规：密码或文本不满足服务器要求（长度、字符集），请调整后重试';
  if (code === 'BAD_PARAMS') {
    return detail
      ? '请求参数缺失或类型非法（字段 ' + detail + '）：请检查本页填写内容'
      : '请求参数缺失或类型非法：请检查本页填写内容';
  }
  if (code === 'AUTH_REQUIRED') return '尚未完成鉴权：请重新登录后再操作';
  if (code === 'SESSION_EXPIRED' || code === 'SESSION_REVOKED') {
    return '会话已失效（可能已在其他设备注销或重设过密码）：请重新登录';
  }
  if (code === 'BANNED') return '该凭据或来源地址已被服务器禁用：请联系服主处理';
  if (code === 'CLOCK') return '本机时钟与服务器相差过大：请校准系统时间后重试';
  if (code === 'RECOVER_CODE_INVALID') return '恢复码无效或已过期：请在游戏内重新执行 /dsmnhmobile recover 生成';
  if (code === 'RECOVER_CODE_USED') return '该恢复码已被使用：请在游戏内重新生成后再试';
  if (code === 'AUTH_FAILED') return AUTH_FALLBACK;
  return null;
}

/** 连接与信任域的码转文案；不属于本域返回 null。 */
function fatalCodeText(code: string, detail: string): string | null {
  if (code === 'CERT_FINGERPRINT_MISMATCH') {
    return '证书指纹与已信任记录不一致：如服务端确实更换过证书，请先重置已信任证书再登录';
  }
  if (code === 'PIN_STORE_FAILED') return '无法保存证书指纹（本地存储不可用），已拒绝连接以免每次重新信任';
  if (code === 'TLS_FLAGS_MISMATCH') return 'TLS 帧标记与连接不一致（疑似降级剥离），已按契约 §9.1 断开';
  if (code === 'VERSION_MISMATCH') {
    return '协议主版本不兼容（服务端 ' + (detail || '未知') + '）：App 与后端需配套升级';
  }
  if (code === 'BAD_PLANE') {
    return '连接到了节点平面端口：请改填后端 App 平面端口（默认 ' + BUILTIN_DEFAULT_PORT + '）';
  }
  return null;
}

/** 账号与参数域的失败码转发成文案；未知码按 AUTH_FAILED 处理，不把原始码抛给用户。 */
export function authFailText(code?: string): string {
  const { code: name, detail } = splitCode(code ?? '');
  return authCodeText(name, detail) ?? AUTH_FALLBACK;
}

/**
 * 终止性错误（不进入自动重连）转发成可操作文案。
 * 未知码保留原始码，便于对照服务端日志排查。
 */
export function fatalText(code: string): string {
  const { code: name, detail } = splitCode(code);
  return fatalCodeText(name, detail) ?? authCodeText(name, detail) ?? '连接终止：' + code;
}

/** 网络与时序域：只有这一类文案允许出现「无法连接」「超时」等字眼。 */
function networkText(message: string): string | null {
  if (message.startsWith('连接超时')) {
    return '无法连接服务器：连接阶段超时。请核对地址与端口，并确认后端已启动、端口可达';
  }
  if (/ECONNREFUSED|ENOTFOUND|EHOSTUNREACH|ENETUNREACH|ETIMEDOUT|Network request failed|unreachable|Unable to resolve host|socket hang up/i.test(message)) {
    return '无法连接服务器：请核对地址与端口，确认后端已启动且端口可达';
  }
  if (message.startsWith('握手超时')) {
    return '服务器已连通，但未在时限内完成握手：请确认该端口是 App 平面端口（默认 ' + BUILTIN_DEFAULT_PORT + '）';
  }
  if (message.startsWith('预鉴权超时') || message.startsWith('请求超时') || message.includes('REQ 超时')) {
    return '服务器已连通，但请求未在时限内应答：请稍后重试';
  }
  if (message.startsWith('连接已关闭')) {
    return '服务器在应答前关闭了连接：请确认地址与端口指向后端 App 平面';
  }
  return null;
}

/**
 * 登录屏统一入口：预鉴权回执的 m 与抛出的异常共用。
 * 先认连接与信任域，再认账号与参数域，再认网络与时序形态；看起来像错误码却未知的按
 * AUTH_FAILED 处理，其余原文保留。
 */
export function loginFailText(input?: string): string {
  const raw = (input ?? '').trim();
  if (!raw) return '未知失败';
  const { code: name, detail } = splitCode(raw);
  const known = fatalCodeText(name, detail) ?? authCodeText(name, detail) ?? networkText(raw);
  if (known) return known;
  return /^[A-Z][A-Z0-9_]*$/.test(name) ? AUTH_FALLBACK : raw;
}
