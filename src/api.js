import { defaultModel, models } from '../public/models.js'
import { solvePhoto, validateGeminiKey, SolveError } from './vision.js'

const MAX_SIZE = 4 * 1024 * 1024
function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } })
}

// Hosted deployments are owner-only. Also require the identity supplied by Sites.
// Only the local Node development wrapper opts out, and it binds to loopback by default.
export async function api(request, env, local = false, send = fetch) {
  const url = new URL(request.url)
  if (!local && !request.headers.get('oai-authenticated-user-id')) return json({ error: 'Sign in to your private app to continue.' }, 401)
  const secret = env.GEMINI_API_KEY?.trim()
  if (url.pathname === '/api/config' && request.method === 'GET') {
    return json({ gemini: Boolean(secret) })
  }
  if (!['/api/solve', '/api/connect'].includes(url.pathname) || request.method !== 'POST') return json({ error: 'Unknown request.' }, 404)
  if ((request.headers.get('Origin') && request.headers.get('Origin') !== url.origin && request.headers.get('Sec-Fetch-Site') !== 'same-origin')
      || request.headers.get('X-SnapSolve') !== 'capture') return json({ error: 'Open the app and try again.' }, 403)
  const provider = url.searchParams.get('provider') || 'gemini'
  const model = url.searchParams.get('model') || defaultModel
  if (provider !== 'gemini' || !Object.hasOwn(models, model)) {
    return json({ error: 'Select a supported Gemini model.' }, 400)
  }
  // Optional owner-provided per-tab credentials are sent only over same-origin requests.
  const key = secret || request.headers.get('X-Session-Key')?.trim()
  if (!key || key.length > 512) return json({ error: 'Connect Gemini to solve photos.' }, 503)
  if (url.pathname === '/api/connect') {
    try {
      return json(await validateGeminiKey({ key, model, send }))
    } catch (error) {
      if (error instanceof SolveError) return json({ error: error.message }, error.status)
      return json({ error: 'Gemini unavailable. Check the connection and retry.' }, 502)
    }
  }
  const mode = url.searchParams.get('search') || 'off'
  if (!['auto', 'always', 'off'].includes(mode) || request.headers.get('Content-Type') !== 'image/jpeg') {
    return json({ error: 'Expected a JPEG photo and a valid search setting.' }, 400)
  }
  const limit = () => json({ error: 'Photo too large. Take a closer shot.' }, 413)
  if (Number(request.headers.get('Content-Length')) > MAX_SIZE) return limit()
  const timer = new AbortController()
  const timeout = setTimeout(() => timer.abort(), 85000)
  const cancel = () => timer.abort()
  request.signal.addEventListener('abort', cancel, { once: true })
  try {
    const reader = request.body?.getReader()
    if (!reader) return json({ error: 'Photo missing.' }, 400)
    const chunks = []
    let length = 0
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      length += value.length
      if (length > MAX_SIZE) { await reader.cancel(); return limit() }
      chunks.push(value)
    }
    const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer())
    const result = await solvePhoto({ bytes, key, model, mode, signal: timer.signal, send })
    return json(result)
  } catch (error) {
    if (error instanceof SolveError) return json({ error: error.message }, error.status)
    if (timer.signal.aborted) return json({ error: 'The request timed out. Please retry.' }, 504)
    return json({ error: 'Unable to reach Gemini. Please retry.' }, 502)
  } finally {
    clearTimeout(timeout)
    request.signal.removeEventListener('abort', cancel)
  }
}
