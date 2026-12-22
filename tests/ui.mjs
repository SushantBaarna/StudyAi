import { JSDOM } from 'jsdom'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { setTimeout as pause } from 'node:timers/promises'
// Detached DOM test with in-memory video, clipboard and provider doubles.
const address = 'https://snapsolve.example'
const { window } = new JSDOM(await readFile('public/index.html', 'utf8'), { url: address, pretendToBeVisual: true })
for (const n of ['document', 'Image', 'navigator', 'localStorage', 'Option', 'requestAnimationFrame', 'window']) Object.defineProperty(globalThis, n, { value: window[n], configurable: true })
const $ = s => document.querySelector(s)
const all = s => Array.from(document.querySelectorAll(s))
const click = s => $(s).click()
window.HTMLDialogElement.prototype.showModal = function () { this.open = true }
window.HTMLDialogElement.prototype.close = function () { this.open = false; setTimeout(() => this.onclose?.(), 0) }
let copied, apiCalls = []
Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { copied = t } } })
Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => ({ getVideoTracks: () => [{}], getTracks: () => [] }) } })
window.HTMLCanvasElement.prototype.getContext = () => ({ drawImage() {}, fillRect() {} })
window.HTMLCanvasElement.prototype.toBlob = cb => cb(new Blob(['abc']))
Object.defineProperties($('#video'), { videoWidth: { value: 1600 }, videoHeight: { value: 1200 }, readyState: { value: 4 }, play: { value: async () => true } })
globalThis.fetch = async (url, config) => {
  if (url === '/api/config') return Response.json({ gemini: false })
  if (url.startsWith('/api/connect')) return Response.json({ connected: true })
  if (url.startsWith('/api/solve')) {
    const id = apiCalls.push({ url, config })
    await pause(id === 1 ? 200 : 25)
    return Response.json({ questions: [{ topic: 'Question ' + id, number: '' + id, answer: 'mock answer ' + id, kind: 'choice', choice: 'B', detail: 'mock explanation' }] })
  }
  throw Error('unknown request')
}
await import('../public/app.js')
await pause(20)
assert.equal($('#count').textContent, '3')
assert.equal(all('.card').length, 3)
assert.equal($('#flipCamera').hidden, true)
assert.ok($('code').textContent.includes('return'))
click('.qline')
assert.equal($('.extra').hidden, false)
click('#shutter')
click('#shutter')
click('#shutter')
assert.equal(all('.pending').length, 3)
await pause(830)
assert.equal(all('.pending').length, 2)
await pause(520)
assert.deepEqual(all('.marker').map(n => n.textContent), ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6'])
assert.equal($('#answerKey').hidden, false)
click('#copyAll')
assert.ok(copied.includes('Q6') && copied.includes('Q1') && copied.includes('Q3'))
click('#expand')
assert.ok(document.body.classList.contains('expanded'))
click('#expand')
click('#connection')
assert.equal($('#panel').open, true)
assert.match($('#model').value, /^gemini-/)
$('#apiKey').value = 'fake-key-for-test'
click('dialog .primary')
await pause(30)
assert.equal($('#panel').open, false)
assert.equal($('#count').textContent, '0')
assert.equal($('#mode span').textContent, 'Live camera')
assert.ok(!JSON.stringify(localStorage).includes('fake-key-for-test'))
click('#shutter')
click('#shutter')
click('#shutter')
await pause(70)
assert.equal($('#count').textContent, '2')
assert.equal(apiCalls.length, 3)
for (const call of apiCalls) { assert.match(call.url, /provider=gemini/); assert.equal(call.config.headers['X-Session-Key'], 'fake-key-for-test') }
await pause(180)
assert.equal($('#count').textContent, '3')
assert.deepEqual(all('.solution').map(n => n.textContent), ['Bmock answer 1', 'Bmock answer 2', 'Bmock answer 3'])
click('#clear')
click('.danger')
assert.equal($('#count').textContent, '0')
assert.equal($('#empty').hidden, false)
console.log('DOM tests passed for sample, rapid captures, compact key, code, copy all, expand, connect Gemini, live video mock and clear.')
