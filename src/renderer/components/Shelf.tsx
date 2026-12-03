import type { ReactNode } from 'react';

interface ShelfProps {
  title: string;
  children: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function Shelf({
  title,
  children,
  actionLabel,
  onAction,
  className
}: ShelfProps) {
  return (
    <section className={`shelf${className ? ` ${className}` : ''}`}>
      <div className="shelf__head">
        <h2>{title}</h2>
        {actionLabel && onAction ? (
          <button type="button" className="shelf__action" onClick={onAction}>
            {actionLabel}
          </button>
        ) : null}
      </div>
      {children}
    </section>
  );
}
