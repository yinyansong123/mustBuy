import { formatCents } from '../domain';

type MoneyTone = 'income' | 'expense' | 'neutral' | 'auto';
type MoneySize = 'sm' | 'lg' | 'display';

interface MoneyTextProps {
  readonly cents: number;
  /** auto：按数值正负自动选色（正=收入色，负=支出色，0=默认墨色）；其余为显式指定业务语义色 */
  readonly tone?: MoneyTone;
  readonly size?: MoneySize;
  readonly class?: string;
}

function resolveTone(tone: MoneyTone, cents: number): Exclude<MoneyTone, 'auto'> {
  if (tone !== 'auto') return tone;
  if (cents > 0) return 'income';
  if (cents < 0) return 'expense';
  return 'neutral';
}

/** 金额展示：Archivo 等宽数字 + 千分位（domain.formatCents），按业务语义着色（SPEC §5.1） */
export function MoneyText({ cents, tone = 'neutral', size, class: extraClass = '' }: MoneyTextProps) {
  const resolved = resolveTone(tone, cents);
  const toneClass = resolved === 'neutral' ? '' : ` amount-${resolved}`;
  const sizeClass = size ? ` amount--${size}` : '';
  return <span class={`amount${toneClass}${sizeClass}${extraClass ? ` ${extraClass}` : ''}`}>{formatCents(cents)}</span>;
}
