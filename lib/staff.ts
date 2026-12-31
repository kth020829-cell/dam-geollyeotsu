// 시연용 계정. 로그인 화면의 '담당자 선택' 버튼이 그대로 채워 주는 값이라 비밀이 아니다. 실제로 쓸 때는 사람마다 계정을 만들고 비밀번호를 서버에만 둔다.
import type { Role } from './types';

export const STAFF: { id: string; pw: string; name: string; role: Role }[] = [
  { id: 'day', pw: 'dam-demo', name: '주간 담당자', role: 'staff' },
  { id: 'night', pw: 'dam-demo', name: '야간 담당자', role: 'staff' },
  { id: 'field', pw: 'dam-demo', name: '현장 작업자', role: 'field' },
];
export const findStaff = (id: unknown, pw: unknown) => STAFF.find(s => s.id === id && s.pw === pw) ?? null;
