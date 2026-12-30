import { test } from 'node:test'
import assert from 'node:assert/strict'
import { api } from '../src/api.js'
import { readGemini, buildGeminiRequest } from '../src/vision.js'
import { models } from '../public/models.js'

const env = { GEMINI_API_KEY: 'fake-gemini' }
const owner = { 'oai-authenticated-user-id': 'test' }
const jpeg = new Uint8Array([255, 216, 255, 224, 5, 12, 24, 255, 217])
const questions = [
  { number: '9', topic: 'A FIFO structure', question: 'Which data structure follows First In, First Out (FIFO)?', kind: 'choice', choice: 'B', answer: 'Queue', language: '', detail: 'First in first out.' },
  { number: '10', topic: 'Sum an array', question: 'Write a Python function total(a) that returns the sum of a list.', kind: 'code', choice: '', answer: 'def total(a):\n    return sum(a)', language: 'Python', detail: 'Linear time.' }
]
const text = JSON.stringify({ questions })
const link = 'https://example.org/wiki'
const gemini = {
  candidates: [{
    content: { parts: [{ thought: true, text: 'ignored' }, { text }] },
    groundingMetadata: { groundingChunks: [{ web: { uri: link } }, { web: { uri: 'http://insecure.example' } }, { web: { uri: 'javascript:bad()' } }] }
  }]
}
function req(query = '', headers = {}, body = jpeg, path = 'solve') {
  return new Request('https://app.example/api/' + path + '?' + query, {
    method: 'POST',
    headers: { ...owner, Origin: 'https://app.example', 'Content-Type': 'image/jpeg', 'X-SnapSolve': 'capture', ...headers },
    body
  })
}

test('returns ordered multi-question answers with https-only source links', () => {
  const r = readGemini(gemini)
  assert.deepEqual(r.questions, questions)
  assert.deepEqual(r.sources.map(s => s.url), [link])
})

test('strips accidental markdown fences and reports safety blocks clearly', () => {
  const fenced = { candidates: [{ content: { parts: [{ text: '```json\n' + text + '\n```' }] } }] }
  assert.deepEqual(readGemini(fenced).questions, questions)
  assert.throws(() => readGemini({ promptFeedback: { blockReason: 'SAFETY' } }), /safety/i)
  assert.throws(() => readGemini({ candidates: [{ finishReason: 'SAFETY' }] }), /safety/i)
  assert.throws(() => readGemini({ candidates: [{ finishReason: 'RECITATION' }] }), /quote/i)
  assert.throws(() => readGemini({ candidates: [{ finishReason: 'MAX_TOKENS' }] }), /closer photo/i)
})

test('settings return only Gemini status, and hosted API requires a user', async () => {
  const config = 'https://app.example/api/config'
  assert.equal((await api(new Request(config), env)).status, 401)
  const r = await api(new Request(config, { headers: owner }), env)
  assert.deepEqual(await r.json(), { gemini: true })
  assert.equal(r.headers.get('cache-control'), 'private, no-store')
})

test('all selectable Gemini models forward only the Gemini credential and image', async () => {
  for (const model of Object.keys(models)) {
    const result = await api(req('model=' + model + '&search=auto'), env, false, async (url, params) => {
      const request = JSON.parse(params.body)
      assert.match(url, /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\//)
      assert.equal(url.endsWith('/' + encodeURIComponent(model) + ':generateContent'), true)
      assert.equal(params.headers['x-goog-api-key'], 'fake-gemini')
      assert.ok(params.body.includes(Buffer.from(jpeg).toString('base64')))
      assert.ok(request.tools)
      return Response.json(gemini)
    })
    assert.equal(result.status, 200)
    assert.deepEqual((await result.json()).questions, questions)
  }
})

test('search options omit tools when off', () => {
  assert.equal(buildGeminiRequest('image', 'off').tools, undefined)
  assert.ok(buildGeminiRequest('image', 'auto').tools)
  assert.ok(buildGeminiRequest('image', 'always').tools)
})

test('bad image, wrong origin, missing key, non-gemini provider and unsupported models fail closed', async () => {
  let calls = 0
  const send = () => { calls++ }
  for (const [request, keys, status] of [
    [req(''), {}, 503],
    [req('', { Origin: 'https://other.example' }), env, 403],
    [req('', { 'X-SnapSolve': '' }), env, 403],
    [req('', {}, new Uint8Array([9, 4])), env, 400],
    [req('', { 'Content-Length': '5000000' }), env, 413],
    [req('provider=openai'), env, 400],
    [req('model=gpt-4.1'), env, 400],
    [req('model=__proto__'), env, 400],
    [req('model=gemini-2.5-pro'), env, 400]
  ]) assert.equal((await api(request, keys, false, send)).status, status)
  assert.equal(calls, 0)
})

test('temporary key validation never echoes the credential or provider error', async () => {
  const key = 'temporary-example'
  for (const status of [200, 401]) {
    const response = await api(req('', { 'X-Session-Key': key }, null, 'connect'), {}, false, async (url, params) => {
      assert.equal(params.headers['x-goog-api-key'], key)
      assert.ok(!url.includes(key))
      return Response.json({ error: key }, { status })
    })
    assert.equal(response.status, status === 200 ? 200 : 403)
    assert.ok(!(await response.text()).includes(key))
  }
})

test('default search mode is off for free-tier compatibility', async () => {
  const result = await api(req(''), env, false, async (_url, params) => {
    assert.equal(JSON.parse(params.body).tools, undefined)
    return Response.json(gemini)
  })
  assert.equal(result.status, 200)
})

test('429 limit 0 reports actionable web-search or model quota message', async () => {
  const withSearch = await api(req('search=auto'), env, false, async () =>
    Response.json({ error: { message: 'Quota exceeded, limit: 0 for grounding' } }, { status: 429 })
  )
  assert.equal(withSearch.status, 429)
  assert.match((await withSearch.json()).error, /Web search requires/i)

  const withoutSearch = await api(req('search=off'), env, false, async () =>
    Response.json({ error: { message: 'Quota exceeded, limit: 0 for model' } }, { status: 429 })
  )
  assert.equal(withoutSearch.status, 429)
  assert.match((await withoutSearch.json()).error, /free tier/i)
})

test('upstream failures become actionable messages without leaking provider data', async () => {
  for (const [status, payload, expected] of [
    [429, { error: { message: 'private' } }, 429],
    [200, { candidates: [] }, 422],
    [401, { error: { message: 'private' } }, 403],
    [400, { error: { message: 'private bad image' } }, 400],
    [400, { error: { message: 'tool googleSearch not supported with schema' } }, 400]
  ]) {
    const r = await api(req(), env, false, async () => Response.json(payload, { status }))
    assert.equal(r.status, expected)
    assert.doesNotMatch(await r.text(), /private|fake-gemini/)
  }
})
