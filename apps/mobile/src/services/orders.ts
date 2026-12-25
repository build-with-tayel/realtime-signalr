import { config } from '../config';
import type { Order } from '../types/orders';

export async function createOrder(): Promise<Order> {
  const response = await fetch(`${config.apiBaseUrl}/orders`, {
    method: 'POST',
  });

  if (!response.ok) {
    throw new Error(`Could not create the order (${response.status}).`);
  }

  return response.json() as Promise<Order>;
}

