import { NextResponse } from 'next/server';

export async function GET() {
  const gatewayUrl = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://127.0.0.1:3002';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 800);

  try {
    const res = await fetch(gatewayUrl, {
      method: 'GET',
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timeout);
    if (res.ok) {
      return NextResponse.json({ online: true, url: gatewayUrl });
    }
    return NextResponse.json({ online: false, url: gatewayUrl });
  } catch {
    clearTimeout(timeout);
    return NextResponse.json({ online: false, url: gatewayUrl });
  }
}
