import { ButtonHTMLAttributes, ReactNode, useId } from 'react';
import type { CardFamily } from './cards';
import styles from './dashboard.module.css';

export interface DashboardCardProps {
  title: string;
  tone: 'operation' | 'totals';
  family: CardFamily;
  /** Selector de alcance, junto al título. */
  selector: ReactNode;
  children: ReactNode;
  /** Si se entrega, la tarjeta completa abre el detalle. */
  action?: { label: string; onClick: () => void };
  /** Asa para cambiar la tarjeta de lugar. */
  drag: {
    id: string;
    active: boolean;
    handleProps: ButtonHTMLAttributes<HTMLButtonElement>;
  };
}

export default function DashboardCard({ title, tone, family, selector, children, action, drag }: DashboardCardProps) {
  const titleId = useId();

  return (
    <article
      aria-labelledby={titleId}
      data-card-id={drag.id}
      className={`${styles.card} ${styles[tone]} ${styles[family]} ${action ? styles.clickable : ''} ${drag.active ? styles.dragging : ''}`}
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
      <button
        type="button"
        className={styles.handle}
        aria-label={`Mover ${title} (arrastra o usa las flechas)`}
        title="Arrastra para mover"
        {...drag.handleProps}
      >
        <span className="material-symbols-outlined" aria-hidden>
          drag_indicator
        </span>
      </button>
    </article>
  );
}
