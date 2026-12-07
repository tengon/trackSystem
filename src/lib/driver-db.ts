import { db } from '@/lib/db';

export interface DriverRecord {
  id: string;
  driverNo: string;
  name: string;
  licenseNo: string | null;
  rfidCardNo: string | null;
  kc208: string | null;
  registerPlace: string | null;
  registerDate: string | null;
  expiredDate: string | null;
  phone: string | null;
  status: string;
  fleetId: string | null;
  userId: string | null;
  fleetName: string | null;
  createdAt: string;
  updatedAt: string;
}

interface RawDriverRow {
  id: string;
  driverNo: string;
  name: string;
  licenseNo: string | null;
  rfidCardNo: string | null;
  kc208: string | null;
  registerPlace: string | null;
  registerDate: string | null;
  expiredDate: string | null;
  phone: string | null;
  status: string;
  fleetId: string | null;
  userId: string | null;
  fleet_name?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

let driverSchemaEnsured = false;

export async function ensureDriverSchema(): Promise<void> {
  if (driverSchemaEnsured) return;
  try {
    await db.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "Driver" (
        "id" TEXT NOT NULL,
        "driverNo" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "licenseNo" TEXT,
        "rfidCardNo" TEXT,
        "kc208" TEXT,
        "registerPlace" TEXT,
        "registerDate" TEXT,
        "expiredDate" TEXT,
        "phone" TEXT,
        "status" TEXT NOT NULL DEFAULT 'active',
        "fleetId" TEXT,
        "userId" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "Driver_pkey" PRIMARY KEY ("id")
      )
    `);
    driverSchemaEnsured = true;
  } catch (err) {
    console.warn('Warning ensuring Driver schema:', err);
  }
}

function generateDriverId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).substring(2, 10);
  return `drv_${ts}${rand}`;
}

function mapRowToDriver(row: RawDriverRow): DriverRecord {
  return {
    id: row.id,
    driverNo: row.driverNo,
    name: row.name,
    licenseNo: row.licenseNo || null,
    rfidCardNo: row.rfidCardNo || null,
    kc208: row.kc208 || null,
    registerPlace: row.registerPlace || null,
    registerDate: row.registerDate || null,
    expiredDate: row.expiredDate || null,
    phone: row.phone || null,
    status: row.status || 'active',
    fleetId: row.fleetId || null,
    userId: row.userId || null,
    fleetName: row.fleet_name || null,
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
    updatedAt:
      row.updatedAt instanceof Date
        ? row.updatedAt.toISOString()
        : String(row.updatedAt),
  };
}

export async function listDrivers(allowedUserIds?: string[] | null): Promise<DriverRecord[]> {
  await ensureDriverSchema();

  const params: unknown[] = [];
  let whereClause = '';
  if (allowedUserIds && allowedUserIds.length > 0) {
    const placeholders = allowedUserIds.map((uid) => {
      params.push(uid);
      return `$${params.length}`;
    });
    whereClause = `WHERE d."userId" IN (${placeholders.join(', ')}) OR d."userId" IS NULL`;
  }

  const rows = await db.$queryRawUnsafe<RawDriverRow[]>(
    `
    SELECT
      d."id",
      d."driverNo",
      d."name",
      d."licenseNo",
      d."rfidCardNo",
      d."kc208",
      d."registerPlace",
      d."registerDate",
      d."expiredDate",
      d."phone",
      d."status",
      d."fleetId",
      d."userId",
      d."createdAt",
      d."updatedAt",
      f."name" AS "fleet_name"
    FROM "Driver" d
    LEFT JOIN "Fleet" f ON d."fleetId" = f."id"
    ${whereClause}
    ORDER BY d."createdAt" DESC
    `,
    ...params
  );

  return rows.map(mapRowToDriver);
}

export async function getDriverById(id: string): Promise<DriverRecord | null> {
  await ensureDriverSchema();
  const rows = await db.$queryRawUnsafe<RawDriverRow[]>(
    `
    SELECT
      d."id", d."driverNo", d."name", d."licenseNo", d."rfidCardNo",
      d."kc208", d."registerPlace", d."registerDate", d."expiredDate",
      d."phone", d."status", d."fleetId", d."userId",
      d."createdAt", d."updatedAt", f."name" AS "fleet_name"
    FROM "Driver" d
    LEFT JOIN "Fleet" f ON d."fleetId" = f."id"
    WHERE d."id" = $1
    LIMIT 1
    `,
    id
  );
  if (!rows.length) return null;
  return mapRowToDriver(rows[0]);
}

export async function createDriverRecord(input: {
  driverNo: string;
  name: string;
  licenseNo?: string | null;
  rfidCardNo?: string | null;
  kc208?: string | null;
  registerPlace?: string | null;
  registerDate?: string | null;
  expiredDate?: string | null;
  phone?: string | null;
  status?: string;
  fleetId?: string | null;
  userId?: string | null;
}): Promise<DriverRecord> {
  await ensureDriverSchema();
  const id = generateDriverId();

  await db.$executeRawUnsafe(
    `INSERT INTO "Driver" (
      "id", "driverNo", "name", "licenseNo", "rfidCardNo", "kc208",
      "registerPlace", "registerDate", "expiredDate", "phone",
      "status", "fleetId", "userId", "createdAt", "updatedAt"
    ) VALUES (
      $1, $2, $3, $4, $5, $6,
      $7, $8, $9, $10,
      $11, $12, $13, NOW(), NOW()
    )`,
    id,
    input.driverNo.trim(),
    input.name.trim(),
    input.licenseNo?.trim() || null,
    input.rfidCardNo?.trim() || null,
    input.kc208?.trim() || null,
    input.registerPlace?.trim() || null,
    input.registerDate || null,
    input.expiredDate || null,
    input.phone?.trim() || null,
    input.status || 'active',
    input.fleetId || null,
    input.userId || null
  );

  const created = await getDriverById(id);
  if (!created) throw new Error('Gagal memuat data driver yang baru dibuat');
  return created;
}

export async function updateDriverRecord(
  id: string,
  input: {
    driverNo?: string;
    name?: string;
    licenseNo?: string | null;
    rfidCardNo?: string | null;
    kc208?: string | null;
    registerPlace?: string | null;
    registerDate?: string | null;
    expiredDate?: string | null;
    phone?: string | null;
    status?: string;
    fleetId?: string | null;
  }
): Promise<DriverRecord | null> {
  await ensureDriverSchema();

  const sets: string[] = [`"updatedAt" = NOW()`];
  const params: unknown[] = [];

  if (input.driverNo !== undefined) {
    params.push(input.driverNo.trim());
    sets.push(`"driverNo" = $${params.length}`);
  }
  if (input.name !== undefined) {
    params.push(input.name.trim());
    sets.push(`"name" = $${params.length}`);
  }
  if (input.licenseNo !== undefined) {
    params.push(input.licenseNo?.trim() || null);
    sets.push(`"licenseNo" = $${params.length}`);
  }
  if (input.rfidCardNo !== undefined) {
    params.push(input.rfidCardNo?.trim() || null);
    sets.push(`"rfidCardNo" = $${params.length}`);
  }
  if (input.kc208 !== undefined) {
    params.push(input.kc208?.trim() || null);
    sets.push(`"kc208" = $${params.length}`);
  }
  if (input.registerPlace !== undefined) {
    params.push(input.registerPlace?.trim() || null);
    sets.push(`"registerPlace" = $${params.length}`);
  }
  if (input.registerDate !== undefined) {
    params.push(input.registerDate || null);
    sets.push(`"registerDate" = $${params.length}`);
  }
  if (input.expiredDate !== undefined) {
    params.push(input.expiredDate || null);
    sets.push(`"expiredDate" = $${params.length}`);
  }
  if (input.phone !== undefined) {
    params.push(input.phone?.trim() || null);
    sets.push(`"phone" = $${params.length}`);
  }
  if (input.status !== undefined) {
    params.push(input.status);
    sets.push(`"status" = $${params.length}`);
  }
  if (input.fleetId !== undefined) {
    params.push(input.fleetId || null);
    sets.push(`"fleetId" = $${params.length}`);
  }

  params.push(id);
  await db.$executeRawUnsafe(
    `UPDATE "Driver" SET ${sets.join(', ')} WHERE "id" = $${params.length}`,
    ...params
  );

  return getDriverById(id);
}

export async function deleteDriverRecord(id: string): Promise<void> {
  await ensureDriverSchema();
  await db.$executeRawUnsafe(`DELETE FROM "Driver" WHERE "id" = $1`, id);
}
