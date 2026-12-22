import { models } from './models.js'
export const $ = s => document.querySelector(s)
export function el(tag, cls, text) {
  const node = document.createElement(tag)
  if (cls) node.className = cls
  if (text !== undefined) node.textContent = text
  return node
}
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
  const use = document.createElementNS(svg.namespaceURI,'use')
  svg.setAttribute('class','icon')
  svg.setAttribute('aria-hidden','true')
  use.setAttribute('href','#'+name)
  svg.append(use)
  return svg
}
export function button(label, cls, action, glyph, iconOnly = false) {
  const b = el('button', cls)
  b.type = 'button'
  if (glyph) b.append(icon(glyph))
  if (iconOnly) {
    b.title = label
    b.setAttribute('aria-label', label)
  } else b.append(label)
  b.onclick = action
  return b
}
let hideToast
export function toast(message) {
  const box = $('#toast')
  box.textContent = message
  box.classList.add('show')
  clearTimeout(hideToast)
  hideToast = setTimeout(() => box.classList.remove('show'), 2600)
}
export async function copyText(text, message = 'Copied') {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const temp = el('textarea','sr')
    temp.value = text
    document.body.append(temp)
    temp.focus()
    temp.select()
    const copied = document.execCommand('copy')
    temp.remove()
    if (!copied) return toast('Allow clipboard access to copy.')
  }
  toast(message)
}
function formatCode(code, language = '') {
  const node = el('code')
  const lang = language.toLowerCase()
  const usesHash = /\b(python|py|ruby|rb|bash|sh|shell|zsh|yaml|yml|r|perl|toml|makefile)\b/.test(lang)
  const usesSql = /\bsql\b/.test(lang)
  const commentPattern = usesSql ? '--.*' : usesHash ? '#.*' : '\\/\\/.*|\\/\\*[\\s\\S]*?\\*\\/'
  // Highlight tokens as text nodes. No provider text is injected into HTML.
  const keywords = 'class|if|else|def|elif|return|from|let|const|var|yield|int|void|bool|function|for|while|try|catch|except|finally|async|await|break|continue|pass|raise|throw|switch|case|default|struct|enum|export|in|of|import|not|or|and|is|self|this|super|True|False|None|true|false|null|undefined|public|private|static|new|fn|pub|mut|SELECT|FROM|WHERE|JOIN|GROUP|ORDER|BY|DISTINCT|INSERT|UPDATE|DELETE'
  const tokens = new RegExp(
    '("(?:[^"\\\\]|\\\\.)*"|\'(?:[^\'\\\\]|\\\\.)*\'|' + commentPattern +
    '|\\b(?:' + keywords + ')\\b' +
    '|\\b(?:0x[0-9a-fA-F]+|\\d+(?:\\.\\d+)?)\\b' +
    '|\\b\\w+(?=\\())', 'g'
  )
  const isComment = usesSql ? s => s.startsWith('--') : usesHash ? s => s.startsWith('#') : s => s.startsWith('//') || s.startsWith('/*')
  const pieces = code.split(tokens)
  for (const [i, str] of pieces.entries()) {
    if (!(i % 2)) { node.append(str); continue }
    const color = /^['"]/.test(str) ? 'str' : isComment(str) ? 'comment' :
      /^\d/.test(str) ? 'num' : pieces[i + 1]?.startsWith('(') ? 'fn' : 'kw'
    node.append(el('span', color, str))
  }
  const pre = el('pre')
  pre.append(node)
  return pre
}
function codeBox(question) {
  const box = el('div','codebox')
  const heading = el('div','codeheader')
  const label = el('span')
  label.append(icon('code'),question.language || 'Code')
  heading.append(label,button('Copy code','icon-button',()=>copyText(question.answer, 'Code copied'),'copy',true))
  box.append(heading,formatCode(question.answer, question.language))
  return box
}
export function marker(question, id, index, total) {
  const number = question.number.trim().replace(/^(?:question|q)\s*[#.]?\s*/i,'').replace(/[.:)]$/,'')
  return 'Q' + (number || id + (total > 1 ? '.' + (index+1) : ''))
}
export function copyLine(q, mark) {
  return [mark, ' · ', q.topic, q.kind === 'code' ? '\n' : ' — ',q.choice ? q.choice + '. ' : '', q.answer].join('')
}
function addSources(node,result) {
  const safe = (result.sources || []).filter(source => /^https:\/\//.test(source.url))
  if (!safe.length) return
  const links = el('details','sources')
  links.append(el('summary',null,'Web sources for this photo'))
  for (const source of safe) {
    const link = el('a','source',source.title)
    link.href = source.url
    link.target='_blank'
    link.rel='noopener noreferrer'
    links.append(link)
  }
  node.append(links)
}

function answerCard(q, job, index) {
  const mark = marker(q, job.id, index, job.result.questions.length)
  const card = el('article','card')
  const extra = el('div','extra')
  extra.hidden = true
  const top = button('','qline',()=>{
    extra.hidden = !extra.hidden
    top.setAttribute('aria-expanded', String(!extra.hidden))
  })
  top.setAttribute('aria-expanded','false')
  top.append(el('span','marker',mark),el('span',null,q.topic || 'Photo ' + job.id),icon('down'))
  card.append(top)
  if (q.kind === 'code') card.append(codeBox(q))
  else {
    const sol = el('div', 'solution ' + q.kind + (q.answer.length>42 ? ' long' : ''))
    if (q.choice) sol.append(el('span','choice',q.choice))
    if (q.kind === 'unclear') sol.append(icon('warning'))
    sol.append(el('span',null,q.answer))
    card.append(sol)
  }
  if (q.detail) extra.append(el('p',null,q.detail))
  addSources(extra,job.result)
  const row = el('div','answer-actions')
  row.append(button('Copy answer','',()=>copyText(copyLine(q,mark),'Answer copied'),'copy'),
    el('small',null,job.options.demo ? 'Sample answer' : (models[job.options.model] || job.options.model)))
  extra.append(row)
  card.append(extra)
  return card
}
export function jobView(job, retry, remove) {
  const wrapper = el('div','group')
  wrapper.id = 'photo-' + job.id
  if (job.state === 'done') {
    job.result.questions.forEach((q,i) => wrapper.append(answerCard(q,job,i)))
    if (job.result.suggestions) {
      const frame = el('iframe','suggestions')
      frame.title='Related Google searches'
      frame.setAttribute('sandbox','allow-popups allow-popups-to-escape-sandbox')
      frame.referrerPolicy='no-referrer'
      frame.srcdoc=job.result.suggestions
      wrapper.append(frame)
    }
  } else {
    const card = el('article','card')
    const row = el('div','pending')
    row.append(el('span','marker','Photo ' + job.id))
    card.append(row)
    if (job.state === 'error') {
      row.append(icon('warning'))
      const actions = el('div','answer-actions')
      actions.append(button('Retry','',()=>retry(job),'flip'),button('Remove','',()=>remove(job),'delete'))
      card.append(el('p','error',job.error),actions)
    } else {
      row.append(el('p',null,job.state === 'waiting' ? 'Queued' : 'Solving…'),el('span','spinner'))
    }
    wrapper.append(card)
  }
  return wrapper
}
