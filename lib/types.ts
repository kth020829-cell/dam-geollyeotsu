export type Key = 'A' | 'B' | 'C';
/** a 지금 넓이(㎡), r 1시간에 늘어나는 넓이(모르면 null), lim 한계 넓이, rp 닿을 곳 점수 */
export type Barrier = { lim: number; reach: string; rp: number; a: number; r: number | null };
/** live: 실제 자료로 만든 지금 상황이면 true, 담당자가 가정해 본 상황이면 없음 */
export type Situation = { bs: Record<Key, Barrier>; rain: boolean; discharging: boolean; wind: boolean; night: boolean; live?: boolean };
/** 담당자가 지도에서 누른 물 위 지점. 가장 가까운 물길 leg의 f(0~1) 자리에서 off km 떨어진 곳. x, z는 지도 좌표 */
export type SpotKey = '1' | '2' | '3';
export type Spot = { leg: string; f: number; off: number; x: number; z: number; /** 물길까지 굽이를 따라 지나는 자리들 */ via?: [number, number][] };
export type Spots = Partial<Record<SpotKey, Spot>>;
export type Path = ({ leg: string; a: number; b: number } | { at: [number, number] })[];
export type Stop = { k: Key | SpotKey; from: string; km: number; path: Path; go: number; arr: number; fin: number; late: boolean; spill: number; halt?: Halt[]; /** 다 못 치워 밤새 쉬는 동안 */ pause?: { h0: number; h1: number } };
export type Clock = { now: number; rise: number; set: number };
/** 배가 가는 길의 f(0~1) 자리에서 h시간 멈춘 일. open이면 아직 다시 출발하지 않았다 */
export type Halt = { f: number; h: number; open?: boolean };
/** 현장이 완료 보고로 보낸 차단막별 남은 넓이(㎡) */
export type Left = Partial<Record<Key, number>>;
/** 치운 정도를 무엇으로 알았는지. photo 사진을 AI가 읽음, time 작업한 시간으로 계산, hand 사람이 고침 */
export type How = 'photo' | 'time' | 'hand';
export type Plan = { ord: (Key | SpotKey)[]; key: string; km: number; stops: Stop[]; spots: Spots; late: Key[]; spill: number; end: number; /** 돌아오기 시작하는 때 */ back: number; /** 실제 출동의 시계 */ clock: Clock | null; /** GPS로 따라가는 실제 출동인지, 그동안 멈춘 일 */ gps?: boolean; halts?: Partial<Record<Key | SpotKey, Halt[]>>; /** 완료 보고를 받은 때(출동 후 시간) */ fins?: Partial<Record<Key | SpotKey, number>> };
/** 출동 현황. 뜻은 sim.js의 trip() */
export type Trip = { ph: 'move' | 'halt' | 'work' | 'report' | 'rest' | 'back' | 'home'; to: string | null; at: string | null; km: number; eta: number; rows: { k: Key | SpotKey; plan: number; arr: number; slip: number; spill: number; top: number; /** 완료 보고로 받은 치운 정도(%) */ rate: number | null; ph: 'wait' | 'go' | 'work' | 'done' }[]; halt: { h: number; on: boolean } | null; /** 끝날 때가 지났는데 완료 보고가 오지 않은 시간 */ wait: number; hours: number; day: number; night: boolean; top: number; /** 작업한 시간으로 계산한 치운 정도(%) */ pct: number };
/** 지도가 가까이 볼 곳. ship은 수거선, usv는 무인선 */
export type Focus = Key | 'dam' | 'ship' | 'usv' | null;
export type Action = { type: 'show'; target: Focus } | { type: 'approval' };
/** basic: LLM 없이 만든 기본 답변인지 */
export type Reply = { kind: 'change' | 'answer' | 'unknown'; next: Situation; text: string; action?: Action; basic: boolean; /** 지금 실제 상황으로 돌아가라는 말인지 */ reset?: boolean };
/** 수문 운영 정보. storage 저수량(백만㎥), at 관측 시각(ISO). source: 새 자료를 받지 못해 전에 받은 값이면 '지난 값' */
/** 댐 상태. inflow는 24시간 평균 유입, outflow는 최근 한 시간 방류(㎥/초) */
export type DamInfo = { name: string; level: number; storageRate: number; storage: number; inflow: number; outflow: number; rain: number; at: string; source: '실측' | '지난 값' };
export type Sky = 'clear' | 'cloud' | 'overcast' | 'fog' | 'rain' | 'sleet' | 'snow' | 'storm';
/** 대청댐 지금 날씨. rain mm/시간, snow cm/시간, cloud %, wind·gust m/초 */
export type Weather = { temp: number; humidity: number; rain: number; snow: number; cloud: number; wind: number; gust: number; sky: Sky; at: string; source: '기상청' | 'Open-Meteo' };
/** 조류경보 지점에서 잰 값. 오래된 것부터 8번. at 잰 날, cells 남조류(세포/mL), chl 클로로필-a(mg/㎥), temp 물 온도 */
export type Algae = { name: string; list: { at: string; cells: number; chl: number | null; temp: number }[] };
/** 달마다 재는 수질. tp 총인(mg/L) */
export type Water = { name: string; at: string; tp: number; chl: number | null };
/** 상류 용담댐. day 오늘 하루 평균 방류, outflow 최근 한 시간 방류 */
export type Upper = { name: string; storageRate: number; outflow: number; day: number; at: string };
/** 상류 하천의 최근 24시간. level 수위(m), flow 유량(㎥/초) */
export type River = { name: string; list: { at: string; level: number; flow: number }[] };
/** 서버가 모아 준 지금 자료. river 상류 하천, algae 조류, water 수질, up 상류 댐. days 최근 45일 수문(q 유입, out 방류), extra 아직 끝나지 않은 해, fc 7일 예보, temps 최근 7일 평균 기온, debris [연도, 톤, 백만원] */
export type Now = { dam: DamInfo; weather: Weather | null; days: { d: string; q: number; out: number; rain: number }[]; extra: Record<number, { over: number; n: number }>; fc: { d: string; rain: number; temp: number; sky: Sky }[]; temps: number[]; debris: [number, number, number][]; debrisLive: boolean; algae: Algae[]; water: Water[]; up: Upper | null; river: River | null };
/** 사진이나 완료 보고로 알게 된 차단막 넓이. photo: 사진으로 추정한 뒤 사람이 확인한 값, time: 작업한 시간으로 계산한 값 */
export type Measured = Partial<Record<Key, { a: number; at: string; by: string; photo?: boolean; time?: boolean }>>;
/** 사진에서 네 귀퉁이를 맞춘 구역. w·l 실제 가로와 세로(m, 적은 글 그대로) */
export type Frame = { corners: [number, number][]; w: string; l: string };
/** AI가 사진을 보고 칸마다 답한 비율(%) */
export type Seen = { cells: Record<string, number>; view: '보임' | '안 보임' };
/** 지도에서 움직이는 출동 하나. live가 있으면 승인한 출동(base 승인한 길, left 완료 보고, sit 승인할 때 상황, by 승인한 사람), 없으면 승인 전 미리보기.
 *  fast: 빠르게 돌려 보는지. 아니면 실제 시각에 맞춰 움직인다. from, mark: 빠르게 볼 때 mark(ISO)에 화면 시간이 from초였다 */
export type Run = { plan: Plan; at: string; fast: boolean; from?: number; mark?: string; live?: { base: Plan; left: Left; how: Partial<Record<Key, How>>; sit: Situation; by: string } };
/** 지도에 그릴 하늘. rain·snow·cloud·fog 0~1, alt·az 해의 높이와 방향(도), wind m/초 */
export type SkyView = { rain: number; snow: number; cloud: number; fog: number; alt: number; az: number; wind: number };
/** 출동하면서 차단막 한 곳에 생긴 일. before/after 출동 전후 넓이, out 넘친 넓이, ph skip은 이번에 가지 않은 곳, rate 완료 보고로 받은 치운 정도(%) */
export type BarResult = { k: Key; lim: number; before: number; left: string; level: number; after: number; out: number; ph: 'done' | 'work' | 'wait' | 'over' | 'skip'; rate?: number; how?: How };
/** 출동기록 한 건. spots 들르기로 한 물 위 지점, at 승인한 시각(ISO), hours 계산된 걸린 시간, halt 수거선이 멈춘 시간, checked 완료 보고를 받았는지, early 다 돌기 전에 담당자가 마쳤는지, summary 보고서 요약, ai 요약을 LLM이 썼는지, assumed 가정해 본 상황에서 한 출동인지(없으면 예전 기록이라 가정으로 본다) */
export type Dispatch = { at: string; by: string; route: string; km: number; best: string; first: Key; result: '완료' | '중단'; early?: boolean; note?: string; got: number; battery: number; hours: number; halt?: number; checked?: boolean; bars: BarResult[]; spots?: { k: SpotKey; done: boolean }[]; summary: string; ai?: boolean; assumed?: boolean };
/** 무인선 점검 한 번. bad 이상이 있던 곳 */
export type Check = { at: string; by: string; bad: string[]; memo: string };
/** 수리할 곳. doneAt이 없으면 아직 고치지 않은 것 */
export type Repair = { id: string; at: string; by: string; part: string; memo: string; doneAt?: string; doneBy?: string; work?: string };
export type Care = { checks: Check[]; repairs: Repair[] };
/** 사람이 직접 쓰는 장비. total 가진 수, bad 고장·수리 중, need 최소 필요한 수, sample 담당자가 아직 확인하지 않은 처음 값인지 */
export type Gear = { id: string; group: string; name: string; unit: string; total: number; bad: number; need: number; memo: string; at?: string; by?: string; sample?: boolean };
/** 다음 담당자에게 남긴 특이사항. readAt이 없으면 아직 확인 전 */
export type Note = { id: string; at: string; by: string; text: string; urgent: boolean; readAt?: string; readBy?: string };
/** 여러 기기가 함께 쓰는 기록. 저장하는 모양이고, 규칙은 lib/records.js에 있다. gear가 null이면 아직 한 번도 고치지 않은 처음 목록 */
export type SavedRun = { at: string; by: string; ord: (Key | SpotKey)[]; spots: Spots; sit: Situation; clock: Clock | null; fast: boolean; from: number; mark: string; halts: Partial<Record<Key | SpotKey, Halt[]>>; fins: Partial<Record<Key | SpotKey, number>>; left: Left; how: Partial<Record<Key, How>> };
export type State = { measured: Measured; run: SavedRun | null; dispatches: Dispatch[]; checks: Check[]; repairs: Repair[]; gear: Gear[] | null; notes: Note[] };
/** 기록을 바꾸는 일 하나. 같은 id는 한 번만 적용된다 */
export type Op = { id: string; type: string; at: string; by: string; [more: string]: unknown };
export type News = { kind: 'start' | 'report' | 'halt' | 'resume' | 'end'; text: string; k?: Key | SpotKey };
/** 담당자는 모두 할 수 있고, 현장 작업자는 승인과 중단을 할 수 없다 */
export type Role = 'staff' | 'field';
export type User = { name: string; role: Role };
