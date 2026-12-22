import { File, Paths } from 'expo-file-system'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as SecureStore from 'expo-secure-store'
import Storage from 'expo-sqlite/kv-store'
import { choices, history, type Photo, type Row, type Options } from './session'

const scope = 'com.sushantbaarna.studyai.'
const keyName = scope + 'gemini'
const credentials = { keychainService: scope + 'credentials', keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }
const MAX_BYTES = 4 * 1024 * 1024
const approxBytes = (base64: string) => Math.floor((base64.length * 3) / 4)

export const readKey = () => SecureStore.getItemAsync(keyName, credentials)
export const saveKey = (key: string) => SecureStore.setItemAsync(keyName, key.trim(), credentials)
export const deleteKey = () => SecureStore.deleteItemAsync(keyName, credentials)
export function loadOptions() {
  try { return choices(JSON.parse(Storage.getItemSync(scope + 'options') || '{}')) }
  catch { return choices() }
}
export function saveOptions(o: Options) { Storage.setItemSync(scope + 'options', JSON.stringify(o)) }
export function loadHistory(): Row[] {
  try { return history(JSON.parse(Storage.getItemSync(scope + 'history') || '[]')) }
  catch { return [] }
}
export function saveHistory(rows: Row[]) {
  if (rows.length) Storage.setItemSync(scope + 'history', JSON.stringify(rows))
  else Storage.removeItemSync(scope + 'history')
}

function discardCached(uri: string) {
  // Only remove copies in our own cache. Never touch the user's original in Photos.
  try {
    const file = new File(uri)
    if (file.uri.startsWith(Paths.cache.uri.replace(/\/$/, '') + '/') && file.exists) file.delete()
  } catch { /* iOS can purge temporary files independently */ }
}
export function discard(photo: Photo) { discardCached(photo.uri) }

async function renderJpeg(input: Photo, maxEdge: number, compress: number) {
  const context = ImageManipulator.manipulate(input.uri, { maxWidth: maxEdge, maxHeight: maxEdge })
  try {
    if (Math.max(input.width, input.height) > maxEdge) {
      context.resize(input.width > input.height ? { width: maxEdge } : { height: maxEdge })
    }
    const rendered = await context.renderAsync()
    try {
      const result = await rendered.saveAsync({ compress, format: SaveFormat.JPEG, base64: true })
      discardCached(result.uri)
      if (!result.base64) throw new Error()
      return result.base64
    } finally { rendered.release() }
  } finally { context.release() }
}

export async function encode(input: Photo) {
  try {
    let base64 = await renderJpeg(input, 1800, 0.84)
    if (approxBytes(base64) > MAX_BYTES) {
      base64 = await renderJpeg(input, 1400, 0.72)
    }
    if (approxBytes(base64) > MAX_BYTES) {
      throw new Error('Photo too large. Take a closer shot.')
    }
    return base64
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Photo too large')) throw e
    throw new Error('Could not read this photo. Take a new one or choose a smaller image.')
  }
}
