import { NextRequest, NextResponse } from 'next/server';
import {
  createUserRoleRecord,
  getUserRoleByCode,
  listUserRoles,
} from '@/lib/role-db';

function isSuperAdmin(request: NextRequest): boolean {
  const role =
    request.headers.get('x-user-role') ||
    request.nextUrl.searchParams.get('currentUserRole');
  return role === 'super_admin';
}

export async function GET(request: NextRequest) {
  try {
    if (!isSuperAdmin(request)) {
      return NextResponse.json(
        { error: 'Akses ditolak. Fitur User Role hanya dapat diakses oleh Super Admin.' },
        { status: 403 }
      );
    }

    const roles = await listUserRoles();
    return NextResponse.json(roles);
  } catch (error) {
    console.error('Error fetching user roles:', error);
    return NextResponse.json(
      { error: 'Gagal memuat daftar User Role' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!isSuperAdmin(request)) {
      return NextResponse.json(
        { error: 'Akses ditolak. Hanya Super Admin yang dapat membuat User Role.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { name, code, description, color, permissions } = body;

    if (!name?.trim()) {
      return NextResponse.json(
        { error: 'Nama role wajib diisi' },
        { status: 400 }
      );
    }

    const normalizedCode = (code || name)
      .toString()
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');

    if (!normalizedCode) {
      return NextResponse.json(
        { error: 'Kode role tidak valid' },
        { status: 400 }
      );
    }

    const existing = await getUserRoleByCode(normalizedCode);
    if (existing) {
      return NextResponse.json(
        { error: `Kode role "${normalizedCode}" sudah digunakan` },
        { status: 409 }
      );
    }

    const created = await createUserRoleRecord({
      code: normalizedCode,
      name: name.trim(),
      description: description?.trim() || null,
      color: color || '#3b82f6',
      permissions: Array.isArray(permissions) ? permissions : ['monitor'],
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error('Error creating user role:', error);
    return NextResponse.json(
      { error: 'Gagal membuat User Role' },
      { status: 500 }
    );
  }
}
