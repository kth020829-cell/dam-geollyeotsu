// 출동이 끝나면 서버가 AI에게 보고서 요약을 부탁한다. 숫자와 할 일은 서버가 계산하고 AI는 문장만 쓴다. 안 되면 규칙으로 쓴 요약이 그대로 남는다.
import 'server-only';
import { PH, basis, isReal, summary, todo } from '../report';
import { fmt, num } from '../sim';
import { limiter } from './guard';
import { reportSummary } from './llm';
import { addSummary } from './store';
import type { Dispatch } from '../types';

const free = limiter(20, 60_000);
export async function writeReport(r: Dispatch) {
  if (!free()) return;
  const text = await reportSummary({ // 담당자 이름은 바깥으로 보내지 않는다
    초안: summary(r),
    기록: { 결과: r.result, 멈춘이유: r.note, 간길: r.route, 추천길: r.best, [r.result === '완료' && !r.early ? '이동거리' : '계획한거리']: `${r.km}km`, 걸린시간: fmt(r.hours), 멈춘시간: r.halt ? fmt(r.halt) : undefined, 무인선: isReal(r) ? undefined : { 모은넓이: `${num(r.got)}㎡`, 남은배터리: `${r.battery}%` }, 값의근거: basis(r), 차단막: r.bars.map(b => ({ 이름: b.k, 출동전: `${num(b.before)}㎡`, 출동후: `${num(b.after)}㎡`, 치운정도: b.rate === undefined ? undefined : `${b.rate}%`, 넘친넓이: b.out ? `${num(b.out)}㎡` : '없음', 상태: PH[b.ph as keyof typeof PH] })), 물위지점: (r.spots ?? []).map(s => ({ 이름: `지점 ${s.k}`, 결과: s.done ? '들름' : '들르지 못함' })) },
    이어서할일: todo(r) as string[],
  });
  if (text) await addSummary(r.at, text);
}
