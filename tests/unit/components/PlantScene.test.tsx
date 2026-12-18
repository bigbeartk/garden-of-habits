import { render, screen } from '@testing-library/react';
import { PlantScene } from '../../../src/components/PlantScene';
import { SkyBackground } from '../../../src/components/SkyBackground';

describe('PlantScene', () => {
  it('ghi các thuộc tính dữ liệu và vẽ mặt theo mood', () => {
    render(<PlantScene plantId="corn" potId="rattan" stage="bud" specialId={null} mood="smile" />);
    const scene = screen.getByTestId('plant-scene');
    expect(scene).toHaveAttribute('data-plant', 'corn');
    expect(scene).toHaveAttribute('data-pot', 'rattan');
    expect(scene).toHaveAttribute('data-stage', 'bud');
    expect(scene).toHaveAttribute('data-mode', 'plant');
    expect(screen.getByTestId('face')).toHaveAttribute('data-mood', 'smile');
  });

  it('id lạ thì dùng cây/chậu mặc định, không bị lỗi', () => {
    render(<PlantScene plantId="banana" potId="golden" stage="bloom" specialId="unknown" mood="normal" />);
    const scene = screen.getByTestId('plant-scene');
    expect(scene).toHaveAttribute('data-plant', 'sunflower');
    expect(scene).toHaveAttribute('data-pot', 'terracotta');
    expect(scene).toHaveAttribute('data-special', '');
  });

  it('hiệu ứng đặc biệt được vẽ', () => {
    render(<PlantScene plantId="cherry" potId="polka" stage="bloom" specialId="glow" mood="normal" />);
    expect(screen.getByTestId('plant-scene')).toHaveAttribute('data-special', 'glow');
    expect(screen.getByTestId('special-glow')).toBeInTheDocument();
  });

  it('chế độ ngủ và héo', () => {
    const { rerender } = render(<PlantScene plantId="corn" potId="rattan" stage="bloom" specialId="glow" mood="sleep" mode="sleeping" />);
    expect(screen.getByTestId('sleeping-seed')).toBeInTheDocument();
    expect(screen.getByTestId('plant-scene')).toHaveAttribute('data-special', '');
    rerender(<PlantScene plantId="" potId="terracotta" stage="seed" specialId={null} mood="sad" mode="wilted" />);
    expect(screen.getByTestId('wilted-plant')).toBeInTheDocument();
  });

  it('SkyBackground theo buổi', () => {
    render(<SkyBackground time="evening"><span>x</span></SkyBackground>);
    expect(screen.getByTestId('sky')).toHaveAttribute('data-time', 'evening');
  });

  it.each(['morning', 'noon', 'afternoon'] as const)('trời %s chuyển động nhẹ: mây trôi, mặt trời toả sáng', (time) => {
    const { container } = render(<SkyBackground time={time} />);
    const clouds = container.querySelectorAll('.sky__cloud');
    expect(clouds.length).toBeGreaterThan(0);
    expect(container.querySelector('.sky__sun-halo')).not.toBeNull();
    // mỗi đám mây trôi một nhịp riêng, không đồng loạt
    const rhythms = new Set([...clouds].map((c) => (c as SVGGElement).style.animationDuration));
    expect(rhythms.size).toBe(clouds.length);
  });

  it('trời tối: trăng bồng bềnh, sao nhấp nháy lệch nhịp', () => {
    const { container } = render(<SkyBackground time="evening" />);
    expect(container.querySelector('.sky__moon')).not.toBeNull();
    const delays = new Set([...container.querySelectorAll('.sky__star')].map((s) => (s as SVGElement).style.animationDelay));
    expect(delays.size).toBeGreaterThan(1);
  });
});

describe('PlantScene hiệu ứng đổi màu cây dùng bộ lọc SVG (Safari không áp filter CSS lên <g> trong SVG)', () => {
  it.each(['gold', 'crystal', 'glow', 'rainbow'])('%s: lớp cây trỏ tới <filter> SVG, không dùng filter CSS', (specialId) => {
    const { container } = render(<PlantScene plantId="cherry" potId="polka" stage="bloom" specialId={specialId} mood="smile" />);
    const plant = container.querySelector('[data-part="plant-layer"]') as SVGGElement;
    const ref = plant.getAttribute('filter');
    expect(ref).toMatch(/^url\(#[\w-]+\)$/);
    const id = ref!.slice(5, -1);
    expect(container.querySelector(`filter[id="${id}"]`)).not.toBeNull();
    expect(plant.style.filter).toBe('');
  });

  it('cầu vồng xoay màu bằng animate của SVG', () => {
    const { container } = render(<PlantScene plantId="cherry" potId="polka" stage="bloom" specialId="rainbow" mood="smile" />);
    expect(container.querySelector('filter feColorMatrix[type="hueRotate"] animate')).not.toBeNull();
  });

  it('hai cảnh cùng hiệu ứng trên một trang có id bộ lọc khác nhau', () => {
    const { container } = render(
      <>
        <PlantScene plantId="cherry" potId="polka" stage="bloom" specialId="gold" mood="smile" />
        <PlantScene plantId="corn" potId="rattan" stage="bloom" specialId="gold" mood="smile" />
      </>,
    );
    const ids = [...container.querySelectorAll('filter')].map((f) => f.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });

  it('cây thường và hiệu ứng không đổi màu (lấp lánh) thì không có bộ lọc', () => {
    const { container } = render(<PlantScene plantId="cherry" potId="polka" stage="bloom" specialId="sparkle" mood="smile" />);
    expect(container.querySelector('[data-part="plant-layer"]')!.hasAttribute('filter')).toBe(false);
    expect(container.querySelector('filter')).toBeNull();
  });
});

describe('PlantScene đung đưa', () => {
  const swayOf = (c: HTMLElement) => c.querySelector('[data-part="plant-sway"]');

  it.each(['gentle', 'bouncy'] as const)('mức %s: lớp cây nằm trong nhóm đung đưa, chậu và côn trùng đứng ngoài', (sway) => {
    const { container } = render(<PlantScene plantId="corn" potId="rattan" stage="bloom" specialId="gold" mood="smile" bugId="bee" sway={sway} />);
    const g = swayOf(container)!;
    expect(g).toHaveClass('plant-sway', `plant-sway--${sway}`);
    // bộ lọc đổi màu vẫn ở lớp cây bên trong
    expect(g.querySelector(':scope > [data-part="plant-layer"]')!.hasAttribute('filter')).toBe(true);
    expect(g.parentElement).toBe(screen.getByTestId('plant-scene'));
    expect(g.contains(screen.getByTestId('habit-bug'))).toBe(false);
  });

  it('mặc định (Lịch, Khu vườn, bảng chọn) và mức tắt thì đứng im', () => {
    const { container, rerender } = render(<PlantScene plantId="corn" potId="rattan" stage="bloom" specialId={null} mood="smile" />);
    expect(container.querySelector('.plant-sway')).toBeNull();
    rerender(<PlantScene plantId="corn" potId="rattan" stage="bloom" specialId={null} mood="smile" sway="off" />);
    expect(container.querySelector('.plant-sway')).toBeNull();
  });

  it.each(['sleeping', 'wilted'] as const)('%s thì không đung đưa', (mode) => {
    const { container } = render(<PlantScene plantId="corn" potId="rattan" stage="seed" specialId={null} mood="sleep" mode={mode} sway="bouncy" />);
    expect(container.querySelector('.plant-sway')).toBeNull();
  });
});

describe('PlantScene côn trùng thói quen', () => {
  it('bugId thì vẽ côn trùng có data-bug; không có thì không vẽ', () => {
    const { rerender } = render(<PlantScene plantId="corn" potId="rattan" stage="bloom" specialId={null} mood="smile" bugId="bee" />);
    expect(screen.getByTestId('habit-bug')).toHaveAttribute('data-bug', 'bee');
    rerender(<PlantScene plantId="corn" potId="rattan" stage="bloom" specialId={null} mood="smile" />);
    expect(screen.queryByTestId('habit-bug')).not.toBeInTheDocument();
  });

  it('cây ngủ (ngày nghỉ) hoặc héo thì không có côn trùng', () => {
    render(<PlantScene plantId="corn" potId="rattan" stage="seed" specialId={null} mood="sleep" mode="sleeping" bugId="bee" />);
    expect(screen.queryByTestId('habit-bug')).not.toBeInTheDocument();
  });

  it('con hiếm có quầng sáng; rất hiếm thêm sao lấp lánh; con thường không có gì', () => {
    const { rerender } = render(<PlantScene plantId="corn" potId="rattan" stage="bloom" specialId={null} mood="smile" bugId="bee" />);
    expect(screen.queryByTestId('bug-aura')).not.toBeInTheDocument();
    expect(screen.queryByTestId('bug-sparkles')).not.toBeInTheDocument();
    rerender(<PlantScene plantId="corn" potId="rattan" stage="bloom" specialId={null} mood="smile" bugId="firefly" />);
    expect(screen.getByTestId('bug-aura')).toHaveAttribute('data-rarity', 'rare');
    expect(screen.queryByTestId('bug-sparkles')).not.toBeInTheDocument();
    rerender(<PlantScene plantId="corn" potId="rattan" stage="bloom" specialId={null} mood="smile" bugId="luna-moth" />);
    expect(screen.getByTestId('bug-aura')).toHaveAttribute('data-rarity', 'epic');
    expect(screen.getByTestId('bug-sparkles')).toBeInTheDocument();
  });
});

