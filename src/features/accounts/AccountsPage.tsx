import { useEffect, useMemo, useState } from 'preact/hooks';
import {
  ACCOUNT_NAME_MAX,
  COLOR_KEYS,
  accountBalanceCents,
  graphemeLength,
  moveAccount,
  sortAccountsByOrder,
  totalAssetsCents,
  truncateGraphemes,
  yuanToCents,
  type Account,
  type AccountType,
  type ColorKey,
} from '../../domain';
import { useAppData } from '../../state/AppData';
import { Button } from '../../ui/Button';
import { colorToken } from '../../ui/colorToken';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { Icon } from '../../ui/Icon';
import { MoneyText } from '../../ui/MoneyText';
import { PageHeader } from '../../ui/PageHeader';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { Sheet } from '../../ui/Sheet';
import { AccountCard } from './AccountCard';
import { SavingsGoal } from './SavingsGoal';
import './accounts.css';

/** 新建/编辑账户表单的预置图标（允许用户在旁边的输入框手动改成其他 emoji） */
const ICON_PRESETS = ['💵', '💳', '🏦', '💰', '👛', '📱', '🧧', '💴'] as const;

const TYPE_OPTIONS: readonly { readonly value: AccountType; readonly label: string }[] = [
  { value: 'cash', label: '现金' },
  { value: 'debit', label: '储蓄卡' },
  { value: 'credit', label: '信用卡' },
];

interface AccountFormState {
  readonly name: string;
  readonly icon: string;
  readonly color: ColorKey;
  readonly type: AccountType;
  /** 元字符串，允许前导负号表示欠款，如 "-128.50" */
  readonly balanceInput: string;
}

function emptyForm(): AccountFormState {
  return { name: '', icon: ICON_PRESETS[0], color: COLOR_KEYS[0], type: 'cash', balanceInput: '0.00' };
}

function formFromAccount(account: Account): AccountFormState {
  return {
    name: account.name,
    icon: account.icon,
    color: account.color,
    type: account.type,
    balanceInput: (account.initialBalanceCents / 100).toFixed(2),
  };
}

/** 解析带符号的元字符串为整数分；复用 domain.yuanToCents 校验数字部分，仅在此基础上额外支持前导负号 */
function parseSignedYuan(input: string): number | null {
  const trimmed = input.trim();
  if (trimmed === '') return null;
  const negative = trimmed.startsWith('-');
  const rest = negative ? trimmed.slice(1) : trimmed;
  if (rest === '') return null;
  const cents = yuanToCents(rest);
  if (cents === null) return null;
  return negative ? -cents : cents;
}

/** 账户页：标题栏 + 总资产汇总 + 账户卡片列表（点卡片编辑，归档/删除在编辑表单内，排序走“整理”模式）（SPEC §6.4） */
export function AccountsPage() {
  const { accounts, transactions, actions } = useAppData();

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AccountFormState>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [reorderMode, setReorderMode] = useState(false);

  const activeAccounts = useMemo(() => sortAccountsByOrder(accounts.filter((a) => !a.archived)), [accounts]);
  const archivedAccounts = useMemo(() => sortAccountsByOrder(accounts.filter((a) => a.archived)), [accounts]);
  // 总资产只统计仍在使用中的账户，已归档账户视为不再参与当前资产盘点
  const totalCents = useMemo(() => totalAssetsCents(activeAccounts, transactions), [activeAccounts, transactions]);

  // 整理模式至少需要两个在用账户，数量不足时自动退出
  const canReorder = activeAccounts.length > 1;
  const reordering = reorderMode && canReorder;
  useEffect(() => {
    if (!canReorder) setReorderMode(false);
  }, [canReorder]);

  const balancesById = useMemo(() => {
    const map = new Map<string, number>();
    for (const account of accounts) {
      map.set(account.id, accountBalanceCents(account, transactions));
    }
    return map;
  }, [accounts, transactions]);

  function balanceOf(account: Account): number {
    return balancesById.get(account.id) ?? 0;
  }

  function openCreateForm() {
    setEditingId(null);
    setForm(emptyForm());
    setFormOpen(true);
  }

  function openEditForm(account: Account) {
    setEditingId(account.id);
    setForm(formFromAccount(account));
    setFormOpen(true);
  }

  const parsedBalance = parseSignedYuan(form.balanceInput);
  const canSubmit = form.name.trim().length > 0 && graphemeLength(form.icon) === 1 && parsedBalance !== null && !saving;

  async function handleSave() {
    if (parsedBalance === null || saving) return;
    setSaving(true);
    const draft = {
      id: editingId ?? undefined,
      name: form.name.trim(),
      icon: form.icon,
      color: form.color,
      type: form.type,
      initialBalanceCents: parsedBalance,
    };
    const ok = await actions.saveAccount(draft);
    setSaving(false);
    if (ok) setFormOpen(false);
  }

  function handleDeleteConfirm() {
    if (!confirmDeleteId) return;
    setDeleting(true);
    void actions
      .deleteAccount(confirmDeleteId)
      .then((ok) => {
        if (ok) setFormOpen(false);
      })
      .finally(() => {
        setDeleting(false);
        setConfirmDeleteId(null);
      });
  }

  async function handleToggleArchived() {
    if (!editingId) return;
    const target = accounts.find((a) => a.id === editingId);
    if (!target) return;
    const ok = await actions.setAccountArchived(target.id, !target.archived);
    if (ok) setFormOpen(false);
  }

  function moveUp(id: string) {
    void actions.reorderAccounts(moveAccount(activeAccounts, id, -1));
  }

  function moveDown(id: string) {
    void actions.reorderAccounts(moveAccount(activeAccounts, id, 1));
  }

  const editingAccount = editingId ? accounts.find((a) => a.id === editingId) : undefined;
  const isEmpty = activeAccounts.length === 0 && archivedAccounts.length === 0;

  const headerActions = (
    <>
      {canReorder && (
        <Button variant={reordering ? 'primary' : 'ghost'} onClick={() => setReorderMode((v) => !v)} aria-pressed={reordering}>
          {reordering ? '完成' : '整理'}
        </Button>
      )}
      {!reordering && (
        <Button variant="primary" onClick={openCreateForm}>
          <Icon name="plus" size={18} />
          新建
        </Button>
      )}
    </>
  );

  function renderCard(account: Account, index: number) {
    return (
      <AccountCard
        key={account.id}
        account={account}
        balanceCents={balanceOf(account)}
        reordering={reordering}
        canMoveUp={index > 0}
        canMoveDown={index < activeAccounts.length - 1}
        onOpen={openEditForm}
        onMoveUp={moveUp}
        onMoveDown={moveDown}
      />
    );
  }

  return (
    <>
      <PageHeader title="账户" actions={headerActions} />

      <section class="accounts-summary" aria-label="总资产">
        <p class="field-label">总资产</p>
        <MoneyText cents={totalCents} tone="auto" size="display" />
        <SavingsGoal totalCents={totalCents} />
      </section>

      {isEmpty ? (
        <section class="accounts-empty">
          <span class="accounts-empty-icon" aria-hidden="true">
            <Icon name="wallet" size={40} />
          </span>
          <p class="accounts-empty-title">还没有账户</p>
          <p class="muted accounts-empty-hint">先添加一个账户，才能开始记账</p>
          <Button variant="primary" onClick={openCreateForm}>
            新建账户
          </Button>
        </section>
      ) : (
        <>
          <ul class="accounts-list">{activeAccounts.map(renderCard)}</ul>

          {archivedAccounts.length > 0 && (
            <section class="accounts-archived" aria-label="已归档账户">
              <h2 class="accounts-archived-title">已归档</h2>
              <ul class="accounts-list">{archivedAccounts.map(renderCard)}</ul>
            </section>
          )}
        </>
      )}

      <Sheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        label={editingId ? '编辑账户' : '新建账户'}
        title={editingId ? '编辑账户' : '新建账户'}
        footer={
          <Button variant="primary" block disabled={!canSubmit} onClick={() => void handleSave()}>
            保存
          </Button>
        }
      >
        <div class="accounts-form">
          <label class="accounts-field">
            <span class="field-label">名称</span>
            <input
              type="text"
              class="accounts-name-input"
              value={form.name}
              maxLength={ACCOUNT_NAME_MAX}
              placeholder="如：招行储蓄卡"
              onInput={(e) => {
                const value = truncateGraphemes((e.currentTarget as HTMLInputElement).value, ACCOUNT_NAME_MAX);
                setForm((f) => ({ ...f, name: value }));
              }}
            />
          </label>

          <div>
            <p class="field-label">图标</p>
            <div class="accounts-icon-row">
              {ICON_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  class={`accounts-icon-option${form.icon === preset ? ' is-selected' : ''}`}
                  aria-label={`选择图标 ${preset}`}
                  onClick={() => setForm((f) => ({ ...f, icon: preset }))}
                >
                  {preset}
                </button>
              ))}
              <input
                type="text"
                class="accounts-icon-input"
                value={(ICON_PRESETS as readonly string[]).includes(form.icon) ? '' : form.icon}
                aria-label="自定义图标"
                onInput={(e) => {
                  const value = truncateGraphemes((e.currentTarget as HTMLInputElement).value, 1);
                  setForm((f) => ({ ...f, icon: value }));
                }}
              />
            </div>
          </div>

          <div>
            <p class="field-label">颜色</p>
            <div class="accounts-color-row" role="radiogroup" aria-label="选择颜色">
              {COLOR_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={form.color === key}
                  aria-label={`颜色 ${key}`}
                  class={`accounts-color-swatch${form.color === key ? ' is-selected' : ''}`}
                  style={{ '--swatch-color': colorToken(key) }}
                  onClick={() => setForm((f) => ({ ...f, color: key }))}
                />
              ))}
            </div>
          </div>

          <div>
            <p class="field-label">类型</p>
            <SegmentedControl
              options={TYPE_OPTIONS}
              value={form.type}
              onChange={(v) => setForm((f) => ({ ...f, type: v }))}
              ariaLabel="选择账户类型"
            />
          </div>

          <label class="accounts-field">
            <span class="field-label">起始余额</span>
            <input
              type="text"
              inputMode="decimal"
              class="accounts-balance-input"
              value={form.balanceInput}
              placeholder="0.00"
              onInput={(e) => {
                const value = (e.currentTarget as HTMLInputElement).value;
                setForm((f) => ({ ...f, balanceInput: value }));
              }}
            />
            <span class="muted accounts-balance-hint">支持输入负数，如 -128.50 表示已有欠款</span>
          </label>

          {editingAccount && (
            <div class="accounts-secondary">
              <Button variant="ghost" block onClick={() => void handleToggleArchived()}>
                <Icon name={editingAccount.archived ? 'unarchive' : 'archive'} size={18} />
                {editingAccount.archived ? '取消归档' : '归档'}
              </Button>
              <Button variant="danger" block onClick={() => setConfirmDeleteId(editingAccount.id)}>
                <Icon name="trash" size={18} />
                删除账户
              </Button>
            </div>
          )}
        </div>
      </Sheet>

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="删除账户"
        message="删除后不可恢复。若该账户仍有关联交易，将无法删除，可改为归档。"
        confirmLabel="删除"
        danger
        busy={deleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </>
  );
}
