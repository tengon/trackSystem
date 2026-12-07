import { NextRequest, NextResponse } from 'next/server';
import {
  deleteDriverRecord,
  getDriverById,
  updateDriverRecord,
} from '@/lib/driver-db';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const driver = await getDriverById(id);
    if (!driver) {
      return NextResponse.json({ error: 'Driver tidak ditemukan' }, { status: 404 });
    }
    return NextResponse.json(driver);
  } catch (error) {
    console.error('Error fetching driver:', error);
    return NextResponse.json({ error: 'Gagal memuat data driver' }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const updated = await updateDriverRecord(id, body);
    if (!updated) {
      return NextResponse.json({ error: 'Driver tidak ditemukan' }, { status: 404 });
    }
    return NextResponse.json(updated);
  } catch (error) {
    console.error('Error updating driver:', error);
    return NextResponse.json({ error: 'Gagal memperbarui driver' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await deleteDriverRecord(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting driver:', error);
    return NextResponse.json({ error: 'Gagal menghapus driver' }, { status: 500 });
  }
}
