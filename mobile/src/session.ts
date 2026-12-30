import { defaultModel, models } from '../../public/models.js'
import { PhotoQueue } from '../../public/queue.js'
import { solveImage, validateGeminiKey } from '../../src/vision.js'

export { defaultModel, models, validateGeminiKey }
export type Search = 'auto' | 'always' | 'off'
export type Options = { model: string; search: Search }
export type Photo = { uri: string; width: number; height: number }
export type Question = {
  number: string; topic: string; question?: string; kind: 'choice' | 'code' | 'short' | 'unclear'
  choice: string; answer: string; language: string; detail: string
}
export type Result = {
  questions: Question[]; sources: { url: string; title: string }[]; suggestions?: string
}
export type Row = {
  id: number; options: Options; state: 'solving' | 'waiting' | 'done' | 'error'
  result?: Result; error?: string
}
type Item = Row & { input: Photo | null }
interface Queue {
  items: Item[]
  sequence: number
  add(input: Photo, options: Options): void
  retry(item: Item, options: Options): void
  remove(item: Item): void
  clear(): void
}
type Services = {
  encode: (input: Photo) => Promise<string>
  discard: (input: Photo) => void
  key: () => Promise<string | null>
  update: (rows: Row[]) => void
  store: (history: Row[]) => void
  send?: typeof fetch
}

const HISTORY_LIMIT = 100
export const modelName = (o: Options) => (models as Record<string, string>)[o.model] ?? o.model
export function choices(data?: Partial<Options>): Options {
  const model = data?.model && Object.hasOwn(models, data.model) ? data.model : defaultModel
  const search = data?.search === 'auto' || data?.search === 'always' ? data.search : 'off'
  return { model, search }
}
export function identify(q: Question, id: number, index: number, total: number) {
  const num = q.number.trim().replace(/^(?:question|q)\s*[#.]?\s*/i, '').replace(/[.:)]$/, '')
  return 'Q' + (num || (total > 1 ? id + '.' + (index + 1) : id))
}
export function lines(row: Row) {
  return (row.result?.questions ?? []).map((q, i, list) => ({
    q, label: identify(q, row.id, i, list.length), key: row.id + '-' + i
  }))
}
export function copyAnswers(rows: Row[]) {
  return rows.flatMap(lines).map(({ q, label }) => {
    const cue = (q.question || q.topic || '').trim()
    return label + ' · ' + cue + (q.kind === 'code' ? '\n' : ' — ') + (q.choice ? q.choice + '. ' : '') + q.answer
  }).join('\n\n')
}
export function history(rows: Row[]): Row[] {
  return rows.filter(r => r.state === 'done' && r.result).slice(-HISTORY_LIMIT).map(r => ({
    id: r.id, options: r.options, state: 'done',
    // Keep text and source links only. Never persist image data, credentials or HTML.
    result: { questions: r.result!.questions, sources: r.result!.sources }
  }))
}
function trimDone(items: Item[]): Item[] {
  let excess = items.filter(r => r.state === 'done').length - HISTORY_LIMIT
  if (excess <= 0) return items
  return items.filter(r => {
    if (excess > 0 && r.state === 'done') { excess--; return false }
    return true
  })
}

export function createSession(deps: Services, past: Row[] = []) {
  async function solve(input: Photo, options: Options, signal: AbortSignal): Promise<Result> {
    const key = await deps.key()
    if (!key) throw new Error('Add your Gemini API key in Settings, then retry.')
    const image = await deps.encode(input)
    if (signal.aborted) throw new Error('Canceled')
    const abort = new AbortController()
    const cancel = () => abort.abort()
    signal.addEventListener('abort', cancel)
    const timeout = setTimeout(cancel, 90000)
    try {
      const result = await solveImage({
        image, key, model: options.model,
        mode: options.search, signal: abort.signal, send: deps.send
      })
      if (!signal.aborted) deps.discard(input)
      return result as Result
    } catch (e) {
      if (abort.signal.aborted) throw new Error('No response within 90 seconds. Retry this photo.')
      if (e instanceof TypeError) throw new Error('Connection failed. Check internet access and retry.')
      throw e
    } finally {
      clearTimeout(timeout)
      signal.removeEventListener('abort', cancel)
    }
  }
  const queue: Queue = new PhotoQueue(solve, changed, 4)
  queue.items = history(past).map(r => ({ ...r, input: null }))
  queue.sequence = Math.max(0, ...queue.items.map(r => r.id))
  function changed(item: Item | null, action: string) {
    if (action === 'finish' && item?.state === 'done') {
      queue.items = trimDone(queue.items)
    }
    const rows: Row[] = queue.items.map(r => ({ id: r.id, options: r.options, state: r.state, result: r.result, error: r.error }))
    deps.update(rows)
    if (action === 'clear' || action === 'remove' || (action === 'finish' && item?.state === 'done')) deps.store(history(rows))
  }
  return {
    capture(photo: Photo, options: Options) { queue.add(photo, { ...options }) },
    retry(id: number, options: Options) {
      const job = queue.items.find(j => j.id === id)
      if (job) queue.retry(job, { ...options })
    },
    remove(id: number) {
      const job = queue.items.find(j => j.id === id)
      if (!job) return
      if (job.input) deps.discard(job.input)
      queue.remove(job)
    },
    clear() {
      for (const job of queue.items) if (job.input) deps.discard(job.input)
      queue.clear()
    }
  }
}
