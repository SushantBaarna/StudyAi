import { $, button, el, icon } from './render.js'
import { defaultModel, models } from './models.js'

function read(name, fallback) {
  try { return localStorage.getItem(name) || fallback } catch { return fallback }
}
function save(name, value) {
  try { localStorage.setItem(name, value) } catch {}
}
function remove(name) {
  try { localStorage.removeItem(name) } catch {}
}
const KEY_STORAGE = 'gemini-api-key'
const THEME_STORAGE = 'snapsolve-theme'
let temporary = read(KEY_STORAGE, '')
let configured = false
export const keyFor = () => temporary || undefined
export const ready = () => Boolean(configured || temporary)

const themeChoice = () => {
  const saved = read(THEME_STORAGE, 'light')
  return ['light', 'dark', 'system'].includes(saved) ? saved : 'light'
}
function resolveTheme(choice) {
  if (choice === 'system') return window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ? 'dark' : 'light'
  return choice === 'dark' ? 'dark' : 'light'
}
export function applyTheme(choice = themeChoice()) {
  const active = resolveTheme(choice)
  document.documentElement.dataset.theme = active
  $('#themeColor')?.setAttribute('content', active === 'dark' ? '#000000' : '#f5f5f7')
  const toggle = $('#themeToggle')
  if (toggle) {
    const label = active === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
    toggle.replaceChildren(icon(active === 'dark' ? 'sun' : 'moon'))
    toggle.setAttribute('aria-label', label)
    toggle.title = label
  }
}
export function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
  save(THEME_STORAGE, next)
  applyTheme(next)
}
export function initTheme() {
  applyTheme()
  window.matchMedia?.('(prefers-color-scheme: dark)')?.addEventListener?.('change', () => {
    if (themeChoice() === 'system') applyTheme('system')
  })
}

const currentModel = () => {
  const id = read('model-gemini', '')
  return Object.hasOwn(models, id) ? id : defaultModel
}
export function preferences() {
  return { provider: 'gemini', model: currentModel(), search: read('search', 'off') }
}
export function showConnection() {
  const connected = ready()
  $('#connection').classList.toggle('connected', connected)
  $('#connection').replaceChildren(icon('spark'), el('span', null, connected ? 'Gemini' : 'Connect Gemini'))
  $('#connection').title = connected ? models[currentModel()] : 'Connect your Gemini API key'
}
export async function loadConfig() {
  try {
    const response = await fetch('/api/config', { cache: 'no-store', signal: AbortSignal.timeout(6500) })
    if (response.ok) {
      const data = await response.json()
      configured = data.gemini === true
    }
  } catch {}
  showConnection()
}
const panel = $('#panel')
const body = $('#dialogBody')
export function dialog(title) {
  $('#dialogTitle').textContent = title
  body.replaceChildren()
  if (!panel.open) panel.showModal()
  return body
}
$('#dismiss').onclick = () => panel.close()
panel.onclose = () => { if (!panel.open) body.replaceChildren() }
panel.onclick = e => {
  const b = panel.getBoundingClientRect()
  if (e.target === panel && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)) panel.close()
}
function field(tag, id, title, choices, value) {
  const label = el('label', null, title)
  label.htmlFor = id
  const input = el(tag)
  input.id = id
  if (choices) {
    for (const [id, name] of Object.entries(choices)) input.add(new Option(name, id))
    input.value = value
  }
  body.append(label, input)
  return input
}
export function settings({ demo, change, sampleMode, pending }, connection = false) {
  const title = connection ? 'Connect Gemini' : 'Settings'
  let search = preferences().search
  const show = () => {
    dialog(title)
    let appearance
    if (!connection) {
      appearance = field('select', 'appearance', 'Appearance', {
        light: 'Light · Apple Paper',
        dark: 'Dark · Midnight',
        system: 'System · Automatic'
      }, themeChoice())
      appearance.onchange = () => {
        save(THEME_STORAGE, appearance.value)
        applyTheme(appearance.value)
      }
    }
    const model = field('select', 'model', 'Gemini model', models, currentModel())
    const web = field('select', 'web', 'Web search', {
      off: 'Off · fastest (free tier OK)',
      auto: 'Auto · when needed (billed key)',
      always: 'Ask to search every photo (billed key)'
    }, search)
    web.onchange = () => { search = web.value }
    let input
    if (!ready()) {
      input = field('input', 'apiKey', 'Gemini API key')
      input.type = 'password'
      input.autocomplete = 'off'
      input.placeholder = 'Paste your Gemini API key'
      input.spellcheck = false
      input.maxLength = 512
      const help = el('p', 'small')
      const link = el('a', null, 'Get a Gemini key')
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.href = 'https://aistudio.google.com/apikey'
      help.append(link, ' in Google AI Studio. Saved in this browser on your device until you disconnect. Photos and your key are forwarded only to Google Gemini. API charges may apply.')
      body.append(help)
    } else {
      const info = el('p', 'small')
      info.append(el('span', 'status', configured ? 'Server key configured. ' : 'Key saved on this device. '), 'Each photo goes to Gemini. Web search can add time and API costs.')
      body.append(info)
    }
    const warning = el('p', 'error small')
    warning.hidden = true
    body.append(warning)
    const saveChoices = () => {
      if (appearance) {
        save(THEME_STORAGE, appearance.value)
        applyTheme(appearance.value)
      }
      save('model-gemini', model.value)
      save('search', web.value)
      showConnection()
    }
    const n = pending()
    const submit = button(n ? 'Connect and solve ' + n + (n === 1 ? ' photo' : ' photos') : !ready() ? 'Connect Gemini' : (demo ? 'Use Camera' : 'Done'), 'primary', async () => {
      if (input) {
        const key = input.value.trim()
        if (key.length < 12 || /[^\x21-\x7e]/.test(key)) {
          warning.textContent = 'Enter a valid Gemini API key.'
          warning.hidden = false
          return input.focus()
        }
        submit.disabled = true
        submit.textContent = 'Connecting…'
        warning.hidden = true
        const params = new URLSearchParams({ model: model.value })
        try {
          const res = await fetch('/api/connect?' + params, {
            method: 'POST', headers: { 'X-Session-Key': key, 'X-SnapSolve': 'capture' },
            mode: 'same-origin', redirect: 'error', signal: AbortSignal.timeout(18000)
          })
          if (!res.ok) throw new Error((await res.json()).error)
          if (!panel.open || !submit.isConnected) return
          temporary = key
          save(KEY_STORAGE, key)
          input.value = ''
        } catch (e) {
          warning.textContent = e instanceof TypeError ? 'Connection failed. Check your internet and try again.' : e.message
          warning.hidden = false
          submit.textContent = 'Try again'
          submit.disabled = false
          return
        }
      }
      saveChoices()
      panel.close()
      change()
    })
    body.append(submit)
    if (input) input.onkeydown = e => { if (e.key === 'Enter') submit.click() }
    if (temporary) body.append(button('Disconnect Gemini', 'secondary', () => {
      temporary = ''
      remove(KEY_STORAGE)
      showConnection()
      show()
    }))
    if (!demo) body.append(button('Try sample mode', 'secondary', () => { panel.close(); sampleMode() }))
    if (demo && !connection && !ready()) body.append(button('Save preferences', 'secondary', () => { saveChoices(); panel.close() }))
  }
  show()
}
