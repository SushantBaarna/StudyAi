import React, {useState} from 'react'
import {ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native'
import {WebView} from 'react-native-webview'
import {lines, modelName, type Row, type Question} from './session'
import {color, icon, Tool} from './ui'

type Copy = (value:string)=>void

function Solution({q,label,copy,model}:{q:Question; label:string; copy:Copy; model:string}) {
  const [open,setOpen]=useState(false)
  const cue=(q.question||q.topic||'').trim()
  return <View style={s.card}>
    <Pressable style={s.top} onPress={()=>setOpen(!open)} accessibilityRole="button"
      accessibilityLabel={label+' '+cue+', explanation'} accessibilityState={{expanded:open}}>
      <Text style={s.marker}>{label}</Text>
      <Text style={s.topic} numberOfLines={open?undefined:3}>{cue}</Text>
      {icon(open?'chevron.up':'chevron.down',14,color.dim)}
    </Pressable>
    {q.kind==='code' ? <View style={s.codeBox}>
      <View style={s.codeHeader}>
        {icon('chevron.left.forwardslash.chevron.right',16,color.accent)}
        <Text style={s.language}>{q.language||'Code'}</Text>
        <Tool name="doc.on.doc" label="Copy solution" onPress={()=>copy(q.answer)} size={17}/>
      </View>
      <ScrollView horizontal contentContainerStyle={s.codePad}>
        <Text style={s.code} selectable>{q.answer}</Text>
      </ScrollView>
    </View> : <View style={s.answer}>
      {q.choice ? <Text style={s.choice}>{q.choice}</Text> : null}
      <Text selectable style={[s.value,q.answer.length>42&&s.long,q.kind==='unclear'&&{color:color.amber}]}>{q.answer}</Text>
    </View>}
    {open&&<View style={s.detail}>
      {!!q.question && !!q.topic && q.topic.trim()!==q.question.trim() && <Text style={s.tag}>{q.topic.trim()}</Text>}
      {!!q.detail && <Text style={s.explanation} selectable>{q.detail}</Text>}
      <View style={s.metaRow}>
        <Text style={s.model}>{model}</Text>
        <Tool name="doc.on.doc" label="Copy answer" onPress={()=>copy((q.choice?q.choice+'. ':'')+q.answer)} size={17}/>
      </View>
    </View>}
  </View>
}

function Sources({row}:{row:Row}) {
  const [open,setOpen]=useState(false)
  const result=row.result!
  const safeSources=result.sources.filter(item=>item.url.startsWith('https://'))
  const navigate=(url:string)=>{
    if(/^https:\/\//.test(url)) void Linking.openURL(url).catch(()=>{})
  }
  return <>
    {result.suggestions&&<WebView
      accessibilityLabel="Related Google searches"
      source={{html:'<meta name="viewport" content="width=device-width, initial-scale=1">'+result.suggestions}}
      originWhitelist={['*']} javaScriptEnabled={false} incognito sharedCookiesEnabled={false}
      containerStyle={{height:83,flex:0}} style={{backgroundColor:color.bg}}
      onShouldStartLoadWithRequest={request=>{
        if(request.url==='about:blank')return true
        if(request.navigationType==='click') navigate(request.url)
        return false
      }} onOpenWindow={e=>navigate(e.nativeEvent.targetUrl)}
    />}
    {safeSources.length>0 && <View>
      <Pressable accessibilityRole="button" style={s.links} onPress={()=>setOpen(!open)}>
        {icon('globe',14,color.secondary)}<Text style={s.meta}>Photo {row.id} · Web sources ({safeSources.length})</Text>
        {icon(open?'chevron.up':'chevron.down',13,color.secondary)}
      </Pressable>
      {open&&safeSources.map(item=>
        <Pressable key={item.url} style={s.links} accessibilityRole="link" onPress={()=>navigate(item.url)}>
          <Text numberOfLines={2} style={[s.meta,{color:color.accent}]}>{item.title}</Text>
        </Pressable>)}
    </View>}
  </>
}

export function PhotoResult({row,copy,retry,remove}:{row:Row;copy:Copy;retry:()=>void;remove:()=>void}) {
  if(row.state==='done' && row.result) return <View style={s.group}>
    {lines(row).map(({q,label,key})=><Solution key={key} q={q} label={label} model={modelName(row.options)} copy={copy}/>)}
    <Sources row={row}/>
  </View>
  return <View style={[s.card,{marginBottom:10}]}>
    <View style={s.top}>
      <Text style={s.marker}>Photo {row.id}</Text>
      <Text style={s.topic}>{row.state==='error'?'Needs attention':row.state==='waiting'?'Queued':'Solving…'}</Text>
      {row.state==='error' ? icon('exclamationmark.circle',19,color.amber) : <ActivityIndicator color={color.accent}/>}
    </View>
    {row.state==='error' && <>
      <Text style={[s.explanation,{color:color.amber}]}>{row.error}</Text>
      <View style={s.top}>
        <Pressable accessibilityRole="button" onPress={retry} style={s.links}>
          <Text style={{color:color.accent,fontWeight:'600',fontSize:16}}>Retry</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={remove} style={s.links}>
          <Text style={{color:color.secondary,fontWeight:'600',fontSize:16}}>Remove</Text>
        </Pressable>
      </View>
    </>}
  </View>
}
const s=StyleSheet.create({
  group:{gap:10,marginBottom:10},
  card:{backgroundColor:color.panel,borderRadius:17,borderWidth:1,borderColor:color.edge,paddingVertical:14,paddingHorizontal:15,gap:12},
  top:{flexDirection:'row',alignItems:'flex-start',gap:11},
  metaRow:{flexDirection:'row',alignItems:'center',gap:11},
  marker:{fontSize:14,fontWeight:'700',color:color.text,textAlign:'center',minWidth:35,maxWidth:'40%',borderRadius:8,backgroundColor:'#32353b',overflow:'hidden',paddingHorizontal:7,paddingVertical:5},
  topic:{fontSize:16,fontWeight:'600',lineHeight:22,flex:1,color:'#edf0f4'},
  tag:{alignSelf:'flex-start',fontSize:13,fontWeight:'600',color:color.secondary,backgroundColor:'#282a30',paddingHorizontal:9,paddingVertical:3,borderRadius:10,overflow:'hidden',marginBottom:8},
  answer:{flexDirection:'row',alignItems:'center',gap:11},
  choice:{minWidth:35,backgroundColor:color.accent,color:'#15210c',fontSize:18,fontWeight:'800',paddingVertical:6,paddingHorizontal:8,borderRadius:10,overflow:'hidden',textAlign:'center',maxWidth:'38%'},
  value:{flex:1,fontSize:20,lineHeight:26,fontWeight:'600',letterSpacing:-0.3,color:color.text},
  long:{fontSize:17,lineHeight:24,letterSpacing:0,fontWeight:'500'},
  detail:{borderTopColor:color.edge,borderTopWidth:1,paddingTop:12,marginBottom:-7},
  explanation:{fontSize:16,lineHeight:23,color:'#cbcfd7'},
  model:{flex:1,color:color.dim,fontSize:14},
  codeBox:{borderRadius:12,borderWidth:1,borderColor:'#32353a',backgroundColor:'#101114',overflow:'hidden'},
  codeHeader:{flexDirection:'row',alignItems:'center',gap:8,borderBottomWidth:1,borderColor:color.edge,paddingLeft:12},
  language:{color:color.secondary,flex:1,fontSize:14,fontWeight:'500'},
  codePad:{paddingHorizontal:13,paddingVertical:12},
  code:{fontFamily:'Menlo',fontSize:14,lineHeight:22,color:'#def2f6'},
  links:{minHeight:36,flexDirection:'row',alignItems:'center',gap:7,paddingHorizontal:5},
  meta:{color:color.secondary,fontSize:14}
})
