import type { Wish } from '../../domain';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { MoneyText } from '../../ui/MoneyText';
import { formatResolvedDate } from './wishLogic';

interface WishResolvedItemProps {
  readonly wish: Wish;
  readonly onRestore: (wish: Wish) => void;
  readonly onDelete: (wish: Wish) => void;
}

/** 已完成心愿：状态标签 + 名称 + 价格 + 处理日期；可恢复为待决定或删除 */
export function WishResolvedItem({ wish, onRestore, onDelete }: WishResolvedItemProps) {
  const bought = wish.status === 'bought';

  return (
    <li class={`wish-done${bought ? '' : ' is-abandoned'}`}>
      <div class="wish-done-main">
        <span class={`wish-tag ${bought ? 'wish-tag--bought' : 'wish-tag--abandoned'}`}>{bought ? '已买' : '没买'}</span>
        <span class="wish-done-name">{wish.name}</span>
        {wish.estimatedCents !== null && <MoneyText cents={wish.estimatedCents} class="wish-done-price" />}
      </div>
      <div class="wish-done-foot">
        <span class="wish-done-date muted">{formatResolvedDate(wish.resolvedAt)}</span>
        <span class="wish-done-actions">
          <Button variant="quiet" class="wish-done-restore" aria-label={`恢复 ${wish.name}`} onClick={() => onRestore(wish)}>
            恢复
          </Button>
          <button type="button" class="icon-btn" aria-label={`删除 ${wish.name}`} onClick={() => onDelete(wish)}>
            <Icon name="trash" size={18} />
          </button>
        </span>
      </div>
    </li>
  );
}
