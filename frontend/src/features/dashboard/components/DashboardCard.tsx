import styles from './dashboard.module.css';

export interface DashboardCardProps {
  title: string;
  value: string;
  supporting: string;
  tone: 'operation' | 'totals';
  /** Si se entrega, la tarjeta completa es un botón. */
  onClick?: () => void;
}

export default function DashboardCard({ title, value, supporting, tone, onClick }: DashboardCardProps) {
  const content = (
    <>
      <span className={styles.title}>{title}</span>
      <span className={styles.value}>{value}</span>
      <span className={styles.supporting}>{supporting}</span>
    </>
  );
  const className = `${styles.card} ${styles[tone]}`;

  return onClick ? (
    <button type="button" onClick={onClick} className={`${className} ${styles.action}`}>
      {content}
    </button>
  ) : (
    <article className={className}>{content}</article>
  );
}
