import { useState } from 'preact/hooks';
import { AMOUNT_CENTS_MAX, formatCents, yuanToCents } from '../../domain';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { getBrowserStore } from '../entry/lastUsed';
import { goalProgress, loadGoalCents, saveGoalCents } from './goalLogic';

interface SavingsGoalProps {
  readonly totalCents: number;
}

/** 总资产下方的储蓄目标进度条：显示完成百分比、距目标差额，点击可修改目标额度 */
export function SavingsGoal({ totalCents }: SavingsGoalProps) {
  const [goalCents, setGoalCents] = useState(() => loadGoalCents(getBrowserStore()));
  const [editing, setEditing] = useState(false);
  const [input, setInput] = useState('');

  const progress = goalProgress(totalCents, goalCents);
  const parsed = yuanToCents(input);
  const canSave = parsed !== null && parsed > 0 && parsed <= AMOUNT_CENTS_MAX;

  function openEditor() {
    setInput(String(goalCents / 100));
    setEditing(true);
  }

  function handleSave() {
    if (parsed === null || !canSave) return;
    saveGoalCents(getBrowserStore(), parsed);
    setGoalCents(parsed);
    setEditing(false);
  }

  return (
    <>
      <button type="button" class="goal" onClick={openEditor} aria-label={`储蓄目标 ${formatCents(goalCents)}，点击修改`}>
        <span class="goal-head">
          <span class="goal-label">储蓄目标 {formatCents(goalCents)}</span>
          <span class="goal-percent">{progress.percentText}%</span>
        </span>
        <span
          class="goal-track"
          role="progressbar"
          aria-label="储蓄目标完成度"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress.ratio * 100)}
        >
          <span class={`goal-fill${progress.reached ? ' is-reached' : ''}`} style={{ transform: `scaleX(${progress.ratio})` }} />
        </span>
        <span class="goal-foot">
          {progress.reached ? '已达成目标' : `还差 ${formatCents(progress.remainingCents)}`}
          <Icon name="edit" size={14} />
        </span>
      </button>

      <Sheet
        open={editing}
        onClose={() => setEditing(false)}
        label="修改储蓄目标"
        title="储蓄目标"
        footer={
          <Button variant="primary" block disabled={!canSave} onClick={handleSave}>
            保存
          </Button>
        }
      >
        <label class="accounts-field">
          <span class="field-label">目标额度（元）</span>
          <input
            type="text"
            inputMode="decimal"
            class="accounts-balance-input"
            value={input}
            placeholder="1500000"
            onInput={(e) => setInput((e.currentTarget as HTMLInputElement).value)}
          />
          {!canSave && input.trim() !== '' && <span class="muted accounts-balance-hint">请输入大于 0 的金额</span>}
        </label>
      </Sheet>
    </>
  );
}
