import { useRoute, type RouteProp } from '@react-navigation/native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OrderTimeline } from '@/components/OrderTimeline';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TrackingMap } from '@/components/TrackingMap';
import { useApp } from '@/context/AppContext';
import {
  loadOrderByNumber,
  loadOrderTracking,
  loadOrderMessages,
  sendOrderMessage,
  type OrderMessage,
  type OrderTracking,
} from '@/lib/api';
import { formatMoney } from '@/lib/format';
import type { RootStackParamList } from '@/navigation/types';
import { colors, radii, shadows, spacing } from '@/theme';
import type { Order, OrderStatusStep } from '@/types';

function toOrder(detail: Awaited<ReturnType<typeof loadOrderByNumber>>): Order {
  return {
    id: detail.id,
    total: detail.total,
    itemCount: detail.itemCount,
    deliveryType: detail.deliveryType,
    paymentLabel: detail.paymentLabel,
    paymentStatus: (detail.paymentStatus as 'paid' | 'unpaid') || 'paid',
    createdAt: detail.createdAt,
    status: detail.status,
    storeName: detail.storeName,
    storeAddress: detail.storeAddress,
    openUntil: detail.openUntil,
    addressLine: detail.addressLine,
    riderName: detail.riderName ?? null,
    riderPhone: detail.riderPhone ?? null,
    waitingForRider: detail.waitingForRider ?? (!detail.riderName && detail.deliveryType !== 'pickup'),
    etaMinutes: 0,
    distanceKm: detail.deliveryDistanceKm ?? 0,
    productSubtotal: detail.productSubtotal,
    deliveryCharge: detail.deliveryCharge,
    serviceCharge: detail.serviceCharge,
    bfpCharge: detail.bfpCharge,
    discount: detail.discount,
    items: detail.items,
    steps: detail.steps.map(
      (step): OrderStatusStep => ({
        id: step.id,
        title: step.title,
        completed: step.completed,
        timeLabel: step.timeLabel || (step.completed ? 'Done' : '—'),
      }),
    ),
  };
}

export default function TrackOrderScreen() {
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<RootStackParamList, 'TrackOrder'>>();
  const { lastOrder } = useApp();
  const orderId = route.params?.orderId || lastOrder?.id || '';

  const [order, setOrder] = useState<Order | null>(lastOrder?.id === orderId ? lastOrder : null);
  const [tracking, setTracking] = useState<OrderTracking | null>(null);
  const [messages, setMessages] = useState<OrderMessage[]>([]);
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(Boolean(orderId));
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    if (!orderId) {
      setLoading(false);
      setError('No order selected.');
      return;
    }

    try {
      const detail = await loadOrderByNumber(orderId);
      setOrder(toOrder(detail));
      setError('');

      const [trackingResult, messagesResult] = await Promise.allSettled([
        loadOrderTracking(orderId),
        loadOrderMessages(orderId),
      ]);

      if (trackingResult.status === 'fulfilled') {
        setTracking(trackingResult.value);
      }
      if (messagesResult.status === 'fulfilled') {
        setMessages(messagesResult.value.messages || []);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not load order');
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void refresh();
    const id = setInterval(() => void refresh(), 12000);
    return () => clearInterval(id);
  }, [refresh]);

  const isPickup = order?.deliveryType === 'pickup';
  const rider = tracking?.rider ?? null;
  const riderName = rider?.name || order?.riderName || 'Rider';
  const riderPhone = rider?.phone?.trim() || order?.riderPhone?.trim() || '';
  const waitingForRider = Boolean(
    !isPickup && !rider && !order?.riderName,
  );
  const hasFreshGps = Boolean(
    rider &&
    !rider.stale &&
    typeof rider.latitude === 'number' &&
    typeof rider.longitude === 'number',
  );

  const callRider = () => {
    if (!riderPhone) {
      Alert.alert('Rider phone unavailable', 'The rider phone number is not available yet.');
      return;
    }
    void Linking.openURL(`tel:${riderPhone}`).catch(() => {
      Alert.alert('Unable to call', 'This device could not open the phone app.');
    });
  };

  const submitMessage = async () => {
    const body = messageText.trim();
    if (!body || sending) return;

    if (!rider) {
      Alert.alert('Rider not assigned', 'Chat will be available after a rider is assigned.');
      return;
    }

    try {
      setSending(true);
      const result = await sendOrderMessage(orderId, body);
      setMessages((current) => [...current, result.message]);
      setMessageText('');
    } catch (err: unknown) {
      Alert.alert('Message not sent', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 16) }]}>
      <ScreenHeader title="Track order" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {loading && !order ? (
          <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
        ) : null}

        {error ? <Text style={styles.warn}>{error}</Text> : null}

        {order ? (
          <>
            <View style={[styles.card, shadows.soft]}>
              <Text style={styles.title}>Order #{order.id}</Text>
              <Text style={styles.meta}>
                {order.storeName || 'Pharmacy'} · {formatMoney(order.total)} · {order.paymentLabel} (
                {order.paymentStatus ?? 'paid'})
              </Text>
              <Text style={styles.meta}>
                {isPickup ? 'Pickup' : 'Deliver to'}: {order.addressLine || order.storeAddress || '—'}
              </Text>
              <Text style={styles.meta}>Status: {tracking?.status || order.status || 'placed'}</Text>
            </View>

            {!isPickup ? (
              waitingForRider ? (
                <View style={[styles.card, shadows.soft]}>
                  <Text style={styles.title}>Waiting for rider assignment</Text>
                  <Text style={styles.meta}>
                    Your pharmacy will assign a rider soon. Rider GPS and chat will appear after assignment.
                  </Text>
                </View>
              ) : (
                <>
                  <View style={[styles.card, shadows.soft]}>
                    <Text style={styles.title}>{riderName}</Text>
                    <Text style={styles.meta}>Phone: {riderPhone || 'Not available'}</Text>
                    <Text style={styles.meta}>Vehicle: {rider?.vehicle || 'Not provided'}</Text>
                    <Text style={styles.meta}>
                      GPS: {hasFreshGps ? 'Live location received' : rider?.stale ? 'Location is stale' : 'Waiting for GPS update'}
                    </Text>
                    {rider?.recordedAt ? (
                      <Text style={styles.meta}>
                        Last GPS update: {new Date(rider.recordedAt).toLocaleString()}
                      </Text>
                    ) : null}
                  </View>

                  <TrackingMap
                    riderLatitude={hasFreshGps ? rider?.latitude : null}
                    riderLongitude={hasFreshGps ? rider?.longitude : null}
                    storeLatitude={tracking?.store.latitude ?? null}
                    storeLongitude={tracking?.store.longitude ?? null}
                    riderName={riderName}
                    gpsFresh={hasFreshGps}
                  />

                  <View style={[styles.card, shadows.soft]}>
                    <Text style={styles.title}>Chat with rider</Text>
                    {messages.length === 0 ? (
                      <Text style={styles.meta}>No messages yet. Send a message to your rider.</Text>
                    ) : (
                      messages.map((message) => (
                        <View
                          key={message.id}
                          style={[
                            styles.messageBubble,
                            message.senderRole === 'customer' ? styles.customerBubble : styles.riderBubble,
                          ]}
                        >
                          <Text style={styles.messageSender}>{message.senderName}</Text>
                          <Text style={styles.messageBody}>{message.body}</Text>
                          <Text style={styles.messageTime}>
                            {new Date(message.createdAt).toLocaleTimeString()}
                          </Text>
                        </View>
                      ))
                    )}

                    <View style={styles.chatComposer}>
                      <TextInput
                        value={messageText}
                        onChangeText={setMessageText}
                        placeholder="Type a message..."
                        placeholderTextColor={colors.textSecondary}
                        maxLength={500}
                        multiline
                        style={styles.chatInput}
                      />
                      <Pressable
                        onPress={() => void submitMessage()}
                        disabled={!messageText.trim() || sending}
                        style={[styles.sendButton, (!messageText.trim() || sending) && styles.sendDisabled]}
                      >
                        <Text style={styles.sendText}>{sending ? '...' : 'Send'}</Text>
                      </Pressable>
                    </View>
                    <Text style={styles.meta}>{messageText.length}/500 characters</Text>
                  </View>
                </>
              )
            ) : (
              <View style={[styles.card, shadows.soft]}>
                <Text style={styles.title}>Store pickup</Text>
                <Text style={styles.meta}>{order.storeAddress || order.addressLine}</Text>
                {order.openUntil ? <Text style={styles.meta}>Open until {order.openUntil}</Text> : null}
              </View>
            )}

            <OrderTimeline
              steps={order.steps}
              activeIndex={Math.max(0, order.steps.findIndex((step) => !step.completed))}
            />

            <View style={[styles.card, shadows.soft, { flexDirection: 'column', gap: 6 }]}>
              <Text style={styles.title}>Breakdown</Text>
              <Text style={styles.meta}>Products {formatMoney(order.productSubtotal ?? 0)}</Text>
              <Text style={styles.meta}>Delivery {formatMoney(order.deliveryCharge ?? 0)}</Text>
              <Text style={styles.meta}>Service {formatMoney(order.serviceCharge ?? 0)}</Text>
              {(order.bfpCharge ?? 0) > 0 ? (
                <Text style={styles.meta}>BFP {formatMoney(order.bfpCharge ?? 0)}</Text>
              ) : null}
              <Text style={styles.title}>Total {formatMoney(order.total)}</Text>
            </View>
          </>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        {!isPickup ? (
          <PrimaryButton
            label="Call Rider"
            onPress={callRider}
            disabled={waitingForRider || !riderPhone}
            style={{ flex: 1 }}
          />
        ) : null}
        <PrimaryButton
          label="Refresh"
          variant="outline"
          onPress={() => {
            setLoading(true);
            void refresh();
          }}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.xl, paddingBottom: 24, gap: 12 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
  },
  title: { fontWeight: '700', color: colors.text, fontSize: 16 },
  meta: { marginTop: 4, color: colors.textSecondary, fontSize: 13 },
  warn: { color: colors.danger, fontWeight: '600', marginTop: 12 },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
  },
  messageBubble: {
    maxWidth: '88%',
    borderRadius: radii.lg,
    padding: 10,
    marginTop: 10,
  },
  customerBubble: { alignSelf: 'flex-end', backgroundColor: colors.accentSoft },
  riderBubble: { alignSelf: 'flex-start', backgroundColor: colors.background },
  messageSender: { fontSize: 11, fontWeight: '700', color: colors.textSecondary },
  messageBody: { marginTop: 3, color: colors.text, fontSize: 14 },
  messageTime: { marginTop: 4, color: colors.textSecondary, fontSize: 10, textAlign: 'right' },
  chatComposer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 14 },
  chatInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 100,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
  },
  sendButton: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radii.lg,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: { opacity: 0.45 },
  sendText: { color: '#FFFFFF', fontWeight: '700' },
});
