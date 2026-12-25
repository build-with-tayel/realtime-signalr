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

The order store, HTTP endpoints and SignalR hub will be introduced in subsequent steps.
