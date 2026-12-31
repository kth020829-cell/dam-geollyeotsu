// 로그인. 이 PC가 아닌 기기는 접속 코드도 확인한다. 와이파이에서는 QR에 든 날마다의 코드, 배포한 서버에서는 ACCESS_CODE다. 주소만 알고 들어오지 못하게 한다.
import { limiter, limiterBy, readJson } from '@/lib/server/guard';
import { close, codeOk, deployed, here, open, visitor } from '@/lib/server/session';
import { findStaff } from '@/lib/staff';

const free = limiter(300, 60_000), each = limiterBy(30, 60_000);

export async function POST(req: Request) {
  const body = await readJson(req, 2000);
  if (!each(visitor(req.headers)) || !free()) return Response.json({ error: '로그인을 너무 많이 시도했어요. 1분 뒤에 다시 해 주세요.' }, { status: 429 });
  if (!here(req) && !(await codeOk(body?.code))) return Response.json({ error: deployed(req.headers) ? '접속 코드가 맞지 않아요. 받은 코드를 다시 적어 주세요.' : '처음 여는 기기는 PC 로그인 화면의 QR을 찍어서 들어와 주세요. QR은 날마다 바뀌어요.' }, { status: 403 });
  const s = findStaff(body?.id, body?.pw);
  if (!s) return Response.json({ error: '아이디나 비밀번호가 맞지 않아요.' }, { status: 401 });
  const user = { name: s.name, role: s.role };
  await open(user);
  return Response.json({ user });
}
export async function DELETE() { await close(); return Response.json({ ok: true }); }
