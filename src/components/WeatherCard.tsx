import { useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useDeps } from '../app/deps';
import { deleteSetting, getSetting, setSetting } from '../db/settings';
import { searchPlaces, type WeatherPlace } from '../domain/weather';
import { useI18n } from '../i18n/I18nProvider';
import { errorText } from '../i18n/errors';
import { openExternal } from '../platform';
import { BottomSheet } from './BottomSheet';
import { SettingSwitch } from './SettingSwitch';

const SOURCE_URL = 'https://open-meteo.com/';

/** Tên tỉnh trùng tên thành phố thì không lặp lại. */
const around = (p: WeatherPlace) => [p.region === p.name ? '' : p.region, p.country].filter(Boolean).join(', ');

type Result = null | 'loading' | 'error' | WeatherPlace[];

/** Thẻ Thời tiết trong Cài đặt: bật/tắt bầu trời theo thời tiết và chọn thành phố. */
export function WeatherCard({ onError = () => {} }: { onError?: (msg: string) => void }) {
  const { t, lang } = useI18n();
  const deps = useDeps();
  // null = đã đọc xong, chưa chọn
  const place = useLiveQuery(async () => (await getSetting(deps.db, 'weatherPlace')) ?? null, [deps.db]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<Result>(null);
  /** số thứ tự lần tìm: kết quả cũ về muộn thì bỏ */
  const seq = useRef(0);
  const fail = (e: unknown) => onError(errorText(e, t));

  function close() {
    seq.current += 1;
    setOpen(false);
    setQuery('');
    setResult(null);
  }

  async function search(e: FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    const mine = ++seq.current;
    setResult('loading');
    let found: Result;
    try {
      found = await searchPlaces(deps.fetch ?? ((...a) => fetch(...a)), query, lang);
    } catch {
      found = 'error';
    }
    if (mine === seq.current) setResult(found);
  }

  function choose(p: WeatherPlace) {
    close();
    setSetting(deps.db, 'weatherPlace', p).catch(fail);
  }

  function openSource(e: MouseEvent) {
    e.preventDefault();
    void openExternal(SOURCE_URL);
  }

  return (
    <div className="card settings__section" data-testid="weather-card">
      <h2>{t.weather.title}</h2>
      <SettingSwitch settingKey="showWeather" label={t.weather.show} onError={onError} />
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

      <BottomSheet open={open} title={t.weather.sheetTitle} onClose={close} tall>
        <form className="weather__search" onSubmit={search}>
          <input
            type="search" className="input" enterKeyHint="search" maxLength={60}
            aria-label={t.weather.query} placeholder={t.weather.query}
            value={query} onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" className="btn btn--primary">{t.weather.search}</button>
        </form>
        {result === 'loading' && <p role="status" className="muted">{t.weather.searching}</p>}
        {result === 'error' && <p role="alert" className="error">{t.weather.failed}</p>}
        {Array.isArray(result) && !result.length && <p role="status" className="muted">{t.weather.notFound}</p>}
        {Array.isArray(result) && (
          <ul className="weather__results">
            {result.map((p) => (
              <li key={`${p.lat},${p.lon}`}>
                <button type="button" className="weather__result" onClick={() => choose(p)}>
                  <strong>{p.name}</strong> <span className="muted">{around(p)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </BottomSheet>
    </div>
  );
}
