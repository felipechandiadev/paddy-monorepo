import { IsInt, IsNumber, IsPositive, Max, Min, ValidateIf } from 'class-validator';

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
