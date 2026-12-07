import { NextRequest, NextResponse } from 'next/server';
import {
  createAccountRecord,
  deleteAccountRecord,
  getAccountById,
  getAccountSubtreeIds,
  listAccountsScoped,
  moveAccountsToParent,
  updateAccountRecord,
  type AccountType,
} from '@/lib/account-db';

const ACCOUNT_TYPE_LEVEL: Record<AccountType, number> = {
  distributor: 3,
  enterprise_user: 2,
  end_user: 1,
  virtual: 0,
};

function getCallerContext(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const currentUserId =
    request.headers.get('x-user-id') || searchParams.get('currentUserId') || null;
  const currentUserRole =
    request.headers.get('x-user-role') || searchParams.get('currentUserRole') || null;
  return { currentUserId, currentUserRole };
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') ?? '';
    const { currentUserId, currentUserRole } = getCallerContext(request);

    const accounts = await listAccountsScoped({
      search,
      currentUserId,
      currentUserRole,
    });
    return NextResponse.json(accounts);
  } catch (error) {
    console.error('List users error:', error);
    return NextResponse.json(
      { message: 'Terjadi kesalahan pada server' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { currentUserId, currentUserRole } = getCallerContext(request);
    const body = await request.json();
    const {
      username,
      name,
      email,
      password,
      role,
      accountType,
      parentId,
      phone,
      contacts,
      countryRegion,
      companyName,
      permissions,
      isVirtual,
      active,
    } = body;

    if (!name?.trim() || !password?.trim()) {
      return NextResponse.json(
        { message: 'Nama pelanggan dan kata sandi wajib diisi' },
        { status: 400 }
      );
    }

    let safeParentId: string | null = parentId || null;
    let safeAccountType: AccountType | undefined = accountType;
    let safeRole: string | undefined = role;

    // Enforce hierarchy & level restrictions for non-super_admin callers
    if (currentUserId && currentUserRole !== 'super_admin') {
      const caller = await getAccountById(currentUserId);
      const allowedIds = await getAccountSubtreeIds(currentUserId);

      // Parent MUST be caller or one of caller's descendants
      if (!safeParentId || !allowedIds.has(safeParentId)) {
        safeParentId = currentUserId;
      }

      // Cannot create account above caller's own accountType level
      const callerLevel = caller
        ? ACCOUNT_TYPE_LEVEL[caller.accountType] ?? 1
        : 2;
      const requestedType: AccountType = isVirtual
        ? 'virtual'
        : (safeAccountType || 'end_user');
      if ((ACCOUNT_TYPE_LEVEL[requestedType] ?? 1) > callerLevel) {
        return NextResponse.json(
          { message: 'Tidak diizinkan membuat tipe akun di atas level Anda' },
          { status: 403 }
        );
      }
      safeAccountType = requestedType;

      // Cannot assign super_admin role
      if (safeRole === 'super_admin') {
        return NextResponse.json(
          { message: 'Tidak diizinkan menetapkan role Super Admin' },
          { status: 403 }
        );
      }
    }

    const user = await createAccountRecord({
      username,
      name,
      email,
      password,
      role: safeRole,
      accountType: safeAccountType,
      parentId: safeParentId,
      phone: phone || null,
      contacts: contacts || null,
      countryRegion: countryRegion || 'Indonesia | 62',
      companyName: companyName || null,
      permissions: Array.isArray(permissions) ? permissions : undefined,
      isVirtual: Boolean(isVirtual),
      active: active !== undefined ? Boolean(active) : true,
    });

    return NextResponse.json(user, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === 'EMAIL_EXISTS') {
      return NextResponse.json(
        { message: 'Email atau akun sudah terdaftar' },
        { status: 409 }
      );
    }
    console.error('Create user error:', error);
    return NextResponse.json(
      { message: 'Terjadi kesalahan pada server' },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { currentUserId, currentUserRole } = getCallerContext(request);
    const body = await request.json();

    // Batch move accounts to a new parent
    if (Array.isArray(body.moveIds)) {
      let targetParentId: string | null = body.targetParentId || null;

      if (currentUserId && currentUserRole !== 'super_admin') {
        const allowedIds = await getAccountSubtreeIds(currentUserId);
        // Caller can only move descendants (never self or parent) into allowed subtree
        const unauthorized = body.moveIds.some(
          (mid: string) => mid === currentUserId || !allowedIds.has(mid)
        );
        if (unauthorized) {
          return NextResponse.json(
            { message: 'Anda hanya dapat memindahkan sub-akun di bawah akun Anda' },
            { status: 403 }
          );
        }
        if (!targetParentId || !allowedIds.has(targetParentId)) {
          return NextResponse.json(
            { message: 'Akun induk tujuan harus berada di bawah hirarki Anda' },
            { status: 403 }
          );
        }
      }

      const movedCount = await moveAccountsToParent(
        body.moveIds,
        targetParentId
      );
      return NextResponse.json({
        success: true,
        movedCount,
        message: `${movedCount} akun berhasil dipindahkan`,
      });
    }

    const {
      id,
      username,
      name,
      email,
      role,
      accountType,
      parentId,
      phone,
      contacts,
      countryRegion,
      companyName,
      permissions,
      isVirtual,
      active,
      password,
    } = body;

    if (!id) {
      return NextResponse.json(
        { message: 'ID pengguna wajib diisi' },
        { status: 400 }
      );
    }

    let safeParentId = parentId;
    if (currentUserId && currentUserRole !== 'super_admin') {
      const caller = await getAccountById(currentUserId);
      const allowedIds = await getAccountSubtreeIds(currentUserId);

      if (!allowedIds.has(id)) {
        return NextResponse.json(
          { message: 'Anda tidak memiliki izin mengubah akun ini' },
          { status: 403 }
        );
      }

      if (id !== currentUserId && safeParentId !== undefined) {
        if (!safeParentId || !allowedIds.has(safeParentId)) {
          safeParentId = currentUserId;
        }
      } else if (id === currentUserId) {
        // Prevent user from changing their own parentId
        safeParentId = undefined;
      }

      if (accountType !== undefined) {
        const callerLevel = caller
          ? ACCOUNT_TYPE_LEVEL[caller.accountType] ?? 1
          : 2;
        if ((ACCOUNT_TYPE_LEVEL[accountType as AccountType] ?? 1) > callerLevel) {
          return NextResponse.json(
            { message: 'Tidak diizinkan mengubah tipe akun di atas level Anda' },
            { status: 403 }
          );
        }
      }

      if (role === 'super_admin') {
        return NextResponse.json(
          { message: 'Tidak diizinkan menetapkan role Super Admin' },
          { status: 403 }
        );
      }
    }

    const user = await updateAccountRecord(id, {
      username,
      name,
      email,
      role,
      accountType,
      parentId: safeParentId,
      phone,
      contacts,
      countryRegion,
      companyName,
      permissions: Array.isArray(permissions) ? permissions : undefined,
      isVirtual,
      active,
      password,
    });

    if (!user) {
      return NextResponse.json(
        { message: 'Pengguna tidak ditemukan' },
        { status: 404 }
      );
    }

    return NextResponse.json(user);
  } catch (error) {
    if (error instanceof Error && error.message === 'EMAIL_EXISTS') {
      return NextResponse.json(
        { message: 'Email sudah terdaftar' },
        { status: 409 }
      );
    }
    if (error instanceof Error && error.message.includes('Tidak dapat memindahkan')) {
      return NextResponse.json(
        { message: error.message },
        { status: 400 }
      );
    }
    console.error('Update user error:', error);
    return NextResponse.json(
      { message: 'Terjadi kesalahan pada server' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { currentUserId, currentUserRole } = getCallerContext(request);
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { message: 'ID pengguna wajib diisi' },
        { status: 400 }
      );
    }

    if (currentUserId && currentUserRole !== 'super_admin') {
      const allowedIds = await getAccountSubtreeIds(currentUserId);
      if (id === currentUserId || !allowedIds.has(id)) {
        return NextResponse.json(
          { message: 'Anda hanya dapat menghapus sub-akun di bawah akun Anda' },
          { status: 403 }
        );
      }
    }

    const deleted = await deleteAccountRecord(id);
    if (!deleted) {
      return NextResponse.json(
        { message: 'Pengguna tidak ditemukan' },
        { status: 404 }
      );
    }

    return NextResponse.json({ message: 'Pengguna berhasil dihapus' });
  } catch (error) {
    console.error('Delete user error:', error);
    return NextResponse.json(
      { message: 'Terjadi kesalahan pada server' },
      { status: 500 }
    );
  }
}
