import Ionicons from 'react-native-vector-icons/Ionicons';
import type { RootStackParamList } from '@/navigation/types';
import { useFocusEffect, useRoute, type RouteProp } from '@react-navigation/native';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { loadPharmacistMessages, loadPharmacistThread, sendPharmacistMessage } from '@/lib/api';
import { colors, radii, shadows, spacing } from '@/theme';
import type { PharmacistChatMessage, PharmacistThreadStore } from '@/types';

export default function PharmacistChatScreen() {
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<RootStackParamList, 'PharmacistChat'>>();
  const storeId = route.params?.storeId;
  const routeStoreName = route.params?.storeName;
  const listRef = useRef<FlatList<PharmacistChatMessage>>(null);
  const latestCreatedAt = useRef<string | undefined>(undefined);
  const [messages, setMessages] = useState<PharmacistChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [online, setOnline] = useState(false);
  const [store, setStore] = useState<PharmacistThreadStore | null>(null);

  const mergeMessages = useCallback((incoming: PharmacistChatMessage[]) => {
    if (!incoming.length) return;
    setMessages((prev) => {
      const seen = new Set(prev.map((item) => item.id));
      const merged = [...prev];
      for (const message of incoming) {
        if (!seen.has(message.id)) merged.push(message);
      }
      const last = merged[merged.length - 1]?.createdAt;
      if (last) latestCreatedAt.current = last;
      return merged;
    });
  }, []);

  const refresh = useCallback(async () => {
    setStatus('loading');
    setError('');
    try {
      const payload = await loadPharmacistThread(storeId);
      setMessages(payload.messages);
      setOnline(payload.thread.online);
      setStore(payload.thread.store ?? null);
      latestCreatedAt.current = payload.messages[payload.messages.length - 1]?.createdAt;
      setStatus('ready');
    } catch (err: unknown) {
      setStatus('error');
      setError(err instanceof Error ? err.message : 'Could not load chat');
    }
  }, [storeId]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
      const timer = setInterval(() => {
        void loadPharmacistMessages(latestCreatedAt.current, storeId)
          .then((payload) => {
            mergeMessages(payload.messages);
            if (payload.store) setStore(payload.store);
          })
          .catch(() => undefined);
      }, 8000);
      return () => clearInterval(timer);
    }, [refresh, mergeMessages, storeId]),
  );

  const onSend = () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setError('');
    void sendPharmacistMessage(text, storeId)
      .then((message) => {
        mergeMessages([message]);
        setDraft('');
        requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not send message');
      })
      .finally(() => setSending(false));
  };

  const title = store?.name || routeStoreName || (storeId ? 'Pharmacy chat' : 'Pharmacist chat');
  const emptyCopy = storeId
    ? 'No messages yet with this pharmacy. Ask about stock, hours, or your order.'
    : 'No messages yet. Ask your pharmacist about prescriptions, refills, or medicine questions.';

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 12) }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader title={title} />
      <View style={styles.statusRow}>
        <Ionicons
          name={online ? 'ellipse' : 'ellipse-outline'}
          size={10}
          color={online ? colors.success : colors.textMuted}
        />
        <Text style={styles.statusText}>
          {store
            ? online
              ? `${store.name} messaging is available`
              : `${store.name} may reply during store hours`
            : online
              ? 'Pharmacy messaging is available'
              : 'Pharmacy may reply during store hours'}
        </Text>
        <Pressable onPress={() => void refresh()} hitSlop={8}>
          <Text style={styles.refresh}>Refresh</Text>
        </Pressable>
      </View>
      {store?.address ? (
        <Text style={styles.storeMeta}>
          {store.address}
          {store.openUntil ? ` · Open until ${store.openUntil}` : ''}
        </Text>
      ) : null}

      {status === 'loading' ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : null}
      {status === 'error' ? (
        <View style={styles.center}>
          <Text style={styles.error}>{error}</Text>
          <Pressable style={styles.retry} onPress={() => void refresh()}>
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
        </View>
      ) : null}

      {status === 'ready' ? (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[
            styles.list,
            messages.length === 0 ? styles.listEmpty : null,
            { paddingBottom: 16 },
          ]}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={<Text style={styles.empty}>{emptyCopy}</Text>}
          renderItem={({ item }) => {
            const mine = item.from === 'patient';
            return (
              <View style={[styles.bubble, mine ? styles.mine : styles.theirs, shadows.soft]}>
                <Text style={[styles.bubbleText, mine && { color: colors.primaryContrast }]}>{item.text}</Text>
                <Text style={[styles.time, mine && { color: 'rgba(255,255,255,0.72)' }]}>{item.at}</Text>
              </View>
            );
          }}
        />
      ) : null}

      {error && status === 'ready' ? <Text style={styles.inlineError}>{error}</Text> : null}

      <View style={styles.composerWrap}>
        <View style={[styles.composer, shadows.soft]}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={storeId ? 'Message this pharmacy…' : 'Message your pharmacist…'}
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            editable={!sending}
            onSubmitEditing={onSend}
            returnKeyType="send"
          />
          <Pressable onPress={onSend} style={[styles.send, sending && { opacity: 0.5 }]} disabled={sending}>
            {sending ? (
              <ActivityIndicator color={colors.primaryContrast} />
            ) : (
              <Ionicons name="send" size={16} color={colors.primaryContrast} />
            )}
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.sm,
  },
  statusText: { flex: 1, color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  storeMeta: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.sm,
    color: colors.textMuted,
    fontSize: 12,
  },
  refresh: { color: colors.accentDark, fontWeight: '700', fontSize: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: spacing.xl },
  list: { paddingHorizontal: spacing.xl, gap: 10 },
  listEmpty: { flexGrow: 1, justifyContent: 'center' },
  empty: { color: colors.textSecondary, textAlign: 'center', lineHeight: 20 },
  bubble: { maxWidth: '86%', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, gap: 4 },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.primary, borderBottomRightRadius: 6 },
  theirs: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderBottomLeftRadius: 6 },
  bubbleText: { fontSize: 15, lineHeight: 21, color: colors.text },
  time: { fontSize: 11, color: colors.textMuted },
  composerWrap: { paddingHorizontal: spacing.xl, paddingTop: 8 },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
    gap: 8,
  },
  input: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 10 },
  send: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: { color: colors.danger, fontWeight: '600', textAlign: 'center' },
  inlineError: {
    color: colors.danger,
    fontWeight: '600',
    fontSize: 12,
    paddingHorizontal: spacing.xl,
    marginBottom: 4,
  },
  retry: {
    backgroundColor: colors.accentSoft,
    borderRadius: radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  retryText: { color: colors.accentDark, fontWeight: '700' },
});
