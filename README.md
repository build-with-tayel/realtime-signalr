# Realtime SignalR

Phase 05 of the real-time order tracking educational series explores ASP.NET Core SignalR, order-specific groups and automatic reconnection.

ASP.NET Core SignalR is a high-level real-time messaging library that provides a hub protocol over several transports. It prefers WebSockets during transport negotiation and can fall back to Server-Sent Events or long polling when supported by the client, server and network.

## Real-time series

Follow the same order-tracking demo across eight techniques.

- [01 · Short polling](https://github.com/build-with-tayel/realtime-short-polling/blob/dev/README.md)
- [02 · Long polling](https://github.com/build-with-tayel/realtime-long-polling/blob/dev/README.md)
- [03 · Server-Sent Events](https://github.com/build-with-tayel/realtime-sse/blob/dev/README.md)
- [04 · WebSockets](https://github.com/build-with-tayel/realtime-websockets/blob/dev/README.md)
- **05 · SignalR (current)**
- [06 · Azure Web PubSub](https://github.com/build-with-tayel/realtime-managed-pubsub/blob/dev/README.md)
- [07 · gRPC streaming](https://github.com/build-with-tayel/realtime-gRPC/blob/dev/README.md)
- [08 · WebTransport](https://github.com/build-with-tayel/realtime-web-transport/blob/dev/README.md)

## Architecture

The app maintains one SignalR connection for all active orders. HTTP commands update the order store, and the typed hub context broadcasts the new snapshot to the corresponding group.

```mermaid
flowchart LR
    Mobile["Expo mobile app"] -->|"POST /orders"| API["Order endpoints"]
    Swagger["Swagger"] -->|"POST /orders/{id}/advance"| API
    API --> Store["In-memory order store"]
    API -->|"IHubContext"| Hub["OrderHub"]
    Mobile <-->|"SignalR /hubs/orders"| Hub
    Hub --> G1["order:ORD-0001"]
    Hub --> G2["order:ORD-0002"]
    G1 -->|"OrderStatusChanged"| Mobile
    G2 -->|"OrderStatusChanged"| Mobile
```

Read the [architecture decision record](docs/adr-001-use-signalr.md).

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

### Order update sequence

```mermaid
sequenceDiagram
    participant App as Expo app
    participant API as HTTP endpoints
    participant Hub as SignalR hub
    participant Store as Order store
    participant Swagger

    App->>API: POST /orders
    API->>Store: Create order
    API-->>App: 201 Created, version 0
    App->>Hub: SignalR negotiate and connect
    App->>Hub: JoinOrder(orderId)
    Hub->>Store: Read current order
    Hub-->>App: Current snapshot
    Swagger->>API: POST /orders/id/advance
    API->>Store: Advance order and version
    API->>Hub: Broadcast to order group
    Hub-->>App: OrderStatusChanged(order)
    API-->>Swagger: 200 OK
    App->>App: Apply newer snapshot
    Note over App,Hub: Repeat until Delivered, then leave or close
```

On reconnection, the app joins every active group again and receives its current snapshot. If an update arrives while a join completes, version comparison prevents a stale response replacing newer state.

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

Set `API_BASE_URL` to use a different backend address. Set `DEPLOY_ENVIRONMENT` to `dev`, `staging` or `prod` to also verify environment-specific Swagger and OpenAPI visibility. The script checks real hub subscriptions, event isolation, order lifecycle, leave/rejoin and reconnect snapshots.

## Backend tests

```bash
dotnet test apps/backend/OrderTracker.sln
```

The xUnit tests cover the order lifecycle, concurrent advances, missing orders, group isolation and rejoining after a new connection. The integration tests use the SignalR .NET client with the in-process test server.

## Mobile

The Expo SDK 58 TypeScript app uses a single SignalR connection for the active orders on the screen. Each order has its own group subscription. The app registers its event handler before joining, applies newer order versions and rejoins its active groups after reconnecting. Delivered orders leave their groups; when all orders are delivered, the app closes the connection.

From the repository root:

```bash
cd apps/mobile
npm ci
cp .env.example .env.local
npx expo start
```

The default URL in the example file is for the iOS simulator. For Android emulators use `http://10.0.2.2:5065`. For physical devices use the backend computer's LAN IP and bind the backend to a reachable interface.

Create an order in the app and advance it in Swagger to observe its status and progress.

## Mobile verification

The connection badge reports the live hub connection and the number of subscribed groups versus active orders. After the final order is delivered the badge returns to Idle, with zero connections and groups.

Run the mobile client's progress and reconnection smoke check against a local backend:

```bash
npm ci --prefix apps/mobile
EXPO_PUBLIC_API_URL=http://127.0.0.1:5065 npm run smoke:hub --prefix apps/mobile
```

This checks the actual subscription service and versioned order update logic, including a forced transport interruption, rejoining and final cleanup.

## Demo walkthrough

1. Start the API and mobile app using the commands above. Open Swagger at `http://localhost:5065/swagger`.
2. Create two orders on the mobile app. The badge should show Connected, one connection and two subscribed groups.
3. Copy the first order's ID from its card. In Swagger, expand `POST /orders/{id}/advance`, select **Try it out**, enter the ID and execute.
4. Observe that only the first card changes to Preparing and version 1. Advance it to On the way and Delivered. Its group count drops while the second order remains active.
5. Advance the second order through all remaining statuses. When it reaches Delivered, the badge returns to Idle with zero connections and groups.
6. Run the mobile hub smoke check to demonstrate forced transport interruption and recovery of a missed status update without restarting the backend.

## Trade-offs and comparison

### Pros

| Advantage | What it means |
|---|---|
| Automatic transport negotiation | SignalR selects a compatible transport and can fall back to SSE or long polling when WebSockets are unavailable. |
| High-level hub abstraction | Named remote method calls, broadcasting, groups and user targeting simplify message routing and connection management. |
| Reconnection support | Compatible clients can enable automatic reconnection. Optional stateful reconnect buffers and acknowledges messages to recover from brief interruptions when enabled on both endpoints. [Configuration](https://learn.microsoft.com/en-us/aspnet/core/signalr/configuration) |
| ASP.NET Core integration | Hubs integrate with authentication, authorization, dependency injection and logging. JSON is the default serialization format, with MessagePack available for compatible clients. |
| Managed scaling | Azure SignalR Service can handle persistent client connections and message fan-out, reducing the connection-management burden on application servers. [Hosting and scaling](https://learn.microsoft.com/en-us/aspnet/core/signalr/scale) |

### Cons

| Disadvantage | What it means |
|---|---|
| Server framework dependency | The ASP.NET Core server implementation ties the hub layer to .NET. Client support includes .NET, JavaScript, Java and Swift, with feature availability varying by platform. Other languages may require community libraries. [Client feature support](https://learn.microsoft.com/en-us/aspnet/core/signalr/client-features) |
| Additional protocol overhead | Negotiation, hub message framing, serialization and routing add work relative to a minimal raw WebSocket implementation. |
| Stateful scale-out | Persistent connections and buffers consume server resources. Multi-instance deployments generally require session affinity and a backplane such as Redis, or Azure SignalR Service. Redis fan-out capacity and network latency need monitoring. [Hosting and scaling](https://learn.microsoft.com/en-us/aspnet/core/signalr/scale) |
| Limited message recovery | Automatic reconnect restores connectivity. Stateful reconnect can recover buffered messages during brief interruptions. Durable delivery, replay across server restarts and application-level ordering require persistent storage and explicit recovery logic. |
| Regional deployment and observability | Multi-region routing and failover require infrastructure design. SignalR provides logging, metrics and tracing, while transport selection, reconnect behavior and end-to-end delivery latency may require additional instrumentation. [Diagnostics](https://learn.microsoft.com/en-us/aspnet/core/signalr/diagnostics) |

### Connection count versus application responsibility

| Approach | Idle transport behavior in these demos | Update delivery | Application responsibility |
|---|---|---|---|
| Short polling | 30 HTTP requests/min per active order (2-second interval) | Next poll | Interval, conditional requests and version checks |
| Long polling | About 2.4 completed waits/min per unchanged order (25-second timeout) | Held request completes on change | Wait lifecycle, cancellation and version checks |
| SSE | Persistent HTTP event stream per active order | Server pushes an event | Stream parsing, event identity and reconnect |
| Raw WebSockets | One socket per active order in Phase 04 | Bidirectional messages | Message protocol, subscription routing, queue and reconnect |
| SignalR | One logical connection per active mobile app and one group per active order | Typed hub event | Group membership, order versions, authorization and recovery |

These rates are illustrative idle workloads, excluding setup requests, heartbeats, updates and reconnects. With 1,000 clients tracking three orders each, the short-polling demo would send about 1,500 requests/second. The raw WebSockets demo would hold 3,000 sockets. SignalR's shared connection design uses 1,000 logical connections and 3,000 group memberships; the selected transport determines the underlying connections and requests.

### How this demo handles reconnection and scaling

- The JavaScript client's default automatic reconnect delays are 0, 2, 10 and 30 seconds. The demo retries initial connection and subscription failures every three seconds. Rejoining restores the newest snapshot. Intermediate missed versions are skipped.
- Persistent connections and group membership consume server resources. Transport and hub buffers provide flow control, and slow clients require operational limits and monitoring.
- Order state is process-local. Restarting the API clears orders. Horizontal scaling requires shared order state and appropriate event routing. Production applications must authenticate users and authorize each order subscription.

See [SignalR client reconnect guidance](https://learn.microsoft.com/en-us/aspnet/core/signalr/javascript-client).

### When to use SignalR

- Chat applications, live dashboards, notifications and collaborative features in ASP.NET Core.
- Applications that benefit from shared connections, targeted groups and transport fallback.
- Teams that want built-in hub abstractions and optional managed connection scaling.

Choose [raw WebSockets](https://github.com/build-with-tayel/realtime-websockets/blob/dev/README.md) for minimal custom framing or broader protocol interoperability. Consider [managed pub/sub](https://github.com/build-with-tayel/realtime-managed-pubsub/blob/dev/README.md) when connection management and fan-out should be handled by a managed service. For durable delivery and replay, use a persistent message broker or event log alongside the selected real-time transport.

## Video recording

| Scene | Show |
|---|---|
| Setup | Backend terminal, Swagger, and the iOS simulator side by side. |
| Create | Two order cards, one SignalR connection and two groups. |
| Advance | Execute the first order's advance endpoint; point out the changed status, version and progress bar. |
| Group isolation | Show the second card remaining at Placed and the matching order-group broadcast log. |
| Reconnect | Run the mobile hub smoke script; explain the temporary transport interruption, rejoining and missed snapshot recovery. |
| Complete | Finish both orders; watch the group count fall and the connection badge return to Idle. |
| Trade-offs | Compare one shared SignalR connection with the previous demos and show the typed hub contract. |

## Azure infrastructure

The subscription-scoped Bicep template in `infra/main.bicep` creates separate resource groups for dev, staging and prod in East US 2. Each environment has a single-instance Linux App Service plan (B1), a .NET 11 web app with WebSockets and session affinity enabled, and workspace-based Application Insights with Log Analytics. The deployment outputs the API and SignalR hub URLs.

This demo keeps orders and groups in memory in one application instance. Scaling across instances requires shared order state and an appropriate SignalR scale-out mechanism. See the [SignalR hosting and scaling documentation](https://learn.microsoft.com/en-us/aspnet/core/signalr/scale).

Validate the infrastructure locally:

```bash
az bicep build --file infra/main.bicep
for environment in dev staging prod; do
  az bicep build-params --file "infra/$environment.bicepparam"
done
```

When Azure access is configured, preview changes with:

```bash
az deployment sub what-if --location eastus2 --parameters infra/dev.bicepparam
```

## CI/CD

Pull requests follow the promotion path feature branch → dev → staging → prod. GitHub Actions checks PR metadata, promotion path, backend restore/format/build/tests, SignalR smoke tests, mobile lint/typecheck/Expo Doctor/bundles, dependency vulnerabilities and Bicep compilation. Mobile and script npm audits report all advisories and fail on critical findings; the NuGet audit fails on any reported vulnerable dependency.

Automatic Azure environment deployment is disabled. The infrastructure templates and reusable deployment workflow are available for later use. The dev, staging and prod workflow entry points have a `.yml.disabled` extension.

For a future deployment, configure a GitHub environment for each target and a federated Azure identity with the subject `repo:build-with-tayel/realtime-signalr:environment:<environment>`. Set the environment variables `AZURE_CLIENT_ID`, `AZURE_TENANT_ID` and `AZURE_SUBSCRIPTION_ID` to the corresponding identity details. The identity needs access to create the subscription-scoped resources and deploy the web app. The workflow uses OpenID Connect with `id-token: write`; see [Azure's GitHub Actions deployment documentation](https://learn.microsoft.com/en-us/azure/app-service/deploy-github-actions).

To enable deployment intentionally, set the repository variable `ENABLE_AZURE_DEPLOYMENT` to `true` and restore the appropriate workflow entry point to a `.yml` extension. The workflow validates the environment, builds and publishes the API, previews and deploys Bicep, builds mobile bundles using the deployed API URL, deploys the backend and runs the SignalR smoke script.

## License

[MIT](LICENSE) © 2026 Ahmed Tayel.
