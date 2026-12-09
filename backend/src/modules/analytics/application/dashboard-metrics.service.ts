import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Season } from '@modules/configuration/domain/configuration.entity';
import { FinancesService } from '@modules/finances/application/finances.service';
import { Reception } from '@modules/operations/domain/operations.entity';
import { Producer } from '@modules/producers/domain/producer.entity';
import {
  AdvanceStatusEnum,
  ReceptionStatusEnum,
  SettlementStatusEnum,
} from '@shared/enums';
import { AnalyticsService } from './analytics.service';

const toNumber = (value: unknown) => Number(value) || 0;
const sum = <T>(items: T[], pick: (item: T) => unknown) =>
  items.reduce((total, item) => total + toNumber(pick(item)), 0);

/** Todas las cifras de las tarjetas del panel para una cosecha, o para el histórico. */
@Injectable()
export class DashboardMetricsService {
  constructor(
    @InjectRepository(Reception)
    private readonly receptions: Repository<Reception>,
    @InjectRepository(Producer)
    private readonly producers: Repository<Producer>,
    @InjectRepository(Season)
    private readonly seasons: Repository<Season>,
    private readonly analytics: AnalyticsService,
    private readonly finances: FinancesService,
  ) {}

  /** Sin seasonId devuelve el histórico completo. */
  async getMetrics(seasonId?: number) {
    const seasons = await this.seasons.find({
      where: seasonId
        ? { id: seasonId, deletedAt: IsNull() }
        : { deletedAt: IsNull() },
    });
    if (seasonId && seasons.length === 0) {
      throw new NotFoundException(`Temporada con ID ${seasonId} no encontrada`);
    }

    const where = { deletedAt: IsNull(), ...(seasonId ? { seasonId } : {}) };
    const [total, pending, settled, producerCount, books, allAdvances, settlements] =
      await Promise.all([
        this.receptions.count({ where }),
        this.receptions.count({
          where: { ...where, status: ReceptionStatusEnum.ANALYZED },
        }),
        this.receptions.count({
          where: { ...where, status: ReceptionStatusEnum.SETTLED },
        }),
        this.countProducers(seasonId),
        Promise.all(
          seasons.map((season) =>
            this.analytics.getInventoryBookSeasonSummary(season.id),
          ),
        ),
        // Los mismos métodos que usan las pantallas de anticipos y liquidaciones
        this.finances.getAllAdvances(),
        this.finances.getAllSettlements(
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          seasonId,
        ),
      ]);

    const advances = (allAdvances as any[]).filter(
      (advance) => !seasonId || Number(advance.seasonId) === seasonId,
    );
    const paid = advances.filter((a) => a.status === AdvanceStatusEnum.PAID);
    const issued = settlements as any[];
    const completed = issued.filter(
      (s) => s.status === SettlementStatusEnum.COMPLETED,
    );
    const amount = sum(completed, (s) => s.liquidationTotal);

    return {
      seasonId: seasonId ?? null,
      stock: {
        depositKg: sum(books, (b) => b.totals.closingBalance.deposito),
        ownKg: sum(books, (b) => b.totals.closingBalance.propio),
        totalKg: sum(books, (b) => b.totals.closingBalance.total),
      },
      receptions: { total, pending, settled },
      producers: producerCount,
      settlements: {
        issued: issued.length,
        completed: completed.length,
        amount,
      },
      advances: {
        count: advances.length,
        active: paid.length,
        exposure: sum(paid, (a) => toNumber(a.amount) + toNumber(a.accruedInterest)),
        capital: sum(advances, (a) => a.amount),
        interest: sum(
          advances.filter((a) => a.status !== AdvanceStatusEnum.CANCELLED),
          (a) => a.accruedInterest,
        ),
      },
    };
  }

  /** Histórico: productores registrados. Por cosecha: los que entregaron en ella. */
  private async countProducers(seasonId?: number): Promise<number> {
    if (!seasonId) {
      return this.producers.count({ where: { deletedAt: IsNull() } });
    }

    const row = await this.receptions
      .createQueryBuilder('reception')
      .select('COUNT(DISTINCT reception.producerId)', 'count')
      .where('reception.deletedAt IS NULL')
      .andWhere('reception.seasonId = :seasonId', { seasonId })
      .getRawOne<{ count: string }>();

    return toNumber(row?.count);
  }
}
