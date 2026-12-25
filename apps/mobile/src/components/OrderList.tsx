import { StyleSheet, Text, View } from 'react-native';
import type { Order } from '../types/orders';
import { OrderProgress } from './OrderProgress';

type OrderListProps = {
  orders: Order[];
};

const statusLabels = {
  Placed: 'Placed',
  Preparing: 'Preparing',
  OnTheWay: 'On the way',
  Delivered: 'Delivered',
} as const;

export function OrderList({ orders }: OrderListProps) {
  if (orders.length === 0) {
    return <Text style={styles.empty}>Create an order to start the demo.</Text>;
  }

  return (
    <View style={styles.list}>
      {orders.map((order) => (
        <OrderCard key={order.id} order={order} />
      ))}
    </View>
  );
}

function OrderCard({ order }: { order: Order }) {
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.id}>{order.id}</Text>
        <Text style={styles.status}>{statusLabels[order.status]}</Text>
      </View>
      <Text style={styles.version}>Version {order.version}</Text>
      <OrderProgress status={order.status} />
    </View>
  );
}

const styles = StyleSheet.create({
  empty: {
    color: '#64748b',
    fontSize: 15,
    marginTop: 28,
    textAlign: 'center',
  },
  list: {
    gap: 16,
    marginTop: 24,
  },
  card: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  id: {
    color: '#0f172a',
    fontSize: 20,
    fontWeight: '800',
  },
  status: {
    color: '#1d4ed8',
    fontSize: 16,
    fontWeight: '700',
  },
  version: {
    color: '#64748b',
    fontSize: 13,
    marginTop: 8,
  },
});
