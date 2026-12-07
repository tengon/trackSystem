import { db } from '@/lib/db';

export interface SavedRouteWaypoint {
  id: string;
  name: string;
  coord: { lat: number; lng: number };
}

export interface SavedRoutePoint {
  lat: number;
  lng: number;
}

export interface SavedRouteRecord {
  id: string;
  name: string;
  notes: string | null;
  originName: string;
  originLat: number;
  originLng: number;
  destName: string;
  destLat: number;
  destLng: number;
  waypoints: SavedRouteWaypoint[];
  vehicleProfile: 'truck' | 'car' | 'bike';
  distanceKm: number;
  durationMinutes: number;
  estimatedFuelLiters: number;
  routePoints: SavedRoutePoint[];
  color: string;
  deviceId: string | null;
  fleetId: string | null;
  userId: string | null;
  createdAt: string;
  updatedAt: string;
  device?: {
    id: string;
    name: string;
    type: string;
  } | null;
  fleet?: {
    id: string;
    name: string;
    color: string;
  } | null;
}

interface RawSavedRouteRow {
  id: string;
  name: string;
  notes: string | null;
  originName: string;
  originLat: number;
  originLng: number;
  destName: string;
  destLat: number;
  destLng: number;
  waypoints: unknown;
  vehicleProfile: string | null;
  distanceKm: number;
  durationMinutes: number;
  estimatedFuelLiters: number;
  routePoints: unknown;
  color: string | null;
  deviceId: string | null;
  fleetId: string | null;
  userId: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  device_id?: string | null;
  device_name?: string | null;
  device_type?: string | null;
  fleet_id?: string | null;
  fleet_name?: string | null;
  fleet_color?: string | null;
}

let routeTableEnsured = false;

export async function ensureSavedRouteSchema(): Promise<void> {
  if (routeTableEnsured) return;
  try {
    await db.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "SavedRoute" (
        "id" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "notes" TEXT,
        "originName" TEXT NOT NULL,
        "originLat" DOUBLE PRECISION NOT NULL,
        "originLng" DOUBLE PRECISION NOT NULL,
        "destName" TEXT NOT NULL,
        "destLat" DOUBLE PRECISION NOT NULL,
        "destLng" DOUBLE PRECISION NOT NULL,
        "waypoints" JSONB,
        "vehicleProfile" TEXT NOT NULL DEFAULT 'truck',
        "distanceKm" DOUBLE PRECISION NOT NULL DEFAULT 0,
        "durationMinutes" INTEGER NOT NULL DEFAULT 0,
        "estimatedFuelLiters" DOUBLE PRECISION NOT NULL DEFAULT 0,
        "routePoints" JSONB,
        "color" TEXT NOT NULL DEFAULT '#0ea5e9',
        "deviceId" TEXT,
        "fleetId" TEXT,
        "userId" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "SavedRoute_pkey" PRIMARY KEY ("id")
      )
    `);
    routeTableEnsured = true;
  } catch (err) {
    console.warn('Warning ensuring SavedRoute schema:', err);
  }
}

function generateId(): string {
  const ts = Date.now().toString(36);
  const rand1 = Math.random().toString(36).substring(2, 10);
  const rand2 = Math.random().toString(36).substring(2, 10);
  return `rt_${ts}${rand1}${rand2}`;
}

function parseJsonField<T>(raw: unknown, fallback: T): T {
  if (!raw) return fallback;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  return raw as T;
}

function mapRowToSavedRoute(row: RawSavedRouteRow): SavedRouteRecord {
  const waypoints = parseJsonField<SavedRouteWaypoint[]>(row.waypoints, []);
  const routePoints = parseJsonField<SavedRoutePoint[]>(row.routePoints, []);
  const profile =
    row.vehicleProfile === 'car' || row.vehicleProfile === 'bike'
      ? row.vehicleProfile
      : 'truck';

  return {
    id: row.id,
    name: row.name,
    notes: row.notes || null,
    originName: row.originName,
    originLat: Number(row.originLat),
    originLng: Number(row.originLng),
    destName: row.destName,
    destLat: Number(row.destLat),
    destLng: Number(row.destLng),
    waypoints: Array.isArray(waypoints) ? waypoints : [],
    vehicleProfile: profile,
    distanceKm: Number(row.distanceKm ?? 0),
    durationMinutes: Number(row.durationMinutes ?? 0),
    estimatedFuelLiters: Number(row.estimatedFuelLiters ?? 0),
    routePoints: Array.isArray(routePoints) ? routePoints : [],
    color: row.color || '#0ea5e9',
    deviceId: row.deviceId || null,
    fleetId: row.fleetId || null,
    userId: row.userId || null,
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
    updatedAt:
      row.updatedAt instanceof Date
        ? row.updatedAt.toISOString()
        : String(row.updatedAt),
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

export async function listSavedRoutes(filters?: {
  deviceId?: string | null;
  fleetId?: string | null;
  userId?: string | null;
}): Promise<SavedRouteRecord[]> {
  await ensureSavedRouteSchema();

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters?.deviceId) {
    params.push(filters.deviceId);
    conditions.push(`r."deviceId" = $${params.length}`);
  }
  if (filters?.fleetId) {
    params.push(filters.fleetId);
    conditions.push(`r."fleetId" = $${params.length}`);
  }
  if (filters?.userId) {
    params.push(filters.userId);
    const idx = params.length;
    conditions.push(
      `(r."userId" = $${idx} OR r."userId" IS NULL OR d."userId" = $${idx})`
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const sql = `
    SELECT
      r."id",
      r."name",
      r."notes",
      r."originName",
      r."originLat",
      r."originLng",
      r."destName",
      r."destLat",
      r."destLng",
      r."waypoints",
      r."vehicleProfile",
      r."distanceKm",
      r."durationMinutes",
      r."estimatedFuelLiters",
      r."routePoints",
      r."color",
      r."deviceId",
      r."fleetId",
      r."userId",
      r."createdAt",
      r."updatedAt",
      d."id" AS "device_id",
      d."name" AS "device_name",
      d."type" AS "device_type",
      f."id" AS "fleet_id",
      f."name" AS "fleet_name",
      f."color" AS "fleet_color"
    FROM "SavedRoute" r
    LEFT JOIN "Device" d ON r."deviceId" = d."id"
    LEFT JOIN "Fleet" f ON r."fleetId" = f."id"
    ${whereClause}
    ORDER BY r."updatedAt" DESC, r."createdAt" DESC
  `;

  const rows = await db.$queryRawUnsafe<RawSavedRouteRow[]>(sql, ...params);
  return rows.map(mapRowToSavedRoute);
}

export async function getSavedRouteById(id: string): Promise<SavedRouteRecord | null> {
  await ensureSavedRouteSchema();

  const sql = `
    SELECT
      r."id",
      r."name",
      r."notes",
      r."originName",
      r."originLat",
      r."originLng",
      r."destName",
      r."destLat",
      r."destLng",
      r."waypoints",
      r."vehicleProfile",
      r."distanceKm",
      r."durationMinutes",
      r."estimatedFuelLiters",
      r."routePoints",
      r."color",
      r."deviceId",
      r."fleetId",
      r."userId",
      r."createdAt",
      r."updatedAt",
      d."id" AS "device_id",
      d."name" AS "device_name",
      d."type" AS "device_type",
      f."id" AS "fleet_id",
      f."name" AS "fleet_name",
      f."color" AS "fleet_color"
    FROM "SavedRoute" r
    LEFT JOIN "Device" d ON r."deviceId" = d."id"
    LEFT JOIN "Fleet" f ON r."fleetId" = f."id"
    WHERE r."id" = $1
    LIMIT 1
  `;

  const rows = await db.$queryRawUnsafe<RawSavedRouteRow[]>(sql, id);
  if (!rows || rows.length === 0) return null;
  return mapRowToSavedRoute(rows[0]);
}

export async function createSavedRouteRecord(input: {
  name: string;
  notes?: string | null;
  originName: string;
  originLat: number;
  originLng: number;
  destName: string;
  destLat: number;
  destLng: number;
  waypoints?: SavedRouteWaypoint[];
  vehicleProfile?: 'truck' | 'car' | 'bike';
  distanceKm?: number;
  durationMinutes?: number;
  estimatedFuelLiters?: number;
  routePoints?: SavedRoutePoint[];
  color?: string;
  deviceId?: string | null;
  fleetId?: string | null;
  userId?: string | null;
}): Promise<SavedRouteRecord> {
  await ensureSavedRouteSchema();

  const id = generateId();
  const waypointsJson = JSON.stringify(input.waypoints || []);
  // Downsample routePoints if very large (> 300 points) to keep DB fast and lightweight
  let pointsToSave = input.routePoints || [];
  if (pointsToSave.length > 300) {
    const step = Math.ceil(pointsToSave.length / 300);
    pointsToSave = pointsToSave.filter(
      (_, idx) => idx === 0 || idx === pointsToSave.length - 1 || idx % step === 0
    );
  }
  const routePointsJson = JSON.stringify(pointsToSave);

  await db.$executeRawUnsafe(
    `INSERT INTO "SavedRoute" (
      "id", "name", "notes",
      "originName", "originLat", "originLng",
      "destName", "destLat", "destLng",
      "waypoints", "vehicleProfile",
      "distanceKm", "durationMinutes", "estimatedFuelLiters",
      "routePoints", "color", "deviceId", "fleetId", "userId",
      "createdAt", "updatedAt"
    ) VALUES (
      $1, $2, $3,
      $4, $5, $6,
      $7, $8, $9,
      $10::jsonb, $11,
      $12, $13, $14,
      $15::jsonb, $16, $17, $18, $19,
      NOW(), NOW()
    )`,
    id,
    input.name,
    input.notes || null,
    input.originName,
    Number(input.originLat),
    Number(input.originLng),
    input.destName,
    Number(input.destLat),
    Number(input.destLng),
    waypointsJson,
    input.vehicleProfile || 'truck',
    Number(input.distanceKm || 0),
    Math.round(Number(input.durationMinutes || 0)),
    Number(input.estimatedFuelLiters || 0),
    routePointsJson,
    input.color || '#0ea5e9',
    input.deviceId || null,
    input.fleetId || null,
    input.userId || null
  );

  const created = await getSavedRouteById(id);
  if (!created) {
    throw new Error('Gagal memuat rute yang baru disimpan');
  }
  return created;
}

export async function updateSavedRouteRecord(
  id: string,
  input: {
    name?: string;
    notes?: string | null;
    originName?: string;
    originLat?: number;
    originLng?: number;
    destName?: string;
    destLat?: number;
    destLng?: number;
    waypoints?: SavedRouteWaypoint[];
    vehicleProfile?: 'truck' | 'car' | 'bike';
    distanceKm?: number;
    durationMinutes?: number;
    estimatedFuelLiters?: number;
    routePoints?: SavedRoutePoint[];
    color?: string;
    deviceId?: string | null;
    fleetId?: string | null;
  }
): Promise<SavedRouteRecord | null> {
  await ensureSavedRouteSchema();

  const sets: string[] = [`"updatedAt" = NOW()`];
  const params: unknown[] = [];

  if (input.name !== undefined) {
    params.push(input.name);
    sets.push(`"name" = $${params.length}`);
  }
  if (input.notes !== undefined) {
    params.push(input.notes || null);
    sets.push(`"notes" = $${params.length}`);
  }
  if (input.originName !== undefined) {
    params.push(input.originName);
    sets.push(`"originName" = $${params.length}`);
  }
  if (input.originLat !== undefined) {
    params.push(Number(input.originLat));
    sets.push(`"originLat" = $${params.length}`);
  }
  if (input.originLng !== undefined) {
    params.push(Number(input.originLng));
    sets.push(`"originLng" = $${params.length}`);
  }
  if (input.destName !== undefined) {
    params.push(input.destName);
    sets.push(`"destName" = $${params.length}`);
  }
  if (input.destLat !== undefined) {
    params.push(Number(input.destLat));
    sets.push(`"destLat" = $${params.length}`);
  }
  if (input.destLng !== undefined) {
    params.push(Number(input.destLng));
    sets.push(`"destLng" = $${params.length}`);
  }
  if (input.waypoints !== undefined) {
    params.push(JSON.stringify(input.waypoints));
    sets.push(`"waypoints" = $${params.length}::jsonb`);
  }
  if (input.vehicleProfile !== undefined) {
    params.push(input.vehicleProfile);
    sets.push(`"vehicleProfile" = $${params.length}`);
  }
  if (input.distanceKm !== undefined) {
    params.push(Number(input.distanceKm));
    sets.push(`"distanceKm" = $${params.length}`);
  }
  if (input.durationMinutes !== undefined) {
    params.push(Math.round(Number(input.durationMinutes)));
    sets.push(`"durationMinutes" = $${params.length}`);
  }
  if (input.estimatedFuelLiters !== undefined) {
    params.push(Number(input.estimatedFuelLiters));
    sets.push(`"estimatedFuelLiters" = $${params.length}`);
  }
  if (input.routePoints !== undefined) {
    let pointsToSave = input.routePoints || [];
    if (pointsToSave.length > 300) {
      const step = Math.ceil(pointsToSave.length / 300);
      pointsToSave = pointsToSave.filter(
        (_, idx) => idx === 0 || idx === pointsToSave.length - 1 || idx % step === 0
      );
    }
    params.push(JSON.stringify(pointsToSave));
    sets.push(`"routePoints" = $${params.length}::jsonb`);
  }
  if (input.color !== undefined) {
    params.push(input.color);
    sets.push(`"color" = $${params.length}`);
  }
  if (input.deviceId !== undefined) {
    params.push(input.deviceId || null);
    sets.push(`"deviceId" = $${params.length}`);
  }
  if (input.fleetId !== undefined) {
    params.push(input.fleetId || null);
    sets.push(`"fleetId" = $${params.length}`);
  }

  params.push(id);
  await db.$executeRawUnsafe(
    `UPDATE "SavedRoute" SET ${sets.join(', ')} WHERE "id" = $${params.length}`,
    ...params
  );

  return getSavedRouteById(id);
}

export async function deleteSavedRouteRecord(id: string): Promise<void> {
  await ensureSavedRouteSchema();
  await db.$executeRawUnsafe(`DELETE FROM "SavedRoute" WHERE "id" = $1`, id);
}

