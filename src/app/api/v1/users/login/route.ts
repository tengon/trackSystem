import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyPassword } from '@/lib/password';
import { ensureAccountSchema } from '@/lib/account-db';
import { getUserRoleByCode } from '@/lib/role-db';
import { signV1Token, stableNumericId, V1_CORS_HEADERS } from '@/lib/v1-jwt';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: V1_CORS_HEADERS });
}

async function parseLoginBody(
  request: NextRequest
): Promise<{ username: string; password: string }> {
  const contentType = request.headers.get('content-type') || '';

  if (contentType.includes('application/x-www-form-urlencoded')) {
    const raw = await request.text();
    const params = new URLSearchParams(raw);
    return {
      username: (params.get('username') || params.get('email') || '').trim(),
      password: params.get('password') || '',
    };
  }

  if (contentType.includes('multipart/form-data')) {
    const formData = await request.formData();
    return {
      username: String(formData.get('username') || formData.get('email') || '').trim(),
      password: String(formData.get('password') || ''),
    };
  }

  // Fallback: JSON or urlencoded text
  const text = await request.text();
  try {
    const json = JSON.parse(text);
    return {
      username: String(json.username || json.email || '').trim(),
      password: String(json.password || ''),
    };
  } catch {
    const params = new URLSearchParams(text);
    return {
      username: (params.get('username') || params.get('email') || '').trim(),
      password: params.get('password') || '',
    };
  }
}

function mapRoleLabel(role: string, accountType: string): { roleName: string; typeUser: string } {
  if (role === 'super_admin' || accountType === 'distributor') {
    return { roleName: 'Super Admin', typeUser: 'Distributor' };
  }
  if (role === 'admin' || accountType === 'enterprise_user') {
    return { roleName: 'Admin', typeUser: 'Enterprise User' };
  }
  return { roleName: 'Customer', typeUser: 'Customer' };
}

export async function POST(request: NextRequest) {
  try {
    const { username, password } = await parseLoginBody(request);

    if (!username || !password) {
      return NextResponse.json(
        {
          success: false,
          message: 'Username dan password wajib diisi',
          data: null,
          code: 400,
        },
        { status: 400, headers: V1_CORS_HEADERS }
      );
    }

    await ensureAccountSchema();

    const rows = await db.$queryRawUnsafe<
      Array<{
        id: string;
        username: string | null;
        name: string;
        email: string;
        password: string;
        role: string;
        accountType: string | null;
        parentId: string | null;
        phone: string | null;
        active: boolean;
      }>
    >(
      `SELECT "id", "username", "name", "email", "password", "role", "accountType", "parentId", "phone", "active"
       FROM "User"
       WHERE LOWER(COALESCE("username", '')) = LOWER($1) OR LOWER("email") = LOWER($1)
       LIMIT 1`,
      username
    );

    const user = rows[0];
    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: 'Username atau password salah',
          data: null,
          code: 401,
        },
        { status: 401, headers: V1_CORS_HEADERS }
      );
    }

    if (!user.active) {
      return NextResponse.json(
        {
          success: false,
          message: 'Akun Anda sedang dinonaktifkan',
          data: null,
          code: 403,
        },
        { status: 403, headers: V1_CORS_HEADERS }
      );
    }

    const isValid = verifyPassword(password, user.password);
    if (!isValid) {
      return NextResponse.json(
        {
          success: false,
          message: 'Username atau password salah',
          data: null,
          code: 401,
        },
        { status: 401, headers: V1_CORS_HEADERS }
      );
    }

    const resolvedUsername = user.username || user.email.split('@')[0] || user.name;
    const resolvedAccountType = user.accountType || 'end_user';
    const { roleName, typeUser } = mapRoleLabel(user.role, resolvedAccountType);

    // Fetch permissions from UserRole table if available
    let permissions: string[] = [];
    try {
      const roleRecord = await getUserRoleByCode(user.role);
      if (roleRecord) {
        permissions = roleRecord.permissions;
      }
    } catch {
      permissions = [];
    }

    const customerId = stableNumericId(user.id);
    const treecode = String(customerId).padStart(6, '0');

    const token = signV1Token({
      id: user.id,
      username: resolvedUsername,
      email: user.email,
      fullname: user.name,
      role: user.role,
      accountType: resolvedAccountType,
    });

    return NextResponse.json(
      {
        success: true,
        message: 'Permintaan anda berhasil dilakukan',
        data: {
          username: resolvedUsername,
          email: user.email || '',
          fullname: user.name,
          status: user.active ? 'Active' : 'Inactive',
          role_name: roleName,
          typeuser: typeUser,
          customerid: customerId,
          treecode,
          alamat: '',
          img_profile: '',
          permissions,
          token,
        },
        code: 200,
      },
      { status: 200, headers: V1_CORS_HEADERS }
    );
  } catch (error) {
    console.error('[API v1 login] Error:', error);
    return NextResponse.json(
      {
        success: false,
        message: 'Terjadi kesalahan pada server',
        data: null,
        code: 500,
      },
      { status: 500, headers: V1_CORS_HEADERS }
    );
  }
}
