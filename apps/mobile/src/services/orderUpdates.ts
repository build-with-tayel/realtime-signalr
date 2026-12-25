import type { Order } from '../types/orders';

export function applyOrderUpdate(orders: Order[], updated: Order): Order[] {
  const index = orders.findIndex((order) => order.id === updated.id);
  if (index === -1 || updated.version <= orders[index].version) return orders;

  return orders.map((order, position) => position === index ? updated : order);
}
