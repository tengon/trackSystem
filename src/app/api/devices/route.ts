import { db } from '@/lib/db';
import { listGeofences, syncDeviceGeofences } from '@/lib/geofence-db';
import {
  getDeviceVehicleMetaMap,
  updateDeviceVehicleMeta,
} from '@/lib/device-vehicle-db';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const type = searchParams.get('type');
    const status = searchParams.get('status');
    const search = searchParams.get('search');
    const userId = searchParams.get('userId');

    // Current requesting user context
    const currentUserId = searchParams.get('currentUserId') || request.headers.get('x-user-id');
    const currentUserRole = searchParams.get('currentUserRole') || request.headers.get('x-user-role');

    const where: Record<string, unknown> = {};
    if (type) where.type = type;
    if (status) where.status = status;

    if (currentUserRole === 'user') {
      if (!currentUserId) {
        return NextResponse.json([]);
      }
      where.userId = currentUserId;
    } else if (userId) {
      where.userId = userId;
    }

    if (search) {
      where.OR = [
        { name: { contains: search } },
        { phoneNumber: { contains: search } },
        { imei: { contains: search } },
        { model: { contains: search } },
      ];
    }

    const [devices, allGeofences, vehicleMetaMap] = await Promise.all([
      db.device.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        include: {
          user: {
            select: { id: true, name: true, email: true, role: true },
          },
          fleet: {
            select: { id: true, name: true, color: true },
          },
          _count: {
            select: {
              alerts: { where: { read: false } },
              geofences: true,
            },
          },
        },
      }),
      listGeofences(),
      getDeviceVehicleMetaMap(),
    ]);

    const enriched = devices.map((d) => {
      const devGeofences = allGeofences.filter((g) => g.deviceId === d.id);
      const meta = vehicleMetaMap.get(d.id);
      return {
        ...d,
        policeNumber: meta?.policeNumber ?? null,
        vehicleGroup: meta?.vehicleGroup ?? d.fleet?.name ?? null,
        merk: meta?.merk ?? null,
        vehicleType: meta?.vehicleType ?? null,
        stnkDate: meta?.stnkDate ?? null,
        kirDate: meta?.kirDate ?? null,
        sensors: meta?.sensors ?? [],
        vehicleDetails: meta?.vehicleDetails ?? null,
        geofences: devGeofences,
        _count: {
          ...d._count,
          geofences: devGeofences.length,
        },
      };
    });

    return NextResponse.json(enriched);
  } catch (error) {
    console.error('Error fetching devices:', error);
    return NextResponse.json({ error: 'Failed to fetch devices' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const currentUserRole = searchParams.get('currentUserRole') || request.headers.get('x-user-role');

    // Only Superuser or Admin can add devices
    if (currentUserRole === 'user') {
      return NextResponse.json(
        { error: 'Hanya Superuser atau Admin yang memiliki hak menambah perangkat' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const {
      name,
      model,
      type,
      iconColor,
      phoneNumber,
      imei,
      notes,
      userId,
      fleetId,
      geofenceIds,
      policeNumber,
      vehicleGroup,
      merk,
      vehicleType,
      stnkDate,
      kirDate,
      sensors,
      vehicleDetails,
    } = body;

    if (!name?.trim()) {
      return NextResponse.json({ error: 'Vehicle Name / Nama perangkat wajib diisi' }, { status: 400 });
    }

    // Resolve fleetId from vehicleGroup name if fleetId not explicitly given
    let resolvedFleetId: string | null = fleetId || null;
    if (!resolvedFleetId && vehicleGroup && String(vehicleGroup).trim()) {
      const grpName = String(vehicleGroup).trim();
      const existingFleet = await db.fleet.findFirst({
        where: { name: { equals: grpName, mode: 'insensitive' } },
      });
      if (existingFleet) {
        resolvedFleetId = existingFleet.id;
      } else {
        const newFleet = await db.fleet.create({
          data: {
            name: grpName,
            color: '#22c55e',
          },
        });
        resolvedFleetId = newFleet.id;
      }
    }

    const device = await db.device.create({
      data: {
        name: name.trim(),
        model: model || 'FMC920',
        type: type || 'vehicle',
        iconColor: iconColor || '#22c55e',
        phoneNumber: phoneNumber || null,
        imei: imei || null,
        notes: notes || null,
        userId: userId || null,
        fleetId: resolvedFleetId,
      },
    });

    await updateDeviceVehicleMeta(device.id, {
      policeNumber: policeNumber || null,
      vehicleGroup: vehicleGroup || null,
      merk: merk || null,
      vehicleType: vehicleType || null,
      stnkDate: stnkDate || null,
      kirDate: kirDate || null,
      sensors: Array.isArray(sensors) ? sensors : [],
      vehicleDetails: vehicleDetails || null,
    });

    if (Array.isArray(geofenceIds) && geofenceIds.length > 0) {
      await syncDeviceGeofences(device.id, geofenceIds);
    }

    const [fullDevice, devGeofences, metaMap] = await Promise.all([
      db.device.findUnique({
        where: { id: device.id },
        include: {
          user: {
            select: { id: true, name: true, email: true, role: true },
          },
          fleet: {
            select: { id: true, name: true, color: true },
          },
        },
      }),
      listGeofences({ deviceId: device.id }),
      getDeviceVehicleMetaMap([device.id]),
    ]);

    const meta = metaMap.get(device.id);
    return NextResponse.json(
      {
        ...(fullDevice || device),
        policeNumber: meta?.policeNumber ?? null,
        vehicleGroup: meta?.vehicleGroup ?? fullDevice?.fleet?.name ?? null,
        merk: meta?.merk ?? null,
        vehicleType: meta?.vehicleType ?? null,
        stnkDate: meta?.stnkDate ?? null,
        kirDate: meta?.kirDate ?? null,
        sensors: meta?.sensors ?? [],
        vehicleDetails: meta?.vehicleDetails ?? null,
        geofences: devGeofences,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error creating device:', error);
    return NextResponse.json({ error: 'Failed to create device' }, { status: 500 });
  }
}
