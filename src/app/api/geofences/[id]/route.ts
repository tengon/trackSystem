import {
  deleteGeofenceRecord,
  getGeofenceById,
  updateGeofenceRecord,
} from '@/lib/geofence-db';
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

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const geofence = await getGeofenceById(id);

    if (!geofence) {
      return NextResponse.json({ error: 'Geofence not found' }, { status: 404 });
    }

    return NextResponse.json(geofence);
  } catch (error) {
    console.error('Error fetching geofence:', error);
    return NextResponse.json({ error: 'Failed to fetch geofence' }, { status: 500 });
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
      shape,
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

    const updateInput: Parameters<typeof updateGeofenceRecord>[1] = {};
    if (name !== undefined) updateInput.name = name.trim();
    if (shape !== undefined) updateInput.shape = shape === 'polygon' ? 'polygon' : 'circle';
    if (deviceId !== undefined) updateInput.deviceId = deviceId || null;
    if (fleetId !== undefined) updateInput.fleetId = fleetId || null;
    if (latitude !== undefined) updateInput.latitude = Number(latitude);
    if (longitude !== undefined) updateInput.longitude = Number(longitude);
    if (radius !== undefined) updateInput.radius = Number(radius);
    if (color !== undefined) updateInput.color = color;
    if (type !== undefined) updateInput.type = type;
    if (active !== undefined) updateInput.active = Boolean(active);

    if (coordinates !== undefined) {
      if (Array.isArray(coordinates) && coordinates.length >= 3) {
        const normalizedCoords: Array<[number, number]> = coordinates.map(
          (pt: [number, number] | { lat: number; lng: number }) =>
            Array.isArray(pt) ? [Number(pt[0]), Number(pt[1])] : [Number(pt.lat), Number(pt.lng)]
        );
        updateInput.coordinates = normalizedCoords;
        if (latitude === undefined || longitude === undefined) {
          const centroid = computeCentroid(normalizedCoords);
          updateInput.latitude = centroid.lat;
          updateInput.longitude = centroid.lng;
        }
      } else if (coordinates === null) {
        updateInput.coordinates = null;
      }
    }

    const geofence = await updateGeofenceRecord(id, updateInput);
    if (!geofence) {
      return NextResponse.json({ error: 'Geofence not found' }, { status: 404 });
    }

    return NextResponse.json(geofence);
  } catch (error) {
    console.error('Error updating geofence:', error);
    return NextResponse.json({ error: 'Failed to update geofence' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await deleteGeofenceRecord(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting geofence:', error);
    return NextResponse.json({ error: 'Failed to delete geofence' }, { status: 500 });
  }
}
