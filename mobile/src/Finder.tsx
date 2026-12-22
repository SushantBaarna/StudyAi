import React, { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { CameraView, useCameraPermissions, type CameraType } from 'expo-camera'
import { launchImageLibraryAsync } from 'expo-image-picker'
import { impactAsync, ImpactFeedbackStyle } from 'expo-haptics'
import { color, icon, Primary, Tool } from './ui'
import { type Photo, type Options, providers } from './session'
import { discard } from './device'

type Props={
  options:Options; connected:boolean; startSetup:()=>void; paused:boolean
  submit:(photo:Photo,o:Options)=>void; notice:(s:string)=>void; epoch:number
}

export function Finder({options,connected,startSetup,paused,submit,notice,epoch}:Props) {
  const [permission,requestPermission,checkPermission] = useCameraPermissions()
  const [active,setActive]=useState(AppState.currentState==='active')
  const [facing,setFacing]=useState<CameraType>('back')
  const [torch,setTorch]=useState(false)
  const [ready,setReady]=useState(false)
  const [broken,setBroken]=useState(false)
  const [exposing,setExposing]=useState(false)
  const camera=useRef<CameraView>(null)
  const shooting=useRef(false)
  const session=useRef(epoch)
  session.current=epoch
  useEffect(()=>{
    const listener=AppState.addEventListener('change',state=>{
      setActive(state==='active')
      if (state!=='active') setTorch(false)
      else void checkPermission().catch(()=>{})
    })
    return ()=>listener.remove()
  },[checkPermission])
  async function shoot() {
    if (!connected) return startSetup()
    if (shooting.current || !camera.current || !ready) return
    shooting.current=true
    setExposing(true)
    void impactAsync(ImpactFeedbackStyle.Light).catch(()=>{})
    try {
      // Release the shutter as soon as the hardware returns the frame. No network wait.
      const photo=await camera.current.takePictureAsync({quality:0.91,exif:false})
      if(!photo?.uri) throw new Error()
      if(session.current!==epoch) {discard(photo);return}
      submit({uri:photo.uri,width:photo.width,height:photo.height},options)
    } catch {notice('Could not capture this shot. Try again.')}
    finally {shooting.current=false;setExposing(false)}
  }
  async function library() {
    if (!connected) return startSetup()
    try {
      const selection=await launchImageLibraryAsync({
        mediaTypes:['images'],allowsMultipleSelection:true,orderedSelection:true,quality:1,
        exif:false,allowsEditing:false
      })
      if (selection.canceled) return
      for (const photo of selection.assets) {
        if (session.current!==epoch) discard(photo)
        else submit({uri:photo.uri,width:photo.width,height:photo.height},options)
      }
    } catch {notice('Photo selection failed. Check Photos access.')}
  }
  const enable=async()=>{
    if(broken){setBroken(false);setReady(false);return}
    if(permission && !permission.canAskAgain) {await Linking.openSettings();return}
    try {await requestPermission()} catch {notice('Allow camera access in Settings.')}
  }
  const live=permission?.granted && !broken
  return <View style={s.shell}>
    {live ? <>
      <CameraView mode="picture" facing={facing} key={facing} style={StyleSheet.absoluteFill}
        ref={camera} active={active&&!paused} enableTorch={torch&&active&&!paused&&facing==='back'}
        onCameraReady={()=>setReady(true)} onMountError={()=>{setReady(false);setBroken(true)}}/>
      <View style={s.overlay} pointerEvents="box-none">
        <View style={s.top}>
          <View style={s.status}><View style={[s.dot,{backgroundColor:connected?color.accent:color.amber}]}/>
            <Text style={s.caption}>{!connected?'Add API key':ready?'Auto-solve · '+providers[options.provider].name:'Starting camera…'}</Text>
          </View>
          {facing==='back' && <Tool round label={torch?'Turn flashlight off':'Turn flashlight on'}
            name={torch?'flashlight.on.fill':'flashlight.off.fill'} tint={torch?color.accent:color.text}
            onPress={()=>setTorch(t=>!t)}/>}
        </View>
        <View pointerEvents="none" style={s.focus}>
          <View style={[s.corner,s.tl]}/><View style={[s.corner,s.tr]}/>
          <View style={[s.corner,s.bl]}/><View style={[s.corner,s.br]}/>
        </View>
        <View style={s.controls}>
          <Tool round name="photo.on.rectangle" label="Choose question photos" onPress={library} disabled={exposing}/>
          <Pressable accessibilityRole="button" accessibilityLabel="Photograph and solve" onPress={shoot}
            disabled={!ready||exposing||!active||paused} style={[s.ring,!ready&&{opacity:.6}]}>
            {({pressed})=><View style={[s.shutter,(pressed||exposing)&&{transform:[{scale:.85}]}]}>
              {icon('camera.fill',27,'#101511')}
            </View>}
          </Pressable>
          <Tool round name="arrow.triangle.2.circlepath.camera" size={25} label="Switch cameras" disabled={exposing}
            onPress={()=>{setFacing(f=>f==='back'?'front':'back');setReady(false);setTorch(false)}}/>
        </View>
      </View>
    </> : <View style={s.prompt}>
      {!permission ? <ActivityIndicator color={color.accent}/> : <>
        {icon('camera.viewfinder',36,color.accent)}
        <Text style={s.title}>{broken?'Camera unavailable':'Scan a question'}</Text>
        <Text style={s.description}>Take photos one after another. Each shot goes straight to {providers[options.provider].name} for an answer.</Text>
        <Primary title={!connected?'Connect AI':broken?'Retry camera':permission.canAskAgain?'Enable camera':'Open iPhone Settings'}
          onPress={!connected?startSetup:enable}/>
        {connected && <Pressable accessibilityRole="button" onPress={library} style={s.import}>
          {icon('photo.on.rectangle',17)}<Text style={s.caption}>Choose photos</Text>
        </Pressable>}
      </>}
    </View>}
  </View>
}

const s=StyleSheet.create({
  shell:{flex:1,backgroundColor:color.panel,borderRadius:24,overflow:'hidden',marginHorizontal:12},
  overlay:{flex:1,justifyContent:'space-between',padding:14},
  top:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',height:47},
  status:{flexDirection:'row',gap:7,alignItems:'center',backgroundColor:'#101115be',borderRadius:22,paddingHorizontal:13,paddingVertical:9},
  caption:{fontSize:14,fontWeight:'600',color:color.text},
  dot:{width:8,height:8,borderRadius:5},
  focus:{flex:1,marginHorizontal:11,marginTop:8,marginBottom:15},
  corner:{position:'absolute',height:27,width:27,borderColor:color.accent},
  tl:{left:0,top:0,borderLeftWidth:3,borderTopWidth:3,borderTopLeftRadius:13},
  tr:{right:0,top:0,borderRightWidth:3,borderTopWidth:3,borderTopRightRadius:13},
  bl:{left:0,bottom:0,borderLeftWidth:3,borderBottomWidth:3,borderBottomLeftRadius:13},
  br:{right:0,bottom:0,borderRightWidth:3,borderBottomWidth:3,borderBottomRightRadius:13},
  controls:{flexDirection:'row',alignItems:'center',justifyContent:'space-evenly',paddingBottom:4},
  ring:{width:76,height:76,borderRadius:38,borderWidth:3,borderColor:'#fff',padding:4,backgroundColor:'#07090745'},
  shutter:{flex:1,borderRadius:36,alignItems:'center',justifyContent:'center',backgroundColor:color.accent},
  prompt:{flex:1,alignItems:'center',justifyContent:'center',gap:11,paddingHorizontal:24},
  title:{fontSize:22,fontWeight:'700',letterSpacing:-0.6,color:color.text},
  description:{fontSize:15,lineHeight:21,textAlign:'center',color:color.secondary,maxWidth:300,marginBottom:6},
  import:{flexDirection:'row',alignItems:'center',gap:8,minHeight:36}
})
