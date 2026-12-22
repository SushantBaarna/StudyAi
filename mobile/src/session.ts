import { providers } from '../../public/models.js'
import { PhotoQueue } from '../../public/queue.js'
import { solveImage } from '../../src/vision.js'

export { providers }
export type Provider = keyof typeof providers
export type Search = 'auto' | 'always' | 'off'
export type Options = { provider: Provider; model: string; search: Search }
export type Photo = { uri: string; width: number; height: number }
export type Question = {
  number: string; topic: string; kind: 'choice' | 'code' | 'short' | 'unclear'
  choice: string; answer: string; language: string; detail: string
}
export type Result = {
  questions: Question[]; sources: {url:string; title:string}[]; suggestions?: string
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
  key: (provider: Provider) => Promise<string | null>
  update: (rows: Row[]) => void
  store: (history: Row[]) => void
  send?: typeof fetch
}

export const defaultModel = (p:Provider) => Object.keys(providers[p].models)[0]
export const modelName = (o:Options) => (providers[o.provider].models as Record<string,string>)[o.model] ?? o.model
export function choices(data?: Partial<Options>): Options {
  const provider = data?.provider === 'gemini' ? 'gemini' : 'openai'
  const model = data?.model && Object.hasOwn(providers[provider].models, data.model) ? data.model : defaultModel(provider)
  const search = data?.search === 'always' || data?.search === 'off' ? data.search : 'auto'
  return { provider, model, search }
}
export function identify(q:Question, id:number, index:number, total:number) {
  const num = q.number.trim().replace(/^(?:question|q)\s*[#.]?\s*/i,'').replace(/[.:)]$/,'')
  return 'Q' + (num || (total > 1 ? id + '.' + (index+1) : id))
}
export function lines(row: Row) {
  return (row.result?.questions ?? []).map((q,i,list) => ({
    q, label: identify(q,row.id,i,list.length), key: row.id + '-' + i
  }))
}
export function copyAnswers(rows:Row[]) {
  return rows.flatMap(lines).map(({q,label}) =>
    label+' · '+q.topic+(q.kind==='code'?'\n':' — ')+(q.choice ? q.choice+'. ' : '')+q.answer
  ).join('\n\n')
}
export function history(rows:Row[]): Row[] {
  return rows.filter(r=>r.state==='done' && r.result).slice(-100).map(r=>({
    id:r.id, options:r.options, state:'done',
    // Keep text and source links only. Never persist image data, credentials or HTML.
    result:{questions:r.result!.questions,sources:r.result!.sources}
  }))
}

export function createSession(deps:Services, past:Row[]=[]) {
  async function solve(input: Photo, options: Options, signal: AbortSignal): Promise<Result> {
    const key = await deps.key(options.provider)
    if (!key) throw new Error('Add your '+providers[options.provider].name+' key in Settings, then retry.')
    const image = await deps.encode(input)
    if (signal.aborted) throw new Error('Canceled')
    const abort = new AbortController()
    const cancel = () => abort.abort()
    signal.addEventListener('abort',cancel)
    const timeout = setTimeout(cancel,90000)
    try {
      const result = await solveImage({image, key, provider:options.provider, model:options.model,
        mode:options.search, signal:abort.signal, send:deps.send})
      if (!signal.aborted) deps.discard(input)
      return result as Result
    } catch (e) {
      if (abort.signal.aborted) throw new Error('No response within 90 seconds. Retry this photo.')
      if (e instanceof TypeError) throw new Error('Connection failed. Check internet access and retry.')
      throw e
    } finally {
      clearTimeout(timeout)
      signal.removeEventListener('abort',cancel)
    }
  }
  const queue: Queue = new PhotoQueue(solve,changed,4)
  queue.items = history(past).map(r=>({...r,input:null}))
  queue.sequence = Math.max(0,...queue.items.map(r=>r.id))
  function changed(item: Item|null, action:string) {
    const rows: Row[] = queue.items.map(r=>({id:r.id,options:r.options,state:r.state,result:r.result,error:r.error}))
    deps.update(rows)
    if (action==='clear' || action==='remove' || (action==='finish' && item?.state==='done')) deps.store(history(rows))
  }
  return {
    capture(photo:Photo, options:Options) { queue.add(photo,{...options}) },
    retry(id:number, options:Options) {
      const job=queue.items.find(j=>j.id===id)
      if(job) queue.retry(job,{...options})
    },
    remove(id:number) {
      const job=queue.items.find(j=>j.id===id)
      if (!job) return
      if(job.input) deps.discard(job.input)
      queue.remove(job)
    },
    clear() {
      for(const job of queue.items) if (job.input) deps.discard(job.input)
      queue.clear()
    }
  }
}
