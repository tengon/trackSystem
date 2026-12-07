import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyPassword } from '@/lib/password';
import { ensureAccountSchema } from '@/lib/account-db';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, password } = body;

    if (!email || !password) {
      return NextResponse.json(
        { success: false, message: 'Email / Akun dan kata sandi wajib diisi' },
        { status: 400 }
      );
    }

    await ensureAccountSchema();

    const identifier = String(email).trim();
    const rows = await db.$queryRawUnsafe<
      Array<{
        id: string;
        name: string;
        email: string;
        username: string | null;
        password: string;
        role: string;
        active: boolean;
      }>
    >(
      `SELECT "id", "name", "email", "username", "password", "role", "active"
       FROM "User"
       WHERE LOWER("email") = LOWER($1) OR LOWER(COALESCE("username", '')) = LOWER($1)
       LIMIT 1`,
      identifier
    );

    const user = rows[0];

    if (!user || !user.active) {
      return NextResponse.json(
        { success: false, message: 'Email / Akun atau kata sandi salah' },
        { status: 401 }
      );
    }

    const isValid = verifyPassword(password, user.password);

    if (!isValid) {
      return NextResponse.json(
        { success: false, message: 'Email / Akun atau kata sandi salah' },
        { status: 401 }
      );
    }

    return NextResponse.json({
      success: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json(
      { success: false, message: 'Terjadi kesalahan pada server' },
      { status: 500 }
    );
  }
}
