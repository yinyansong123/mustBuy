// Excel 导入导出与备份导入导出端到端冒烟验证：
// 导出 Excel 后用 xlsx 读回校验字段 → 构造一份含脏数据（引用不存在账户）的导入文件，确认被整体拒绝并展示错误 →
// 构造一份合法导入文件，确认预览后可成功写入 → 导出备份 JSON 后原样导入同一份备份，确认数据不丢失。
// 用于验证子任务 5/6（Excel 导入导出 + 设置页）。
import { execSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import * as XLSX from 'xlsx';

const PORT = 4282;
const ORIGIN = `http://localhost:${PORT}`;
const APP_URL = `${ORIGIN}/mustBuy/`;
const EXCEL_HEADERS = ['日期', '类型', '金额', '分类', '账户', '转入账户', '备注'];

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

/** 直接往已初始化的 IndexedDB 写入测试账户与一条测试交易，省去走记一笔 UI 的步骤 */
async function seedTestData(page) {
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('mustbuy');
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(['accounts', 'transactions'], 'readwrite');
          tx.objectStore('accounts').put({
            id: 'smoke-wallet',
            name: '测试钱包A',
            icon: '💵',
            color: 'sage',
            type: 'cash',
            initialBalanceCents: 0,
            order: 0,
            archived: false,
            createdAt: new Date().toISOString(),
          });
          tx.objectStore('accounts').put({
            id: 'smoke-bank',
            name: '测试钱包B',
            icon: '🏦',
            color: 'slate',
            type: 'debit',
            initialBalanceCents: 0,
            order: 1,
            archived: false,
            createdAt: new Date().toISOString(),
          });
          const now = new Date().toISOString();
          tx.objectStore('transactions').put({
            id: 'smoke-tx-1',
            type: 'expense',
            amountCents: 12345,
            date: '2026-01-15',
            accountId: 'smoke-wallet',
            categoryId: 'seed-expense-dining',
            note: '冒烟测试',
            createdAt: now,
            updatedAt: now,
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

async function countStore(page, storeName) {
  return page.evaluate(
    (name) =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('mustbuy');
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(name, 'readonly');
          const countReq = tx.objectStore(name).count();
          countReq.onsuccess = () => {
            db.close();
            resolve(countReq.result);
          };
          countReq.onerror = () => reject(countReq.error);
        };
        req.onerror = () => reject(req.error);
      }),
    storeName,
  );
}

/** 用 xlsx 在内存中生成一个按固定表头顺序排列的 .xlsx Buffer */
function buildXlsxBuffer(rows) {
  const sheet = XLSX.utils.json_to_sheet(rows, { header: EXCEL_HEADERS });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, '交易');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
}

async function main() {
  execSync('npm run build', { stdio: 'inherit' });
  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  const browser = await chromium.launch({ channel: 'chrome' });
  const tmpDir = mkdtempSync(path.join(tmpdir(), 'mustbuy-smoke-'));
  try {
    await waitForServer(APP_URL);
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      serviceWorkers: 'block',
      locale: 'zh-CN',
      acceptDownloads: true,
    });
    const page = await context.newPage();

    // 1. 写入测试账户与一条测试交易，刷新让 AppData 载入
    await page.goto(APP_URL);
    await page.waitForSelector('.tabbar');
    await seedTestData(page);
    await page.reload();
    await page.waitForSelector('.tabbar');
    process.stdout.write('✓ 已写入测试账户与测试交易\n');

    // 2. 切到设置页
    await page.getByRole('button', { name: '设置', exact: true }).click();
    await page.waitForSelector('.settings-page');
    process.stdout.write('✓ 设置页已打开\n');

    // 3. 导出 Excel（默认全部时间范围），用 xlsx 读回校验字段
    await page.getByRole('button', { name: '导出 Excel', exact: true }).click();
    await page.waitForSelector('.sheet[aria-label="导出 Excel"]');
    const [exportDownload] = await Promise.all([
      context.waitForEvent('download'),
      page.getByRole('button', { name: '导出', exact: true }).click(),
    ]);
    const exportPath = path.join(tmpDir, 'export.xlsx');
    await exportDownload.saveAs(exportPath);
    const exportedWorkbook = XLSX.read(readFileSync(exportPath), { type: 'buffer' });
    const exportedRows = XLSX.utils.sheet_to_json(exportedWorkbook.Sheets[exportedWorkbook.SheetNames[0]]);
    assert(exportedRows.length === 1, `导出应包含 1 行交易，实际 ${exportedRows.length} 行`);
    const exportedRow = exportedRows[0];
    assert(exportedRow['日期'] === '2026-01-15', `导出日期应为 2026-01-15，实际 ${exportedRow['日期']}`);
    assert(exportedRow['类型'] === '支出', `导出类型应为 支出，实际 ${exportedRow['类型']}`);
    assert(String(exportedRow['金额']) === '123.45', `导出金额应为 123.45，实际 ${exportedRow['金额']}`);
    assert(exportedRow['分类'] === '餐饮', `导出分类应为 餐饮，实际 ${exportedRow['分类']}`);
    assert(exportedRow['账户'] === '测试钱包A', `导出账户应为 测试钱包A，实际 ${exportedRow['账户']}`);
    process.stdout.write('✓ 导出 Excel 并用 xlsx 读回字段全部正确\n');

    // 4. 构造一份脏数据导入文件：引用不存在的账户名
    const dirtyBuffer = buildXlsxBuffer([
      { 日期: '2026-02-01', 类型: '支出', 金额: '10.00', 分类: '餐饮', 账户: '不存在的账户', 转入账户: '', 备注: '' },
    ]);
    const dirtyPath = path.join(tmpDir, 'dirty-import.xlsx');
    writeFileSync(dirtyPath, dirtyBuffer);
    await page.locator('input[type="file"][accept=".xlsx"]').setInputFiles(dirtyPath);
    await page.waitForSelector('.settings-error-item');
    const errorText = await page.locator('.settings-error-item').innerText();
    assert(errorText.includes('不存在的账户'), `错误信息应指出不存在的账户，实际：${errorText}`);
    assert(!(await page.getByRole('button', { name: '确认导入', exact: true }).isVisible()), '存在脏数据时不应提供确认导入按钮');
    const countAfterDirty = await countStore(page, 'transactions');
    assert(countAfterDirty === 1, `脏数据导入被拒绝后交易数应仍为 1，实际 ${countAfterDirty}`);
    await page.getByRole('button', { name: '知道了', exact: true }).click();
    process.stdout.write('✓ 脏数据导入被整体拒绝，展示错误且未写入任何数据\n');

    // 5. 构造一份合法导入文件并确认写入
    const cleanBuffer = buildXlsxBuffer([
      { 日期: '2026-02-02', 类型: '收入', 金额: '50.00', 分类: '工资', 账户: '测试钱包B', 转入账户: '', 备注: '合法导入' },
    ]);
    const cleanPath = path.join(tmpDir, 'clean-import.xlsx');
    writeFileSync(cleanPath, cleanBuffer);
    await page.locator('input[type="file"][accept=".xlsx"]').setInputFiles(cleanPath);
    await page.waitForSelector('.settings-preview');
    const previewText = await page.locator('.settings-preview').innerText();
    assert(previewText.includes('共 1 条记录'), `预览应展示共 1 条记录，实际：${previewText}`);
    await page.getByRole('button', { name: '确认导入', exact: true }).click();
    await page.waitForSelector('.sheet[aria-label="导入 Excel"]', { state: 'detached', timeout: 5000 });
    const countAfterClean = await countStore(page, 'transactions');
    assert(countAfterClean === 2, `合法导入成功后交易数应为 2，实际 ${countAfterClean}`);
    process.stdout.write('✓ 合法数据导入成功预览并写入\n');

    // 6. 导出备份 JSON
    const [backupDownload] = await Promise.all([
      context.waitForEvent('download'),
      page.getByRole('button', { name: '导出备份', exact: true }).click(),
    ]);
    const backupPath = path.join(tmpDir, 'backup.json');
    await backupDownload.saveAs(backupPath);
    const backupContent = readFileSync(backupPath, 'utf8');
    const backupJson = JSON.parse(backupContent);
    assert(backupJson.app === 'mustbuy', `备份 app 字段应为 mustbuy，实际 ${backupJson.app}`);
    assert(backupJson.transactions.length === 2, `备份应包含 2 条交易，实际 ${backupJson.transactions.length}`);
    process.stdout.write('✓ 导出备份 JSON 内容正确\n');

    // 7. 原样导入同一份备份，确认数据不丢失（整体覆盖为相同内容）
    await page.locator('input[type="file"][accept=".json"]').setInputFiles(backupPath);
    await page.waitForSelector('.dialog[aria-label="导入备份"]');
    await page.getByRole('button', { name: '覆盖并导入', exact: true }).click();
    await page.waitForSelector('.dialog[aria-label="导入备份"]', { state: 'detached', timeout: 5000 });
    const countAfterRestore = await countStore(page, 'transactions');
    assert(countAfterRestore === 2, `导入备份后交易数应仍为 2，实际 ${countAfterRestore}`);
    process.stdout.write('✓ 导入备份后数据未丢失\n');

    await context.close();
    process.stdout.write('\n全部断言通过：Excel 导入导出与备份导入导出端到端流程验证成功。\n');
  } finally {
    await browser.close();
    server.kill();
  }
}

main().catch((err) => {
  process.stderr.write(`${err.stack ?? err}\n`);
  process.exit(1);
});
