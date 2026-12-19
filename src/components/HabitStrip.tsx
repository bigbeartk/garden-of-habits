import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useDeps } from '../app/deps';
import type { HabitManagerMode } from '../app/habitIntent';
import { HABIT_COLORS } from '../content/habits';
import { getSetting } from '../db/settings';
import { checksOn, habitsForDay, isStopped, listHabits, toggleHabit } from '../domain/habitService';
import { useI18n } from '../i18n/I18nProvider';
import { errorText } from '../i18n/errors';
import { HabitIcon } from './HabitIcon';
import { PlusIcon } from './icons';
import './habit-strip.css';

/** Dải chip thói quen có lịch ngày `date` (hôm nay, hoặc hôm qua khi sửa bù). Chạm chip = tick / bỏ tick; không có `onManage` thì ẩn nút ＋. */
export function HabitStrip({ date, isRestDay, title, always = false, onChecked, onManage }: {
  date: string; isRestDay: boolean; title?: string; always?: boolean; onChecked: () => void; onManage?: (mode: HabitManagerMode) => void;
}) {
  const { t } = useI18n();
  const deps = useDeps();
  // `always`: bỏ qua công tắc (màn hôm qua là chỗ duy nhất sửa được thói quen hôm qua)
  // công tắc trong Cài đặt (mặc định bật); chưa đọc xong thì chưa hiện để khỏi nháy
  const data = useLiveQuery(async () => ({
    show: (await getSetting(deps.db, 'showHabitStrip')) ?? true,
    habits: await listHabits(deps.db),
    done: await checksOn(deps.db, date),
  }), [deps.db, date]);
  /** giữ cục bộ để bấm nhanh hai lần không đọc lại giá trị cũ từ DB */
  const [local, setLocal] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  if (!data || !(always || data.show) || isRestDay) return null;

  // chưa có thói quen → mở form thêm; có nhưng đều đã dừng → mở danh sách để tiếp tục hoặc thêm mới
  if (data.habits.every(isStopped) && onManage) {
    const mode = data.habits.length === 0 ? 'add' : 'list';
    return (
      <div className="habit-strip habit-strip--empty">
        <button type="button" className="habit-chip habit-chip--add is-faint" onClick={() => onManage(mode)}>
          <span className="habit-chip__dot"><PlusIcon size={22} /></span>
          <span className="habit-chip__name">{t.habits.addFirstChip}</span>
        </button>
      </div>
    );
  }
  const today = habitsForDay(data.habits, date, false);
  if (today.length === 0) return null;
  const isOn = (id: string) => local[id] ?? data.done.has(id);
  const doneCount = today.filter((h) => isOn(h.id)).length;

  function toggle(id: string) {
    const next = !isOn(id);
    setLocal((m) => ({ ...m, [id]: next }));
    toggleHabit(deps, id, date).then((checked) => {
      if (checked) onChecked();
    }).catch((e: Error) => {
      setLocal((m) => ({ ...m, [id]: !next }));
      setError(errorText(e, t));
    });
  }

  return (
    <section className="habit-strip" data-testid="habit-strip" aria-label={title ?? t.habits.stripTitle}>
      <header className="habit-strip__head">
        <h2 className="habit-strip__title">{title ?? t.habits.stripTitle}</h2>
        <span className="pill">{`${doneCount}/${today.length}`}</span>
      </header>
      {error && <p role="alert" className="error" onClick={() => setError(null)}>{error}</p>}
      <div className="habit-strip__chips">
        {today.map((h) => {
          const on = isOn(h.id);
          return (
            <button
              key={h.id} type="button" role="switch" aria-checked={on} aria-label={t.habits.chip(h.name)}
              className={`habit-chip${on ? ' is-on' : ''}`}
              style={{ ['--habit-color' as string]: HABIT_COLORS[h.color] }}
              onClick={() => toggle(h.id)}
            >
              <span className="habit-chip__dot" aria-hidden="true"><HabitIcon icon={h.icon} />{on && <span className="habit-chip__check">✓</span>}</span>
              <span className="habit-chip__name" aria-hidden="true">{h.name}</span>
            </button>
          );
        })}
        {onManage && (
          <button type="button" className="habit-chip habit-chip--add" aria-label={t.habits.manage} onClick={() => onManage('list')}>
            <span className="habit-chip__dot"><PlusIcon size={22} /></span>
          </button>
        )}
      </div>
    </section>
  );
}
