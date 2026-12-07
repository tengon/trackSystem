import { db } from '@/lib/db';
import { hashPassword } from '@/lib/password';

export type AccountType = 'distributor' | 'enterprise_user' | 'end_user' | 'virtual';

export interface AccountRecord {
  id: string;
  username: string;
  name: string;
  email: string;
  role: string;
  accountType: AccountType;
  parentId: string | null;
  phone: string | null;
  contacts: string | null;
  countryRegion: string | null;
  companyName: string | null;
  permissions: string[];
  isVirtual: boolean;
  active: boolean;
  deviceCount: number;
  createdAt: string;
  updatedAt: string;
}

interface RawAccountRow {
  id: string;
  username: string | null;
  name: string;
  email: string;
  role: string;
  accountType: string | null;
  parentId: string | null;
  phone: string | null;
  contacts: string | null;
  countryRegion?: string | null;
  companyName?: string | null;
  permissions?: unknown;
  isVirtual: boolean | null;
  active: boolean;
  device_count?: number | string | bigint;
  createdAt: Date | string;
  updatedAt: Date | string;
}

let accountSchemaEnsured = false;

export async function ensureAccountSchema(): Promise<void> {
  if (accountSchemaEnsured) return;
  try {
    await db.$executeRawUnsafe(
      `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "username" TEXT`
    );
    await db.$executeRawUnsafe(
      `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "accountType" TEXT NOT NULL DEFAULT 'end_user'`
    );
    await db.$executeRawUnsafe(
      `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "parentId" TEXT`
    );
    await db.$executeRawUnsafe(
      `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "phone" TEXT`
    );
    await db.$executeRawUnsafe(
      `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "contacts" TEXT`
    );
    await db.$executeRawUnsafe(
      `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "countryRegion" TEXT DEFAULT 'Indonesia | 62'`
    );
    await db.$executeRawUnsafe(
      `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "companyName" TEXT`
    );
    await db.$executeRawUnsafe(
      `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "permissions" JSONB`
    );
    await db.$executeRawUnsafe(
      `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "isVirtual" BOOLEAN NOT NULL DEFAULT false`
    );

    // Backfill sensible defaults for existing users
    await db.$executeRawUnsafe(`
      UPDATE "User"
      SET "username" = SPLIT_PART("email", '@', 1)
      WHERE "username" IS NULL OR "username" = ''
    `);
    await db.$executeRawUnsafe(`
      UPDATE "User"
      SET "accountType" = CASE
        WHEN "role" = 'super_admin' THEN 'distributor'
        WHEN "role" = 'admin' THEN 'enterprise_user'
        ELSE 'end_user'
      END
      WHERE "accountType" = 'end_user' AND "role" IN ('super_admin', 'admin')
    `);

    // Link orphan non-super_admin users under the first super_admin so the tree hierarchy is immediately populated
    await db.$executeRawUnsafe(`
      UPDATE "User" u
      SET "parentId" = (
        SELECT s."id" FROM "User" s
        WHERE s."role" = 'super_admin'
        ORDER BY s."createdAt" ASC
        LIMIT 1
      )
      WHERE u."parentId" IS NULL
        AND u."role" <> 'super_admin'
        AND EXISTS (SELECT 1 FROM "User" s WHERE s."role" = 'super_admin' AND s."id" <> u."id")
    `);

    accountSchemaEnsured = true;
  } catch (err) {
    console.warn('Warning ensuring User account schema:', err);
  }
}

function normalizeAccountType(raw: string | null | undefined, role: string, isVirtual: boolean): AccountType {
  if (isVirtual || raw === 'virtual') return 'virtual';
  if (raw === 'distributor' || raw === 'enterprise_user' || raw === 'end_user') {
    return raw;
  }
  if (role === 'super_admin') return 'distributor';
  if (role === 'admin') return 'enterprise_user';
  return 'end_user';
}

const DEFAULT_ACCOUNT_PERMISSIONS = [
  'web_login',
  'app_login',
  'send_command',
  'edit_by_web',
  'edit_by_app',
  'video',
  'video_event',
  'video_live',
  'video_history',
  'video_setting',
];

function parseAccountPermissions(raw: unknown): string[] {
  if (!raw) return DEFAULT_ACCOUNT_PERMISSIONS;
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(String) : DEFAULT_ACCOUNT_PERMISSIONS;
    } catch {
      return DEFAULT_ACCOUNT_PERMISSIONS;
    }
  }
  return DEFAULT_ACCOUNT_PERMISSIONS;
}

function mapRowToAccount(row: RawAccountRow): AccountRecord {
  const isVirtual = Boolean(row.isVirtual);
  return {
    id: row.id,
    username: row.username || row.email.split('@')[0] || row.name,
    name: row.name,
    email: row.email,
    role: row.role,
    accountType: normalizeAccountType(row.accountType, row.role, isVirtual),
    parentId: row.parentId || null,
    phone: row.phone || null,
    contacts: row.contacts || null,
    countryRegion: row.countryRegion || 'Indonesia | 62',
    companyName: row.companyName || null,
    permissions: parseAccountPermissions(row.permissions),
    isVirtual,
    active: Boolean(row.active),
    deviceCount: Number(row.device_count ?? 0),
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

function generateUserId(): string {
  const ts = Date.now().toString(36);
  const r1 = Math.random().toString(36).substring(2, 10);
  const r2 = Math.random().toString(36).substring(2, 8);
  return `usr_${ts}${r1}${r2}`;
}

export async function listAccounts(search?: string): Promise<AccountRecord[]> {
  await ensureAccountSchema();

  const params: unknown[] = [];
  let whereClause = '';
  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    const idx = params.length;
    whereClause = `WHERE u."name" ILIKE $${idx} OR u."email" ILIKE $${idx} OR COALESCE(u."username", '') ILIKE $${idx} OR COALESCE(u."phone", '') ILIKE $${idx}`;
  }

  const rows = await db.$queryRawUnsafe<RawAccountRow[]>(
    `
    SELECT
      u."id",
      u."username",
      u."name",
      u."email",
      u."role",
      u."accountType",
      u."parentId",
      u."phone",
      u."contacts",
      u."countryRegion",
      u."companyName",
      u."permissions",
      u."isVirtual",
      u."active",
      u."createdAt",
      u."updatedAt",
      (SELECT COUNT(*) FROM "Device" d WHERE d."userId" = u."id") AS "device_count"
    FROM "User" u
    ${whereClause}
    ORDER BY u."createdAt" ASC
    `,
    ...params
  );

  return rows.map(mapRowToAccount);
}

/**
 * Returns the set of account IDs containing `rootUserId` and all of its recursive descendants.
 */
export async function getAccountSubtreeIds(rootUserId: string): Promise<Set<string>> {
  const all = await listAccounts();
  const childrenByParent = new Map<string, string[]>();
  for (const acc of all) {
    if (acc.parentId) {
      const list = childrenByParent.get(acc.parentId) || [];
      list.push(acc.id);
      childrenByParent.set(acc.parentId, list);
    }
  }

  const allowed = new Set<string>([rootUserId]);
  const queue = [rootUserId];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    const kids = childrenByParent.get(curr) || [];
    for (const kid of kids) {
      if (!allowed.has(kid)) {
        allowed.add(kid);
        queue.push(kid);
      }
    }
  }
  return allowed;
}

/**
 * Lists accounts scoped to the requesting user:
 * - super_admin: all accounts
 * - other users: ONLY themselves and their recursive children (never parents or siblings)
 */
export async function listAccountsScoped(options?: {
  search?: string;
  currentUserId?: string | null;
  currentUserRole?: string | null;
}): Promise<AccountRecord[]> {
  const all = await listAccounts(options?.search);
  if (
    !options?.currentUserId ||
    options?.currentUserRole === 'super_admin'
  ) {
    return all;
  }

  const allowedIds = await getAccountSubtreeIds(options.currentUserId);
  return all.filter((acc) => allowedIds.has(acc.id));
}

export async function getAccountById(id: string): Promise<AccountRecord | null> {
  await ensureAccountSchema();
  const rows = await db.$queryRawUnsafe<RawAccountRow[]>(
    `
    SELECT
      u."id",
      u."username",
      u."name",
      u."email",
      u."role",
      u."accountType",
      u."parentId",
      u."phone",
      u."contacts",
      u."countryRegion",
      u."companyName",
      u."permissions",
      u."isVirtual",
      u."active",
      u."createdAt",
      u."updatedAt",
      (SELECT COUNT(*) FROM "Device" d WHERE d."userId" = u."id") AS "device_count"
    FROM "User" u
    WHERE u."id" = $1
    LIMIT 1
    `,
    id
  );
  if (!rows || rows.length === 0) return null;
  return mapRowToAccount(rows[0]);
}

export async function createAccountRecord(input: {
  username?: string;
  name: string;
  email?: string;
  password: string;
  role?: string;
  accountType?: AccountType;
  parentId?: string | null;
  phone?: string | null;
  contacts?: string | null;
  countryRegion?: string | null;
  companyName?: string | null;
  permissions?: string[];
  isVirtual?: boolean;
  active?: boolean;
}): Promise<AccountRecord> {
  await ensureAccountSchema();

  const cleanUsername = (input.username || input.email?.split('@')[0] || input.name)
    .trim()
    .replace(/\s+/g, '_');

  const finalEmail = (input.email?.trim() || `${cleanUsername.toLowerCase()}@tracker.local`).toLowerCase();

  // Check duplicate email
  const dup = await db.$queryRawUnsafe<Array<{ id: string }>>(
    `SELECT "id" FROM "User" WHERE LOWER("email") = LOWER($1) LIMIT 1`,
    finalEmail
  );
  if (dup.length > 0) {
    throw new Error('EMAIL_EXISTS');
  }

  const isVirtual = Boolean(input.isVirtual || input.accountType === 'virtual');
  const accountType: AccountType = isVirtual
    ? 'virtual'
    : input.accountType || 'end_user';

  const role =
    input.role ||
    (accountType === 'distributor'
      ? 'super_admin'
      : accountType === 'enterprise_user'
        ? 'admin'
        : 'user');

  const id = generateUserId();
  const hashed = hashPassword(input.password);

  const permissionsJson = JSON.stringify(
    Array.isArray(input.permissions) ? input.permissions : DEFAULT_ACCOUNT_PERMISSIONS
  );

  await db.$executeRawUnsafe(
    `INSERT INTO "User" (
      "id", "username", "name", "email", "password", "role",
      "accountType", "parentId", "phone", "contacts",
      "countryRegion", "companyName", "permissions",
      "isVirtual", "active", "createdAt", "updatedAt"
    ) VALUES (
      $1, $2, $3, $4, $5, $6,
      $7, $8, $9, $10,
      $11, $12, $13::jsonb,
      $14, $15, NOW(), NOW()
    )`,
    id,
    cleanUsername,
    input.name.trim(),
    finalEmail,
    hashed,
    role,
    accountType,
    input.parentId || null,
    input.phone?.trim() || null,
    input.contacts?.trim() || null,
    input.countryRegion?.trim() || 'Indonesia | 62',
    input.companyName?.trim() || null,
    permissionsJson,
    isVirtual,
    input.active !== undefined ? Boolean(input.active) : true
  );

  const created = await getAccountById(id);
  if (!created) throw new Error('Gagal memuat akun yang baru dibuat');
  return created;
}

export async function updateAccountRecord(
  id: string,
  input: {
    username?: string;
    name?: string;
    email?: string;
    password?: string;
    role?: string;
    accountType?: AccountType;
    parentId?: string | null;
    phone?: string | null;
    contacts?: string | null;
    countryRegion?: string | null;
    companyName?: string | null;
    permissions?: string[];
    isVirtual?: boolean;
    active?: boolean;
  }
): Promise<AccountRecord | null> {
  await ensureAccountSchema();

  const existing = await getAccountById(id);
  if (!existing) return null;

  if (input.email !== undefined && input.email.trim().toLowerCase() !== existing.email.toLowerCase()) {
    const dup = await db.$queryRawUnsafe<Array<{ id: string }>>(
      `SELECT "id" FROM "User" WHERE LOWER("email") = LOWER($1) AND "id" <> $2 LIMIT 1`,
      input.email.trim(),
      id
    );
    if (dup.length > 0) {
      throw new Error('EMAIL_EXISTS');
    }
  }

  const sets: string[] = [`"updatedAt" = NOW()`];
  const params: unknown[] = [];

  if (input.username !== undefined) {
    params.push(input.username.trim());
    sets.push(`"username" = $${params.length}`);
  }
  if (input.name !== undefined) {
    params.push(input.name.trim());
    sets.push(`"name" = $${params.length}`);
  }
  if (input.email !== undefined) {
    params.push(input.email.trim().toLowerCase());
    sets.push(`"email" = $${params.length}`);
  }
  if (input.role !== undefined) {
    params.push(input.role);
    sets.push(`"role" = $${params.length}`);
  }
  if (input.accountType !== undefined) {
    params.push(input.accountType);
    sets.push(`"accountType" = $${params.length}`);
  }
  if (input.parentId !== undefined) {
    const safeParent = input.parentId === id ? null : input.parentId || null;
    params.push(safeParent);
    sets.push(`"parentId" = $${params.length}`);
  }
  if (input.phone !== undefined) {
    params.push(input.phone?.trim() || null);
    sets.push(`"phone" = $${params.length}`);
  }
  if (input.contacts !== undefined) {
    params.push(input.contacts?.trim() || null);
    sets.push(`"contacts" = $${params.length}`);
  }
  if (input.countryRegion !== undefined) {
    params.push(input.countryRegion?.trim() || 'Indonesia | 62');
    sets.push(`"countryRegion" = $${params.length}`);
  }
  if (input.companyName !== undefined) {
    params.push(input.companyName?.trim() || null);
    sets.push(`"companyName" = $${params.length}`);
  }
  if (input.permissions !== undefined) {
    params.push(JSON.stringify(Array.isArray(input.permissions) ? input.permissions : []));
    sets.push(`"permissions" = $${params.length}::jsonb`);
  }
  if (input.isVirtual !== undefined) {
    params.push(Boolean(input.isVirtual));
    sets.push(`"isVirtual" = $${params.length}`);
  }
  if (input.active !== undefined) {
    params.push(Boolean(input.active));
    sets.push(`"active" = $${params.length}`);
  }
  if (input.password !== undefined && input.password.trim() !== '') {
    params.push(hashPassword(input.password));
    sets.push(`"password" = $${params.length}`);
  }

  params.push(id);
  await db.$executeRawUnsafe(
    `UPDATE "User" SET ${sets.join(', ')} WHERE "id" = $${params.length}`,
    ...params
  );

  return getAccountById(id);
}

export async function moveAccountsToParent(
  accountIds: string[],
  targetParentId: string | null
): Promise<number> {
  await ensureAccountSchema();
  if (!accountIds.length) return 0;

  // Prevent cycles: build ancestor set of targetParentId
  const all = await listAccounts();
  const byId = new Map(all.map((a) => [a.id, a]));
  const ancestorsOfTarget = new Set<string>();
  let curr = targetParentId;
  let guard = 0;
  while (curr && guard < 100) {
    ancestorsOfTarget.add(curr);
    curr = byId.get(curr)?.parentId || null;
    guard++;
  }

  const validIds = accountIds.filter((id) => !ancestorsOfTarget.has(id));
  if (!validIds.length) {
    throw new Error('Tidak dapat memindahkan akun ke dirinya sendiri atau sub-akunnya');
  }

  const placeholders = validIds.map((_, i) => `$${i + 2}`).join(', ');
  await db.$executeRawUnsafe(
    `UPDATE "User" SET "parentId" = $1, "updatedAt" = NOW() WHERE "id" IN (${placeholders})`,
    targetParentId,
    ...validIds
  );

  return validIds.length;
}

export async function deleteAccountRecord(id: string): Promise<boolean> {
  await ensureAccountSchema();
  const existing = await getAccountById(id);
  if (!existing) return false;

  // Re-parent any children to this account's parent so they are not orphaned
  await db.$executeRawUnsafe(
    `UPDATE "User" SET "parentId" = $1, "updatedAt" = NOW() WHERE "parentId" = $2`,
    existing.parentId,
    id
  );
  await db.$executeRawUnsafe(`DELETE FROM "User" WHERE "id" = $1`, id);
  return true;
}
