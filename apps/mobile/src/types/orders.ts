export const orderStatuses = [
  'Placed',
  'Preparing',
  'OnTheWay',
  'Delivered',
] as const;

export type OrderStatus = (typeof orderStatuses)[number];

export type Order = {
  id: string;
  status: OrderStatus;
  updatedAt: string;
  version: number;
};
