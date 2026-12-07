import {
  deleteSavedRouteRecord,
  getSavedRouteById,
  updateSavedRouteRecord,
} from '@/lib/route-db';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const savedRoute = await getSavedRouteById(id);
    if (!savedRoute) {
      return NextResponse.json({ error: 'Rute tidak ditemukan' }, { status: 404 });
    }
    return NextResponse.json(savedRoute);
  } catch (error) {
    console.error('Error fetching saved route:', error);
    return NextResponse.json({ error: 'Gagal memuat rute' }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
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

    const updated = await updateSavedRouteRecord(id, {
      name: name !== undefined ? name.trim() : undefined,
      notes,
      originName,
      originLat: originLat !== undefined ? Number(originLat) : undefined,
      originLng: originLng !== undefined ? Number(originLng) : undefined,
      destName,
      destLat: destLat !== undefined ? Number(destLat) : undefined,
      destLng: destLng !== undefined ? Number(destLng) : undefined,
      waypoints: Array.isArray(waypoints) ? waypoints : undefined,
      vehicleProfile:
        vehicleProfile === 'car' || vehicleProfile === 'bike' || vehicleProfile === 'truck'
          ? vehicleProfile
          : undefined,
      distanceKm: distanceKm !== undefined ? Number(distanceKm) : undefined,
      durationMinutes: durationMinutes !== undefined ? Number(durationMinutes) : undefined,
      estimatedFuelLiters:
        estimatedFuelLiters !== undefined ? Number(estimatedFuelLiters) : undefined,
      routePoints: Array.isArray(routePoints) ? routePoints : undefined,
      color,
      deviceId,
      fleetId,
    });

    if (!updated) {
      return NextResponse.json({ error: 'Rute tidak ditemukan' }, { status: 404 });
    }

    return NextResponse.json(updated);
  } catch (error) {
    console.error('Error updating saved route:', error);
    return NextResponse.json({ error: 'Gagal memperbarui rute' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await deleteSavedRouteRecord(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting saved route:', error);
    return NextResponse.json({ error: 'Gagal menghapus rute' }, { status: 500 });
  }
}

