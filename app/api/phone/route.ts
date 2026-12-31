// 휴대폰으로 여는 주소와 접속 코드. 이 PC에서 물을 때만 알려 준다. QR은 화면이 직접 그리고, 주소를 바깥 서비스로 보내지 않는다.
import { addresses, here, phoneCode } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (!here(req)) return Response.json({ error: '이 PC에서만 볼 수 있어요' }, { status: 403 });
  const port = (req.headers.get('host') ?? '').match(/:(\d+)$/)?.[1] ?? '3000', list = addresses(), code = await phoneCode();
  if (!list.length) return Response.json({ url: null, why: 'PC가 와이파이나 공유기에 연결되어 있지 않아요. 연결한 뒤 새로고침해 주세요.' });
  // 서버가 이 PC 안에서만 열려 있으면 휴대폰에서 열리지 않으므로, 그 주소로 정말 열리는지 먼저 확인한다
  const open = await Promise.all(list.slice(0, 4).map(ip => fetch(`http://${ip}:${port}/kwater.png`, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(2000) }).then(r => r.ok, () => false)));
  const ip = list.find((_, i) => open[i]);
  return Response.json(ip ? { url: `http://${ip}:${port}/#k=${code}`, host: `${ip}:${port}` } : { url: null, why: '서버가 이 PC 안에서만 열려 있어요. "서버 켜기" 파일로 다시 켜면 휴대폰에서도 열려요.' }, { headers: { 'cache-control': 'no-store' } });
}
