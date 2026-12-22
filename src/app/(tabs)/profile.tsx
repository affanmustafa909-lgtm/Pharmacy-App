import Ionicons from 'react-native-vector-icons/Ionicons';
import { router } from '@/navigation/router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassCard } from '@/components/glass';
import { useApp } from '@/context/AppContext';
import { colors, radii, spacing, shadows } from '@/theme';

const MENU_SECTIONS = [
  {
    title: 'YOUR ACCOUNT',
    items: [
      { label: 'My orders', icon: 'receipt-outline' as const, href: '/orders' },
      { label: 'Account settings', icon: 'settings-outline' as const, href: '/account-settings' },
      { label: 'My reviews', icon: 'star-outline' as const, href: '/reviews' },
    ],
  },
  {
    title: 'HEALTH & WELLNESS',
    items: [
      { label: 'Prescriptions', icon: 'document-text-outline' as const, href: '/prescriptions' },
      { label: 'Family Healthcare', icon: 'people-outline' as const, href: '/family' },
      { label: 'Reminders', icon: 'alarm-outline' as const, href: '/reminders' },
      { label: 'Subscriptions', icon: 'repeat-outline' as const, href: '/subscriptions' },
      { label: 'Medicine Cabinet', icon: 'medkit-outline' as const, href: '/medicine-cabinet' },
      { label: 'Favorites', icon: 'heart-outline' as const, href: '/favorites' },
      { label: 'Notifications', icon: 'notifications-outline' as const, href: '/notifications' },
      { label: 'Notification settings', icon: 'options-outline' as const, href: '/notification-settings' },
    ],
  },
  {
    title: 'LOCATION & SUPPORT',
    items: [
      { label: 'Addresses', icon: 'location-outline' as const, href: '/addresses' },
      { label: 'Nearby pharmacies', icon: 'business-outline' as const, href: '/pharmacies' },
      { label: 'Help & support', icon: 'help-circle-outline' as const, href: '/(tabs)/ai' },
    ],
  },
];

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { favorites, lastOrder, user, orderCount, selectedAddressId, addresses, signOut } = useApp();

  const home = addresses.find((item) => item.id === selectedAddressId) ?? addresses[0] ?? {
    id: '',
    label: 'Address',
    line: 'Add an address at checkout',
  };

  const initials = (user?.name ?? 'H')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 12, paddingBottom: 140 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.heading}>
        <View>
          <Text style={styles.eyebrow}>YOUR HERA ACCOUNT</Text>
          <Text style={styles.title}>My Profile</Text>
          <Text style={styles.subtitle}>Manage your account and health essentials.</Text>
        </View>
        <View style={styles.headingIcon}>
          <Ionicons name="person-outline" size={21} color={colors.primary} />
        </View>
      </View>

      <GlassCard intensity="strong" style={styles.profileCard}>
        <View style={styles.avatarWrap}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={styles.onlineDot} />
        </View>
        <View style={styles.identity}>
          <Text style={styles.name} numberOfLines={1}>
            {user?.name ?? 'Loading...'}
          </Text>
          {!!user?.email && (
            <Text style={styles.meta} numberOfLines={1}>{user.email}</Text>
          )}
          {!!(user?.phone || user?.city) && (
            <View style={styles.contactRow}>
              <Ionicons name="call-outline" size={13} color={colors.textSecondary} />
              <Text style={styles.meta}>{user?.phone || user?.city}</Text>
            </View>
          )}
          <View style={styles.memberPill}>
            <Ionicons name="shield-checkmark" size={12} color={colors.accentDark} />
            <Text style={styles.memberText}>HERA ACCOUNT</Text>
          </View>
        </View>
        <Ionicons name="person-circle-outline" size={22} color={colors.textMuted} />
      </GlassCard>

      <View style={styles.editProfileHeader}>
        <View>
          <Text style={styles.sectionTitle}>PERSONAL INFORMATION</Text>
          <Text style={styles.editHint}>Manage your personal account details.</Text>
        </View>
        <Pressable
          style={styles.editProfileButton}
          onPress={() => router.push('/edit-profile')}
        >
          <Ionicons name="create-outline" size={17} color="#087F75" />
          <Text style={styles.editProfileButtonText}>Edit Profile</Text>
          <Ionicons name="chevron-forward" size={17} color="#087F75" />
        </Pressable>
      </View>
      <View style={styles.statsCard}>
        <View style={styles.stat}>
          <View style={[styles.statIcon, { backgroundColor: '#E8F5FF' }]}>
            <Ionicons name="heart" size={17} color="#3984C6" />
          </View>
          <Text style={styles.statValue}>{favorites.length}</Text>
          <Text style={styles.statLabel}>Favorites</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.stat}>
          <View style={[styles.statIcon, { backgroundColor: '#E3F7F1' }]}>
            <Ionicons name="cube" size={17} color={colors.primary} />
          </View>
          <Text style={styles.statValue}>{lastOrder ? 1 : Math.min(orderCount, 9)}</Text>
          <Text style={styles.statLabel}>Orders</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.stat}>
          <View style={[styles.statIcon, { backgroundColor: '#FFF2E5' }]}>
            <Ionicons name="location" size={17} color="#D68A35" />
          </View>
          <Text style={styles.statValue}>{addresses.length}</Text>
          <Text style={styles.statLabel}>Addresses</Text>
        </View>
      </View>

      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>DELIVERY ADDRESS</Text>
        <Pressable onPress={() => router.push('/addresses' as never)} hitSlop={8}>
          <Text style={styles.editText}>Manage</Text>
        </Pressable>
      </View>

      <Pressable onPress={() => router.push('/addresses' as never)}>
        <GlassCard intensity="strong" style={styles.addressCard}>
          <View style={styles.addressIcon}>
            <Ionicons name="home" size={19} color={colors.primary} />
          </View>
          <View style={styles.addressInfo}>
            <Text style={styles.addressLabel}>{home.label}</Text>
            <Text style={styles.addressLine} numberOfLines={2}>{home.line}</Text>
          </View>
          <Ionicons name="chevron-forward" size={19} color={colors.textMuted} />
        </GlassCard>
      </Pressable>

      {MENU_SECTIONS.map((section) => (
        <View key={section.title} style={styles.menuSection}>
          <Text style={styles.sectionTitle}>{section.title}</Text>
          <GlassCard intensity="strong" padded={false} style={styles.menuCard}>
            {section.items.map((item, index) => (
              <Pressable
                key={item.label}
                onPress={() => router.push(item.href as never)}
                style={[
                  styles.menuItem,
                  index < section.items.length - 1 && styles.menuBorder,
                ]}
              >
                <View style={styles.menuLeft}>
                  <View style={styles.menuIcon}>
                    <Ionicons name={item.icon} size={18} color={colors.primary} />
                  </View>
                  <Text style={styles.menuLabel}>{item.label}</Text>
                </View>
                <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
              </Pressable>
            ))}
          </GlassCard>
        </View>
      ))}

      <GlassCard intensity="strong" padded={false} style={styles.accountActions}>
        <Pressable style={styles.menuItem} onPress={() => signOut()}>
          <View style={styles.menuLeft}>
            <View style={styles.logoutIcon}>
              <Ionicons name="log-out-outline" size={18} color={colors.danger} />
            </View>
            <Text style={[styles.menuLabel, { color: colors.danger }]}>Sign out</Text>
          </View>
          <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
        </Pressable>
        <View style={styles.menuBorder} />
        <Pressable style={styles.menuItem} onPress={() => signOut()}>
          <View style={styles.menuLeft}>
            <View style={styles.menuIcon}>
              <Ionicons name="swap-horizontal-outline" size={18} color={colors.text} />
            </View>
            <Text style={styles.menuLabel}>Switch account</Text>
          </View>
          <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
        </Pressable>
      </GlassCard>

      <Text style={styles.footer}>HERA PHARMACY  Ã¢â‚¬Â¢  YOUR HEALTH, OUR CARE</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  editProfileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 23,
    marginBottom: 12,
  },
  editHint: { color: '#718A84', fontSize: 11, marginTop: 5 },
  editProfileButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E2F6F0',
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 12,
  },
  editProfileButtonText: {
    color: '#087F75',
    fontSize: 12,
    fontWeight: '800',
  },
  screen: { flex: 1, backgroundColor: 'transparent' },
  content: { paddingHorizontal: 18 },
  heading: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', marginBottom: 20,
  },
  eyebrow: {
    color: '#078F83', fontSize: 10, fontWeight: '900',
    letterSpacing: 1.7, marginBottom: 6,
  },
  title: { fontSize: 30, fontWeight: '900', letterSpacing: -0.8, color: '#173F3A' },
  subtitle: { color: '#718A84', fontSize: 13, marginTop: 5 },
  headingIcon: {
    width: 48, height: 48, borderRadius: 17,
    backgroundColor: '#DFF5EF', alignItems: 'center', justifyContent: 'center',
  },
  profileCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    paddingVertical: 21, paddingHorizontal: 16,
    borderRadius: 23, backgroundColor: '#FFFFFF',
    borderWidth: 1, borderColor: '#DCEDE8', elevation: 3,
  },
  avatarWrap: { position: 'relative' },
  avatar: {
    width: 68, height: 68, borderRadius: 23,
    backgroundColor: '#DDF5EF', borderWidth: 1, borderColor: '#C8EAE2',
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { fontSize: 24, fontWeight: '900', color: '#087F75' },
  onlineDot: {
    position: 'absolute', right: -2, bottom: 1,
    width: 15, height: 15, borderRadius: 8,
    backgroundColor: '#19B68B', borderWidth: 2, borderColor: '#FFFFFF',
  },
  identity: { flex: 1, minWidth: 0 },
  name: { fontSize: 19, fontWeight: '900', color: '#173F3A' },
  meta: { color: '#718A84', fontSize: 12, marginTop: 5 },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  memberPill: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start',
    gap: 5, marginTop: 9, paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 20, backgroundColor: '#E2F6F0',
  },
  memberText: { fontSize: 9, fontWeight: '900', color: '#087F75', letterSpacing: 0.7 },
  statsCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#FFFFFF', borderRadius: 23,
    paddingVertical: 18, marginTop: 17,
    borderWidth: 1, borderColor: '#DCEDE8', elevation: 3,
  },
  stat: { flex: 1, alignItems: 'center', gap: 5 },
  statIcon: {
    width: 39, height: 39, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center', marginBottom: 3,
  },
  statValue: { fontSize: 21, fontWeight: '900', color: '#173F3A' },
  statLabel: { fontSize: 11, color: '#718A84', fontWeight: '700' },
  statDivider: { width: 1, height: 55, backgroundColor: '#E1EEEA' },
  sectionHeading: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', marginTop: 25,
    marginBottom: 12, paddingHorizontal: 2,
  },
  sectionTitle: {
    color: '#78928C', fontSize: 10, fontWeight: '900', letterSpacing: 1.3,
  },
  editText: { color: '#078F83', fontWeight: '800', fontSize: 13 },
  addressCard: {
    flexDirection: 'row', alignItems: 'center', gap: 13,
    paddingVertical: 17, paddingHorizontal: 15,
    borderRadius: 21, backgroundColor: '#FFFFFF',
    borderWidth: 1, borderColor: '#DCEDE8', elevation: 2,
  },
  addressIcon: {
    width: 46, height: 46, borderRadius: 16,
    backgroundColor: '#E2F6F0', alignItems: 'center', justifyContent: 'center',
  },
  addressInfo: { flex: 1 },
  addressLabel: { color: '#173F3A', fontWeight: '900', fontSize: 15 },
  addressLine: { color: '#718A84', fontSize: 12, marginTop: 5, lineHeight: 18 },
  menuSection: { marginTop: 25 },
  menuCard: {
    marginTop: 11, borderRadius: 22,
    backgroundColor: '#FFFFFF', borderWidth: 1,
    borderColor: '#DCEDE8', elevation: 2,
  },
  menuItem: {
    minHeight: 66, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', paddingHorizontal: 15, paddingVertical: 11,
  },
  menuBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E1EEEA' },
  menuLeft: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  menuIcon: {
    width: 41, height: 41, borderRadius: 14,
    backgroundColor: '#E5F6F1', alignItems: 'center', justifyContent: 'center',
  },
  menuLabel: { color: '#244D47', fontSize: 14, fontWeight: '700' },
  accountActions: {
    marginTop: 25, borderRadius: 22, backgroundColor: '#FFFFFF',
    borderWidth: 1, borderColor: '#DCEDE8', elevation: 2,
  },
  logoutIcon: {
    width: 41, height: 41, borderRadius: 14,
    backgroundColor: '#FDECEC', alignItems: 'center', justifyContent: 'center',
  },
  footer: {
    textAlign: 'center', color: '#8AA19B', fontSize: 10,
    fontWeight: '800', letterSpacing: 1, marginTop: 28, marginBottom: 12,
  },
});






