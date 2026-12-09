import { MigrationInterface, QueryRunner } from 'typeorm';

/** Solo crea una tabla nueva; no modifica datos existentes. */
export class CreatePurchaseLimitBatches1784000000001 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`purchase_limit_batches\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`createdAt\` timestamp(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`seasonId\` int NOT NULL,
        \`previous\` json NOT NULL,
        \`undoneAt\` timestamp(6) NULL,
        PRIMARY KEY (\`id\`),
        KEY \`idx_purchase_limit_batch_season\` (\`seasonId\`)
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS `purchase_limit_batches`');
  }
}
