import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useBackHandler } from './back';
import { TABS, type Tab } from './nav';
import { CloseIcon, MenuIcon } from '../components/icons';
import { trayIconMotion, trayItemMotion, trayMotion } from '../components/trayMotion';
import { useCloseOnOutside } from '../hooks/useCloseOnOutside';
import { useLongPress } from '../hooks/useLongPress';
import { useI18n } from '../i18n/I18nProvider';
import type { MenuIconKind } from '../domain/types';

/**
 * Menu nổi ở góc phải dưới: chỉ có một nút tròn; bấm vào thì dải 4 tab trượt
 * từ nút ra bên trái, bấm lần nữa hoặc chạm ra ngoài thì trượt ngược về. Chọn tab không đóng dải.
 * Giữ tab Lịch thì thu dải và gọi `onHoldCalendar` (chia sẻ tờ lịch).
 * Icon của nút (`icon`) do Cài đặt chọn hoặc theo hình nền lịch; mặc định là bông hoa.
 */
export function TabBar({ current, onChange, onHoldCalendar, icon = 'flower' }: {
  current: Tab; onChange: (tab: Tab) => void; onHoldCalendar?: () => void; icon?: MenuIconKind;
}) {
  const { t: m } = useI18n();
  const [open, setOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  useBackHandler(open, () => setOpen(false), 'sheet');

  const holdCalendar = useLongPress(() => {
    setOpen(false);
    onHoldCalendar?.();
  });
  useCloseOnOutside(open, navRef, () => setOpen(false));

  return (
    <nav className="fnav" aria-label={m.nav.label} ref={navRef}>
      <AnimatePresence>
        {open && (
          <motion.div
            id="fnav-tabs"
            className="fnav__tabs"
            {...trayMotion}
          >
            {TABS.map((t, i) => {
              const active = t.id === current;
              return (
                <motion.button
                  key={t.id}
                  type="button"
                  className={`fnav__tab${active ? ' is-active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onChange(t.id)}
                  {...(t.id === 'calendar' ? holdCalendar : {})}
                  {...trayItemMotion(TABS.length - 1 - i)} // tab gần nút hiện trước
                >
                  <t.Icon size={26} />
                  <span className="fnav__label">{m.nav.tabs[t.id]}</span>
                </motion.button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
      <motion.button
        type="button"
        className={`fnav__toggle${open ? ' is-open' : ''}`}
        aria-label={open ? m.nav.closeMenu : m.nav.openMenu}
        aria-expanded={open}
        aria-controls="fnav-tabs"
        onClick={() => setOpen((o) => !o)}
        whileTap={{ scale: 0.9 }}
      >
        <motion.span
          key={open ? 'close' : 'menu'}
          className="fnav__toggle-icon"
          {...trayIconMotion}
        >
          {open ? <CloseIcon size={26} /> : <MenuIcon size={34} kind={icon} />}
        </motion.span>
      </motion.button>
    </nav>
  );
}
