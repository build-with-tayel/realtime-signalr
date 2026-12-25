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
