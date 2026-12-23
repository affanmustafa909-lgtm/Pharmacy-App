import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { HeraAlert as Alert } from '@/context/HeraAlert';
import { updateCustomerMedication } from '@/lib/api';

const FIELDS = [
  ['dosage', 'Dose (e.g. 500 mg)'],
  ['instructions', 'Instructions (e.g. after meal)'],
  ['purpose', 'Used for (fever, BP...)'],
  ['expiryDate', 'Expiry date (YYYY-MM-DD)'],
  ['startDate', 'Start date (YYYY-MM-DD)'],
  ['endDate', 'End date (YYYY-MM-DD)'],
  ['prescriber', 'Doctor name'],
  ['notes', 'Notes'],
];
const value = (item: any, k: string) =>
  String(item[k] ?? '').slice(0, k.endsWith('Date') ? 10 : 500);
const link = { color: '#087E75', fontWeight: '700' as const, fontSize: 12, paddingVertical: 4 };
const input = { borderWidth: 1, borderColor: '#D8EBE6', borderRadius: 12, padding: 10, color: '#204E49' };

export default function MedicationDetails({ item, onSaved }: { item: any; onSaved: () => unknown }) {
  const [form, setForm] = useState<Record<string, string> | null>(null);

  const save = async () => {
    if (!form) return;
    const data: Record<string, string | null> = {};
    for (const [k] of FIELDS) data[k] = k.endsWith('Date') ? form[k].trim() || null : form[k].trim();
    try {
      await updateCustomerMedication(item.id, data);
      setForm(null);
      await onSaved();
    } catch (error) {
      Alert.alert('Update failed', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  return (
    <View style={{ gap: 8 }}>
      {FIELDS.map(([k, label]) => value(item, k) && !form ? (
        <Text key={k} style={{ color: '#52716D', fontSize: 12 }}>{label.split(' (')[0]}: {value(item, k)}</Text>
      ) : null)}
      {form ? (
        <>
          {FIELDS.map(([k, label]) => (
            <TextInput key={k} style={input} placeholder={label} placeholderTextColor="#8AA5A1"
              value={form[k]} onChangeText={(v) => setForm({ ...form, [k]: v })} />
          ))}
          <Pressable onPress={() => void save()}><Text style={link}>Save details</Text></Pressable>
          <Pressable onPress={() => setForm(null)}><Text style={link}>Cancel</Text></Pressable>
        </>
      ) : (
        <Pressable onPress={() => setForm(Object.fromEntries(FIELDS.map(([k]) => [k, value(item, k)])))}>
          <Text style={link}>Add / edit details</Text>
        </Pressable>
      )}
    </View>
  );
}
