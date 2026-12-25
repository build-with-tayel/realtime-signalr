# ADR 001: Use ASP.NET Core SignalR

**Status:** Accepted

## Context

The order tracker needs live status updates for multiple active orders, targeted subscriptions, and recovery after interrupted connections.

## Decision

Use a strongly typed SignalR hub at `/hubs/orders` with one client connection and groups named `order:{id}`. Keep order creation and advancement on HTTP endpoints. Return the current versioned snapshot when a client joins and broadcast `OrderStatusChanged` after an advance.

## Consequences

SignalR handles transport negotiation, hub invocation and automatic reconnection. The app restores group membership and filters stale snapshots. The demo keeps state in one process; production scale-out needs shared order state, authorization and a suitable SignalR backplane or managed service.
