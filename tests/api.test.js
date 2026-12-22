import { test } from 'node:test'
import assert from 'node:assert/strict'
import { api } from '../src/api.js'
import { readAnswers,readGemini,buildRequest,buildGeminiRequest } from '../src/vision.js'
import { providers } from '../public/models.js'
const env={OPENAI_API_KEY:'fake-openai',GEMINI_API_KEY:'fake-gemini'}
const owner={'oai-authenticated-user-id':'test'}
const jpeg=new Uint8Array([255,216,255,224,5,12,24,255,217])
const questions=[
  {number:'9',topic:'A FIFO structure',kind:'choice',choice:'B',answer:'Queue',language:'',detail:'First in first out.'},
  {number:'10',topic:'Sum an array',kind:'code',choice:'',answer:'def total(a):\n    return sum(a)',language:'Python',detail:'Linear time.'}
]
const text=JSON.stringify({questions})
const link='https://example.org/wiki'
const openai={output:[
  {type:'web_search_call',action:{sources:[{url:link},{url:'javascript:bad()'}]}},
  {type:'message',content:[{type:'output_text',text,annotations:[{type:'url_citation',url:link,title:'Example'}]}]}
]}
const gemini={candidates:[{content:{parts:[{thought:true,text:'ignored'}, {text}]},groundingMetadata:{groundingChunks:[{web:{uri:link}}]}}]}
function req(query='',headers={},body=jpeg,path='solve') {
  return new Request('https://app.example/api/'+path+'?'+query,{method:'POST',headers:{...owner,Origin:'https://app.example','Content-Type':'image/jpeg','X-SnapSolve':'capture',...headers},body})
}
test('both formats return ordered multi-question answers with safe source links',()=>{
  for(const r of [readAnswers(openai),readGemini(gemini)]) {
    assert.deepEqual(r.questions,questions)
    assert.deepEqual(r.sources.map(s=>s.url),[link])
  }
})
test('settings return only connection status, and hosted API requires a user',async()=>{
  const config='https://app.example/api/config'
  assert.equal((await api(new Request(config),env)).status,401)
  const r=await api(new Request(config,{headers:owner}),env)
  assert.deepEqual(await r.json(),{openai:true,gemini:true})
  assert.equal(r.headers.get('cache-control'),'private, no-store')
})
test('all selectable models forward only the right credential and image to their provider',async()=>{
  for (const [provider,data] of Object.entries(providers)) {
    for (const model of Object.keys(data.models)) {
      const google=provider==='gemini'
      const result=await api(req('provider='+provider+'&model='+model),env,false,async (url,params)=>{
        const request=JSON.parse(params.body)
        assert.match(url,google?/^https:\/\/generativelanguage.googleapis.com\//:/^https:\/\/api.openai.com\//)
        assert.equal(google ? url.endsWith('/'+model+':generateContent') : request.model === model,true)
        assert.equal(params.headers[google?'x-goog-api-key':'Authorization'],google?'fake-gemini':'Bearer fake-openai')
        assert.ok(!JSON.stringify(params).includes(google?'fake-openai':'fake-gemini'))
        assert.ok(params.body.includes(Buffer.from(jpeg).toString('base64')))
        assert.ok(request.tools)
        return Response.json(google?gemini:openai)
      })
      assert.equal(result.status,200)
      assert.deepEqual((await result.json()).questions,questions)
    }
  }
})
test('search options and strict schema',()=>{
  assert.equal(buildRequest('image','always').tool_choice,'required')
  assert.equal(buildRequest('image','off').tools,undefined)
  assert.equal(buildGeminiRequest('image','off').tools,undefined)
  assert.equal(buildRequest('image','auto').text.format.strict,true)
  assert.equal(buildRequest('image','auto').store,false)
})
test('bad image, wrong origin, missing key, missing headers and unsupported models fail closed',async()=>{
  let calls=0
  const send=()=>{calls++}
  for (const [request,keys,status] of [
    [req(''),{},503],[req('',{Origin:'https://other.example'}),env,403],
    [req('',{'X-SnapSolve':''}),env,403],[req('',{},new Uint8Array([9,4])),env,400],
    [req('',{'Content-Length':'5000000'}),env,413],[req('provider=gemini&model=gpt-4.1'),env,400],
    [req('provider=__proto__'),env,400], [req('provider=gemini'),{OPENAI_API_KEY:'fake'},503]
  ]) assert.equal((await api(request,keys,false,send)).status,status)
  assert.equal(calls,0)
})
test('temporary key validation never echoes the credential or provider error',async()=>{
  const key='temporary-example'
  for(const status of [200,401]) {
    const response=await api(req('provider=gemini',{'X-Session-Key':key},null,'connect'),{},false,async(url,params)=>{
      assert.equal(params.headers['x-goog-api-key'],key)
      assert.ok(!url.includes(key))
      return Response.json({error:key},{status})
    })
    assert.equal(response.status,status===200?200:403)
    assert.ok(!(await response.text()).includes(key))
  }
})
test('upstream failures become actionable messages without leaking provider data',async()=>{
  for (const [status,payload,expected] of [
    [429,{error:{message:'private'}},429],[200,{output:[]},422],
    [200,{status:'incomplete'},422],[401,{error:{message:'private'}},403]
  ]) {
    const r=await api(req(),env,false,async()=>Response.json(payload,{status}))
    assert.equal(r.status,expected)
    assert.doesNotMatch(await r.text(),/private|fake-openai/)
  }
})
