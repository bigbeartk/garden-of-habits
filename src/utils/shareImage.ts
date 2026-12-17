/**
 * Vẽ ảnh chia sẻ (1080×1920) bằng canvas. Cây và cảnh nền là SVG thật đã dựng ẩn trong `stage`
 * (xem `ShareSheet`): chụp từng cái bằng cách nhúng computed style rồi vẽ như một ảnh.
 */

export interface ShareImageInput {
  /** khung dựng ẩn: `[data-share-bg] svg` là cảnh nền, `[data-share-day="<key>"] svg` là cây */
  stage: HTMLElement;
  title: string;
  weekdays: readonly string[];
  cells: ({ key: string; day: number; rest: boolean; missed: boolean; special: boolean } | null)[];
  footer: string;
  /** ảnh / GIF / video người dùng chọn làm nền */
  photo: { url: string; video: boolean } | null;
  /** mốc (ms) của animation dùng cho khung hình đứng yên */
  frameAt: number;
}

const W = 360, H = 640, SCALE = 3;
const INK = '#5B4636';
const DISPLAY = "'Baloo 2', sans-serif";
const BODY = "'Quicksand', sans-serif";

const STYLES = [
  'fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray',
  'opacity', 'display', 'visibility', 'stop-color', 'stop-opacity', 'paint-order', 'shape-rendering', 'font-family', 'font-size', 'font-weight',
];
/** chỉ chép khi có transform: chép `none` sẽ đè mất thuộc tính transform của SVG */
const TRANSFORM = ['transform', 'transform-origin', 'transform-box'];
/** trình duyệt có thể trả `url("trang#id")`: trong ảnh rời chỉ còn `#id` */
const localUrl = (v: string) => v.replace(/url\(["']?[^"')]*#([^"')]+)["']?\)/g, 'url(#$1)');

/** Đưa mọi animation CSS về cùng một mốc để khung hình không phụ thuộc lúc bấm. */
function freeze(stage: HTMLElement, at: number) {
  for (const a of stage.getAnimations?.({ subtree: true }) ?? []) {
    a.pause();
    a.currentTime = at;
  }
}

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image load failed'));
    img.src = src;
  });
}

function svgImage(svg: SVGSVGElement, width: number, height: number): Promise<HTMLImageElement> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const from = [svg, ...svg.querySelectorAll('*')];
  const to = [clone, ...clone.querySelectorAll<SVGElement>('*')];
  from.forEach((el, i) => {
    const css = getComputedStyle(el);
    const target = to[i] as SVGElement;
    const transform = css.getPropertyValue('transform');
    for (const p of transform && transform !== 'none' ? [...STYLES, ...TRANSFORM] : STYLES) {
      const v = css.getPropertyValue(p);
      if (v) target.style.setProperty(p, localUrl(v));
    }
  });
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  return load(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`);
}

/** Một khung của video nền; quá 4 giây hoặc lỗi thì thôi. */
function videoFrame(url: string): Promise<HTMLVideoElement | null> {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    const done = (r: HTMLVideoElement | null) => {
      clearTimeout(timer);
      resolve(r);
    };
    const timer = setTimeout(() => done(null), 4000);
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    // tua một chút: khung 0 của nhiều video còn đen, và iOS chỉ giải mã khung sau khi tua
    v.onloadeddata = () => {
      v.currentTime = Math.min(0.5, (v.duration || 1) / 2);
    };
    v.onseeked = () => done(v);
    v.onerror = () => done(null);
    v.src = url;
    v.load();
  });
}

function cover(ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number) {
  if (!sw || !sh) return;
  const s = Math.max(W / sw, H / sh);
  ctx.drawImage(src, (W - sw * s) / 2, (H - sh * s) / 2, sw * s, sh * s);
}

async function drawBackground(ctx: CanvasRenderingContext2D, { stage, photo }: ShareImageInput) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#FFD6DE');
  g.addColorStop(0.5, '#FFF1C1');
  g.addColorStop(1, '#CDEFE3');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  if (photo?.video) {
    const v = await videoFrame(photo.url);
    if (v) cover(ctx, v, v.videoWidth, v.videoHeight);
  } else if (photo) {
    const img = await load(photo.url);
    cover(ctx, img, img.naturalWidth, img.naturalHeight);
  } else {
    const scene = stage.querySelector<SVGSVGElement>('[data-share-bg] svg');
    if (scene) ctx.drawImage(await svgImage(scene, W * SCALE, H * SCALE), 0, 0, W, H);
  }
}

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** thẻ "sticker": bóng cứng lệch xuống + viền cocoa */
function card(ctx: CanvasRenderingContext2D, y: number, h: number, alpha = 0.95) {
  ctx.fillStyle = 'rgba(91,70,54,0.22)';
  box(ctx, 15, y + 4, W - 24, h, 20);
  ctx.fill();
  ctx.fillStyle = `rgba(255,253,251,${alpha})`;
  box(ctx, 12, y, W - 24, h, 20);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, family = BODY, color = INK) {
  ctx.font = `700 ${size}px ${family}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y, W - 40);
}

export async function renderCalendarImage(input: ShareImageInput): Promise<Blob> {
  const sample = [input.title, input.footer, ...input.weekdays].join('');
  await Promise.all([`700 26px ${DISPLAY}`, `700 14px ${BODY}`].map((f) => document.fonts?.load(f, sample)));
  freeze(input.stage, input.frameAt);

  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas');
  ctx.scale(SCALE, SCALE);
  await drawBackground(ctx, input);

  const cols = 7, gap = 3;
  const cw = (W - 40 - gap * (cols - 1)) / cols;
  const ch = cw / 0.82;
  const rows = Math.ceil(input.cells.length / cols);
  const gridH = 34 + rows * ch + (rows - 1) * gap + 8;
  // dồn lên trên, chừa phần dưới cho nhân vật của hình nền (mèo, cún, cỏ…)
  const top = 18;
  card(ctx, top, 70);
  text(ctx, input.title, W / 2, top + 26, 26, DISPLAY);
  text(ctx, input.footer, W / 2, top + 53, 14);

  const gridTop = top + 82;
  card(ctx, gridTop, gridH, 0.85);
  input.weekdays.forEach((w, i) => text(ctx, w, 20 + i * (cw + gap) + cw / 2, gridTop + 19, 11));
  for (const [i, cell] of input.cells.entries()) {
    if (!cell) continue;
    const x = 20 + (i % cols) * (cw + gap);
    const y = gridTop + 34 + Math.floor(i / cols) * (ch + gap);
    ctx.fillStyle = cell.rest ? '#E3D9FF' : cell.missed ? '#F4EFE6' : '#FFF8F0';
    box(ctx, x, y, cw, ch, 9);
    ctx.fill();
    text(ctx, String(cell.day), x + cw / 2, y + 8, 9);
    const plant = input.stage.querySelector<SVGSVGElement>(`[data-share-day="${cell.key}"] svg`);
    if (plant) {
      const pw = cw * 0.92, ph = pw * 1.2;
      ctx.drawImage(await svgImage(plant, pw * SCALE, ph * SCALE), x + (cw - pw) / 2, y + ch - ph - 1, pw, ph);
    }
    if (cell.special) text(ctx, '✨', x + cw - 7, y + 8, 9);
  }

  const brandY = gridTop + gridH + 20;
  // viền sáng quanh chữ để đọc được trên mọi nền
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,253,251,0.9)';
  ctx.font = `700 13px ${DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.strokeText('🌱 Garden of Habits', W / 2, brandY);
  text(ctx, '🌱 Garden of Habits', W / 2, brandY, 13, DISPLAY);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'));
}
