# Sửa hôm qua + giữ nút Lịch để chia sẻ — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cho sửa (và bù) ngày hôm qua; chuyển chia sẻ lịch sang cử chỉ giữ tab Lịch.

**Architecture:** Nới khoá ngày ở tầng domain từ "chỉ hôm nay" sang "hôm nay + hôm qua", rồi thêm `YesterdayScreen` thay chỗ lưới lịch (như `FutureDayScreen`), ghép từ component của Hôm nay. Chia sẻ: `TabBar` nhận ra cử chỉ giữ, `App` giữ cờ chờ, `CalendarScreen` chụp sau khi menu đã đóng.

**Tech Stack:** React, TypeScript, Dexie, motion, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-19-edit-yesterday-design.md`

## Global Constraints

- Mốc sang ngày mới 4:00; "hôm qua" = `addDays(dayKey(now), -1)`. Hôm kia trở về trước chỉ xem.
- Chữ mới có ở cả `src/i18n/vi.ts` và `en.ts`. Không tăng `SCHEMA_VERSION`.
- Trong transaction rw không gọi hàm async đọc bảng khác: đọc trước, ghi sau.
- `sync` của `mutateDay` chỉ đụng `days` / `reminders`.
- TDD. Chỉ commit khi `npm test` và `npx tsc --noEmit` pass; không push khi chưa được yêu cầu.

## Review Focus

1. Thả tay sau khi giữ nút Lịch: cú click muộn không được đóng bảng chia sẻ hay chuyển tab (Task 4).
2. Tick nhầm rồi bỏ tick việc nhắc ở hôm qua: bản ở hôm nay phải quay lại (Task 1).
3. Đồng hồ qua 4:00 khi màn hôm qua đang mở: màn tự đóng, không sửa nhầm ngày (Task 3).
4. Bỏ tick hôm qua sau khi nó vừa đủ mốc mở dáng: dáng vẫn mở (Task 1).
5. Giữ nút Lịch từ tab khác, dữ liệu tháng chưa nạp: ảnh phải có cây, không phải lưới trống (Task 4).

---

### Task 1: Domain — sửa hôm qua

**Files:** Modify `src/domain/dayKey.ts`, `dayService.ts`, `styleUnlocks.ts`, `habitService.ts`. Test `tests/unit/domain/yesterday.test.ts` (mới), `dayService.test.ts`.

**Produces:**
- `isEditableDay(date: string, today: string): boolean` (dayKey.ts): hôm nay hoặc hôm qua.
- `EditKind = 'today-only' | 'recent' | 'note'`. `markGreeted`, `setDaySpeech` giữ `'today-only'`; mọi thao tác khác đang `'today-only'` chuyển sang `'recent'`.
- `persistUnlockedStyles(deps): Promise<void>` (styleUnlocks.ts): ghi hợp của `listUnlockedStyles` vào setting `unlockedStyles`.
- `toggleHabit(deps, id, date = dayKey(deps.now()))`; `ensureDayBug` nhận cả hôm qua.

- [ ] **Step 1:** Test đỏ trong `yesterday.test.ts`:
  - hôm qua: `addTodo`, `toggleTodo`, `editTodo`, `moveTodo`, `deleteTodo`, `setTitle`, `setRestDay`, `changePlant`, `changePot` thành công và `finalStage` tính lại; hôm kia → `LockedDayError`.
  - `setDaySpeech` hôm qua → `LockedDayError`.
  - lúc 03:00 ngày D, ngày D−2 sửa được; lúc 04:00 thì bị khoá.
  - hôm qua là ngày ra hoa thứ 10, bỏ tick → `listUnlockedStyles` vẫn có dáng đó.
  - việc nhắc ở cả hôm qua và hôm nay: tick hôm qua → `doneAt` có giá trị, bản chưa xong hôm nay mất, `finalStage` hôm nay tính lại; bỏ tick → `doneAt` null, bản hôm nay có lại đúng một lần.
  - bản hôm nay đã xong: tick/bỏ tick hôm qua không đổi nó, `doneAt` vẫn khác null.
  - sửa chữ / xoá todo nhắc ở hôm qua: `Reminder.text` và `autoToday` giữ nguyên.
  - `toggleHabit` hôm qua ghi đúng `date`; hôm kia → `LockedDayError`; `ensureDayBug` hôm qua lưu `bugId`.
- [ ] **Step 2:** `npx vitest run tests/unit/domain/yesterday.test.ts` → FAIL.
- [ ] **Step 3:** Cài đặt. Tách phần sắp `order` + `finalStage` + `updatedAt` của `mutateDay` thành `normalizeDay(day, ts)` để dùng lại khi sửa bản hôm nay trong `sync`. Với hôm qua, `mutateDay` gọi `persistUnlockedStyles` **trước** transaction. Đồng bộ chữ và `autoToday` chỉ chạy khi `date` là hôm nay.
- [ ] **Step 4:** Test cũ khoá ngày trong `dayService.test.ts` lùi thành hai ngày. `npx vitest run tests/unit/domain` → PASS.

### Task 2: Domain — bù hôm qua

**Files:** Modify `src/domain/dayService.ts`. Test `tests/unit/domain/yesterday.test.ts`.

**Produces:** `makeUpYesterday(deps: DayDeps): Promise<DayRecord>`.

- [ ] **Step 1:** Test đỏ: tạo bản ghi hôm qua với mẫu mặc định, mẫu đúng thứ **của hôm qua**, việc lên lịch và mục tiêu của hôm qua (xoá khỏi bảng chờ), `greetedAt` khác null; không thêm việc nhắc; gọi hai lần không tạo lại; chưa có ngày nào trước hôm qua → `LockedDayError`.
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** Tách thân `ensureToday` thành `createDay(deps, date, { reminders: boolean, greeted: boolean })`, giữ nguyên thứ tự gọi RNG. `ensureToday` và `makeUpYesterday` cùng gọi nó.
- [ ] **Step 4:** `npx vitest run tests/unit/domain` → PASS (các test chuỗi random cũ không đổi).

### Task 3: Màn hôm qua

**Files:** Create `src/screens/YesterdayScreen.tsx`. Modify `CalendarScreen.tsx`, `components/HabitStrip.tsx`, `today.css`, `i18n/vi.ts`, `i18n/en.ts`. Test `tests/unit/screens/YesterdayScreen.test.tsx`, `CalendarScreen.test.tsx`.

**Consumes:** Task 1, 2. **Produces:** `YesterdayScreen({ date, onBack })`, `data-testid="yesterday"`; `HabitStrip` có `onManage` tuỳ chọn (không có thì ẩn chip ＋) và gọi `toggleHabit(deps, id, date)`.

Chữ: `t.yesterday` = `{ title: 'Hôm qua' / 'Yesterday', missed: 'Hôm qua bạn chưa ghé vườn. Việc vẫn làm thì bù lại nhé!' / "You didn't visit yesterday. Did your tasks anyway? Add them back!", makeUp: 'Bù ngày hôm qua' / 'Make up yesterday' }`.

- [ ] **Step 1:** Test đỏ:
  - chạm ô hôm qua mở `yesterday`; ô hôm kia vẫn mở bảng chi tiết.
  - tick, thêm việc, sửa mục tiêu, ghi chú, tick thói quen, bật ngày nghỉ đều ghi vào bản ghi hôm qua, bản hôm nay không đổi.
  - không có bản ghi: hiện cây héo + `Bù ngày hôm qua`, DB chưa có bản ghi; bấm → hiện danh sách việc.
  - nút quay lại và Back Android về lưới lịch.
  - đồng hồ qua 4:00 → màn tự đóng.
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** Cài đặt, bố cục theo `FutureDayScreen`: trời + `PlantScene` + 3 nút (Đổi cây & chậu, Ghi chú, Ngày nghỉ), danh sách gồm `GoalInput`, `HabitStrip`, `TodoList`. Có tưới/bung lá khi tick; không có lời cây, thời tiết, Nhắc việc. Làm đủ thói quen mà chưa có `bugId` thì gọi `ensureDayBug`. `CalendarScreen` chỉ render màn khi ngày đang mở vẫn là hôm qua, `useBackHandler(..., 'screen')`.
- [ ] **Step 4:** `npx vitest run tests/unit/screens tests/unit/components` → PASS.

### Task 4: Giữ tab Lịch để chia sẻ

**Files:** Create `src/hooks/useLongPress.ts`. Modify `app/TabBar.tsx`, `app/App.tsx`, `CalendarScreen.tsx`, `calendar.css`, CSS của `fnav`, `SettingsScreen.tsx`, i18n. Test `tests/unit/hooks/useLongPress.test.tsx`, `tests/unit/components/ShareSheet.test.tsx`.

**Produces:**
- `useLongPress(onHold: () => void, ms = 500)` trả về handler pointer / click / contextmenu. Di quá 10px hoặc nhả sớm thì huỷ. Sau khi giữ đủ, nuốt cú click kế tiếp ở `window` (capture), gỡ 400ms sau `pointerup` / `pointercancel`.
- `TabBar` prop `onHoldCalendar: () => void`; `CalendarScreen` props `sharePending?: boolean`, `onShareTaken?: () => void`.

Chữ: `t.settings.shareHint` = `'Giữ nút Lịch trong menu để chia sẻ tờ lịch.'` / `'Hold the Calendar button in the menu to share your calendar.'`. Xoá `t.share.button` và `.cal__share`.

- [ ] **Step 1:** Test đỏ: giữ 500ms gọi `onHold` một lần và click sau đó không chuyển tab; nhả ở 300ms → chuyển tab, không chia sẻ; di 20px → không chia sẻ; giữ từ tab Cài đặt hoặc từ ngày tương lai → về lưới Lịch và mở bảng; click muộn lên nền mờ không đóng bảng; không còn nút `Chia sẻ lịch`; quay lại tab Lịch lần sau không tự mở bảng.
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** Cài đặt. Giữ xong thì menu đóng. `CalendarScreen` đóng màn con, chờ mọi `useLiveQuery` của tháng có giá trị, mở bảng ngay, còn `image` chờ tới khi `#fnav-tabs` đã biến mất và `.fnav__toggle-icon` đứng yên (`opacity` 1, không transform), tối đa 1 giây, rồi mới `captureScreen`. Tab Lịch có `touch-action: manipulation`, `user-select: none`, `-webkit-touch-callout: none`.
- [ ] **Step 4:** `npx vitest run tests/unit` → PASS.

### Task 5: E2E, tài liệu, soát cuối

**Files:** Modify `tests/e2e/share.spec.ts`, `layout.spec.ts`, `app.spec.ts`, `CLAUDE.md`, `docs/android.md`.

- [ ] **Step 1:** `share.spec.ts` mở bảng bằng giữ tab Lịch; vẫn so từng điểm ảnh trên 7 nền, thêm một lượt giữ từ tab Cài đặt. `layout.spec.ts`: bỏ kiểm nút cũ, thêm màn hôm qua (có bản ghi và cần bù). `app.spec.ts`: bù hôm qua → tick → tải lại → ô lịch hôm qua là `plant`.
- [ ] **Step 2:** Cập nhật `CLAUDE.md` (khoá ngày, việc nhắc, dáng, côn trùng, chạm ô lịch, chia sẻ, Back) và checklist `docs/android.md` (giữ nút trên máy thật).
- [ ] **Step 3:** Chạy cùng lúc `npx tsc --noEmit` và `npm test`; rồi `TZ=UTC npx -y node@20 node_modules/vitest/vitest.mjs run`.
- [ ] **Step 4:** Chạy riêng, không song song với việc khác: `npx playwright test --workers=100% > pw.log 2>&1` → không có test fail. Soát ảnh màn hôm qua khổ iPhone 13.
- [ ] **Step 5:** Commit; hỏi trước khi push (push = deploy).
