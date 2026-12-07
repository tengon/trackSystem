import {
  createSavedRouteRecord,
  listSavedRoutes,
} from '@/lib/route-db';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const deviceId = searchParams.get('deviceId');
    const fleetId = searchParams.get('fleetId');
    const currentUserId = searchParams.get('currentUserId') || request.headers.get('x-user-id');
    const currentUserRole = searchParams.get('currentUserRole') || request.headers.get('x-user-role');

    const routes = await listSavedRoutes({
      deviceId,
      fleetId,
      userId: currentUserRole === 'user' ? currentUserId : null,
    });

    return NextResponse.json(routes);
  } catch (error) {
    console.error('Error fetching saved routes:', error);
    return NextResponse.json({ error: 'Gagal memuat daftar rute tersimpan' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const currentUserId = searchParams.get('currentUserId') || request.headers.get('x-user-id');

    const body = await request.json();
    const {
      name,
      notes,
      originName,
      originLat,
      originLng,
      destName,
      destLat,
      destLng,
      waypoints,
      vehicleProfile,
      distanceKm,
      durationMinutes,
      estimatedFuelLiters,
      routePoints,
      color,
      deviceId,
      fleetId,
    } = body;

    if (!name?.trim()) {
      return NextResponse.json({ error: 'Nama rute wajib diisi' }, { status: 400 });
    }

    if (
      originLat === undefined ||
      originLng === undefined ||
      destLat === undefined ||
      destLng === undefined
    ) {
      return NextResponse.json(
        { error: 'Koordinat titik asal dan tujuan wajib diisi' },
        { status: 400 }
      );
    }

    const savedRoute = await createSavedRouteRecord({
      name: name.trim(),
      notes: notes || null,
      originName: originName || 'Titik Asal',
      originLat: Number(originLat),
      originLng: Number(originLng),
      destName: destName || 'Titik Tujuan',
      destLat: Number(destLat),
      destLng: Number(destLng),
      waypoints: Array.isArray(waypoints) ? waypoints : [],
      vehicleProfile:
        vehicleProfile === 'car' || vehicleProfile === 'bike' ? vehicleProfile : 'truck',
      distanceKm: Number(distanceKm || 0),
      durationMinutes: Number(durationMinutes || 0),
      estimatedFuelLiters: Number(estimatedFuelLiters || 0),
      routePoints: Array.isArray(routePoints) ? routePoints : [],
      color: color || '#0ea5e9',
      deviceId: deviceId || null,
      fleetId: fleetId || null,
      userId: currentUserId || null,
    });

    return NextResponse.json(savedRoute, { status: 201 });
  } catch (error) {
    console.error('Error creating saved route:', error);
    const errMsg = error instanceof Error ? error.message : 'Gagal menyimpan rute';
    return NextResponse.json({ error: errMsg || 'Gagal menyimpan rute' }, { status: 500 });
  }
}

