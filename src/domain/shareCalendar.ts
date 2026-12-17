import type { DayRecord } from './types';
import { buildMonthGrid, dayCellStatus, type CellStatus } from './calendar';

export interface ShareCell { key: string; day: number; status: CellStatus; record?: DayRecord }
export interface ShareModel { year: number; month: number; cells: (ShareCell | null)[]; blooms: number }

/** Dữ liệu của ảnh chia sẻ: chỉ cây của từng ngày, không mang ghi chú / việc đã lên lịch ra ngoài màn vẽ. */
export function shareModel(year: number, month: number, days: DayRecord[], todayKey: string, firstKey: string | null): ShareModel {
  const byKey = new Map(days.map((d) => [d.date, d]));
  const cells = buildMonthGrid(year, month).map((c) => {
    if (!c.key || !c.day) return null;
    const record = byKey.get(c.key);
    return { key: c.key, day: c.day, status: dayCellStatus(c.key, record, todayKey, firstKey), record };
  });
  const blooms = cells.filter((c) => c?.status === 'plant' && c.record?.finalStage === 'bloom').length;
  return { year, month, cells, blooms };
}
