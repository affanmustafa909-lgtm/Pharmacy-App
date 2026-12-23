import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { updateFamilyProfile } from '@/lib/api';

const FIELDS = [
  ['dateOfBirth', 'Date of birth (YYYY-MM-DD)'],
  ['gender', 'Gender'],
  ['bloodGroup', 'Blood group (e.g. B+)'],
  ['phone', 'Phone'],
  ['heightCm', 'Height (cm)'],
  ['weightKg', 'Weight (kg)'],
  ['conditions', 'Medical conditions (sugar, BP...)'],
  ['emergencyName', 'Emergency contact name'],
  ['emergencyPhone', 'Emergency contact phone'],
  ['notes', 'Notes'],
];

export default function ProfileDetails({ item, onSaved }: { item: any; onSaved: () => unknown }) {
  const [form, setForm] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState(false);
  const fields = FIELDS.filter(([k]) => !item.isSelf || (k !== 'dateOfBirth' && k !== 'gender'));

  const open = () => setForm(Object.fromEntries(fields.map(([k]) =>
    [k, String(item[k] ?? '').slice(0, k === 'dateOfBirth' ? 10 : 1000)])));

  const save = async () => {
    if (!form) return;
    const data: any = { ...form };
    for (const k of ['heightCm', 'weightKg']) {
      data[k] = form[k].trim() ? Number(form[k]) : null;
      if (Number.isNaN(data[k])) return Alert.alert('Invalid value', 'Height and weight must be numbers.');
    }
    data.bloodGroup = form.bloodGroup.trim().toUpperCase();
    if (!item.isSelf) data.dateOfBirth = form.dateOfBirth.trim() || null;
    setBusy(true);
    try {
      await updateFamilyProfile(item.id, data);
      setForm(null);
      await onSaved();
    } catch (error) {
      Alert.alert('Update failed', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (!form) {
    return (
      <Pressable onPress={open}>
        <Text style={s.link}>Add details</Text>
      </Pressable>
    );
  }
  return (
    <View style={s.box}>
      {fields.map(([k, label]) => (
        <TextInput key={k} style={s.input} placeholder={label} placeholderTextColor="#8AA5A1"
          value={form[k]} onChangeText={(v) => setForm({ ...form, [k]: v })} />
      ))}
      <Pressable disabled={busy} onPress={save} style={s.button}>
        <Text style={s.buttonText}>{busy ? 'Saving...' : 'Save details'}</Text>
      </Pressable>
      <Pressable onPress={() => setForm(null)}>
        <Text style={s.link}>Cancel</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  box: { gap: 8, marginTop: 8 },
  link: { color: '#087E75', fontWeight: '700', fontSize: 12, paddingVertical: 6 },
  input: { backgroundColor: '#F5FBF9', borderWidth: 1, borderColor: '#D8EBE6', borderRadius: 12, paddingHorizontal: 13, paddingVertical: 10, color: '#204E49' },
  button: { backgroundColor: '#179E96', borderRadius: 12, paddingVertical: 11, alignItems: 'center' },
  buttonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
});
