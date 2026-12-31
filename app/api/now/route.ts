// 지금 댐 수문, 날씨, 부유물 자료. 모두 공개 자료다. 키는 서버에만 있고 응답에 넣지 않는다.
import { getNow } from '@/lib/server/data';

export const dynamic = 'force-dynamic';

export async function GET() { return Response.json(await getNow(), { headers: { 'cache-control': 'no-store' } }); }
