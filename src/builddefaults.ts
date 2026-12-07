/**
 * 构建期注入参数的解析（预置线路）：不 import expo 与原生模块，可直接在 Node 中单测。
 * 定制包打包时注入 EXPO_PUBLIC_DEFAULT_SERVER_HOSTS 等逗号分隔变量，登录屏在没有
 * 上次连接记录时按第一条预置线路预填地址与端口。变量读取留在登录屏（打包时按字面内联），
 * 本模块只做解析与预填决策。
 */

/** App 平面默认端口（后端 Config.appPort 缺省值）。 */
export const BUILTIN_DEFAULT_PORT = '44444';

/** 一条预置线路；tag 缺项时不写该字段，供界面判断是否有说明。 */
export interface DefaultLine {
  host: string;
  port: string;
  name: string;
  tag?: string;
}

/** 逗号分隔串转去空白数组；缺省与空串都得到空数组，中间空位保留以维持按位置对应。 */
export function splitList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw.split(',').map((s) => s.trim());
}

/**
 * 解析多条预置线路：主机决定条数，名称、端口、说明按位置一一对应，缺项按规则回退。
 * 主机为空串的位置直接丢弃，避免出现有名称没有地址的空白线路。
 */
export function parseDefaultLines(
  hosts: string[],
  names: string[],
  ports: string[],
  tags: string[],
  fallbackPort: string,
): DefaultLine[] {
  const out: DefaultLine[] = [];
  for (let i = 0; i < hosts.length; i += 1) {
    const host = hosts[i];
    if (!host) continue;
    const port = ports[i] || fallbackPort;
    const name = names[i] || host;
    // 缺说明时按主机形态补一句：含冒号的是 IPv6 字面量
    const tag = tags[i] || (host.includes(':') ? 'IPv6 线' : '');
    out.push(tag ? { host, port, name, tag } : { host, port, name });
  }
  return out;
}

/** 上次连接记录的形状（与 src/ui/lastConn.ts 的 LastConn 一致，此处不依赖 AsyncStorage）。 */
export interface PrefillInput {
  host: string;
  port: number | string;
  name: string;
  tls?: boolean;
}

/** 登录屏预填结果；port 为文本框取值，随表单 state 保持字符串。 */
export interface LoginPrefill {
  host: string;
  port: string;
  name: string;
  tls: boolean;
  /** 预填来源为构建期预置线路时的该条线路；来源为上次连接记录时为 null。 */
  line: DefaultLine | null;
}

/**
 * 登录屏预填：上次连接记录优先，其次第一条预置线路，两者皆无返回 null 保持空表单。
 * 预置线路不携带账号名；TLS 缺省启用，只有上次记录明确关闭过才保持明文。
 */
export function loginPrefill(last: PrefillInput | null, lines: DefaultLine[]): LoginPrefill | null {
  if (last) {
    return {
      host: last.host,
      port: String(last.port),
      name: last.name,
      tls: last.tls !== false,
      line: null,
    };
  }
  const first = lines[0];
  if (!first) return null;
  return { host: first.host, port: first.port, name: '', tls: true, line: first };
}
