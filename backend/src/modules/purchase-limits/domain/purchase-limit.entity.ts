import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** Límites de compra de un productor en una temporada: en kg, en pesos o ambos. */
@Entity('purchase_limits')
@Index('idx_purchase_limit_producer_season', ['producerId', 'seasonId'], { unique: true })
export class PurchaseLimit {
  @PrimaryGeneratedColumn()
  id: number;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updatedAt: Date;

  @Column({ type: 'int' })
  producerId: number;

  @Column({ type: 'int' })
  seasonId: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  kgAmount: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  clpAmount: number | null;
}

/** Cortes del semáforo. Una sola fila (id = 1). */
@Entity('purchase_limit_settings')
export class PurchaseLimitSettings {
  @PrimaryColumn({ type: 'int' })
  id: number;

  @Column({ type: 'int', default: 60 })
  warningPct: number;

  @Column({ type: 'int', default: 85 })
  dangerPct: number;
}
