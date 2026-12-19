import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useDeps } from '../app/deps';
import { BackButton } from '../components/BackButton';
import { GoalInput } from '../components/GoalInput';
import { HabitStrip } from '../components/HabitStrip';
import { IconButton } from '../components/IconButton';
import { NoteIcon, PlantSwapIcon, SleepSeedIcon, SunIcon } from '../components/icons';
import { NoteSheet } from '../components/NoteSheet';
import { PlantPotSheet } from '../components/PlantPotSheet';
import { PlantScene } from '../components/PlantScene';
import { SkyBackground } from '../components/SkyBackground';
import { StageBurst } from '../components/StageBurst';
import { TodoList } from '../components/TodoList';
import { WateringCan } from '../components/WateringCan';
import { BUGS } from '../content/bugs';
import { DEFAULT_POT_ID } from '../content/pots/registry';
import {
  addTodo, changePlant, changePot, deleteTodo, editTodo, makeUpYesterday, moveTodo, setNote, setRestDay, setTitle, toggleTodo,
} from '../domain/dayService';
import { stageIndex } from '../domain/growth';
import { ensureDayBug, perfectHabitDays } from '../domain/habitService';
import { timeOfDay } from '../domain/timeOfDay';
import { useNow } from '../hooks/useNow';
import { errorText } from '../i18n/errors';
import { longDate } from '../i18n/fmt';
import { useI18n } from '../i18n/I18nProvider';
import './today.css';

/**
 * Sửa bù ngày hôm qua (mở từ ô lịch): bố cục như Hôm nay, bỏ những thứ chỉ của hôm nay (lời cây, thời tiết, Nhắc việc).
 * Hôm qua chưa mở app thì cây héo và nút bù; chỉ khi bấm mới tạo bản ghi.
 */
export function YesterdayScreen({ date, onBack }: { date: string; onBack: () => void }) {
  const { t, lang } = useI18n();
  const deps = useDeps();
  const now = useNow();
  // undefined = đang đọc, null = hôm qua không có bản ghi
  const day = useLiveQuery(async () => (await deps.db.days.get(date)) ?? null, [deps.db, date]);
  const perfect = useLiveQuery(async () => (await perfectHabitDays(deps, date, date)).has(date), [deps, date]) ?? false;
  const [sheet, setSheet] = useState<null | 'plant' | 'note'>(null);
  const [error, setError] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const [waterKey, setWaterKey] = useState(0);
  const [burstKey, setBurstKey] = useState(0);

  const needsBug = perfect && !!day && !day.bugId;
  useEffect(() => {
    if (needsBug) ensureDayBug(deps, date, BUGS).catch(() => {});
  }, [needsBug, deps, date]);

  useEffect(() => {
    if (!celebrating) return;
    const id = setTimeout(() => setCelebrating(false), 1800);
    return () => clearTimeout(id);
  }, [celebrating, waterKey]);

  const run = (p: Promise<unknown>) => {
    p.then(() => setError(null)).catch((e: Error) => setError(errorText(e, t)));
  };

  async function handleToggle(id: string) {
    try {
      const r = await toggleTodo(deps, date, id);
      if (!r.completed) return;
      setWaterKey((k) => k + 1);
      setCelebrating(true);
      if (stageIndex(r.day.finalStage) > stageIndex(r.prevStage)) setBurstKey((k) => k + 1);
    } catch (e) {
      setError(errorText(e as Error, t));
    }
  }

  function makeUp() {
    setMaking(true);
    run(makeUpYesterday(deps).finally(() => setMaking(false)));
  }

  return (
    <section className="screen screen--today" data-testid="yesterday" aria-busy={day === undefined}>
      <SkyBackground time={timeOfDay(now)}>
        <div className="today__stage">
          <BackButton onClick={onBack} />
          {day === null && (
            <PlantScene className="today__plant" plantId="" potId={DEFAULT_POT_ID} stage="seed" specialId={null} mood="sad" mode="wilted" title={t.mini.wilted} />
          )}
          {day && (
            <PlantScene
              className="today__plant"
              plantId={day.plantId}
              potId={day.potId}
              stage={day.finalStage}
              specialId={day.specialId}
              styleId={day.styleId}
              mood={day.isRestDay ? 'sleep' : celebrating ? 'smile' : 'normal'}
              mode={day.isRestDay ? 'sleeping' : 'plant'}
              bounceKey={waterKey}
              bugId={perfect ? day.bugId : null}
              bugEntrance
            >
              {!day.isRestDay && <WateringCan playKey={waterKey} />}
              <StageBurst playKey={burstKey} />
            </PlantScene>
          )}
        </div>
        {day ? (
          <div className="today__actions">
            <IconButton label={t.today.changePlantPot} icon={<PlantSwapIcon size={30} />} onClick={() => setSheet('plant')} />
            <IconButton label={t.today.note} icon={<NoteIcon size={30} />} onClick={() => setSheet('note')} badge={day.note.length > 0} />
            <IconButton
              label={day.isRestDay ? t.today.wakeUp : t.today.restDay}
              icon={day.isRestDay ? <SunIcon size={34} /> : <SleepSeedIcon size={38} />}
              pressed={day.isRestDay}
              onClick={() => run(setRestDay(deps, date, !day.isRestDay))}
            />
          </div>
        ) : <div className="future__spacer" />}
      </SkyBackground>

      <div className="today__list card">
        {error && <p role="alert" className="error" onClick={() => setError(null)}>{error}</p>}
        <header className="today__head">
          <div>
            <h1 className="screen__title">{t.yesterday.title}</h1>
            <p className="muted yesterday__date">{longDate(lang, date)}</p>
          </div>
          {day && !day.isRestDay && <span className="pill">{t.today.taskCount(day.todos.filter((x) => x.done).length, day.todos.length)}</span>}
        </header>
        {day === null && (
          <div className="rest">
            <p className="muted">{t.yesterday.missed}</p>
            <button type="button" className="btn btn--primary" disabled={making} onClick={makeUp}>{t.yesterday.makeUp}</button>
          </div>
        )}
        {day?.isRestDay && (
          <div className="rest" data-testid="rest-message">
            <p className="rest__title">{t.yesterday.rest}</p>
          </div>
        )}
        {day && !day.isRestDay && (
          <>
            <GoalInput
              value={day.title ?? ''}
              label={t.future.goalLabel}
              placeholder={t.future.goalPlaceholder}
              onSave={(goal) => run(setTitle(deps, date, goal))}
            />
            <HabitStrip date={date} isRestDay={false} title={t.yesterday.habits} always onChecked={() => setCelebrating(true)} />
            <TodoList
              todos={day.todos}
              currentPeriod={null}
              onToggle={handleToggle}
              onEdit={(id, text) => run(editTodo(deps, date, id, text))}
              onDelete={(id) => run(deleteTodo(deps, date, id))}
              onMove={(id, period, index) => run(moveTodo(deps, date, id, period, index))}
              onAdd={(text, period) => run(addTodo(deps, date, text, period))}
            />
          </>
        )}
      </div>

      {day && (
        <>
          <PlantPotSheet
            open={sheet === 'plant'}
            day={day}
            onClose={() => setSheet(null)}
            onPickPlant={(id, specialId, styleId) => { run(changePlant(deps, date, id, specialId, styleId)); setSheet(null); }}
            onPickPot={(id) => { run(changePot(deps, date, id)); setSheet(null); }}
          />
          <NoteSheet open={sheet === 'note'} title={t.yesterday.note} initial={day.note} onClose={() => setSheet(null)} onSave={(note) => run(setNote(deps, date, note))} />
        </>
      )}
    </section>
  );
}
