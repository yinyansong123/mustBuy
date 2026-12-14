// 一次性脚本：用本机 Chrome 将 SVG 图标渲染为 PNG，输出到 public/
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const PAPER = '#F7F5F0';
const INK = '#1F2A24';
const ACCENT = '#E2A33B';
const OUT_DIR = new URL('../public/', import.meta.url);

// 圆角方形「账本卡片」+ 琥珀色对勾；safe 为内容缩放比例，maskable 需留出安全区
function iconSvg(safe) {
  const s = safe;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <filter id="rough"><feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="5"/>
      <feDisplacementMap in="SourceGraphic" scale="5"/></filter>
  </defs>
  <rect width="512" height="512" fill="${PAPER}"/>
  <g transform="translate(256 256) scale(${s}) translate(-256 -256)" filter="url(#rough)">
    <rect x="96" y="128" width="320" height="256" rx="44" fill="${PAPER}" stroke="${INK}" stroke-width="24"/>
    <line x1="132" y1="206" x2="380" y2="206" stroke="${INK}" stroke-width="12" stroke-linecap="round" opacity="0.35"/>
    <path d="M 168 282 L 226 338 L 352 224" fill="none" stroke="${ACCENT}" stroke-width="36" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;
}

const TARGETS = [
  { file: 'icon-192.png', size: 192, safe: 1.15 },
  { file: 'icon-512.png', size: 512, safe: 1.15 },
  { file: 'maskable-512.png', size: 512, safe: 0.82 },
  { file: 'apple-touch-icon.png', size: 180, safe: 1.08 },
];

// 以 512 视口绘制，再用 deviceScaleFactor 缩放到目标尺寸，避免小视口布局异常
async function render(browser, { file, size, safe }) {
  const page = await browser.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: size / 512 });
  try {
    await page.setContent(`<html><body style="margin:0;line-height:0">${iconSvg(safe)}</body></html>`);
    const png = await page.screenshot({ clip: { x: 0, y: 0, width: 512, height: 512 } });
    await writeFile(fileURLToPath(new URL(file, OUT_DIR)), png);
  } finally {
    await page.close();
  }
}

const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const target of TARGETS) {
    await render(browser, target);
  }
} finally {
  await browser.close();
}
