// 记一笔端到端冒烟验证：空状态 → 新建测试账户（直接写 IndexedDB）→ 打开记一笔 → 选支出/输入金额/选分类/选账户 → 保存
// → 断言首页汇总与最近交易列表正确反映了这笔记录。用于验证子任务 3/6（全局状态 + 首页 + 记一笔）。
import { execSync, spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const PORT = 4281;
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

/** 直接往已初始化的 IndexedDB 写入一条测试账户（本子任务不含"新建账户"UI，用这种方式最省事） */
async function insertTestAccount(page) {
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('mustbuy');
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('accounts', 'readwrite');
          tx.objectStore('accounts').put({
            id: 'smoke-account-1',
            name: '测试钱包',
            icon: '💵',
            color: 'sage',
            type: 'cash',
            initialBalanceCents: 0,
            order: 0,
            archived: false,
            createdAt: new Date().toISOString(),
          });
          tx.oncomplete = () => {
            db.close();
            resolve(undefined);
          };
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      }),
  );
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

    // 1. 打开首页，应为空状态
    await page.goto(APP_URL);
    await page.waitForSelector('.tabbar');
    await page.getByRole('button', { name: '首页' }).click();
    await page.waitForSelector('.home-empty');
    assert(await page.getByText('记第一笔').isVisible(), '空状态应展示「记第一笔」按钮');
    process.stdout.write('✓ 首页空状态展示正确\n');

    // 2. 直接写入一条测试账户，并刷新让 AppData 重新加载
    await insertTestAccount(page);
    await page.reload();
    await page.waitForSelector('.tabbar');
    process.stdout.write('✓ 已写入测试账户并刷新\n');

    // 3. 点击「记第一笔」打开记一笔 Sheet（此刻应仍是空状态，走空态入口）
    await page.getByText('记第一笔').click();
    await page.waitForSelector('.sheet[aria-label="记一笔"]');
    process.stdout.write('✓ 记一笔 Sheet 已打开\n');

    // 4. 默认类型即为「支出」，断言分段控件已选中
    const expenseSegment = page.getByRole('radio', { name: '支出', exact: true });
    await expenseSegment.waitFor();
    assert((await expenseSegment.getAttribute('aria-checked')) === 'true', '默认应选中「支出」');

    // 5. 输入金额 128.50（小数点按键的无障碍名称是「小数点」，不是视觉上的「.」）
    for (const key of ['1', '2', '8', '小数点', '5', '0']) {
      await page.getByRole('button', { name: key, exact: true }).click();
    }
    const amountText = await page.locator('.entry-amount').innerText();
    assert(amountText.replace(/\s/g, '') === '¥128.50', `金额显示应为 ¥128.50，实际为 ${amountText}`);
    process.stdout.write('✓ 金额输入正确：¥128.50\n');

    // 6. 选择一个预置分类（餐饮）
    const diningCategory = page.getByRole('radio', { name: /餐饮/ });
    await diningCategory.click();
    assert((await diningCategory.getAttribute('aria-checked')) === 'true', '「餐饮」分类应被选中');

    // 7. 账户应已默认预选测试账户；再显式点击一次确保选中
    const accountChip = page.getByRole('radio', { name: /测试钱包/ });
    await accountChip.click();
    assert((await accountChip.getAttribute('aria-checked')) === 'true', '「测试钱包」账户应被选中');
    process.stdout.write('✓ 分类与账户已选择\n');

    // 8. 点击完成保存
    const doneButton = page.locator('.numpad-done');
    assert(!(await doneButton.isDisabled()), '完成按钮此时应为可点击状态');
    await doneButton.click();

    // 9. Sheet 应关闭，回到首页
    await page.waitForSelector('.sheet[aria-label="记一笔"]', { state: 'detached', timeout: 5000 });
    process.stdout.write('✓ 保存后 Sheet 已关闭\n');

    // 10. 首页汇总应反映这笔支出
    await page.waitForSelector('.home-summary');
    const summaryText = await page.locator('.home-summary').innerText();
    assert(summaryText.includes('¥128.50'), `汇总卡片应包含 ¥128.50，实际内容：\n${summaryText}`);
    assert(summaryText.includes('-¥128.50'), `结余应为 -¥128.50，实际内容：\n${summaryText}`);
    process.stdout.write('✓ 首页汇总正确反映支出与结余\n');

    // 11. 最近交易列表应包含这条记录
    const recentText = await page.locator('.home-tx-list').first().innerText();
    assert(recentText.includes('餐饮'), `最近交易应包含分类「餐饮」，实际内容：\n${recentText}`);
    assert(recentText.includes('128.50'), `最近交易应包含金额 128.50，实际内容：\n${recentText}`);
    process.stdout.write('✓ 最近交易列表正确反映新记录\n');

    await context.close();
    process.stdout.write('\n全部断言通过：记一笔端到端流程验证成功。\n');
  } finally {
    await browser.close();
    server.kill();
  }
}

main().catch((err) => {
  process.stderr.write(`${err.stack ?? err}\n`);
  process.exit(1);
});
