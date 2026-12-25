# Realtime SignalR

Phase 05 of the real-time order tracking educational series explores ASP.NET Core SignalR, order-specific groups and automatic reconnection.

## Backend

Requires .NET SDK 11.0.101 or a compatible patch version.

From the repository root:

```bash
dotnet build apps/backend/OrderTracker.sln
dotnet run --project apps/backend/OrderTracker.csproj --launch-profile http
```

Check the API health:

```bash
curl http://localhost:5065/health
```

Open the repository root in VS Code and select **Backend: Debug API** to build and debug using the C# extension.

## Order model

Orders progress through Placed, Preparing, OnTheWay and Delivered. Each order carries an identifier, status, update timestamp and version.

## HTTP endpoints

| Method | Path | Purpose |
|---|---|---|
| POST | `/orders` | Create an order in the Placed state. |
| GET | `/orders/{id}` | Read the current snapshot. |
| POST | `/orders/{id}/advance` | Advance the order and notify its subscribers. |

Open [Swagger](http://localhost:5065/swagger) or [OpenAPI JSON](http://localhost:5065/openapi/v1.json) in Development or Staging.

## SignalR hub

Connect to `http://localhost:5065/hubs/orders` using a SignalR client.

| Method or event | Direction | Purpose |
|---|---|---|
| `JoinOrder(orderId)` | Client to server | Join `order:{id}` and receive the current snapshot as the invocation result. |
| `LeaveOrder(orderId)` | Client to server | Leave the order group. |
| `OrderStatusChanged(order)` | Server to client | Deliver a new order snapshot to subscribers. |

Register the event handler before joining. After reconnecting, invoke JoinOrder again to restore the subscription and read the current snapshot. Compare version numbers when applying snapshots because concurrent advances and the join response can arrive out of order. Delivered orders do not advance or trigger further events. Order state is stored in memory.

### Verify through Swagger

1. Start the backend and open Swagger.
2. Create an order and copy its ID.
3. Connect a SignalR client, register the OrderStatusChanged handler and invoke JoinOrder with that ID.
4. Advance the order in Swagger and observe the event.

Run the automated equivalent using Node.js from the repository root:

```bash
npm ci --prefix scripts
npm run smoke --prefix scripts
```

Set `API_BASE_URL` to use a different backend address. The script checks real hub subscriptions, event isolation, order lifecycle, leave/rejoin and reconnect snapshots.
