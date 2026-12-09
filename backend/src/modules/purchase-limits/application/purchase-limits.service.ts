import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Season } from '@modules/configuration/domain/configuration.entity';
import { Reception } from '@modules/operations/domain/operations.entity';
import { Producer } from '@modules/producers/domain/producer.entity';
import { ReceptionStatusEnum } from '@shared/enums';
import {
  PurchaseLimit,
  PurchaseLimitSettings,
  PurchaseLimitUnit,
} from '../domain/purchase-limit.entity';
import { levelFor, percentOf } from '../domain/traffic-light';
import { SetPurchaseLimitDto, UpdateSettingsDto } from '../dto/purchase-limits.dto';

const DEFAULT_SETTINGS = { id: 1, warningPct: 60, dangerPct: 85, defaultUnit: 'kg' as const };

interface Usage {
  kg: number;
  amount: number;
}

const NO_USAGE: Usage = { kg: 0, amount: 0 };
const inUnit = (usage: Usage, unit: PurchaseLimitUnit) => (unit === 'kg' ? usage.kg : usage.amount);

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

  /** Todos los productores con su límite y lo entregado en la temporada. */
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
        const percent = limit ? percentOf(inUnit(used, limit.unit), Number(limit.amount)) : null;

        return {
          producerId: producer.id,
          name: producer.name,
          rut: producer.rut,
          usedKg: used.kg,
          usedAmount: used.amount,
          historicKg: total.kg,
          historicAmount: total.amount,
          limit: limit ? { unit: limit.unit, amount: Number(limit.amount) } : null,
          percent,
          level: percent === null ? null : levelFor(percent, settings),
        };
      }),
    };
  }

  /** Cómo queda el límite del productor si se recibe esta carga. No bloquea. */
  async evaluate(input: {
    producerId: number;
    kg: number;
    price: number;
    seasonId?: number;
    excludeReceptionId?: number;
  }) {
    // Al editar se compara con la temporada de esa recepción, no con la activa
    const edited = input.excludeReceptionId
      ? await this.receptions.findOne({ where: { id: input.excludeReceptionId } })
      : null;
    const seasonId = input.seasonId ?? edited?.seasonId ?? (await this.activeSeasonId());
    if (!seasonId) return { limit: null };

    const limit = await this.limits.findOne({
      where: { producerId: input.producerId, seasonId },
    });
    if (!limit) return { limit: null };

    const [settings, usage] = await Promise.all([
      this.getSettings(),
      this.usageByProducer({
        seasonId,
        producerId: input.producerId,
        excludeReceptionId: input.excludeReceptionId,
      }),
    ]);
    const amount = Number(limit.amount);
    const used = inUnit(usage.get(input.producerId) ?? NO_USAGE, limit.unit);
    const incoming = inUnit({ kg: input.kg, amount: Math.round(input.kg * input.price) }, limit.unit);
    const state = (value: number) => {
      const percent = percentOf(value, amount);
      return { value, percent, level: levelFor(percent, settings) };
    };

    return {
      limit: { unit: limit.unit, amount },
      before: state(used),
      after: state(used + incoming),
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

    await this.limits.upsert({ seasonId, producerId, ...dto }, ['producerId', 'seasonId']);
    return { seasonId, producerId, ...dto };
  }

  async removeLimit(seasonId: number, producerId: number) {
    await this.limits.delete({ seasonId, producerId });
    return { seasonId, producerId };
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
      .map(({ producerId, unit, amount }) => ({ producerId, unit, amount, seasonId }));

    if (missing.length > 0) {
      await this.limits.insert(missing);
    }
    return { copied: missing.length };
  }

  /** Paddy neto y monto (sin IVA) de las recepciones analizadas o liquidadas. */
  private async usageByProducer(filter: {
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
  }
}
