import type { NextConfig } from 'next';
import { networkInterfaces } from 'node:os';
import path from 'node:path';

// 개발 서버(npm run dev)를 같은 와이파이의 휴대폰에서도 열 수 있게, 이 PC의 주소를 허락한다
const mine = Object.values(networkInterfaces()).flatMap(l => (l ?? []).filter(a => a.family === 'IPv4' && !a.internal).map(a => a.address));

// 어느 폴더에서 서버를 켜도 기록은 늘 이 앱 폴더의 .data에 저장한다
process.env.DATA_DIR ||= path.join(import.meta.dirname, '.data');

const nextConfig: NextConfig = {
  allowedDevOrigins: mine,
  poweredByHeader: false,
  // 다른 사이트가 이 화면을 끼워 넣거나 검색에 나오지 않게 한다
  headers: async () => [{ source: '/:path*', headers: [{ key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" }, { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' }] }],
  devIndicators: false, // 화면 왼쪽 아래 'N' 표시가 휴대폰에서 버튼을 가린다
};

export default nextConfig;
