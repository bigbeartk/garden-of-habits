import { useEffect, useRef, useState } from 'react';

/**
 * Giá trị đọc từ DB nhưng đổi ngay trên giao diện khi bấm (optimistic).
 * Trong lúc còn lần lưu chưa xong, bỏ qua giá trị DB báo về: đó có thể là kết quả đọc cũ về muộn
 * (bấm nhanh hai lần trên máy bận thì công tắc từng nhảy ngược). Lưu xong hết thì lại theo DB, nên đổi
 * từ nơi khác (khôi phục sao lưu…) vẫn hiện đúng. Lưu lỗi: báo lỗi và quay về giá trị trong DB.
 */
export function useOptimisticValue<T>(stored: T, save: (v: T) => Promise<void>, onError: (e: Error) => void) {
  const [value, setValue] = useState<T>(stored);
  const pending = useRef(0);
  const latestStored = useRef(stored);
  latestStored.current = stored;
  useEffect(() => {
    if (pending.current === 0) setValue(stored);
  }, [stored]);

  function set(next: T) {
    setValue(next);
    pending.current += 1;
    save(next)
      .then(() => {
        pending.current -= 1;
      })
      .catch((e: Error) => {
        pending.current -= 1;
        if (pending.current === 0) setValue(latestStored.current);
        onError(e);
      });
  }

  return { value, set };
}

/** Công tắc bật/tắt theo `useOptimisticValue`. */
export function useOptimisticToggle(stored: boolean, save: (v: boolean) => Promise<void>, onError: (e: Error) => void) {
  const { value: on, set } = useOptimisticValue(stored, save, onError);

  /** trả về giá trị mới (để gọi thêm hiệu ứng khi vừa bật) */
  function toggle(): boolean {
    const next = !on;
    set(next);
    return next;
  }

  return { on, toggle };
}
