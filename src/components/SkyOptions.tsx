import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AnimatePresence, motion } from 'motion/react';
import { useBackHandler } from '../app/back';
import { useDeps } from '../app/deps';
import { getSetting, setSetting } from '../db/settings';
import type { PlantSway } from '../domain/types';
import { useCloseOnOutside } from '../hooks/useCloseOnOutside';
import { useOptimisticToggle } from '../hooks/useOptimisticToggle';
import { useI18n } from '../i18n/I18nProvider';
import { errorText } from '../i18n/errors';
import { CloseIcon, OptionsIcon, SpeechIcon, SwayIcon, WeatherIcon } from './icons';
import { trayIconMotion, trayItemMotion, trayMotion } from './trayMotion';
import { WeatherPlaceSheet } from './WeatherPlaceSheet';

/**
 * Nút tròn góc phải trên trời Hôm nay: bấm thì dải công tắc trượt ra bên trái (như menu nổi) để ẩn/hiện
 * lời cây nói và thời tiết, đổi mức đung đưa của cây. Gạt công tắc không đóng dải; chạm ra ngoài thì thu lại.
 * `speech` = null: không có công tắc lời cây (ngày nghỉ, hoặc chưa đọc xong setting).
 * `sway` = null: không có ô Đung đưa (cùng hai trường hợp đó); ô có 3 mức nên là nút thường, không phải switch.
 */
export function SkyOptions({ speech, sway, onError }: {
  speech: { on: boolean; toggle: () => void } | null;
  sway: { value: PlantSway; cycle: () => void } | null;
  onError: (msg: string) => void;
}) {
  const { t } = useI18n();
  const deps = useDeps();
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useBackHandler(open, () => setOpen(false), 'sheet');
  useCloseOnOutside(open, ref, () => setOpen(false));

  const saved = useLiveQuery(async () => {
    const [show, place] = await Promise.all([getSetting(deps.db, 'showWeather'), getSetting(deps.db, 'weatherPlace')]);
    return { show: show ?? true, hasPlace: !!place };
  }, [deps.db]);
  const weather = useOptimisticToggle(
    saved?.show ?? true,
    (v) => setSetting(deps.db, 'showWeather', v),
    (e) => onError(errorText(e, t)),
  );
  // chưa chọn thành phố thì chưa có thời tiết để hiện: công tắc coi như tắt, bật lên là mời chọn
  const weatherOn = !!saved?.hasPlace && weather.on;

  function toggleWeather() {
    if (saved!.hasPlace) {
      weather.toggle();
      return;
    }
    // ghi thẳng "bật", không toggle: state cục bộ có thể chưa kịp theo giá trị vừa đọc từ DB
    setSetting(deps.db, 'showWeather', true).catch((e) => onError(errorText(e, t)));
    setOpen(false);
    setPicking(true);
  }

  const items = [
    speech && { id: 'speech', isSwitch: true, on: speech.on, toggle: speech.toggle, name: t.today.showSpeech, label: t.today.speechShort, icon: <SpeechIcon size={24} off={!speech.on} /> },
    sway && {
      id: 'sway', on: sway.value !== 'off', toggle: sway.cycle, isSwitch: false,
      name: t.today.sway(t.today.swayLevels[sway.value]), label: t.today.swayLevels[sway.value], icon: <SwayIcon size={24} off={sway.value === 'off'} />,
    },
    saved && { id: 'weather', isSwitch: true, on: weatherOn, toggle: toggleWeather, name: t.today.showWeather, label: t.weather.title, icon: <WeatherIcon size={24} off={!weatherOn} /> },
  ].filter((x) => !!x);

  return (
    <div className="sky-options" ref={ref}>
      <AnimatePresence>
        {open && (
          <motion.div id="sky-options-tray" className="fnav__tabs sky-options__tray" role="group" aria-label={t.today.options} {...trayMotion}>
            {items.map((x, i) => (
              <motion.button
                key={x.id}
                type="button"
                {...(x.isSwitch ? { role: 'switch', 'aria-checked': x.on } : {})}
                aria-label={x.name}
                className={`fnav__tab sky-options__item${x.on ? ' is-on' : ''}`}
                onClick={x.toggle}
                {...trayItemMotion(items.length - 1 - i)}
              >
                {x.icon}
                <span className="fnav__label">{x.label}</span>
              </motion.button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      <button
        type="button"
        className="sky-options__toggle"
        aria-label={open ? t.today.closeOptions : t.today.openOptions}
        aria-expanded={open}
        aria-controls="sky-options-tray"
        onClick={() => setOpen((o) => !o)}
      >
        <motion.span key={open ? 'close' : 'options'} className="fnav__toggle-icon" {...trayIconMotion}>
          {open ? <CloseIcon size={20} /> : <OptionsIcon size={22} />}
        </motion.span>
      </button>
      <WeatherPlaceSheet open={picking} onClose={() => setPicking(false)} onError={onError} />
    </div>
  );
}
