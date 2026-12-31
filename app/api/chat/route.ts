// 방울이 질문 답변. 계산은 여기(서버)에서 하고 LLM은 문장만 쓴다. 200이 아니면 화면이 규칙 답변을 보여준다.
import { facts, talk } from '@/lib/scenario';
import { limiter, readJson, readSituation } from '@/lib/server/guard';
import { getNow } from '@/lib/server/data';
import { answer } from '@/lib/server/llm';
import { whoIs } from '@/lib/server/session';

const free = limiter(20, 60_000);

export async function POST(req: Request) {
  if (!(await whoIs())) return Response.json({ error: '로그인이 필요해요' }, { status: 401 }); // 같은 와이파이의 다른 사람이 AI 사용량을 쓰지 못하게 한다
  const body = await readJson(req), question = typeof body?.question === 'string' ? body.question.trim() : '', sit = readSituation(body?.situation);
  if (!question || question.length > 500 || !sit) return Response.json({ error: '보낸 값의 모양이 맞지 않아요' }, { status: 400 });
  if (!free()) return Response.json({ error: '질문이 너무 많아요. 1분 뒤에 다시 해 주세요' }, { status: 429 });
  const now = await getNow(), rule = talk(question, sit, now); // 실측 자료는 화면이 보낸 값을 믿지 않고 서버가 직접 받은 값을 쓴다
  const text = await answer({ 사실: facts(sit, now), 참고답변: rule.kind === 'answer' ? rule.text : '없음', 질문: question });
  return text ? Response.json({ text }) : Response.json({ error: 'AI 답변을 받지 못했어요' }, { status: 503 });
}
