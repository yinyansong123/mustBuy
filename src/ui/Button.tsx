import type { ButtonHTMLAttributes, ComponentChildren } from 'preact';
import './button.css';

type ButtonVariant = 'primary' | 'ghost' | 'quiet' | 'danger';

interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'class'> {
  readonly variant?: ButtonVariant;
  readonly block?: boolean;
  readonly children: ComponentChildren;
  readonly class?: string;
}

/** 通用胶囊按钮：primary 墨色实心、ghost 描边、quiet 无边、danger 警示（SPEC §5.1 克制配色） */
export function Button({
  variant = 'ghost',
  block = false,
  class: extraClass = '',
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  const className = `btn btn--${variant}${block ? ' btn--block' : ''}${extraClass ? ` ${extraClass}` : ''}`;
  return (
    <button type={type} class={className} {...rest}>
      {children}
    </button>
  );
}
