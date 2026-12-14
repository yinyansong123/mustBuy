import type { Account, Category, Transaction } from '../../domain';
import { colorToken } from '../../ui/colorToken';
import { MoneyText } from '../../ui/MoneyText';
import { describeTransaction } from '../transactions/describeTransaction';
import './transactionrow.css';

interface TransactionRowProps {
  readonly transaction: Transaction;
  readonly accounts: readonly Account[];
  readonly categories: readonly Category[];
  readonly onSelect: (transaction: Transaction) => void;
}

/** 单条交易行：分类色图标 + 标题 + 「账户 · 备注」 + 金额；整行可点，进入详情（SPEC §6.1） */
export function TransactionRow({ transaction, accounts, categories, onSelect }: TransactionRowProps) {
  const { icon, title, colorKey, accountLabel } = describeTransaction(transaction, accounts, categories);
  const tone = transaction.type === 'transfer' ? 'neutral' : transaction.type;
  const signedCents = transaction.type === 'expense' ? -transaction.amountCents : transaction.amountCents;
  const secondary = [accountLabel, transaction.note].filter(Boolean).join(' · ');

  return (
    <li class="tx-row">
      <button type="button" class="tx-row-btn" onClick={() => onSelect(transaction)}>
        <span
          class="tx-row-icon"
          aria-hidden="true"
          style={colorKey ? { '--row-color': colorToken(colorKey) } : undefined}
        >
          {icon}
        </span>
        <span class="tx-row-main">
          <span class="tx-row-title">{title}</span>
          {secondary && <span class="tx-row-note muted">{secondary}</span>}
        </span>
        <MoneyText cents={tone === 'neutral' ? transaction.amountCents : signedCents} tone={tone} class="tx-row-amount" />
      </button>
    </li>
  );
}
