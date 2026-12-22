import Ionicons from 'react-native-vector-icons/Ionicons';
import React, { useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useApp } from '@/context/AppContext';
import { useToast } from '@/context/ToastContext';

export default function EditProfileScreen() {
  const insets = useSafeAreaInsets();
  const { user, updateProfile } = useApp();
  const { showToast } = useToast();

  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [city, setCity] = useState(user?.city ?? '');
  const [dateOfBirth, setDateOfBirth] = useState(user?.dateOfBirth ?? '');
  const [gender, setGender] = useState(user?.gender ?? '');
  const [allergies, setAllergies] = useState(user?.allergies ?? '');
  const [saving, setSaving] = useState(false);

  const field = (
    label: string,
    value: string,
    onChangeText: (value: string) => void,
    placeholder: string,
    keyboardType: TextInputProps['keyboardType'] = 'default',
    multiline = false,
  ) => (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#91A7A1"
        keyboardType={keyboardType}
        autoCapitalize={keyboardType === 'email-address' ? 'none' : 'sentences'}
        multiline={multiline}
        style={[styles.input, multiline && styles.multiline]}
      />
    </View>
  );

  const save = async () => {
    if (!name.trim() || !email.trim()) {
      showToast('Name and email are required.', 'warning');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      showToast('Please enter a valid email address.', 'warning');
      return;
    }

    setSaving(true);
    try {
      await updateProfile({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        city: city.trim(),
        dateOfBirth: dateOfBirth.trim(),
        gender: gender.trim(),
        allergies: allergies.trim(),
      });
      showToast('Your profile information has been saved.', 'success');
      // Return after the update succeeds.
      require('@/navigation/router').router.back();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Please try again.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Edit Profile" />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 24) + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.intro}>
          <View style={styles.introIcon}>
            <Ionicons name="person-outline" size={23} color="#087F75" />
          </View>
          <View style={styles.introText}>
            <Text style={styles.heading}>Personal information</Text>
            <Text style={styles.subtitle}>
              Keep your account details up to date.
            </Text>
          </View>
        </View>

        <View style={styles.form}>
          {field('FULL NAME', name, setName, 'Your full name')}
          {field('EMAIL ADDRESS', email, setEmail, 'name@example.com', 'email-address')}
          {field('PHONE NUMBER', phone, setPhone, '03XXXXXXXXX', 'phone-pad')}
          {field('CITY', city, setCity, 'Your city')}
          {field('DATE OF BIRTH', dateOfBirth, setDateOfBirth, 'YYYY-MM-DD')}
          {field('GENDER', gender, setGender, 'Enter gender')}
          {field('ALLERGIES', allergies, setAllergies, 'List known allergies', 'default', true)}
        </View>

        <PrimaryButton
          label="Save Changes"
          icon="checkmark-circle-outline"
          loading={saving}
          disabled={saving}
          onPress={save}
          style={styles.saveButton}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  content: { paddingHorizontal: 18, paddingTop: 18 },
  intro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    marginBottom: 20,
  },
  introIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#E2F6F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  introText: { flex: 1 },
  heading: { color: '#173F3A', fontSize: 19, fontWeight: '900' },
  subtitle: { color: '#718A84', fontSize: 12, marginTop: 4 },
  form: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCEDE8',
    borderRadius: 20,
    padding: 16,
  },
  field: { marginBottom: 15 },
  label: {
    color: '#607B77',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginBottom: 7,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#DCEBE7',
    borderRadius: 13,
    paddingHorizontal: 13,
    color: '#173F3A',
    backgroundColor: '#F8FCFA',
    fontSize: 14,
  },
  multiline: {
    minHeight: 78,
    textAlignVertical: 'top',
    paddingTop: 12,
  },
  saveButton: { marginTop: 20 },
});

