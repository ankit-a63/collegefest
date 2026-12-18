import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const candidates = [
  path.resolve(__dirname, '../../.env'),
  path.resolve(__dirname, '../../../.env'),
  path.resolve(process.cwd(), '.env')
];
const envPath = candidates.find((p) => fs.existsSync(p));
if (envPath) {
  dotenv.config({ path: envPath });
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 5000),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'festora_2027'
  },
  jwtSecret: process.env.JWT_SECRET || 'dev-only-jwt-secret-change-in-production',
  codeHashPepper: process.env.CODE_HASH_PEPPER || 'dev-only-code-pepper-change-in-production',
  qrHmacSecret: process.env.QR_HMAC_SECRET || 'dev-only-qr-secret-change-in-production',
  enableDemoSeed: process.env.ENABLE_DEMO_SEED === 'true'
};
