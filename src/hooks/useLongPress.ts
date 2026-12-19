import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react';

const MOVE_LIMIT = 10;
const LATE_CLICK_MS = 400;

/**
 * Nuốt cú click sinh ra khi thả tay sau một lần giữ: nút có thể đã biến mất nên click rơi vào bất cứ thứ gì
 * dưới ngón tay (vd. nền mờ của bảng vừa mở). Hết hiệu lực ngay khi có cú chạm mới.
 */
function swallowReleaseClick(): void {
  const stop = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
  };
  const off = () => {
    window.removeEventListener('click', stop, true);
    window.removeEventListener('pointerdown', off, true);
    window.removeEventListener('pointerup', released, true);
    window.removeEventListener('pointercancel', released, true);
  };
  const released = () => setTimeout(off, LATE_CLICK_MS);
  window.addEventListener('click', stop, true);
  window.addEventListener('pointerdown', off, true);
  window.addEventListener('pointerup', released, true);
  window.addEventListener('pointercancel', released, true);
}

/** Giữ `ms` mà không di tay thì gọi `onHold`; nhả sớm thì click chạy như thường. Trải kết quả lên nút. */
export function useLongPress(onHold: () => void, ms = 500) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef({ x: 0, y: 0 });
  const hold = useRef(onHold);
  hold.current = onHold;
  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => cancel, []);

  return {
    onPointerDown: (e: PointerEvent) => {
      cancel();
      if (e.button > 0) return;
      // Gắn chuột với nút (cảm ứng vốn tự gắn): nút đang trượt vào mà trôi khỏi con trỏ thì không bị tính là rời nút.
      // Di tay thật vẫn huỷ nhờ MOVE_LIMIT. jsdom không có hàm này.
      e.currentTarget.setPointerCapture?.(e.pointerId);
      start.current = { x: e.clientX, y: e.clientY };
      timer.current = setTimeout(() => {
        timer.current = null;
        swallowReleaseClick();
        hold.current();
      }, ms);
    },
    onPointerMove: (e: PointerEvent) => {
      if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > MOVE_LIMIT) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    // Android mở menu ngữ cảnh khi giữ
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
  };
}
