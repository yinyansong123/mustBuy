import type { Account, Category, Transaction } from '../../domain';
import type { TransactionGroup } from '../home/groupByDate';
import { TransactionRow } from '../home/TransactionRow';
import { formatSubtotal } from './totals';
import './transactiongroups.css';

interface TransactionGroupsProps {
  readonly groups: readonly TransactionGroup[];
  readonly accounts: readonly Account[];
  readonly categories: readonly Category[];
  readonly onSelect: (transaction: Transaction) => void;
}

/** 按日分组的交易列表：组头左侧日期、右侧当日收支小计（首页与账单页共用） */
export function TransactionGroups({ groups, accounts, categories, onSelect }: TransactionGroupsProps) {
  return (
    <>
      {groups.map((group) => {
        const subtotal = formatSubtotal(group.incomeCents, group.expenseCents);
        return (
          <section class="tx-group" key={group.dateKey} aria-label={group.label}>
            <div class="tx-group-head">
              <h3 class="tx-group-label">{group.label}</h3>
              {subtotal && <p class="tx-group-sum num">{subtotal}</p>}
            </div>
            <ul class="tx-list">
              {group.items.map((tx) => (
                <TransactionRow key={tx.id} transaction={tx} accounts={accounts} categories={categories} onSelect={onSelect} />
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}
