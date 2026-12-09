import { IsIn, IsInt, IsNumber, IsPositive, Max, Min } from 'class-validator';
import type { PurchaseLimitUnit } from '../domain/purchase-limit.entity';

export class SetPurchaseLimitDto {
  @IsIn(['kg', 'clp'])
  unit: PurchaseLimitUnit;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(1_000_000_000_000)
  amount: number;
}

export class UpdateSettingsDto {
  @IsInt()
  @Min(1)
  @Max(99)
  warningPct: number;

  @IsInt()
  @Min(2)
  @Max(100)
  dangerPct: number;

  @IsIn(['kg', 'clp'])
  defaultUnit: PurchaseLimitUnit;
}

export class CopyLimitsDto {
  @IsInt()
  @IsPositive()
  fromSeasonId: number;
}
