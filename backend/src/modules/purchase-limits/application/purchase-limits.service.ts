import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { Season } from '@modules/configuration/domain/configuration.entity';
import { Reception } from '@modules/operations/domain/operations.entity';
import { Producer } from '@modules/producers/domain/producer.entity';
import { ReceptionStatusEnum } from '@shared/enums';
import { PurchaseLimit, PurchaseLimitSettings } from '../domain/purchase-limit.entity';
import { levelFor, percentOf, Thresholds } from '../domain/traffic-light';
import { SetPurchaseLimitDto, SetSeasonTotalDto, UpdateSettingsDto } from '../dto/purchase-limits.dto';

const DEFAULT_SETTINGS = { id: 1, warningPct: 60, dangerPct: 85 };

interface Usage {
  kg: number;
  amount: number;
}

const NO_USAGE: Usage = { kg: 0, amount: 0 };

/** Estado de un límite (kg o pesos) para un valor acumulado. null si no hay límite. */
function meter(value: number, limit: number | null | undefined, thresholds: Thresholds) {
  if (limit === null || limit === undefined) return null;
  const amount = Number(limit);
  const percent = percentOf(value, amount);
  return { limit: amount, value, percent, level: levelFor(percent, thresholds) };
}

@Injectable()
export class PurchaseLimitsService {
  constructor(
    @InjectRepository(PurchaseLimit)
    private readonly limits: Repository<PurchaseLimit>,
    @InjectRepository(PurchaseLimitSettings)
    private readonly settings: Repository<PurchaseLimitSettings>,
    @InjectRepository(Producer)
    private readonly producers: Repository<Producer>,
    @InjectRepository(Season)
    private readonly seasons: Repository<Season>,
    @InjectRepository(Reception)
    private readonly receptions: Repository<Reception>,
  ) {}

  async getSettings() {
    return (await this.settings.findOne({ where: { id: 1 } })) ?? DEFAULT_SETTINGS;
  }

  async updateSettings(dto: UpdateSettingsDto) {
    if (dto.warningPct >= dto.dangerPct) {
      throw new BadRequestException('El corte amarillo debe ser menor que el rojo');
    }
    await this.settings.save({ ...dto, id: 1 });
    return this.getSettings();
  }

  /** El límite de un solo productor, para su ficha. */
  async getProducerLimit(seasonId: number, producerId: number) {
    const { settings, rows } = await this.getSeasonOverview(seasonId, producerId);
    if (rows.length === 0) {
      throw new NotFoundException(`Productor con ID ${producerId} no encontrado`);
    }
    return { seasonId, settings, row: rows[0] };
  }

  /** Todos los productores con sus límites y lo entregado en la temporada. */
  async getSeasonOverview(seasonId: number, producerId?: number) {
    await this.requireSeason(seasonId);
    const [producers, limits, settings, season, historic] = await Promise.all([
      this.producers.find({
        where: { deletedAt: IsNull(), ...(producerId ? { id: producerId } : {}) },
        order: { name: 'ASC' },
      }),
      this.limits.find({ where: { seasonId, ...(producerId ? { producerId } : {}) } }),
      this.getSettings(),
      this.usageByProducer({ seasonId, producerId }),
      this.usageByProducer({ producerId }),
    ]);
    const limitByProducer = new Map(limits.map((limit) => [limit.producerId, limit]));

    return {
      seasonId,
      settings,
      rows: producers.map((producer) => {
        const used = season.get(producer.id) ?? NO_USAGE;
        const total = historic.get(producer.id) ?? NO_USAGE;
        const limit = limitByProducer.get(producer.id);

        return {
          producerId: producer.id,
          name: producer.name,
          rut: producer.rut,
          usedKg: used.kg,
          usedAmount: used.amount,
          historicKg: total.kg,
          historicAmount: total.amount,
          kg: meter(used.kg, limit?.kgAmount, settings),
          clp: meter(used.amount, limit?.clpAmount, settings),
        };
      }),
    };
  }

  /** Solo los productores con algún límite: para los semáforos y la tarjeta del panel. */
  async getStatus(requestedSeasonId?: number) {
    const seasonId = requestedSeasonId ?? (await this.activeSeasonId()) ?? null;
    const settings = await this.getSettings();
    if (!seasonId) return { seasonId, settings, total: null, rows: [] };
    const total = await this.getSeasonTotal(seasonId);

    const limits = await this.limits.find({ where: { seasonId } });
    if (limits.length === 0) return { seasonId, settings, total, rows: [] };

    const [producers, usage] = await Promise.all([
      this.producers.find({
        where: { id: In(limits.map((limit) => limit.producerId)), deletedAt: IsNull() },
      }),
      this.usageByProducer({ seasonId }),
    ]);
    const limitByProducer = new Map(limits.map((limit) => [limit.producerId, limit]));

    return {
      seasonId,
      settings,
      total,
      rows: producers.map((producer) => {
        const used = usage.get(producer.id) ?? NO_USAGE;
        const limit = limitByProducer.get(producer.id)!;
        return {
          producerId: producer.id,
          name: producer.name,
          rut: producer.rut,
          usedKg: used.kg,
          usedAmount: used.amount,
          kg: meter(used.kg, limit.kgAmount, settings),
          clp: meter(used.amount, limit.clpAmount, settings),
        };
      }),
    };
  }

  /** Cómo quedan los límites del productor si se recibe esta carga. No bloquea. */
  async evaluate(input: {
    producerId: number;
    kg: number;
    price: number;
    seasonId?: number;
    excludeReceptionId?: number;
  }) {
    const none = { kg: null, clp: null };
    // Al editar se compara con la temporada de esa recepción, no con la activa
    const edited = input.excludeReceptionId
      ? await this.receptions.findOne({ where: { id: input.excludeReceptionId } })
      : null;
    const seasonId = input.seasonId ?? edited?.seasonId ?? (await this.activeSeasonId());
    if (!seasonId) return none;

    const limit = await this.limits.findOne({
      where: { producerId: input.producerId, seasonId },
    });
    if (!limit) return none;

    const [settings, usage] = await Promise.all([
      this.getSettings(),
      this.usageByProducer({
        seasonId,
        producerId: input.producerId,
        excludeReceptionId: input.excludeReceptionId,
      }),
    ]);
    const used = usage.get(input.producerId) ?? NO_USAGE;
    const project = (before: number, incoming: number, amount: number | null) => {
      const after = meter(before + incoming, amount, settings);
      return after && { ...after, before, incoming };
    };

    return {
      kg: project(used.kg, input.kg, limit.kgAmount),
      clp: project(used.amount, Math.round(input.kg * input.price), limit.clpAmount),
    };
  }

  async setLimit(seasonId: number, producerId: number, dto: SetPurchaseLimitDto) {
    await this.requireSeason(seasonId);
    const producer = await this.producers.findOne({
      where: { id: producerId, deletedAt: IsNull() },
    });
    if (!producer) {
      throw new NotFoundException(`Productor con ID ${producerId} no encontrado`);
    }

    // Sin ninguno de los dos no queda registro
    if (dto.kgAmount === null && dto.clpAmount === null) {
      return this.removeLimit(seasonId, producerId);
    }
    await this.limits.upsert({ seasonId, producerId, ...dto }, ['producerId', 'seasonId']);
    return { seasonId, producerId, ...dto };
  }

  async removeLimit(seasonId: number, producerId: number) {
    await this.limits.delete({ seasonId, producerId });
    return { seasonId, producerId };
  }

  /** Tope de toda la temporada frente a lo comprado y a lo ya asignado por productor. */
  async getSeasonTotal(seasonId: number) {
    const season = await this.requireSeason(seasonId);
    const [settings, usage, limits] = await Promise.all([
      this.getSettings(),
      this.usageByProducer({ seasonId }),
      this.limits.find({ where: { seasonId } }),
    ]);
    let usedKg = 0;
    let usedAmount = 0;
    usage.forEach((item) => {
      usedKg += item.kg;
      usedAmount += item.amount;
    });
    const assignedKg = limits.reduce((sum, limit) => sum + Number(limit.kgAmount ?? 0), 0);
    const assignedClp = limits.reduce((sum, limit) => sum + Number(limit.clpAmount ?? 0), 0);

    return {
      seasonId,
      settings,
      usedKg,
      usedAmount,
      assignedKg,
      assignedClp,
      kg: meter(usedKg, season.totalLimitKg, settings),
      clp: meter(usedAmount, season.totalLimitClp, settings),
    };
  }

  async setSeasonTotal(seasonId: number, dto: SetSeasonTotalDto) {
    await this.requireSeason(seasonId);
    await this.seasons.update(
      { id: seasonId },
      { totalLimitKg: dto.totalLimitKg, totalLimitClp: dto.totalLimitClp },
    );
    return this.getSeasonTotal(seasonId);
  }

  /** Total sugerido: lo comprado en otra temporada con un ajuste porcentual. */
  async suggestSeasonTotal(seasonId: number, baseSeasonId: number, adjustPct: number) {
    if (seasonId === baseSeasonId) {
      throw new BadRequestException('Elige una temporada base distinta');
    }
    await Promise.all([this.requireSeason(seasonId), this.requireSeason(baseSeasonId)]);
    const usage = await this.usageByProducer({ seasonId: baseSeasonId });
    let baseKg = 0;
    let baseAmount = 0;
    usage.forEach((item) => {
      baseKg += item.kg;
      baseAmount += item.amount;
    });
    const factor = 1 + adjustPct / 100;
    return {
      baseSeasonId,
      adjustPct,
      baseKg,
      baseAmount,
      suggestedKg: baseKg > 0 ? Math.round(baseKg * factor) : null,
      suggestedClp: baseAmount > 0 ? Math.round(baseAmount * factor) : null,
    };
  }

  /** Copia los límites de otra temporada sin pisar los que ya existen. */
  async copyFromSeason(seasonId: number, fromSeasonId: number) {
    if (seasonId === fromSeasonId) {
      throw new BadRequestException('Elige una temporada distinta');
    }
    await Promise.all([this.requireSeason(seasonId), this.requireSeason(fromSeasonId)]);
    const [source, current] = await Promise.all([
      this.limits.find({ where: { seasonId: fromSeasonId } }),
      this.limits.find({ where: { seasonId } }),
    ]);
    const existing = new Set(current.map((limit) => limit.producerId));
    const missing = source
      .filter((limit) => !existing.has(limit.producerId))
      .map(({ producerId, kgAmount, clpAmount }) => ({ producerId, kgAmount, clpAmount, seasonId }));

    if (missing.length > 0) {
      await this.limits.insert(missing);
    }
    return { copied: missing.length };
  }

  /** Paddy neto y monto (sin IVA) de las recepciones analizadas o liquidadas. */
  async usageByProducer(filter: {
    seasonId?: number;
    producerId?: number;
    excludeReceptionId?: number;
  }): Promise<Map<number, Usage>> {
    const kg = 'COALESCE(reception.finalNetWeight, reception.netWeight, 0)';
    const query = this.receptions
      .createQueryBuilder('reception')
      .select('reception.producerId', 'producerId')
      .addSelect(`SUM(${kg})`, 'kg')
      .addSelect(`SUM(ROUND(${kg} * COALESCE(reception.ricePrice, 0)))`, 'amount')
      .where('reception.deletedAt IS NULL')
      .andWhere('reception.status IN (:...statuses)', {
        statuses: [ReceptionStatusEnum.ANALYZED, ReceptionStatusEnum.SETTLED],
      })
      .groupBy('reception.producerId');

    if (filter.seasonId) {
      query.andWhere('reception.seasonId = :seasonId', { seasonId: filter.seasonId });
    }
    if (filter.producerId) {
      query.andWhere('reception.producerId = :producerId', { producerId: filter.producerId });
    }
    if (filter.excludeReceptionId) {
      query.andWhere('reception.id <> :excluded', { excluded: filter.excludeReceptionId });
    }

    const rows = await query.getRawMany<{ producerId: number; kg: string; amount: string }>();
    return new Map(
      rows.map((row) => [Number(row.producerId), { kg: Number(row.kg), amount: Number(row.amount) }]),
    );
  }

  private async activeSeasonId() {
    const season = await this.seasons.findOne({
      where: { isActive: true, deletedAt: IsNull() },
      order: { year: 'DESC', id: 'DESC' },
    });
    return season?.id;
  }

  private async requireSeason(id: number) {
    const season = await this.seasons.findOne({ where: { id, deletedAt: IsNull() } });
    if (!season) {
      throw new NotFoundException(`Temporada con ID ${id} no encontrada`);
    }
    return season;
  }
}
