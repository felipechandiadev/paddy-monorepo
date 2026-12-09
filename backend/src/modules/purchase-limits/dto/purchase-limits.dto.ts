import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

const MAX_AMOUNT = 1_000_000_000_000;

/** Cada límite es un número positivo, o null para no tenerlo. */
export class SetPurchaseLimitDto {
  @ValidateIf((_, value) => value !== null)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(MAX_AMOUNT)
  kgAmount: number | null;

  @ValidateIf((_, value) => value !== null)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(MAX_AMOUNT)
  clpAmount: number | null;
}

/** Tope de la temporada completa; null quita el límite. */
export class SetSeasonTotalDto {
  @ValidateIf((_, value) => value !== null)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(MAX_AMOUNT)
  totalLimitKg: number | null;

  @ValidateIf((_, value) => value !== null)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(MAX_AMOUNT)
  totalLimitClp: number | null;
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
}

export class CopyLimitsDto {
  @IsInt()
  @IsPositive()
  fromSeasonId: number;
}

/** Un valor positivo, o null para no usarlo. */
const OptionalAmount = () => [
  ValidateIf((_: unknown, value: unknown) => value !== null),
  IsNumber({ maxDecimalPlaces: 2 }),
  IsPositive(),
  Max(MAX_AMOUNT),
];
const apply = (decorators: PropertyDecorator[]) => (target: object, key: string) =>
  decorators.forEach((decorator) => decorator(target, key));

export class TierDto {
  @apply(OptionalAmount())
  upToKg: number | null;

  @IsInt()
  @Min(1)
  @Max(1000)
  factorPct: number;
}

/** Regla de la asignación masiva. La vista previa y la confirmación la usan igual. */
export class BulkRuleDto {
  @IsIn(['seasons', 'fixed'])
  baseType: 'seasons' | 'fixed';

  @IsArray()
  @ArrayMaxSize(10)
  @IsInt({ each: true })
  baseSeasonIds: number[];

  @apply(OptionalAmount())
  fixedKg: number | null;

  @IsOptional()
  @IsIn(['tiers', 'adjust'])
  mode?: 'tiers' | 'adjust';

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(-90)
  @Max(500)
  adjustPct?: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => TierDto)
  tiers: TierDto[];

  @apply(OptionalAmount())
  minKg: number | null;

  @apply(OptionalAmount())
  maxKg: number | null;

  @IsInt()
  @Min(1)
  @Max(100_000)
  roundKg: number;

  @apply(OptionalAmount())
  referencePrice: number | null;

  @IsIn(['skip', 'default'])
  noHistory: 'skip' | 'default';

  @apply(OptionalAmount())
  defaultKg: number | null;

  @IsBoolean()
  replaceExisting: boolean;
}

export class BulkRowDto {
  @IsInt()
  @IsPositive()
  producerId: number;

  @apply(OptionalAmount())
  kgAmount: number | null;

  @apply(OptionalAmount())
  clpAmount: number | null;
}

export class ApplyBulkDto {
  @IsBoolean()
  replaceExisting: boolean;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5000)
  @ValidateNested({ each: true })
  @Type(() => BulkRowDto)
  rows: BulkRowDto[];
}
