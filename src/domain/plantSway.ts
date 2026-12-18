import type { PlantSway } from './types';

export const DEFAULT_PLANT_SWAY: PlantSway = 'gentle';

const NEXT: Record<PlantSway, PlantSway> = { gentle: 'bouncy', bouncy: 'off', off: 'gentle' };

/** Mức kế tiếp khi chạm ô Đung đưa: Nhẹ → Nhún → Tắt → Nhẹ. */
export const nextSway = (s: PlantSway): PlantSway => NEXT[s];
