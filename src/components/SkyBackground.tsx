import { useId, type ReactNode } from 'react';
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

type Wet = 'drizzle' | 'rain' | 'heavy' | 'thunder';
/** Độ dày và dáng hạt mưa; `drop` phải cùng hướng trượt (-90, 300). */
const WET: Record<Wet, { count: number; drop: string; width: number; seconds: number; opacity: number }> = {
  drizzle: { count: 30, drop: 'l-1.5 5', width: 1.5, seconds: 2.2, opacity: 0.55 },
  rain: { count: 44, drop: 'l-3 10', width: 2, seconds: 1.1, opacity: 0.6 },
  heavy: { count: 84, drop: 'l-5.1 17', width: 2.4, seconds: 0.7, opacity: 0.65 },
  thunder: { count: 64, drop: 'l-4.5 15', width: 2.2, seconds: 0.8, opacity: 0.6 },
};
/** [x, y] hạt thứ i trong một ô cao 300. Ô thứ hai nằm trên, lệch phải 90: trượt (-90, 300) là trùng khít, lặp liền mạch. */
// Dãy R2 (tỉ lệ vàng hai chiều) rải đều mà không thành hàng như phép nhân rồi chia dư.
const dropAt = (i: number): [number, number] => [Math.round(((i * 0.7549 + 0.1) % 1) * 480), Math.round(((i * 0.5698 + 0.3) % 1) * 300)];

function Drops({ time, kind }: { time: TimeOfDay; kind: Wet }) {
  const w = WET[kind];
  return (
    <g data-part="rain" stroke={time === 'evening' ? '#D8E6FF' : '#6F93BD'} strokeWidth={w.width} strokeLinecap="round" opacity={w.opacity}>
      <g className="sky__rain" style={{ animationDuration: `${w.seconds}s` }}>
        {[[0, 0], [90, -300]].map(([dx, dy]) => Array.from({ length: w.count }, (_, i) => {
          const [x, y] = dropAt(i);
          return <path key={`${i}-${dy}`} d={`M${x + dx} ${y + dy}${w.drop}`} />;
        }))}
      </g>
    </g>
  );
}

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

/** Tia sét nhỏ, mảnh, có một nhánh; hai tia thay nhau loé (xem `.sky__bolt`), bình thường ẩn. */
const BOLTS = ['M66 54 l-6 11 l7 3 l-9 13 l5 3 l-7 12 M67 68 l7 8 l-2 6', 'M334 62 l5 9 l-7 4 l7 11 l-5 3 l4 9 M332 75 l-7 7 l1 5'];

/** Mưa thật sự: mây xám kín đầu trời, không thấy mặt trời / trăng. Dông thì lâu lâu loé một tia sét kèm nháy sáng rất nhẹ. */
function Rain({ time, kind }: { time: TimeOfDay; kind: Exclude<Wet, 'drizzle'> }) {
  const dark = kind !== 'rain';
  const fill = time === 'evening' ? (dark ? '#5F5C82' : '#77739B') : dark ? '#8E9CB0' : '#AEBBCB';
  return (
    <>
      {kind === 'thunder' && <rect className="sky__flash" x={-200} y={0} width={800} height={300} fill="#FFFDE8" />}
      <Drops time={time} kind={kind} />
      {kind === 'thunder' && (
        <g data-part="bolts" fill="none" stroke={time === 'evening' ? '#FFF3B0' : '#FFF8D0'} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          {BOLTS.map((d, i) => <path key={d} className="sky__bolt" d={d} style={{ animationDelay: `${2 + i * 9}s` }} />)}
        </g>
      )}
      <Cloud x={14} y={34} s={1.7} drift={28} fill={fill} />
      <Cloud x={160} y={20} s={1.5} drift={22} fill={fill} />
      <Cloud x={296} y={44} s={1.8} drift={25} fill={fill} />
    </>
  );
}

const GUSTS = ['M18 98 H78 q10 0 10 -7 q0 -6 -6 -6 q-5 0 -5 4', 'M286 128 H352 q9 0 9 7 q0 5 -5 5 q-4 0 -4 -4', 'M30 176 H82 q8 0 8 -6 q0 -5 -5 -5'];
const LEAVES = [[70, 3.8, 0.9], [112, 4.4, 2.6], [160, 5.2, 1.7], [205, 4.6, 3.1]] as const;

/** Gió: vài nét gió mảnh, ngắn ở hai bên chậu và mấy chiếc lá nhỏ bay ngang. */
function Wind({ time }: { time: TimeOfDay }) {
  return (
    <g data-part="wind">
      <g fill="none" stroke={time === 'evening' ? '#E9E2FF' : '#FFFFFF'} strokeWidth={1.8} strokeLinecap="round" opacity={0.85}>
        {GUSTS.map((d, i) => <path key={d} className="sky__gust" d={d} pathLength={100} style={{ animationDelay: `-${i * 1.3}s` }} />)}
      </g>
      {LEAVES.map(([y, seconds, delay]) => (
        <g key={y} className="sky__leaf" style={{ animationDuration: `${seconds}s`, animationDelay: `-${delay}s` }}>
          <path transform={`translate(60 ${y}) rotate(-25) scale(0.6)`} d="M0 0 q8 -9 18 0 q-10 8 -18 0 Z" fill="#8CC56B" stroke="#5B8F45" strokeWidth={1.5} />
        </g>
      ))}
    </g>
  );
}

/** Sương: những cụm trắng mờ viền tan dần, trôi ngang; mặt trời / trăng phía sau nhạt đi. */
const MIST = [[40, 40, 230, 40, 0.6], [330, 85, 250, 46, 0.7], [90, 140, 270, 52, 0.8], [320, 195, 270, 56, 0.9], [130, 255, 320, 70, 1]] as const;

function Fog({ time }: { time: TimeOfDay }) {
  const id = `fog-${useId()}`;
  const fill = time === 'evening' ? '#CFC8E6' : '#FFFFFF';
  return (
    <g data-part="fog">
      <radialGradient id={id}>
        <stop offset="0" stopColor={fill} stopOpacity={0.95} />
        <stop offset="0.5" stopColor={fill} stopOpacity={0.6} />
        <stop offset="1" stopColor={fill} stopOpacity={0} />
      </radialGradient>
      <rect x={-200} y={0} width={800} height={300} fill={fill} opacity={0.25} />
      {MIST.map(([cx, cy, rx, ry, opacity], i) => (
        <g key={cy} className="sky__cloud" style={{ animationDuration: `${12 + i * 2}s`, animationDirection: i % 2 ? 'alternate-reverse' : 'alternate' }}>
          <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={`url(#${id})`} opacity={opacity} />
        </g>
      ))}
    </g>
  );
}

function SkyDecor({ time, weather }: { time: TimeOfDay; weather: WeatherKind | null }) {
  if (weather === 'rain' || weather === 'heavy' || weather === 'thunder') {
    return (
      <svg className="sky__decor" viewBox="0 0 390 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <Rain time={time} kind={weather} />
      </svg>
    );
  }
  const stars = weather === 'cloudy' || weather === 'drizzle' || weather === 'fog' ? STARS.filter((_, i) => i % 2 === 0) : STARS;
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
      {weather === 'drizzle' && <Drops time={time} kind="drizzle" />}
      {(weather === 'cloudy' || weather === 'drizzle') && <Overcast time={time} />}
      {weather === 'windy' && <Wind time={time} />}
      {weather === 'fog' && <Fog time={time} />}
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
