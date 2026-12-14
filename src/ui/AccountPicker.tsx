import type { Account } from '../domain';
import { colorToken } from './colorToken';
import './accountpicker.css';

interface AccountPickerProps {
  /** 传入全量账户列表，组件内部隐藏已归档账户 */
  readonly accounts: readonly Account[];
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
  /** 转账场景下排除掉已被另一侧选中的账户，避免转入转出选择同一账户 */
  readonly excludeId?: string | null;
  readonly label: string;
  readonly emptyHint?: string;
}

/** 账户选择器：横向滚动的胶囊列表，仅展示未归档账户（已选中的除外） */
export function AccountPicker({ accounts, selectedId, onSelect, excludeId = null, label, emptyHint = '暂无可选账户' }: AccountPickerProps) {
  const options = accounts.filter((a) => (!a.archived || a.id === selectedId) && a.id !== excludeId);
  return (
    <div class="account-picker">
      <p class="field-label">{label}</p>
      {options.length === 0 ? (
        <p class="account-picker-empty muted">{emptyHint}</p>
      ) : (
        <div class="account-picker-row" role="radiogroup" aria-label={label}>
          {options.map((account) => (
            <button
              key={account.id}
              type="button"
              class={`account-chip${selectedId === account.id ? ' is-selected' : ''}`}
              role="radio"
              aria-checked={selectedId === account.id}
              style={{ '--chip-color': colorToken(account.color) }}
              onClick={() => onSelect(account.id)}
            >
              <span class="account-chip-icon" aria-hidden="true">
                {account.icon}
              </span>
              <span class="account-chip-name">{account.name}</span>
              {selectedId === account.id && (
                <span class="account-chip-check" aria-hidden="true">
                  ✓
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
