/** Minimal canvas line chart (SPEC §7: "plain canvas"); no dependency. */
import { h } from './dom';

export interface Series {
  label: string;
  color: string;
  points: { x: number; y: number | null }[];
}

export interface ChartOptions {
  title: string;
  yMin?: number;
  yMax?: number;
  yFormat?: (v: number) => string;
  height?: number;
}

export function lineChart(series: readonly Series[], o: ChartOptions): HTMLElement {
  const canvas = h('canvas', { class: 'chart' }) as HTMLCanvasElement;
  const legend = h(
    'div',
    { class: 'chart-legend' },
    series.map((s) => h('span', {}, h('i', { style: `background:${s.color}` }), s.label)),
  );
  const wrap = h('div', { class: 'chart-wrap' }, h('h3', {}, o.title), canvas, legend);
  const draw = () => drawChart(canvas, series, o);
  requestAnimationFrame(draw);
  new ResizeObserver(draw).observe(canvas);
  return wrap;
}

function drawChart(canvas: HTMLCanvasElement, series: readonly Series[], o: ChartOptions): void {
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth || 600;
  const H = o.height ?? 220;
  canvas.style.height = `${H}px`;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);
  const pts = series.flatMap((s) => s.points.filter((p) => p.y !== null)) as { x: number; y: number }[];
  ctx.fillStyle = '#7a7f87';
  ctx.font = '12px ui-monospace, monospace';
  if (pts.length === 0) {
    ctx.fillText('No data yet', 10, H / 2);
    return;
  }
  const pad = { l: 46, r: 10, t: 10, b: 24 };
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs) === x0 ? x0 + 1 : Math.max(...xs);
  const y0 = o.yMin ?? Math.min(...ys);
  let y1 = o.yMax ?? Math.max(...ys);
  if (y1 === y0) y1 = y0 + 1;
  const X = (x: number) => pad.l + ((x - x0) / (x1 - x0)) * (W - pad.l - pad.r);
  const Y = (y: number) => H - pad.b - ((y - y0) / (y1 - y0)) * (H - pad.t - pad.b);
  const fmt = o.yFormat ?? ((v: number) => v.toFixed(0));

  ctx.strokeStyle = '#2f3237';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const v = y0 + ((y1 - y0) * i) / 4;
    const y = Y(v);
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(W - pad.r, y);
    ctx.stroke();
    ctx.fillText(fmt(v), 4, y + 4);
  }
  const d0 = new Date(x0).toLocaleDateString();
  const d1 = new Date(x1).toLocaleDateString();
  ctx.fillText(d0, pad.l, H - 6);
  ctx.fillText(d1, W - pad.r - ctx.measureText(d1).width, H - 6);

  for (const s of series) {
    ctx.strokeStyle = s.color;
    ctx.fillStyle = s.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    let pen = false;
    for (const p of s.points) {
      if (p.y === null) {
        pen = false;
        continue;
      }
      const x = X(p.x);
      const y = Y(p.y);
      if (pen) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
      pen = true;
    }
    ctx.stroke();
    for (const p of s.points) {
      if (p.y === null) continue;
      ctx.beginPath();
      ctx.arc(X(p.x), Y(p.y), 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
