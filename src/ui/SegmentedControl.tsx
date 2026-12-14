import './segmentedcontrol.css';

export interface SegmentOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

interface SegmentedControlProps<T extends string> {
  readonly options: readonly SegmentOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly ariaLabel: string;
  /** 禁用后整体不可切换（用于编辑模式锁定类型） */
  readonly disabled?: boolean;
}

/**
 * 通用三段式（或多段）分段控件，不含业务逻辑。
 * 记一笔的「支出/收入/转账」切换与统计页的「支出/收入」切换均可复用。
 */
export function SegmentedControl<T extends string>({ options, value, onChange, ariaLabel, disabled = false }: SegmentedControlProps<T>) {
  return (
    <div class={`segmented${disabled ? ' is-disabled' : ''}`} role="radiogroup" aria-label={ariaLabel} aria-disabled={disabled || undefined}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          class={`segmented-item${option.value === value ? ' is-active' : ''}`}
          role="radio"
          aria-checked={option.value === value}
          disabled={disabled}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
