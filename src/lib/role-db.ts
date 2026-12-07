import { db } from '@/lib/db';

export const ALL_PERMISSIONS = [
  { key: 'monitor', label: 'Monitor Peta', description: 'Melihat peta pelacakan realtime & status perangkat' },
  { key: 'report', label: 'Riwayat Perjalanan', description: 'Melihat & memutar ulang riwayat perjalanan' },
  { key: 'route', label: 'Rute & Navigasi', description: 'Merencanakan, simulasi, dan menyimpan rute' },
  { key: 'geofence', label: 'Geofence', description: 'Membuat & mengelola zona poligon dan lingkaran' },
  { key: 'device', label: 'Perangkat', description: 'Menambah, mengubah, dan menghapus perangkat GPS' },
  { key: 'fleet', label: 'Armada', description: 'Mengelola grup armada & penugasan perangkat' },
  { key: 'server_logs', label: 'Data Masuk', description: 'Melihat log telemetri & paket data masuk server' },
  { key: 'account', label: 'Manajemen Akun', description: 'Mengelola akun pengguna aplikasi' },
  { key: 'roles', label: 'User Role', description: 'Mengelola role dan hak akses (Khusus Super Admin)' },
] as const;

export type PermissionKey = (typeof ALL_PERMISSIONS)[number]['key'];

export interface UserRoleRecord {
  id: string;
  code: string;
  name: string;
  description: string | null;
  color: string;
  permissions: string[];
  isSystem: boolean;
  userCount: number;
  createdAt: string;
  updatedAt: string;
}

interface RawUserRoleRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  color: string | null;
  permissions: unknown;
  isSystem: boolean;
  user_count?: number | string | bigint;
  createdAt: Date | string;
  updatedAt: Date | string;
}

let roleSchemaEnsured = false;

const DEFAULT_SYSTEM_ROLES = [
  {
    id: 'role_super_admin',
    code: 'super_admin',
    name: 'Super Admin',
    description: 'Akses penuh ke seluruh sistem, manajemen pengguna, perangkat, armada, dan konfigurasi User Role.',
    color: '#ef4444',
    permissions: ['monitor', 'report', 'route', 'geofence', 'device', 'fleet', 'server_logs', 'account', 'roles'],
    isSystem: true,
  },
  {
    id: 'role_admin',
    code: 'admin',
    name: 'Admin',
    description: 'Mengelola operasional perangkat, armada, geofence, rute, dan pemantauan data masuk.',
    color: '#3b82f6',
    permissions: ['monitor', 'report', 'route', 'geofence', 'device', 'fleet', 'server_logs', 'account'],
    isSystem: true,
  },
  {
    id: 'role_user',
    code: 'user',
    name: 'Pengguna',
    description: 'Akses pemantauan peta, riwayat perjalanan, dan navigasi rute untuk perangkat yang ditugaskan.',
    color: '#64748b',
    permissions: ['monitor', 'report', 'route'],
    isSystem: true,
  },
];

export async function ensureUserRoleSchema(): Promise<void> {
  if (roleSchemaEnsured) return;
  try {
    await db.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "UserRole" (
        "id" TEXT NOT NULL,
        "code" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "description" TEXT,
        "color" TEXT NOT NULL DEFAULT '#3b82f6',
        "permissions" JSONB NOT NULL DEFAULT '[]'::jsonb,
        "isSystem" BOOLEAN NOT NULL DEFAULT false,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "UserRole_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "UserRole_code_key" UNIQUE ("code")
      )
    `);

    // Seed default system roles if missing
    for (const r of DEFAULT_SYSTEM_ROLES) {
      await db.$executeRawUnsafe(
        `INSERT INTO "UserRole" ("id", "code", "name", "description", "color", "permissions", "isSystem", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, NOW(), NOW())
         ON CONFLICT ("code") DO NOTHING`,
        r.id,
        r.code,
        r.name,
        r.description,
        r.color,
        JSON.stringify(r.permissions),
        r.isSystem
      );
    }

    roleSchemaEnsured = true;
  } catch (err) {
    console.warn('Warning ensuring UserRole schema:', err);
  }
}

function generateRoleId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).substring(2, 10);
  return `role_${ts}${rand}`;
}

function parsePermissions(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function mapRowToRole(row: RawUserRoleRow): UserRoleRecord {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description || null,
    color: row.color || '#3b82f6',
    permissions: parsePermissions(row.permissions),
    isSystem: Boolean(row.isSystem),
    userCount: Number(row.user_count ?? 0),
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

export async function listUserRoles(): Promise<UserRoleRecord[]> {
  await ensureUserRoleSchema();

  const rows = await db.$queryRawUnsafe<RawUserRoleRow[]>(`
    SELECT
      r."id",
      r."code",
      r."name",
      r."description",
      r."color",
      r."permissions",
      r."isSystem",
      r."createdAt",
      r."updatedAt",
      (SELECT COUNT(*) FROM "User" u WHERE u."role" = r."code") AS "user_count"
    FROM "UserRole" r
    ORDER BY r."isSystem" DESC, r."createdAt" ASC
  `);

  return rows.map(mapRowToRole);
}

export async function getUserRoleById(id: string): Promise<UserRoleRecord | null> {
  await ensureUserRoleSchema();

  const rows = await db.$queryRawUnsafe<RawUserRoleRow[]>(
    `
    SELECT
      r."id",
      r."code",
      r."name",
      r."description",
      r."color",
      r."permissions",
      r."isSystem",
      r."createdAt",
      r."updatedAt",
      (SELECT COUNT(*) FROM "User" u WHERE u."role" = r."code") AS "user_count"
    FROM "UserRole" r
    WHERE r."id" = $1
    LIMIT 1
    `,
    id
  );

  if (!rows || rows.length === 0) return null;
  return mapRowToRole(rows[0]);
}

export async function getUserRoleByCode(code: string): Promise<UserRoleRecord | null> {
  await ensureUserRoleSchema();

  const rows = await db.$queryRawUnsafe<RawUserRoleRow[]>(
    `
    SELECT
      r."id",
      r."code",
      r."name",
      r."description",
      r."color",
      r."permissions",
      r."isSystem",
      r."createdAt",
      r."updatedAt",
      (SELECT COUNT(*) FROM "User" u WHERE u."role" = r."code") AS "user_count"
    FROM "UserRole" r
    WHERE r."code" = $1
    LIMIT 1
    `,
    code
  );

  if (!rows || rows.length === 0) return null;
  return mapRowToRole(rows[0]);
}

export async function createUserRoleRecord(input: {
  code: string;
  name: string;
  description?: string | null;
  color?: string;
  permissions?: string[];
}): Promise<UserRoleRecord> {
  await ensureUserRoleSchema();

  const id = generateRoleId();
  await db.$executeRawUnsafe(
    `INSERT INTO "UserRole" (
      "id", "code", "name", "description", "color", "permissions", "isSystem", "createdAt", "updatedAt"
    ) VALUES (
      $1, $2, $3, $4, $5, $6::jsonb, false, NOW(), NOW()
    )`,
    id,
    input.code,
    input.name,
    input.description || null,
    input.color || '#3b82f6',
    JSON.stringify(input.permissions || ['monitor'])
  );

  const created = await getUserRoleById(id);
  if (!created) throw new Error('Gagal memuat User Role yang baru dibuat');
  return created;
}

export async function updateUserRoleRecord(
  id: string,
  input: {
    name?: string;
    description?: string | null;
    color?: string;
    permissions?: string[];
  }
): Promise<UserRoleRecord | null> {
  await ensureUserRoleSchema();

  const sets: string[] = [`"updatedAt" = NOW()`];
  const params: unknown[] = [];

  if (input.name !== undefined) {
    params.push(input.name);
    sets.push(`"name" = $${params.length}`);
  }
  if (input.description !== undefined) {
    params.push(input.description || null);
    sets.push(`"description" = $${params.length}`);
  }
  if (input.color !== undefined) {
    params.push(input.color);
    sets.push(`"color" = $${params.length}`);
  }
  if (input.permissions !== undefined) {
    params.push(JSON.stringify(input.permissions));
    sets.push(`"permissions" = $${params.length}::jsonb`);
  }

  params.push(id);
  await db.$executeRawUnsafe(
    `UPDATE "UserRole" SET ${sets.join(', ')} WHERE "id" = $${params.length}`,
    ...params
  );

  return getUserRoleById(id);
}

export async function deleteUserRoleRecord(id: string): Promise<void> {
  await ensureUserRoleSchema();
  await db.$executeRawUnsafe(`DELETE FROM "UserRole" WHERE "id" = $1`, id);
}
