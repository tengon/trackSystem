import { db } from '@/lib/db';

export interface GeofenceRecord {
  id: string;
  name: string;
  shape: 'circle' | 'polygon';
  deviceId: string | null;
  fleetId: string | null;
  latitude: number;
  longitude: number;
  radius: number;
  coordinates: Array<[number, number]> | null;
  color: string;
  type: 'enter' | 'exit' | 'both';
  active: boolean;
  createdAt: string;
  device: {
    id: string;
    name: string;
    type: string;
  } | null;
  fleet: {
    id: string;
    name: string;
    color: string;
  } | null;
}

interface RawGeofenceRow {
  id: string;
  name: string;
  shape: string | null;
  deviceId: string | null;
  fleetId: string | null;
  latitude: number;
  longitude: number;
  radius: number;
  coordinates: unknown;
  color: string | null;
  type: string;
  active: boolean;
  createdAt: Date | string;
  device_id?: string | null;
  device_name?: string | null;
  device_type?: string | null;
  fleet_id?: string | null;
  fleet_name?: string | null;
  fleet_color?: string | null;
}

let schemaEnsured = false;

export async function ensureGeofenceSchema(): Promise<void> {
  if (schemaEnsured) return;
  try {
    await db.$executeRawUnsafe(
      `ALTER TABLE "Geofence" ADD COLUMN IF NOT EXISTS "shape" TEXT NOT NULL DEFAULT 'circle'`
    );
    await db.$executeRawUnsafe(
      `ALTER TABLE "Geofence" ADD COLUMN IF NOT EXISTS "fleetId" TEXT`
    );
    await db.$executeRawUnsafe(
      `ALTER TABLE "Geofence" ADD COLUMN IF NOT EXISTS "coordinates" JSONB`
    );
    await db.$executeRawUnsafe(
      `ALTER TABLE "Geofence" ADD COLUMN IF NOT EXISTS "color" TEXT NOT NULL DEFAULT '#ef4444'`
    );
    await db.$executeRawUnsafe(
      `ALTER TABLE "Geofence" ALTER COLUMN "deviceId" DROP NOT NULL`
    );
    schemaEnsured = true;
  } catch (err) {
    console.warn('Warning ensuring Geofence schema:', err);
  }
}

function generateId(): string {
  const ts = Date.now().toString(36);
  const rand1 = Math.random().toString(36).substring(2, 10);
  const rand2 = Math.random().toString(36).substring(2, 10);
  return `c${ts}${rand1}${rand2}`;
}

function parseCoordinates(raw: unknown): Array<[number, number]> | null {
  if (!raw) return null;
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(parsed)) return null;
  const coords: Array<[number, number]> = [];
  for (const pt of parsed) {
    if (Array.isArray(pt) && pt.length >= 2) {
      coords.push([Number(pt[0]), Number(pt[1])]);
    } else if (pt && typeof pt === 'object' && 'lat' in pt && 'lng' in pt) {
      const obj = pt as { lat: number; lng: number };
      coords.push([Number(obj.lat), Number(obj.lng)]);
    }
  }
  return coords.length > 0 ? coords : null;
}

function mapRowToGeofence(row: RawGeofenceRow): GeofenceRecord {
  const shape = row.shape === 'polygon' ? 'polygon' : 'circle';
  const coords = parseCoordinates(row.coordinates);
  return {
    id: row.id,
    name: row.name,
    shape,
    deviceId: row.deviceId || null,
    fleetId: row.fleetId || null,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    radius: Number(row.radius ?? 500),
    coordinates: coords,
    color: row.color || (shape === 'polygon' ? '#8b5cf6' : '#ef4444'),
    type: (row.type === 'enter' || row.type === 'exit' ? row.type : 'both'),
    active: Boolean(row.active),
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
    device: row.device_id
      ? {
          id: row.device_id,
          name: row.device_name || '',
          type: row.device_type || 'vehicle',
        }
      : null,
    fleet: row.fleet_id
      ? {
          id: row.fleet_id,
          name: row.fleet_name || '',
          color: row.fleet_color || '#22c55e',
        }
      : null,
  };
}

export async function listGeofences(filters?: {
  deviceId?: string | null;
  fleetId?: string | null;
  shape?: string | null;
  userId?: string | null;
}): Promise<GeofenceRecord[]> {
  await ensureGeofenceSchema();

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters?.deviceId) {
    params.push(filters.deviceId);
    conditions.push(`g."deviceId" = $${params.length}`);
  }
  if (filters?.fleetId) {
    params.push(filters.fleetId);
    conditions.push(`g."fleetId" = $${params.length}`);
  }
  if (filters?.shape) {
    params.push(filters.shape);
    conditions.push(`g."shape" = $${params.length}`);
  }
  if (filters?.userId) {
    params.push(filters.userId);
    const idx = params.length;
    conditions.push(
      `(d."userId" = $${idx} OR EXISTS (SELECT 1 FROM "Device" fd WHERE fd."fleetId" = g."fleetId" AND fd."userId" = $${idx}))`
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const sql = `
    SELECT
      g."id",
      g."name",
      g."shape",
      g."deviceId",
      g."fleetId",
      g."latitude",
      g."longitude",
      g."radius",
      g."coordinates",
      g."color",
      g."type",
      g."active",
      g."createdAt",
      d."id" AS "device_id",
      d."name" AS "device_name",
      d."type" AS "device_type",
      f."id" AS "fleet_id",
      f."name" AS "fleet_name",
      f."color" AS "fleet_color"
    FROM "Geofence" g
    LEFT JOIN "Device" d ON g."deviceId" = d."id"
    LEFT JOIN "Fleet" f ON g."fleetId" = f."id"
    ${whereClause}
    ORDER BY g."createdAt" DESC
  `;

  const rows = await db.$queryRawUnsafe<RawGeofenceRow[]>(sql, ...params);
  return rows.map(mapRowToGeofence);
}

export async function getGeofenceById(id: string): Promise<GeofenceRecord | null> {
  await ensureGeofenceSchema();

  const sql = `
    SELECT
      g."id",
      g."name",
      g."shape",
      g."deviceId",
      g."fleetId",
      g."latitude",
      g."longitude",
      g."radius",
      g."coordinates",
      g."color",
      g."type",
      g."active",
      g."createdAt",
      d."id" AS "device_id",
      d."name" AS "device_name",
      d."type" AS "device_type",
      f."id" AS "fleet_id",
      f."name" AS "fleet_name",
      f."color" AS "fleet_color"
    FROM "Geofence" g
    LEFT JOIN "Device" d ON g."deviceId" = d."id"
    LEFT JOIN "Fleet" f ON g."fleetId" = f."id"
    WHERE g."id" = $1
    LIMIT 1
  `;

  const rows = await db.$queryRawUnsafe<RawGeofenceRow[]>(sql, id);
  if (!rows || rows.length === 0) return null;
  return mapRowToGeofence(rows[0]);
}

export async function createGeofenceRecord(input: {
  name: string;
  shape: 'circle' | 'polygon';
  deviceId: string | null;
  fleetId: string | null;
  latitude: number;
  longitude: number;
  radius: number;
  coordinates: Array<[number, number]> | null;
  color: string;
  type: string;
  active: boolean;
}): Promise<GeofenceRecord> {
  await ensureGeofenceSchema();

  const id = generateId();
  const coordsJson = input.coordinates ? JSON.stringify(input.coordinates) : null;

  await db.$executeRawUnsafe(
    `INSERT INTO "Geofence" (
      "id", "name", "shape", "deviceId", "fleetId",
      "latitude", "longitude", "radius", "coordinates",
      "color", "type", "active", "createdAt"
    ) VALUES (
      $1, $2, $3, $4, $5,
      $6, $7, $8, $9::jsonb,
      $10, $11, $12, NOW()
    )`,
    id,
    input.name,
    input.shape,
    input.deviceId,
    input.fleetId,
    Number(input.latitude),
    Number(input.longitude),
    Number(input.radius),
    coordsJson,
    input.color,
    input.type,
    Boolean(input.active)
  );

  const created = await getGeofenceById(id);
  if (!created) {
    throw new Error('Failed to load created geofence');
  }
  return created;
}

export async function updateGeofenceRecord(
  id: string,
  input: {
    name?: string;
    shape?: 'circle' | 'polygon';
    deviceId?: string | null;
    fleetId?: string | null;
    latitude?: number;
    longitude?: number;
    radius?: number;
    coordinates?: Array<[number, number]> | null;
    color?: string;
    type?: string;
    active?: boolean;
  }
): Promise<GeofenceRecord | null> {
  await ensureGeofenceSchema();

  const sets: string[] = [];
  const params: unknown[] = [];

  if (input.name !== undefined) {
    params.push(input.name);
    sets.push(`"name" = $${params.length}`);
  }
  if (input.shape !== undefined) {
    params.push(input.shape);
    sets.push(`"shape" = $${params.length}`);
  }
  if (input.deviceId !== undefined) {
    params.push(input.deviceId);
    sets.push(`"deviceId" = $${params.length}`);
  }
  if (input.fleetId !== undefined) {
    params.push(input.fleetId);
    sets.push(`"fleetId" = $${params.length}`);
  }
  if (input.latitude !== undefined) {
    params.push(Number(input.latitude));
    sets.push(`"latitude" = $${params.length}`);
  }
  if (input.longitude !== undefined) {
    params.push(Number(input.longitude));
    sets.push(`"longitude" = $${params.length}`);
  }
  if (input.radius !== undefined) {
    params.push(Number(input.radius));
    sets.push(`"radius" = $${params.length}`);
  }
  if (input.coordinates !== undefined) {
    params.push(input.coordinates ? JSON.stringify(input.coordinates) : null);
    sets.push(`"coordinates" = $${params.length}::jsonb`);
  }
  if (input.color !== undefined) {
    params.push(input.color);
    sets.push(`"color" = $${params.length}`);
  }
  if (input.type !== undefined) {
    params.push(input.type);
    sets.push(`"type" = $${params.length}`);
  }
  if (input.active !== undefined) {
    params.push(Boolean(input.active));
    sets.push(`"active" = $${params.length}`);
  }

  if (sets.length > 0) {
    params.push(id);
    await db.$executeRawUnsafe(
      `UPDATE "Geofence" SET ${sets.join(', ')} WHERE "id" = $${params.length}`,
      ...params
    );
  }

  return getGeofenceById(id);
}

export async function deleteGeofenceRecord(id: string): Promise<void> {
  await ensureGeofenceSchema();
  await db.$executeRawUnsafe(`DELETE FROM "Geofence" WHERE "id" = $1`, id);
}

export async function syncDeviceGeofences(deviceId: string, geofenceIds: string[]): Promise<void> {
  await ensureGeofenceSchema();
  await db.$executeRawUnsafe(
    `UPDATE "Geofence" SET "deviceId" = NULL WHERE "deviceId" = $1`,
    deviceId
  );
  if (Array.isArray(geofenceIds) && geofenceIds.length > 0) {
    const placeholders = geofenceIds.map((_, i) => `$${i + 2}`).join(', ');
    await db.$executeRawUnsafe(
      `UPDATE "Geofence" SET "deviceId" = $1, "active" = true WHERE "id" IN (${placeholders})`,
      deviceId,
      ...geofenceIds
    );
  }
}

export async function syncFleetGeofences(fleetId: string, geofenceIds: string[]): Promise<void> {
  await ensureGeofenceSchema();
  await db.$executeRawUnsafe(
    `UPDATE "Geofence" SET "fleetId" = NULL WHERE "fleetId" = $1`,
    fleetId
  );
  if (Array.isArray(geofenceIds) && geofenceIds.length > 0) {
    const placeholders = geofenceIds.map((_, i) => `$${i + 2}`).join(', ');
    await db.$executeRawUnsafe(
      `UPDATE "Geofence" SET "fleetId" = $1, "active" = true WHERE "id" IN (${placeholders})`,
      fleetId,
      ...geofenceIds
    );
  }
}

export async function unlinkFleetGeofences(fleetId: string): Promise<void> {
  await ensureGeofenceSchema();
  await db.$executeRawUnsafe(
    `UPDATE "Geofence" SET "fleetId" = NULL WHERE "fleetId" = $1`,
    fleetId
  );
}

