import { useMemo, useState } from 'preact/hooks';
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
import { MoneyText } from '../../ui/MoneyText';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { Sheet } from '../../ui/Sheet';
import './accounts.css';

/** 新建/编辑账户表单的预置图标（允许用户在旁边的输入框手动改成其他 emoji） */
const ICON_PRESETS = ['💵', '💳', '🏦', '💰', '👛', '📱', '🧧', '💴'] as const;

const TYPE_OPTIONS: readonly { readonly value: AccountType; readonly label: string }[] = [
  { value: 'cash', label: '现金' },
  { value: 'debit', label: '储蓄卡' },
  { value: 'credit', label: '信用卡' },
];

function typeLabel(type: AccountType): string {
  if (type === 'cash') return '现金';
  if (type === 'debit') return '储蓄卡';
  return '信用卡';
}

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

/** 账户页：总资产汇总 + 账户卡片列表（排序/归档/删除）+ 新建/编辑账户表单（SPEC §6.4） */
export function AccountsPage() {
  const { accounts, transactions, actions } = useAppData();

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AccountFormState>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const activeAccounts = useMemo(() => sortAccountsByOrder(accounts.filter((a) => !a.archived)), [accounts]);
  const archivedAccounts = useMemo(() => sortAccountsByOrder(accounts.filter((a) => a.archived)), [accounts]);
  // 总资产只统计仍在使用中的账户，已归档账户视为不再参与当前资产盘点
  const totalCents = useMemo(() => totalAssetsCents(activeAccounts, transactions), [activeAccounts, transactions]);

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
    void actions.deleteAccount(confirmDeleteId).finally(() => {
      setDeleting(false);
      setConfirmDeleteId(null);
    });
  }

  function toggleArchived(account: Account) {
    void actions.setAccountArchived(account.id, !account.archived);
  }

  function moveUp(id: string) {
    void actions.reorderAccounts(moveAccount(activeAccounts, id, -1));
  }

  function moveDown(id: string) {
    void actions.reorderAccounts(moveAccount(activeAccounts, id, 1));
  }

  const isEmpty = activeAccounts.length === 0 && archivedAccounts.length === 0;

  return (
    <>
      <section class="accounts-summary" aria-label="总资产">
        <p class="field-label">总资产</p>
        <MoneyText cents={totalCents} tone="auto" size="display" />
      </section>

      <div class="accounts-head">
        <h2 class="page-title">账户</h2>
        <Button variant="primary" onClick={openCreateForm}>
          ＋ 新建账户
        </Button>
      </div>

      {isEmpty ? (
        <section class="accounts-empty">
          <p class="accounts-empty-emoji" aria-hidden="true">
            💳
          </p>
          <p class="accounts-empty-title">还没有账户</p>
          <p class="muted accounts-empty-hint">先添加一个账户，才能开始记账</p>
          <Button variant="primary" onClick={openCreateForm}>
            新建账户
          </Button>
        </section>
      ) : (
        <>
          <ul class="accounts-list">
            {activeAccounts.map((account, index) => {
              const balance = balanceOf(account);
              const isDebt = account.type === 'credit' && balance < 0;
              return (
                <li key={account.id} class="accounts-card" style={{ '--acc-color': colorToken(account.color) }}>
                  <div class="accounts-card-top">
                    <span class="accounts-icon" aria-hidden="true">
                      {account.icon}
                    </span>
                    <div class="accounts-main">
                      <p class="accounts-name">{account.name}</p>
                      <p class="muted accounts-type">{typeLabel(account.type)}</p>
                    </div>
                    <div class="accounts-balance">
                      {isDebt ? (
                        <span class="accounts-debt">
                          <span class="accounts-debt-label">欠款</span>
                          <MoneyText cents={Math.abs(balance)} tone="expense" size="lg" />
                        </span>
                      ) : (
                        <MoneyText cents={balance} tone="auto" size="lg" />
                      )}
                    </div>
                  </div>
                  <div class="accounts-actions">
                    <div class="accounts-reorder">
                      <button type="button" class="icon-btn" aria-label="上移" disabled={index === 0} onClick={() => moveUp(account.id)}>
                        ↑
                      </button>
                      <button
                        type="button"
                        class="icon-btn"
                        aria-label="下移"
                        disabled={index === activeAccounts.length - 1}
                        onClick={() => moveDown(account.id)}
                      >
                        ↓
                      </button>
                    </div>
                    <div class="accounts-ops">
                      <button type="button" class="icon-btn" aria-label="编辑" onClick={() => openEditForm(account)}>
                        ✎
                      </button>
                      <button type="button" class="icon-btn" aria-label="归档" onClick={() => toggleArchived(account)}>
                        📥
                      </button>
                      <button type="button" class="icon-btn" aria-label="删除" onClick={() => setConfirmDeleteId(account.id)}>
                        🗑
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {archivedAccounts.length > 0 && (
            <section class="accounts-archived" aria-label="已归档账户">
              <h2 class="accounts-archived-title">已归档</h2>
              <ul class="accounts-list">
                {archivedAccounts.map((account) => {
                  const balance = balanceOf(account);
                  const isDebt = account.type === 'credit' && balance < 0;
                  return (
                    <li key={account.id} class="accounts-card accounts-card--archived" style={{ '--acc-color': colorToken(account.color) }}>
                      <div class="accounts-card-top">
                        <span class="accounts-icon" aria-hidden="true">
                          {account.icon}
                        </span>
                        <div class="accounts-main">
                          <p class="accounts-name">{account.name}</p>
                          <p class="muted accounts-type">{typeLabel(account.type)} · 已归档</p>
                        </div>
                        <div class="accounts-balance">
                          {isDebt ? (
                            <span class="accounts-debt">
                              <span class="accounts-debt-label">欠款</span>
                              <MoneyText cents={Math.abs(balance)} tone="expense" size="lg" />
                            </span>
                          ) : (
                            <MoneyText cents={balance} tone="auto" size="lg" />
                          )}
                        </div>
                      </div>
                      <div class="accounts-actions">
                        <div class="accounts-reorder" aria-hidden="true" />
                        <div class="accounts-ops">
                          <button type="button" class="icon-btn" aria-label="取消归档" onClick={() => toggleArchived(account)}>
                            📤
                          </button>
                          <button type="button" class="icon-btn" aria-label="删除" onClick={() => setConfirmDeleteId(account.id)}>
                            🗑
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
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
