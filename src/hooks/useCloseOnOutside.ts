import { useEffect, type RefObject } from 'react';

/** Đang mở mà chạm ra ngoài `ref` thì gọi `close` (cú chạm vẫn tới chỗ được chạm). */
export function useCloseOnOutside(open: boolean, ref: RefObject<HTMLElement | null>, close: () => void): void {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- close chỉ đặt state
  }, [open]);
}
