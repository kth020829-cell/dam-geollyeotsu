// 여러 기기가 함께 쓰는 기록. 화면이 바꿀 일(ops)을 보내면 적용한 결과를 돌려준다. rev가 같으면 바뀐 것이 없으므로 기록을 다시 보내지 않는다.
import { after } from 'next/server';
import { situation, fit } from '@/lib/trend';
import { gate } from '@/lib/sim';
import { getNow } from '@/lib/server/data';
import { readJson } from '@/lib/server/guard';
import { whoIs } from '@/lib/server/session';
import { change, records } from '@/lib/server/store';
import { writeReport } from '@/lib/server/write';
import type { Op } from '@/lib/types';

export async function POST(req: Request) {
  const who = await whoIs(true); if (!who) return Response.json({ error: '로그인이 풀렸어요. 다시 로그인하면 이어서 쓸 수 있어요.' }, { status: 401 });
  const body = await readJson(req, 600_000);
  if (body?.me && body.me !== who.name) return Response.json({ error: '다른 창에서 다른 담당자로 로그인했어요. 다시 로그인해 주세요.' }, { status: 401 }); // 다른 사람 이름으로 기록이 남지 않게 한다
  const ops: Op[] = Array.isArray(body?.ops) ? body.ops.slice(0, 50) : null;
  if (!ops) return Response.json({ error: '보낸 값의 모양이 맞지 않아요' }, { status: 400 });
  // 승인은 화면이 보낸 상황을 믿지 않고, 서버가 받은 실측 자료로 막는 이유가 있는지 다시 확인한다
  let hold: string[] = [];
  if (ops.some(o => o?.type === 'start')) { const now = await getNow(); hold = gate(situation(now, fit(now.debris), (await records()).measured, new Date())).reasons as string[]; }
  const r = await change(who, ops, hold), made = r.state.dispatches.filter(d => r.fresh.includes(d.at)).slice(0, 2);
  if (made.length) after(async () => { for (const d of made) await writeReport(d); });
  return Response.json({ rev: r.rev, no: r.no, ...(r.rev !== body.rev && { state: r.state }) }, { headers: { 'cache-control': 'no-store' } });
}
