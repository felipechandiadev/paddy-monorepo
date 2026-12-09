import styles from './dashboard.module.css';

/** Cuatro manchas difuminadas detrás del contenido. */
export default function AuroraBackground() {
  return (
    <div className={styles.aurora} aria-hidden>
      <div className={`${styles.blob} ${styles.turquoise}`} />
      <div className={`${styles.blob} ${styles.violet}`} />
      <div className={`${styles.blob} ${styles.sky}`} />
      <div className={`${styles.blob} ${styles.lime}`} />
    </div>
  );
}
