import { $, button, el, icon } from './render.js'
import { providers } from './models.js'

function read(name, fallback) {
  try { return localStorage.getItem(name) || fallback } catch { return fallback }
}
function save(name, value) {
  try { localStorage.setItem(name, value) } catch {}
}
const temporary = new Map()
let configured = {openai:false, gemini:false}
let selected = read('provider', 'openai')
if (!Object.hasOwn(providers, selected)) selected = 'openai'
export const keyFor = (provider) => temporary.get(provider)
export const ready = (provider = selected) => Boolean(configured[provider] || temporary.has(provider))
const defaultModel = name => {
  const id = read('model-'+name,'')
  return Object.hasOwn(providers[name].models,id) ? id : Object.keys(providers[name].models)[0]
}
export function preferences() {
  return { provider:selected, model:defaultModel(selected), search:read('search','auto') }
}
export function showConnection() {
  const connected = ready()
  $('#connection').classList.toggle('connected',connected)
  $('#connection').replaceChildren(icon('spark'), el('span',null, connected ? providers[selected].name : 'Connect AI'))
  $('#connection').title = connected ? providers[selected].models[defaultModel(selected)] : 'Connect your AI'
}
export async function loadConfig() {
  try {
    const response = await fetch('/api/config',{cache:'no-store',signal:AbortSignal.timeout(6500)})
    if (response.ok) {
      const data = await response.json()
      configured = {openai:data.openai===true, gemini:data.gemini===true}
      if (!ready() && Object.keys(providers).some(name=>ready(name))) selected = ready('openai') ? 'openai' : 'gemini'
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
panel.onclose = () => {if (!panel.open) body.replaceChildren()}
panel.onclick = e => {
  const b = panel.getBoundingClientRect()
  if (e.target === panel && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)) panel.close()
}
function field(tag,id,title,choices,value) {
  const label = el('label',null,title)
  label.htmlFor=id
  const input = el(tag)
  input.id=id
  if (choices) {
    for (const [id,name] of Object.entries(choices)) input.add(new Option(name,id))
    input.value=value
  }
  body.append(label,input)
  return input
}
export function settings({demo, change, sampleMode, pending}, connection = false) {
  const title = connection ? 'Connect AI' : 'Settings'
  let provider = selected
  let search = preferences().search
  const show = () => {
    dialog(title)
    const tabs = el('div','provider-switch')
    for (const [id,p] of Object.entries(providers)) {
      const tab = button(p.name,'',()=>{provider=id; show()})
      tab.setAttribute('aria-pressed',String(id === provider))
      tabs.append(tab)
    }
    body.append(tabs)
    const {name, models} = providers[provider]
    const model = field('select','model','Model',models,defaultModel(provider))
    const web = field('select','web','Web search',{auto:'Auto · when needed',always:'Ask to search every photo',off:'Off · fastest'},search)
    web.onchange = ()=>{search=web.value}
    let input
    if (!ready(provider)) {
      input = field('input','apiKey',name+' API key')
      input.type = 'password'
      input.autocomplete = 'off'
      input.placeholder = 'Paste a key for this tab'
      input.spellcheck = false
      input.maxLength = 512
      const help = el('p','small')
      const link = el('a',null,'Get a '+name+' key')
      link.target='_blank'
      link.rel='noopener noreferrer'
      link.href = provider === 'openai' ? 'https://platform.openai.com/api-keys' : 'https://aistudio.google.com/apikey'
      help.append(link, '. The app keeps it in memory until you reload or disconnect. Your private server forwards photos and the key to '+name+'. API charges may apply.')
      body.append(help)
    } else {
      const info=el('p','small')
      info.append(el('span','status',configured[provider] ? 'Server key configured. ' : 'Key set for this tab. '),'Each photo goes straight to '+name+'. Web search can add time and API costs.')
      body.append(info)
    }
    const warning = el('p','error small')
    warning.hidden=true
    body.append(warning)
    const saveChoices = () => {
      selected=provider
      save('provider',provider)
      save('model-'+provider,model.value)
      save('search',web.value)
      showConnection()
    }
    const n = pending()
    const submit = button(n ? 'Connect and solve '+n+(n===1?' photo':' photos') : !ready(provider) ? 'Connect '+name : (demo ? 'Use camera' : 'Save settings'),'primary',async()=>{
      if (input) {
        const key = input.value.trim()
        if (key.length < 12 || /[^\x21-\x7e]/.test(key)) {
          warning.textContent='Enter a valid '+name+' API key.'
          warning.hidden=false
          return input.focus()
        }
        submit.disabled=true
        submit.textContent='Connecting…'
        warning.hidden=true
        const current = provider
        const params = new URLSearchParams({provider,model:model.value})
        try {
          const res=await fetch('/api/connect?'+params,{
            method:'POST',headers:{'X-Session-Key':key,'X-SnapSolve':'capture'},
            mode:'same-origin',redirect:'error',signal:AbortSignal.timeout(18000)
          })
          if (!res.ok) throw new Error((await res.json()).error)
          if (!panel.open || !submit.isConnected || provider !== current) return
          temporary.set(provider,key)
          input.value=''
        } catch (e) {
          warning.textContent=e instanceof TypeError ? 'Connection failed. Check your internet and try again.' : e.message
          warning.hidden=false
          submit.textContent='Try again'
          submit.disabled=false
          return
        }
      }
      saveChoices()
      panel.close()
      change()
    })
    body.append(submit)
    if (input) input.onkeydown = e => {if(e.key==='Enter') submit.click()}
    if (temporary.has(provider)) body.append(button('Disconnect '+name,'secondary',()=>{
      temporary.delete(provider)
      showConnection()
      show()
    }))
    if (!demo) body.append(button('Try sample mode','secondary',()=>{panel.close();sampleMode()}))
    if (demo && !connection && !ready(provider)) body.append(button('Save preferences','secondary',()=>{saveChoices();panel.close()}))
  }
  show()
}
