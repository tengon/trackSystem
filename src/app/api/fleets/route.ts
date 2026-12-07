import { db } from '@/lib/db';
import { listGeofences, syncFleetGeofences } from '@/lib/geofence-db';
import { NextRequest, NextResponse } from 'next/server';

export async function GET() {
  try {
    const [fleets, allGeofences] = await Promise.all([
      db.fleet.findMany({
        orderBy: { updatedAt: 'desc' },
        include: {
          _count: { select: { devices: true } },
          devices: {
            select: {
              id: true,
              name: true,
              type: true,
              status: true,
              iconColor: true,
              lastLatitude: true,
              lastLongitude: true,
              lastSpeed: true,
              batteryLevel: true,
            },
            take: 5,
            orderBy: { updatedAt: 'desc' },
          },
        },
      }),
      listGeofences(),
    ]);

    const enriched = fleets.map((f) => {
      const fleetGeofences = allGeofences.filter((g) => g.fleetId === f.id);
      return {
        ...f,
        geofences: fleetGeofences,
        _count: {
          ...f._count,
          geofences: fleetGeofences.length,
        },
      };
    });

    return NextResponse.json(enriched);
  } catch (error) {
    console.error('Error fetching fleets:', error);
    return NextResponse.json({ error: 'Failed to fetch fleets' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, description, color, deviceIds, geofenceIds } = body;

    if (!name?.trim()) {
      return NextResponse.json({ error: 'Nama armada wajib diisi' }, { status: 400 });
    }

    const fleet = await db.fleet.create({
      data: {
        name: name.trim(),
        description: description || null,
        color: color || '#22c55e',
        devices: deviceIds?.length
          ? { connect: deviceIds.map((id: string) => ({ id })) }
          : undefined,
      },
      include: {
        _count: { select: { devices: true } },
      },
    });

    if (Array.isArray(geofenceIds) && geofenceIds.length > 0) {
      await syncFleetGeofences(fleet.id, geofenceIds);
    }

    const fleetGeofences = await listGeofences({ fleetId: fleet.id });

    return NextResponse.json(
      {
        ...fleet,
        geofences: fleetGeofences,
        _count: {
          ...fleet._count,
          geofences: fleetGeofences.length,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error creating fleet:', error);
    return NextResponse.json({ error: 'Failed to create fleet' }, { status: 500 });
  }
}
