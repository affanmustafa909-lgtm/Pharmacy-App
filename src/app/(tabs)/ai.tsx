import Ionicons from 'react-native-vector-icons/Ionicons';
import { router } from '@/navigation/router';
import React, { useEffect, useState } from 'react';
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

import { useApp } from '@/context/AppContext';
import { chatWithHeraAi } from '@/lib/api';
import { colors, radii, shadows, spacing } from '@/theme';
import type { ChatMessage } from '@/types';

export default function AiChatScreen() {
  const insets = useSafeAreaInsets();
  const { mobileConfig, selectedStoreId } = useApp();
  const [messages, setMessages] = useState<ChatMessage[]>(mobileConfig.aiMessages);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [banner, setBanner] = useState('');

  useEffect(() => {
    setMessages(mobileConfig.aiMessages);
  }, [mobileConfig.aiMessages]);

  const send = () => {
    const text = draft.trim();
    if (!text || sending) return;
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
    };
    setMessages((prev) => [...prev, userMsg]);
    setDraft('');
    setSending(true);
    setBanner('');
    void chatWithHeraAi({
      message: text,
      storeId: selectedStoreId || undefined,
    })
      .then((result) => {
        if (!result.available) {
          setBanner('Hera AI provider is not configured on the server.');
        } else {
          setBanner('');
        }
        const reply: ChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: result.reply,
        };
        setMessages((prev) => [...prev, reply]);
        if (result.safety.redirectedToPharmacist) {
          setBanner((prev) => prev || 'For clinical advice, use Talk to pharmacist.');
        }
      })
      .catch((err: unknown) => {
        const reply: ChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text:
            err instanceof Error
              ? `I could not reach Hera AI (${err.message}). Try again, or talk to a pharmacist.`
              : 'I could not reach Hera AI. Try again, or talk to a pharmacist.',
        };
        setMessages((prev) => [...prev, reply]);
        setBanner('Hera AI request failed.');
      })
      .finally(() => setSending(false));
  };

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.aiBadge}>
            <Ionicons name="sparkles" size={16} color={colors.primaryContrast} />
          </View>
          <View>
            <Text style={styles.title}>Hera AI</Text>
            <Text style={styles.subtitle}>Pharmacy assistant</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable onPress={() => router.push('/scan')} style={styles.scanLink}>
            <Ionicons name="scan-outline" size={16} color={colors.text} />
            <Text style={styles.scanText}>Scan Rx</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/pharmacist-chat')} style={styles.scanLink}>
            <Ionicons name="chatbubbles-outline" size={16} color={colors.text} />
            <Text style={styles.scanText}>Talk to pharmacist</Text>
          </Pressable>
        </View>
      </View>

      {banner ? (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>{banner}</Text>
        </View>
      ) : null}

      <FlatList
        data={messages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, { paddingBottom: 120 }]}
        renderItem={({ item }) => (
          <View
            style={[
              styles.bubble,
              item.role === 'user' ? styles.userBubble : styles.aiBubble,
              shadows.soft,
            ]}
          >
            <Text
              style={[
                styles.bubbleText,
                item.role === 'user' && { color: colors.primaryContrast },
              ]}
            >
              {item.text}
            </Text>
          </View>
        )}
      />

      <View style={[styles.composerWrap, { paddingBottom: Math.max(insets.bottom, 12) + 72 }]}>
        <View style={[styles.composer, shadows.soft]}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Ask about medicines..."
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            onSubmitEditing={send}
            returnKeyType="send"
            editable={!sending}
          />
          <Pressable onPress={send} style={[styles.send, sending && { opacity: 0.6 }]} disabled={sending}>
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
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  aiBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  subtitle: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  scanLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  scanText: {
    fontWeight: '600',
    color: colors.text,
  },
  banner: {
    marginHorizontal: spacing.xl,
    marginBottom: spacing.sm,
    backgroundColor: colors.accentSoft,
    borderRadius: radii.lg,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  bannerText: {
    color: colors.accentDark,
    fontSize: 12,
    fontWeight: '600',
  },
  list: {
    paddingHorizontal: spacing.xl,
    gap: 10,
  },
  bubble: {
    maxWidth: '86%',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: colors.primary,
    borderBottomRightRadius: 6,
  },
  aiBubble: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderBottomLeftRadius: 6,
  },
  bubbleText: {
    fontSize: 15,
    lineHeight: 21,
    color: colors.text,
  },
  composerWrap: {
    paddingHorizontal: spacing.xl,
  },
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
  input: {
    flex: 1,
    fontSize: 15,
    color: colors.text,
    paddingVertical: 10,
  },
  send: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
