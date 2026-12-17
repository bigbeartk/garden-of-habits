import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { shareOrDownload } from '../db/share';
import type { ShareModel } from '../domain/shareCalendar';
import type { CalendarTheme } from '../domain/types';
import { useI18n } from '../i18n/I18nProvider';
import { errorText } from '../i18n/errors';
import { monthLabel } from '../i18n/fmt';
import { renderCalendarImage } from '../utils/shareImage';
import { CatStretchScene } from './backgrounds/CatStretchScene';
import { DogWagScene } from './backgrounds/DogWagScene';
import { GrassBloomScene } from './backgrounds/GrassBloomScene';
import { PixelGamingRoomScene } from './backgrounds/PixelGamingRoomScene';
import { RainChillScene } from './backgrounds/RainChillScene';
import { BottomSheet } from './BottomSheet';
import { MiniPlant } from './MiniPlant';
import './share.css';

const SCENES = { cat: CatStretchScene, dog: DogWagScene, grass: GrassBloomScene, rain: RainChillScene, gamer: PixelGamingRoomScene } as const;
/** khung hình đẹp của mỗi cảnh: mèo đang vươn vai, cỏ đã mọc và hoa đã nở */
const FRAME_AT = { cat: 2600, dog: 1200, grass: 5000, rain: 3000, gamer: 1000 } as const;

export interface ShareSheetProps {
  open: boolean;
  onClose: () => void;
  model: ShareModel;
  bugOf: (key: string) => string | null;
  theme: CalendarTheme;
  photo: { url: string; video: boolean } | null;
}

/** Bảng xem trước ảnh tờ lịch. Ảnh tạo xong rồi mới có nút gửi (iOS đòi cú chạm trực tiếp mới mở menu Chia sẻ). */
export function ShareSheet({ open, onClose, ...rest }: ShareSheetProps) {
  const { t } = useI18n();
  return (
    <BottomSheet open={open} title={t.share.title} onClose={onClose} tall>
      {open && <Preview {...rest} />}
    </BottomSheet>
  );
}

function Preview({ model, bugOf, theme, photo }: Omit<ShareSheetProps, 'open' | 'onClose'>) {
  const { t, lang } = useI18n();
  const stage = useRef<HTMLDivElement>(null);
  const [image, setImage] = useState<{ file: File; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const Scene = theme in SCENES ? SCENES[theme as keyof typeof SCENES] : null;
  // đổi dữ liệu (đọc DB xong muộn) thì vẽ lại
  const signature = JSON.stringify([theme, photo?.url, model.cells.map((c) => c && [c.status, c.record?.updatedAt, bugOf(c.key)])]);

  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;
    setImage(null);
    setError(null);
    // chờ một nhịp cho dữ liệu lịch và khung ẩn dựng xong
    const timer = setTimeout(() => {
      renderCalendarImage({
        stage: stage.current!,
        title: monthLabel(lang, model.year, model.month),
        weekdays: t.calendar.weekdaysShort,
        cells: model.cells.map((c) => c && {
          key: c.key, day: c.day, rest: c.status === 'rest', missed: c.status === 'missed',
          special: c.status === 'plant' && !!c.record?.specialId,
        }),
        footer: t.share.blooms(model.blooms),
        photo,
        frameAt: FRAME_AT[theme as keyof typeof FRAME_AT] ?? 0,
      })
        .then((blob) => {
          if (cancelled) return;
          const name = `garden-${model.year}-${String(model.month + 1).padStart(2, '0')}.png`;
          url = URL.createObjectURL(blob);
          setImage({ file: new File([blob], name, { type: 'image/png' }), url });
        })
        .catch(() => {
          if (!cancelled) setError(t.share.failed);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
    // `signature` gói mọi thứ làm ảnh đổi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, lang]);

  async function send() {
    try {
      await shareOrDownload(image!.file);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError(errorText(e, t));
    }
  }

  return (
    <div className="share">
      {image ? <img className="share__preview" src={image.url} alt={t.share.alt} /> : !error && <p role="status" className="muted">{t.share.making}</p>}
      {error && <p role="alert" className="error">{error}</p>}
      {image && <button type="button" className="btn btn--primary" onClick={() => void send()}>{t.share.send}</button>}
      {createPortal(
        <div className="share-stage" ref={stage} aria-hidden="true">
          {Scene && <div data-share-bg><Scene /></div>}
          {model.cells.map((c) => c && (
            <div key={c.key} data-share-day={c.key} className="share-stage__plant">
              <MiniPlant status={c.status} record={c.record} bugId={bugOf(c.key)} />
            </div>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}
