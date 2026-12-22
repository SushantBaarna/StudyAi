import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as tick } from 'node:timers/promises'
import { PhotoQueue } from '../public/queue.js'
import { marker, copyLine } from '../public/render.js'

test('burst processing does not block the next shot and preserves capture order',async()=>{
  const calls=[]
  const queue=new PhotoQueue((number,options,signal)=>new Promise((resolve,reject)=>calls.push({number,resolve,reject,options,signal})),()=>{})
  for(let number=1;number<=6;number++) queue.add(number,{model:number%2?'A':'B'})
  assert.deepEqual(calls.map(c=>c.number),[1,2,3,4])
  assert.equal(queue.items[4].state,'waiting')
  for (const n of [3,2,5,6,4,1]) { calls[n-1].resolve('reply '+n); await tick() }
  assert.equal(queue.active,0)
  assert.deepEqual(queue.items.map(job=>job.result),[1,2,3,4,5,6].map(n=>'reply '+n))
  assert.deepEqual(calls.map(c=>c.options.model),['A','B','A','B','A','B'])
  assert.ok(queue.items.every(job=>!job.input))
})
test('failed photo can be retried in place without sending other photos twice',async()=>{
  let sent=0
  const queue=new PhotoQueue(async (n,opt)=>{sent++; if(!opt)throw Error('offline');return n*2},()=>{})
  const job=queue.add(3,false)
  queue.add(1,true)
  await tick()
  assert.equal(job.state,'error')
  queue.retry(job,true)
  await tick()
  assert.deepEqual(queue.items.map(j=>j.result),[6,2])
  assert.equal(sent,3)
})
test('clear cancels outstanding requests and a stale completion cannot replace a new row',async()=>{
  const calls=[]
  const queue=new PhotoQueue((_,__,signal)=>new Promise(resolve=>calls.push({signal,resolve})),()=>{})
  queue.add('old',{})
  queue.clear()
  queue.add('new',{})
  assert.equal(calls[0].signal.aborted,true)
  calls[1].resolve('new result')
  calls[0].resolve('old result')
  await tick()
  assert.equal(queue.items.length,1)
  assert.equal(queue.items[0].result,'new result')
})
test('preserves printed identifiers and generates stable labels if missing',()=>{
  const q={number:'Question 5b.',topic:'FIFO',choice:'B',answer:'Queue'}
  assert.equal(marker(q,1,0,1),'Q5b')
  assert.equal(marker({number:''},3,1,2),'Q3.2')
  assert.equal(copyLine(q,'Q5b'),'Q5b · FIFO — B. Queue')
})
