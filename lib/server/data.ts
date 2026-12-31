// 공공데이터를 부르는 유일한 파일. 키는 여기서만 쓰고, 오류에도 주소나 키를 남기지 않는다.
// 수문 운영 정보, 우량수위 관측소, 부유물 수거현황(한국수자원공사), 날씨(기상청, 안 되면 Open-Meteo), 조류경보와 수질 DB(국립환경과학원), 원수 수질(대전 상수도)
import 'server-only';
import { YEARS, DEBRIS } from '../history';
import { over, saved, ymd } from '../trend';
import type { Algae, Now, River, Sky, Water, Weather } from '../types';

const MIN = 60_000, num = (v: unknown) => Number(String(v ?? '').replace(/,/g, '').trim() || NaN), round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
const keys = () => [process.env.DATA_GO_KR_KEY, process.env.DATA_GO_KR_KEY2].map(k => k?.trim()).filter(Boolean) as string[], code = () => process.env.DAM_CODE?.trim() || '3008110';

type Entry = { at: number; tried: number; v: unknown; job?: Promise<unknown> };
const box = ((globalThis as { damCache?: Map<string, Entry> }).damCache ??= new Map());
/** ms 동안은 받아 둔 값을 쓴다. 실패하면 마지막 값을, 그것도 없으면 null을 준다. 실패한 곳은 1분 뒤에 다시 부른다 */
async function once<T>(name: string, ms: number, get: () => Promise<T>): Promise<T | null> {
  const e: Entry = box.get(name) ?? { at: 0, tried: 0, v: null }, t = Date.now();
  box.set(name, e);
  if (t - e.at < ms || (t - e.tried < Math.min(ms, MIN) && !e.job)) return e.v as T | null;
  e.job ??= get().then(v => { e.v = v; e.at = Date.now(); }, err => { console.warn(`[자료] ${name}을(를) 받지 못함: ${err instanceof Error && /^\S{1,40}$/.test(err.message) ? err.message : '연결 오류'}`); }).finally(() => { e.tried = Date.now(); e.job = undefined; });
  await e.job;
  return e.v as T | null;
}
async function json(url: string) { const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12_000) }); if (!r.ok) throw new Error(`HTTP_${r.status}`); return r.json(); }

/** 공공데이터포털을 부른다. 활용신청한 계정이 달라 키가 둘일 수 있어서, 거절되면 다른 키로 부르고 통한 키를 자료마다 기억한다 */
const works = new Map<string, number>();
async function open(name: string, url: string) {
  const l = keys(), n = works.get(name) ?? 0;
  if (!l.length) throw new Error('키_없음');
  for (let i = 0; ; i++) {
    const at = (n + i) % l.length;
    try { const j = await json(`${url}&serviceKey=${encodeURIComponent(decodeURIComponent(l[at]))}`); works.set(name, at); return j; }
    catch (e) { if (i + 1 >= l.length || !(e instanceof Error && /^HTTP_40[13]$/.test(e.message))) throw e; }
  }
}

type Row = Record<string, unknown>;
async function sluice(kind: 'hourlist' | 'delist', from: string, to: string, rows: number, dam = code()): Promise<Row[]> {
  const j = await open('수문', `https://apis.data.go.kr/B500001/dam/sluicePresentCondition/${kind}?pageNo=1&numOfRows=${rows}&damcode=${dam}&stdt=${from}&eddt=${to}&_type=json`);
  const list = ([] as Row[]).concat(j?.response?.body?.items?.item ?? []);
  if (!list.length) throw new Error('빈_자료');
  return list;
}
/** 시간별 자료의 '12-30 21시'를 시각으로 */
function hourAt(r: Row | undefined, today: string) {
  const m = String(r?.obsrdt).match(/(\d\d)-(\d\d)\s*(\d\d)시/);
  if (!m) throw new Error('모양이_다름');
  return new Date(+new Date(`${+m[1] > +today.slice(5, 7) ? +today.slice(0, 4) - 1 : today.slice(0, 4)}-${m[1]}-${m[2]}T00:00:00+09:00`) + +m[3] * 36e5).toISOString(); // 24시로 오는 때도 있다
}
/** 가장 최근 수위와 방류, 24시간 평균 유입. 1시간마다 새 값이 나온다. 시간별 유입은 1cm 단위 수위로 거꾸로 계산한 값이라 0과 100 사이를 오가서 평균을 쓴다 */
const hourly = () => once('수문(시간)', 5 * MIN, async () => {
  const today = ymd(new Date()), list = await sluice('hourlist', ymd(new Date(Date.now() - 2 * 864e5)), today, 80);
  const good = list.filter(r => Number.isFinite(num(r.lowlevel)) && num(r.lowlevel) > 0), r = good.at(-1);
  const last = good.slice(-24).map(x => num(x.inflowqy)).filter(Number.isFinite), inflow = round(last.reduce((s, v) => s + v, 0) / last.length);
  if (!r || !last.length) throw new Error('모양이_다름');
  return { level: num(r.lowlevel), storageRate: num(r.rsvwtrt), storage: round(num(r.rsvwtqy)), inflow, outflow: round(num(r.totdcwtrqy)), rain: num(r.rf) || 0, at: hourAt(r, today) };
});
/** 묶어 둔 자료 다음 해부터 오늘까지의 일별 자료 */
const daily = () => once('수문(일)', 30 * MIN, async () => {
  const from = Math.max(...Object.keys(YEARS).map(Number)) + 1, to = ymd(new Date()), ys = Array.from({ length: +to.slice(0, 4) - from + 1 }, (_, i) => from + i);
  const list = (await Promise.all(ys.map(y => sluice('delist', `${y}-01-01`, y === +to.slice(0, 4) ? to : `${y}-12-31`, 400).catch(e => { if (y === ys.at(-1) && ys.length > 1) return []; throw e; })))).flat(); // 1월 1일 새벽에는 새해 자료가 아직 없다
  const days = list.map(r => ({ d: String(r.obsryymtde), q: round(num(r.inflowqy)), out: round(num(r.totdcwtrqy)), rain: round(num(r.prcptqy)) || 0 })).filter(r => /^\d{4}-\d\d-\d\d$/.test(r.d) && Number.isFinite(r.q)).sort((a, b) => a.d.localeCompare(b.d));
  const extra: Now['extra'] = {};
  for (const r of days) { const x = (extra[+r.d.slice(0, 4)] ??= { over: 0, n: 0 }); x.over = round(x.over + over(r.q)); x.n++; }
  return { days: days.slice(-45), extra };
});
/** 다목적댐 부유물 수거현황에서 대청댐만. 한 해에 한 번 바뀐다 */
const debris = () => once('부유물 수거현황', 12 * 60 * MIN, async () => {
  const j = await open('부유물', 'https://api.odcloud.kr/api/15038199/v1/uddi:012d205c-dff6-4008-a69f-938ba3e0512c?page=1&perPage=500');
  const list = (j.data as Row[]).filter(r => String(r['댐명']).startsWith('대청')).map(r => [num(r['년도']), num(r['발생량(톤)']), num(r['수거처리비(백만원)'])] as [number, number, number]).filter(r => r.every(Number.isFinite)).sort((a, b) => a[0] - b[0]);
  if (list.length < DEBRIS.length) throw new Error('자료_모자람');
  return list;
});

/** 날씨 번호(WMO)를 화면에서 쓰는 이름으로 */
const skyOf = (c: number, cloud: number): Sky => (c >= 95 ? 'storm' : c === 66 || c === 67 || c === 56 || c === 57 ? 'sleet' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'snow' : c >= 51 ? 'rain' : c === 45 || c === 48 ? 'fog' : c === 3 || cloud >= 85 ? 'overcast' : c === 2 || cloud >= 45 ? 'cloud' : 'clear');
type Daily = { time: string[]; precipitation_sum: number[]; snowfall_sum: number[]; temperature_2m_mean: number[]; weather_code: number[] };
type Place = { current: Record<string, number> & { time: string }; daily: Daily };
/** 첫 곳은 대청댐, 나머지는 댐으로 물이 모이는 옥천·영동·무주·보은·금산. 비 예보는 이 다섯 곳의 평균을 쓴다 */
const meteo = () => once('Open-Meteo', 5 * MIN, async () => {
  const all = await json('https://api.open-meteo.com/v1/forecast?latitude=36.4775,36.30,36.17,36.00,36.49,36.10&longitude=127.4807,127.57,127.78,127.66,127.73,127.49&current=temperature_2m,relative_humidity_2m,precipitation,snowfall,weather_code,cloud_cover,wind_speed_10m,wind_gusts_10m&daily=precipitation_sum,snowfall_sum,temperature_2m_mean,weather_code&past_days=7&forecast_days=8&timezone=Asia%2FSeoul&wind_speed_unit=ms') as Place[];
  const { current: c, daily: d } = all[0], hour = 3600 / (c.interval || 900), up = all.slice(1), today = ymd(new Date());
  const weather: Weather = { temp: round(c.temperature_2m), humidity: c.relative_humidity_2m, rain: round(c.precipitation * hour), snow: round(c.snowfall * hour), cloud: c.cloud_cover, wind: round(c.wind_speed_10m), gust: round(c.wind_gusts_10m), sky: skyOf(c.weather_code, c.cloud_cover), at: new Date(`${c.time}:00+09:00`).toISOString(), source: 'Open-Meteo' };
  const days = d.time.map((t, i) => ({ d: t, rain: round(up.reduce((s, p) => s + (p.daily.precipitation_sum[i] ?? 0), 0) / up.length), temp: round(d.temperature_2m_mean[i]), sky: skyOf(d.weather_code[i], 0) }));
  return { weather, fc: days.filter(x => x.d > today).slice(0, 7), temps: days.filter(x => x.d <= today).slice(-7).map(x => x.temp) };
});
/** 기상청 초단기실황. 대청댐이 있는 격자(69, 103). 활용신청이 되어 있어야 답이 온다 */
const kma = () => once('기상청', 10 * MIN, async () => {
  const t = new Date(Date.now() + 9 * 36e5 - 45 * MIN).toISOString(), date = t.slice(0, 10), hour = t.slice(11, 13); // 매시 40분쯤 새 값이 나온다
  const j = await open('기상청', `https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getUltraSrtNcst?numOfRows=20&pageNo=1&dataType=JSON&base_date=${date.replace(/-/g, '')}&base_time=${hour}00&nx=69&ny=103`);
  const v = Object.fromEntries(([] as Row[]).concat(j?.response?.body?.items?.item ?? []).map(r => [String(r.category), num(r.obsrValue)]));
  if (!Number.isFinite(v.T1H) || v.T1H < -50) throw new Error('빈_자료');
  return { temp: v.T1H, humidity: v.REH, rain: Math.max(0, v.RN1 || 0), wind: v.WSD, kind: v.PTY || 0, at: new Date(`${date}T${hour}:00:00+09:00`).toISOString() };
});

/** 상류 용담댐. 하루 평균 방류를 내일 유입 예측에 넣는다 */
const upper = () => once('용담댐', 10 * MIN, async () => {
  const today = ymd(new Date()), [h, d] = await Promise.all([sluice('hourlist', ymd(new Date(Date.now() - 864e5)), today, 60, '3001110'), sluice('delist', ymd(new Date(Date.now() - 4 * 864e5)), today, 10, '3001110')]);
  const r = h.filter(x => num(x.lowlevel) > 0).at(-1), day = d.sort((a, b) => String(a.obsryymtde).localeCompare(String(b.obsryymtde))).map(x => num(x.totdcwtrqy)).filter(Number.isFinite).at(-1);
  if (!r || day === undefined) throw new Error('모양이_다름');
  return { name: '용담댐', storageRate: round(num(r.rsvwtrt)), outflow: round(num(r.totdcwtrqy)), day: round(day), at: hourAt(r, today) };
});
/** 상류 금강 본류의 이원대교. 1시간마다 새 값이 나온다. 가끔 유량이 0으로 잘못 와서 거른다.
 *  보청천 산계리(3007670)는 2026년 12월 6일 비 뒤로 수위가 1m쯤 높게 멈춰 있어 쓰지 않는다 */
const river = () => once('이원대교', 20 * MIN, async (): Promise<River> => {
  const j = await open('우량수위', `https://apis.data.go.kr/B500001/dam/excllncobsrvt/hourwal/hourwallist?pageNo=1&numOfRows=60&sdate=${ymd(new Date(Date.now() - 864e5))}&stime=00&edate=${ymd(new Date())}&etime=23&damcode=3008110&wal=3006680&_type=json`);
  const list = ([] as Row[]).concat(j?.response?.body?.items?.item ?? []).map(r => { const m = String(r.obsrdt).match(/^(\d{4}-\d\d-\d\d) (\d\d)/); return { t: m ? +new Date(`${m[1]}T00:00:00+09:00`) + +m[2] * 36e5 : NaN, level: num(r.hourwal), flow: round(num(r.flux)) }; })
    .filter(r => Number.isFinite(r.t) && Number.isFinite(r.level) && r.flow > 0 && r.flow < 15_000).sort((a, b) => a.t - b.t).slice(-24);
  if (!list.length) throw new Error('빈_자료');
  return { name: '이원대교', list: list.map(({ t, level, flow }) => ({ at: new Date(t).toISOString(), level, flow })) };
});
const NIER = 'https://apis.data.go.kr/1480523', years = () => { const y = +ymd(new Date()).slice(0, 4); return `${y - 1},${y}`; }, day = (v: unknown) => String(v ?? '').trim().replace(/\./g, '-'), or = (v: number) => (Number.isFinite(v) ? v : null);
/** 조류경보 세 지점에서 한 주에 한 번쯤 잰 값. 잰 뒤 한두 주 지나 올라온다 */
const algae = () => once('조류경보', 6 * 60 * MIN, async (): Promise<Algae[]> => {
  const j = await open('국립환경과학원', `${NIER}/nieragainstalgae/algaePreMeasure?pageNo=1&numOfRows=1000&resultType=json&ptNoList=3008G40,3008G50,3008G30&wmyrList=${years()}`), l = ([] as Row[]).concat(j?.algaePreMeasure?.item ?? []);
  const out = [['추동', '3008G40'], ['문의', '3008G50'], ['회남', '3008G30']].map(([name, c]) => ({ name, list: l.filter(r => r.SWMN_CODE === c).map(r => ({ at: day(r.CHCK_DE), cells: num(r.IEM_BGALAGE_CELL_CO), chl: or(num(r.IEM_CHLA)), temp: num(r.IEM_WTRTP) })).filter(r => /^\d{4}-\d\d-\d\d$/.test(r.at) && Number.isFinite(r.cells) && Number.isFinite(r.temp)).sort((a, b) => a.at.localeCompare(b.at)).slice(-8) })).filter(s => s.list.length);
  if (!out.length) throw new Error('빈_자료');
  return out;
});
/** 달마다 재는 총인과 클로로필. 상류부터 댐 쪽으로. 추동은 대전 상수도가 잰 값이 더 새것이면 그것을 쓴다 */
const water = () => once('수질', 12 * 60 * MIN, async (): Promise<Water[]> => {
  const j = await open('국립환경과학원', `${NIER}/WaterQualityService/getWaterMeasuringList?pageNo=1&numOfRows=1000&resultType=json&ptNoList=3008B10,3008B20,3008B30,3008B40,3008B50&wmyrList=${years()}`), l = ([] as Row[]).concat(j?.getWaterMeasuringList?.item ?? []);
  const out = [['장계교', '3008B10'], ['대정리', '3008B20'], ['회남교', '3008B30'], ['추동', '3008B40'], ['문의', '3008B50']].flatMap(([name, c]) => {
    const r = l.filter(x => x.PT_NO === c && num(x.ITEM_TP) > 0).sort((a, b) => day(a.WMCYMD).localeCompare(day(b.WMCYMD)) || num(b.WMDEP) - num(a.WMDEP)).at(-1); // 가장 최근에, 가장 얕은 곳에서 잰 값
    return r ? [{ name, at: day(r.WMCYMD), tp: num(r.ITEM_TP), chl: or(num(r.ITEM_CLOA)) }] : [];
  });
  if (!out.length) throw new Error('빈_자료');
  const dj = await daejeon().catch(() => null), i = out.findIndex(w => w.name === '추동');
  if (dj && i >= 0 && dj.at > out[i].at) out[i] = dj;
  return out;
});
/** 대전 상수도 원수 검사 가운데 추동취수탑 앞. 달마다 새 묶음이 올라와서 목록에서 가장 새것을 찾는다 */
async function daejeon(): Promise<Water | null> {
  const doc = await json('https://infuser.odcloud.kr/oas/docs?namespace=15081663/v1') as { paths: Record<string, { get: { summary: string } }> };
  const last = Object.entries(doc.paths).map(([p, v]) => [p, v.get.summary.match(/(\d{8})\s*$/)?.[1] ?? '']).sort((a, b) => a[1].localeCompare(b[1])).at(-1)?.[0];
  if (!last || !/^\/15081663\/v1\/uddi:[\w-]+$/.test(last)) return null;
  const r = ((await open('대전 원수', `https://api.odcloud.kr/api${last}?page=1&perPage=50`)).data as Row[]).find(x => String(x['정수장명']).startsWith('추동'));
  return r && num(r['총인']) > 0 ? { name: '추동', at: day(r['채수일자']), tp: num(r['총인']), chl: or(num(r['클로로필(a)'])) } : null;
}
/** 천천히 바뀌는 자료는 6초까지만 기다린다. 늦으면 이번에는 저장해 둔 값을 쓰고, 다음에 부를 때 새 값을 준다 */
const soon = <T,>(p: Promise<T | null>) => Promise.race([p, new Promise<null>(r => setTimeout(r, 6000, null))]);

/** 화면과 챗봇이 함께 쓰는 지금 자료. 받지 못한 것은 저장해 둔 값으로 채우고 출처를 그대로 적는다 */
export async function getNow(): Promise<Now> {
  const [h, d, b, m, k, u, a, q, r] = await Promise.all([hourly(), daily(), debris(), meteo(), kma(), soon(upper()), soon(algae()), soon(water()), soon(river())]), old = saved() as Now;
  let weather = m?.weather ?? null;
  if (k) {
    const sky: Sky = [1, 4, 5].includes(k.kind) ? 'rain' : [2, 6].includes(k.kind) ? 'sleet' : [3, 7].includes(k.kind) ? 'snow' : weather && !['rain', 'snow', 'sleet', 'storm'].includes(weather.sky) ? weather.sky : 'cloud';
    weather = { cloud: 50, gust: k.wind, ...weather, temp: k.temp, humidity: k.humidity, rain: k.rain, snow: sky === 'snow' ? Math.max(0.5, k.rain) : 0, wind: k.wind, sky, at: k.at, source: '기상청' };
  }
  const fresh = h && Date.now() - +new Date(h.at) < 4 * 36e5;
  return { dam: h ? { name: '대청댐', ...h, source: fresh ? '실측' : '지난 값' } : old.dam, weather, days: d?.days ?? old.days, extra: d?.extra ?? old.extra, fc: m?.fc ?? [], temps: m?.temps ?? [], debris: b ?? old.debris, debrisLive: !!b, algae: a ?? old.algae, water: q ?? old.water, up: u, river: r };
}
