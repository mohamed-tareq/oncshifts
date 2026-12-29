import type { ElementType, ReactNode } from 'react';

export interface EnProps {
  children: ReactNode;
  inline?: boolean;
  as?: ElementType;
  className?: string;
}

/**
 * Isolates English clinical text, lab values, units, and equations as LTR
 * even when the UI chrome is switched to Arabic (RTL).
 * Prevents bidi mangling of strings like "ANC <500/µL" or "K+ 5.4 mEq/L".
 */
export function En({ children, inline = false, as, className }: EnProps) {
  const Tag: ElementType = as ?? (inline ? 'span' : 'div');
  return (
    <Tag dir="ltr" lang="en" className={className}>
      {children}
    </Tag>
  );
}
