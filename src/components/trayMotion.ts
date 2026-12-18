/** Hiệu ứng dải nút trượt từ nút tròn ra bên trái: menu nổi (`TabBar`) và tuỳ chọn trên trời (`SkyOptions`). */
const EASE = [0.22, 1, 0.36, 1] as const;
const HIDDEN = { clipPath: 'inset(0 0 0 100% round 999px)', opacity: 0.4 };
const SHOWN = { clipPath: 'inset(0 0 0 0% round 999px)', opacity: 1 };

export const trayMotion = { initial: HIDDEN, animate: SHOWN, exit: HIDDEN, transition: { duration: 0.38, ease: EASE } };

/** `fromEnd`: thứ tự tính từ phía nút (nút gần nhất = 0, hiện trước). */
export const trayItemMotion = (fromEnd: number) => ({
  initial: { x: 28, opacity: 0 },
  animate: { x: 0, opacity: 1, transition: { delay: 0.08 + 0.04 * fromEnd, duration: 0.3, ease: EASE } },
  exit: { x: 28, opacity: 0, transition: { duration: 0.18 } },
});

export const trayIconMotion = {
  initial: { rotate: -90, scale: 0.6, opacity: 0 },
  animate: { rotate: 0, scale: 1, opacity: 1 },
  transition: { duration: 0.25, ease: EASE },
};
