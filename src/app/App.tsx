import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { handleBack, useBackHandler } from './back';
import { useDeps } from './deps';
import { NavContext, type Tab } from './nav';
import { TabBar } from './TabBar';
import { dayKey } from '../domain/dayKey';
import { ensureToday } from '../domain/dayService';
import { useNow } from '../hooks/useNow';
import { useMenuIcon } from '../hooks/useCalendarBg';
import { CalendarScreen } from '../screens/CalendarScreen';
import { TodayScreen } from '../screens/TodayScreen';
import { GardenScreen } from '../screens/GardenScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { exitApp, onHardwareBack } from '../platform';

export function App() {
  const deps = useDeps();
  const todayKey = dayKey(useNow());
  const [tab, setTab] = useState<Tab>('calendar');
  /** vừa giữ nút Lịch: màn Lịch sẽ mở bảng chia sẻ rồi hạ cờ */
  const [sharePending, setSharePending] = useState(false);
  const menuIcon = useMenuIcon();
  const mainRef = useRef<HTMLElement>(null);

  // Các tab dùng chung một khung cuộn: sang tab khác thì về đầu trang (không giữ vị trí cuộn của tab cũ).
  useLayoutEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [tab]);

  // Chạy khi mở app và mỗi khi sang ngày mới (kể cả khi app để mở qua 4:00 rồi quay lại).
  useEffect(() => {
    let alive = true;
    ensureToday(deps)
      .then((day) => {
        if (alive && day.greetedAt === null) setTab('today');
      })
      .catch(console.error);
    return () => {
      alive = false;
    };
  }, [deps, todayKey]);

  // Nút Back của Android: lùi lớp trên cùng (bảng → màn con → tab Lịch), hết thì thoát app.
  useEffect(() => onHardwareBack(() => {
    if (!handleBack()) exitApp();
  }), []);
  useBackHandler(tab !== 'calendar', () => setTab('calendar'), 'tab');

  return (
    <NavContext.Provider value={setTab}>
      <div className="app">
        <main className="app__main" ref={mainRef}>
          {tab === 'calendar' && <CalendarScreen sharePending={sharePending} onShareTaken={() => setSharePending(false)} />}
          {tab === 'today' && <TodayScreen />}
          {tab === 'garden' && <GardenScreen />}
          {tab === 'settings' && <SettingsScreen />}
        </main>
        <TabBar current={tab} onChange={setTab} onHoldCalendar={() => { setTab('calendar'); setSharePending(true); }} icon={menuIcon} />
      </div>
    </NavContext.Provider>
  );
}
