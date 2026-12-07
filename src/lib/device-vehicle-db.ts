import { db } from '@/lib/db';

export interface VehicleDetailsData {
  engineNumber?: string;
  driverName?: string;
  vehicleStatus?: 'using' | 'vacant' | 'rent_out';
  vin?: string;
  maxSpeed?: number | string;
  fuelPer100km?: number | string;
  color?: string;
  vehicleModel?: string;
  productionYear?: string;
  numberOfWheels?: string;
  chassisNumber?: string;
  typeOfVehicle?: string;
  registrationType?: string;
  fuelType?: string;
  typeOfCargo?: string;
  numberOfSeats?: string;
  passenger?: string;
  tonnage?: string;
  salesPerson?: string;
  remark?: string;
  photoDataUrl?: string;
  // Insurance tab
  insuranceCompany?: string;
  insurancePolicyNo?: string;
  insuranceType?: string;
  insuranceStartDate?: string;
  insuranceExpiredDate?: string;
  insuranceAmount?: string;
  insuranceRemark?: string;
}

export interface DeviceVehicleMeta {
  policeNumber: string | null;
  vehicleGroup: string | null;
  merk: string | null;
  vehicleType: string | null;
  stnkDate: string | null;
  kirDate: string | null;
  sensors: string[];
  vehicleDetails: VehicleDetailsData | null;
}

interface RawDeviceVehicleRow {
  id: string;
  policeNumber: string | null;
  vehicleGroup: string | null;
  merk: string | null;
  vehicleType: string | null;
  stnkDate: string | null;
  kirDate: string | null;
  sensors: unknown;
  vehicleDetails?: unknown;
}

let vehicleColumnsEnsured = false;

export async function ensureDeviceVehicleSchema(): Promise<void> {
  if (vehicleColumnsEnsured) return;
  try {
    await db.$executeRawUnsafe(
      `ALTER TABLE "Device" ADD COLUMN IF NOT EXISTS "policeNumber" TEXT`
    );
    await db.$executeRawUnsafe(
      `ALTER TABLE "Device" ADD COLUMN IF NOT EXISTS "vehicleGroup" TEXT`
    );
    await db.$executeRawUnsafe(
      `ALTER TABLE "Device" ADD COLUMN IF NOT EXISTS "merk" TEXT`
    );
    await db.$executeRawUnsafe(
      `ALTER TABLE "Device" ADD COLUMN IF NOT EXISTS "vehicleType" TEXT`
    );
    await db.$executeRawUnsafe(
      `ALTER TABLE "Device" ADD COLUMN IF NOT EXISTS "stnkDate" TEXT`
    );
    await db.$executeRawUnsafe(
      `ALTER TABLE "Device" ADD COLUMN IF NOT EXISTS "kirDate" TEXT`
    );
    await db.$executeRawUnsafe(
      `ALTER TABLE "Device" ADD COLUMN IF NOT EXISTS "sensors" JSONB`
    );
    await db.$executeRawUnsafe(
      `ALTER TABLE "Device" ADD COLUMN IF NOT EXISTS "vehicleDetails" JSONB`
    );
    vehicleColumnsEnsured = true;
  } catch (err) {
    console.warn('Warning ensuring Device vehicle columns:', err);
  }
}

function parseSensors(raw: unknown): string[] {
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

function parseVehicleDetails(raw: unknown): VehicleDetailsData | null {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as VehicleDetailsData;
    } catch {
      return null;
    }
  }
  if (typeof raw === 'object') return raw as VehicleDetailsData;
  return null;
}

export async function getDeviceVehicleMetaMap(
  deviceIds?: string[]
): Promise<Map<string, DeviceVehicleMeta>> {
  await ensureDeviceVehicleSchema();
  let rows: RawDeviceVehicleRow[] = [];

  if (deviceIds && deviceIds.length > 0) {
    const placeholders = deviceIds.map((_, i) => `$${i + 1}`).join(', ');
    rows = await db.$queryRawUnsafe<RawDeviceVehicleRow[]>(
      `SELECT "id", "policeNumber", "vehicleGroup", "merk", "vehicleType", "stnkDate", "kirDate", "sensors", "vehicleDetails"
       FROM "Device"
       WHERE "id" IN (${placeholders})`,
      ...deviceIds
    );
  } else {
    rows = await db.$queryRawUnsafe<RawDeviceVehicleRow[]>(
      `SELECT "id", "policeNumber", "vehicleGroup", "merk", "vehicleType", "stnkDate", "kirDate", "sensors", "vehicleDetails"
       FROM "Device"`
    );
  }

  const map = new Map<string, DeviceVehicleMeta>();
  for (const r of rows) {
    map.set(r.id, {
      policeNumber: r.policeNumber || null,
      vehicleGroup: r.vehicleGroup || null,
      merk: r.merk || null,
      vehicleType: r.vehicleType || null,
      stnkDate: r.stnkDate || null,
      kirDate: r.kirDate || null,
      sensors: parseSensors(r.sensors),
      vehicleDetails: parseVehicleDetails(r.vehicleDetails),
    });
  }
  return map;
}

export async function updateDeviceVehicleMeta(
  deviceId: string,
  meta: Partial<DeviceVehicleMeta>
): Promise<void> {
  await ensureDeviceVehicleSchema();

  const sets: string[] = [];
  const params: unknown[] = [];

  if (meta.policeNumber !== undefined) {
    params.push(meta.policeNumber || null);
    sets.push(`"policeNumber" = $${params.length}`);
  }
  if (meta.vehicleGroup !== undefined) {
    params.push(meta.vehicleGroup || null);
    sets.push(`"vehicleGroup" = $${params.length}`);
  }
  if (meta.merk !== undefined) {
    params.push(meta.merk || null);
    sets.push(`"merk" = $${params.length}`);
  }
  if (meta.vehicleType !== undefined) {
    params.push(meta.vehicleType || null);
    sets.push(`"vehicleType" = $${params.length}`);
  }
  if (meta.stnkDate !== undefined) {
    params.push(meta.stnkDate || null);
    sets.push(`"stnkDate" = $${params.length}`);
  }
  if (meta.kirDate !== undefined) {
    params.push(meta.kirDate || null);
    sets.push(`"kirDate" = $${params.length}`);
  }
  if (meta.sensors !== undefined) {
    params.push(JSON.stringify(Array.isArray(meta.sensors) ? meta.sensors : []));
    sets.push(`"sensors" = $${params.length}::jsonb`);
  }
  if (meta.vehicleDetails !== undefined) {
    params.push(meta.vehicleDetails ? JSON.stringify(meta.vehicleDetails) : null);
    sets.push(`"vehicleDetails" = $${params.length}::jsonb`);
  }

  if (sets.length === 0) return;

  params.push(deviceId);
  await db.$executeRawUnsafe(
    `UPDATE "Device" SET ${sets.join(', ')} WHERE "id" = $${params.length}`,
    ...params
  );
}
