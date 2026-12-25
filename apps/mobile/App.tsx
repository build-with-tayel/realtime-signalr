import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
} from 'react-native';
import { OrderList } from './src/components/OrderList';
import { ConnectionBadge } from './src/components/ConnectionBadge';
import { config } from './src/config';
import { useOrderHub } from './src/hooks/useOrderHub';
import { createOrder } from './src/services/orders';
import type { Order } from './src/types/orders';
import { applyOrderUpdate } from './src/services/orderUpdates';

export default function App() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const updateOrder = useCallback((updated: Order) => {
    setOrders((current) => applyOrderUpdate(current, updated));
  }, []);

  const { connection, error: hubError, activeCount, subscriptionCount } = useOrderHub(orders, updateOrder);

  const handleCreateOrder = async () => {
    setIsCreating(true);
    setCreateError(null);

    try {
      const order = await createOrder();
      setOrders((current) => [order, ...current.filter((existing) => existing.id !== order.id)]);
    } catch (error) {
      setCreateError(
        error instanceof Error ? error.message : 'Could not create the order.',
      );
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      style={styles.screen}
      keyboardShouldPersistTaps="handled"
    >
      <StatusBar style="dark" />
      <Text style={styles.title}>Realtime SignalR</Text>
      <Text style={styles.apiUrl}>API: {config.apiBaseUrl}</Text>
      <Text style={styles.apiUrl}>Hub: {config.hubUrl}</Text>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: isCreating }}
        disabled={isCreating}
        onPress={handleCreateOrder}
        style={({ pressed }) => [
          styles.createButton,
          pressed && styles.createButtonPressed,
          isCreating && styles.createButtonDisabled,
        ]}
      >
        {isCreating ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <Text style={styles.createButtonText}>Create order</Text>
        )}
      </Pressable>

      {createError ? <Text style={styles.error}>{createError}</Text> : null}
      <ConnectionBadge
        connection={connection}
        activeCount={activeCount}
        subscriptionCount={subscriptionCount}
      />
      {hubError ? <Text style={styles.error}>{hubError}</Text> : null}
      <OrderList orders={orders} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: '#f8fafc',
  },
  content: {
    flexGrow: 1,
    paddingBottom: 48,
    paddingHorizontal: 24,
    paddingTop: 72,
  },
  title: {
    color: '#0f172a',
    fontSize: 32,
    fontWeight: '800',
    textAlign: 'center',
  },
  apiUrl: {
    color: '#64748b',
    fontSize: 15,
    marginTop: 8,
    textAlign: 'center',
  },
  createButton: {
    alignItems: 'center',
    backgroundColor: '#2563eb',
    borderRadius: 14,
    justifyContent: 'center',
    marginTop: 32,
    minHeight: 56,
    paddingHorizontal: 24,
  },
  createButtonPressed: {
    backgroundColor: '#1d4ed8',
  },
  createButtonDisabled: {
    opacity: 0.65,
  },
  createButtonText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
  },
  error: {
    color: '#b91c1c',
    marginTop: 12,
    textAlign: 'center',
  },
});
