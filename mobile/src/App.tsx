import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, FlatList, Pressable, ScrollView, StatusBar, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import * as Clipboard from 'expo-clipboard'
import { createSession, copyAnswers, lines, type Row, type Options, type Photo } from './session'
import { readKey, loadHistory, saveHistory, loadOptions, discard, encode } from './device'
import { color, icon, Tool } from './ui'
import { Settings } from './Settings'
import { Finder } from './Finder'
import { PhotoResult } from './Answers'

function Home() {
  const [options, setOptions] = useState(loadOptions)
  const [connected, setConnected] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [settings, setSettings] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [rows, setRows] = useState(loadHistory)
  const [epoch, setEpoch] = useState(0)
  const [toast, setToast] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const list = useRef<FlatList<Row>>(null)
  const keyStrip = useRef<React.ComponentRef<typeof ScrollView>>(null)
  const follow = useRef(true)
  const { height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const cameraHeight = Math.max(262, Math.round((height - insets.top - insets.bottom - 56) * 0.51))
  const notice = (text: string) => {
    if (timer.current) clearTimeout(timer.current)
    setToast(text)
    timer.current = setTimeout(() => setToast(''), 2500)
  }
  const [session] = useState(() => createSession({
    encode, discard, key: readKey, update: setRows,
    store: items => { try { saveHistory(items) } catch { notice('Could not update history on this phone.') } }
  }, rows))
  useEffect(() => {
    let mounted = true
    readKey().then(k => {
      if (mounted) setConnected(Boolean(k))
    }).catch(() => { if (mounted) notice('Could not read Keychain. Unlock the iPhone and reopen.') })
      .finally(() => { if (mounted) setLoaded(true) })
    return () => { mounted = false; if (timer.current) clearTimeout(timer.current) }
  }, [])
  const items = useMemo(() => rows.flatMap((row, rowIndex) => lines(row).map(item => ({ ...item, rowIndex }))), [rows])
  const mcq = items.filter(i => i.q.kind === 'choice' && i.q.choice)
  const pending = rows.filter(r => r.state === 'solving' || r.state === 'waiting').length
  const submit = (photo: Photo, opts: Options) => {
    follow.current = true
    session.capture(photo, opts)
  }
  function jumpTo(rowIndex: number) {
    follow.current = false
    list.current?.scrollToIndex({ index: rowIndex, animated: true, viewPosition: 0 })
  }
  function confirmClear() {
    Alert.alert('Clear answers on this iPhone?', 'This removes your saved results and cancels pending photos. Your Gemini API key is kept.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear all', style: 'destructive', onPress: () => {
          setEpoch(value => value + 1); session.clear(); setExpanded(false); follow.current = true
        }
      }
    ])
  }
  function copy(value: string) {
    void Clipboard.setStringAsync(value).then(() => notice('Copied to clipboard')).catch(() => notice('Could not copy. Select the answer to copy it.'))
  }
  function setup() { if (loaded) setSettings(true) }

  return <SafeAreaView style={s.screen}>
    <StatusBar barStyle="light-content" />
    <View style={s.header}>
      <View style={s.logo}>{icon('viewfinder', 29, color.accent)}
        <View style={{ position: 'absolute' }}>{icon('bolt.fill', 16, color.accent)}</View>
      </View>
      <Text style={s.title}>SnapSolve</Text>
      <Pressable onPress={setup} accessibilityRole="button" accessibilityLabel="Gemini settings" style={s.provider}>
        {icon('sparkles', 16, color.accent)}
        <Text style={s.providerLabel}>{!loaded ? '…' : connected ? 'Gemini' : 'Connect Gemini'}</Text>
      </Pressable>
      <Tool name="gearshape" label="Settings" onPress={setup} />
    </View>
    {!expanded && <View style={{ height: cameraHeight }}>
      <Finder options={options} connected={connected} startSetup={setup}
        paused={settings} submit={submit} notice={notice} epoch={epoch} />
    </View>}
    <View style={s.section}>
      <Text style={s.heading}>Answers</Text>
      <Text style={s.count}>{items.length}</Text>
      <View style={{ flex: 1 }} />
      <Pressable accessibilityRole="button" disabled={!items.length} onPress={() => copy(copyAnswers(rows))}
        style={[s.copy, !items.length && { opacity: 0.4 }]}>
        {icon('doc.on.doc', 16)}<Text style={s.copyLabel}>Copy all</Text>
      </Pressable>
      <Tool name="trash" label="Clear answers" size={17} onPress={confirmClear} disabled={!rows.length} />
      <Tool name={expanded ? 'camera.fill' : 'arrow.up.left.and.arrow.down.right'} size={18}
        label={expanded ? 'Show camera' : 'Expand answers'} onPress={() => setExpanded(v => !v)} />
    </View>
    {!!pending && <Text accessibilityLiveRegion="polite" style={s.pending}>{pending} {pending === 1 ? 'photo' : 'photos'} processing</Text>}
    {mcq.length >= 2 && <View style={s.strip}>
      <ScrollView ref={keyStrip} horizontal showsHorizontalScrollIndicator={false}
        onContentSizeChange={() => { if (follow.current) keyStrip.current?.scrollToEnd({ animated: false }) }}
        contentContainerStyle={s.keyList} accessibilityLabel="Multiple choice answer key">
        {mcq.map(({ label, q, key, rowIndex }) => <Pressable key={key} style={s.pair}
          accessibilityRole="button" accessibilityLabel={'Jump to ' + label} onPress={() => jumpTo(rowIndex)}>
          <Text style={s.keyNumber}>{label}</Text><Text style={s.keyAnswer}>{q.choice}</Text>
        </Pressable>)}
      </ScrollView>
    </View>}
    <FlatList ref={list} style={{ flex: 1 }} data={rows} keyExtractor={r => String(r.id)}
      contentContainerStyle={s.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
      onScrollToIndexFailed={({ index, averageItemLength }) => {
        list.current?.scrollToOffset({ offset: Math.max(0, averageItemLength * index), animated: true })
      }}
      onScrollBeginDrag={() => { follow.current = false }}
      onScrollEndDrag={({ nativeEvent: e }) => { follow.current = e.contentOffset.y + e.layoutMeasurement.height >= e.contentSize.height - 35 }}
      onMomentumScrollEnd={({ nativeEvent: e }) => { follow.current = e.contentOffset.y + e.layoutMeasurement.height >= e.contentSize.height - 35 }}
      onContentSizeChange={() => { if (follow.current && pending > 0) list.current?.scrollToEnd({ animated: false }) }}
      renderItem={({ item }) => <PhotoResult row={item} copy={copy}
        retry={() => connected ? session.retry(item.id, options) : setup()} remove={() => session.remove(item.id)} />}
      ListEmptyComponent={<View style={s.empty}>
        {icon('square.stack.3d.up', 28, color.dim)}<Text style={s.emptyTitle}>Ready for your first photo</Text>
        <Text style={s.emptyBody}>Answers appear here in the order you shoot.</Text>
      </View>} />
    {settings && <Settings initial={options} connected={connected} close={() => setSettings(false)}
      removed={() => setConnected(false)}
      saved={(o, isConnected) => { setOptions(o); setConnected(isConnected); setSettings(false); notice('Gemini ready') }} />}
    {toast !== '' && <View pointerEvents="none" style={[s.toast, { bottom: Math.max(insets.bottom, 16) }]}>
      <Text accessibilityLiveRegion="polite" style={s.toastText}>{toast}</Text>
    </View>}
  </SafeAreaView>
}
export default function App() { return <SafeAreaProvider><Home /></SafeAreaProvider> }
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: 17, paddingRight: 8, height: 58, gap: 6 },
  logo: { alignItems: 'center', justifyContent: 'center' },
  title: { color: color.text, fontSize: 22, letterSpacing: -0.75, fontWeight: '800', flex: 1 },
  provider: { flexDirection: 'row', gap: 6, alignItems: 'center', paddingHorizontal: 12, borderRadius: 22, backgroundColor: color.panel, borderWidth: 1, borderColor: color.edge, height: 36 },
  providerLabel: { fontSize: 14, color: color.text, fontWeight: '600' },
  section: { flexDirection: 'row', alignItems: 'center', minHeight: 58, paddingLeft: 18, paddingRight: 6 },
  heading: { fontSize: 21, fontWeight: '700', color: color.text, letterSpacing: -0.5 },
  count: { backgroundColor: color.green, fontSize: 14, color: color.accent, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12, marginLeft: 9, overflow: 'hidden' },
  copy: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 4 },
  copyLabel: { fontSize: 14, fontWeight: '600', color: color.text },
  pending: { paddingHorizontal: 18, paddingBottom: 10, fontSize: 14, color: color.accent },
  strip: { height: 44 },
  keyList: { gap: 7, paddingHorizontal: 14, paddingBottom: 10 },
  pair: { backgroundColor: '#23262a', paddingHorizontal: 11, borderRadius: 11, flexDirection: 'row', alignItems: 'center', gap: 7 },
  keyNumber: { fontSize: 14, color: color.secondary, fontWeight: '600' },
  keyAnswer: { fontSize: 16, color: color.accent, fontWeight: '800' },
  list: { flexGrow: 1, paddingHorizontal: 14, paddingBottom: 12 },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 7, paddingVertical: 15 },
  emptyTitle: { fontSize: 17, color: color.text, fontWeight: '600', textAlign: 'center' },
  emptyBody: { fontSize: 14, color: color.secondary, textAlign: 'center' },
  toast: { position: 'absolute', alignSelf: 'center', maxWidth: '92%', backgroundColor: '#363940', paddingHorizontal: 18, paddingVertical: 12, borderRadius: 20 },
  toastText: { fontSize: 15, fontWeight: '500', color: color.text, textAlign: 'center' }
})
