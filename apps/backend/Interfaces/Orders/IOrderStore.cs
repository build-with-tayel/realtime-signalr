using OrderTracker.Models.Orders;

namespace OrderTracker.Interfaces.Orders;

public interface IOrderStore
{
    Order Create();

    bool TryGet(string id, out Order? order);

    bool TryAdvance(string id, out Order? order, out bool changed);
}
