import { NextRequest, NextResponse } from 'next/server';
import {
  deleteUserRoleRecord,
  getUserRoleById,
  updateUserRoleRecord,
} from '@/lib/role-db';

function isSuperAdmin(request: NextRequest): boolean {
  const role =
    request.headers.get('x-user-role') ||
    request.nextUrl.searchParams.get('currentUserRole');
  return role === 'super_admin';
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!isSuperAdmin(request)) {
      return NextResponse.json(
        { error: 'Akses ditolak. Fitur User Role hanya dapat diakses oleh Super Admin.' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const role = await getUserRoleById(id);
    if (!role) {
      return NextResponse.json({ error: 'User Role tidak ditemukan' }, { status: 404 });
    }
    return NextResponse.json(role);
  } catch (error) {
    console.error('Error fetching user role:', error);
    return NextResponse.json({ error: 'Gagal memuat User Role' }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!isSuperAdmin(request)) {
      return NextResponse.json(
        { error: 'Akses ditolak. Hanya Super Admin yang dapat mengubah User Role.' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const existing = await getUserRoleById(id);
    if (!existing) {
      return NextResponse.json({ error: 'User Role tidak ditemukan' }, { status: 404 });
    }

    const body = await request.json();
    const { name, description, color, permissions } = body;

    if (name !== undefined && !String(name).trim()) {
      return NextResponse.json({ error: 'Nama role wajib diisi' }, { status: 400 });
    }

    // Ensure super_admin always keeps 'roles' permission so admin cannot lock themselves out
    let nextPermissions = Array.isArray(permissions) ? permissions : undefined;
    if (existing.code === 'super_admin' && nextPermissions) {
      if (!nextPermissions.includes('roles')) {
        nextPermissions = [...nextPermissions, 'roles'];
      }
    }

    const updated = await updateUserRoleRecord(id, {
      name: name !== undefined ? String(name).trim() : undefined,
      description: description !== undefined ? (String(description).trim() || null) : undefined,
      color: color !== undefined ? String(color) : undefined,
      permissions: nextPermissions,
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error('Error updating user role:', error);
    return NextResponse.json({ error: 'Gagal memperbarui User Role' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!isSuperAdmin(request)) {
      return NextResponse.json(
        { error: 'Akses ditolak. Hanya Super Admin yang dapat menghapus User Role.' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const existing = await getUserRoleById(id);
    if (!existing) {
      return NextResponse.json({ error: 'User Role tidak ditemukan' }, { status: 404 });
    }

    if (existing.isSystem) {
      return NextResponse.json(
        { error: `Role sistem "${existing.name}" tidak dapat dihapus` },
        { status: 400 }
      );
    }

    if (existing.userCount > 0) {
      return NextResponse.json(
        {
          error: `Role "${existing.name}" masih digunakan oleh ${existing.userCount} pengguna. Ubah role pengguna tersebut terlebih dahulu.`,
        },
        { status: 400 }
      );
    }

    await deleteUserRoleRecord(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting user role:', error);
    return NextResponse.json({ error: 'Gagal menghapus User Role' }, { status: 500 });
  }
}
