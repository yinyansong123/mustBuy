// 心愿页端到端冒烟验证：新建账户 → 空状态 → 新增心愿 → 汇总占比 → 不买了/撤销 → 买了（记一笔预填）→
// 已完成区 → 账户余额扣减 → 编辑/删除/撤销 → 刷新后数据仍在。
import { execSync, spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const PORT = 4291;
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
  await page.getByRole('button', { name: '新建', exact: true }).click();
  await page.waitForSelector('.sheet[aria-label="新建账户"]');
  await page.locator('.accounts-name-input').fill(name);
  if (iconLabel) await page.getByRole('button', { name: iconLabel, exact: true }).click();
  if (colorLabel) await page.getByRole('radio', { name: colorLabel }).click();
  if (typeLabel) await page.getByRole('radio', { name: typeLabel, exact: true }).click();
  if (balance !== undefined) await page.locator('.accounts-balance-input').fill(balance);
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await page.waitForSelector('.sheet[aria-label="新建账户"]', { state: 'detached' });
}

/** 通过心愿页表单新增一个心愿；price 为空表示不填价格 */
async function addWish(page, { name, price }) {
  await page.getByRole('button', { name: '新增', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: '新增心愿' });
  await sheet.waitFor();
  await sheet.getByPlaceholder('如：降噪耳机').fill(name);
  if (price !== undefined) await sheet.getByPlaceholder('还没想好可以留空').fill(price);
  await sheet.getByRole('button', { name: '保存', exact: true }).click();
  await page.waitForSelector('.sheet[aria-label="新增心愿"]', { state: 'detached' });
}

async function openWishesTab(page) {
  await page.getByRole('button', { name: '心愿', exact: true }).click();
  await page.waitForSelector('.tab-page:not([hidden]) .page-title');
}

async function main() {
  execSync('npm run build', { stdio: 'inherit' });
  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    await waitForServer(APP_URL);
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      serviceWorkers: 'block',
      locale: 'zh-CN',
    });
    const page = await context.newPage();
    await page.goto(APP_URL);
    await page.waitForSelector('.tabbar');

    // 1. 先建一个起始余额 1000 的账户，作为总资产
    await page.getByRole('button', { name: '账户' }).click();
    await page.waitForSelector('.accounts-empty');
    await createAccount(page, { name: '测试钱包', iconLabel: '选择图标 💵', balance: '1000' });
    await page.waitForSelector('.accounts-card');
    process.stdout.write('✓ 已创建起始余额 1000 的账户\n');

    // 2. 心愿页空状态
    await openWishesTab(page);
    await page.waitForSelector('.wishes-empty');
    assert(await page.getByText('突然想买的东西先记在这里，冷静几天再决定').isVisible(), '空状态应展示引导文案');
    process.stdout.write('✓ 心愿页空状态正确\n');

    // 3. 新增「耳机」399：汇总 399.00，占总资产 39.9% → 取整 40%
    await addWish(page, { name: '耳机', price: '399' });
    const summary = page.locator('.wishes-summary');
    await summary.waitFor();
    let summaryText = await summary.innerText();
    assert(summaryText.includes('399.00') && summaryText.includes('1 项'), `汇总应为 399.00 / 1 项，实际：\n${summaryText}`);
    assert(summaryText.includes('约占总资产 40%'), `占比应为 40%，实际：\n${summaryText}`);
    const earphone = page.locator('.wish-item', { hasText: '耳机' });
    assert((await earphone.innerText()).includes('今天想到'), '新心愿应显示「今天想到」');
    assert((await earphone.locator('.wish-item-cooling').count()) === 0, '新心愿不应出现冷静期提示');
    process.stdout.write('✓ 新增心愿与汇总占比正确\n');

    // 4. 新增「键盘」不填价格：展示「价格待定」，合计不变
    await addWish(page, { name: '键盘' });
    const keyboard = page.locator('.wish-item', { hasText: '键盘' });
    assert((await keyboard.innerText()).includes('价格待定'), '未填价格应显示「价格待定」');
    summaryText = await summary.innerText();
    assert(summaryText.includes('399.00') && summaryText.includes('2 项'), `汇总应为 399.00 / 2 项，实际：\n${summaryText}`);
    process.stdout.write('✓ 无价格心愿展示正确\n');

    // 5. 不买了「耳机」：已省下 399.00，待买合计归零；撤销后恢复
    await page.getByRole('button', { name: '不买了 耳机', exact: true }).click();
    await page.getByText('已划掉，省下 ¥399.00').waitFor();
    summaryText = await summary.innerText();
    assert(summaryText.includes('已省下') && summaryText.includes('399.00'), `应展示已省下 399.00，实际：\n${summaryText}`);
    assert(summaryText.includes('0.00') && summaryText.includes('1 项'), `待买合计应归零，实际：\n${summaryText}`);
    await page.locator('.toast-action', { hasText: '撤销' }).click();
    await page.locator('.wish-item', { hasText: '耳机' }).waitFor();
    summaryText = await summary.innerText();
    assert(!summaryText.includes('已省下'), '撤销后不应再展示已省下');
    assert(summaryText.includes('399.00') && summaryText.includes('2 项'), `撤销后汇总应恢复，实际：\n${summaryText}`);
    process.stdout.write('✓ 不买了与撤销正确\n');

    // 6. 买了「键盘」但中途关闭记一笔：心愿保持待决定
    await page.getByRole('button', { name: '买了 键盘', exact: true }).click();
    const entry = page.getByRole('dialog', { name: '记一笔' });
    await entry.waitFor();
    assert((await entry.locator('.entry-note-input').inputValue()) === '键盘', '记一笔备注应预填心愿名称');
    assert((await entry.locator('.entry-amount-input').inputValue()) === '', '无价格心愿金额应为空');
    await entry.getByRole('button', { name: '关闭' }).click();
    await page.waitForSelector('.sheet[aria-label="记一笔"]', { state: 'detached' });
    assert((await page.locator('.wish-item', { hasText: '键盘' }).count()) === 1, '关闭记一笔后键盘应仍为待决定');
    process.stdout.write('✓ 中途关闭记一笔不改变心愿状态\n');

    // 7. 买了「耳机」：记一笔预填 399 与备注，选分类和账户后完成 → 进入已完成区
    await page.getByRole('button', { name: '买了 耳机', exact: true }).click();
    await entry.waitFor();
    assert((await entry.locator('.entry-amount-input').inputValue()) === '399', '记一笔金额应预填 399');
    assert((await entry.locator('.entry-note-input').inputValue()) === '耳机', '记一笔备注应预填「耳机」');
    await entry.getByRole('radio', { name: /餐饮/ }).click();
    await entry.getByRole('radio', { name: /测试钱包/ }).click();
    await entry.locator('.sheet-foot button', { hasText: '完成' }).click();
    await page.waitForSelector('.sheet[aria-label="记一笔"]', { state: 'detached' });
    await page.locator('.wish-item', { hasText: '耳机' }).waitFor({ state: 'detached' });
    const toggle = page.getByRole('button', { name: /已完成 \(1\)/ });
    assert((await toggle.getAttribute('aria-expanded')) === 'false', '已完成区默认应折叠');
    await toggle.click();
    const doneItem = page.locator('.wish-done', { hasText: '耳机' });
    await doneItem.waitFor();
    assert((await doneItem.innerText()).includes('已买'), '耳机应标记为已买');
    summaryText = await summary.innerText();
    assert(summaryText.includes('1 项'), `待买应只剩 1 项，实际：\n${summaryText}`);
    process.stdout.write('✓ 买了流程：预填、保存、进入已完成区\n');

    // 8. 账户余额：1000 − 399 = 601.00
    await page.getByRole('button', { name: '账户' }).click();
    const walletText = await page.locator('.accounts-card', { hasText: '测试钱包' }).innerText();
    assert(walletText.includes('601.00'), `测试钱包余额应为 601.00，实际：\n${walletText}`);
    process.stdout.write('✓ 买了后账户余额已扣减\n');

    // 9. 编辑「键盘」补上价格 299；再删除并撤销
    await openWishesTab(page);
    await page.locator('.wish-item-body', { hasText: '键盘' }).click();
    const editSheet = page.getByRole('dialog', { name: '编辑心愿' });
    await editSheet.waitFor();
    await editSheet.getByPlaceholder('还没想好可以留空').fill('299');
    await editSheet.getByRole('button', { name: '保存', exact: true }).click();
    await page.waitForSelector('.sheet[aria-label="编辑心愿"]', { state: 'detached' });
    assert((await page.locator('.wish-item', { hasText: '键盘' }).innerText()).includes('299.00'), '键盘应更新为 299.00');
    await page.locator('.wish-item-body', { hasText: '键盘' }).click();
    await editSheet.waitFor();
    await editSheet.getByRole('button', { name: '删除心愿' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: '删除', exact: true }).click();
    await page.locator('.wish-item', { hasText: '键盘' }).waitFor({ state: 'detached' });
    await page.locator('.toast-action', { hasText: '撤销' }).click();
    await page.locator('.wish-item', { hasText: '键盘' }).waitFor();
    process.stdout.write('✓ 编辑、删除与撤销删除正确\n');

    // 10. 刷新后数据仍在
    await page.reload();
    await page.waitForSelector('.tabbar');
    await openWishesTab(page);
    await page.locator('.wish-item', { hasText: '键盘' }).waitFor();
    await page.getByRole('button', { name: /已完成 \(1\)/ }).click();
    assert((await page.locator('.wish-done', { hasText: '耳机' }).innerText()).includes('已买'), '刷新后耳机仍应为已买');
    await page.getByRole('button', { name: '账户' }).click();
    assert((await page.locator('.accounts-card', { hasText: '测试钱包' }).innerText()).includes('601.00'), '刷新后余额仍应为 601.00');
    process.stdout.write('✓ 刷新后数据持久化\n');

    await context.close();
    process.stdout.write('\n全部断言通过：心愿页端到端流程验证成功。\n');
  } finally {
    await browser.close();
    server.kill();
  }
}

main().catch((err) => {
  process.stderr.write(`${err.stack ?? err}\n`);
  process.exit(1);
});
