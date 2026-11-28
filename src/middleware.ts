import { NextRequest, NextResponse } from 'next/server'
import { jwtVerify } from 'jose'

const secret = new TextEncoder().encode(
  process.env.JWT_SECRET ?? 'fallback-secret-change-in-production'
)

const PROTECTED_ROUTES = ['/dashboard', '/api/drops', '/api/orders', '/api/users']
const AUTH_ROUTES = ['/signin', '/signup']

// Wind-down: the public, buyer-facing site is replaced with a "Coming soon" page. Everything needed
// to run the shutdown stays reachable — the dashboard, all APIs, auth, static assets, and the
// coming-soon page itself. To bring the whole site back, delete PUBLIC_TAKEOVER and the block below
// that uses it.
const PUBLIC_TAKEOVER = true
const ALWAYS_ALLOWED = ['/coming-soon', '/dashboard', '/api', '/signin', '/signup']

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  if (PUBLIC_TAKEOVER) {
    // Let through: wind-down routes above, Next internals, and any static asset (a file with an
    // extension, e.g. /favicon.svg). Everything else — the public buyer-facing site — is replaced.
    const isAllowed =
      pathname.startsWith('/_next') ||
      pathname.includes('.') ||
      ALWAYS_ALLOWED.some(r => pathname === r || pathname.startsWith(r + '/'))
    if (!isAllowed) {
      return NextResponse.rewrite(new URL('/coming-soon', req.url))
    }
  }

  const isProtected = PROTECTED_ROUTES.some(r => pathname.startsWith(r))
  const isAuthRoute = AUTH_ROUTES.some(r => pathname.startsWith(r))

  const token = req.cookies.get('ys_session')?.value

  let isAuthenticated = false
  if (token) {
    try {
      await jwtVerify(token, secret)
      isAuthenticated = true
    } catch {}
  }

  if (isProtected && !isAuthenticated) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
    }
    return NextResponse.redirect(new URL('/signin', req.url))
  }

  if (isAuthRoute && isAuthenticated) {
    return NextResponse.redirect(new URL('/dashboard', req.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|public).*)'],
}
