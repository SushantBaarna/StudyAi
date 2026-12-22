import { File, Paths } from 'expo-file-system'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as SecureStore from 'expo-secure-store'
import Storage from 'expo-sqlite/kv-store'
import {choices, history, type Photo, type Provider, type Row, type Options} from './session'

const scope = 'com.sushantbaarna.studyai.'
const credentials = {keychainService:scope+'credentials',keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY}
export const readKey = (p:Provider) => SecureStore.getItemAsync(scope+p,credentials)
export const saveKey = (p:Provider,key:string) => SecureStore.setItemAsync(scope+p,key.trim(),credentials)
export const deleteKey = (p:Provider) => SecureStore.deleteItemAsync(scope+p,credentials)
export function loadOptions() {
  try {return choices(JSON.parse(Storage.getItemSync(scope+'options') || '{}'))}
  catch {return choices()}
}
export function saveOptions(o:Options) { Storage.setItemSync(scope+'options', JSON.stringify(o)) }
export function loadHistory():Row[] {
  try {return history(JSON.parse(Storage.getItemSync(scope+'history') || '[]'))}
  catch {return []}
}
export function saveHistory(rows: Row[]) {
  if(rows.length) Storage.setItemSync(scope+'history',JSON.stringify(rows))
  else Storage.removeItemSync(scope+'history')
}

function discardCached(uri:string) {
  // Only remove copies in our own cache. Never touch the user's original in Photos.
  try {
    const file=new File(uri)
    if(file.uri.startsWith(Paths.cache.uri.replace(/\/$/,'')+'/') && file.exists) file.delete()
  } catch { /* iOS can purge temporary files independently */ }
}
export function discard(photo:Photo) { discardCached(photo.uri) }
export async function encode(input:Photo) {
  const context=ImageManipulator.manipulate(input.uri,{maxWidth:1800,maxHeight:1800})
  try {
    if (Math.max(input.width,input.height)>1800) {
      context.resize(input.width>input.height ? {width:1800} : {height:1800})
    }
    const rendered=await context.renderAsync()
    try {
      const result=await rendered.saveAsync({compress:0.84,format:SaveFormat.JPEG,base64:true})
      discardCached(result.uri)
      if(!result.base64) throw new Error()
      return result.base64
    } finally {rendered.release()}
  } catch {throw new Error('Could not read this photo. Take a new one or choose a smaller image.')}
  finally {context.release()}
}
