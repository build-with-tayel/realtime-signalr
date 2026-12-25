import { StyleSheet, Text, View } from 'react-native';
import { orderStatuses, type OrderStatus } from '../types/orders';

type OrderProgressProps = {
  status: OrderStatus;
};

const labels: Record<OrderStatus, string> = {
  Placed: 'Placed',
  Preparing: 'Preparing',
  OnTheWay: 'On the way',
  Delivered: 'Delivered',
};

export function OrderProgress({ status }: OrderProgressProps) {
  const currentIndex = orderStatuses.indexOf(status);

  return (
    <View
      accessibilityLabel={`Order progress: ${labels[status]}`}
      accessibilityRole="progressbar"
      accessibilityValue={{
        min: 1,
        max: orderStatuses.length,
        now: currentIndex + 1,
        text: labels[status],
      }}
      style={styles.steps}
    >
      {orderStatuses.map((step, index) => {
        const complete = index <= currentIndex;

        return (
          <View key={step} style={styles.step}>
            <View style={[styles.bar, complete && styles.barComplete]} />
            <Text
              numberOfLines={1}
              style={[styles.label, complete && styles.labelComplete]}
            >
              {labels[step]}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  steps: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 20,
  },
  step: {
    flex: 1,
  },
  bar: {
    backgroundColor: '#dbeafe',
    borderRadius: 999,
    height: 8,
  },
  barComplete: {
    backgroundColor: '#2563eb',
  },
  label: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 8,
    textAlign: 'center',
  },
  labelComplete: {
    color: '#1e40af',
    fontWeight: '600',
  },
});
