import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getAccountSubtreeIds } from '@/lib/account-db';
import { ensureDeviceVehicleSchema } from '@/lib/device-vehicle-db';
import {
  extractBearerToken,
  formatWibIso,
  stableNumericId,
  V1_CORS_HEADERS,
  verifyV1Token,
} from '@/lib/v1-jwt';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: V1_CORS_HEADERS });
}

interface RawDeviceWithFleet {
  id: string;
  name: string;
  model: string | null;
  type: string;
  status: string;
  lastLatitude: number | null;
  lastLongitude: number | null;
  lastSpeed: number;
  lastHeading: number;
  batteryLevel: number;
  phoneNumber: string | null;
  imei: string | null;
  policeNumber?: string | null;
  vehicleGroup?: string | null;
  merk?: string | null;
  vehicleType?: string | null;
  stnkDate?: string | null;
  kirDate?: string | null;
  sensors?: unknown;
  notes: string | null;
  userId: string | null;
  fleetId: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  fleet_name?: string | null;
  latest_alert_type?: string | null;
  latest_accuracy?: number | null;
  latest_timestamp?: Date | string | null;
}

export async function GET(request: NextRequest) {
  try {
    const token = extractBearerToken(request.headers.get('authorization'));
    if (!token) {
      return NextResponse.json(
        {
          success: false,
          message: 'Authorization Bearer token wajib disertakan',
          data: null,
          code: 401,
        },
        { status: 401, headers: V1_CORS_HEADERS }
      );
    }

    const payload = verifyV1Token(token);
    if (!payload) {
      return NextResponse.json(
        {
          success: false,
          message: 'Token tidak valid atau sudah kadaluarsa',
          data: null,
          code: 401,
        },
        { status: 401, headers: V1_CORS_HEADERS }
      );
    }

    const search = (request.nextUrl.searchParams.get('search') || '').trim().toLowerCase();

    // Determine allowed userIds based on account hierarchy
    let allowedUserIds: string[] | null = null;
    if (payload.role !== 'super_admin') {
      const subtree = await getAccountSubtreeIds(payload.sub);
      allowedUserIds = Array.from(subtree);
    }

    const params: unknown[] = [];
    const conditions: string[] = [];

    if (allowedUserIds !== null) {
      if (allowedUserIds.length === 0) {
        return NextResponse.json(
          {
            success: true,
            message: 'Permintaan anda berhasil dilakukan',
            data: {
              is_user_level: payload.role === 'user',
              treecode: String(stableNumericId(payload.sub)).padStart(6, '0'),
              wilayah_operasional: 'Indonesia',
              level: payload.role === 'super_admin' ? 1 : payload.role === 'admin' ? 2 : 3,
              vehicles: [],
            },
            code: 200,
          },
          { status: 200, headers: V1_CORS_HEADERS }
        );
      }
      const placeholders = allowedUserIds.map((uid) => {
        params.push(uid);
        return `$${params.length}`;
      });
      conditions.push(`d."userId" IN (${placeholders.join(', ')})`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    await ensureDeviceVehicleSchema();

    const rows = await db.$queryRawUnsafe<RawDeviceWithFleet[]>(
      `
      SELECT
        d."id",
        d."name",
        d."model",
        d."type",
        d."status",
        d."lastLatitude",
        d."lastLongitude",
        d."lastSpeed",
        d."lastHeading",
        d."batteryLevel",
        d."phoneNumber",
        d."imei",
        d."policeNumber",
        d."vehicleGroup",
        d."merk",
        d."vehicleType",
        d."stnkDate",
        d."kirDate",
        d."sensors",
        d."notes",
        d."userId",
        d."fleetId",
        d."createdAt",
        d."updatedAt",
        f."name" AS "fleet_name",
        (
          SELECT a."type"
          FROM "Alert" a
          WHERE a."deviceId" = d."id" AND a."read" = false
          ORDER BY a."createdAt" DESC
          LIMIT 1
        ) AS "latest_alert_type",
        (
          SELECT l."accuracy"
          FROM "LocationRecord" l
          WHERE l."deviceId" = d."id"
          ORDER BY l."timestamp" DESC
          LIMIT 1
        ) AS "latest_accuracy",
        (
          SELECT l."timestamp"
          FROM "LocationRecord" l
          WHERE l."deviceId" = d."id"
          ORDER BY l."timestamp" DESC
          LIMIT 1
        ) AS "latest_timestamp"
      FROM "Device" d
      LEFT JOIN "Fleet" f ON d."fleetId" = f."id"
      ${whereClause}
      ORDER BY d."updatedAt" DESC
      `,
      ...params
    );

    const userTreecode = String(stableNumericId(payload.sub)).padStart(6, '0');

    let vehicles = rows.map((d) => {
      const modelStr = d.model || 'FMC920';
      const vehicleGroup = d.vehicleGroup || d.fleet_name || 'DEFAULT';
      const nopolMatch = d.name.match(/[A-Z]{1,2}\s?\d{1,4}\s?[A-Z]{1,3}/);
      const nopol = d.policeNumber || (nopolMatch ? nopolMatch[0] : d.name);
      const merkName = d.merk || 'TELTONIKA';
      const tipeName = d.vehicleType || modelStr;
      const tanggalStnk = d.stnkDate ? `${d.stnkDate}T00:00:00Z` : null;
      const parsedSensors = Array.isArray(d.sensors) ? d.sensors : [];
      const ownerId = d.userId ? stableNumericId(d.userId) : stableNumericId(payload.sub);
      const deviceTreecode = d.userId
        ? String(stableNumericId(d.userId)).padStart(6, '0')
        : userTreecode;
      const speedVal = Number(d.lastSpeed || 0);
      const isEngineOn = d.status === 'online' || speedVal > 0;
      const isParking = d.status === 'idle' || (d.status !== 'offline' && speedVal === 0);

      return {
        vehicleid: stableNumericId(d.id),
        vehiclename: d.name,
        nopol,
        ownerid: ownerId,
        vehiclegroup: vehicleGroup,
        do_id: '',
        merk: 1,
        tipe: 1,
        tahun: new Date(d.createdAt).getFullYear() || new Date().getFullYear(),
        nostnk: '',
        tanggalstnk: tanggalStnk,
        imei: d.imei || '',
        simcard: d.phoneNumber || '',
        protocol: 'teltonika',
        immobilizeable: parsedSensors.includes('immobilizer') ? 1 : 0,
        longitude: d.lastLongitude !== null ? Number(d.lastLongitude) : 0,
        latitude: d.lastLatitude !== null ? Number(d.lastLatitude) : 0,
        angle: Math.round(Number(d.lastHeading || 0)),
        hdop: d.latest_accuracy !== null && d.latest_accuracy !== undefined
          ? Math.round(Number(d.latest_accuracy))
          : 1,
        speed: Math.round(speedVal),
        fuel: 0,
        loctime: formatWibIso(d.latest_timestamp || d.updatedAt),
        location: '',
        alarm: d.latest_alert_type || '',
        status_data: 'GNSS Report',
        status_gps: d.status || 'offline',
        stat_engine: isEngineOn ? '1' : '0',
        vehicletype: d.type || 'vehicle',
        merkname: merkName,
        tipename: tipeName,
        tipekendaraanid: '',
        tipekendaraanname: d.type || 'vehicle',
        treecode: deviceTreecode,
        address: d.notes || '',
        parking: isParking,
        immobilizestat: null,
        sensors: {
          battery: Number(d.batteryLevel ?? 100),
          active: parsedSensors,
        },
      };
    });

    // Apply search filter (nopol / vehiclename / vehiclegroup / merkname / tipename / imei)
    if (search) {
      vehicles = vehicles.filter(
        (v) =>
          v.nopol.toLowerCase().includes(search) ||
          v.vehiclename.toLowerCase().includes(search) ||
          v.vehiclegroup.toLowerCase().includes(search) ||
          v.merkname.toLowerCase().includes(search) ||
          v.tipename.toLowerCase().includes(search) ||
          v.imei.toLowerCase().includes(search)
      );
    }

    const level =
      payload.role === 'super_admin' ? 1 : payload.role === 'admin' ? 2 : 3;

    return NextResponse.json(
      {
        success: true,
        message: 'Permintaan anda berhasil dilakukan',
        data: {
          is_user_level: payload.role === 'user',
          treecode: userTreecode,
          wilayah_operasional: 'Indonesia',
          level,
          vehicles,
        },
        code: 200,
      },
      { status: 200, headers: V1_CORS_HEADERS }
    );
  } catch (error) {
    console.error('[API v1 vehicles list] Error:', error);
    return NextResponse.json(
      {
        success: false,
        message: 'Terjadi kesalahan pada server',
        data: null,
        code: 500,
      },
      { status: 500, headers: V1_CORS_HEADERS }
    );
  }
}
