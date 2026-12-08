import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex h-[19px] min-w-[19px] items-center justify-center rounded-[4px] border border-[var(--kbd-border)] bg-[var(--kbd-bg)] px-1 font-sans text-[10px] font-medium leading-none text-muted-foreground shadow-[0_1px_0_var(--kbd-border)]',
        className,
      )}
    >
      {children}
    </kbd>
  )
}
