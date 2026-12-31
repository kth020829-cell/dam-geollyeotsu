// 사진 판독. AI는 칸마다 몇 % 덮였는지만 답하고, 넓이 계산과 저장은 사람이 화면에서 확인한 뒤에 한다. 사진은 저장하지 않는다.
import { isPhoto, limiter, readJson } from '@/lib/server/guard';
import { lookPhoto } from '@/lib/server/llm';
import { whoIs } from '@/lib/server/session';

const free = limiter(6, 60_000);

export async function POST(req: Request) {
  const who = await whoIs(); if (!who) return Response.json({ error: '로그인해야 쓸 수 있어요.' }, { status: 401 });
  const body = await readJson(req, 1_600_000);
  if (!isPhoto(body?.image)) return Response.json({ error: '사진을 보내지 못했어요.' }, { status: 400 });
  if (!free()) return Response.json({ error: '사진을 너무 많이 보냈어요. 1분 뒤에 다시 해 주세요.' }, { status: 429 });
  const seen = await lookPhoto(body.image);
  return seen ? Response.json(seen) : Response.json({ error: 'AI가 사진을 읽지 못했어요.' }, { status: 503 });
}
