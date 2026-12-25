import { useEffect, useRef, useState } from 'react';
import { config } from '../config';
import { createOrderHub, type ConnectionState } from '../services/orderHub';
import type { Order } from '../types/orders';

export function useOrderHub(orders: Order[], onOrderUpdated: (order: Order) => void) {
  const hub = useRef<ReturnType<typeof createOrderHub> | null>(null);
  const [connection, setConnection] = useState<ConnectionState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [subscriptionCount, setSubscriptionCount] = useState(0);
  const activeCount = orders.filter((order) => order.status !== 'Delivered').length;

  useEffect(() => {
    const client = createOrderHub(config.hubUrl, {
      onOrder: onOrderUpdated,
      onConnectionState: setConnection,
      onError: setError,
      onSubscriptionCount: setSubscriptionCount,
    });
    hub.current = client;
    return () => {
      hub.current = null;
      void client.stop().catch((error: unknown) => console.warn('SignalR shutdown failed', error));
    };
  }, [onOrderUpdated]);

  useEffect(() => {
    const activeIds = orders.filter((order) => order.status !== 'Delivered').map((order) => order.id);
    hub.current?.setOrderIds(activeIds);
  }, [orders, onOrderUpdated]);

  return { connection, error, activeCount, subscriptionCount };
}
