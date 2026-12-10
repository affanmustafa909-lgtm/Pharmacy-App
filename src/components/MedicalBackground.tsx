import LinearGradient from 'react-native-linear-gradient';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { colors, gradients } from '@/theme';

/** Soft medical backdrop — sits behind content (no elevated zIndex). */
export function MedicalBackground() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient
        colors={[...gradients.medicalBackground]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.orbA} />
      <View style={styles.orbB} />
      <View style={styles.orbC} />
    </View>
  );
}

const styles = StyleSheet.create({
  orbA: {
    position: 'absolute',
    top: -60,
    right: -30,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(0,168,150,0.09)',
  },
  orbB: {
    position: 'absolute',
    top: '38%',
    left: -70,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(21,158,150,0.07)',
  },
  orbC: {
    position: 'absolute',
    bottom: 80,
    right: -40,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: colors.glassTint,
  },
});
