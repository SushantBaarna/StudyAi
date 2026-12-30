import { PhotoQueue } from './queue.js'
import { sample, sampleResult } from './samples.js'
import { $, button, el, icon, toast, copyText, copyLine, jobView, marker } from './render.js'
import { ready, preferences, loadConfig, settings, dialog, keyFor, initTheme, toggleTheme } from './settings.js'
import { freezeFrame, sendPhoto } from './photo.js'

const answers = $('#answers')
const video = $('#video')
const panel = $('#panel')
let demo = true
let nextSample = 4
let stream = null
let side = 'environment'
let cameraAttempt = 0
let userActed = false
let isStarting = false
let expanded = false
let compact = false

initTheme()
try {
  compact = localStorage.getItem('snapsolve-compact') === 'true'
} catch {}
document.body.classList.toggle('compact', compact)
$('#density')?.setAttribute('aria-pressed', String(compact))

const queue = new PhotoQueue(async (input, options, signal) => {
  if (options.demo) {
    if (!input.initial) await new Promise(resolve=>setTimeout(resolve, input.number % 2 ? 650 : 1250))
    return sampleResult(input.number)
  }
  if (!ready()) throw new Error('Connect Gemini to solve this photo.')
  return sendPhoto(input, options, keyFor(), signal)
}, render)

function done() { return queue.items.filter(job=>job.state==='done') }
function unlinked() { return queue.items.filter(job=>job.state==='error' && job.error==='Connect Gemini to solve this photo.') }
function refreshKey(follow) {
  const key = $('#answerKey')
  const choices = []
  for (const job of done()) {
    job.result.questions.forEach((q, i, list) => {
      if (q.kind !== 'choice' || !q.choice) return
      const mark = marker(q,job.id,i,list.length)
      const link = button('','key-item',()=>{
        const target = $('#photo-'+job.id).querySelectorAll('.card')[i]
        try {
          target.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
        } catch {
          target.scrollIntoView({ block: 'nearest' })
        }
        target.querySelector('.qline').focus({preventScroll:true})
        target.classList.remove('flash-card')
        void target.offsetWidth
        target.classList.add('flash-card')
        setTimeout(() => target.classList.remove('flash-card'), 900)
      })
      link.append(el('span',null,mark),el('strong',null,q.choice))
      choices.push(link)
    })
  }
  key.hidden = choices.length < 3
  key.replaceChildren(...choices)
  if (follow) key.scrollLeft=key.scrollWidth
}
function render(item,action) {
  const atBottom = answers.scrollHeight - answers.scrollTop - answers.clientHeight < 64
  if (action==='clear') answers.replaceChildren()
  else if (action==='remove') $('#photo-'+item.id)?.remove()
  else {
    const previous = $('#photo-'+item.id)
    const view = jobView(item,job=>{
      if (unlinked().includes(job) || !ready()) return openSettings(true)
      queue.retry(job,preferences())
    },job=>queue.remove(job))
    if (previous) previous.replaceWith(view)
    else answers.append(view)
  }
  const count = done().reduce((total,j)=>total+j.result.questions.length,0)
  if (action !== 'working' && action !== 'add') refreshKey(atBottom)
  $('#empty').hidden = queue.items.length > 0
  $('#count').textContent = count
  $('#copyAll').disabled = count===0
  $('#clear').disabled = queue.items.length===0
  if (action==='finish' && item?.state==='done') $('#sr').textContent='Photo '+item.id+' answered. '+count+' answers ready.'
  if (atBottom || action==='add') answers.scrollTop=answers.scrollHeight
}

function stageSample() {
  const question=sample(nextSample)
  const paper=$('#example')
  const title=el('p')
  title.append(el('span',null,question.number+'.'),el('span',null,question.text))
  paper.replaceChildren(title)
  question.options?.forEach((choice,i)=>{
    const row=el('div','option')
    row.append(el('span',null,'ABCD'[i]+'.'),choice)
    paper.append(row)
  })
}
function captureLabel(label,hint) {
  $('#shutter').setAttribute('aria-label',label)
  $('#shutter').title=label
  $('#captureHint').textContent=hint
}
function showSamples() {
  stop()
  demo=true
  $('#finder').classList.add('demo')
  $('#mode span').textContent='Sample mode'
  $('#start').hidden=false
  $('#fallback').hidden=true
  $('.frame').hidden=false
  $('#flipCamera').hidden=true
  captureLabel('Scan sample question','Tap shutter to scan sample')
  queue.clear()
  nextSample=4
  stageSample()
  for(let number=1;number<=3;number++) queue.add({number,initial:true},{demo:true})
  requestAnimationFrame(()=>{answers.scrollTop=0})
}
function leaveDemo() {
  if (!demo) return
  demo=false
  queue.clear()
  $('#finder').classList.remove('demo')
  $('#start').hidden=true
  $('#mode span').textContent='Camera'
  captureLabel('Take a photo',ready() ? 'Auto-solve on' : 'Connect Gemini for answers')
}
function openSettings(connection=false) {
  userActed=true
  settings({demo, change:()=>{
    for(const job of unlinked()) queue.retry(job,preferences())
    if(demo) startCamera()
    else if(stream) captureLabel('Take a photo','Auto-solve on')
    else if(!isStarting) startCamera()
  },sampleMode:()=>{
    if (!queue.items.length) return showSamples()
    confirmClear(showSamples)
  },pending:()=>unlinked().length}, connection)
}
function confirmClear(action) {
  const body=dialog('Clear all answers?')
  body.append(el('p',null,'This removes the current photos and answers and cancels pending requests.'))
  const row=el('div','split')
  row.append(button('Cancel','secondary',()=>panel.close()),button('Clear All','primary danger',()=>{
    panel.close()
    action()
  }))
  body.append(row)
}
function stop() {
  cameraAttempt++
  isStarting=false
  stream?.getTracks().forEach(track=>track.stop())
  video.srcObject=null
  stream=null
  video.hidden=true
  $('#flash').hidden=true
  $('#flash').setAttribute('aria-pressed','false')
}
function fallback(message) {
  $('#mode span').textContent='Photo mode'
  $('#fallback').hidden=false
  $('.frame').hidden=true
  $('#fallback strong').textContent='Camera unavailable'
  $('#again').textContent='Try camera again'
  $('#fallback p').textContent=message
  $('#flipCamera').hidden=true
  captureLabel('Take or choose a photo','Tap to take a photo')
}
async function startCamera() {
  userActed=true
  leaveDemo()
  stop()
  const attempt=cameraAttempt
  isStarting=true
  $('#fallback').hidden=true
  $('.frame').hidden=false
  $('#flipCamera').hidden=false
  $('#mode span').textContent='Opening camera…'
  captureLabel('Take a photo','Allow camera access')
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Unsupported')
    const media=await navigator.mediaDevices.getUserMedia({
      audio:false,video:{facingMode:{ideal:side},width:{ideal:1920},height:{ideal:1440}}
    })
    if (attempt!==cameraAttempt) {media.getTracks().forEach(t=>t.stop()); return}
    stream=media
    video.srcObject=media
    video.hidden=false
    await video.play()
    if (attempt!==cameraAttempt) return
    const track=media.getVideoTracks()[0]
    const actual=track.getSettings?.().facingMode
    video.classList.toggle('front',actual==='user')
    if (actual && actual!==side) toast('Only one camera is available.')
    $('#mode span').textContent='Live camera'
    captureLabel('Take a photo',ready() ? 'Auto-solve on' : 'Connect Gemini for answers')
    $('#flash').hidden=!track.getCapabilities?.().torch
    track.onended=()=>{if(attempt===cameraAttempt){stop();fallback('Camera paused. Tap below to reconnect.')}}
  } catch (error) {
    if (attempt!==cameraAttempt) return
    stop()
    fallback(error.name==='NotAllowedError' ? 'Allow camera access in your browser, or choose a photo below.' : 'Use the shutter or choose photos from your library.')
  } finally {
    if(attempt===cameraAttempt) isStarting=false
  }
}
function effect() {
  const blink=$('.blink')
  blink.classList.remove('shot')
  void blink.offsetWidth
  blink.classList.add('shot')
  if (navigator.vibrate) navigator.vibrate(15)
}
function shutter() {
  userActed=true
  if (demo) {
    effect()
    queue.add({number:nextSample++},{demo:true})
    stageSample()
    return
  }
  if (!stream) return $('#nativeCamera').click()
  const jpeg=freezeFrame(video)
  if (!jpeg) return toast('The camera is starting up.')
  effect()
  queue.add({jpeg}, preferences())
  if(!ready()) queueMicrotask(()=>openSettings(true))
}
function importFiles(input) {
  const files=Array.from(input.files)
  input.value=''
  if (!files.length) return
  userActed=true
  if (demo) {
    leaveDemo()
    fallback('Keep choosing photos or start the live camera.')
    $('#fallback strong').textContent='Photo library'
    $('#again').textContent='Use Camera'
  }
  for (const file of files) queue.add({file},preferences())
  if (!ready()) queueMicrotask(()=>openSettings(true))
}
function toggleExpanded(force) {
  expanded=force ?? !expanded
  document.body.classList.toggle('expanded',expanded)
  $('#expand').replaceChildren(icon(expanded?'camera':'maximize'))
  $('#expand').setAttribute('aria-label',expanded?'Show camera':'Expand answers')
  $('#expand').title=expanded?'Show camera':'Reader view'
}
$('#connection').onclick=()=>openSettings(true)
$('#themeToggle').onclick=()=>toggleTheme()
$('#settings').onclick=()=>openSettings(false)
$('#density').onclick=()=>{
  compact=!compact
  document.body.classList.toggle('compact',compact)
  $('#density').setAttribute('aria-pressed',String(compact))
  try { localStorage.setItem('snapsolve-compact', String(compact)) } catch {}
}
$('#expand').onclick=()=>toggleExpanded()
$('#handle').onclick=()=>toggleExpanded()
$('#start').onclick=()=>startCamera()
$('#again').onclick=()=>startCamera()
$('#shutter').onclick=shutter
$('#flipCamera').onclick=()=>{
  side=side==='environment' ? 'user' : 'environment'
  startCamera()
}
$('#flash').onclick=async()=>{
  const track=stream?.getVideoTracks()[0]
  if (!track) return
  const on=$('#flash').getAttribute('aria-pressed')!=='true'
  try {
    await track.applyConstraints({advanced:[{torch:on}]})
    $('#flash').setAttribute('aria-pressed', String(on))
  } catch {toast('Flashlight unavailable.')}
}
$('#gallery').onclick=()=>{userActed=true;$('#files').click()}
for (const input of [$('#files'),$('#nativeCamera')]) input.onchange=()=>importFiles(input)
$('#copyAll').onclick=()=>{
  const lines=done().flatMap(j=>j.result.questions.map((q,i)=>copyLine(q,marker(q,j.id,i,j.result.questions.length))))
  copyText(lines.join('\n\n'),lines.length+' answer'+(lines.length===1?'':'s')+' copied')
}
$('#clear').onclick=()=>confirmClear(()=>{
  userActed=true
  queue.clear()
  if (demo) {nextSample=1;stageSample()}
  toggleExpanded(false)
})
window.addEventListener('keydown',e=>{
  if (e.code==='Space' && !panel.open && !expanded && e.target===document.body) {e.preventDefault();if(!e.repeat) shutter()}
})
window.addEventListener('pagehide',()=>{if(stream || isStarting){stop();fallback('Tap to resume the camera.')}})
document.addEventListener('visibilitychange',()=>{
  if (document.visibilityState==='visible' && stream && video.paused) video.play().catch(()=>startCamera())
})
showSamples()
loadConfig().then(()=>{if(ready() && !userActed) startCamera()})
