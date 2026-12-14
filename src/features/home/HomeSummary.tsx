import { MoneyText } from '../../ui/MoneyText';

interface HomeSummaryProps {
  readonly month: number;
  readonly incomeCents: number;
  readonly expenseCents: number;
}

/** 本月汇总：结余为主视觉，收入/支出为次要信息 */
export function HomeSummary({ month, incomeCents, expenseCents }: HomeSummaryProps) {
  return (
    <section class="home-summary" aria-label={`${month}月收支汇总`}>
      <p class="field-label">{month}月结余</p>
      <MoneyText cents={incomeCents - expenseCents} tone="auto" size="display" />
      <div class="home-summary-sub">
        <p class="home-summary-item">
          <span class="field-label">收入</span>
          <MoneyText cents={incomeCents} tone="income" />
        </p>
        <p class="home-summary-item">
          <span class="field-label">支出</span>
          <MoneyText cents={expenseCents} tone="expense" />
        </p>
      </div>
    </section>
  );
}
