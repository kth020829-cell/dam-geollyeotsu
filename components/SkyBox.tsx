'use client';
import { useState } from 'react';
import { skySetting } from '@/lib/api';
import { SKY } from '@/lib/scenario';
import { sunPos, sunTimes } from '@/lib/sim';
import type { Now, Situation, Sky, SkyView } from '@/lib/types';

const clock = (h: number) => `${Math.floor(h)}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}`;
const kst = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', ...o });
/** 관측 시각을 '18:00'이나, 오늘이 아니면 '12월 29일 18:00'처럼 */
export const seenAt = (iso: string, now = new Date()) => { const d = new Date(iso), day = (x: Date) => kst(x, { month: 'long', day: 'numeric' }), t = kst(d, { hour: '2-digit', minute: '2-digit', hour12: false }); return day(d) === day(now) ? t : `${day(d)} ${t}`; };

/** 지도에 그릴 하늘. 실제 상황이면 지금 날씨와 해의 자리, 가정이면 가정한 날씨의 낮(밤으로 가정하면 밤) */
export function skyView(sit: Situation, now: Now, time: Date): SkyView {
  const w = now.weather;
  if (!sit.live) return { rain: sit.rain ? 0.9 : 0, snow: 0, cloud: sit.rain ? 1 : 0.2, fog: 0, wind: sit.wind ? 14 : 2, alt: sit.night ? -14 : 38, az: sit.night ? 250 : 160 };
  const sun = sunPos(time), v = (mm: number, full: number) => (mm > 0 ? Math.min(1, 0.25 + mm / full) : 0);
  if (!w) return { rain: 0, snow: 0, cloud: 0.3, fog: 0, wind: 1, ...sun };
  const wet = w.sky === 'rain' || w.sky === 'storm' || w.sky === 'sleet', white = w.sky === 'snow' || w.sky === 'sleet';
  return { rain: wet ? Math.max(0.3, v(w.rain, 15)) : 0, snow: white ? Math.max(0.35, v(w.snow, 3)) : 0, cloud: w.sky === 'clear' ? Math.min(0.2, w.cloud / 100) : w.cloud / 100, fog: w.sky === 'fog' ? 1 : 0, wind: w.wind, ...sun };
}

function Icon({ sky, night }: { sky: Sky; night: boolean }) {
  const cloud = <path d="M9 25a6 6 0 0 1 .6-12A8 8 0 0 1 25 14.500a5.300 5.300 0 0 1 0 10.500Z" fill="#8fa9bd" />;
  const drop = (x: number) => <path key={x} d={`M${x} 27.500l-1.600 4`} stroke="#005596" strokeWidth="2" strokeLinecap="round" />, flake = (x: number) => <circle key={x} cx={x} cy="30" r="1.500" fill="#00b9ed" />;
  const orb = night ? <path d="M22 5a8 8 0 1 0 6 12A9 9 0 0 1 22 5Z" fill="#5a78b8" /> : <circle cx="23" cy="11" r="6" fill="#ff9933" />;
  return <svg viewBox="0 0 34 34" aria-hidden="true">{sky === 'clear' ? (night ? <path d="M20 5a12 12 0 1 0 9 18A13 13 0 0 1 20 5Z" fill="#5a78b8" /> : <circle cx="17" cy="17" r="9" fill="#ff9933" />) : <>{sky === 'cloud' && orb}{sky === 'fog' ? [12, 18, 24].map(y => <path key={y} d={`M6 ${y}h22`} stroke="#8fa9bd" strokeWidth="3" strokeLinecap="round" />) : cloud}{(sky === 'rain' || sky === 'storm') && [12, 18, 24].map(drop)}{sky === 'snow' && [11, 17, 23].map(flake)}{sky === 'sleet' && [drop(13), flake(21)]}{sky === 'storm' && <path d="M18 16l-4 7h4l-2 6 6-8h-4l2-5Z" fill="#ff9933" />}</>}</svg>;
}

type Props = { now: Now; time: Date; /** 자료를 받는 중인지, 마지막으로 받는 데 실패했는지 */ link: 'wait' | 'ok' | 'off'; onRefresh: () => void };
const Arrow = ({ up }: { up: boolean }) => <svg className="arrow" viewBox="0 0 24 24" aria-hidden="true"><path d={up ? 'M5 15l7-7 7 7' : 'M5 9l7 7 7-7'} fill="none" stroke="currentColor" strokeWidth="2.800" strokeLinecap="round" strokeLinejoin="round" /></svg>;
/** 지도 오른쪽 위에 띄우는 지금 시각과 대청댐 날씨. 접으면 시각과 기온만 한 줄로 남는다 */
export default function SkyBox({ now, time, link, onRefresh }: Props) {
  const w = now.weather, sun = sunTimes(time), night = sunPos(time).alt < -0.8, [full, setFull] = useState(skySetting.get), [touched, setTouched] = useState(false); // touched 접거나 편 뒤에는 새로 나온 단추로 초점을 옮긴다
  const fold = (on: boolean) => { setFull(on); setTouched(true); skySetting.set(on); }, hm = <time>{kst(time, { hour: '2-digit', minute: '2-digit', hour12: false })}</time>;
  const lost = link === 'off' && <small className="off">새 자료를 받지 못해 전에 받은 값을 보여줘요.</small>;
  if (!full) return <section className="sky shut" aria-label="대청댐 지금 날씨"><button type="button" autoFocus={touched} aria-expanded={false} aria-label={`날씨 펴기. ${w ? `${SKY[w.sky]}, ${w.temp}℃` : '날씨를 받지 못했어요'}`} onClick={() => fold(true)}>{hm}{w && <><Icon sky={w.sky} night={night} /><b>{w.temp}℃</b></>}<Arrow up={false} /></button>{lost}</section>;
  return (
    <section className="sky" aria-label="대청댐 지금 날씨">
      <p className="when">{hm}<span>{kst(time, { month: 'long', day: 'numeric', weekday: 'short' })}</span><button type="button" aria-label="자료 새로 받기" disabled={link === 'wait'} onClick={onRefresh}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.200-5.100M19 4v4.500h-4.500" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" /></svg></button></p>
      {w ? <>
        <p className="big"><Icon sky={w.sky} night={night} /><b>{w.temp}℃</b><span>{SKY[w.sky]}</span></p>
        <dl>{w.sky !== 'snow' && <div><dt>비</dt><dd>{w.rain > 0 ? `${w.rain}mm/시간` : '없음'}</dd></div>}{(w.sky === 'snow' || w.snow > 0) && <div><dt>눈</dt><dd>{w.snow}cm/시간</dd></div>}<div><dt>바람</dt><dd>{w.wind}m/초</dd></div><div><dt>습도</dt><dd>{w.humidity}%</dd></div><div><dt>해</dt><dd>{clock(sun.rise)}~{clock(sun.set)}</dd></div></dl>
      </> : <p className="none">{link === 'wait' ? '날씨를 받고 있어요' : '날씨를 받지 못했어요'}</p>}
      {lost}
      <p className="foot">{w && <small>대청댐 {seenAt(w.at, time)}, <span>{w.source}</span></small>}<button type="button" className="fold" autoFocus={touched} aria-expanded onClick={() => fold(false)}>접기<Arrow up /></button></p>
    </section>
  );
}
