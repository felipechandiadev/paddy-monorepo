import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Reception } from '@modules/operations/domain/operations.entity';
import {
  Advance,
  Settlement,
  Transaction,
} from '@modules/finances/domain/finances.entity';
import { Producer } from '@modules/producers/domain/producer.entity';
import { Season } from '@modules/configuration/domain/configuration.entity';
import { FinancesModule } from '@modules/finances/finances.module';
import { AnalyticsService } from './application/analytics.service';
import { DashboardMetricsService } from './application/dashboard-metrics.service';
import { AdvancesEvaluationService } from './application/advances-evaluation.service';
import { AnalyticsController } from './presentation/analytics.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Reception,
      Advance,
      Settlement,
      Producer,
      Transaction,
      Season,
    ]),
    FinancesModule,
  ],
  controllers: [AnalyticsController],
  providers: [AnalyticsService, DashboardMetricsService, AdvancesEvaluationService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
