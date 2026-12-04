import type { ReactNode } from 'react';
import type { TimeOfDay } from '../domain/timeOfDay';
import { useI18n } from '../i18n/I18nProvider';
import './scene.css';

function Cloud({ x, y, s = 1, drift = 22 }: { x: number; y: number; s?: number; drift?: number }) {
  // Lớp <g> ngoài trôi bằng CSS (animation transform); vị trí đặt ở <g> trong,
  // vì transform của keyframes sẽ đè transform của chính phần tử.
  return (
    <g className="sky__cloud" style={{ animationDuration: `${drift}s`, animationDelay: `-${(drift * 0.4).toFixed(1)}s` }}>
      <g transform={`translate(${x} ${y}) scale(${s})`} fill="#FFFFFF" opacity={0.9}>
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

function SkyDecor({ time }: { time: TimeOfDay }) {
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
          {STARS.map(([x, y], i) => (
            <circle
              key={`${x}-${y}`} className="sky__star" cx={x} cy={y} r={2.2} fill="#FFFDE8"
              style={{ animationDelay: `-${((i * 0.7) % 2.6).toFixed(1)}s`, animationDuration: `${2.2 + (i % 3) * 0.6}s` }}
            />
          ))}
        </>
      )}
    </svg>
  );
}

export function SkyBackground({ time, children }: { time: TimeOfDay; children?: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className={`sky sky--${time}`} data-testid="sky" data-time={time} aria-label={t.sky[time]}>
      <SkyDecor time={time} />
      <div className="sky__content">{children}</div>
    </div>
  );
}
