import { MoneyText } from '../../ui/MoneyText';
import type { Account, Category, Transaction } from '../../domain';
import './transactionrow.css';

interface TransactionRowProps {
  readonly transaction: Transaction;
  readonly accounts: readonly Account[];
  readonly categories: readonly Category[];
}

interface Description {
  readonly icon: string;
  readonly title: string;
}

function describe(tx: Transaction, accounts: readonly Account[], categories: readonly Category[]): Description {
  if (tx.type === 'transfer') {
    const from = accounts.find((a) => a.id === tx.accountId)?.name ?? '未知账户';
    const to = accounts.find((a) => a.id === tx.toAccountId)?.name ?? '未知账户';
    return { icon: '🔁', title: `${from} → ${to}` };
  }
  const category = categories.find((c) => c.id === tx.categoryId);
  return { icon: category?.icon ?? '📦', title: category?.name ?? '未知分类' };
}

/** 单条交易行：图标 + 分类或转账说明 + 备注 + 金额（SPEC §6.1） */
export function TransactionRow({ transaction, accounts, categories }: TransactionRowProps) {
  const { icon, title } = describe(transaction, accounts, categories);
  const tone = transaction.type === 'transfer' ? 'neutral' : transaction.type;
  const signedCents = transaction.type === 'expense' ? -transaction.amountCents : transaction.amountCents;

  return (
    <li class="tx-row">
      <span class="tx-row-icon" aria-hidden="true">
        {icon}
      </span>
      <div class="tx-row-main">
        <p class="tx-row-title">{title}</p>
        {transaction.note && <p class="tx-row-note muted">{transaction.note}</p>}
      </div>
      <MoneyText cents={tone === 'neutral' ? transaction.amountCents : signedCents} tone={tone} class="tx-row-amount" />
    </li>
  );
}
