import { MigrationInterface, QueryRunner } from 'typeorm';

/** Agrega dos columnas nulas a seasons; no modifica datos existentes. */
export class AddSeasonTotalLimits1784000000002 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('seasons');
    if (!table?.findColumnByName('totalLimitKg')) {
      await queryRunner.query('ALTER TABLE `seasons` ADD `totalLimitKg` decimal(18,2) NULL');
    }
    if (!table?.findColumnByName('totalLimitClp')) {
      await queryRunner.query('ALTER TABLE `seasons` ADD `totalLimitClp` decimal(18,2) NULL');
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE `seasons` DROP COLUMN `totalLimitClp`');
    await queryRunner.query('ALTER TABLE `seasons` DROP COLUMN `totalLimitKg`');
  }
}
