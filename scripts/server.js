import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { handle } from '../src/router.js'

const value = (name, fallback) => process.argv.find(x=>x.startsWith('--'+name+'='))?.split('=')[1] ||
 (process.argv.includes('--'+name) ? process.argv[process.argv.indexOf('--'+name)+1] : fallback)
const port = Number(value('port',process.env.PORT || 3000))
const host = value('host',process.env.HOST || '127.0.0.1')
const serve = createServer(async (req,res)=>{
  try {
    const protocol = req.headers['x-forwarded-proto']?.split(',')[0] || 'http'
    const origin=protocol+'://'+(req.headers['x-forwarded-host'] || req.headers.host)
    const stop=new AbortController()
    res.on('close',()=>{if (!res.writableEnded) stop.abort()})
    const request=new Request(new URL(req.url,origin),{method:req.method,headers:req.headers,signal:stop.signal,
      ...(!['GET','HEAD'].includes(req.method) && {body:req,duplex:'half'})})
    const result=await handle(request,process.env,async name=>readFile('public/'+name).catch(()=>null),true)
    res.writeHead(result.status,Object.fromEntries(result.headers))
    res.end(Buffer.from(await result.arrayBuffer()))
  } catch { res.writeHead(500);res.end('Unable to handle request.') }
})
serve.listen(port,host,()=>console.log('SnapSolve dev server at http://'+host+':'+port))
