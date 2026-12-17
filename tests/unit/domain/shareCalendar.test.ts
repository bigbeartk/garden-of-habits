import { describe, expect, it } from 'vitest';
import { shareModel } from '../../../src/domain/shareCalendar';
import { makeDay } from '../helpers';

describe('shareModel', () => {
  const days = [
    makeDay({ date: '2026-11-02', finalStage: 'bloom', note: 'bí mật' }),
    makeDay({ date: '2026-11-03', finalStage: 'bloom', isRestDay: true }),
    makeDay({ date: '2026-11-05', finalStage: 'bud' }),
  ];
  const m = shareModel(2026, 10, days, '2026-11-06', '2026-11-02');
  const at = (d: number) => m.cells.find((c) => c?.day === d)!;

  it('ô trống đầu tháng và đủ 30 ngày', () => {
    expect(m.cells.filter(Boolean)).toHaveLength(30);
    expect(m.cells.indexOf(at(1))).toBe(6); // 1/11/2026 là Chủ nhật
  });
  it('đếm ngày ra hoa, không tính ngày nghỉ', () => expect(m.blooms).toBe(1));
  it('chỉ ngày có cây / nghỉ / bỏ lỡ mới có hình', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((d) => at(d).status))
      .toEqual(['before-start', 'plant', 'rest', 'missed', 'plant', 'today-pending', 'future']);
    expect(at(2).record?.date).toBe('2026-11-02');
    expect(at(7).record).toBeUndefined();
  });
});
