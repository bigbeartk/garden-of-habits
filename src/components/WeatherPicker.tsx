import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useDeps } from '../app/deps';
import { getSetting, setSetting } from '../db/settings';
import { WEATHER_KINDS, type WeatherChoice } from '../domain/weather';
import { useI18n } from '../i18n/I18nProvider';
import { errorText } from '../i18n/errors';
import { BottomSheet } from './BottomSheet';
import { WeatherKindIcon } from './icons';
import { WeatherPlaceSheet } from './WeatherPlaceSheet';

const CHOICES: WeatherChoice[] = ['auto', ...WEATHER_KINDS];

/**
 * Lưới chọn bầu trời: theo thời tiết thật của khu vực, hoặc luôn một kiểu. Chọn kiểu nào cũng bật hiệu ứng.
 * `onPick` nhận true khi chọn "Theo khu vực" mà chưa có thành phố (nơi gọi mở bảng thành phố).
 */
export function WeatherPicker({ onPick, onError }: { onPick: (needsPlace: boolean) => void; onError: (msg: string) => void }) {
  const { t } = useI18n();
  const deps = useDeps();
  const saved = useLiveQuery(async () => (await getSetting(deps.db, 'weatherChoice')) ?? 'auto', [deps.db]);

  async function choose(id: WeatherChoice) {
    try {
      await Promise.all([setSetting(deps.db, 'weatherChoice', id), setSetting(deps.db, 'showWeather', true)]);
      onPick(id === 'auto' && !(await getSetting(deps.db, 'weatherPlace')));
    } catch (e) {
      onError(errorText(e as Error, t));
    }
  }

  return (
    <div className="weather__kinds" role="radiogroup" aria-label={t.weather.pickTitle}>
      {CHOICES.map((id) => {
        const on = saved === id;
        return (
          <button
            key={id} type="button" role="radio" aria-checked={on}
            className={`weather__kind${on ? ' is-selected' : ''}`} onClick={() => void choose(id)}
          >
            <WeatherKindIcon kind={id} size={34} />
            <span>{t.weather.kinds[id]}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Bảng chọn kiểu trời mở từ màn Hôm nay; cần thành phố thì chuyển tiếp sang bảng thành phố. */
export function WeatherSheet({ open, onClose, onError }: { open: boolean; onClose: () => void; onError: (msg: string) => void }) {
  const { t } = useI18n();
  const [placing, setPlacing] = useState(false);
  return (
    <>
      <BottomSheet open={open} title={t.weather.pickTitle} onClose={onClose}>
        <WeatherPicker onError={onError} onPick={(needsPlace) => { onClose(); setPlacing(needsPlace); }} />
      </BottomSheet>
      <WeatherPlaceSheet open={placing} onClose={() => setPlacing(false)} onError={onError} />
    </>
  );
}
