// 构建 → vite preview → 用本机 Chrome 截取各 Tab 页面（浅色 / 深色 × 两种尺寸）
// 本脚本仅验证当前脚手架可视化外观；记账业务页面截图场景由后续子任务按需扩展
import { execSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const PORT = 4280;
const ORIGIN = `http://localhost:${PORT}`;
const APP_URL = `${ORIGIN}/mustBuy/`;
const OUT_DIR = 'screenshots';
const SIZES = [
  { width: 375, height: 812 },
  { width: 430, height: 932 },
];
const THEMES = ['light', 'dark'];
const TABS = ['首页', '统计', '账户', '设置'];

async function waitForServer(url, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // 服务尚未就绪
    }
    await delay(200);
  }
  throw new Error(`预览服务未在 ${timeoutMs}ms 内启动`);
}

async function assertNoOverflow(page, name) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  if (scrollWidth > innerWidth) throw new Error(`${name} 出现横向溢出：${scrollWidth} > ${innerWidth}`);
}

async function shoot(page, size, theme, name) {
  await page.evaluate(() => document.fonts.ready);
  await delay(200);
  await assertNoOverflow(page, `${size.width}-${theme}-${name}`);
  await page.screenshot({ path: `${OUT_DIR}/${size.width}-${theme}-${name}.png` });
}

async function captureSet(browser, size, theme) {
  const context = await browser.newContext({
    viewport: size,
    deviceScaleFactor: 2,
    colorScheme: theme,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
  });
  const page = await context.newPage();
  await page.goto(APP_URL);
  await page.waitForSelector('.tabbar');

  for (const label of TABS) {
    await page.getByRole('button', { name: label }).click();
    await shoot(page, size, theme, label);
  }

  await context.close();
}

async function main() {
  execSync('npm run build', { stdio: 'inherit' });
  mkdirSync(OUT_DIR, { recursive: true });
  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    await waitForServer(APP_URL);
    for (const size of SIZES) {
      for (const theme of THEMES) {
        await captureSet(browser, size, theme);
        process.stdout.write(`已截图 ${size.width} ${theme}\n`);
      }
    }
  } finally {
    await browser.close();
    server.kill();
  }
}

main().catch((err) => {
  process.stderr.write(`${err.stack ?? err}\n`);
  process.exit(1);
});
