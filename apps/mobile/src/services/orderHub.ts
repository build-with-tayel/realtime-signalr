import { HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr';
import type { Order } from '../types/orders';

export type ConnectionState = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

type Callbacks = {
  onOrder: (order: Order) => void;
  onConnectionState: (state: ConnectionState) => void;
  onError: (error: string | null) => void;
  onSubscriptionCount: (count: number) => void;
};

export function createOrderHub(hubUrl: string, callbacks: Callbacks) {
  const connection = new HubConnectionBuilder()
    .withUrl(hubUrl)
    .withAutomaticReconnect()
    .configureLogging(LogLevel.None)
    .build();

  const joined = new Set<string>();
  let desired = new Set<string>();
  let generation = 0;
  let stopped = false;
  let running = false;
  let pending = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  function clearSubscriptions() {
    joined.clear();
    if (!stopped) callbacks.onSubscriptionCount(0);
  }

  function clearRetry() {
    if (retryTimer !== undefined) {
      clearTimeout(retryTimer);
      retryTimer = undefined;
    }
  }

  function retry() {
    if (stopped || desired.size === 0 || retryTimer !== undefined) return;
    retryTimer = setTimeout(() => {
      retryTimer = undefined;
      requestSync();
    }, 3000);
  }

  function requestSync() {
    if (stopped) return;
    pending = true;
    if (!running) void reconcile();
  }

  // Serialize starts and group changes, including changes made while an invocation awaits.
  async function reconcile() {
    running = true;
    try {
      while (pending && !stopped) {
        pending = false;
        if (desired.size === 0) {
          clearRetry();
          await connection.stop();
          clearSubscriptions();
          if (!stopped) {
            callbacks.onConnectionState('idle');
            callbacks.onError(null);
          }
          continue;
        }

        if (connection.state === HubConnectionState.Disconnected) {
          callbacks.onConnectionState('connecting');
          await connection.start();
        }

        if (stopped || connection.state !== HubConnectionState.Connected) continue;
        const currentGeneration = generation;
        let subscriptionError: string | null = null;

        for (const id of joined) {
          if (desired.has(id)) continue;
          await connection.invoke('LeaveOrder', id);
          if (stopped || generation !== currentGeneration) break;
          joined.delete(id);
          callbacks.onSubscriptionCount(joined.size);
        }

        for (const id of desired) {
          if (stopped || generation !== currentGeneration) break;
          if (joined.has(id)) continue;
          try {
            const snapshot = await connection.invoke<Order>('JoinOrder', id);
            if (stopped || generation !== currentGeneration) break;
            joined.add(id);
            callbacks.onSubscriptionCount(joined.size);
            if (desired.has(id)) callbacks.onOrder(snapshot);
          } catch (error) {
            subscriptionError = error instanceof Error ? error.message : 'Could not join the order group.';
          }
        }

        if (!stopped && generation === currentGeneration) {
          callbacks.onConnectionState('connected');
          callbacks.onError(subscriptionError);
          if (subscriptionError) retry();
          else clearRetry();
        }
      }
    } catch (error) {
      if (!stopped) {
        if (connection.state === HubConnectionState.Disconnected) {
          callbacks.onConnectionState('disconnected');
        }
        callbacks.onError(error instanceof Error ? error.message : 'SignalR connection failed.');
        retry();
      }
    } finally {
      running = false;
      if (pending && !stopped) requestSync();
    }
  }

  connection.on('OrderStatusChanged', (order: Order) => {
    if (!stopped && desired.has(order.id)) callbacks.onOrder(order);
  });

  connection.onreconnecting(() => {
    generation++;
    clearSubscriptions();
    if (!stopped) callbacks.onConnectionState('reconnecting');
  });

  connection.onreconnected(() => {
    // A new connection has no membership in the previous connection's groups.
    generation++;
    clearSubscriptions();
    requestSync();
  });

  connection.onclose(() => {
    generation++;
    clearSubscriptions();
    if (!stopped && desired.size > 0) {
      callbacks.onConnectionState('disconnected');
      retry();
    }
  });

  return {
    setOrderIds(orderIds: string[]) {
      const next = new Set(orderIds);
      if (next.size === desired.size && [...next].every((id) => desired.has(id))) return;
      desired = next;
      requestSync();
    },
    async stop() {
      stopped = true;
      clearRetry();
      connection.off('OrderStatusChanged');
      await connection.stop();
    },
  };
}
