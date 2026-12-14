// 统计页 + 账户页端到端冒烟验证：新建 2 个账户 → 记 4 笔跨分类/跨账户的收支交易 →
// 断言账户页余额、总资产，与统计页的分类占比、占比条宽度、分类明细 Sheet、月份切换、近 6 个月趋势摘要，
// 均与手工用 domain.accountBalanceCents / totalAssetsCents / monthCategoryBreakdown 算出的结果一致。
// 用于验证子任务 4/6（统计页 + 账户页）。
import { execSync, spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const PORT = 4290;
const ORIGIN = `http://localhost:${PORT}`;
const APP_URL = `${ORIGIN}/mustBuy/`;

function assert(condition, message) {
  if (!condition) throw new Error(`断言失败：${message}`);
}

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

/** 通过账户页表单新建一个账户 */
async function createAccount(page, { name, iconLabel, colorLabel, typeLabel, balance }) {
  await page.getByRole('button', { name: '＋ 新建账户' }).click();
  await page.waitForSelector('.sheet[aria-label="新建账户"]');
  await page.locator('.accounts-name-input').fill(name);
  if (iconLabel) await page.getByRole('button', { name: iconLabel, exact: true }).click();
  if (colorLabel) await page.getByRole('radio', { name: colorLabel }).click();
  if (typeLabel) await page.getByRole('radio', { name: typeLabel, exact: true }).click();
  if (balance !== undefined) await page.locator('.accounts-balance-input').fill(balance);
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await page.waitForSelector('.sheet[aria-label="新建账户"]', { state: 'detached' });
}

/** 切到首页、打开记一笔（首次无交易时走空状态入口「记第一笔」，之后走悬浮按钮）并保存一笔交易
 *  注意：首页本身也有一个同名「切换支出或收入占比」分段控件，记一笔 Sheet 打开后两者同时在 DOM 中，
 *  所以这里的操作统一限定在记一笔 Sheet（dialog）范围内，避免选择器歧义。 */
async function recordTransaction(page, { type = '支出', amountDigits, category, account }) {
  await page.getByRole('button', { name: '首页' }).click();
  const fab = page.locator('.home-fab');
  const firstEntryButton = page.getByText('记第一笔');
  await Promise.race([fab.waitFor(), firstEntryButton.waitFor()]);
  if (await fab.isVisible()) {
    await fab.click();
  } else {
    await firstEntryButton.click();
  }
  const sheet = page.getByRole('dialog', { name: '记一笔' });
  await sheet.waitFor();
  if (type !== '支出') {
    await sheet.getByRole('radio', { name: type, exact: true }).click();
  }
  for (const key of amountDigits) {
    await sheet.getByRole('button', { name: key, exact: true }).click();
  }
  if (category) {
    await sheet.getByRole('radio', { name: new RegExp(category) }).click();
  }
  await sheet.getByRole('radio', { name: new RegExp(account) }).click();
  await sheet.locator('.numpad-done').click();
  await page.waitForSelector('.sheet[aria-label="记一笔"]', { state: 'detached' });
}

async function main() {
  execSync('npm run build', { stdio: 'inherit' });
  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    await waitForServer(APP_URL);
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      serviceWorkers: 'block',
      locale: 'zh-CN',
    });
    const page = await context.newPage();
    await page.goto(APP_URL);
    await page.waitForSelector('.tabbar');

    // 1. 账户页：空状态
    await page.getByRole('button', { name: '账户' }).click();
    await page.waitForSelector('.accounts-empty');
    process.stdout.write('✓ 账户页空状态展示正确\n');

    // 2. 新建现金账户「测试钱包」，起始余额默认 0
    await createAccount(page, { name: '测试钱包', iconLabel: '选择图标 💵' });
    await page.waitForSelector('.accounts-card');
    let walletCard = page.locator('.accounts-card', { hasText: '测试钱包' });
    assert(await walletCard.locator('.amount').first().innerText().then((t) => t.includes('0.00')), '测试钱包初始余额应为 ¥0.00');

    // 3. 新建信用卡账户「测试信用卡」，起始余额 -50.00（表示已有欠款）
    await createAccount(page, {
      name: '测试信用卡',
      iconLabel: '选择图标 💳',
      colorLabel: '颜色 terracotta',
      typeLabel: '信用卡',
      balance: '-50.00',
    });
    const creditCard = page.locator('.accounts-card', { hasText: '测试信用卡' });
    assert(await creditCard.getByText('欠款').isVisible(), '测试信用卡起始为负余额应展示「欠款」');
    assert(await creditCard.innerText().then((t) => t.includes('50.00')), '测试信用卡初始欠款应为 ¥50.00');
    process.stdout.write('✓ 两个测试账户已创建，初始余额展示正确\n');

    // 4. 记 4 笔交易：餐饮 128.50（钱包）、交通 50.00（钱包）、工资收入 2000.00（钱包）、餐饮 30.00（信用卡）
    await recordTransaction(page, { amountDigits: ['1', '2', '8', '小数点', '5', '0'], category: '餐饮', account: '测试钱包' });
    await recordTransaction(page, { amountDigits: ['5', '0'], category: '交通', account: '测试钱包' });
    await recordTransaction(page, { type: '收入', amountDigits: ['2', '0', '0', '0'], category: '工资', account: '测试钱包' });
    await recordTransaction(page, { amountDigits: ['3', '0'], category: '餐饮', account: '测试信用卡' });
    process.stdout.write('✓ 已记录 4 笔交易\n');

    // 5. 账户页：手工核算的余额应与 UI 展示一致
    //    测试钱包 = 0 + 2000 − 128.50 − 50.00 = 1821.50；测试信用卡 = −50.00 − 30.00 = −80.00（欠款）
    //    总资产（仅统计未归档账户）= 1821.50 − 80.00 = 1741.50
    await page.getByRole('button', { name: '账户' }).click();
    walletCard = page.locator('.accounts-card', { hasText: '测试钱包' });
    const walletText = await walletCard.innerText();
    assert(walletText.includes('1,821.50'), `测试钱包余额应为 ¥1,821.50，实际：\n${walletText}`);
    const creditText = await page.locator('.accounts-card', { hasText: '测试信用卡' }).innerText();
    assert(creditText.includes('欠款') && creditText.includes('80.00'), `测试信用卡应展示欠款 ¥80.00，实际：\n${creditText}`);
    const totalText = await page.locator('.accounts-summary').innerText();
    assert(totalText.includes('1,741.50'), `总资产应为 ¥1,741.50，实际：\n${totalText}`);
    process.stdout.write('✓ 账户页余额与总资产与手工核算一致\n');

    // 6. 统计页：默认展示本月「支出」占比，餐饮 158.50（128.50+30.00）、交通 50.00，占比条宽度按 ratio 四舍五入
    await page.getByRole('button', { name: '统计' }).click();
    await page.waitForSelector('.stats-category-list');
    const diningRow = page.locator('.stats-category-row', { hasText: '餐饮' });
    const transportRow = page.locator('.stats-category-row', { hasText: '交通' });
    assert(await diningRow.innerText().then((t) => t.includes('158.50')), '餐饮分类合计应为 ¥158.50');
    assert(await transportRow.innerText().then((t) => t.includes('50.00')), '交通分类合计应为 ¥50.00');
    // 158.50 / 208.50 = 76.02% → 四舍五入 76%；50 / 208.50 = 23.98% → 四舍五入 24%
    const diningFillWidth = await diningRow.locator('.stats-ratio-fill').evaluate((el) => el.style.width);
    const transportFillWidth = await transportRow.locator('.stats-ratio-fill').evaluate((el) => el.style.width);
    assert(diningFillWidth === '76%', `餐饮占比条宽度应为 76%，实际为 ${diningFillWidth}`);
    assert(transportFillWidth === '24%', `交通占比条宽度应为 24%，实际为 ${transportFillWidth}`);
    process.stdout.write('✓ 统计页支出分类占比与占比条宽度正确\n');

    // 7. 点击「餐饮」打开交易明细 Sheet，应包含钱包的 128.50 与信用卡的 30.00 两笔
    await diningRow.click();
    await page.waitForSelector('.stats-detail-list');
    const detailText = await page.locator('.stats-detail-list').innerText();
    assert(detailText.includes('128.50') && detailText.includes('测试钱包'), `餐饮明细应包含测试钱包 128.50，实际：\n${detailText}`);
    assert(detailText.includes('30.00') && detailText.includes('测试信用卡'), `餐饮明细应包含测试信用卡 30.00，实际：\n${detailText}`);
    await page.getByRole('button', { name: '关闭' }).click();
    process.stdout.write('✓ 分类明细 Sheet 展示的交易与手工核算一致\n');

    // 8. 切换到「收入」占比，应只有工资 2000.00，占比 100%
    await page.getByRole('radio', { name: '收入', exact: true }).click();
    const salaryRow = page.locator('.stats-category-row', { hasText: '工资' });
    await salaryRow.waitFor();
    assert(await salaryRow.innerText().then((t) => t.includes('2,000.00')), '工资收入应为 ¥2,000.00');
    const salaryFillWidth = await salaryRow.locator('.stats-ratio-fill').evaluate((el) => el.style.width);
    assert(salaryFillWidth === '100%', `工资占比应为 100%，实际为 ${salaryFillWidth}`);
    process.stdout.write('✓ 统计页收入占比正确\n');

    // 9. 近 6 个月趋势：当月应为 收入 ¥2,000.00 支出 ¥208.50（128.50+50.00+30.00），隐藏摘要文本可校验
    const trendSummary = await page.locator('.trend-chart .visually-hidden').innerText();
    assert(trendSummary.includes('收入 ¥2,000.00'), `趋势摘要应包含「收入 ¥2,000.00」，实际：${trendSummary}`);
    assert(trendSummary.includes('支出 ¥208.50'), `趋势摘要应包含「支出 ¥208.50」，实际：${trendSummary}`);
    process.stdout.write('✓ 近 6 个月趋势摘要正确\n');

    // 10. 月份切换：上一月应无记录（空状态），下一月按钮在当月应被禁用
    await page.getByRole('button', { name: '上一月' }).click();
    await page.waitForSelector('.stats-empty');
    assert(await page.getByText('这个月还没有记录').isVisible(), '上一月应展示空状态引导文案');
    await page.getByRole('button', { name: '下一月' }).click();
    await page.waitForSelector('.stats-category-list');
    assert(await page.getByRole('button', { name: '下一月' }).isDisabled(), '回到当月后「下一月」按钮应被禁用');
    process.stdout.write('✓ 月份切换与边界状态正确\n');

    await context.close();
    process.stdout.write('\n全部断言通过：统计页与账户页端到端流程验证成功。\n');
  } finally {
    await browser.close();
    server.kill();
  }
}

main().catch((err) => {
  process.stderr.write(`${err.stack ?? err}\n`);
  process.exit(1);
});
