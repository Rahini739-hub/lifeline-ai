import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

interface AuroraButtonProps {
  children: ReactNode;
  variant?: 'primary' | 'secondary';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
}

export function AuroraButton({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  disabled = false,
  onClick,
  ariaLabel,
}: AuroraButtonProps) {
  const sizeClasses =
    size === 'sm'
      ? 'px-4 py-2 text-xs min-h-[38px]'
      : size === 'lg'
        ? 'px-7 py-3.5 text-sm sm:text-base min-h-[48px]'
        : 'px-5 py-2.5 text-sm min-h-[42px]';

  return (
    <motion.button
      type={type}
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
      whileTap={disabled ? undefined : { scale: 0.97 }}
      className={`${
        variant === 'primary' ? 'btn-aurora-primary' : 'btn-aurora-secondary'
      } ${sizeClasses} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6B1835] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F8DDE3] dark:focus-visible:ring-[#F8DDE3] cursor-pointer ${className}`}
    >
      {children}
    </motion.button>
  );
}
