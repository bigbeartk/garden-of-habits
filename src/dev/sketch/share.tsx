import type { CSSProperties, ReactNode } from 'react';
import '@fontsource/baloo-2/600.css';
import '@fontsource/baloo-2/700.css';
import '@fontsource/quicksand/500.css';
import '@fontsource/quicksand/600.css';
import '@fontsource/quicksand/700.css';
import { PlantScene } from '../../components/PlantScene';
import { GrassBloomScene } from '../../components/backgrounds/GrassBloomScene';
import { PLANTS } from '../../content/plants/registry';
import { buildMonthGrid } from '../../domain/calendar';
import { vi } from '../../i18n/vi';

/*
 * Phác thảo ảnh chia sẻ tờ lịch (12/2026), dữ liệu giả tháng 11/2026. Chưa chọn bản nào.
 */

const STAGES = ['bloom', 'bloom', 'bud', 'bloom', 'sprout', 'bloom', 'bud'] as const;
const plantOf = (d: number) => PLANTS[(d * 5) % 9];
const stageOf = (d: number) => STAGES[d % STAGES.length];
const isRest = (d: number) => d === 8 || d === 22;
const isMissed = (d: number) => d === 13;
const isSpecial = (d: number) => d === 5 || d === 19;
const DAYS = Array.from({ length: 30 }, (_, i) => i + 1);
const BLOOMS = DAYS.filter((d) => !isRest(d) && !isMissed(d) && stageOf(d) === 'bloom');

function Plant({ d, stage = stageOf(d) }: { d: number; stage?: 'seed' | 'sprout' | 'bud' | 'bloom' }) {
  const p = plantOf(d);
  if (isMissed(d)) return <PlantScene plantId="" potId="terracotta" stage="seed" specialId={null} mood="sad" mode="wilted" />;
  if (isRest(d)) return <PlantScene plantId={p.id} potId={p.defaultPotId} stage="seed" specialId={null} mood="sleep" mode="sleeping" />;
  return <PlantScene plantId={p.id} potId={p.defaultPotId} stage={stage} specialId={isSpecial(d) ? 'glow' : null} mood="smile" />;
}

function Grid({ cell = 0.78, bg = '#FFF8F0', numbers = true, art = '76%' }: { cell?: number; bg?: string; numbers?: boolean; art?: string }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 3 }}>
      {numbers && vi.calendar.weekdaysShort.map((w) => <b key={w} style={{ textAlign: 'center', fontSize: 11 }}>{w}</b>)}
      {buildMonthGrid(2026, 10).map((c, i) => c.day ? (
        <div key={i} style={{ aspectRatio: String(cell), background: isRest(c.day) ? '#E3D9FF' : bg, borderRadius: 9, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' }}>
          {numbers && <span style={{ fontSize: 9, fontWeight: 700 }}>{c.day}</span>}
          <div style={{ width: art, aspectRatio: '5 / 6', flex: 'none' }}><Plant d={c.day} /></div>
        </div>
      ) : <span key={i} />)}
    </div>
  );
}

const display = "'Baloo 2', sans-serif";
const card: CSSProperties = { background: 'rgba(255,253,251,0.95)', border: '2px solid #5B4636', borderRadius: 20, boxShadow: '3px 4px 0 rgba(91,70,54,0.25)' };
const brand = <div style={{ textAlign: 'center', fontFamily: display, fontWeight: 700, fontSize: 13, opacity: 0.7 }}>🌱 Garden of Habits</div>;

function Frame({ name, size, height, children, style }: { name: string; size: string; height: number; children: ReactNode; style?: CSSProperties }) {
  return (
    <figure style={{ margin: 0 }}>
      <figcaption style={{ font: '700 17px sans-serif', marginBottom: 6 }}>{name}<br /><span style={{ fontWeight: 400, fontSize: 13 }}>{size}</span></figcaption>
      <div style={{ width: 360, height, position: 'relative', overflow: 'hidden', borderRadius: 8, color: '#5B4636', fontFamily: "'Quicksand', sans-serif", ...style }}>{children}</div>
    </figure>
  );
}

const Title = ({ children, size = 26 }: { children: ReactNode; size?: number }) => <div style={{ fontFamily: display, fontWeight: 800, fontSize: size, textAlign: 'center', lineHeight: 1.2 }}>{children}</div>;

const Stat = ({ n, label, bg }: { n: number; label: string; bg: string }) => (
  <div style={{ flex: 1, ...card, background: bg, borderRadius: 14, textAlign: 'center', padding: '4px 2px' }}>
    <div style={{ fontFamily: display, fontWeight: 800, fontSize: 24 }}>{n}</div>
    <div style={{ fontSize: 11, fontWeight: 700 }}>{label}</div>
  </div>
);

export function ShareSketches() {
  return (
    <div style={{ display: 'flex', gap: 18, alignItems: 'flex-start' }}>
      <Frame name="A · Tờ lịch gọn" size="4:5, giống màn Lịch" height={450} style={{ background: 'linear-gradient(180deg,#FFD6DE,#FFF1C1 50%,#CDEFE3)', padding: 12, boxSizing: 'border-box' }}>
        <div style={{ ...card, padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Title>Tháng 11, 2026</Title>
          <Grid cell={0.8} art="72%" />
          {brand}
        </div>
      </Frame>

      <Frame name="B · Thiệp tổng kết" size="4:5, thêm cây tiêu biểu + 3 con số" height={450} style={{ background: '#FFF1C1', padding: 12, boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <div style={{ width: 68, height: 82 }}><Plant d={1} stage="bloom" /></div>
          <div style={{ flex: 1 }}><Title size={22}>Vườn tháng 11 của mình</Title></div>
        </div>
        <div style={{ display: 'flex', gap: 8, margin: '6px 0 8px' }}>
          <Stat n={BLOOMS.length} label="ngày ra hoa" bg="#FFD6DE" />
          <Stat n={9} label="ngày trọn vẹn" bg="#CDEFE3" />
          <Stat n={2} label="cây đặc biệt ✨" bg="#E3D9FF" />
        </div>
        <div style={{ ...card, padding: 6 }}><Grid cell={1.2} numbers={false} art="66%" /></div>
        <div style={{ marginTop: 6 }}>{brand}</div>
      </Frame>

      <Frame name="C · Story theo hình nền" size="9:16, dùng hình nền Lịch đang chọn" height={640}>
        <div style={{ position: 'absolute', inset: 0 }}><GrassBloomScene /></div>
        <div style={{ position: 'relative', padding: '46px 12px 0', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ ...card, padding: 8 }}><Title>Tháng 11, 2026</Title></div>
          <div style={{ ...card, background: 'rgba(255,253,251,0.8)', padding: 8 }}><Grid /></div>
          <div style={{ ...card, padding: 6, textAlign: 'center', fontWeight: 700 }}>{BLOOMS.length} ngày cây ra hoa 🌸</div>
          {brand}
        </div>
      </Frame>

      <Frame name="D · Khu vườn của tháng" size="4:5, chỉ cây đã ra hoa, không có ngày" height={450} style={{ background: 'linear-gradient(180deg,#D4ECFF,#FFF1C1)', padding: 12, boxSizing: 'border-box' }}>
        <Title size={22}>Tháng 11 mình trồng được<br />{BLOOMS.length} cây nở hoa</Title>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignContent: 'center', height: 320 }}>
          {BLOOMS.map((d) => <div key={d} style={{ width: 66, height: 79 }}><Plant d={d} /></div>)}
        </div>
        {brand}
      </Frame>
    </div>
  );
}
