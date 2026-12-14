import './numpad.css';

export type NumPadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | 'backspace';

interface NumPadProps {
  readonly onKeyPress: (key: NumPadKey) => void;
  readonly onDone: () => void;
  readonly doneDisabled?: boolean;
  readonly doneLabel?: string;
}

const GRID_KEYS: readonly NumPadKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'backspace'];

const KEY_LABEL: Record<NumPadKey, string> = {
  '0': '0',
  '1': '1',
  '2': '2',
  '3': '3',
  '4': '4',
  '5': '5',
  '6': '6',
  '7': '7',
  '8': '8',
  '9': '9',
  '.': '.',
  backspace: '⌫',
};

const KEY_ARIA_LABEL: Record<NumPadKey, string> = { ...KEY_LABEL, '.': '小数点', backspace: '删除' };

/**
 * 自绘数字键盘：0-9、小数点、删除、完成。按键无记账业务含义，纯粹上报按下的键，
 * 具体金额解析（yuanToCents）由调用方负责（SPEC §5.3：按下有轻微缩放反馈）。
 */
export function NumPad({ onKeyPress, onDone, doneDisabled = false, doneLabel = '完成' }: NumPadProps) {
  return (
    <div class="numpad">
      <div class="numpad-grid">
        {GRID_KEYS.map((key) => (
          <button
            key={key}
            type="button"
            class={`numpad-key${key === 'backspace' ? ' numpad-key--backspace' : ''}`}
            aria-label={KEY_ARIA_LABEL[key]}
            onClick={() => onKeyPress(key)}
          >
            {KEY_LABEL[key]}
          </button>
        ))}
      </div>
      <button type="button" class="numpad-done" disabled={doneDisabled} onClick={onDone}>
        {doneLabel}
      </button>
    </div>
  );
}
