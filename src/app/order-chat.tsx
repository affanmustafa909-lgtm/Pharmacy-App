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
import { loadOrderMessages, sendOrderMessage } from '@/lib/api';
import { colors, radii, shadows, spacing } from '@/theme';
import type { OrderChatMessage } from '@/types';

function formatTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function OrderChatScreen() {
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<RootStackParamList, 'OrderChat'>>();
  const orderNumber = route.params?.orderNumber?.trim() || '';
  const listRef = useRef<FlatList<OrderChatMessage>>(null);
  const [messages, setMessages] = useState<OrderChatMessage[]>([]);
  const [riderName, setRiderName] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const refresh = useCallback(async () => {
    if (!orderNumber) {
      setStatus('error');
      setError('No order selected for chat.');
      return;
    }
    setStatus((prev) => (prev === 'ready' ? 'ready' : 'loading'));
    setError('');
    try {
      const payload = await loadOrderMessages(orderNumber);
      setMessages(payload.messages || []);
      setRiderName(payload.riderName);
      setStatus('ready');
    } catch (err: unknown) {
      setStatus('error');
      setError(err instanceof Error ? err.message : 'Could not load messages');
    }
  }, [orderNumber]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
      const timer = setInterval(() => {
        if (!orderNumber) return;
        void loadOrderMessages(orderNumber)
          .then((payload) => {
            setMessages(payload.messages || []);
            setRiderName(payload.riderName);
            setStatus('ready');
          })
          .catch(() => undefined);
      }, 8000);
      return () => clearInterval(timer);
    }, [refresh, orderNumber]),
  );

  const onSend = () => {
    const text = draft.trim();
    if (!text || sending || !orderNumber) return;
    setSending(true);
    setError('');
    void sendOrderMessage(orderNumber, text)
      .then((message) => {
        setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
        setDraft('');
        requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not send message');
      })
      .finally(() => setSending(false));
  };

  const title = riderName ? `Chat with ${riderName}` : 'Delivery chat';

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 12) }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader title={title} />
      <View style={styles.statusRow}>
        <Text style={styles.statusText}>Order {orderNumber || '—'}</Text>
        <Pressable onPress={() => void refresh()} hitSlop={8}>
          <Text style={styles.refresh}>Refresh</Text>
        </Pressable>
      </View>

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
          ListEmptyComponent={
            <Text style={styles.empty}>
              No messages yet for this order. Ask your rider about pickup, ETA, or delivery notes.
            </Text>
          }
          renderItem={({ item }) => {
            const mine = item.senderRole === 'customer';
            return (
              <View style={[styles.bubble, mine ? styles.mine : styles.theirs, shadows.soft]}>
                <Text style={[styles.sender, mine && { color: 'rgba(255,255,255,0.85)' }]}>
                  {item.senderName || (mine ? 'You' : 'Rider')}
                  {item.senderRole === 'rider' ? ' · Rider' : ''}
                </Text>
                <Text style={[styles.bubbleText, mine && { color: colors.primaryContrast }]}>
                  {item.body}
                </Text>
                <Text style={[styles.time, mine && { color: 'rgba(255,255,255,0.72)' }]}>
                  {formatTime(item.createdAt)}
                </Text>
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
            placeholder="Message your rider…"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            editable={!sending && Boolean(orderNumber)}
            onSubmitEditing={onSend}
            returnKeyType="send"
            maxLength={500}
          />
          <Pressable
            onPress={onSend}
            style={[styles.send, sending && { opacity: 0.5 }]}
            disabled={sending || !draft.trim()}
          >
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
  refresh: { color: colors.accentDark, fontWeight: '700', fontSize: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: spacing.xl },
  list: { paddingHorizontal: spacing.xl, gap: 10 },
  listEmpty: { flexGrow: 1, justifyContent: 'center' },
  empty: { color: colors.textMuted, textAlign: 'center', lineHeight: 20, paddingHorizontal: 12 },
  bubble: {
    maxWidth: '86%',
    borderRadius: radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.accentDark },
  theirs: { alignSelf: 'flex-start', backgroundColor: colors.surface },
  sender: { fontSize: 11, fontWeight: '700', color: colors.textSecondary, marginBottom: 4 },
  bubbleText: { color: colors.text, fontSize: 14, lineHeight: 20 },
  time: { marginTop: 6, fontSize: 10, color: colors.textMuted },
  composerWrap: { paddingHorizontal: spacing.xl, paddingTop: 8 },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    paddingLeft: 16,
    paddingRight: 6,
    minHeight: 48,
  },
  input: { flex: 1, color: colors.text, fontSize: 15, paddingVertical: 10 },
  send: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.accentDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: { color: colors.danger, textAlign: 'center', fontWeight: '600' },
  inlineError: {
    color: colors.danger,
    paddingHorizontal: spacing.xl,
    paddingBottom: 4,
    fontSize: 12,
    fontWeight: '600',
  },
  retry: {
    backgroundColor: colors.accentDark,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radii.md,
  },
  retryText: { color: colors.primaryContrast, fontWeight: '700' },
});
