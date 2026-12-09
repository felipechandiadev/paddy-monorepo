import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type PurchaseLimitUnit = 'kg' | 'clp';

/** Límite de compra de un productor en una temporada. */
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

  @Column({ type: 'varchar', length: 3 })
  unit: PurchaseLimitUnit;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  amount: number;
}

/** Cortes del semáforo y unidad por defecto. Una sola fila (id = 1). */
@Entity('purchase_limit_settings')
export class PurchaseLimitSettings {
  @PrimaryColumn({ type: 'int' })
  id: number;

  @Column({ type: 'int', default: 60 })
  warningPct: number;

  @Column({ type: 'int', default: 85 })
  dangerPct: number;

  @Column({ type: 'varchar', length: 3, default: 'kg' })
  defaultUnit: PurchaseLimitUnit;
}
