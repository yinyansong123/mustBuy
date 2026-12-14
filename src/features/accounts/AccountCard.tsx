import type { Account, AccountType } from '../../domain';
import { colorToken } from '../../ui/colorToken';
import { Icon } from '../../ui/Icon';
import { MoneyText } from '../../ui/MoneyText';

function typeLabel(type: AccountType): string {
  if (type === 'cash') return '现金';
  if (type === 'debit') return '储蓄卡';
  return '信用卡';
}

interface AccountCardProps {
  readonly account: Account;
  readonly balanceCents: number;
  /** 整理模式：卡片不可点击，右侧显示上移/下移按钮 */
  readonly reordering: boolean;
  readonly canMoveUp: boolean;
  readonly canMoveDown: boolean;
  readonly onOpen: (account: Account) => void;
  readonly onMoveUp: (id: string) => void;
  readonly onMoveDown: (id: string) => void;
}

/** 卡片主体：图标 + 名称/类型 + 余额（信用卡负余额以“欠款”展示） */
function CardBody({ account, balanceCents }: { readonly account: Account; readonly balanceCents: number }) {
  const isDebt = account.type === 'credit' && balanceCents < 0;
  return (
    <>
      <span class="accounts-icon" aria-hidden="true">
        {account.icon}
      </span>
      <span class="accounts-main">
        <span class="accounts-name">{account.name}</span>
        <span class="muted accounts-type">
          {typeLabel(account.type)}
          {account.archived ? ' · 已归档' : ''}
        </span>
      </span>
      <span class="accounts-balance">
        {isDebt ? (
          <span class="accounts-debt">
            <span class="accounts-debt-label">欠款</span>
            <MoneyText cents={Math.abs(balanceCents)} tone="expense" size="lg" />
          </span>
        ) : (
          <MoneyText cents={balanceCents} tone="auto" size="lg" />
        )}
      </span>
    </>
  );
}

/** 账户卡片：普通模式整卡可点开编辑；整理模式下改为排序按钮 */
export function AccountCard(props: AccountCardProps) {
  const { account, balanceCents, reordering, canMoveUp, canMoveDown, onOpen, onMoveUp, onMoveDown } = props;
  const className = `accounts-card${account.archived ? ' accounts-card--archived' : ''}`;
  const style = { '--acc-color': colorToken(account.color) };

  if (!reordering) {
    return (
      <li class={className} style={style}>
        <button type="button" class="accounts-card-body accounts-card-body--tap" onClick={() => onOpen(account)}>
          <CardBody account={account} balanceCents={balanceCents} />
          <span class="accounts-chevron" aria-hidden="true">
            <Icon name="chevron-right" size={18} />
          </span>
        </button>
      </li>
    );
  }

  return (
    <li class={className} style={style}>
      <div class="accounts-card-body">
        <CardBody account={account} balanceCents={balanceCents} />
      </div>
      {!account.archived && (
        <div class="accounts-reorder">
          <button type="button" class="icon-btn" aria-label={`上移${account.name}`} disabled={!canMoveUp} onClick={() => onMoveUp(account.id)}>
            <Icon name="arrow-up" size={20} />
          </button>
          <button type="button" class="icon-btn" aria-label={`下移${account.name}`} disabled={!canMoveDown} onClick={() => onMoveDown(account.id)}>
            <Icon name="arrow-down" size={20} />
          </button>
        </div>
      )}
    </li>
  );
}
