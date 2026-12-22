import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type ToastType = 'success' | 'error' | 'warning' | 'info';

type ToastContextValue = {
  showToast: (message: string, type?: ToastType) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ message, type });
    timer.current = setTimeout(() => setToast(null), 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const accent = toast?.type === 'success'
    ? '#159E75'
    : toast?.type === 'error'
      ? '#D94B4B'
      : toast?.type === 'warning'
        ? '#D99527'
        : '#159E96';

  return (
    <ToastContext.Provider value={{ showToast }}>
      <View style={styles.root}>
        {children}
        {toast ? (
          <View
            pointerEvents="none"
            style={[styles.position, { top: insets.top + 8 }]}
          >
            <View style={[styles.toast, { borderLeftColor: accent }]}>
              <View style={[styles.dot, { backgroundColor: accent }]} />
              <Text style={styles.message}>{toast.message}</Text>
            </View>
          </View>
        ) : null}
      </View>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used inside ToastProvider');
  }
  return context;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  position: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 99999,
    elevation: 999,
  },
  toast: {
    minHeight: 54,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderLeftWidth: 5,
    paddingHorizontal: 15,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 8,
    shadowColor: '#000000',
    shadowOpacity: 0.13,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
  },
  dot: { width: 9, height: 9, borderRadius: 5, marginRight: 11 },
  message: {
    flex: 1,
    color: '#203532',
    fontSize: 14,
    fontWeight: '600',
  },
});
