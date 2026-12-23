import React, { useEffect, useState } from 'react'
import { Alert, AlertButton, AlertOptions, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'

type Item = { title: string; message?: string; buttons: AlertButton[]; options?: AlertOptions }

function toneFor(title: string, buttons: AlertButton[]) {
  const red = { icon: '!', color: '#c2413b', tint: '#fdecea' }
  if (buttons.some((b) => b.style === 'destructive')) return red
  if (/fail|error|invalid|could not|unable|denied/i.test(title)) return red
  const ok = /sent|success|saved|added|approved|updated|done|placed/i.test(title)
  return { icon: ok ? '\u2713' : 'i', color: '#179e96', tint: '#e0f4f1' }
}

export default function AppAlert() {
  const [queue, setQueue] = useState<Item[]>([])

  useEffect(() => {
    const original = Alert.alert
    Alert.alert = (title, message, buttons, options) => {
      setQueue((q) => [...q, { title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }], options }])
    }
    return () => { Alert.alert = original }
  }, [])

  const item = queue[0]
  if (!item) return null

  const tone = toneFor(item.title, item.buttons)
  const close = (button?: AlertButton) => {
    setQueue((q) => q.slice(1))
    button?.onPress?.()
  }
  const back = () => {
    const cancel = item.buttons.find((b) => b.style === 'cancel')
    if (cancel) close(cancel)
    else if (item.options?.cancelable) {
      close()
      item.options.onDismiss?.()
    }
  }
  const stacked = item.buttons.length > 2

  return (
    <Modal transparent visible animationType="fade" statusBarTranslucent onRequestClose={back}>
      <View style={s.backdrop}>
        <View style={s.card} accessibilityViewIsModal>
          <View style={[s.badge, { backgroundColor: tone.tint }]}>
            <Text style={[s.icon, { color: tone.color }]}>{tone.icon}</Text>
          </View>
          <Text style={s.title}>{item.title}</Text>
          {!!item.message && (
            <ScrollView style={s.scroll}>
              <Text style={s.message}>{item.message}</Text>
            </ScrollView>
          )}
          <View style={[s.actions, stacked && s.stacked]}>
            {item.buttons.map((b, i) => {
              const quiet = b.style === 'cancel'
              const bg = quiet ? '#eef3f2' : b.style === 'destructive' ? '#c2413b' : '#179e96'
              return (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  onPress={() => close(b)}
                  style={({ pressed }) => [s.button, !stacked && s.flex, { backgroundColor: bg, opacity: pressed ? 0.75 : 1 }]}
                >
                  <Text style={[s.buttonText, quiet && { color: '#12403a' }]}>{b.text ?? 'OK'}</Text>
                </Pressable>
              )
            })}
          </View>
        </View>
      </View>
    </Modal>
  )
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(8,40,36,0.55)', justifyContent: 'center', padding: 28 },
  card: { backgroundColor: '#fff', borderRadius: 24, padding: 24, alignItems: 'center', maxHeight: '80%' },
  badge: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  icon: { fontSize: 32, fontWeight: '800' },
  title: { fontSize: 20, fontWeight: '700', color: '#12403a', textAlign: 'center' },
  scroll: { flexGrow: 0, flexShrink: 1, marginTop: 8 },
  message: { fontSize: 15, lineHeight: 22, color: '#5d7672', textAlign: 'center' },
  actions: { flexDirection: 'row', alignSelf: 'stretch', gap: 10, marginTop: 22 },
  stacked: { flexDirection: 'column' },
  flex: { flex: 1 },
  button: { borderRadius: 14, paddingVertical: 13, paddingHorizontal: 12, alignItems: 'center' },
  buttonText: { color: '#fff', fontSize: 15, fontWeight: '700' },
})
