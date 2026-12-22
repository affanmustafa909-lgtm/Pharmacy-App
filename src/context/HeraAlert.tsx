import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

type AlertButton = {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
};

type AlertData = {
  title: string;
  message?: string;
  buttons: AlertButton[];
};

type Listener = (data: AlertData | null) => void;

const listeners = new Set<Listener>();

export const HeraAlert = {
  alert(title: string, message?: string, buttons?: AlertButton[]) {
    const data: AlertData = {
      title,
      message,
      buttons: buttons?.length ? buttons : [{ text: 'OK' }],
    };
    listeners.forEach((listener) => listener(data));
  },
};

export function HeraAlertHost() {
  const [alert, setAlert] = useState<AlertData | null>(null);

  useEffect(() => {
    const listener: Listener = setAlert;
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const close = () => setAlert(null);

  return (
    <Modal
      visible={!!alert}
      transparent
      animationType="fade"
      onRequestClose={close}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.accent} />
          <Text style={styles.title}>{alert?.title}</Text>
          {!!alert?.message && (
            <Text style={styles.message}>{alert.message}</Text>
          )}
          <View style={styles.actions}>
            {(alert?.buttons || []).map((button, index) => (
              <Pressable
                key={`${button.text}-${index}`}
                style={[
                  styles.button,
                  button.style === 'cancel' && styles.cancelButton,
                  button.style === 'destructive' && styles.dangerButton,
                ]}
                onPress={() => {
                  close();
                  button.onPress?.();
                }}
              >
                <Text
                  style={[
                    styles.buttonText,
                    button.style === 'cancel' && styles.cancelText,
                    button.style === 'destructive' && styles.dangerText,
                  ]}
                >
                  {button.text}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(16, 39, 35, 0.38)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 390,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 22,
    overflow: 'hidden',
    elevation: 15,
  },
  accent: {
    height: 4,
    backgroundColor: '#159E96',
    marginHorizontal: -22,
    marginTop: -22,
    marginBottom: 20,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: '#203532',
    marginBottom: 9,
  },
  message: {
    fontSize: 14,
    lineHeight: 21,
    color: '#60736F',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 9,
    marginTop: 22,
  },
  button: {
    minHeight: 43,
    paddingHorizontal: 17,
    borderRadius: 12,
    backgroundColor: '#159E96',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: '#F0F7F5',
  },
  dangerButton: {
    backgroundColor: '#D94B4B',
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  cancelText: {
    color: '#287A72',
  },
  dangerText: {
    color: '#FFFFFF',
  },
});
