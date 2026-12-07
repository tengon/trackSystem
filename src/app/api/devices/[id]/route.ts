import { db } from '@/lib/db';
import { listGeofences, syncDeviceGeofences } from '@/lib/geofence-db';
import {
  getDeviceVehicleMetaMap,
  updateDeviceVehicleMeta,
} from '@/lib/device-vehicle-db';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const searchParams = request.nextUrl.searchParams;
    const currentUserId = searchParams.get('currentUserId') || request.headers.get('x-user-id');
    const currentUserRole = searchParams.get('currentUserRole') || request.headers.get('x-user-role');

    const [device, devGeofences] = await Promise.all([
      db.device.findUnique({
        where: { id },
        include: {
          user: {
            select: { id: true, name: true, email: true, role: true },
          },
          fleet: {
            select: { id: true, name: true, color: true },
          },
          _count: {
            select: {
              locations: true,
              alerts: { where: { read: false } },
              geofences: true,
            },
          },
        },
      }),
      listGeofences({ deviceId: id }),
    ]);

    if (!device) {
      return NextResponse.json({ error: 'Device not found' }, { status: 404 });
    }

    if (currentUserRole === 'user' && device.userId !== currentUserId) {
      return NextResponse.json(
        { error: 'Akses ditolak. Perangkat ini bukan milik atau ditugaskan kepada Anda.' },
        { status: 403 }
      );
    }

    return NextResponse.json({
      ...device,
      geofences: devGeofences,
      _count: {
        ...device._count,
        geofences: devGeofences.length,
      },
    });
  } catch (error) {
    console.error('Error fetching device:', error);
    return NextResponse.json({ error: 'Failed to fetch device' }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const searchParams = request.nextUrl.searchParams;
    const currentUserRole = searchParams.get('currentUserRole') || request.headers.get('x-user-role');

    if (currentUserRole === 'user') {
      return NextResponse.json(
        { error: 'Hanya Superuser atau Admin yang dapat mengubah data perangkat' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const {
      name,
      model,
      type,
      status,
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

    const updateData: Record<string, unknown> = {};
    if (name !== undefined) updateData.name = name;
    if (model !== undefined) updateData.model = model;
    if (type !== undefined) updateData.type = type;
    if (status !== undefined) updateData.status = status;
    if (iconColor !== undefined) updateData.iconColor = iconColor;
    if (phoneNumber !== undefined) updateData.phoneNumber = phoneNumber || null;
    if (imei !== undefined) updateData.imei = imei || null;
    if (notes !== undefined) updateData.notes = notes || null;
    if (userId !== undefined) updateData.userId = userId || null;
    if (fleetId !== undefined) {
      updateData.fleetId = fleetId || null;
    } else if (vehicleGroup && String(vehicleGroup).trim()) {
      const grpName = String(vehicleGroup).trim();
      const existingFleet = await db.fleet.findFirst({
        where: { name: { equals: grpName, mode: 'insensitive' } },
      });
      if (existingFleet) {
        updateData.fleetId = existingFleet.id;
      } else {
        const newFleet = await db.fleet.create({
          data: { name: grpName, color: '#22c55e' },
        });
        updateData.fleetId = newFleet.id;
      }
    }

    await db.device.update({
      where: { id },
      data: updateData,
    });

    if (
      policeNumber !== undefined ||
      vehicleGroup !== undefined ||
      merk !== undefined ||
      vehicleType !== undefined ||
      stnkDate !== undefined ||
      kirDate !== undefined ||
      sensors !== undefined ||
      vehicleDetails !== undefined
    ) {
      await updateDeviceVehicleMeta(id, {
        policeNumber,
        vehicleGroup,
        merk,
        vehicleType,
        stnkDate,
        kirDate,
        sensors,
        vehicleDetails,
      });
    }

    if (geofenceIds !== undefined) {
      await syncDeviceGeofences(id, Array.isArray(geofenceIds) ? geofenceIds : []);
    }

    const [device, devGeofences, metaMap] = await Promise.all([
      db.device.findUnique({
        where: { id },
        include: {
          user: {
            select: { id: true, name: true, email: true, role: true },
          },
          fleet: {
            select: { id: true, name: true, color: true },
          },
        },
      }),
      listGeofences({ deviceId: id }),
      getDeviceVehicleMetaMap([id]),
    ]);

    const meta = metaMap.get(id);
    return NextResponse.json(
      device
        ? {
            ...device,
            policeNumber: meta?.policeNumber ?? null,
            vehicleGroup: meta?.vehicleGroup ?? device.fleet?.name ?? null,
            merk: meta?.merk ?? null,
            vehicleType: meta?.vehicleType ?? null,
            stnkDate: meta?.stnkDate ?? null,
            kirDate: meta?.kirDate ?? null,
            sensors: meta?.sensors ?? [],
            vehicleDetails: meta?.vehicleDetails ?? null,
            geofences: devGeofences,
          }
        : null
    );
  } catch (error) {
    console.error('Error updating device:', error);
    return NextResponse.json({ error: 'Failed to update device' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const searchParams = request.nextUrl.searchParams;
    const currentUserRole = searchParams.get('currentUserRole') || request.headers.get('x-user-role');

    if (currentUserRole === 'user') {
      return NextResponse.json(
        { error: 'Hanya Superuser atau Admin yang dapat menghapus perangkat' },
        { status: 403 }
      );
    }

    await db.device.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting device:', error);
    return NextResponse.json({ error: 'Failed to delete device' }, { status: 500 });
  }
}
