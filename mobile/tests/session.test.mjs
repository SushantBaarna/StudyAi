import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as tick } from 'node:timers/promises'
import { createSession, choices, copyAnswers, history, lines, defaultModel, validateGeminiKey } from '../src/session.ts'

const first = choices({ search: 'auto' })
const second = choices({ model: 'gemini-3.8-flash', search: 'off' })
const photo = i => ({ uri: 'file:///camera/private-' + i + '.jpeg', width: 1800, height: 2400 })
const q = (label = 'B') => ({ number: '', kind: 'choice', topic: 'Binary search', question: 'What is the time complexity of binary search?', choice: label, answer: 'O(log n)', detail: 'Halve the remaining range.', language: '' })
const coding = { ...q(''), number: 'Question 9b.', kind: 'code', topic: 'Double an integer', question: 'Write a Python function double(x) that returns 2 * x.', answer: 'def double(x):\n    return x * 2', language: 'Python' }
function gemini(questions = [q('D')], suggestions = undefined) {
  return Response.json({
    candidates: [{
      content: { parts: [{ text: JSON.stringify({ questions }) }] },
      ...(suggestions ? { groundingMetadata: { searchEntryPoint: { renderedContent: suggestions } } } : {})
    }]
  })
}
function setup(existing = [], overrides = {}) {
  const s = { rows: existing, saved: existing, requests: [], released: [] }
  s.session = createSession({
    encode: async p => 'compressed-' + p.uri.slice(-6),
    key: async () => 'key-for-gemini',
    update: rows => { s.rows = rows },
    discard: p => s.released.push(p.uri),
    store: saved => { s.saved = saved },
    send: async (url, params) => new Promise(resolve => s.requests.push({ url, params, resolve })),
    ...overrides
  }, existing)
  return s
}

test('the shutter queues a six-photo burst with four concurrent requests and stable labels', async () => {
  const s = setup()
  for (let i = 1; i <= 6; i++) s.session.capture(photo(i), first)
  assert.equal(s.rows.length, 6)
  await tick()
  assert.equal(s.requests.length, 4)
  assert.equal(s.rows[4].state, 'waiting')
  for (const n of [4, 2, 3, 6, 5, 1]) {
    s.requests[n - 1].resolve(gemini([q('ABCDEF'[n - 1])]))
    await tick()
  }
  assert.deepEqual(s.rows.flatMap(lines).map(l => l.label + l.q.choice), ['Q1A', 'Q2B', 'Q3C', 'Q4D', 'Q5E', 'Q6F'])
  assert.equal(s.released.length, 6)
  assert.equal(s.saved.length, 6)
  assert.doesNotMatch(JSON.stringify(s.saved), /compressed-|private-|key-for-|file:|jpeg/)
})

test('captures respect per-photo model and search settings and strip suggestions from saved history', async () => {
  const s = setup()
  s.session.capture(photo(1), first)
  s.session.capture(photo(2), second)
  await tick()
  const [a, b] = s.requests
  assert.match(a.url, new RegExp('/' + defaultModel + ':generateContent$'))
  assert.equal(a.params.headers['x-goog-api-key'], 'key-for-gemini')
  assert.ok(JSON.parse(a.params.body).tools)
  assert.match(b.url, /\/gemini-3\.8-flash:generateContent$/)
  assert.equal(JSON.parse(b.params.body).tools, undefined)
  assert.ok(!JSON.stringify(s.rows).includes('key-for-'))
  b.resolve(gemini([q('D')], '<div>temporary suggestions</div>'))
  a.resolve(gemini([q(), coding]))
  await tick()
  assert.equal(s.rows[1].result.suggestions, '<div>temporary suggestions</div>')
  assert.doesNotMatch(JSON.stringify(s.saved), /temporary suggestions/)
  assert.match(copyAnswers(s.rows), /Q1\.1 · What is the time complexity of binary search\? — B\. O\(log n\)/)
  assert.match(copyAnswers(s.rows), /Q9b · Write a Python function double\(x\) that returns 2 \* x\.\ndef double\(x\):\n    return x \* 2/)
  const restored = setup(s.saved)
  restored.session.capture(photo(3), first)
  assert.equal(restored.rows[2].id, 3)
  await tick()
  restored.requests[0].resolve(gemini()); await tick()
})

test('retry after an API failure keeps only the failed file and reuses its row', async () => {
  const s = setup()
  s.session.capture(photo(1), first)
  await tick()
  s.requests[0].resolve(Response.json({ error: { message: 'sensitive detail' } }, { status: 429 }))
  await tick()
  assert.equal(s.rows[0].state, 'error')
  assert.doesNotMatch(s.rows[0].error, /sensitive/)
  assert.equal(s.released.length, 0)
  s.session.retry(1, second); await tick()
  s.requests[1].resolve(gemini()); await tick()
  assert.equal(s.rows.length, 1)
  assert.equal(s.rows[0].state, 'done')
  assert.equal(s.released.length, 1)
})

test('clear releases queued photos, cancels pending work, and ignores late answers', async () => {
  const s = setup()
  for (let i = 1; i <= 7; i++) s.session.capture(photo(i), first)
  await tick()
  s.session.clear()
  assert.ok(s.requests.every(r => r.params.signal.aborted))
  s.requests.forEach(r => r.resolve(gemini()))
  await tick()
  assert.deepEqual(s.rows, [])
  assert.deepEqual(s.saved, [])
  assert.equal(s.released.length, 7)
})

test('missing Keychain entry prevents upload, remove discards the failed photo', async () => {
  const s = setup([], { key: async () => null })
  s.session.capture(photo(1), first); await tick()
  assert.equal(s.requests.length, 0)
  assert.equal(s.rows[0].state, 'error')
  s.session.remove(1)
  assert.equal(s.rows.length, 0)
  assert.equal(s.released.length, 1)
})

test('preferences use only supported Gemini models and both memory and saved history cap at 100 completed photos', async () => {
  assert.equal(choices({ model: 'gpt-4.1' }).model, defaultModel)
  assert.deepEqual(choices({ search: 'other' }), choices({ search: 'off' }))
  const rows = Array.from({ length: 130 }, (_, id) => ({ id, state: 'done', options: first, result: { questions: [q()], sources: [] } }))
  assert.equal(history(rows).length, 100)
  assert.equal(history(rows)[0].id, 30)

  const seeded = rows.slice(0, 100)
  const s = setup(seeded)
  s.session.capture(photo(1), first)
  await tick()
  s.requests[0].resolve(gemini())
  await tick()
  assert.equal(s.rows.length, 100)
  assert.equal(s.rows[0].id, 1)
  assert.equal(s.rows[99].id, 100)
})

test('validateGeminiKey checks the selected model with the header key', async () => {
  const ok = await validateGeminiKey({
    key: 'test-key', model: 'gemini-3.8-flash',
    send: async (url, params) => {
      assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash')
      assert.equal(params.headers['x-goog-api-key'], 'test-key')
      return Response.json({ name: 'models/gemini-3.8-flash' })
    }
  })
  assert.deepEqual(ok, { connected: true })
  await assert.rejects(() => validateGeminiKey({
    key: 'bad-key', model: 'gemini-4-carbon',
    send: async () => Response.json({}, { status: 404 })
  }), /unavailable/i)
})
