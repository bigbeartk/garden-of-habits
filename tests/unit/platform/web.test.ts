import { vi } from 'vitest';
import {
  backupHint, captureInstallPrompt, exitApp, isNative, isStandalone, onAppResume, onHardwareBack, onInstallAvailable, platformKind, promptInstall,
} from '../../../src/platform';

describe('platform (web / PWA)', () => {
  it('isNative = false trong trình duyệt', () => {
    expect(isNative()).toBe(false);
  });

  it('onAppResume nghe visibilitychange + focus', () => {
    const cb = vi.fn();
    const off = onAppResume(cb);
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('focus'));
    expect(cb).toHaveBeenCalledTimes(2);
    off();
    window.dispatchEvent(new Event('focus'));
    expect(cb).toHaveBeenCalledTimes(2);
  });

  it('web không có nút Back cứng: onHardwareBack / exitApp không làm gì', () => {
    const off = onHardwareBack(() => {});
    expect(() => { off(); exitApp(); }).not.toThrow();
  });
});

const UA = {
  pixel: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

function fakeDevice(ua: string, platform = '', touch = 0) {
  for (const [k, v] of Object.entries({ userAgent: ua, platform, maxTouchPoints: touch })) {
    Object.defineProperty(navigator, k, { value: v, configurable: true });
  }
}
function resetDevice() {
  for (const k of ['userAgent', 'platform', 'maxTouchPoints']) delete (navigator as unknown as Record<string, unknown>)[k];
}

describe('platformKind / isStandalone (web)', () => {
  afterEach(() => {
    resetDevice();
    vi.restoreAllMocks();
    delete (navigator as { standalone?: boolean }).standalone;
  });

  it('UA Pixel 7 → android', () => {
    fakeDevice(UA.pixel, 'Linux armv8l', 5);
    expect(platformKind()).toBe('android');
  });
  it('UA iPhone → ios', () => {
    fakeDevice(UA.iphone, 'iPhone', 5);
    expect(platformKind()).toBe('ios');
  });
  it('MacIntel + maxTouchPoints 5 → ios (iPad)', () => {
    fakeDevice(UA.mac, 'MacIntel', 5);
    expect(platformKind()).toBe('ios');
  });
  it('MacIntel + maxTouchPoints 0 → desktop', () => {
    fakeDevice(UA.mac, 'MacIntel', 0);
    expect(platformKind()).toBe('desktop');
  });
  it('Windows Chrome → desktop', () => {
    fakeDevice(UA.windows, 'Win32', 0);
    expect(platformKind()).toBe('desktop');
  });

  it('isStandalone: display-mode standalone hoặc navigator.standalone', () => {
    const mm = vi.fn((q: string) => ({ matches: false, media: q }) as MediaQueryList);
    vi.stubGlobal('matchMedia', mm);
    expect(isStandalone()).toBe(false);
    (navigator as { standalone?: boolean }).standalone = true;
    expect(isStandalone()).toBe(true);
    delete (navigator as { standalone?: boolean }).standalone;
    mm.mockImplementation((q: string) => ({ matches: q === '(display-mode: standalone)', media: q }) as MediaQueryList);
    expect(isStandalone()).toBe(true);
    vi.unstubAllGlobals();
  });

  it('backupHint theo nền tảng', () => {
    expect(backupHint('native')).toBe('drive');
    expect(backupHint('android')).toBe('drive');
    expect(backupHint('ios')).toBe('icloud');
    expect(backupHint('desktop')).toBe('files');
  });
});

describe('nút Back trong PWA Android (lính gác lịch sử)', () => {
  const pop = () => window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
  beforeEach(() => history.replaceState(null, ''));
  afterEach(() => {
    resetDevice();
    vi.restoreAllMocks();
  });

  it('lắp lính gác một lần: history.state.goh === "back", length +1', () => {
    fakeDevice(UA.pixel, 'Linux armv8l', 5);
    const before = history.length;
    const off = onHardwareBack(() => {});
    expect(history.state).toEqual({ goh: 'back' });
    expect(history.length).toBe(before + 1);
    off();
  });

  it('mount hai lần chỉ có một lính gác', () => {
    fakeDevice(UA.pixel, 'Linux armv8l', 5);
    const before = history.length;
    onHardwareBack(() => {})();
    const off = onHardwareBack(() => {});
    expect(history.length).toBe(before + 1);
    off();
  });

  it('popstate gọi cb rồi đẩy lại lính gác', () => {
    fakeDevice(UA.pixel, 'Linux armv8l', 5);
    const cb = vi.fn();
    const off = onHardwareBack(cb);
    const push = vi.spyOn(history, 'pushState');
    pop();
    expect(cb).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith({ goh: 'back' }, '');
    off();
    pop();
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('hết lớp: cb gọi exitApp → history.back() thật, không đẩy lại lính gác', () => {
    fakeDevice(UA.pixel, 'Linux armv8l', 5);
    const off = onHardwareBack(() => exitApp());
    const push = vi.spyOn(history, 'pushState');
    const backSpy = vi.spyOn(history, 'back').mockImplementation(() => {});
    pop();
    expect(backSpy).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
    off();
  });

  it('lùi thật không rời được trang (PWA đã cài, mục gốc): lần chạm sau đặt lại lính gác, Back lại hoạt động', () => {
    fakeDevice(UA.pixel, 'Linux armv8l', 5);
    const cb = vi.fn(() => exitApp());
    const off = onHardwareBack(() => cb());
    vi.spyOn(history, 'back').mockImplementation(() => {}); // ở mục gốc: không đi đâu được
    history.replaceState(null, ''); // Back thật đã bật lính gác ra
    pop();
    expect(history.state).toBeNull(); // không đẩy lại khi đang thoát
    window.dispatchEvent(new Event('pointerdown'));
    expect(history.state).toEqual({ goh: 'back' });
    cb.mockImplementation(() => {}); // giờ có bảng đang mở: còn lớp để lùi
    history.replaceState(null, '');
    pop();
    expect(cb).toHaveBeenCalledTimes(2);
    expect(history.state).toEqual({ goh: 'back' });
    off();
  });

  it('chạm khi lính gác còn nguyên: không đẩy thêm', () => {
    fakeDevice(UA.pixel, 'Linux armv8l', 5);
    const off = onHardwareBack(() => {});
    const push = vi.spyOn(history, 'pushState');
    window.dispatchEvent(new Event('pointerdown'));
    expect(push).not.toHaveBeenCalled();
    off();
    history.replaceState(null, '');
    window.dispatchEvent(new Event('pointerdown'));
    expect(push).not.toHaveBeenCalled(); // đã huỷ: không nghe nữa
  });

  it('UA iPhone: không đụng lịch sử', () => {
    fakeDevice(UA.iphone, 'iPhone', 5);
    const push = vi.spyOn(history, 'pushState');
    const backSpy = vi.spyOn(history, 'back');
    const off = onHardwareBack(() => {});
    exitApp();
    expect(push).not.toHaveBeenCalled();
    expect(backSpy).not.toHaveBeenCalled();
    off();
  });
});

describe('cài một chạm (beforeinstallprompt của Chrome)', () => {
  function fireInstallPrompt(outcome: 'accepted' | 'dismissed' = 'accepted') {
    const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: vi.fn(async () => {}),
      userChoice: Promise.resolve({ outcome, platform: 'web' }),
    });
    window.dispatchEvent(e);
    return e;
  }
  beforeAll(() => captureInstallPrompt());
  afterEach(() => window.dispatchEvent(new Event('appinstalled'))); // xoá sự kiện cất giữa các test

  it('không có sự kiện → unavailable', async () => {
    const cb = vi.fn();
    const off = onInstallAvailable(cb);
    expect(cb).toHaveBeenLastCalledWith(false);
    expect(await promptInstall()).toBe('unavailable');
    off();
  });

  it('sự kiện bắn trước khi đăng ký vẫn được nhận', () => {
    const e = fireInstallPrompt();
    expect(e.defaultPrevented).toBe(true); // chặn băng rôn mặc định của Chrome
    const cb = vi.fn();
    const off = onInstallAvailable(cb);
    expect(cb).toHaveBeenLastCalledWith(true);
    off();
  });

  it('appinstalled → cb(false)', () => {
    fireInstallPrompt();
    const cb = vi.fn();
    const off = onInstallAvailable(cb);
    window.dispatchEvent(new Event('appinstalled'));
    expect(cb).toHaveBeenLastCalledWith(false);
    off();
  });

  it('promptInstall trả outcome rồi hết dùng được (lần 2 → unavailable)', async () => {
    const e = fireInstallPrompt('dismissed');
    const cb = vi.fn();
    const off = onInstallAvailable(cb);
    expect(await promptInstall()).toBe('dismissed');
    expect(e.prompt).toHaveBeenCalledTimes(1);
    expect(cb).toHaveBeenLastCalledWith(false);
    expect(await promptInstall()).toBe('unavailable');
    off();
  });
});
