/**
 * Chỗ DUY NHẤT trong src/ được hỏi "đang chạy app Android (Capacitor) hay PWA?".
 * Mọi tính năng viết chung cho cả hai; cái gì khác nhau giữa trình duyệt và app native thì
 * bọc thành một hàm ở đây. Plugin native được import động để bản PWA không phải tải chúng.
 */
import { Capacitor } from '@capacitor/core';
import { bytesToBase64 } from '../db/backup';

export const isNative = (): boolean => Capacitor.isNativePlatform();

/**
 * Ba bản dùng chung mã nguồn: app Android (`native`), PWA trên Android (`android`), PWA trên iPhone/iPad (`ios`);
 * mở trên máy tính là `desktop`. Màn hình chỉ dùng để đổi chữ / ẩn hiện.
 */
export type PlatformKind = 'native' | 'android' | 'ios' | 'desktop';

export function platformKind(): PlatformKind {
  if (isNative()) return 'native';
  const ua = navigator.userAgent;
  // iPadOS 13+ báo UA của Mac: phân biệt bằng màn cảm ứng
  if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}

/** Đang chạy như app cài sẵn (PWA mở từ màn hình chính, hoặc app native)? */
export function isStandalone(): boolean {
  if (isNative()) return true;
  if ((navigator as Navigator & { standalone?: boolean }).standalone === true) return true;
  return typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
}

/** Nên nhắc cất file sao lưu vào đâu. */
export function backupHint(kind: PlatformKind): 'drive' | 'icloud' | 'files' {
  if (kind === 'ios') return 'icloud';
  if (kind === 'desktop') return 'files';
  return 'drive';
}

/**
 * Đưa file cho người dùng cất đi.
 * - Android: ghi vào bộ nhớ đệm của app rồi mở menu Chia sẻ (Drive, Tệp, Zalo…).
 * - Web: menu Chia sẻ của iOS; Safari chặn (NotAllowedError) hoặc không hỗ trợ thì tải xuống.
 * Người dùng tự huỷ thì ném AbortError để nơi gọi không ghi nhận là đã lưu.
 */
export async function shareFile(file: File): Promise<void> {
  if (isNative()) return shareNative(file);
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: file.name });
      return;
    } catch (e) {
      if ((e as Error).name !== 'NotAllowedError') throw e;
    }
  }
  download(file);
}

async function shareNative(file: File) {
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([
    import('@capacitor/filesystem'),
    import('@capacitor/share'),
  ]);
  const data = bytesToBase64(await file.arrayBuffer());
  const { uri } = await Filesystem.writeFile({ path: file.name, data, directory: Directory.Cache });
  try {
    await Share.share({ title: file.name, files: [uri] });
  } catch (e) {
    if (/cancel/i.test((e as Error).message)) throw new DOMException('Đã huỷ chia sẻ', 'AbortError');
    throw e;
  }
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Mở link ngoài app (PayPal…). Android: trình duyệt của máy, không mở bên trong WebView. */
export async function openExternal(url: string): Promise<void> {
  if (isNative()) {
    const { Browser } = await import('@capacitor/browser');
    await Browser.open({ url });
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

/** Gọi `cb` mỗi khi app quay lại màn hình (để kịp sang ngày mới lúc 4:00). Trả về hàm huỷ. */
export function onAppResume(cb: () => void): () => void {
  document.addEventListener('visibilitychange', cb);
  window.addEventListener('focus', cb);
  const offNative = isNative() ? nativeListener('resume', cb) : () => {};
  return () => {
    document.removeEventListener('visibilitychange', cb);
    window.removeEventListener('focus', cb);
    offNative();
  };
}

/**
 * Nút / cử chỉ Back của Android. Trả về hàm huỷ.
 * - App native: sự kiện `backButton` của Capacitor.
 * - PWA trên Android: PWA không có lịch sử nên Back thoát app ngay, kể cả khi đang mở bảng.
 *   Đẩy một mục lịch sử "lính gác"; Back làm nó bật ra (`popstate`) → gọi `cb` rồi đẩy lại.
 *   Hết lớp thì `cb` gọi `exitApp()`: lùi thật một bước (rời trang; PWA đã cài thì về mục gốc,
 *   Back lần nữa Android đóng app).
 *   Khi lùi thật không rời được trang (PWA đã cài, đang ở mục gốc) hoặc quay lại trang bằng Tiến,
 *   lính gác không còn: **lần chạm kế tiếp đặt lại nó**, nếu không mọi lần Back sau đều đóng app
 *   kể cả khi đang mở bảng. Đẩy lúc người dùng vừa chạm cũng giúp Chrome không coi mục này là
 *   "tự thêm" để bỏ qua khi Back.
 * - iOS / máy tính: không có nút Back, không làm gì.
 */
export function onHardwareBack(cb: () => void): () => void {
  if (isNative()) return nativeListener('backButton', cb);
  if (platformKind() !== 'android') return () => {};
  const arm = () => {
    if (history.state?.goh !== SENTINEL.goh) history.pushState(SENTINEL, '');
  };
  arm();
  const onPop = () => {
    exiting = false;
    cb();
    if (!exiting) history.pushState(SENTINEL, '');
  };
  window.addEventListener('popstate', onPop);
  window.addEventListener('pointerdown', arm, true);
  return () => {
    window.removeEventListener('popstate', onPop);
    window.removeEventListener('pointerdown', arm, true);
  };
}

const SENTINEL = { goh: 'back' } as const;
let exiting = false;

export function exitApp(): void {
  if (isNative()) {
    void import('@capacitor/app').then(({ App }) => App.exitApp());
    return;
  }
  if (platformKind() !== 'android') return;
  exiting = true;
  history.back();
}

function nativeListener(event: 'resume' | 'backButton', cb: () => void): () => void {
  let removed = false;
  let remove: (() => Promise<void>) | null = null;
  void import('@capacitor/app').then(async ({ App }) => {
    const handle = await App.addListener(event as 'resume', cb);
    if (removed) void handle.remove();
    else remove = () => handle.remove();
  });
  return () => {
    removed = true;
    void remove?.();
  };
}

/**
 * Cài một chạm: Chrome (Android, máy tính) bắn `beforeinstallprompt` khi trang cài được.
 * Bắt thật sớm (trước khi React vẽ, Chrome có thể bắn ngay khi tải trang) rồi cất lại để
 * bảng Hướng dẫn cài app hiện nút "Cài app ngay". Safari không có sự kiện này.
 */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
let installEvent: InstallPromptEvent | null = null;
const installSubs = new Set<(available: boolean) => void>();
const setInstallEvent = (e: InstallPromptEvent | null) => {
  installEvent = e;
  for (const cb of installSubs) cb(e !== null);
};

export function captureInstallPrompt(): void {
  if (isNative()) return;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    setInstallEvent(e as InstallPromptEvent);
  });
  window.addEventListener('appinstalled', () => setInstallEvent(null));
}

/** Gọi `cb` ngay với trạng thái hiện tại, rồi mỗi khi đổi. Trả về hàm huỷ. */
export function onInstallAvailable(cb: (available: boolean) => void): () => void {
  installSubs.add(cb);
  cb(installEvent !== null);
  return () => {
    installSubs.delete(cb);
  };
}

export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const e = installEvent;
  if (!e) return 'unavailable';
  setInstallEvent(null); // mỗi sự kiện chỉ dùng được một lần
  await e.prompt();
  return (await e.userChoice).outcome;
}

/** Khung app native: ẩn màn chờ khi React đã vẽ (thanh hệ thống cấu hình ở capacitor.config.ts). */
export async function setupNativeShell(): Promise<void> {
  if (!isNative()) return;
  const { SplashScreen } = await import('@capacitor/splash-screen');
  requestAnimationFrame(() => void SplashScreen.hide());
}
