// 사람이 직접 쓰는 장비 현황. 처음 값은 실제 보유 수가 아니므로, 담당자가 화면에서 확인하고 고쳐야 한다.
export const GROUPS = ['배·중장비', '수거 도구', '절단 도구', '개인 보호구', '비상 대비'];

// 종류, 이름, 단위, 가진 수, 고장·수리 중, 최소 필요, 메모
const LIST = [
  [0, '작업선', '척', 2, 0, 1], [0, '바지선', '척', 1, 0, 1], [0, '집게 달린 굴삭기', '대', 3, 0, 1], [0, '덤프트럭', '대', 2, 0, 1],
  [1, '갈고리 장대', '개', 12, 0, 6], [1, '뜰채', '개', 10, 0, 6], [1, '갈퀴', '개', 10, 0, 6], [1, '집게', '개', 15, 0, 8], [1, '마대', '장', 300, 0, 100], [1, '톤백', '장', 40, 0, 20], [1, '로프 (50m)', '개', 8, 0, 4],
  [2, '기계톱', '대', 3, 0, 2], [2, '손톱 (큰 유목용)', '개', 6, 0, 3],
  [3, '구명조끼', '벌', 14, 0, 10], [3, '안전모', '개', 15, 0, 10], [3, '미끄럼 방지 안전화·장화', '켤레', 12, 0, 10], [3, '절단 방지 장갑', '켤레', 20, 0, 10], [3, '보안경', '개', 12, 0, 10],
  [4, '구명환', '개', 4, 0, 2], [4, '구조용 로프', '개', 3, 0, 2], [4, '무전기', '대', 6, 0, 5], [4, '호루라기', '개', 14, 0, 10],
];
/** 처음 목록. sample이면 담당자가 아직 확인하지 않은 값 */
export const firstGear = () => LIST.map(([g, name, unit, total, bad, need, memo = ''], i) => ({ id: `gear-${i}`, group: GROUPS[g], name, unit, total, bad, need, memo, sample: true }));

/** 지금 쓸 수 있는 수 */
export const usable = g => g.total - g.bad;
/** 최소 필요한 수보다 적게 남은 장비 */
export const lacking = list => list.filter(g => usable(g) < g.need);

const count = v => (/^\d{1,4}$/.test(String(v).trim()) ? Number(v) : null);
/** 입력한 값을 확인한다. 맞으면 { gear }, 아니면 { error } */
export function readGear(x) {
  const name = String(x.name ?? '').trim().slice(0, 30), unit = String(x.unit ?? '').trim().slice(0, 5) || '개', [total, bad, need] = [x.total, x.bad, x.need].map(count);
  if (!name) return { error: '장비 이름을 적어 주세요.' };
  if (total === null || bad === null || need === null) return { error: '수량은 0부터 9999까지 숫자로 적어 주세요.' };
  if (bad > total) return { error: '고장·수리 중인 수가 가진 수보다 많아요.' };
  return { gear: { id: x.id, group: GROUPS.includes(x.group) ? x.group : GROUPS[0], name, unit, total, bad, need, memo: String(x.memo ?? '').trim().slice(0, 100) } };
}
