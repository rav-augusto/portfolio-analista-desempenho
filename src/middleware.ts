import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  // Rotas protegidas (admin e portal)
  const protectedPaths = [
    '/admin',
    '/dashboard',
    '/clubes',
    '/jogos',
    '/analises',
    // Precisa de entrada propria: '/analise-video'.startsWith('/analises')
    // e' false, entao a rota ficaria sem redirect de servidor.
    '/analise-video',
    '/atletas',
    '/avaliacoes',
    '/avaliacao-fisica',
    '/avaliacao-rapida',
    '/usuarios',
    '/portal',
    '/comparar-atletas',
    '/guia-avaliacao',
    '/escalacoes',
    '/comissao-tecnica',
    '/anotacoes',
    '/prancheta'
  ]
  const isProtectedPath = protectedPaths.some(path =>
    request.nextUrl.pathname.startsWith(path)
  )

  // Redirecionar para login se não autenticado
  if (isProtectedPath && !user) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  // Redirecionar para dashboard se já logado e tentando acessar login
  if (request.nextUrl.pathname === '/login' && user) {
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard'
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/dashboard/:path*',
    '/clubes/:path*',
    '/jogos/:path*',
    '/analises/:path*',
    '/analise-video/:path*',
    '/atletas/:path*',
    '/avaliacoes/:path*',
    '/avaliacao-fisica/:path*',
    '/avaliacao-rapida/:path*',
    '/usuarios/:path*',
    '/portal/:path*',
    '/comparar-atletas/:path*',
    '/guia-avaliacao/:path*',
    '/escalacoes/:path*',
    '/comissao-tecnica/:path*',
    '/anotacoes/:path*',
    '/prancheta/:path*',
    '/login',
  ],
}
