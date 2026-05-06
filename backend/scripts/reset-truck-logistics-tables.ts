/**
 * Vacía por completo las tablas de logística de camiones (pesaje / despacho).
 * Requiere --yes en la línea de comandos (evita borrados accidentales).
 *
 * Uso (desde la raíz del backend):
 *   npx ts-node -r tsconfig-paths/register scripts/reset-truck-logistics-tables.ts --yes
 *   npm run db:reset-truck-tables -- --yes
 */
import * as dotenv from 'dotenv';
import * as path from 'path';
import { createConnection } from 'mysql2/promise';

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const isDatabaseSslRequired =
  process.env.DATABASE_SSL_MODE?.toUpperCase() === 'REQUIRED';
const isDatabaseSslEnabled =
  isDatabaseSslRequired || process.env.DATABASE_SSL === 'true';
const sslRejectUnauthorized =
  process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false';
const sslCa = process.env.DATABASE_SSL_CA?.replace(/\\n/g, '\n');

const databaseSslConfig = isDatabaseSslEnabled
  ? sslCa
    ? { rejectUnauthorized: sslRejectUnauthorized, ca: sslCa }
    : { rejectUnauthorized: sslRejectUnauthorized }
  : undefined;

async function main() {
  if (!process.argv.includes('--yes')) {
    console.error(
      'Operación destructiva: añade --yes para vaciar truck_dispatches y truck_receptions.',
    );
    process.exit(1);
  }

  const connection = await createConnection({
    host: process.env.DATABASE_HOST || 'localhost',
    port: parseInt(process.env.DATABASE_PORT || '3306', 10),
    user: process.env.DATABASE_USER || 'root',
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME || 'paddy',
    ssl: databaseSslConfig,
    multipleStatements: false,
  });

  try {
    await connection.query('SET FOREIGN_KEY_CHECKS = 0');
    await connection.query('TRUNCATE TABLE `truck_dispatches`');
    await connection.query('TRUNCATE TABLE `truck_receptions`');
    await connection.query('SET FOREIGN_KEY_CHECKS = 1');
    console.log('Listo: truck_dispatches y truck_receptions vaciadas.');
  } finally {
    await connection.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
