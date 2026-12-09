// Entorno de desarrollo (API 3100, web 3101, base paddy_dev). No usar para producción.
const path = require('path');
module.exports = {
  apps: [
    {
      name: 'paddy-dev-api',
      cwd: path.join(__dirname, 'backend'),
      script: 'npm',
      args: 'run start:dev',
      // Fijados aquí para que nunca caiga en los valores por defecto (producción).
      env: { NODE_ENV: 'development', HOST: '127.0.0.1', PORT: '3100', DATABASE_NAME: 'paddy_dev', DATABASE_BACKUP_ENABLED: 'false' },
    },
    {
      name: 'paddy-dev-web',
      cwd: path.join(__dirname, 'frontend'),
      script: 'node_modules/next/dist/bin/next',
      args: 'dev -p 3101 -H 127.0.0.1',
      env: { NODE_ENV: 'development', PORT: '3101' },
    },
  ],
};
