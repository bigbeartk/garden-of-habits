import { useState, type MouseEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useDeps } from '../app/deps';
import { deleteSetting, getSetting } from '../db/settings';
import { useI18n } from '../i18n/I18nProvider';
import { errorText } from '../i18n/errors';
import { openExternal } from '../platform';
import { SettingSwitch } from './SettingSwitch';
import { WeatherPicker } from './WeatherPicker';
import { WeatherPlaceSheet, around } from './WeatherPlaceSheet';

const SOURCE_URL = 'https://open-meteo.com/';

/** Thẻ Thời tiết trong Cài đặt: bật/tắt hiệu ứng, chọn kiểu trời (theo khu vực hoặc cố định) và thành phố. */
export function WeatherCard({ onError = () => {} }: { onError?: (msg: string) => void }) {
  const { t } = useI18n();
  const deps = useDeps();
  // null = đã đọc xong, chưa chọn
  const place = useLiveQuery(async () => (await getSetting(deps.db, 'weatherPlace')) ?? null, [deps.db]);
  const [open, setOpen] = useState(false);
  const fail = (e: unknown) => onError(errorText(e, t));

  function openSource(e: MouseEvent) {
    e.preventDefault();
    void openExternal(SOURCE_URL);
  }

  return (
    <div className="card settings__section" data-testid="weather-card">
      <h2>{t.weather.title}</h2>
      <SettingSwitch settingKey="showWeather" label={t.weather.show} onError={onError} />
      <WeatherPicker onError={onError} onPick={(needsPlace) => { if (needsPlace) setOpen(true); }} />
      {place !== undefined && (
        <p className="muted weather__place">
          {place ? [place.name, around(place)].filter(Boolean).join(', ') : t.weather.none}
        </p>
      )}
      <div className="settings__row">
        <button type="button" className="btn btn--primary" onClick={() => setOpen(true)}>
          {place ? t.weather.change : t.weather.choose}
        </button>
        {place && (
          <button type="button" className="btn btn--ghost" onClick={() => deleteSetting(deps.db, 'weatherPlace').catch(fail)}>
            {t.weather.clear}
          </button>
        )}
      </div>
      <p className="muted weather__source">
        {t.weather.source} <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer" onClick={openSource}>Open-Meteo</a>
      </p>

      <WeatherPlaceSheet open={open} onClose={() => setOpen(false)} onError={onError} />
    </div>
  );
}
