// Reserve rows synchronously. Completing a photo only updates its original row.
export class PhotoQueue {
  constructor(solve, changed, concurrency = 4) {
    this.solve = solve
    this.changed = changed
    this.concurrency = concurrency
    this.active = 0
    this.items = []
    this.sequence = 0
  }
  add(input, options) {
    const item = { id: ++this.sequence, input, options, state: 'waiting' }
    this.items.push(item)
    this.changed(item, 'add')
    this.pump()
    return item
  }
  pump() {
    while (this.active < this.concurrency) {
      const job = this.items.find(item => item.state === 'waiting')
      if (!job) return
      this.execute(job)
    }
  }
  async execute(job) {
    this.active++
    job.controller = new AbortController()
    job.state = 'solving'
    this.changed(job, 'working')
    try {
      const result = await this.solve(job.input, job.options, job.controller.signal)
      if (!this.items.includes(job)) return
      job.result = result
      job.state = 'done'
      job.input = null
    } catch (err) {
      if (!this.items.includes(job)) return
      job.state = 'error'
      job.error = err.message || 'Unable to read the photo. Please retry.'
    } finally {
      this.active--
      delete job.controller
      if (this.items.includes(job)) this.changed(job, 'finish')
      this.pump()
    }
  }
  retry(job, options) {
    if (job.state !== 'error' || !this.items.includes(job)) return
    job.options = options
    job.state = 'waiting'
    this.changed(job, 'working')
    this.pump()
  }
  remove(job) {
    this.items = this.items.filter(j => j !== job)
    job.controller?.abort()
    this.changed(job, 'remove')
  }
  clear() {
    for (const job of this.items) job.controller?.abort()
    this.items = []
    this.sequence = 0
    this.changed(null, 'clear')
  }
}
