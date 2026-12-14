import { useMemo, useRef, useState } from 'preact/hooks';
import {
  sortAccountsByOrder,
  sortPendingWishes,
  sortResolvedWishes,
  summarizeWishes,
  toLocalDate,
  totalAssetsCents,
  wishDaysThought,
  type Wish,
} from '../../domain';
import { useAppData } from '../../state/AppData';
import { Button } from '../../ui/Button';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { Icon } from '../../ui/Icon';
import { PageHeader } from '../../ui/PageHeader';
import { useToast } from '../../ui/Toast';
import { useNow } from '../../ui/useNow';
import { EntrySheet } from '../entry/EntrySheet';
import { WishItem } from './WishItem';
import { WishResolvedItem } from './WishResolvedItem';
import { WishSheet } from './WishSheet';
import { WishSummary } from './WishSummary';
import { buildBuyPrefill, formatAbandonToast } from './wishLogic';
import './wishes.css';

/** 心愿页：先记下一时冲动想买的东西，冷静几天再决定「买了」还是「不买了」 */
export function WishesPage() {
  const { wishes, accounts, transactions, actions } = useAppData();
  const toast = useToast();
  const today = toLocalDate(useNow());

  const [formOpen, setFormOpen] = useState(false);
  const [editingWish, setEditingWish] = useState<Wish | null>(null);
  const [buyingWish, setBuyingWish] = useState<Wish | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Wish | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [doneExpanded, setDoneExpanded] = useState(false);
  // 正在处理中的心愿，避免连点重复触发
  const busyIds = useRef(new Set<string>());

  // 总资产只统计在用账户，与账户页口径一致
  const assetsCents = useMemo(() => {
    const active = sortAccountsByOrder(accounts.filter((a) => !a.archived));
    return totalAssetsCents(active, transactions);
  }, [accounts, transactions]);
  const summary = useMemo(() => summarizeWishes(wishes, assetsCents), [wishes, assetsCents]);
  const pending = useMemo(() => sortPendingWishes(wishes), [wishes]);
  const resolved = useMemo(() => sortResolvedWishes(wishes), [wishes]);

  function openCreate() {
    setEditingWish(null);
    setFormOpen(true);
  }

  function openEdit(wish: Wish) {
    setEditingWish(wish);
    setFormOpen(true);
  }

  async function handleAbandon(wish: Wish) {
    if (busyIds.current.has(wish.id)) return;
    busyIds.current.add(wish.id);
    const ok = await actions.setWishStatus(wish.id, 'abandoned').finally(() => busyIds.current.delete(wish.id));
    if (!ok) return;
    toast(formatAbandonToast(wish), {
      action: { label: '撤销', onClick: () => void actions.setWishStatus(wish.id, 'pending') },
    });
  }

  // 记一笔保存成功后才把心愿标记为已买；中途关闭面板则保持待决定
  async function handleBoughtSaved() {
    if (!buyingWish) return;
    const ok = await actions.setWishStatus(buyingWish.id, 'bought');
    if (!ok) toast('已记账，但心愿状态未更新，请手动标记为已买，避免重复记账');
  }

  async function handleDeleteConfirm() {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setDeleting(true);
    const ok = await actions.deleteWish(target.id);
    setDeleting(false);
    setPendingDelete(null);
    if (!ok) return;
    setFormOpen(false);
    toast('已删除', { action: { label: '撤销', onClick: () => void actions.restoreWish(target) } });
  }

  const isEmpty = wishes.length === 0;

  return (
    <>
      <PageHeader
        title="心愿"
        actions={
          <Button variant="primary" onClick={openCreate}>
            <Icon name="plus" size={18} />
            新增
          </Button>
        }
      />

      {isEmpty ? (
        <section class="wishes-empty">
          <span class="wishes-empty-icon" aria-hidden="true">
            <Icon name="heart" size={40} />
          </span>
          <p class="wishes-empty-title">还没有心愿</p>
          <p class="muted wishes-empty-hint">突然想买的东西先记在这里，冷静几天再决定</p>
          <Button variant="primary" onClick={openCreate}>
            记下第一个心愿
          </Button>
        </section>
      ) : (
        <>
          <WishSummary summary={summary} />

          {pending.length > 0 ? (
            <ul class="wishes-list" aria-label="待决定的心愿">
              {pending.map((wish) => (
                <WishItem
                  key={wish.id}
                  wish={wish}
                  daysThought={wishDaysThought(wish, today)}
                  onEdit={openEdit}
                  onBought={setBuyingWish}
                  onAbandon={(w) => void handleAbandon(w)}
                />
              ))}
            </ul>
          ) : (
            <p class="muted wishes-pending-empty">暂时没有待决定的心愿</p>
          )}

          {resolved.length > 0 && (
            <section class="wishes-done" aria-label="已完成的心愿">
              <button
                type="button"
                class="wishes-done-toggle"
                aria-expanded={doneExpanded}
                aria-controls="wishes-done-list"
                onClick={() => setDoneExpanded((v) => !v)}
              >
                <span>已完成 ({resolved.length})</span>
                <span class={`wishes-done-chevron${doneExpanded ? ' is-open' : ''}`}>
                  <Icon name="chevron-right" size={18} />
                </span>
              </button>
              <ul id="wishes-done-list" class="wishes-list" hidden={!doneExpanded}>
                {resolved.map((wish) => (
                  <WishResolvedItem
                    key={wish.id}
                    wish={wish}
                    onRestore={(w) => void actions.setWishStatus(w.id, 'pending')}
                    onDelete={setPendingDelete}
                  />
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      <WishSheet open={formOpen} onClose={() => setFormOpen(false)} wish={editingWish} onRequestDelete={setPendingDelete} />

      <EntrySheet
        open={buyingWish !== null}
        onClose={() => setBuyingWish(null)}
        onSaved={() => void handleBoughtSaved()}
        prefill={buyingWish ? buildBuyPrefill(buyingWish) : undefined}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        title="删除心愿"
        message="删除后会从列表中移除，不影响已记的账。"
        confirmLabel="删除"
        danger
        busy={deleting}
        onConfirm={() => void handleDeleteConfirm()}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
}
