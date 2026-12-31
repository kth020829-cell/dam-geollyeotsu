// 로그인한 사람 확인과 접속 코드. 계정은 연습용(lib/staff.ts)이라 누구나 고를 수 있으므로, 바깥 기기는 접속 코드가 있어야 들어온다.
import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { networkInterfaces } from 'node:os';
import { secret } from './store';
import type { Role, User } from '../types';

const NAME = 'dam-session', HOURS = 14; // 화면을 닫아 두면 14시간 뒤에 풀린다
const sign = async (text: string) => createHmac('sha256', await secret()).update(text).digest('base64url');
const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

/** 인터넷에 배포한 서버인지. https로 들어왔거나 고정 접속 코드가 있으면 그렇다. 이때는 '이 PC'라서 봐주는 일이 없다 */
const fixed = () => process.env.ACCESS_CODE?.trim().toLowerCase() ?? '', first = (v: string | null) => (v ?? '').split(',')[0].trim();
export const deployed = (h: Headers) => !!fixed() || first(h.get('x-forwarded-proto')) === 'https';
/** 로그인 횟수를 셀 때 쓰는 접속한 곳의 주소 */
export const visitor = (h: Headers) => first(h.get('x-real-ip')) || first(h.get('x-forwarded-for'));

export async function open(user: User) {
  const body = Buffer.from(JSON.stringify({ ...user, until: Date.now() + HOURS * 36e5 })).toString('base64url');
  (await cookies()).set(NAME, `${body}.${await sign(body)}`, { httpOnly: true, sameSite: 'lax', secure: first((await headers()).get('x-forwarded-proto')) === 'https', path: '/', maxAge: HOURS * 3600 });
}
export async function close() { (await cookies()).delete(NAME); }
/** 로그인한 사람. 아니면 null. stay: 화면을 켜 둔 동안은 풀리지 않게 시간을 다시 늘린다(출동이 이틀 넘게 이어질 수 있다) */
export async function whoIs(stay = false): Promise<User | null> {
  const [body, mark] = ((await cookies()).get(NAME)?.value ?? '').split('.');
  if (!body || !mark || !same(mark, await sign(body))) return null;
  try {
    const u = JSON.parse(Buffer.from(body, 'base64url').toString()), left = u.until - Date.now(), user: User = { name: String(u.name), role: u.role as Role };
    if (!(left > 0)) return null;
    if (stay && left < (HOURS - 1) * 36e5) await open(user);
    return user;
  } catch { return null; }
}

/** 이 PC의 주소들. 가상 네트워크는 휴대폰에서 닿지 않으므로 뒤로 보낸다 */
export function addresses(): string[] {
  const fake = /vEthernet|VMware|VirtualBox|WSL|Hyper-V|Tailscale|ZeroTier|Loopback|VPN/i, home = (ip: string) => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
  return Object.entries(networkInterfaces()).flatMap(([name, l]) => (l ?? []).filter(a => a.family === 'IPv4' && !a.internal).map(a => ({ ip: a.address, rank: (fake.test(name) ? 4 : 0) + (home(a.address) ? 0 : 2) + (/wi-?fi|무선/i.test(name) ? 0 : 1) }))).sort((a, b) => a.rank - b.rank).map(a => a.ip);
}
/** 이 PC에서 온 요청인지 */
export function here(req: Request): boolean {
  if (deployed(req.headers)) return false;
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim().replace(/^::ffff:/, '');
  return ip === '::1' || ip === '127.0.0.1' || addresses().includes(ip);
}

const day = (back = 0) => new Date(Date.now() + 9 * 36e5 - back * 864e5).toISOString().slice(0, 10);
/** 휴대폰 접속 코드. QR에 들어 있고 날마다 바뀐다. 같은 와이파이의 다른 사람이 주소만 알고 들어오는 것을 막는다 */
export const phoneCode = async (back = 0) => (await sign(`phone ${day(back)}`)).replace(/[-_]/g, 'x').slice(0, 10);
/** 배포한 서버는 ACCESS_CODE만 받는다. 배포했는데 ACCESS_CODE가 없으면 아무도 모르는 날마다의 코드와 견주므로 모두 막힌다 */
export async function codeOk(code: unknown): Promise<boolean> {
  if (process.env.OPEN_LOGIN === '1') return true;
  if (typeof code !== 'string') return false;
  return fixed() ? same(code.trim().toLowerCase(), fixed()) : same(code, await phoneCode()) || same(code, await phoneCode(1));
}
