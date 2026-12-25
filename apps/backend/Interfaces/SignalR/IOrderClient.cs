using OrderTracker.Models.Orders;

namespace OrderTracker.Interfaces.SignalR;

public interface IOrderClient
{
    Task OrderStatusChanged(Order order);
}
