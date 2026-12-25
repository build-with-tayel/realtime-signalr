using Microsoft.AspNetCore.Http.HttpResults;
using OrderTracker.Interfaces.Orders;
using OrderTracker.Models.Orders;

namespace OrderTracker.Endpoints.Orders;

public static class GetOrderEndpoint
{
    public static IEndpointRouteBuilder MapGetOrderEndpoint(this IEndpointRouteBuilder endpoints)
    {
        endpoints.MapGet("/orders/{id}", GetOrder)
            .WithName("GetOrder")
            .WithSummary("Get an order")
            .WithDescription("Returns the current order snapshot or 404 when the ID does not exist.")
            .WithTags("Orders")
            .Produces<Order>(StatusCodes.Status200OK)
            .ProducesProblem(StatusCodes.Status404NotFound);

        return endpoints;
    }

    private static Results<Ok<Order>, ProblemHttpResult> GetOrder(
        string id,
        IOrderStore store)
    {
        return store.TryGet(id, out Order? order) && order is not null
            ? TypedResults.Ok(order)
            : TypedResults.Problem(
                statusCode: StatusCodes.Status404NotFound,
                title: "Order not found",
                detail: $"No order with ID '{id}' exists.");
    }
}
