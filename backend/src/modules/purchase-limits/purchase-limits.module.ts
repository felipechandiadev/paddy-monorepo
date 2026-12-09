import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Season } from '@modules/configuration/domain/configuration.entity';
import { Reception } from '@modules/operations/domain/operations.entity';
import { Producer } from '@modules/producers/domain/producer.entity';
import { BulkLimitsService } from './application/bulk-limits.service';
import { PurchaseLimitsService } from './application/purchase-limits.service';
import { PurchaseLimit, PurchaseLimitBatch, PurchaseLimitSettings } from './domain/purchase-limit.entity';
import { PurchaseLimitsController } from './presentation/purchase-limits.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PurchaseLimit,
      PurchaseLimitSettings,
      PurchaseLimitBatch,
      Producer,
      Season,
      Reception,
    ]),
  ],
  controllers: [PurchaseLimitsController],
  providers: [PurchaseLimitsService, BulkLimitsService],
})
export class PurchaseLimitsModule {}
