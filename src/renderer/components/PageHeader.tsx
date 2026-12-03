import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  subtitle: string;
  aside?: ReactNode;
}

export function PageHeader({ title, subtitle, aside }: PageHeaderProps) {
  return (
    <header className="page-head">
      <div className="page-head__copy">
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {aside ? <div className="page-head__aside">{aside}</div> : null}
    </header>
  );
}
