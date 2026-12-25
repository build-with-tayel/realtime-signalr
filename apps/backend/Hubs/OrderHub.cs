using Microsoft.AspNetCore.SignalR;
using OrderTracker.Interfaces.Orders;
using OrderTracker.Interfaces.SignalR;
using OrderTracker.Models.Orders;

namespace OrderTracker.Hubs;

public sealed class OrderHub(IOrderStore store, ILogger<OrderHub> logger) : Hub<IOrderClient>
{
    public static string GroupName(string orderId) => $"order:{orderId}";

    public async Task<Order> JoinOrder(string orderId)
    {
        if (!store.TryGet(orderId, out _))
        {
            throw new HubException($"No order with ID '{orderId}' exists.");
        }

        await Groups.AddToGroupAsync(Context.ConnectionId, GroupName(orderId));
        logger.LogInformation("Connection {ConnectionId} joined order {OrderId}",
            Context.ConnectionId, orderId);

        // Read after joining so concurrent updates cannot fall into a subscription gap.
        if (!store.TryGet(orderId, out Order? order) || order is null)
        {
            throw new HubException($"No order with ID '{orderId}' exists.");
        }

        return order;
    }

    public async Task LeaveOrder(string orderId)
    {
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, GroupName(orderId));
        logger.LogInformation("Connection {ConnectionId} left order {OrderId}",
            Context.ConnectionId, orderId);
    }

    public override async Task OnConnectedAsync()
    {
        logger.LogInformation("SignalR connection {ConnectionId} connected", Context.ConnectionId);
        await base.OnConnectedAsync();
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        logger.LogInformation("SignalR connection {ConnectionId} disconnected: {Reason}",
            Context.ConnectionId, exception?.Message ?? "Normal close");
        await base.OnDisconnectedAsync(exception);
    }
}
