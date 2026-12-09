import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { DateTime } from 'luxon';
import { Season } from '@modules/configuration/domain/configuration.entity';
import { FinancesService } from '@modules/finances/application/finances.service';
import { AdvanceStatusEnum } from '@shared/enums';

const toNumber = (value: unknown) => Number(value) || 0;
const round = (value: number) => Math.round(value);

const AGING_BUCKETS = [
  { key: '0-30', label: '0–30 días', from: 0, to: 30 },
  { key: '31-60', label: '31–60 días', from: 31, to: 60 },
  { key: '61-90', label: '61–90 días', from: 61, to: 90 },
  { key: '90+', label: 'Más de 90 días', from: 91, to: Infinity },
];

interface ActiveAdvance {
  id: number;
  producerId: number;
  producerName: string;
  producerRut: string;
  amount: number;
  issueDate: DateTime;
  interestRate: number;
  interestEnd: DateTime | null;
  interestEnabled: boolean;
  accruedInterest: number;
}

/** Evaluación de la cartera de anticipos vigentes (estado `paid`). */
@Injectable()
export class AdvancesEvaluationService {
  constructor(
    @InjectRepository(Season)
    private readonly seasons: Repository<Season>,
    private readonly finances: FinancesService,
  ) {}

  /** Sin seasonId evalúa todo el histórico. */
  async evaluate(seasonId?: number, minAge?: number, maxAge?: number) {
    const today = DateTime.utc().startOf('day');
    const all = (await this.finances.getAllAdvances()) as any[];

    const current = this.toActive(this.pick(all, seasonId));
    // El filtro por tramo de antigüedad afecta a costo y concentración, no al resumen ni al propio gráfico
    const filtered =
      minAge === undefined
        ? current
        : current.filter((a) => {
            const age = this.ageInDays(a, today);
            return age >= minAge && (maxAge === undefined || age <= maxAge);
          });
    const previousSeasonId = seasonId
      ? await this.findPreviousSeasonId(seasonId)
      : null;
    const previous = previousSeasonId
      ? this.toActive(this.pick(all, previousSeasonId))
      : null;

    return {
      seasonId: seasonId ?? null,
      previousSeasonId,
      generatedAt: today.toISO(),
      summary: this.summary(current, today),
      previousSummary: previous ? this.summary(previous, today) : null,
      aging: this.aging(current, today),
      ageFilter:
        minAge !== undefined ? { fromDays: minAge, toDays: maxAge ?? null } : null,
      cost: this.cost(filtered, today),
      concentration: this.concentration(filtered),
    };
  }

  private pick(all: any[], seasonId?: number) {
    return all.filter(
      (a) =>
        a.status === AdvanceStatusEnum.PAID &&
        (!seasonId || Number(a.seasonId) === seasonId),
    );
  }

  private toActive(rows: any[]): ActiveAdvance[] {
    return rows.map((a) => ({
      id: a.id,
      producerId: a.producerId,
      producerName: a.producer?.name ?? `Productor ${a.producerId}`,
      producerRut: a.producer?.rut ?? '',
      amount: toNumber(a.amount),
      issueDate: DateTime.fromJSDate(new Date(a.issueDate), { zone: 'utc' }).startOf('day'),
      interestRate: toNumber(a.interestRate),
      interestEnd: a.interestEndDate
        ? DateTime.fromJSDate(new Date(a.interestEndDate), { zone: 'utc' }).startOf('day')
        : null,
      interestEnabled: Boolean(a.isInterestCalculationEnabled),
      accruedInterest: toNumber(a.accruedInterest),
    }));
  }

  /** Temporada inmediatamente anterior por fecha de inicio. */
  private async findPreviousSeasonId(seasonId: number): Promise<number | null> {
    const seasons = await this.seasons.find({
      where: { deletedAt: IsNull() },
      order: { startDate: 'ASC' },
    });
    const index = seasons.findIndex((s) => s.id === seasonId);
    return index > 0 ? seasons[index - 1].id : null;
  }

  private ageInDays(advance: ActiveAdvance, today: DateTime) {
    return Math.max(0, Math.floor(today.diff(advance.issueDate, 'days').days));
  }

  private summary(advances: ActiveAdvance[], today: DateTime) {
    const capital = advances.reduce((t, a) => t + a.amount, 0);
    const interest = advances.reduce((t, a) => t + a.accruedInterest, 0);
    const weighted = advances.reduce(
      (t, a) => t + this.ageInDays(a, today) * a.amount,
      0,
    );
    return {
      count: advances.length,
      capital: round(capital),
      interest: round(interest),
      producers: new Set(advances.map((a) => a.producerId)).size,
      averageAgeDays: capital > 0 ? round(weighted / capital) : 0,
    };
  }

  private aging(advances: ActiveAdvance[], today: DateTime) {
    return AGING_BUCKETS.map((bucket) => {
      const rows = advances.filter((a) => {
        const age = this.ageInDays(a, today);
        return age >= bucket.from && age <= bucket.to;
      });
      return {
        key: bucket.key,
        label: bucket.label,
        fromDays: bucket.from,
        toDays: Number.isFinite(bucket.to) ? bucket.to : null,
        count: rows.length,
        amount: round(rows.reduce((t, a) => t + a.amount, 0)),
        advanceIds: rows.map((a) => a.id),
      };
    });
  }

  /** Interés acumulado de un anticipo vigente a una fecha de corte. */
  private interestAt(advance: ActiveAdvance, at: DateTime) {
    if (!advance.interestEnabled) return 0;
    const end = advance.interestEnd && advance.interestEnd < at ? advance.interestEnd : at;
    const days = Math.max(0, Math.floor(end.diff(advance.issueDate, 'days').days));
    return (advance.amount * advance.interestRate * (days / 30)) / 100;
  }

  private cost(advances: ActiveAdvance[], today: DateTime) {
    // Interés devengado dentro de cada mes calendario (diferencia entre cortes de fin de mes)
    const monthly = new Map<string, number>();
    for (const advance of advances) {
      if (!advance.interestEnabled) continue;
      let cursor = advance.issueDate.startOf('month');
      while (cursor <= today) {
        const monthEnd = cursor.endOf('month').startOf('day');
        const start = cursor.minus({ days: 1 });
        const value =
          this.interestAt(advance, monthEnd < today ? monthEnd : today) -
          this.interestAt(advance, start);
        if (value > 0) {
          const key = cursor.toFormat('yyyy-MM');
          monthly.set(key, (monthly.get(key) ?? 0) + value);
        }
        cursor = cursor.plus({ months: 1 });
      }
    }

    const byProducer = new Map<number, { name: string; rut: string; interest: number; capital: number }>();
    for (const a of advances) {
      const row = byProducer.get(a.producerId) ?? {
        name: a.producerName,
        rut: a.producerRut,
        interest: 0,
        capital: 0,
      };
      row.interest += a.accruedInterest;
      row.capital += a.amount;
      byProducer.set(a.producerId, row);
    }

    const projection = [0, 30, 60, 90].map((days) => ({
      days,
      interest: round(
        advances.reduce((t, a) => t + this.interestAt(a, today.plus({ days })), 0),
      ),
    }));

    const inconsistencies = advances.flatMap((a) => {
      const issues: string[] = [];
      if (!a.interestEnabled) issues.push('Cálculo de interés desactivado');
      if (a.interestEnabled && a.interestRate === 0) issues.push('Tasa de interés en 0%');
      if (a.interestEnd && a.interestEnd < today)
        issues.push('Interés detenido con fecha de término pasada');
      return issues.map((issue) => ({
        advanceId: a.id,
        producerName: a.producerName,
        amount: round(a.amount),
        issue,
      }));
    });

    return {
      byMonth: [...monthly.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, interest]) => ({ month, interest: round(interest) })),
      byProducer: [...byProducer.entries()]
        .map(([producerId, v]) => ({
          producerId,
          name: v.name,
          rut: v.rut,
          capital: round(v.capital),
          interest: round(v.interest),
        }))
        .sort((a, b) => b.interest - a.interest),
      projection,
      inconsistencies,
    };
  }

  private concentration(advances: ActiveAdvance[]) {
    const total = advances.reduce((t, a) => t + a.amount, 0);
    const map = new Map<number, { name: string; rut: string; capital: number; count: number }>();
    for (const a of advances) {
      const row = map.get(a.producerId) ?? {
        name: a.producerName,
        rut: a.producerRut,
        capital: 0,
        count: 0,
      };
      row.capital += a.amount;
      row.count += 1;
      map.set(a.producerId, row);
    }
    const rows = [...map.entries()]
      .map(([producerId, v]) => ({
        producerId,
        name: v.name,
        rut: v.rut,
        count: v.count,
        capital: round(v.capital),
        share: total > 0 ? v.capital / total : 0,
      }))
      .sort((a, b) => b.capital - a.capital);
    const top5Share = rows.slice(0, 5).reduce((t, r) => t + r.share, 0);
    return { total: round(total), top5Share, rows };
  }
}
