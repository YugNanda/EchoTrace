import { forwardRef } from 'react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#22D3EE] text-[#090B10] font-semibold border border-[#22D3EE] hover:bg-[#38BDF8] hover:border-[#38BDF8] active:bg-[#0891B2] active:border-[#0891B2] active:text-[#F8FAFC]',
  secondary:
    'bg-[#17212D] text-[#F8FAFC] font-medium border border-[#253244] hover:border-[#324359] hover:bg-[#1E2A38]',
  outline:
    'bg-transparent text-[#F8FAFC] font-medium border border-[#253244] hover:border-[#22D3EE]/60 hover:bg-[#121923]',
  ghost:
    'bg-transparent text-[#94A3B8] font-medium border border-transparent hover:text-[#F8FAFC] hover:bg-[#121923]',
  danger:
    'bg-[#F87171]/10 text-[#F87171] font-medium border border-[#F87171]/30 hover:bg-[#F87171]/15 hover:border-[#F87171]/50',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-[12px] rounded-md gap-1.5',
  md: 'h-10 px-4 text-[13px] rounded-md gap-2',
  lg: 'h-11 px-5 text-[14px] rounded-md gap-2',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      disabled,
      leftIcon,
      rightIcon,
      children,
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(
          'inline-flex cursor-pointer items-center justify-center whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE] disabled:cursor-not-allowed disabled:opacity-55',
          VARIANT_CLASSES[variant],
          SIZE_CLASSES[size],
          className
        )}
        {...props}
      >
        {isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          leftIcon
        )}
        <span>{children}</span>
        {!isLoading && rightIcon}
      </button>
    );
  }
);

Button.displayName = 'Button';

