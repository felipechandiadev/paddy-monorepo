import { ReactNode, useId } from 'react';
import styles from './dashboard.module.css';

export interface DashboardCardProps {
  title: string;
  tone: 'operation' | 'totals';
  /** Selector de alcance, junto al título. */
  selector: ReactNode;
  children: ReactNode;
  /** Si se entrega, la tarjeta completa abre el detalle. */
  action?: { label: string; onClick: () => void };
}

export default function DashboardCard({ title, tone, selector, children, action }: DashboardCardProps) {
  const titleId = useId();

  return (
    <article
      aria-labelledby={titleId}
      className={`${styles.card} ${styles[tone]} ${action ? styles.clickable : ''}`}
    >
      {/* El botón cubre la tarjeta; el selector queda encima (no se pueden anidar) */}
      {action && (
        <button type="button" className={styles.action} aria-label={action.label} onClick={action.onClick} />
      )}
      <div className={styles.head}>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        {selector}
      </div>
      <div className={styles.body} aria-live="polite">
        {children}
      </div>
    </article>
  );
}
