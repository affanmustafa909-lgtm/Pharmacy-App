import Ionicons from 'react-native-vector-icons/Ionicons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '@/context/AppContext';
import { getLanguage, setLanguage, subscribeLanguage, t } from '@/i18n';
import {
  loadNotificationPreferences,
  loadNotifications,
  markNotificationsRead,
} from '@/lib/api';
import { openNotificationTarget } from '@/lib/notificationNavigation';
import {
  collectNewNotifications,
  emitInboxSync,
  notificationIcon,
  popupCopy,
  type PopupNotification,
} from '@/lib/notificationPopup';
import { setPushInboxRefreshListener } from '@/lib/pushNotifications';
import { colors, radii, shadows, spacing } from '@/theme';

const POLL_MS = 2500;
const VISIBLE_MS = 4800;
const MAX_QUEUE = 8;

export function NotificationBannerHost() {
  const insets = useSafeAreaInsets();
  const { isAuthenticated, refreshUnreadNotifications } = useApp();
  const [current, setCurrent] = useState<PopupNotification | null>(null);
  const [, setLangTick] = useState(getLanguage());
  const queueRef = useRef<PopupNotification[]>([]);
  const seenIdsRef = useRef(new Set<string>());
  const primedRef = useRef(false);
  const lastInboxKeyRef = useRef('');
  const showingRef = useRef(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentRef = useRef<PopupNotification | null>(null);
  const translateY = useRef(new Animated.Value(-140)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const hideCurrentRef = useRef<() => void>(() => undefined);
  const showNextRef = useRef<() => void>(() => undefined);

  const clearHideTimer = () => {
    if (hideTimer.current) {
      clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  };

  const showNext = useCallback(() => {
    if (showingRef.current) return;
    const next = queueRef.current.shift() || null;
    if (!next) {
      currentRef.current = null;
      setCurrent(null);
      return;
    }
    showingRef.current = true;
    currentRef.current = next;
    setCurrent(next);
    translateY.setValue(-140);
    opacity.setValue(0);
    Animated.parallel([
      Animated.timing(translateY, { toValue: 0, duration: 260, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }),
    ]).start();
    clearHideTimer();
    hideTimer.current = setTimeout(() => {
      hideCurrentRef.current();
    }, VISIBLE_MS);
  }, [opacity, translateY]);

  const hideCurrent = useCallback(() => {
    clearHideTimer();
    Animated.parallel([
      Animated.timing(translateY, { toValue: -140, duration: 220, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]).start(() => {
      showingRef.current = false;
      currentRef.current = null;
      setCurrent(null);
      showNextRef.current();
    });
  }, [opacity, translateY]);

  showNextRef.current = showNext;
  hideCurrentRef.current = hideCurrent;

  const enqueue = useCallback((items: PopupNotification[]) => {
    for (const item of items) {
      if (queueRef.current.some((queued) => queued.id === item.id)) continue;
      if (currentRef.current?.id === item.id) continue;
      queueRef.current.push(item);
    }
    if (queueRef.current.length > MAX_QUEUE) {
      queueRef.current = queueRef.current.slice(-MAX_QUEUE);
    }
    showNextRef.current();
  }, []);

  const syncInbox = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const payload = await loadNotifications();
      void refreshUnreadNotifications(payload.unreadCount ?? 0);
      const inboxKey = `${payload.unreadCount ?? 0}:${payload.notifications?.[0]?.id ?? ''}`;
      if (inboxKey !== lastInboxKeyRef.current) {
        lastInboxKeyRef.current = inboxKey;
        emitInboxSync();
      }
      const fresh = collectNewNotifications(
        payload.notifications ?? [],
        seenIdsRef.current,
        primedRef.current,
      );
      primedRef.current = true;
      if (fresh.length) enqueue(fresh);
    } catch {
      // Keep the last banner state; the next poll retries.
    }
  }, [enqueue, isAuthenticated, refreshUnreadNotifications]);

  useEffect(() => {
    const unsubscribe = subscribeLanguage(() => setLangTick(getLanguage()));
    return () => {
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      queueRef.current = [];
      seenIdsRef.current = new Set();
      primedRef.current = false;
      showingRef.current = false;
      setCurrent(null);
      return;
    }

    void loadNotificationPreferences()
      .then((payload) => {
        if (payload.preferredLanguage === 'ur' || payload.preferredLanguage === 'en') {
          if (payload.preferredLanguage !== getLanguage()) {
            void setLanguage(payload.preferredLanguage);
          }
        }
      })
      .catch(() => undefined);

    void syncInbox();
    const interval = setInterval(() => {
      void syncInbox();
    }, POLL_MS);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncInbox();
    });
    setPushInboxRefreshListener(() => {
      void syncInbox();
    });
    return () => {
      clearInterval(interval);
      sub.remove();
      setPushInboxRefreshListener(null);
      clearHideTimer();
    };
  }, [isAuthenticated, syncInbox]);

  if (!current) return null;

  const copy = popupCopy(current);
  const icon = notificationIcon(current.type) as React.ComponentProps<typeof Ionicons>['name'];

  return (
    <View pointerEvents="box-none" style={[styles.overlay, { paddingTop: Math.max(insets.top, 8) + 6 }]}>
      <Animated.View style={{ transform: [{ translateY }], opacity }}>
        <Pressable
          style={[styles.card, shadows.soft]}
          onPress={() => {
            void markNotificationsRead([current.id]).then(() => refreshUnreadNotifications());
            openNotificationTarget(current);
            hideCurrent();
          }}
        >
          <View style={styles.iconWrap}>
            <Ionicons name={icon} size={18} color={colors.accentDark} />
          </View>
          <View style={styles.copy}>
            <Text style={styles.kicker}>Hera Pharmacy</Text>
            <Text style={styles.title} numberOfLines={1}>
              {copy.title}
            </Text>
            <Text style={styles.body} numberOfLines={2}>
              {copy.body}
            </Text>
          </View>
          <Pressable
            accessibilityLabel={t('popup.dismiss')}
            hitSlop={10}
            onPress={(event) => {
              event.stopPropagation();
              hideCurrent();
            }}
            style={styles.close}
          >
            <Ionicons name="close" size={16} color={colors.textMuted} />
          </Pressable>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 100000,
    elevation: 1000,
    paddingHorizontal: spacing.lg,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1 },
  kicker: {
    color: colors.accentDark,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 1,
  },
  title: { color: colors.text, fontSize: 15, fontWeight: '800' },
  body: { color: colors.textSecondary, fontSize: 13, lineHeight: 18, marginTop: 2 },
  close: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.backgroundAlt,
  },
});
