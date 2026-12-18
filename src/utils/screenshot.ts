/**
 * Chụp màn hình app thành PNG: đọc từng phần tử đang hiện (vị trí, computed style, chữ, SVG) rồi vẽ lại lên canvas
 * đúng cỡ điểm ảnh của máy. Trình duyệt không cho web chụp màn hình thật; foreignObject thì hay sai trên Safari.
 * Chỉ hỗ trợ những CSS mà màn Lịch dùng (nền màu / gradient dọc / ảnh cover, viền đều, bo góc, bóng, kính mờ, chữ, SVG,
 * video). Thêm kiểu CSS mới vào màn Lịch thì bổ sung ở đây; `tests/e2e/share.spec.ts` so từng điểm ảnh sẽ báo lệch.
 */

type Ctx = CanvasRenderingContext2D;
type Paint = (ctx: Ctx) => void;
interface Box { x: number; y: number; w: number; h: number }
interface Shadow { color: string; x: number; y: number; blur: number; spread: number }

const SVG_STYLES = [
  'fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray',
  'opacity', 'display', 'visibility', 'stop-color', 'stop-opacity', 'paint-order', 'shape-rendering', 'font-family', 'font-size', 'font-weight',
];
/** chỉ chép khi có transform: chép `none` sẽ đè mất thuộc tính transform của SVG */
const TRANSFORM = ['transform', 'transform-origin', 'transform-box'];
/** trình duyệt có thể trả `url("trang#id")`: trong ảnh rời chỉ còn `#id` */
const localUrl = (v: string) => v.replace(/url\(["']?[^"')]*#([^"')]+)["']?\)/g, 'url(#$1)');
/** bóng được vẽ từ một hình nằm ngoài ảnh, chỉ phần bóng rơi vào trong */
const FAR = 10_000;

const visibleColor = (c: string) => c !== 'transparent' && !/,\s*0\)$/.test(c);

function parseShadows(value: string): Shadow[] {
  if (!value || value === 'none') return [];
  return value.split(/,(?![^(]*\))/).filter((s) => !s.includes('inset')).map((s) => {
    const color = s.match(/rgba?\([^)]*\)/)?.[0] ?? '#000';
    const [x = 0, y = 0, blur = 0, spread = 0] = (s.replace(color, '').match(/-?[\d.]+px/g) ?? []).map(parseFloat);
    return { color, x, y, blur, spread };
  }).reverse(); // bóng khai báo đầu nằm trên cùng
}

function rounded(ctx: Ctx, { x, y, w, h }: Box, radius: number) {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function cover(ctx: Ctx, src: CanvasImageSource, sw: number, sh: number, b: Box) {
  if (!sw || !sh) return;
  const s = Math.max(b.w / sw, b.h / sh);
  ctx.save();
  ctx.beginPath();
  ctx.rect(b.x, b.y, b.w, b.h);
  ctx.clip();
  ctx.drawImage(src, b.x + (b.w - sw * s) / 2, b.y + (b.h - sh * s) / 2, sw * s, sh * s);
  ctx.restore();
}

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image load failed'));
    img.src = src;
  });
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas');
  return [canvas, ctx];
}

/** Làm mờ kiểu Gauss bằng 3 lượt trung bình trượt (Safari không có `ctx.filter`), rồi tăng độ đậm màu. */
function blurSaturate(img: ImageData, sigma: number, saturate: number) {
  const { width: w, height: h, data } = img;
  const r = Math.max(1, Math.round((sigma * 3 * Math.sqrt(2 * Math.PI)) / 8));
  let src = Float32Array.from(data);
  let out = new Float32Array(src.length);
  const pass = (lines: number, n: number, lineStep: number, step: number) => {
    for (let l = 0; l < lines; l++) {
      for (let c = 0; c < 3; c++) {
        const at = (i: number) => src[l * lineStep + Math.min(n - 1, Math.max(0, i)) * step + c];
        let sum = 0;
        for (let i = -r; i <= r; i++) sum += at(i);
        for (let i = 0; i < n; i++) {
          out[l * lineStep + i * step + c] = sum / (2 * r + 1);
          sum += at(i + r + 1) - at(i - r);
        }
      }
    }
    [src, out] = [out, src];
  };
  for (let k = 0; k < 3; k++) {
    pass(h, w, w * 4, 4);
    pass(w, h, 4, w * 4);
  }
  for (let i = 0; i < data.length; i += 4) {
    const grey = 0.213 * src[i] + 0.715 * src[i + 1] + 0.072 * src[i + 2];
    for (let c = 0; c < 3; c++) data[i + c] = grey + (src[i + c] - grey) * saturate;
    data[i + 3] = 255;
  }
}

/** Giữ nguyên khung hình SMIL đang hiện: chép giá trị đang chạy vào bản sao rồi bỏ thẻ animate. */
function freezeSmil(from: Element, to: Element) {
  const transform = from.querySelector(':scope > animateTransform') && (from as SVGGraphicsElement).transform?.animVal;
  if (transform) {
    let m = new DOMMatrix();
    for (let i = 0; i < transform.numberOfItems; i++) m = m.multiply(DOMMatrix.fromMatrix(transform.getItem(i).matrix));
    to.setAttribute('transform', `matrix(${[m.a, m.b, m.c, m.d, m.e, m.f].join(' ')})`);
  }
  const values = from.querySelector(':scope > animate[attributeName="values"]') && (from as SVGFEColorMatrixElement).values?.animVal;
  if (values) to.setAttribute('values', Array.from({ length: values.numberOfItems }, (_, i) => values.getItem(i).value).join(' '));
}

/** SVG đang hiện → ảnh rời (nhúng computed style); `box` là chỗ đặt ảnh, rộng hơn `b` khi hình được phép tràn khung. */
function svgSource(svg: SVGSVGElement, b: Box, dpr: number): { src: string; box: Box } {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const from = [svg, ...svg.querySelectorAll('*')];
  const to = [clone, ...clone.querySelectorAll<SVGElement>('*')];
  from.forEach((el, i) => {
    const css = getComputedStyle(el);
    const target = to[i] as SVGElement;
    freezeSmil(el, target);
    const transform = css.getPropertyValue('transform');
    // transform của chính <svg> đã nằm trong `b`
    for (const p of i > 0 && transform && transform !== 'none' ? [...SVG_STYLES, ...TRANSFORM] : SVG_STYLES) {
      const v = css.getPropertyValue(p);
      if (v) target.style.setProperty(p, localUrl(v));
    }
    // filter dạng hàm (đèn RGB của nền gaming); dạng url(#…) đã nằm sẵn ở thuộc tính
    const filter = css.getPropertyValue('filter');
    if (filter && filter !== 'none' && !filter.includes('url(')) target.style.setProperty('filter', filter);
    // chữ trong SVG vẽ riêng: ảnh rời không dùng được font của trang
    if (el.tagName === 'text') target.style.setProperty('display', 'none');
  });
  clone.querySelectorAll('animate, animateTransform').forEach((a) => a.remove());
  // đặt SVG vào một khung ngoài có cạnh nguyên điểm ảnh, nếu không trình duyệt làm tròn cỡ ảnh và hình bị nhoè / lệch
  const spill = getComputedStyle(svg).overflow === 'visible';
  const mx = spill ? b.w / 4 : 0, my = spill ? b.h / 4 : 0;
  const left = Math.floor((b.x - mx) * dpr), top = Math.floor((b.y - my) * dpr);
  const width = Math.ceil((b.x + b.w + mx) * dpr) - left, height = Math.ceil((b.y + b.h + my) * dpr) - top;
  const place = { x: b.x * dpr - left, y: b.y * dpr - top, width: b.w * dpr, height: b.h * dpr };
  for (const [k, v] of Object.entries(place)) clone.setAttribute(k, String(v));
  clone.style.setProperty('overflow', spill ? 'visible' : 'hidden');
  const inner = new XMLSerializer().serializeToString(clone);
  const outer = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${inner}</svg>`;
  return {
    src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(outer)}`,
    box: { x: left / dpr, y: top / dpr, w: width / dpr, h: height / dpr },
  };
}

/** Chữ của một text node, tách theo dòng đang hiện. */
function textLines(node: Text): { text: string; rect: DOMRect }[] {
  const range = document.createRange();
  range.selectNodeContents(node);
  const rects = [...range.getClientRects()].filter((r) => r.width > 0);
  if (rects.length <= 1) return rects.map((rect) => ({ text: node.data.trim(), rect }));
  const lines: { text: string; rect: DOMRect }[] = [];
  for (let i = 0; i < node.data.length; i++) {
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    const rect = range.getBoundingClientRect();
    const last = lines.at(-1);
    if (last && Math.abs(last.rect.top - rect.top) < 2) last.text += node.data[i];
    else if (rect.width) lines.push({ text: node.data[i], rect });
  }
  return lines;
}

/**
 * Chụp `root` (phủ cả khung nhìn). Phần đọc DOM chạy đồng bộ trước `await` đầu tiên, nên ảnh là đúng khung hình
 * lúc gọi, kể cả nền đang chuyển động. `skip`: selector các phần không chụp.
 */
export async function captureScreen(root: HTMLElement, skip = ''): Promise<Blob> {
  const dpr = window.devicePixelRatio || 1;
  const W = window.innerWidth, H = window.innerHeight;
  const pending: Promise<unknown>[] = [];
  const snap = (v: number) => Math.round(v * dpr) / dpr;
  const boxOf = (el: Element): Box => {
    const r = el.getBoundingClientRect();
    const x = snap(r.left), y = snap(r.top);
    return { x, y, w: snap(r.right) - x, h: snap(r.bottom) - y };
  };

  const shadowed = (ctx: Ctx, s: Shadow, draw: () => void) => {
    ctx.save();
    // độ lệch / độ mờ của bóng canvas tính theo điểm ảnh, không theo scale
    ctx.shadowColor = s.color;
    ctx.shadowBlur = s.blur * dpr;
    ctx.shadowOffsetX = (s.x + FAR) * dpr;
    ctx.shadowOffsetY = s.y * dpr;
    draw();
    ctx.restore();
  };

  function paintBox(css: CSSStyleDeclaration, b: Box, out: Paint[]): boolean {
    const radius = css.borderTopLeftRadius.endsWith('%') ? (parseFloat(css.borderTopLeftRadius) / 100) * Math.min(b.w, b.h) : parseFloat(css.borderTopLeftRadius) || 0;
    const border = css.borderTopStyle === 'none' ? 0 : parseFloat(css.borderTopWidth) || 0;
    const before = out.length;
    for (const s of parseShadows(css.boxShadow)) {
      out.push((ctx) => {
        ctx.save();
        ctx.beginPath(); // bóng không hiện dưới nền trong suốt của chính khối
        ctx.rect(0, 0, W, H);
        rounded(ctx, b, radius);
        ctx.clip('evenodd');
        shadowed(ctx, s, () => {
          ctx.beginPath();
          rounded(ctx, { x: b.x - s.spread - FAR, y: b.y - s.spread, w: b.w + 2 * s.spread, h: b.h + 2 * s.spread }, radius + s.spread);
          ctx.fillStyle = '#000';
          ctx.fill();
        });
        ctx.restore();
      });
    }
    const filter = css.backdropFilter || css.getPropertyValue('-webkit-backdrop-filter');
    const blur = parseFloat(filter?.match(/blur\(([\d.]+)px/)?.[1] ?? '0');
    if (blur) {
      const saturate = parseFloat(filter.match(/saturate\(([\d.]+)/)?.[1] ?? '1');
      out.push((ctx) => {
        const [small, sctx] = makeCanvas(b.w, b.h); // 1 điểm ảnh / px là đủ cho phần đã mờ
        sctx.drawImage(ctx.canvas, b.x * dpr, b.y * dpr, b.w * dpr, b.h * dpr, 0, 0, small.width, small.height);
        const data = sctx.getImageData(0, 0, small.width, small.height);
        blurSaturate(data, blur, saturate);
        sctx.putImageData(data, 0, 0);
        ctx.save();
        ctx.beginPath();
        rounded(ctx, b, radius);
        ctx.clip();
        ctx.drawImage(small, b.x, b.y, b.w, b.h);
        ctx.restore();
      });
    }
    const color = css.backgroundColor;
    if (visibleColor(color)) {
      out.push((ctx) => {
        ctx.beginPath();
        rounded(ctx, b, radius);
        ctx.fillStyle = color;
        ctx.fill();
      });
    }
    const image = css.backgroundImage;
    if (image.startsWith('linear-gradient')) {
      const stops = [...image.matchAll(/(rgba?\([^)]+\)|#[\da-f]+)\s*([\d.]+%)?/gi)];
      out.push((ctx) => {
        const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
        stops.forEach(([, c, at], i) => g.addColorStop(at ? parseFloat(at) / 100 : i / (stops.length - 1), c));
        ctx.beginPath();
        rounded(ctx, b, radius);
        ctx.fillStyle = g;
        ctx.fill();
      });
    } else if (image.startsWith('url(')) {
      let img: HTMLImageElement | null = null;
      pending.push(load(image.slice(4, -1).replace(/^["']|["']$/g, '')).then((i) => { img = i; }));
      out.push((ctx) => cover(ctx, img!, img!.naturalWidth, img!.naturalHeight, b));
    }
    if (border && visibleColor(css.borderTopColor)) {
      const line = css.borderTopColor;
      out.push((ctx) => {
        ctx.beginPath();
        rounded(ctx, b, radius);
        rounded(ctx, { x: b.x + border, y: b.y + border, w: b.w - 2 * border, h: b.h - 2 * border }, radius - border);
        ctx.fillStyle = line;
        ctx.fill('evenodd');
      });
    }
    return out.length > before;
  }

  function paintText(node: Text, css: CSSStyleDeclaration, out: Paint[]) {
    const font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    const { color } = css;
    const shadows = parseShadows(css.textShadow);
    for (const { text, rect } of textLines(node)) {
      const { left, top } = rect;
      out.push((ctx) => {
        ctx.font = font;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = color;
        const y = snap(top + Math.round(ctx.measureText(text).fontBoundingBoxAscent));
        for (const s of shadows) shadowed(ctx, s, () => ctx.fillText(text, left - FAR, y));
        ctx.fillText(text, left, y);
      });
    }
  }

  function paintSvg(svg: SVGSVGElement, out: Paint[]) {
    const r = svg.getBoundingClientRect();
    const { src, box } = svgSource(svg, { x: snap(r.left), y: snap(r.top), w: r.width, h: r.height }, dpr);
    let img: HTMLImageElement | null = null;
    pending.push(load(src).then((i) => { img = i; }));
    out.push((ctx) => ctx.drawImage(img!, box.x, box.y, box.w, box.h));
    svg.querySelectorAll('text').forEach((el) => {
      const css = getComputedStyle(el);
      const m = el.getScreenCTM();
      if (!m) return;
      const font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
      const { fill, opacity } = css;
      const x = el.x.baseVal.getItem(0).value, y = el.y.baseVal.getItem(0).value;
      const value = el.textContent ?? '';
      out.push((ctx) => {
        ctx.save();
        ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
        ctx.globalAlpha *= Number(opacity);
        ctx.font = font;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = fill;
        ctx.fillText(value, x, y);
        ctx.restore();
      });
    });
  }

  function paintElement(el: Element, out: Paint[]) {
    if (skip && el.matches(skip)) return;
    const css = getComputedStyle(el);
    if (css.display === 'none' || css.visibility === 'hidden') return;
    if (el instanceof SVGSVGElement) {
      paintSvg(el, out);
      return;
    }
    const b = boxOf(el);
    if (el instanceof HTMLVideoElement) {
      const [still, sctx] = makeCanvas(b.w * dpr, b.h * dpr);
      cover(sctx, el, el.videoWidth, el.videoHeight, { x: 0, y: 0, w: still.width, h: still.height });
      out.push((ctx) => ctx.drawImage(still, b.x, b.y, b.w, b.h));
      return;
    }
    const own: Paint[] = [];
    const hasBox = paintBox(css, b, own);
    const inner: Paint[] = [];
    for (const node of el.childNodes) {
      if (node instanceof Text) {
        if (node.data.trim()) paintText(node, css, inner);
      } else if (node instanceof Element) paintElement(node, inner);
    }
    if (css.overflowX !== 'visible' && inner.length) {
      const radius = css.borderTopLeftRadius.endsWith('%') ? Math.max(b.w, b.h) : parseFloat(css.borderTopLeftRadius) || 0;
      own.push((ctx) => {
        ctx.save();
        ctx.beginPath();
        rounded(ctx, b, radius);
        ctx.clip();
        inner.forEach((p) => p(ctx));
        ctx.restore();
      });
    } else own.push(...inner);

    const opacity = Number(css.opacity);
    if (opacity >= 1 || Number.isNaN(opacity)) out.push(...own);
    else {
      out.push((ctx) => {
        ctx.save();
        ctx.globalAlpha *= opacity;
        if (!hasBox) own.forEach((p) => p(ctx));
        else {
          // nền, viền, icon chồng lên nhau: vẽ ra lớp riêng rồi mới làm mờ cả khối
          const [layer, lctx] = makeCanvas(W * dpr, H * dpr);
          lctx.scale(dpr, dpr);
          own.forEach((p) => p(lctx));
          ctx.drawImage(layer, 0, 0, W, H);
        }
        ctx.restore();
      });
    }
  }

  const paints: Paint[] = [];
  const page = getComputedStyle(document.body).backgroundColor;
  paintElement(root, paints);

  await Promise.all(pending);
  const [canvas, ctx] = makeCanvas(W * dpr, H * dpr);
  ctx.scale(dpr, dpr);
  ctx.fillStyle = visibleColor(page) ? page : '#fff';
  ctx.fillRect(0, 0, W, H);
  paints.forEach((p) => p(ctx));
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))), 'image/png'));
}
