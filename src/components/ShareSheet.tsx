import { useEffect, useState } from 'react';
import { shareOrDownload } from '../db/share';
import { useI18n } from '../i18n/I18nProvider';
import { errorText } from '../i18n/errors';
import { BottomSheet } from './BottomSheet';
import './share.css';

/** `image`: ảnh chụp màn Lịch, bắt đầu chụp ngay lúc bấm nút nên đúng khung hình đang thấy. */
export interface Shot { image: Promise<Blob>; fileName: string }

/** Bảng xem trước ảnh tờ lịch. Ảnh tạo xong rồi mới có nút gửi (iOS đòi cú chạm trực tiếp mới mở menu Chia sẻ). */
export function ShareSheet({ shot, onClose }: { shot: Shot | null; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <BottomSheet open={shot !== null} title={t.share.title} onClose={onClose} tall>
      {shot && <Preview shot={shot} />}
    </BottomSheet>
  );
}

function Preview({ shot }: { shot: Shot }) {
  const { t } = useI18n();
  const [image, setImage] = useState<{ file: File; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;
    shot.image
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setImage({ file: new File([blob], shot.fileName, { type: 'image/png' }), url });
      })
      .catch(() => {
        if (!cancelled) setError(t.share.failed);
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- một lần cho mỗi ảnh chụp
  }, [shot]);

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
    </div>
  );
}
