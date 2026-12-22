import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { SymbolView, type SFSymbol } from 'expo-symbols'

export const color = {
  bg:'#101113', panel:'#1c1e22', edge:'#303238', accent:'#bcfa72', text:'#f6f7f8',
  secondary:'#b7bbc3', dim:'#989da7', green:'#273523', amber:'#ffd09b', red:'#ffacac'
}
export const icon = (name:SFSymbol, size=20, tint:string=color.text) =>
  <SymbolView name={name} size={size} weight="medium" tintColor={tint} style={{width:size,height:size}}/>
export function Tool({name,label,onPress,disabled,round,tint,size}:{
  name:SFSymbol; label:string; onPress:()=>void; disabled?:boolean; round?:boolean; tint?:string; size?:number
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled}
    style={({pressed})=>[s.tool,round&&s.round,{opacity:disabled ? 0.35 : pressed ? 0.55 : 1}]}>
    {icon(name,size,tint)}
  </Pressable>
}
export function Primary({title, onPress, disabled=false}:{title:string; onPress:()=>void; disabled?:boolean}) {
  return <Pressable onPress={onPress} accessibilityRole="button" disabled={disabled}
    style={({pressed})=>[s.button,{opacity:disabled ? 0.45 : pressed ? 0.7 : 1}]}>
    <Text style={s.buttonLabel}>{title}</Text>
  </Pressable>
}
export function Segments<T extends string>({values,current,choose}:{
  values: [T,string][];current:T;choose:(v:T)=>void
}) {
  return <View style={s.switch}>
    {values.map(([id,label])=>{
      const active = id===current
      return <Pressable key={id} accessibilityRole="button" accessibilityState={{selected:active}}
        onPress={()=>choose(id)} style={[s.segment,active&&s.selected]}>
        <Text style={[s.label,active&&{color:color.text}]}>{label}</Text>
      </Pressable>
    })}
  </View>
}
const s=StyleSheet.create({
  tool:{alignItems:'center',justifyContent:'center',height:44,width:44},
  round:{borderRadius:25,width:49,height:49,backgroundColor:'#101115b0',borderWidth:1,borderColor:'#ffffff35'},
  button:{backgroundColor:color.accent,borderRadius:15,minHeight:49,alignItems:'center',justifyContent:'center',paddingHorizontal:20},
  buttonLabel:{fontWeight:'700',fontSize:16,color:'#14200a'},
  switch:{backgroundColor:'#0d0e10',borderRadius:14,padding:4,flexDirection:'row'},
  segment:{flex:1,justifyContent:'center',alignItems:'center',paddingVertical:10,borderRadius:10},
  selected:{backgroundColor:'#373a40'},
  label:{fontWeight:'600',fontSize:15,color:color.secondary}
})
