import React, { useState } from 'react'
import { ActivityIndicator, KeyboardAvoidingView, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { color, icon, Primary, Segments, Tool } from './ui'
import { choices, models, validateGeminiKey, type Options, type Search } from './session'
import { saveKey, deleteKey, saveOptions } from './device'

type Props = {
  initial: Options; connected: boolean; close: () => void; saved: (o: Options, connected: boolean) => void
  removed: () => void
}

export function Settings({ initial, connected, close, saved, removed }: Props) {
  const [model, setModel] = useState(initial.model)
  const [search, setSearch] = useState<Search>(initial.search)
  const [secret, setSecret] = useState('')
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)
  const [statusText, setStatusText] = useState('')
  const save = async () => {
    if (working) return
    const key = secret.trim()
    if ((!connected || key) && (key.length < 12 || key.length > 512 || /[^!-~]/.test(key))) {
      setError('Check your Gemini API key and try again.')
      return
    }
    setWorking(true)
    setError('')
    try {
      const opts = choices({ model, search })
      if (key) {
        setStatusText('Verifying key with Gemini…')
        await validateGeminiKey({ key, model: opts.model })
        await saveKey(key)
      }
      saveOptions(opts)
      setSecret('')
      saved(opts, true)
    } catch (e) {
      if (e instanceof TypeError) {
        setError('Connection failed. Check internet access and try again.')
      } else if (e instanceof Error && e.message) {
        setError(e.message)
      } else {
        setError('Could not save on this device. Check the phone is unlocked and try again.')
      }
      setWorking(false)
      setStatusText('')
    }
  }
  const forget = async () => {
    if (working) return
    setWorking(true)
    try { await deleteKey(); setSecret(''); removed() }
    catch { setError('Unable to remove the key. Try again.') }
    finally { setWorking(false) }
  }
  return <Modal visible presentationStyle="pageSheet" animationType="slide" onRequestClose={close}>
    <KeyboardAvoidingView style={s.screen} behavior="padding">
      <View style={s.heading}>
        <Text style={s.title}>Gemini settings</Text>
        <Tool name="xmark.circle.fill" tint={color.dim} label="Close settings" onPress={close} disabled={working} size={26} />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={s.form}>
        <View pointerEvents={working ? 'none' : 'auto'}>
          <Text style={s.label}>Gemini API key</Text>
          <TextInput secureTextEntry value={secret} autoCapitalize="none" autoCorrect={false}
            accessibilityLabel="Gemini API key" textContentType="none" placeholderTextColor={color.dim}
            style={s.field} maxLength={512} placeholder={connected ? 'Saved in Keychain · paste to replace' : 'Paste your key here'}
            onChangeText={v => { setSecret(v); setError('') }} />
          <View style={s.linkRow}>
            <Pressable accessibilityRole="link" onPress={() => void Linking.openURL('https://aistudio.google.com/apikey')}>
              <Text style={s.link}>Get a Gemini key</Text>
            </Pressable>
            {connected && <Pressable accessibilityRole="button" onPress={forget}>
              <Text style={[s.link, { color: color.red }]}>Remove key</Text>
            </Pressable>}
          </View>
          <Text style={s.label}>Model</Text>
          <View style={s.models}>
            {Object.entries(models).map(([id, title]) =>
              <Pressable key={id} onPress={() => setModel(id)} accessibilityRole="button"
                accessibilityState={{ selected: id === model }} style={s.model}>
                <Text style={s.modelName}>{title}</Text>
                {id === model && icon('checkmark.circle.fill', 20, color.accent)}
              </Pressable>)}
          </View>
          <Text style={s.label}>Web search</Text>
          <Segments<Search> values={[['off', 'Off'], ['auto', 'Auto'], ['always', 'Always']]} current={search} choose={setSearch} />
          <Text style={s.note}>{search === 'off' ? 'Fastest response. Works on the free Gemini API tier.' : search === 'auto' ?
            'Search when facts need checking. Requires billing or claimed AI Pro credits in AI Studio.' :
            'Ask Gemini to search on every photo. Requires billing or claimed AI Pro credits in AI Studio.'}</Text>
          <View style={s.security}>{icon('lock.fill', 15, color.secondary)}
            <Text style={[s.note, { flex: 1, marginTop: 0 }]}>Your key stays in iOS Keychain and is checked against the selected model when saved. Each shot goes directly to Google Gemini. API usage may cost money. The phone keeps your last 100 completed results until cleared.</Text>
          </View>
        </View>
        {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
        {working ? <View style={s.workingRow}>
          <ActivityIndicator color={color.accent} />
          {!!statusText && <Text style={s.statusText}>{statusText}</Text>}
        </View> :
          <Primary title={connected ? 'Save settings' : 'Verify & save key'} onPress={save} />}
      </ScrollView>
    </KeyboardAvoidingView>
  </Modal>
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 23, paddingRight: 12, paddingVertical: 12 },
  title: { fontSize: 24, fontWeight: '700', letterSpacing: -0.6, color: color.text },
  form: { paddingHorizontal: 21, paddingBottom: 52 },
  label: { fontSize: 16, fontWeight: '600', color: color.text, marginTop: 18, marginBottom: 9 },
  field: { height: 49, paddingHorizontal: 14, borderWidth: 1, borderColor: color.edge, borderRadius: 13, color: color.text, backgroundColor: color.panel, fontSize: 16 },
  linkRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: -12 },
  link: { fontSize: 14, color: color.accent, paddingVertical: 12, fontWeight: '500' },
  models: { borderRadius: 14, overflow: 'hidden', backgroundColor: color.panel },
  model: { minHeight: 45, paddingHorizontal: 15, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: color.edge },
  modelName: { fontSize: 16, color: color.text },
  note: { fontSize: 14, lineHeight: 20, color: color.secondary, marginTop: 10 },
  security: { flexDirection: 'row', gap: 9, marginVertical: 18 },
  error: { color: color.amber, marginBottom: 12, fontSize: 15 },
  workingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 49 },
  statusText: { color: color.secondary, fontSize: 15, fontWeight: '500' }
})
