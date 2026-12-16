import Ionicons from 'react-native-vector-icons/Ionicons';
import { router } from '@/navigation/router';
import React, { useEffect, useRef, useState } from 'react';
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
import LinearGradient from 'react-native-linear-gradient';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '@/context/AppContext';
import { chatWithHeraAi } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { colors, radii, shadows, spacing } from '@/theme';
import type { ChatMessage } from '@/types';

const SUGGESTED_PROMPTS: Array<{
  tag: string;
  question: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  tint: string;
  bg: string;
}> = [
  {
    tag: 'Catalog & Price',
    question: 'What is Panadol used for and is it in stock?',
    icon: 'medkit-outline',
    tint: '#0F766E',
    bg: '#E2F5F0',
  },
  {
    tag: 'Order Tracking',
    question: 'Mera order status kya hai?',
    icon: 'cube-outline',
    tint: '#7C3AED',
    bg: '#F3EFFF',
  },
  {
    tag: 'Prescriptions',
    question: 'How does prescription verification work?',
    icon: 'document-text-outline',
    tint: '#D97706',
    bg: '#FFF0E6',
  },
  {
    tag: 'Urdu Support',
    question: 'پیناڈول دستیاب ہے؟',
    icon: 'sparkles-outline',
    tint: '#0284C7',
    bg: '#E0F2FE',
  },
];

function renderInlineBold(line: string, isUser: boolean) {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <Text
          key={idx}
          style={[
            styles.boldText,
            isUser && { color: colors.primaryContrast },
          ]}
        >
          {part.slice(2, -2)}
        </Text>
      );
    }
    return <Text key={idx}>{part}</Text>;
  });
}

function FormattedMessageText({ text, isUser }: { text: string; isUser: boolean }) {
  const lines = text.split('\n');
  return (
    <View style={styles.formattedWrap}>
      {lines.map((rawLine, index) => {
        const trimmed = rawLine.trim();
        if (!trimmed) {
          return <View key={index} style={{ height: 5 }} />;
        }
        const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <View key={index} style={styles.bulletRow}>
              <View style={[styles.bulletDot, isUser && { backgroundColor: '#fff' }]} />
              <Text style={[styles.bubbleText, { flex: 1 }, isUser && styles.userBubbleText]}>
                {renderInlineBold(bulletMatch[1], isUser)}
              </Text>
            </View>
          );
        }
        return (
          <Text key={index} style={[styles.bubbleText, isUser && styles.userBubbleText]}>
            {renderInlineBold(trimmed, isUser)}
          </Text>
        );
      })}
    </View>
  );
}

export default function AiChatScreen() {
  const insets = useSafeAreaInsets();
  const { mobileConfig, selectedStoreId } = useApp();
  const [messages, setMessages] = useState<ChatMessage[]>(mobileConfig.aiMessages);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [banner, setBanner] = useState('');
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const sendingLockRef = useRef(false);

  useEffect(() => {
    setMessages(mobileConfig.aiMessages);
  }, [mobileConfig.aiMessages]);

  useEffect(() => {
    if (messages.length > 0) {
      const timer = setTimeout(() => {
        listRef.current?.scrollToEnd({ animated: true });
      }, 80);
      return () => clearTimeout(timer);
    }
  }, [messages.length, sending]);

  const sendMessageText = (rawText: string, options?: { skipUserBubble?: boolean }) => {
    const text = rawText.trim();
    if (!text || sendingLockRef.current) return;

    sendingLockRef.current = true;
    setSending(true);
    setBanner('');

    const historySnapshot = messages
      .filter((m) => !m.failed && m.text.trim().length > 0)
      .slice(-10)
      .map((m) => ({ role: m.role, text: m.text }));

    if (!options?.skipUserBubble) {
      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text,
      };
      setMessages((prev) => [...prev, userMsg]);
      setDraft('');
    }

    void chatWithHeraAi({
      message: text,
      storeId: selectedStoreId || undefined,
      history: historySnapshot,
    })
      .then((result) => {
        if (!result.available) {
          setBanner('Hera AI is temporarily unavailable. You can retry or talk to a pharmacist.');
        } else if (result.safety.redirectedToPharmacist) {
          setBanner('For clinical, dosage, or symptom advice, please use Pharmacist chat.');
        } else {
          setBanner('');
        }

        const reply: ChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: result.reply,
          products: result.products,
          safety: result.safety,
          failed: !result.available,
          retryText: !result.available ? text : undefined,
        };
        setMessages((prev) => [...prev, reply]);
      })
      .catch((err: unknown) => {
        const raw = err instanceof Error ? err.message : '';
        const isTimeout = /api timeout|network request failed|failed to connect/i.test(raw);
        const isServerDump = /prisma\.|E:\\|invocation in/i.test(raw);
        const reply: ChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: isTimeout
            ? 'Could not reach the Hera server. Check your connection and tap Retry, or talk to a pharmacist.'
            : isServerDump
              ? 'Hera AI hit a server error. Please tap Retry, or talk to a pharmacist.'
              : raw
                ? `${raw}. Tap Retry, or talk to a pharmacist.`
                : 'I could not reach Hera AI. Tap Retry, or talk to a pharmacist.',
          failed: true,
          retryText: text,
        };
        setMessages((prev) => [...prev, reply]);
        setBanner('Hera AI request failed.');
      })
      .finally(() => {
        sendingLockRef.current = false;
        setSending(false);
      });
  };

  const send = () => {
    sendMessageText(draft);
  };

  const retryFailed = (msg: ChatMessage) => {
    if (!msg.retryText || sendingLockRef.current) return;
    setMessages((prev) => prev.filter((item) => item.id !== msg.id));
    sendMessageText(msg.retryText, { skipUserBubble: true });
  };

  const resetChat = () => {
    if (sendingLockRef.current) return;
    setMessages(mobileConfig.aiMessages);
    setBanner('');
  };

  const hasUserMessages = messages.some((m) => m.role === 'user');

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 12}
    >
      <LinearGradient
        colors={['#0D6E67', '#159E96', '#2AB5AC']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.heroHeader, { paddingTop: Math.max(insets.top, 14) + 6 }]}
      >
        <View style={styles.headerTopRow}>
          <View style={styles.brandRow}>
            <View style={styles.aiOrb}>
              <Ionicons name="sparkles" size={18} color="#0F766E" />
            </View>
            <View>
              <View style={styles.titleRow}>
                <Text style={styles.title}>Hera AI</Text>
                <View style={styles.livePill}>
                  <View style={styles.liveDot} />
                  <Text style={styles.liveText}>Gemini</Text>
                </View>
              </View>
              <Text style={styles.subtitle}>English · اردو · Roman Urdu</Text>
            </View>
          </View>

          <View style={styles.headerActions}>
            {hasUserMessages ? (
              <Pressable onPress={resetChat} style={styles.glassBtn}>
                <Ionicons name="refresh-outline" size={14} color="#fff" />
                <Text style={styles.glassBtnText}>New</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={() => router.push('/scan')} style={styles.glassBtn}>
              <Ionicons name="scan-outline" size={14} color="#fff" />
              <Text style={styles.glassBtnText}>Scan</Text>
            </Pressable>
            <Pressable onPress={() => router.push('/pharmacist-chat')} style={styles.glassBtn}>
              <Ionicons name="chatbubbles-outline" size={14} color="#fff" />
              <Text style={styles.glassBtnText}>Pharmacist</Text>
            </Pressable>
          </View>
        </View>
      </LinearGradient>

      {banner ? (
        <Animated.View entering={FadeInUp.duration(220)} style={styles.banner}>
          <Ionicons name="information-circle" size={16} color={colors.accentDark} />
          <Text style={styles.bannerText}>{banner}</Text>
        </Animated.View>
      ) : null}

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, { paddingBottom: 164 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          !hasUserMessages ? (
            <Animated.View entering={FadeInDown.duration(260)} style={[styles.welcomeCard, shadows.soft]}>
              <View style={styles.welcomeHeader}>
                <View style={styles.welcomeIconWrap}>
                  <Ionicons name="medical" size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.welcomeTitle}>Your Smart Pharmacy Guide</Text>
                  <Text style={styles.welcomeSub}>
                    Instant catalog search, store prices, order updates &amp; general medicine info.
                  </Text>
                </View>
              </View>
              <View style={styles.safetyStrip}>
                <Ionicons name="shield-checkmark-outline" size={14} color={colors.accentDark} />
                <Text style={styles.safetyStripText}>
                  General AI guidance only — talk to a Hera pharmacist for dosages or symptoms.
                </Text>
              </View>
            </Animated.View>
          ) : undefined
        }
        ListFooterComponent={
          <View style={styles.footerWrap}>
            {sending ? (
              <Animated.View entering={FadeInDown.duration(180)} style={styles.aiRow}>
                <View style={styles.miniAvatar}>
                  <Ionicons name="sparkles" size={12} color="#fff" />
                </View>
                <View style={[styles.aiCard, styles.typingCard, shadows.soft]}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={styles.typingText}>Checking Hera catalog &amp; preparing reply…</Text>
                </View>
              </Animated.View>
            ) : null}

            {!hasUserMessages && !sending ? (
              <View style={styles.promptsSection}>
                <Text style={styles.promptsHeading}>Try asking</Text>
                <View style={styles.promptsGrid}>
                  {SUGGESTED_PROMPTS.map((item) => (
                    <Pressable
                      key={item.question}
                      onPress={() => sendMessageText(item.question)}
                      style={({ pressed }) => [
                        styles.promptCard,
                        shadows.soft,
                        pressed && { transform: [{ scale: 0.98 }], opacity: 0.9 },
                      ]}
                    >
                      <View style={[styles.promptIcon, { backgroundColor: item.bg }]}>
                        <Ionicons name={item.icon} size={16} color={item.tint} />
                      </View>
                      <Text style={styles.promptTag}>{item.tag}</Text>
                      <Text style={styles.promptQuestion} numberOfLines={2}>
                        {item.question}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item }) => {
          const isUser = item.role === 'user';
          if (isUser) {
            return (
              <Animated.View entering={FadeInDown.duration(180)} style={styles.userRow}>
                <LinearGradient
                  colors={['#159E96', '#0F766E']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[styles.userBubble, shadows.soft]}
                >
                  <FormattedMessageText text={item.text} isUser={true} />
                </LinearGradient>
              </Animated.View>
            );
          }

          return (
            <Animated.View entering={FadeInDown.duration(220)} style={styles.aiRow}>
              <View style={[styles.miniAvatar, item.failed && { backgroundColor: colors.danger }]}>
                <Ionicons name={item.failed ? 'alert' : 'sparkles'} size={12} color="#fff" />
              </View>
              <View
                style={[
                  styles.aiCard,
                  item.failed && styles.errorBubble,
                  shadows.soft,
                ]}
              >
                <View style={styles.aiCardMeta}>
                  <Text style={styles.aiCardSender}>Hera AI</Text>
                  {item.safety?.redirectedToPharmacist ? (
                    <View style={styles.safetyTag}>
                      <Text style={styles.safetyTagText}>Safety notice</Text>
                    </View>
                  ) : null}
                </View>

                <FormattedMessageText text={item.text} isUser={false} />

                {item.products && item.products.length > 0 ? (
                  <View style={styles.productList}>
                    {item.products.map((product) => (
                      <Pressable
                        key={product.id}
                        onPress={() => router.push(`/product/${product.id}`)}
                        style={({ pressed }) => [
                          styles.productCard,
                          pressed && { opacity: 0.82 },
                        ]}
                      >
                        <View style={styles.productIconBox}>
                          <Ionicons name="medkit" size={16} color={colors.primary} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.productName} numberOfLines={1}>
                            {product.name}
                          </Text>
                          <Text style={styles.productMeta} numberOfLines={1}>
                            {[product.brand, product.strength, product.storeName]
                              .filter(Boolean)
                              .join(' · ')}
                          </Text>
                          <View style={styles.productBottomRow}>
                            <Text style={styles.productPrice}>{formatMoney(product.price)}</Text>
                            <View
                              style={[
                                styles.stockPill,
                                {
                                  backgroundColor: product.inStock ? colors.chipTeal : '#FEE2E2',
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.stockPillText,
                                  { color: product.inStock ? colors.chipTealText : '#B91C1C' },
                                ]}
                              >
                                {product.inStock ? 'In stock' : 'Out of stock'}
                              </Text>
                            </View>
                            {product.rxRequired ? (
                              <View style={[styles.stockPill, { backgroundColor: colors.chipOrange }]}>
                                <Text style={[styles.stockPillText, { color: colors.chipOrangeText }]}>
                                  Rx
                                </Text>
                              </View>
                            ) : null}
                          </View>
                        </View>
                        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                {item.safety?.redirectedToPharmacist ? (
                  <Pressable
                    onPress={() => router.push('/pharmacist-chat')}
                    style={styles.pharmacistCta}
                  >
                    <Ionicons name="chatbubbles" size={14} color="#fff" />
                    <Text style={styles.pharmacistCtaText}>Talk to a Hera pharmacist</Text>
                  </Pressable>
                ) : null}

                {item.failed && item.retryText ? (
                  <Pressable onPress={() => retryFailed(item)} style={styles.retryBtn}>
                    <Ionicons name="refresh" size={14} color={colors.danger} />
                    <Text style={styles.retryText}>Retry message</Text>
                  </Pressable>
                ) : null}
              </View>
            </Animated.View>
          );
        }}
      />

      <View style={[styles.composerWrap, { paddingBottom: Math.max(insets.bottom, 12) + 72 }]}>
        <View style={[styles.composer, shadows.medium]}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Ask in English, اردو, or Roman Urdu…"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            onSubmitEditing={send}
            returnKeyType="send"
            editable={!sending}
            maxLength={1000}
            multiline
          />
          <Pressable
            onPress={send}
            disabled={sending || !draft.trim()}
            style={({ pressed }) => [
              (sending || !draft.trim()) && { opacity: 0.5 },
              pressed && { transform: [{ scale: 0.94 }] },
            ]}
          >
            <LinearGradient
              colors={['#159E96', '#0F766E']}
              style={styles.send}
            >
              {sending ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Ionicons name="arrow-up" size={18} color="#fff" />
              )}
            </LinearGradient>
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
  heroHeader: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    ...shadows.medium,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  aiOrb: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#A7F3D0',
  },
  liveText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  subtitle: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.86)',
    marginTop: 1,
  },
  headerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  glassBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  glassBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: '#99F6E4',
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  bannerText: {
    flex: 1,
    color: colors.accentDark,
    fontSize: 12,
    fontWeight: '600',
  },
  list: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: 12,
  },
  welcomeCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: 4,
    gap: 10,
  },
  welcomeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  welcomeIconWrap: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  welcomeTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
  },
  welcomeSub: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.textSecondary,
    marginTop: 2,
  },
  safetyStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.backgroundAlt,
    borderRadius: radii.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  safetyStripText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    color: colors.accentDark,
    lineHeight: 15,
  },
  footerWrap: {
    gap: 12,
    marginTop: 2,
  },
  promptsSection: {
    marginTop: 4,
    gap: 8,
  },
  promptsHeading: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  promptsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  promptCard: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: 12,
    gap: 6,
  },
  promptIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  promptTag: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  promptQuestion: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
    lineHeight: 18,
  },
  userRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  userBubble: {
    maxWidth: '82%',
    borderRadius: 20,
    borderBottomRightRadius: 6,
    paddingHorizontal: 15,
    paddingVertical: 11,
  },
  aiRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  miniAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  aiCard: {
    flex: 1,
    maxWidth: '88%',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    borderBottomLeftRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  aiCardMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  aiCardSender: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.accentDark,
  },
  safetyTag: {
    backgroundColor: colors.chipOrange,
    borderRadius: radii.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  safetyTagText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.chipOrangeText,
  },
  errorBubble: {
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  typingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 11,
  },
  typingText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  formattedWrap: {
    gap: 3,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    paddingLeft: 2,
  },
  bulletDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.primary,
    marginTop: 8,
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
  },
  userBubbleText: {
    color: '#FFFFFF',
  },
  boldText: {
    fontWeight: '800',
    color: colors.text,
  },
  productList: {
    marginTop: 10,
    gap: 8,
  },
  productCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: 10,
  },
  productIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productName: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },
  productMeta: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 1,
  },
  productBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  productPrice: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.accentDark,
  },
  stockPill: {
    borderRadius: radii.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  stockPillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  pharmacistCta: {
    marginTop: 10,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  pharmacistCtaText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  retryBtn: {
    marginTop: 10,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: '#FEE2E2',
  },
  retryText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.danger,
  },
  composerWrap: {
    paddingHorizontal: spacing.lg,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 26,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: colors.text,
    paddingVertical: 8,
    maxHeight: 96,
  },
  send: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
