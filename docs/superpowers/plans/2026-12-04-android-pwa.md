# PWA cho Android — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bản PWA (cùng link GitHub Pages) chạy đúng chất "app Android" khi mở bằng Chrome Android / cài ra màn hình chính, bên cạnh PWA iOS và app Android (Capacitor) đã có.

**Architecture:** **Không** tách build hay link mới: một bản build, một URL, phân biệt lúc chạy bằng `webPlatform()` trong `src/platform/index.ts` (chỗ duy nhất được hỏi nền tảng). Ba bản = `native` (Capacitor) | PWA `android` | PWA `ios` (+ `desktop` khi mở trên máy tính). Màn hình chỉ hỏi `platformKind()` để đổi chữ / ẩn hiện, giống quy tắc `isNative()` hiện tại.

**Tech Stack:** React + Vite + vite-plugin-pwa (Workbox), Vitest + jsdom, Playwright (Chromium cho Android, WebKit cho iOS).

**Spec:** chưa có spec riêng; phần *Thiết kế* ngay dưới đây là spec. Sau khi chủ repo duyệt, chép sang `docs/superpowers/specs/2026-12-04-android-pwa-design.md`.

## Thiết kế (spec)

Hiện trạng: PWA đã cài được trên Chrome Android (manifest có icon maskable, `display: standalone`), nhưng:

| # | Chỗ còn "chỉ iPhone" / thiếu cho Android PWA | Hướng làm |
|---|---|---|
| 1 | Hướng dẫn cài app chỉ có bước Safari (`t.install.steps`) | 2 bộ bước: `stepsIos` / `stepsAndroid` (Chrome ⋮ → *Thêm vào màn hình chính* / *Cài đặt ứng dụng*); desktop dùng bước Android |
| 2 | Chrome có sự kiện `beforeinstallprompt` (cài một chạm) nhưng app không dùng | Bắt sự kiện, hiện nút `Cài app` ngay trong bảng hướng dẫn; đã cài (`appinstalled` / đang standalone) thì ẩn |
| 3 | **Nút / cử chỉ Back của Android trong PWA đã cài: thoát app ngay**, kể cả khi đang mở bảng, menu, màn con (PWA không có lịch sử trình duyệt) | `onHardwareBack` bản web-Android: đẩy một mục lịch sử "lính gác" (`history.pushState({goh:'back'})`), `popstate` → gọi `cb`; còn lớp để lùi thì đẩy lại lính gác; hết lớp → `exitApp()` web = `history.back()` lần nữa để Android đóng PWA. Dùng lại nguyên hệ `useBackHandler` |
| 4 | Câu "nhớ lưu vào Tệp hoặc iCloud Drive" sau khi sao lưu; "không bị **Safari** tự xoá" | Theo nền tảng: Android (PWA và app) → "Google Drive hoặc Tệp"; iOS → giữ câu cũ; câu chưa lưu bền vững: "…không bị trình duyệt tự xoá" |
| 5 | Phiên bản ghi `· Android` chỉ cho app native | `· Android` (app), `· PWA Android`, `· PWA iOS`; desktop không ghi |
| 6 | E2E chỉ chạy luồng chính bằng WebKit (`iphone-13`); Android chỉ có `layout.spec.ts` | Thêm `tests/e2e/android-pwa.spec.ts` chạy project `android-pixel` (Chromium, UA Pixel 7, 412×915): hướng dẫn cài bước Android, nút Back lùi bảng → tab → thoát |
| 7 | Tài liệu: CLAUDE.md nói "PWA cho iPhone" | Sửa CLAUDE.md + `docs/android.md`: 3 bản, bảng khác biệt, checklist soát tay PWA Android |

Không đổi: tên DB, định dạng sao lưu, manifest (đã đủ cho Android: icon maskable 512, `theme_color`), service worker, deploy (cùng job PWA). Dữ liệu của 3 bản **tách riêng** (PWA Chrome, PWA Safari, app Android mỗi bên một kho), chuyển qua Sao lưu / Khôi phục như cũ.

Ngoài phạm vi (ghi lại để quyết sau): đẩy PWA lên Play bằng TWA (đã có app Capacitor nên không cần); thông báo đẩy; `screenshots` trong manifest cho giao diện cài đặt "đẹp" của Chrome.

## Global Constraints

- Máy thấp nhất: iOS 16.4, Android 7 / Chrome & WebView ≥ 111 (`build.target` giữ nguyên).
- Chỉ `src/platform/index.ts` được đọc `navigator.userAgent`, `matchMedia('(display-mode: standalone)')`, `beforeinstallprompt`, `history`/`popstate` cho Back, và gọi Capacitor.
- Mọi chữ mới thêm vào **cả** `src/i18n/vi.ts` và `en.ts`; không viết cứng chữ Việt có dấu (test `no-hardcoded-vi` chặn).
- Label/testid đang có giữ nguyên (`Hướng dẫn cài app`, `back-btn`…); tìm trong `tests/` trước khi đổi.
- Thêm màn/bảng mới thì đăng ký `useBackHandler` và thêm vào `layout.spec.ts`.
- TDD; chỉ commit khi `npm test`, `npx tsc --noEmit`, E2E liên quan đều pass; trước khi push chạy `TZ=UTC npx -y node@20 node_modules/vitest/vitest.mjs run`.

## Review Focus

1. **Back khi PWA Android mở trong tab Chrome thường (chưa cài):** lính gác không được làm người dùng "kẹt" trong trang: hết lớp thì Back phải rời trang như bình thường. → test trong Task 2 (`hết lớp: history.back() thật, không đẩy lại lính gác`).
2. **Back bấm nhanh hai lần / lính gác bị đẩy trùng** (StrictMode mount hai lần, mở-đóng bảng liên tục): lịch sử phình ra, phải bấm Back nhiều lần mới thoát. → test Task 2 (`mount hai lần chỉ có một lính gác`).
3. **Đóng bảng bằng nút X (không qua Back)** thì lính gác vẫn còn đúng một, Back tiếp theo vẫn đi đúng lớp. → test Task 2 dùng `handleBack` thật với bảng đóng bằng tay.
4. **iPad (iPadOS báo UA Mac)** bị nhận nhầm là desktop → hiện bước Android. → test Task 1 (`MacIntel + maxTouchPoints > 1 → ios`).
5. **`beforeinstallprompt` đến trước khi React mount** (Chrome bắn sớm) → mất nút Cài. → test Task 3 (sự kiện bắn trước khi gọi `onInstallAvailable` vẫn được nhận).

---

### Task 1: Nhận diện nền tảng (`platformKind`, `isStandalone`)

**Files:**
- Modify: `src/platform/index.ts`
- Test: `tests/unit/platform/web.test.ts`, `tests/unit/platform/native.test.ts`

**Interfaces:**
- Produces:
  - `type PlatformKind = 'native' | 'android' | 'ios' | 'desktop'`
  - `platformKind(): PlatformKind` — `native` nếu `isNative()`; `ios` nếu UA có `iPhone|iPad|iPod` **hoặc** (`navigator.platform === 'MacIntel'` và `navigator.maxTouchPoints > 1`); `android` nếu UA có `Android`; còn lại `desktop`.
  - `isStandalone(): boolean` — `matchMedia('(display-mode: standalone)').matches || navigator.standalone === true`; native luôn `true`.
  - `backupHint(kind): 'drive' | 'icloud' | 'files'` — `native`/`android` → `drive`, `ios` → `icloud`, `desktop` → `files`.

- [ ] **Step 1: Test đỏ** trong `web.test.ts` (giả `navigator.userAgent` bằng `vi.spyOn(navigator, 'userAgent', 'get')`):
  - `'UA Pixel 7 → android'`; `'UA iPhone → ios'`; `'MacIntel + maxTouchPoints 5 → ios (iPad)'`; `'MacIntel + maxTouchPoints 0 → desktop'`; `'Windows Chrome → desktop'`
  - `isStandalone`: `matchMedia` trả `matches: true` → `true`; `navigator.standalone = true` → `true`; cả hai không → `false`
  - `native.test.ts`: `platformKind() === 'native'`, `isStandalone() === true`
- [ ] **Step 2:** `npx vitest run tests/unit/platform` → FAIL (`platformKind is not a function`)
- [ ] **Step 3:** Cài đặt trong `src/platform/index.ts`
- [ ] **Step 4:** `npx vitest run tests/unit/platform` → PASS
- [ ] **Step 5:** Commit `feat(platform): detect android / ios PWA`

### Task 2: Nút Back của Android trong PWA (lịch sử lính gác)

**Files:**
- Modify: `src/platform/index.ts` (`onHardwareBack`, `exitApp`)
- Test: `tests/unit/platform/web.test.ts`, `tests/unit/app/backWiring.test.tsx`

**Interfaces:**
- Consumes: `platformKind()` (Task 1)
- Produces (chữ ký không đổi, App.tsx không phải sửa): `onHardwareBack(cb): () => void`, `exitApp(): void`
  - Chỉ bật khi `platformKind() === 'android'` (PWA Android, cả lúc chưa cài); `ios`/`desktop` giữ như cũ (no-op).
  - Lắp: nếu `history.state?.goh !== 'back'` thì `history.pushState({ goh: 'back' }, '')` (không đẩy trùng). `popstate` → gọi `cb`.
  - Sau `cb`: nếu `cb` không gọi `exitApp()` thì đẩy lại lính gác. `exitApp()` web-Android: đặt cờ "đang thoát", gọi `history.back()` (rời trang / Android đóng PWA), không đẩy lại.
  - Huỷ đăng ký: gỡ listener, không động vào lịch sử.

- [ ] **Step 1: Test đỏ** `web.test.ts` (UA Android; jsdom có `history` thật, phát `popstate` bằng `window.dispatchEvent(new PopStateEvent('popstate'))`):
  - `'lắp lính gác một lần: history.state.goh === "back", length +1'`
  - `'mount hai lần chỉ có một lính gác'` (gọi `onHardwareBack` 2 lần, huỷ cái đầu → `history.length` chỉ +1)
  - `'popstate gọi cb rồi đẩy lại lính gác'`
  - `'hết lớp: cb gọi exitApp → history.back() thật, không đẩy lại lính gác'` (spy `history.back`, `pushState` không được gọi lần nữa)
  - `'UA iPhone: không đụng lịch sử'` (`pushState` không được gọi)
- [ ] **Step 2: Test đỏ** `backWiring.test.tsx`: thêm khối `describe('PWA Android')` giả UA Android, mở một bảng → phát `popstate` → bảng đóng, tab giữ nguyên; phát tiếp ở tab Lịch → `history.back` được gọi. Thêm ca **đóng bảng bằng nút X rồi Back** → về Lịch, không thoát.
- [ ] **Step 3:** `npx vitest run tests/unit/platform tests/unit/app/backWiring.test.tsx` → FAIL
- [ ] **Step 4:** Cài đặt
- [ ] **Step 5:** Chạy lại → PASS; chạy `npm test` toàn bộ
- [ ] **Step 6:** Commit `feat(platform): Android back gesture in the PWA`

### Task 3: Cài một chạm (`beforeinstallprompt`)

**Files:**
- Modify: `src/platform/index.ts`, `src/main.tsx` (gọi `captureInstallPrompt()` sớm, trước `render`)
- Test: `tests/unit/platform/web.test.ts`

**Interfaces:**
- Produces:
  - `captureInstallPrompt(): void` — nghe `beforeinstallprompt` (gọi `e.preventDefault()`, cất sự kiện) và `appinstalled` (xoá sự kiện cất). Native: no-op.
  - `onInstallAvailable(cb: (available: boolean) => void): () => void` — gọi `cb` ngay với trạng thái hiện tại, rồi mỗi khi đổi.
  - `promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'>` — gọi `prompt()` của sự kiện cất, chờ `userChoice`; dùng một lần rồi xoá.

- [ ] **Step 1: Test đỏ:** `'sự kiện bắn trước khi đăng ký vẫn được nhận'` (dispatch `beforeinstallprompt` giả có `prompt`/`userChoice` trước, rồi `onInstallAvailable` → `cb(true)`); `'appinstalled → cb(false)'`; `'promptInstall trả outcome rồi hết dùng được (lần 2 → unavailable)'`; `'không có sự kiện → unavailable'`
- [ ] **Step 2:** `npx vitest run tests/unit/platform` → FAIL
- [ ] **Step 3:** Cài đặt; gọi `captureInstallPrompt()` trong `main.tsx` chỉ khi `!isNative()`
- [ ] **Step 4:** → PASS
- [ ] **Step 5:** Commit `feat(platform): capture Chrome install prompt`

### Task 4: Giao diện Cài đặt theo nền tảng

**Files:**
- Modify: `src/screens/SettingsScreen.tsx`, `src/i18n/vi.ts`, `src/i18n/en.ts`
- Test: `tests/unit/screens/SettingsScreen.test.tsx` (PWA iOS/Android/desktop, giả UA + `matchMedia`) và `SettingsScreen.native.test.tsx` (native: `· Android`, nhắc Drive)

**Interfaces:**
- Consumes: `platformKind()`, `isStandalone()`, `backupHint()` (Task 1); `onInstallAvailable()`, `promptInstall()` (Task 3)
- Produces (khoá i18n mới, `vi` / `en`):
  - `install.stepsIos` (đổi tên từ `install.steps`), `install.stepsAndroid`:
    - vi: `['Mở trang này bằng ', ['Chrome'], ' trên điện thoại Android.']`, `['Bấm ', ['⋮'], ' ở góc phải trên.']`, `['Chọn ', ['Thêm vào màn hình chính'], ' (hoặc ', ['Cài đặt ứng dụng'], ') → ', ['Cài đặt'], '.']`, bước cuối giống iOS
    - en: `Chrome` / `⋮` / `Add to Home screen` (or `Install app`) → `Install`
  - `install.installNow`: vi `'Cài app ngay'`, en `'Install now'`
  - `install.installed`: vi `'App đã được cài trên máy này 🌱'`, en `'The app is installed on this device 🌱'`
  - `install.notPersisted`: vi `'Hãy cài app lên màn hình chính để dữ liệu không bị trình duyệt tự xoá.'` (en tương ứng, bỏ chữ Safari)
  - `settings.backupCreated(name, hint: 'drive' | 'icloud' | 'files')` (đổi tham số thứ hai từ `native: boolean`): `drive` → "Nhớ lưu vào Google Drive hoặc Tệp nhé.", `icloud` → câu iCloud cũ, `files` → "Nhớ cất file vào chỗ an toàn nhé."
  - `settings.platformTag: Record<PlatformKind, string>`: `native` `' · Android'`, `android` `' · PWA Android'`, `ios` `' · PWA iOS'`, `desktop` `''`

- [ ] **Step 1: Test đỏ:**
  - `'PWA Android: bảng hướng dẫn hiện bước Chrome'` (thấy chữ `Thêm vào màn hình chính`, không thấy `Safari`)
  - `'PWA iOS: bảng hướng dẫn hiện bước Safari'`
  - `'có sự kiện cài: nút Cài app ngay gọi promptInstall'`; `'không có: không có nút'`
  - `'đang standalone: hiện "App đã được cài", không có nút cài'`
  - `'sao lưu trên PWA Android nhắc Google Drive'`
  - `'phiên bản ghi · PWA Android'` / `'· PWA iOS'` / `'· Android'` (native)
- [ ] **Step 2:** `npx vitest run tests/unit/screens/SettingsScreen.test.tsx` → FAIL
- [ ] **Step 3:** Cài đặt; `native` vẫn ẩn nút hướng dẫn như cũ
- [ ] **Step 4:** → PASS; `npx tsc --noEmit` (bắt khoá thiếu ở `en.ts`); `npm test`
- [ ] **Step 5:** Commit `feat(settings): Android PWA install guide, one-tap install, backup hint`

### Task 5: E2E PWA Android + tài liệu

**Files:**
- Create: `tests/e2e/android-pwa.spec.ts`
- Modify `playwright.config.ts`: project `android-pixel` có `testMatch: /(layout|android-pwa)\.spec\.ts/` (3 project Android khác vẫn chỉ `layout`); project `iphone-13` / `iphone-13-chrome` thêm `testIgnore: /android-pwa\.spec\.ts/`
- Modify: `CLAUDE.md`, `docs/android.md`

- [ ] **Step 1: Test đỏ** `android-pwa.spec.ts` (`locale: 'vi-VN'`):
  - `'hướng dẫn cài app hiện bước Chrome'` (Cài đặt → `Hướng dẫn cài app` → thấy `Thêm vào màn hình chính`)
  - `'Back của Android: đóng bảng, rồi về Lịch, rồi rời trang'`: Hôm nay → mở `Ghi chú` → `page.goBack()` → bảng đóng, vẫn Hôm nay → `page.goBack()` → tab Lịch → `page.goBack()` → URL rời trang (về `about:blank` đã mở trước)
  - `'phiên bản ghi · PWA Android'`
- [ ] **Step 2:** `npx playwright test tests/e2e/android-pwa.spec.ts > pw.log 2>&1` → FAIL trước Task 2–4, PASS sau
- [ ] **Step 3:** Chạy `iphone-13` toàn bộ trên WebKit (không đổi hành vi iOS) và `layout.spec.ts` ma trận đủ máy
- [ ] **Step 4:** Tài liệu:
  - `CLAUDE.md` đầu file: "PWA todo cho iPhone" → ba bản (**PWA iOS**, **PWA Android**, **app Android**), cùng mã nguồn, cùng link PWA; mục *Android* thêm: `platformKind()` là chỗ hỏi nền tảng, Back trong PWA Android dùng lính gác lịch sử, dữ liệu 3 bản tách riêng
  - `docs/android.md`: bảng khác biệt PWA Android ⇄ app Android; checklist soát tay PWA Android trên máy thật (cài từ Chrome, Back ở mọi lớp, sao lưu → Drive, offline, cập nhật bản mới)
- [ ] **Step 5:** Commit `test(e2e): Android PWA spec; docs: three builds`

---

## Ghi chú cho người thực hiện

- Thay đổi hiệu ứng bầu trời (`SkyBackground.tsx`, `scene.css`) đang nằm chưa commit trong cây làm việc: commit hoặc cất riêng **trước** khi bắt đầu Task 1, đừng trộn vào commit của kế hoạch này.
- Máy CI/agent chậm làm vài unit/E2E test chập chờn có sẵn từ trước (`app.spec.ts:450`, `habits.spec.ts:224`, `layout.spec.ts:305`…): so với bản gốc trước khi kết luận là lỗi mới.
