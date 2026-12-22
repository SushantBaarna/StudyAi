import { api } from './api.js'

const mime = {
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2',
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.txt':'text/plain; charset=utf-8'
}
export async function handle(request, env, asset, local=false) {
  const url=new URL(request.url)
  if (url.pathname.startsWith('/api/')) return api(request,env,local)
  const path=url.pathname==='/' ? '/index.html' : url.pathname
  if (!/^\/[\w-]+\.[\w]+$/.test(path) || !['HEAD','GET'].includes(request.method)) return new Response('Not found',{status:404})
  const type=mime[path.slice(path.lastIndexOf('.'))]
  const bytes=type ? await asset(path.slice(1)) : null
  if (!bytes) return new Response('Not found',{status:404})
  return new Response(request.method==='HEAD'?null:bytes,{headers:{
    'Content-Type':type, 'Cache-Control':/\.(webp|png|woff2)$/.test(path) ? 'private, max-age=86400' : 'private, no-cache',
    'Content-Security-Policy':"default-src 'self'; connect-src 'self'; script-src 'self'; img-src 'self' data: blob: https://www.gstatic.com; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'self'; object-src 'none'",
    'Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(self), microphone=(), geolocation=()', 'X-Content-Type-Options':'nosniff'
  }})
}
