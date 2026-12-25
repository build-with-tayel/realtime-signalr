using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;

namespace OrderTracker.OpenApi;

public sealed class SignalRDocumentTransformer : IOpenApiDocumentTransformer
{
    public Task TransformAsync(
        OpenApiDocument document,
        OpenApiDocumentTransformerContext context,
        CancellationToken cancellationToken)
    {
        document.Info.Description = """
            Order tracking API with real-time updates over SignalR.

            **SignalR hub:** `/hubs/orders`

            - `JoinOrder(orderId)`: subscribe to the order group and return the current order snapshot.
            - `LeaveOrder(orderId)`: unsubscribe from the order group.
            - `OrderStatusChanged(order)`: server event containing the updated order snapshot.
            - Rejoin groups after reconnecting and apply snapshots only when their versions are newer.

            Create an order, connect a SignalR client to the hub, invoke JoinOrder,
            then use POST /orders/{id}/advance in Swagger to receive updates.
            From the repository root run `npm ci --prefix scripts` and `npm run smoke --prefix scripts`
            with the backend running to verify the complete flow.
            """;

        document.Paths["/hubs/orders"] = new OpenApiPathItem
        {
            Description = "SignalR hub. Connect using a SignalR client; see the document description for methods and events."
        };

        return Task.CompletedTask;
    }
}
