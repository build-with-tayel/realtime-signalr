import { StyleSheet, Text, View } from 'react-native';
import type { ConnectionState } from '../services/orderHub';

const labels: Record<ConnectionState, string> = {
  idle: 'Idle',
  connecting: 'Connecting',
  connected: 'Connected',
  reconnecting: 'Reconnecting',
  disconnected: 'Disconnected',
};

type Props = {
  connection: ConnectionState;
  activeCount: number;
  subscriptionCount: number;
};

export function ConnectionBadge({ connection, activeCount, subscriptionCount }: Props) {
  const connected = connection === 'connected';
  const status = connected && subscriptionCount < activeCount ? 'Subscribing' : labels[connection];
  return (
    <View style={styles.container} accessibilityLiveRegion="polite">
      <View style={styles.row}>
        <Text style={styles.label}>SignalR</Text>
        <Text style={[
          styles.badge,
          connected && subscriptionCount === activeCount && styles.connected,
          (connection === 'reconnecting' || status === 'Subscribing') && styles.pending,
          connection === 'disconnected' && styles.disconnected,
        ]}>
          {status}
        </Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.detail}>Connections: {connected ? 1 : 0}</Text>
        <Text style={styles.detail}>Groups: {subscriptionCount}/{activeCount}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#eff6ff',
    borderColor: '#bfdbfe',
    borderWidth: 1,
    borderRadius: 16,
    gap: 12,
    marginTop: 20,
    padding: 16,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  label: {
    color: '#1e3a8a',
    fontSize: 16,
    fontWeight: '700',
  },
  badge: {
    backgroundColor: '#e2e8f0',
    borderRadius: 16,
    color: '#334155',
    fontSize: 13,
    fontWeight: '700',
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  connected: {
    backgroundColor: '#dcfce7',
    color: '#166534',
  },
  pending: {
    backgroundColor: '#fef3c7',
    color: '#92400e',
  },
  disconnected: {
    backgroundColor: '#fee2e2',
    color: '#991b1b',
  },
  detail: {
    color: '#475569',
    fontSize: 14,
  },
});
