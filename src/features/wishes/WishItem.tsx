import { isCoolingDue, type Wish } from '../../domain';
import { Button } from '../../ui/Button';
import { MoneyText } from '../../ui/MoneyText';
import { formatDaysThought } from './wishLogic';

interface WishItemProps {
  readonly wish: Wish;
  /** 已想了几天（由页面按今天统一计算） */
  readonly daysThought: number;
  readonly onEdit: (wish: Wish) => void;
  readonly onBought: (wish: Wish) => void;
  readonly onAbandon: (wish: Wish) => void;
}

/** 待决定心愿：点击主体编辑；底部两个独立按钮「买了 / 不买了」；想满冷静期后给出温和提醒 */
export function WishItem({ wish, daysThought, onEdit, onBought, onAbandon }: WishItemProps) {
  const cooled = isCoolingDue(daysThought);

  return (
    <li class="wish-item">
      <button type="button" class="wish-item-body" onClick={() => onEdit(wish)}>
        <span class="wish-item-head">
          <span class="wish-item-name">{wish.name}</span>
          {wish.estimatedCents === null ? (
            <span class="wish-item-price muted">价格待定</span>
          ) : (
            <MoneyText cents={wish.estimatedCents} class="wish-item-price" />
          )}
        </span>
        {wish.note && <span class="wish-item-note muted">{wish.note}</span>}
        <span class="wish-item-meta">
          <span class="wish-item-days muted">{formatDaysThought(daysThought)}</span>
          {cooled && <span class="wish-item-cooling">想了一周了，还想买吗？</span>}
        </span>
      </button>
      <div class="wish-item-actions">
        <Button variant="primary" class="wish-action" aria-label={`买了 ${wish.name}`} onClick={() => onBought(wish)}>
          买了
        </Button>
        <Button variant="ghost" class="wish-action" aria-label={`不买了 ${wish.name}`} onClick={() => onAbandon(wish)}>
          不买了
        </Button>
      </div>
    </li>
  );
}
