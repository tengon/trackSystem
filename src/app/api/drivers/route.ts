import { NextRequest, NextResponse } from 'next/server';
import { createDriverRecord, listDrivers } from '@/lib/driver-db';
import { getAccountSubtreeIds } from '@/lib/account-db';

export async function GET(request: NextRequest) {
  try {
    const currentUserId =
      request.headers.get('x-user-id') ||
      request.nextUrl.searchParams.get('currentUserId');
    const currentUserRole =
      request.headers.get('x-user-role') ||
      request.nextUrl.searchParams.get('currentUserRole');

    let allowedIds: string[] | null = null;
    if (currentUserId && currentUserRole !== 'super_admin') {
      const subtree = await getAccountSubtreeIds(currentUserId);
      allowedIds = Array.from(subtree);
    }

    const drivers = await listDrivers(allowedIds);
    return NextResponse.json(drivers);
  } catch (error) {
    console.error('Error listing drivers:', error);
    return NextResponse.json({ error: 'Gagal memuat daftar driver' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const currentUserId = request.headers.get('x-user-id') || null;
    const body = await request.json();
    const {
      driverNo,
      name,
      licenseNo,
      rfidCardNo,
      kc208,
      registerPlace,
      registerDate,
      expiredDate,
      phone,
      status,
      fleetId,
      userId,
    } = body;

    if (!name?.trim()) {
      return NextResponse.json({ error: 'Driver Name wajib diisi' }, { status: 400 });
    }

    const created = await createDriverRecord({
      driverNo: driverNo?.trim() || `DRV-${Date.now().toString().slice(-4)}`,
      name,
      licenseNo,
      rfidCardNo,
      kc208,
      registerPlace,
      registerDate,
      expiredDate,
      phone,
      status: status || 'active',
      fleetId: fleetId || null,
      userId: userId || currentUserId || null,
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error('Error creating driver:', error);
    return NextResponse.json({ error: 'Gagal menambahkan driver' }, { status: 500 });
  }
}
