# 墨账（mustBuy）—— 个人记账 PWA 规格

## 1. 目标与约束

- 个人自用的记账 App，以 PWA 形式运行在 iPhone（Safari「添加到主屏幕」）。
- 完全离线可用；数据只存本机 IndexedDB，无服务器、无账号、无多设备同步（字段预留，便于未来接入）。
- 部署到 GitHub Pages：仓库 `mustBuy`，站点路径 `/mustBuy/`（Vite `base` 必须为 `/mustBuy/`）。
- 界面语言：中文。代码标识符英文，注释中文。
- 不做：预算管理与超支提醒、推送提醒、云同步、多用户、密码/生物识别锁（均为二期范围）。

## 2. 技术栈

| 项 | 选择 |
|---|---|
| 构建 | Vite + TypeScript（strict，`noUncheckedIndexedAccess`） |
| UI | Preact（含 hooks），不引入路由库、不引入 UI 组件库、不引入状态管理库、不用 Tailwind |
| 样式 | 原生 CSS + CSS 自定义属性（tokens），按功能目录组织 |
| 存储 | IndexedDB，经 `idb` 库封装 |
| PWA | `vite-plugin-pwa`（generateSW，`registerType: 'autoUpdate'`），预缓存全部构建产物 |
| 图表 | 自建轻量 SVG 组件（环形图 + 趋势图），不引入图表库 |
| Excel | `xlsx`（SheetJS），仅在用户触发导入/导出时动态 `import()`，不计入首屏包体 |
| 展示字体 | `@fontsource-variable/archivo`（仅 latin 子集），用于金额数字（`font-variant-numeric: tabular-nums`）和英文；中文用系统字体 `-apple-system, "PingFang SC"` |
| 单测 | Vitest + `fake-indexeddb`，`src/domain/` 与 `src/data/` 覆盖率 ≥ 80% |
| 可视化验证 | Playwright（`channel: 'chrome'`，本机 Chrome，一次性截图脚本，非完整 E2E 套件） |
| 部署 | GitHub Actions 构建并发布到 Pages |

## 3. 数据模型

金额一律以**整数分**存储，所有金额运算在整数域完成，禁止用浮点数做加减（避免 0.1+0.2 误差）。

### Account（账户）
- `id`：string
- `name`：string，1–20 字
- `icon`：string，单个 emoji
- `color`：`ColorKey`（见 §5.2 的 8 个键）
- `type`：`'cash' | 'debit' | 'credit'`（现金 / 储蓄卡 / 信用卡；仅影响 UI 展示文案，余额公式统一）
- `initialBalanceCents`：number（起始余额，分；信用卡可为负数表示初始欠款）
- `order`：number
- `archived`：boolean
- `createdAt`：ISO 字符串

### Category（分类）
- `id`：string
- `name`：string，1–10 字
- `icon`：string，单个 emoji
- `color`：`ColorKey`
- `kind`：`'expense' | 'income'`
- `isSystem`：boolean（预置分类标记；预置分类允许归档隐藏，不允许物理删除）
- `order`：number
- `archived`：boolean

### Transaction（交易）
- `id`：string
- `type`：`'expense' | 'income' | 'transfer'`
- `amountCents`：number，正整数（> 0）
- `date`：本地日期字符串 `YYYY-MM-DD`，按设备本地时区处理，禁止用 UTC 截断
- `accountId`：string（expense/income 为发生账户；transfer 为转出账户）
- `toAccountId`：string | undefined（仅 transfer 必填，且不可等于 `accountId`）
- `categoryId`：string | undefined（仅 expense/income 必填；transfer 不应有值）
- `note`：string | undefined，≤ 200 字
- `createdAt` / `updatedAt`：ISO 字符串

### Meta
- `lastBackupAt`：ISO 字符串，可空

### IndexedDB
- 库名 `mustbuy`，版本 1；store：
  - `accounts`（key `id`）
  - `categories`（key `id`）
  - `transactions`（key `id`，索引 `byDate`=date、`byAccount`=accountId、`byCategory`=categoryId）
  - `meta`（key-value）

## 4. 领域规则（纯函数，位于 `src/domain/`，须单测）

### 4.1 金额（`money.ts`）
- `yuanToCents(input: string): number | null`：解析用户输入（允许 `123`、`123.4`、`123.45`，不允许负数、不允许超过 2 位小数、空串非法），非法返回 `null`。
- `formatCents(cents: number): string`：格式化为 `¥123.45` 形式，千位加分隔符。
- 所有汇总一律用整数分累加，最后再格式化显示。

### 4.2 日期（`date.ts`）
- 本地日期字符串生成/解析，月份边界计算（某月第一天/最后一天）。
- `recentMonths(count: number, today: Date): { year: number; month: number }[]`：生成含当月在内、往前数 `count` 个月的列表（用于近 6 个月趋势）。

### 4.3 交易（`transaction.ts`）
- `validateTransaction(input, accounts, categories): ValidationResult<Transaction>`：
  - `amountCents` 必须为正整数。
  - `expense`/`income` 必须有合法 `categoryId`（存在且 `kind` 与类型匹配），不应有 `toAccountId`。
  - `transfer` 必须有 `toAccountId`，且不等于 `accountId`，不应有 `categoryId`。
  - `accountId`（及 `toAccountId`）必须指向存在且未归档的账户。
- `signedAmount(tx): number`：expense 为负、income 为正、transfer 对发生账户为负。

### 4.4 账户余额（`account.ts`）
统一公式（信用卡不做特殊分支）：

```
balance(account) = initialBalanceCents
  + Σ amountCents (income 且 accountId = account.id)
  − Σ amountCents (expense 且 accountId = account.id)
  − Σ amountCents (transfer 且 accountId = account.id)
  + Σ amountCents (transfer 且 toAccountId = account.id)
```

信用卡账户余额为负数时，UI 展示为「欠款 ¥X」。总资产 = Σ cash/debit 账户余额 − Σ credit 账户欠款绝对值（即直接求和即可，因为欠款本身已是负数）。

### 4.5 统计聚合（`stats.ts`）
- `monthCategoryBreakdown(transactions, year, month, kind): { categoryId, amountCents, ratio }[]`：某月某类型（收入/支出）按分类汇总金额与占比，按金额降序。
- `monthlyTrend(transactions, months: { year, month }[]): { year, month, incomeCents, expenseCents }[]`：按月汇总收入/支出，用于近 6 个月趋势图。

### 4.6 备份（`backup.ts`）
- `BACKUP_APP = 'mustbuy'`，`BACKUP_VERSION = 1`。
- `createBackup(accounts, categories, transactions, now): Backup`
- `serializeBackup(backup): string`（`JSON.stringify(..., null, 2)`）
- `backupFileName(now): string` → `mustbuy-backup-YYYYMMDD.json`
- `validateBackup(value): ValidationResult<Backup>`：
  - 校验 `app === BACKUP_APP`、`version === BACKUP_VERSION`、`exportedAt` 为合法 ISO 字符串。
  - 逐条校验 `accounts`/`categories`，id 不重复。
  - 逐条校验 `transactions`：字段类型合法、引用的 `accountId`/`toAccountId`/`categoryId` 必须存在于本次备份的 `accounts`/`categories` 中，id 不重复。
  - 任一校验失败，返回明确指出第几条记录及原因的错误信息，不做静默丢弃。
- `parseBackup(text): ValidationResult<Backup>`：JSON 解析失败返回 `'文件不是有效的 JSON'`。

### 4.7 Excel 行映射（`excelMapping.ts`，不依赖 `xlsx` 库）
导出/导入表头（固定顺序）：`日期 | 类型 | 金额 | 分类 | 账户 | 转入账户 | 备注`

- `transactionToRow(tx, accounts, categories): Row`：
  - 日期：`YYYY-MM-DD`；类型：`支出`/`收入`/`转账`；金额：元（两位小数，正数）。
  - 分类：按 `categoryId` 查名称，transfer 为空；账户：按 `accountId` 查名称；转入账户：仅 transfer 填 `toAccountId` 对应名称。
- `rowToTransaction(row, accounts, categories, rowIndex): ValidationResult<TransactionInput>`：
  - 日期格式非法 → `第 {rowIndex} 行：日期格式不正确`。
  - 类型不在枚举内 → `第 {rowIndex} 行：类型只能是 支出/收入/转账`。
  - 金额非正数或超过 2 位小数 → `第 {rowIndex} 行：金额不合法`。
  - 账户名在 `accounts` 中找不到 → `第 {rowIndex} 行：账户「{name}」不存在`（**不自动创建账户/分类**，避免导入脏数据产生垃圾实体）。
  - `支出`/`收入` 缺分类或分类名找不到 → 报错；`转账` 缺转入账户或转入账户等于转出账户 → 报错。
  - 全部通过才返回可写入的 `TransactionInput`。
- 导入流程：解析全部行 → 收集每行校验结果 → 全部合法才允许提交写入；若存在非法行，展示完整错误列表（行号 + 原因），不做部分导入。

## 5. 视觉设计：墨账 · 克制的记账质感

### 5.1 原则
- 暖米白卡片 + 深墨绿文字，金额数字是视觉主角：用大字号 + 等宽数字（`tabular-nums`）呈现，颜色语义化（收入墨绿、支出赤陶），而非装饰性配色。
- 卡片是「账本纸页」：细描边 + 极浅投影，圆角统一但不夸张（卡片 16px、按钮 999px）。
- 首页统计前置（环形图 + 汇总卡片在最上方），记账动作路径要短（悬浮＋ → 点击金额输入 → 选分类/账户 → 完成）。
- 禁止：默认模板感的卡片网格、无意义装饰性渐变、千篇一律的色块图标。

### 5.2 Tokens（定义于 `src/styles/tokens.css`，可微调但须保持方向）
- 浅色：纸 `#F7F5F0`、卡面 `#FFFFFF`、墨 `#1F2A24`、次要文字 `#6B7570`、描边 `#E6E1D6`
- 深色：纸 `#15190F`、卡面 `#1E2318`、墨 `#ECEFE8`、次要文字 `#9AA194`、描边 `#30372A`
- 语义色：收入 `#2F7D5B`（墨绿）、支出 `#C1483A`（赤陶）、强调/CTA `#E2A33B`（琥珀）
- 分类色键（`ColorKey` → 浅色值；深色模式提亮约 10%）：
  `sage #7A9471`（鼠尾草绿）、`terracotta #C1483A`（赤陶）、`ochre #D9A441`（赭石黄）、`slate #5B7A8C`（石板蓝）、`plum #8B6A8C`（梅紫）、`sand #B08A5C`（沙棕）、`teal #4F8A82`（青绿）、`graphite #5A564F`（石墨）
- 动效：`--dur-fast 150ms`、`--dur-normal 300ms`、`--ease-out-expo cubic-bezier(0.16,1,0.3,1)`

### 5.3 动效
- 记一笔保存成功：悬浮按钮短暂变换为对勾再恢复。
- 底部弹层（记一笔、确认框）从下方滑入。
- 只动画 `transform`/`opacity`；`prefers-reduced-motion: reduce` 时关闭动画。

### 5.4 iOS 适配
- `viewport-fit=cover`，使用 `env(safe-area-inset-*)`；`apple-mobile-web-app-capable`、`apple-mobile-web-app-status-bar-style: default`、`apple-touch-icon`（180px）。
- 禁止双击缩放；`-webkit-tap-highlight-color: transparent`。
- 点击区域 ≥ 44px；输入框字号 ≥ 16px，避免 iOS 自动放大。
- 首次加载调用 `navigator.storage.persist()` 争取持久化存储授权（best-effort，不保证成功，不阻塞渲染）。

## 6. 页面与交互

底部 Tab：「首页」「统计」「账户」「设置」。用内部状态切换，不引入路由库。

### 6.1 首页
- 顶部：本月收支汇总卡片——收入、支出、结余三个数字并排，金额用 Archivo 等宽数字。
- 本月支出分类占比环形图（默认看支出，可切换看收入）；点击扇区筛选下方列表。
- 最近交易列表：按日期分组（今天/昨天/具体日期），每条显示图标、分类或转账说明、备注、金额（支出赤陶、收入墨绿）。
- 右下角悬浮「＋」按钮，打开「记一笔」弹层。
- 空状态：无任何交易时，展示引导文案 + 「记第一笔」按钮。

### 6.2 记一笔（全屏 Sheet）
- 顶部：类型切换（支出 / 收入 / 转账，三段式分段控件）。
- 中部：金额输入框，大字号展示；点击后唤起系统数字键盘输入，与账户页「起始余额」输入框的交互保持一致（原生 `inputMode="decimal"` 文本框，不使用自绘数字键盘），点击输入框以外的区域即收起系统键盘。
- 下部（随类型变化）：
  - 支出/收入：分类网格（图标 + 名称，横向或网格排列，当前选中高亮）+ 账户选择器。
  - 转账：转出账户选择器 + 转入账户选择器（不可相同）。
- 底部：日期选择（默认今天，点击可改历史日期，不可选未来）+ 备注输入（单行，≤200 字）。
- 「完成」按钮：固定在 Sheet 最底部的独立按钮（不随内容滚动，也不属于金额输入框的一部分，是否展开键盘不影响它的位置）。校验通过（复用 `domain/transaction.ts`）才可点击，保存后关闭弹层并回到来源页面。

### 6.3 统计
- 月份切换器（左右箭头 + 当前「YYYY年M月」）。
- 支出/收入分段切换 + 对应环形图（复用首页组件）。
- 近 6 个月收支趋势图（自绘柱状或折线，双色区分收入/支出）。
- 分类明细列表：名称、金额、占比条；点击进入该分类当月交易列表。

### 6.4 账户
- 账户卡片列表：图标、名称、当前余额（信用卡显示「欠款 ¥X」）。
- 顶部总资产汇总。
- 新建/编辑账户：名称、图标、类型、起始余额。
- 拖拽或上下箭头调整排序；归档（不物理删除，保留历史交易引用完整性）。

### 6.5 设置
- 分类管理：收支分类分两组列表，支持新增/编辑/归档/排序；预置分类不可物理删除，仅可归档。
- 数据管理：
  - 「导出 Excel」：选择时间范围（默认全部），生成 `.xlsx` 下载。
  - 「导入 Excel」：选择文件 → 校验（见 §4.7）→ 全部合法时展示预览（条数、时间范围）→ 确认写入；存在非法行时列出全部错误，不导入任何数据。
  - 「导出备份」：下载完整 JSON 备份（见 §4.6）。
  - 「导入备份」：选择文件 → 校验 → 确认后**整体替换**现有数据（需二次确认弹窗，明确提示会覆盖当前数据）。
- 关于：版本号（复用构建时注入的 `__APP_VERSION__`）。

## 7. 第二轮交互优化(补充)

- 交易可点击查看详情,支持编辑(复用记一笔 Sheet 的编辑模式)与删除;删除后 5 秒内可通过 Toast 撤销,撤销保留原 id 与创建/更新时间,账户已归档仍可恢复,账户/分类已删除则提示失败。
- 首页仅展示最近交易,"查看全部账单"进入全屏账单:关键字(备注/分类/账户)与账户筛选,按日分组并显示当日收/支小计(转账不计入,小计基于完整筛选结果)。
- 记一笔:打开自动聚焦金额,记住上次账户与分类,提供"今天/昨天"快捷日期,不可提交时显示具体原因。
- 账户页:整卡点击编辑,归档/删除在编辑 Sheet 内,"整理"模式用于调序。
- 四个 Tab 常驻挂载,保留统计月份、首页筛选与滚动位置;日期变更(切 Tab/回到前台)时刷新"今天"与当前月。
- 视觉:SVG 线性图标替代 emoji;页头统一;Sheet 可下滑关闭;次要文字对比度 >= 4.5:1。
