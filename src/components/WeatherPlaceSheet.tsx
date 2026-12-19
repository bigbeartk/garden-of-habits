import { useRef, useState, type FormEvent } from 'react';
import { useDeps } from '../app/deps';
import { setSetting } from '../db/settings';
import { searchPlaces, type WeatherPlace } from '../domain/weather';
import { useI18n } from '../i18n/I18nProvider';
import { errorText } from '../i18n/errors';
import { BottomSheet } from './BottomSheet';

/** Tên tỉnh trùng tên thành phố thì không lặp lại. */
export const around = (p: WeatherPlace) => [p.region === p.name ? '' : p.region, p.country].filter(Boolean).join(', ');

type Result = null | 'loading' | 'error' | WeatherPlace[];

/** Bảng tìm và chọn thành phố cho thời tiết (mở từ Cài đặt và từ màn Hôm nay). */
export function WeatherPlaceSheet({ open, onClose, onError }: { open: boolean; onClose: () => void; onError: (msg: string) => void }) {
  const { t, lang } = useI18n();
  const deps = useDeps();
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<Result>(null);
  /** số thứ tự lần tìm: kết quả cũ về muộn thì bỏ */
  const seq = useRef(0);

  function close() {
    seq.current += 1;
    onClose();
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
    // chọn thành phố nghĩa là muốn theo thời tiết thật ở đó
    Promise.all([setSetting(deps.db, 'weatherPlace', p), setSetting(deps.db, 'weatherChoice', 'auto')]).catch((e) => onError(errorText(e, t)));
  }

  return (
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
  );
}
