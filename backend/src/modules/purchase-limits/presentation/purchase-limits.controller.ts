import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '@shared/decorators/roles.decorator';
import { RoleEnum } from '@shared/enums';
import { JwtAuthGuard } from '@shared/guards/jwt-auth.guard';
import { RolesGuard } from '@shared/guards/roles.guard';
import { BulkLimitsService } from '../application/bulk-limits.service';
import { PurchaseLimitsService } from '../application/purchase-limits.service';
import {
  ApplyBulkDto,
  BulkRuleDto,
  CopyLimitsDto,
  SetPurchaseLimitDto,
  SetSeasonTotalDto,
  UpdateSettingsDto,
} from '../dto/purchase-limits.dto';

function toNumber(value: string | undefined, field: string, required = false) {
  if (value === undefined || value === '') {
    if (required) throw new BadRequestException(`Falta ${field}`);
    return undefined;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new BadRequestException(`${field} no es válido`);
  }
  return parsed;
}

/** Consultar: cualquier usuario con sesión. Cambiar: solo administrador. */
@Controller('purchase-limits')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PurchaseLimitsController {
  constructor(
    private readonly service: PurchaseLimitsService,
    private readonly bulk: BulkLimitsService,
  ) {}

  @Get()
  getOverview(@Query('seasonId', ParseIntPipe) seasonId: number) {
    return this.service.getSeasonOverview(seasonId);
  }

  @Get('status')
  getStatus(@Query('seasonId') seasonId?: string) {
    return this.service.getStatus(toNumber(seasonId, 'seasonId'));
  }

  @Get('evaluate')
  evaluate(
    @Query('producerId') producerId?: string,
    @Query('kg') kg?: string,
    @Query('price') price?: string,
    @Query('seasonId') seasonId?: string,
    @Query('excludeReceptionId') excludeReceptionId?: string,
  ) {
    return this.service.evaluate({
      producerId: toNumber(producerId, 'producerId', true)!,
      kg: toNumber(kg, 'kg') ?? 0,
      price: toNumber(price, 'price') ?? 0,
      seasonId: toNumber(seasonId, 'seasonId'),
      excludeReceptionId: toNumber(excludeReceptionId, 'excludeReceptionId'),
    });
  }

  @Get('settings')
  getSettings() {
    return this.service.getSettings();
  }

  @Put('settings')
  @Roles(RoleEnum.ADMIN)
  updateSettings(@Body() dto: UpdateSettingsDto) {
    return this.service.updateSettings(dto);
  }

  @Post(':seasonId/copy')
  @Roles(RoleEnum.ADMIN)
  copy(@Param('seasonId', ParseIntPipe) seasonId: number, @Body() dto: CopyLimitsDto) {
    return this.service.copyFromSeason(seasonId, dto.fromSeasonId);
  }

  @Post(':seasonId/bulk/preview')
  @Roles(RoleEnum.ADMIN)
  bulkPreview(@Param('seasonId', ParseIntPipe) seasonId: number, @Body() dto: BulkRuleDto) {
    return this.bulk.preview(seasonId, dto);
  }

  @Post(':seasonId/bulk/apply')
  @Roles(RoleEnum.ADMIN)
  bulkApply(@Param('seasonId', ParseIntPipe) seasonId: number, @Body() dto: ApplyBulkDto) {
    return this.bulk.apply(seasonId, dto);
  }

  @Get(':seasonId/bulk/last')
  @Roles(RoleEnum.ADMIN)
  bulkLast(@Param('seasonId', ParseIntPipe) seasonId: number) {
    return this.bulk.lastBatch(seasonId);
  }

  @Post(':seasonId/bulk/undo')
  @Roles(RoleEnum.ADMIN)
  bulkUndo(@Param('seasonId', ParseIntPipe) seasonId: number) {
    return this.bulk.undoLast(seasonId);
  }

  @Get(':seasonId/total')
  getTotal(@Param('seasonId', ParseIntPipe) seasonId: number) {
    return this.service.getSeasonTotal(seasonId);
  }

  @Put(':seasonId/total')
  @Roles(RoleEnum.ADMIN)
  setTotal(@Param('seasonId', ParseIntPipe) seasonId: number, @Body() dto: SetSeasonTotalDto) {
    return this.service.setSeasonTotal(seasonId, dto);
  }

  @Get(':seasonId/total/suggestion')
  suggestTotal(
    @Param('seasonId', ParseIntPipe) seasonId: number,
    @Query('baseSeasonId') baseSeasonId?: string,
    @Query('adjustPct') adjustPct?: string,
  ) {
    const adjust = adjustPct === undefined || adjustPct === '' ? 0 : Number(adjustPct);
    if (!Number.isFinite(adjust) || adjust < -90 || adjust > 500) {
      throw new BadRequestException('El ajuste no es válido');
    }
    return this.service.suggestSeasonTotal(
      seasonId,
      toNumber(baseSeasonId, 'baseSeasonId', true)!,
      adjust,
    );
  }

  @Get(':seasonId/:producerId')
  getProducerLimit(
    @Param('seasonId', ParseIntPipe) seasonId: number,
    @Param('producerId', ParseIntPipe) producerId: number,
  ) {
    return this.service.getProducerLimit(seasonId, producerId);
  }

  @Put(':seasonId/:producerId')
  @Roles(RoleEnum.ADMIN)
  setLimit(
    @Param('seasonId', ParseIntPipe) seasonId: number,
    @Param('producerId', ParseIntPipe) producerId: number,
    @Body() dto: SetPurchaseLimitDto,
  ) {
    return this.service.setLimit(seasonId, producerId, dto);
  }

  @Delete(':seasonId/:producerId')
  @Roles(RoleEnum.ADMIN)
  removeLimit(
    @Param('seasonId', ParseIntPipe) seasonId: number,
    @Param('producerId', ParseIntPipe) producerId: number,
  ) {
    return this.service.removeLimit(seasonId, producerId);
  }
}
