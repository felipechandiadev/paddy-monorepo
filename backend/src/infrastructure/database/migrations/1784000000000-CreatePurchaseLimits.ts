import { MigrationInterface, QueryRunner } from 'typeorm';

/** Solo crea tablas nuevas; no modifica datos existentes. */
export class CreatePurchaseLimits1784000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`purchase_limits\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`createdAt\` timestamp(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` timestamp(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        \`producerId\` int NOT NULL,
        \`seasonId\` int NOT NULL,
        \`unit\` varchar(3) NOT NULL,
        \`amount\` decimal(18,2) NOT NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`idx_purchase_limit_producer_season\` (\`producerId\`, \`seasonId\`)
      ) ENGINE=InnoDB
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`purchase_limit_settings\` (
        \`id\` int NOT NULL,
        \`warningPct\` int NOT NULL DEFAULT 60,
        \`dangerPct\` int NOT NULL DEFAULT 85,
        \`defaultUnit\` varchar(3) NOT NULL DEFAULT 'kg',
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS `purchase_limit_settings`');
    await queryRunner.query('DROP TABLE IF EXISTS `purchase_limits`');
  }
}
