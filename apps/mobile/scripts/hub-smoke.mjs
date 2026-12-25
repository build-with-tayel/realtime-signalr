import assert from 'node:assert/strict';
import net from 'node:net';
import { createOrderHub } from '../src/services/orderHub.ts';
import { applyOrderUpdate } from '../src/services/orderUpdates.ts';

const baseUrl = new URL(process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:5065');
assert.equal(baseUrl.protocol, 'http:', 'The local smoke proxy expects HTTP.');

async function request(path, method = 'GET', status = 200) {
  const response = await fetch(new URL(path, baseUrl), { method, signal: AbortSignal.timeout(5000) });
  assert.equal(response.status, status);
  return response.json();
}

async function waitFor(predicate, description) {
  const deadline = Date.now() + 15000;
  while (!predicate()) {
    if (Date.now() >= deadline) throw new Error(`Timed out: ${description}`);
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

const first = await request('/orders', 'POST', 201);
const second = await request('/orders', 'POST', 201);

// Interrupt the client's transport without restarting the in-memory backend.
const sockets = new Set();
let blocked = false;
const proxy = net.createServer((client) => {
  if (blocked) {
    client.destroy();
    return;
  }
  const upstream = net.connect(Number(baseUrl.port || 80), baseUrl.hostname);
  sockets.add(client);
  sockets.add(upstream);
  client.on('error', () => upstream.destroy());
  upstream.on('error', () => client.destroy());
  client.on('close', () => {
    sockets.delete(client);
    upstream.destroy();
  });
  upstream.on('close', () => {
    sockets.delete(upstream);
    client.destroy();
  });
  client.pipe(upstream);
  upstream.pipe(client);
});

await new Promise((resolve, reject) => {
  proxy.once('error', reject);
  proxy.listen(0, '127.0.0.1', resolve);
});

let orders = [first, second];
let state = 'idle';
let subscriptions = 0;
let error = null;
const client = createOrderHub(`http://127.0.0.1:${proxy.address().port}/hubs/orders`, {
  onOrder: (updated) => {
    orders = applyOrderUpdate(orders, updated);
    client.setOrderIds(orders.filter((order) => order.status !== 'Delivered').map((order) => order.id));
  },
  onConnectionState: (next) => { state = next; },
  onSubscriptionCount: (count) => { subscriptions = count; },
  onError: (message) => { error = message; },
});

try {
  client.setOrderIds(orders.map((order) => order.id));
  await waitFor(() => state === 'connected' && subscriptions === 2, 'two groups on one connection');

  const preparing = await request(`/orders/${first.id}/advance`, 'POST');
  await waitFor(() => orders[0].version === 1, 'first order progress');
  assert.deepEqual(orders, [preparing, second]);
  assert.equal(applyOrderUpdate(orders, first), orders, 'ignore stale snapshots');

  blocked = true;
  for (const socket of sockets) socket.destroy();
  await waitFor(() => state === 'reconnecting' && subscriptions === 0, 'lost connection');
  const onTheWay = await request(`/orders/${first.id}/advance`, 'POST');
  blocked = false;
  await waitFor(() => state === 'connected' && subscriptions === 2 && orders[0].version === 2, 'restored groups and missed update');
  assert.deepEqual(orders[0], onTheWay);

  const delivered = await request(`/orders/${first.id}/advance`, 'POST');
  await waitFor(() => orders[0].status === 'Delivered' && subscriptions === 1, 'delivered group removed');
  assert.deepEqual(orders, [delivered, second]);
  for (const status of ['Preparing', 'OnTheWay', 'Delivered']) {
    await request(`/orders/${second.id}/advance`, 'POST');
    await waitFor(() => orders[1].status === status, `second order ${status}`);
  }
  await waitFor(() => state === 'idle' && subscriptions === 0, 'final connection closed');
  assert.equal(error, null);
  console.log('Mobile SignalR smoke passed: progress, group isolation, reconnect, stale versions and cleanup.');
} finally {
  await client.stop();
  for (const socket of sockets) socket.destroy();
  await new Promise((resolve) => proxy.close(resolve));
}
