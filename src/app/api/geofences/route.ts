import { db } from '@/lib/db';
import { createGeofenceRecord, listGeofences } from '@/lib/geofence-db';
import { NextRequest, NextResponse } from 'next/server';

function computeCentroid(coords: Array<[number, number]>): { lat: number; lng: number } {
  if (!coords || coords.length === 0) {
    return { lat: -6.2088, lng: 106.8456 };
  }
  const sum = coords.reduce(
    (acc, pt) => ({ lat: acc.lat + Number(pt[0]), lng: acc.lng + Number(pt[1]) }),
    { lat: 0, lng: 0 }
  );
  return {
    lat: sum.lat / coords.length,
    lng: sum.lng / coords.length,
  };
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const deviceId = searchParams.get('deviceId');
    const fleetId = searchParams.get('fleetId');
    const shape = searchParams.get('shape');
    const currentUserId = searchParams.get('currentUserId') || request.headers.get('x-user-id');
    const currentUserRole = searchParams.get('currentUserRole') || request.headers.get('x-user-role');

    if (currentUserRole === 'user' && !currentUserId) {
      return NextResponse.json([]);
    }

    const geofences = await listGeofences({
      deviceId,
      fleetId,
      shape,
      userId: currentUserRole === 'user' ? currentUserId : null,
    });

    return NextResponse.json(geofences);
  } catch (error) {
    console.error('Error fetching geofences:', error);
    return NextResponse.json({ error: 'Failed to fetch geofences' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const currentUserId = searchParams.get('currentUserId') || request.headers.get('x-user-id');
    const currentUserRole = searchParams.get('currentUserRole') || request.headers.get('x-user-role');

    const body = await request.json();
    const {
      name,
      shape = 'circle',
      deviceId,
      fleetId,
      latitude,
      longitude,
      radius,
      coordinates,
      color,
      type,
      active,
    } = body;

    if (!name?.trim()) {
      return NextResponse.json({ error: 'Nama geofence wajib diisi' }, { status: 400 });
    }

    const isPolygon = shape === 'polygon';
    let finalLat =
      latitude !== undefined && latitude !== null && latitude !== ''
        ? Number(latitude)
        : undefined;
    let finalLng =
      longitude !== undefined && longitude !== null && longitude !== ''
        ? Number(longitude)
        : undefined;
    let normalizedCoords: Array<[number, number]> | null = null;

    if (isPolygon) {
      if (!Array.isArray(coordinates) || coordinates.length < 3) {
        return NextResponse.json(
          { error: 'Geofence poligon memerlukan minimal 3 titik koordinat' },
          { status: 400 }
        );
      }
      normalizedCoords = coordinates.map((pt: [number, number] | { lat: number; lng: number }) =>
        Array.isArray(pt) ? [Number(pt[0]), Number(pt[1])] : [Number(pt.lat), Number(pt.lng)]
      );
      if (
        finalLat === undefined ||
        finalLng === undefined ||
        Number.isNaN(finalLat) ||
        Number.isNaN(finalLng)
      ) {
        const centroid = computeCentroid(normalizedCoords);
        finalLat = centroid.lat;
        finalLng = centroid.lng;
      }
    } else {
      if (
        finalLat === undefined ||
        finalLng === undefined ||
        Number.isNaN(finalLat) ||
        Number.isNaN(finalLng)
      ) {
        return NextResponse.json(
          { error: 'Koordinat titik tengah (latitude & longitude) wajib diisi untuk lingkaran' },
          { status: 400 }
        );
      }
    }

    // Check device ownership for regular user
    if (currentUserRole === 'user' && deviceId) {
      const dev = await db.device.findUnique({ where: { id: deviceId } });
      if (!dev || dev.userId !== currentUserId) {
        return NextResponse.json(
          { error: 'Anda tidak memiliki hak akses ke perangkat ini' },
          { status: 403 }
        );
      }
    }

    const geofence = await createGeofenceRecord({
      name: name.trim(),
      shape: isPolygon ? 'polygon' : 'circle',
      deviceId: deviceId || null,
      fleetId: fleetId || null,
      latitude: finalLat,
      longitude: finalLng,
      radius: Number(radius) || 500,
      coordinates: isPolygon && normalizedCoords ? normalizedCoords : null,
      color: color || (isPolygon ? '#8b5cf6' : '#ef4444'),
      type: type || 'both',
      active: active !== undefined ? Boolean(active) : true,
    });

    return NextResponse.json(geofence, { status: 201 });
  } catch (error) {
    console.error('Error creating geofence:', error);
    const errMsg = error instanceof Error ? error.message : 'Failed to create geofence';
    return NextResponse.json({ error: errMsg || 'Failed to create geofence' }, { status: 500 });
  }
}
