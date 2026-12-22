import { providers } from '../public/models.js'
import { defaultModel, solvePhoto, SolveError } from './vision.js'

const MAX_SIZE = 4 * 1024 * 1024
function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } })
}

// Hosted deployments are owner-only. Also require the identity supplied by Sites.
// Only the local Node development wrapper opts out, and it binds to loopback by default.
export async function api(request, env, local = false, send = fetch) {
  const url = new URL(request.url)
  if (!local && !request.headers.get('oai-authenticated-user-id')) return json({error:'Sign in to your private app to continue.'}, 401)
  const secrets = { openai: env.OPENAI_API_KEY?.trim(), gemini: env.GEMINI_API_KEY?.trim() }
  if (url.pathname === '/api/config' && request.method === 'GET') {
    return json({ openai: Boolean(secrets.openai), gemini: Boolean(secrets.gemini) })
  }
  if (!['/api/solve','/api/connect'].includes(url.pathname) || request.method !== 'POST') return json({error:'Unknown request.'}, 404)
  if ((request.headers.get('Origin') && request.headers.get('Origin') !== url.origin && request.headers.get('Sec-Fetch-Site') !== 'same-origin')
      || request.headers.get('X-SnapSolve') !== 'capture') return json({error:'Open the app and try again.'}, 403)
  const provider = url.searchParams.get('provider') || 'openai'
  const model = url.searchParams.get('model') || (provider === 'openai' ? defaultModel : 'gemini-3.1-flash-lite')
  if (!Object.hasOwn(providers, provider) || !Object.hasOwn(providers[provider].models, model)) {
    return json({error:'Select a supported model.'}, 400)
  }
  // Optional owner-provided per-tab credentials are sent only over same-origin requests.
  const key = secrets[provider] || request.headers.get('X-Session-Key')?.trim()
  if (!key || key.length > 512) return json({error:'Connect ' + providers[provider].name + ' to solve photos.'}, 503)
  if (url.pathname === '/api/connect') {
    const google = provider === 'gemini'
    const endpoint = google ? 'https://generativelanguage.googleapis.com/v1beta/models/' : 'https://api.openai.com/v1/models/'
    try {
      const check = await send(endpoint + model, {
        headers: google ? {'x-goog-api-key':key} : {Authorization:'Bearer '+key},
        redirect: 'error', signal:AbortSignal.timeout(15000)
      })
      if (!check.ok) {
        if (check.status === 404) return json({error:'This model is unavailable on your account. Select another model.'},400)
        if (check.status === 429) return json({error:'Usage limit reached. Check your API credits and retry.'},429)
        return json({error:'Unable to verify access. Check your API key and model permissions.'},403)
      }
      return json({ connected:true })
    } catch { return json({error:'Provider unavailable. Check the connection and retry.'},502) }
  }
  const mode = url.searchParams.get('search') || 'auto'
  if (!['auto', 'always', 'off'].includes(mode) || request.headers.get('Content-Type') !== 'image/jpeg') {
    return json({error:'Expected a JPEG photo and a valid search setting.'}, 400)
  }
  const limit = () => json({error:'Photo too large. Take a closer shot.'}, 413)
  if (Number(request.headers.get('Content-Length')) > MAX_SIZE) return limit()
  const timer = new AbortController()
  const timeout = setTimeout(() => timer.abort(), 85000)
  const cancel = () => timer.abort()
  request.signal.addEventListener('abort', cancel, { once: true })
  try {
    const reader = request.body?.getReader()
    if (!reader) return json({error:'Photo missing.'}, 400)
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
    const result = await solvePhoto({bytes, key, provider, model, mode, signal:timer.signal, send})
    return json(result)
  } catch (error) {
    if (error instanceof SolveError) return json({error:error.message}, error.status)
    if (timer.signal.aborted) return json({error:'The request timed out. Please retry.'}, 504)
    return json({error:'Unable to reach ' + providers[provider].name + '. Please retry.'}, 502)
  } finally {
    clearTimeout(timeout)
    request.signal.removeEventListener('abort', cancel)
  }
}
