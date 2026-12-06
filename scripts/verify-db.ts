import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client';
import { createMySqlAdapter } from '../src/lib/db-adapter';

const db = new PrismaClient({ adapter: createMySqlAdapter() });
const requiredTables = [
  'User', 'Session', 'AuthRateLimit', 'EggRequest', 'EggAllocation',
  'EggConsumption', 'EggConsumptionAdjustment', 'EggPriceHistory', 'Payment',
  'AuditLog', '_prisma_migrations',
];

try {
  const rows = await db.$queryRaw<Array<{ tableName: string }>>`
    SELECT TABLE_NAME AS tableName
    FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'
  `;
  // MySQL on Windows commonly reports identifiers in lowercase.
  const available = new Set(rows.map((row) => row.tableName.toLowerCase()));
  const missing = requiredTables.filter((name) => !available.has(name.toLowerCase()));
  const admin = await db.user.findUnique({ where: { username: 'admin' }, select: { role: true } });

  if (missing.length) throw new Error(`Database tables missing: ${missing.join(', ')}`);
  if (admin?.role !== 'ADMIN') throw new Error('The initial admin account is missing or has the wrong role.');

  console.log(`MySQL database verified: ${requiredTables.length} required tables exist.`);
  console.log('Initial admin verified: username admin, role ADMIN.');
} finally {
  await db.$disconnect();
}
