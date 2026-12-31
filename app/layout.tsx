import type { Metadata } from 'next';
import 'pretendard/dist/web/variable/pretendardvariable.css';
import './globals.css';

export const metadata: Metadata = { title: '댐에 걸렸水: 댐 부유물 관리', description: '댐 차단막 부유물을 보여주고 치울 순서를 추천하는 관리 화면', robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ko"><body>{children}</body></html>;
}
