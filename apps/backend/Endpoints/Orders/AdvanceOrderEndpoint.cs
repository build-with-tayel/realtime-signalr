using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.SignalR;
using OrderTracker.Hubs;
using OrderTracker.Interfaces.Orders;
using OrderTracker.Interfaces.SignalR;
using OrderTracker.Models.Orders;

namespace OrderTracker.Endpoints.Orders;

public static class AdvanceOrderEndpoint
{
    public static IEndpointRouteBuilder MapAdvanceOrderEndpoint(this IEndpointRouteBuilder endpoints)
    {
        endpoints.MapPost("/orders/{id}/advance", AdvanceOrder)
            .WithName("AdvanceOrder")
            .WithSummary("Advance an order")
            .WithDescription("Moves an order to its next lifecycle state and broadcasts its updated snapshot to the order group. Delivered orders remain delivered.")
            .WithTags("Orders")
            .Produces<Order>(StatusCodes.Status200OK)
            .ProducesProblem(StatusCodes.Status404NotFound);

        return endpoints;
    }

    private static async Task<Results<Ok<Order>, ProblemHttpResult>> AdvanceOrder(
        string id,
        IOrderStore store,
        IHubContext<OrderHub, IOrderClient> hub,
        ILogger<OrderHub> logger)
    {
        if (!store.TryAdvance(id, out Order? order, out bool changed) || order is null)
        {
            return TypedResults.Problem(
                statusCode: StatusCodes.Status404NotFound,
                title: "Order not found",
                detail: $"No order with ID '{id}' exists.");
        }

        if (changed)
        {
            await hub.Clients.Group(OrderHub.GroupName(order.Id)).OrderStatusChanged(order);
            logger.LogInformation("Broadcast order {OrderId} version {Version} with status {Status}",
                order.Id, order.Version, order.Status);
        }

        return TypedResults.Ok(order);
    }
}
