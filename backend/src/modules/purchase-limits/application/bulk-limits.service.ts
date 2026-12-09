import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { Season } from '@modules/configuration/domain/configuration.entity';
import { Producer } from '@modules/producers/domain/producer.entity';
import { averageBase, BulkFlag, BulkRule, clpFor, computeKg } from '../domain/bulk-plan';
import {
  LimitSnapshot,
  PurchaseLimit,
  PurchaseLimitBatch,
} from '../domain/purchase-limit.entity';
import { ApplyBulkDto } from '../dto/purchase-limits.dto';
import { PurchaseLimitsService } from './purchase-limits.service';

export type BulkAction = 'create' | 'replace' | 'keep' | 'skip';

export interface BulkRow {
  producerId: number;
  name: string;
  rut: string;
  baseKg: number;
  factorPct: number | null;
  kgAmount: number | null;
  clpAmount: number | null;
  existingKg: number | null;
  existingClp: number | null;
  action: BulkAction;
  flags: BulkFlag[];
}

const num = (value: number | string | null | undefined) =>
  value === null || value === undefined ? null : Number(value);

/** Asignación masiva de límites: vista previa, aplicar y deshacer la última. */
@Injectable()
export class BulkLimitsService {
  constructor(
    private readonly limitsService: PurchaseLimitsService,
    @InjectRepository(PurchaseLimit)
    private readonly limits: Repository<PurchaseLimit>,
    @InjectRepository(PurchaseLimitBatch)
    private readonly batches: Repository<PurchaseLimitBatch>,
    @InjectRepository(Producer)
    private readonly producers: Repository<Producer>,
    @InjectRepository(Season)
    private readonly seasons: Repository<Season>,
  ) {}

  private validate(seasonId: number, rule: BulkRule) {
    if (rule.baseType === 'fixed') {
      if (rule.fixedKg === null) throw new BadRequestException('Indica los kilos del monto fijo');
      return;
    }
    if (rule.baseSeasonIds.length === 0) {
      throw new BadRequestException('Elige al menos una temporada como base');
    }
    if (rule.baseSeasonIds.includes(seasonId)) {
      throw new BadRequestException('La base no puede ser la misma temporada que se está asignando');
    }
    if (rule.mode !== 'adjust') {
      const open = rule.tiers.filter((tier) => tier.upToKg === null);
      if (open.length !== 1) {
        throw new BadRequestException('Debe haber exactamente un tramo sin tope (el último)');
      }
      const caps = rule.tiers.map((tier) => tier.upToKg).filter((cap) => cap !== null);
      if (new Set(caps).size !== caps.length) {
        throw new BadRequestException('Dos tramos tienen el mismo tope');
      }
    }
    if (rule.minKg !== null && rule.maxKg !== null && rule.minKg > rule.maxKg) {
      throw new BadRequestException('El mínimo no puede ser mayor que el máximo');
    }
    if (rule.noHistory === 'default' && rule.defaultKg === null) {
      throw new BadRequestException('Indica el monto por defecto para quienes no tienen historial');
    }
  }

  private async requireSeasons(ids: number[]) {
    const found = await this.seasons.find({ where: { id: In(ids) } });
    if (found.length !== new Set(ids).size) {
      throw new NotFoundException('Alguna temporada no existe');
    }
  }

  /** Calcula el límite de cada productor sin guardar nada. */
  async preview(seasonId: number, rule: BulkRule) {
    this.validate(seasonId, rule);
    const baseIds = rule.baseType === 'seasons' ? rule.baseSeasonIds : [];
    await this.requireSeasons([seasonId, ...baseIds]);

    const [producers, existing, usages] = await Promise.all([
      this.producers.find({ where: { deletedAt: IsNull() }, order: { name: 'ASC' } }),
      this.limits.find({ where: { seasonId } }),
      Promise.all(baseIds.map((id) => this.limitsService.usageByProducer({ seasonId: id }))),
    ]);
    const existingBy = new Map(existing.map((limit) => [limit.producerId, limit]));

    const rows: BulkRow[] = producers.map((producer) => {
      const baseKg = averageBase(usages.map((usage) => usage.get(producer.id)?.kg ?? 0));
      const { kgAmount, factorPct, flags } = computeKg(baseKg, rule);
      const current = existingBy.get(producer.id);
      const hasCurrent = !!current && (current.kgAmount !== null || current.clpAmount !== null);

      let action: BulkAction = 'create';
      if (kgAmount === null) action = 'skip';
      else if (hasCurrent) action = rule.replaceExisting ? 'replace' : 'keep';

      return {
        producerId: producer.id,
        name: producer.name,
        rut: producer.rut,
        baseKg: Math.round(baseKg),
        factorPct,
        kgAmount,
        clpAmount: clpFor(kgAmount, rule.referencePrice),
        existingKg: num(current?.kgAmount),
        existingClp: num(current?.clpAmount),
        action,
        flags,
      };
    });

    const applied = rows.filter((row) => row.action === 'create' || row.action === 'replace');
    const sum = (pick: (row: BulkRow) => number | null, list: BulkRow[]) =>
      list.reduce((total, row) => total + (pick(row) ?? 0), 0);
    const count = (action: BulkAction) => rows.filter((row) => row.action === action).length;

    return {
      seasonId,
      rows,
      totals: {
        baseKg: sum((row) => row.baseKg, rows.filter((row) => row.baseKg > 0)),
        limitKg: sum((row) => row.kgAmount, applied),
        limitClp: sum((row) => row.clpAmount, applied),
        create: count('create'),
        replace: count('replace'),
        keep: count('keep'),
        skip: count('skip'),
        noHistory: rows.filter((row) => row.flags.includes('noHistory')).length,
        drop: rows.filter((row) => row.flags.includes('drop')).length,
      },
    };
  }

  /** Guarda las filas confirmadas (ya editadas por la persona) y deja el respaldo para deshacer. */
  async apply(seasonId: number, dto: ApplyBulkDto) {
    await this.requireSeasons([seasonId]);
    const ids = [...new Set(dto.rows.map((row) => row.producerId))];
    if (ids.length !== dto.rows.length) {
      throw new BadRequestException('Hay productores repetidos');
    }
    if (dto.rows.some((row) => row.kgAmount === null && row.clpAmount === null)) {
      throw new BadRequestException('Todas las filas deben tener al menos un límite');
    }

    const [valid, current] = await Promise.all([
      this.producers.find({ where: { id: In(ids), deletedAt: IsNull() } }),
      this.limits.find({ where: { seasonId, producerId: In(ids) } }),
    ]);
    if (valid.length !== ids.length) {
      throw new BadRequestException('Algún productor no existe o fue eliminado');
    }
    const currentBy = new Map(current.map((limit) => [limit.producerId, limit]));
    const rows = dto.rows.filter((row) => dto.replaceExisting || !currentBy.has(row.producerId));

    if (rows.length === 0) return { applied: 0, skipped: dto.rows.length, batchId: null };

    const previous: LimitSnapshot[] = rows.map((row) => ({
      producerId: row.producerId,
      kgAmount: num(currentBy.get(row.producerId)?.kgAmount),
      clpAmount: num(currentBy.get(row.producerId)?.clpAmount),
    }));

    const batch = await this.limits.manager.transaction(async (manager) => {
      await manager.upsert(
        PurchaseLimit,
        rows.map((row) => ({
          seasonId,
          producerId: row.producerId,
          kgAmount: row.kgAmount,
          clpAmount: row.clpAmount,
        })),
        ['producerId', 'seasonId'],
      );
      return manager.save(PurchaseLimitBatch, manager.create(PurchaseLimitBatch, {
        seasonId,
        previous,
        undoneAt: null,
      }));
    });

    return { applied: rows.length, skipped: dto.rows.length - rows.length, batchId: batch.id };
  }

  /** La última asignación masiva de la temporada que todavía se puede deshacer. */
  async lastBatch(seasonId: number) {
    const batch = await this.batches.findOne({
      where: { seasonId, undoneAt: IsNull() },
      order: { id: 'DESC' },
    });
    return batch ? { id: batch.id, createdAt: batch.createdAt, count: batch.previous.length } : null;
  }

  /** Devuelve a cada productor tocado al estado que tenía antes de la última asignación. */
  async undoLast(seasonId: number) {
    const batch = await this.batches.findOne({
      where: { seasonId, undoneAt: IsNull() },
      order: { id: 'DESC' },
    });
    if (!batch) throw new NotFoundException('No hay una asignación masiva para deshacer');

    await this.limits.manager.transaction(async (manager) => {
      const restore = batch.previous.filter((item) => item.kgAmount !== null || item.clpAmount !== null);
      const remove = batch.previous.filter((item) => item.kgAmount === null && item.clpAmount === null);

      if (remove.length > 0) {
        await manager.delete(PurchaseLimit, {
          seasonId,
          producerId: In(remove.map((item) => item.producerId)),
        });
      }
      if (restore.length > 0) {
        await manager.upsert(
          PurchaseLimit,
          restore.map((item) => ({ seasonId, ...item })),
          ['producerId', 'seasonId'],
        );
      }
      await manager.update(PurchaseLimitBatch, { id: batch.id }, { undoneAt: new Date() });
    });

    return { restored: batch.previous.length };
  }
}
