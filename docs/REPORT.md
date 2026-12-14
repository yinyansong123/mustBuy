# 墨账（mustBuy）—— 交付报告

## 1. 任务目标

为个人在 iPhone 上使用做一个记账 PWA:核心记账、Excel 导入导出、图表统计,视觉走 Monefy 式极简卡片风。本期范围:单设备本地存储,不做预算管理、不做多设备同步、不做密码/生物识别锁(均为二期)。部署目标:GitHub Pages,仓库名 `mustBuy`。完整规格见 `docs/SPEC.md`。

## 2. 技术栈与架构(与同目录 `my-pwa` 项目对齐)

Vite + Preact + TypeScript(strict)+ `idb`(IndexedDB)+ `vite-plugin-pwa` + 原生 CSS tokens,不引入路由库/UI 组件库/状态管理库/图表库(环形图、趋势图均自绘 SVG),Excel 处理用 `xlsx`(动态加载,不进首屏)。分层:`domain/`(纯函数,单测覆盖)→ `data/`(IndexedDB 仓储)→ `state/AppData.tsx`(全局状态)→ `features/*`(四个 Tab 页面)。

## 3. 各子任务结果

| 子任务 | 内容 | 结果 |
|---|---|---|
| 1 | 脚手架:Vite/PWA/iOS 适配/图标生成/四 Tab 空壳/GitHub Pages 部署工作流 | 完成,`build`/`icons`/`dev` 验收通过 |
| 2 | `domain/`+`data/` 领域逻辑与仓储层,默认分类种子 | 完成,188 测试通过;经独立 `code-reviewer` 复核发现 4 个 MEDIUM(金额/余额缺安全整数上限、账户分类级联删除非原子、`isIsoString` 校验过松、Excel 导入备注未限长)+1 个 LOW,**已全部修复并补测**,修复后 200 测试通过 |
| 3 | 全局状态契约(`AppData.tsx`)、首页、记一笔,及一批通用 UI 组件(Button/Sheet/Toast/ConfirmDialog/SegmentedControl/NumPad/CategoryGrid/AccountPicker/MoneyText/DonutChart) | 完成,Playwright 端到端冒烟(`smoke:entry`)全部断言通过,过程中顺带修了 2 个真实 UI bug(悬浮按钮遮挡金额、环形图图例被默认列表样式挤压) |
| 4 | 统计页、账户页、新增 `TrendChart` 组件 | 完成,`smoke:stats` 验证账户余额/总资产/分类占比/趋势与手工公式核算一致 |
| 5 | Excel 导入导出(`data/excel.ts`)、设置页(分类管理、数据管理、备份导入导出) | 完成,`smoke:data` 验证导出字段正确、脏数据整体拒绝、备份导入导出数据不丢失 |
| 6 | 质量收尾:全量验证 + 两轮独立复核(UI 代码质量、导入导出安全专项)+ 视觉抽查 + 汇总报告 | 见下 |

### 子任务 6 的独立复核发现与修复

- **UI 代码质量复核**:1 HIGH(账户页自定义图标输入框有真实"打字无反应" bug,已修复为与分类页一致的交互)、2 MEDIUM(`AppData.tsx` 中 `saveTransaction` 乐观更新与其余写操作模式不一致导致的小概率竞态,已统一为"写库成功后再更新内存"模式,从根上消除;`DonutChart` 可交互扇区被包在 `aria-hidden` 的 svg 里导致屏幕阅读器不可感知,已修复)、2 LOW(已顺带修复:备份导入缺 try/catch、账户页余额计算未 memo 化)。
- **导入导出安全专项复核**:2 HIGH(Excel 批量导入写入阶段非原子、可能部分落盘,已改为单一 IndexedDB 事务,支持同步/异步两类失败场景下的整体回滚,已补测;`xlsx@0.18.5` 存在两个公开 CVE 且 npm 官方源无修复版本——**已与你确认,本期保持现状,只加轻量防护，不更换安装源/依赖**)、1 MEDIUM(导入文件缺体积/行数上限,已加:单文件 ≤20MB、≤5000 行)。备份导入链路的原子性、原型污染防护、错误信息脱敏经审查**均无问题**。

## 4. 验证结论(本报告撰写时重新独立跑过一遍,非转述子任务自报)

- `npm run build`:通过(`tsc --noEmit` 严格模式 + `vite build`),`xlsx` 已被正确拆分为独立 420KB chunk,不计入首屏。
- `npm test` / `npm run coverage`:11 个测试文件、202 条用例全部通过;`domain/` 99.74%、`data/` 98.63%(均 ≥80% 阈值;`data/excel.ts` 作为纯浏览器 File/Blob 适配层已在 `vite.config.ts` 中排除出覆盖率统计,有注释说明原因)。
- 三个 Playwright 端到端冒烟脚本(`smoke:entry`/`smoke:stats`/`smoke:data`)重新单独顺序跑过,**全部断言通过**。
- 浅色/深色模式下四个 Tab 在 375/430 两种宽度的截图人工核验:无横向溢出、无文字挤压、极简卡片风格符合 SPEC 设计方向。
- `npm audit`:确认 `xlsx` 的两个 CVE(`GHSA-4r6h-8v6p-xvw6` 原型污染、`GHSA-5pgg-2g8v-p4x9` ReDoS)仍然存在(无 npm 侧修复版本),属于已评估并接受的已知风险,已加文件体积/行数上限缓解。
- `src/` 内无遗留 `console.log` 调试语句。

## 5. 遗留风险

1. **`xlsx` 依赖的 2 个已知 CVE**:按你的决定保持 npm 版本不变,已加 20MB/5000 行的输入防护降低触发面。真实利用门槛是"用户自己导入一个恶意构造的 .xlsx 文件",个人单设备场景风险可控,但不是零风险,后续如果 SheetJS 在 npm 发布修复版可以直接升级。
2. **`data/transactions.ts` 的 `saveTransaction`(单条)没有重复做外键存在性校验**:校验在上层 `validateTransaction` 已做过,只有"校验通过和保存之间,引用的账户/分类恰好被删除"这种极小概率的并发窗口才会触发,单设备个人使用场景下发生概率极低,本期未做额外处理。
3. **无障碍细节未做到完美**:`CategoryGrid`/`AccountPicker` 用了 `role="radio"` 但未实现方向键漂移式导航(roving tabindex),仅靠 Tab 顺序可用,不是完整原生 radiogroup 体验。
4. ~~交易没有编辑/删除入口~~:已在第二轮 UI 优化中补上(见第 7 节)。
5. **第二轮遗留的已接受限制**:iOS 上记一笔的金额框为定时自动聚焦,可能不会弹出键盘(系统要求聚焦发生在点击手势内);四个 Tab 常驻挂载,数据变化时隐藏页也会重算;叠放多个 Sheet 时 Esc 会一起关闭;账户编辑表单内归档/删除会丢弃未保存的修改;前台不切换跨午夜时日期不会自动刷新(切 Tab 或回到前台才刷新)。

## 6. 后续建议

- **部署**:当前本地仓库 `git init` 后**未做任何 commit,也未推送到远程**,GitHub 上还没有 `mustBuy` 这个仓库。需要你决定什么时候创建远程仓库、首次推送、触发 `.github/workflows/deploy.yml` 跑起来——这是会产生外部可见影响的操作,我不会在未经你确认的情况下执行。
- **真机验证**:当前验证都基于本机 Chrome(Playwright)和构建产物检查,建议部署后在真实 iPhone Safari 上做一次"添加到主屏幕"的实机体验确认(离线可用性、`navigator.storage.persist()` 实际生效情况、PWA 更新机制)。
- **二期范围**(已在 SPEC 中明确标注延后):预算管理与超支提醒、多设备同步(当时讨论倾向 BaaS 如 Supabase)、本地密码/生物识别锁、交易编辑/删除入口。
- 项目当前完全未提交 git,如果你认可现状,建议下一步按模块拆成若干次提交(比如脚手架一次、domain/data 一次、三条功能线各一次),而不是一个巨大的初始提交,方便以后翻查历史。

## 7. 第二轮:UI 体验优化

目标:从专业 UI 角度提升舒适度与操作效率。分 5 个子任务并行实现,随后由三名独立评审(代码质量、数据安全、测试覆盖)复核并统一修复。

| 子任务 | 内容 |
| --- | --- |
| A 公共 UI | SVG 线性图标(`Icon`)替换 emoji;TabBar 选中态(填充图标 + 指示条,标签 12px);Sheet 下滑关闭(仅拖拽手柄区);Toast 支持"撤销"操作按钮;`PageHeader` 统一页头;`--color-ink-2` 加深至 4.99:1 对比度 |
| E 记一笔 | 打开自动聚焦金额;记住上次账户/分类;"今天/昨天"快捷日期;未满足条件时显示具体提示;支持编辑模式(`editing`) |
| B 首页/统计/账单 | 点击交易进入详情,可编辑/删除(删除后 Toast 撤销,保留原 id 与时间戳);全部账单(搜索 + 账户筛选 + 分页);按日小计;结余为首页主角;环形图收紧;分类筛选可清除的 chip;分类着色图标与账户名 |
| F 账户/设置/外壳 | 账户卡片整卡可点进编辑,归档/删除移入编辑 Sheet,"整理"模式调序;页头置于总资产之上;Tab 页常驻挂载,保留统计月份与滚动位置 |
| 评审修复 | 跨天/跨月刷新(`NowProvider`);截断列表日小计取全量;撤销在账户已归档时仍可恢复(`restoreTransaction`);Toast 动作错误不被吞;下滑速度过期;首页筛选分类被删时复位;提示 aria-live |

验证(本人独立重跑):`tsc --noEmit` 通过;vitest 21 个文件 305 个用例全过;`npm run build` 通过;`smoke:entry`、`smoke:stats`、`smoke:data` 全部通过(`smoke:stats` 的新建账户按钮定位器已随页头改动更新)。覆盖率范围已扩到 `src/features`、`tabRetention`、`clock`、`sheetDrag`,总体语句覆盖约 99.6%。截图脚本仅覆盖空状态,带数据的首页/账单/详情页靠冒烟脚本验证,尚未做真机目视。

未做:将"记一笔"移入 TabBar 中间(偏好项,保留右下 FAB)。
