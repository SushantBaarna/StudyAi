import React, { useState } from 'react'
import { ActivityIndicator, KeyboardAvoidingView, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { color, icon, Primary, Segments, Tool } from './ui'
import { choices, defaultModel, providers, type Options, type Provider, type Search } from './session'
import { saveKey, deleteKey, saveOptions } from './device'

export type KeyStatus = Record<Provider,boolean>
type Props = {
  initial:Options; keys:KeyStatus; close:()=>void; saved:(o:Options,keys:KeyStatus)=>void
  removed:(p:Provider)=>void
}

export function Settings({initial, keys, close, saved, removed}:Props) {
  const [provider,setProvider]=useState<Provider>(initial.provider)
  const [models,setModels]=useState<Record<Provider,string>>({
    openai:defaultModel('openai'),gemini:defaultModel('gemini'),[initial.provider]:initial.model
  })
  const [search,setSearch]=useState<Search>(initial.search)
  const [secret,setSecret]=useState('')
  const [error,setError]=useState('')
  const [working,setWorking]=useState(false)
  const available=keys[provider]
  const info=providers[provider]
  const save=async()=>{
    if (working) return
    const key=secret.trim()
    if ((!available || key) && (key.length<12 || key.length>512 || /[^!-~]/.test(key))) {
      setError('Check your '+info.name+' API key and try again.');return
    }
    setWorking(true)
    try {
      const opts=choices({provider,model:models[provider],search})
      if (key) await saveKey(provider,key)
      saveOptions(opts)
      setSecret('')
      saved(opts,{...keys,[provider]:true})
    } catch {
      setError('Could not save on this device. Check the phone is unlocked and try again.')
      setWorking(false)
    }
  }
  const forget=async()=>{
    if (working) return
    setWorking(true)
    try {await deleteKey(provider); setSecret('');removed(provider)}
    catch {setError('Unable to remove the key. Try again.')}
    finally {setWorking(false)}
  }
  return <Modal visible presentationStyle="pageSheet" animationType="slide" onRequestClose={close}>
    <KeyboardAvoidingView style={s.screen} behavior="padding">
      <View style={s.heading}>
        <Text style={s.title}>AI settings</Text>
        <Tool name="xmark.circle.fill" tint={color.dim} label="Close settings" onPress={close} disabled={working} size={26}/>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={s.form}>
        <View pointerEvents={working?'none':'auto'}>
          <Segments<Provider> current={provider} values={[['openai','OpenAI'],['gemini','Gemini']]}
            choose={p=>{setProvider(p);setSecret('');setError('')}}/>
          <Text style={s.label}>{info.name} API key</Text>
          <TextInput secureTextEntry value={secret} autoCapitalize="none" autoCorrect={false}
            accessibilityLabel={info.name+' API key'} textContentType="none" placeholderTextColor={color.dim}
            style={s.field} maxLength={512} placeholder={available?'Saved in Keychain · paste to replace':'Paste your key here'}
            onChangeText={v=>{setSecret(v);setError('')}}/>
          <View style={s.linkRow}>
            <Pressable accessibilityRole="link" onPress={()=>void Linking.openURL(provider==='openai'?
              'https://platform.openai.com/api-keys':'https://aistudio.google.com/apikey')}>
              <Text style={s.link}>Get a {info.name} key</Text>
            </Pressable>
            {available && <Pressable accessibilityRole="button" onPress={forget}>
              <Text style={[s.link,{color:color.red}]}>Remove key</Text>
            </Pressable>}
          </View>
          <Text style={s.label}>Model</Text>
          <View style={s.models}>
            {Object.entries(info.models).map(([id,title])=>
              <Pressable key={id} onPress={()=>setModels({...models,[provider]:id})} accessibilityRole="button"
                accessibilityState={{selected:id===models[provider]}} style={s.model}>
                <Text style={s.modelName}>{title}</Text>
                {id===models[provider]&&icon('checkmark.circle.fill',20,color.accent)}
              </Pressable>)}
          </View>
          <Text style={s.label}>Web search</Text>
          <Segments<Search> values={[['auto','Auto'],['always','Always'],['off','Off']]} current={search} choose={setSearch}/>
          <Text style={s.note}>{search==='auto'?'Search when facts need checking.':search==='always'?
            'Ask for a search on every photo. This can take longer.':'Use only the photo and the model for the fastest response.'}</Text>
          <View style={s.security}>{icon('lock.fill',15,color.secondary)}
            <Text style={[s.note,{flex:1,marginTop:0}]}>Your key stays in iOS Keychain. Each shot goes directly to {info.name} with your key. API usage may cost money. The phone keeps your last 100 completed results until cleared.</Text>
          </View>
        </View>
        {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
        {working ? <ActivityIndicator color={color.accent}/> :
          <Primary title={available?'Save settings':'Save key and use '+info.name} onPress={save}/>}
      </ScrollView>
    </KeyboardAvoidingView>
  </Modal>
}
const s=StyleSheet.create({
  screen:{flex:1,backgroundColor:color.bg},
  heading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingLeft:23,paddingRight:12,paddingVertical:12},
  title:{fontSize:24,fontWeight:'700',letterSpacing:-0.6,color:color.text},
  form:{paddingHorizontal:21,paddingBottom:52},
  label:{fontSize:16,fontWeight:'600',color:color.text,marginTop:18,marginBottom:9},
  field:{height:49,paddingHorizontal:14,borderWidth:1,borderColor:color.edge,borderRadius:13,color:color.text,backgroundColor:color.panel,fontSize:16},
  linkRow:{flexDirection:'row',justifyContent:'space-between',marginBottom:-12},
  link:{fontSize:14,color:color.accent,paddingVertical:12,fontWeight:'500'},
  models:{borderRadius:14,overflow:'hidden',backgroundColor:color.panel},
  model:{minHeight:45,paddingHorizontal:15,paddingVertical:10,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderBottomWidth:StyleSheet.hairlineWidth,borderColor:color.edge},
  modelName:{fontSize:16,color:color.text},
  note:{fontSize:14,lineHeight:20,color:color.secondary,marginTop:10},
  security:{flexDirection:'row',gap:9,marginVertical:18},
  error:{color:color.amber,marginBottom:12,fontSize:15}
})
