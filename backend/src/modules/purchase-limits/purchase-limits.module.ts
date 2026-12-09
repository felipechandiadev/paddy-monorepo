import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Season } from '@modules/configuration/domain/configuration.entity';
import { Reception } from '@modules/operations/domain/operations.entity';
import { Producer } from '@modules/producers/domain/producer.entity';
import { PurchaseLimitsService } from './application/purchase-limits.service';
import { PurchaseLimit, PurchaseLimitSettings } from './domain/purchase-limit.entity';
import { PurchaseLimitsController } from './presentation/purchase-limits.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([PurchaseLimit, PurchaseLimitSettings, Producer, Season, Reception]),
  ],
  controllers: [PurchaseLimitsController],
  providers: [PurchaseLimitsService],
})
export class PurchaseLimitsModule {}
