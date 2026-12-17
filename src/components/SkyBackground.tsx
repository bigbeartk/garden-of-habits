import type { ReactNode } from 'react';
import type { TimeOfDay } from '../domain/timeOfDay';
import type { WeatherKind } from '../domain/weather';
import { useI18n } from '../i18n/I18nProvider';
import './scene.css';

function Cloud({ x, y, s = 1, drift = 22, fill = '#FFFFFF' }: { x: number; y: number; s?: number; drift?: number; fill?: string }) {
  // Lớp <g> ngoài trôi bằng CSS (animation transform); vị trí đặt ở <g> trong,
  // vì transform của keyframes sẽ đè transform của chính phần tử.
  return (
    <g className="sky__cloud" style={{ animationDuration: `${drift}s`, animationDelay: `-${(drift * 0.4).toFixed(1)}s` }}>
      <g transform={`translate(${x} ${y}) scale(${s})`} fill={fill} opacity={0.9}>
        <circle cx={0} cy={0} r={12} />
        <circle cx={14} cy={-6} r={15} />
        <circle cx={30} cy={0} r={12} />
        <rect x={0} y={0} width={30} height={12} />
      </g>
    </g>
  );
}

function Sun({ cx, cy, r, fill, opacity }: { cx: number; cy: number; r: number; fill: string; opacity?: number }) {
  return (
    <g>
      <circle className="sky__sun-halo" cx={cx} cy={cy} r={r * 1.45} fill={fill} />
      <circle cx={cx} cy={cy} r={r} fill={fill} opacity={opacity} />
    </g>
  );
}

const STARS: [number, number][] = [[40, 40], [90, 90], [150, 30], [220, 80], [60, 150], [260, 140], [350, 120]];

/** Chỗ mặt trời / trăng của từng buổi: trời nhiều mây thì một đám mây che một phần. */
const BODY_AT: Record<TimeOfDay, [number, number]> = { morning: [62, 80], noon: [196, 52], afternoon: [318, 165], evening: [296, 68] };

/** [x, y] các hạt mưa trong một ô cao 300. Ô thứ hai nằm trên, lệch phải 90: trượt (-90, 300) là trùng khít, lặp liền mạch. */
const DROPS: [number, number][] = Array.from({ length: 44 }, (_, i) => [(i * 73 + 11) % 480, (i * 127 + 29) % 300]);

function Overcast({ time }: { time: TimeOfDay }) {
  const [x, y] = BODY_AT[time];
  const fill = time === 'evening' ? '#B9B3D6' : '#FFFFFF';
  return (
    <g data-part="clouds">
      <Cloud x={x - 6} y={y + 8} s={1.3} drift={26} fill={fill} />
      <Cloud x={130} y={104} s={0.8} drift={19} fill={fill} />
      <Cloud x={340} y={38} s={0.9} drift={23} fill={fill} />
    </g>
  );
}

function Rain({ time }: { time: TimeOfDay }) {
  const fill = time === 'evening' ? '#77739B' : '#AEBBCB';
  return (
    <>
      <g data-part="rain" stroke={time === 'evening' ? '#D8E6FF' : '#6F93BD'} strokeWidth={2} strokeLinecap="round" opacity={0.6}>
        <g className="sky__rain">
          {[[0, 0], [90, -300]].map(([dx, dy]) => DROPS.map(([x, y]) => <path key={`${x}-${y}-${dy}`} d={`M${x + dx} ${y + dy}l-3 10`} />))}
        </g>
      </g>
      <Cloud x={14} y={34} s={1.7} drift={28} fill={fill} />
      <Cloud x={160} y={20} s={1.5} drift={22} fill={fill} />
      <Cloud x={296} y={44} s={1.8} drift={25} fill={fill} />
    </>
  );
}

function SkyDecor({ time, weather }: { time: TimeOfDay; weather: WeatherKind | null }) {
  if (weather === 'rain') {
    return (
      <svg className="sky__decor" viewBox="0 0 390 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <Rain time={time} />
      </svg>
    );
  }
  const stars = weather === 'cloudy' ? STARS.filter((_, i) => i % 2 === 0) : STARS;
  return (
    <svg className="sky__decor" viewBox="0 0 390 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {time === 'morning' && (
        <>
          <Sun cx={60} cy={70} r={30} fill="#FFE58A" />
          <Cloud x={250} y={60} drift={24} />
          <Cloud x={300} y={120} s={0.7} drift={17} />
        </>
      )}
      {time === 'noon' && (
        <>
          <Sun cx={195} cy={40} r={36} fill="#FFF3A0" />
          <Cloud x={40} y={90} s={0.9} drift={21} />
          <Cloud x={290} y={70} drift={27} />
        </>
      )}
      {time === 'afternoon' && (
        <>
          <Sun cx={320} cy={150} r={40} fill="#FFB38A" opacity={0.9} />
          <Cloud x={50} y={60} s={0.8} drift={23} />
        </>
      )}
      {time === 'evening' && (
        <>
          <g className="sky__moon">
            <circle cx={310} cy={60} r={26} fill="#FFF6D5" />
            <circle cx={322} cy={52} r={22} fill="#6E679F" />
          </g>
          {stars.map(([x, y], i) => (
            <circle
              key={`${x}-${y}`} className="sky__star" cx={x} cy={y} r={2.2} fill="#FFFDE8"
              style={{ animationDelay: `-${((i * 0.7) % 2.6).toFixed(1)}s`, animationDuration: `${2.2 + (i % 3) * 0.6}s` }}
            />
          ))}
        </>
      )}
      {weather === 'cloudy' && <Overcast time={time} />}
    </svg>
  );
}

export function SkyBackground({ time, weather = null, children }: { time: TimeOfDay; weather?: WeatherKind | null; children?: ReactNode }) {
  const { t } = useI18n();
  return (
    <div
      className={`sky sky--${time}${weather ? ` sky--${weather}` : ''}`}
      data-testid="sky" data-time={time} data-weather={weather ?? undefined} aria-label={t.sky[time]}
    >
      <SkyDecor time={time} weather={weather} />
      <div className="sky__content">{children}</div>
    </div>
  );
}
