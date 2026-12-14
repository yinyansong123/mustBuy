import type { WishSummary as WishSummaryData } from '../../domain';
import { Icon } from '../../ui/Icon';
import { MoneyText } from '../../ui/MoneyText';
import { formatAssetRatio } from './wishLogic';

interface WishSummaryProps {
  readonly summary: WishSummaryData;
}

/** 心愿汇总卡：待买合计 + 占总资产比例，以及「不买了」省下的钱 */
export function WishSummary({ summary }: WishSummaryProps) {
  const ratioText = formatAssetRatio(summary.pendingRatioOfAssets);

  return (
    <section class="wishes-summary" aria-label="心愿汇总">
      <p class="field-label">
        待买合计 · {summary.pendingCount} 项
      </p>
      <MoneyText cents={summary.pendingCents} size="display" />
      {ratioText && <p class="wishes-ratio">约占总资产 {ratioText}</p>}
      {summary.savedCents > 0 && (
        <p class="wishes-saved">
          <Icon name="check" size={16} />
          <span>
            不买了，已省下 <MoneyText cents={summary.savedCents} tone="income" />
          </span>
        </p>
      )}
    </section>
  );
}
