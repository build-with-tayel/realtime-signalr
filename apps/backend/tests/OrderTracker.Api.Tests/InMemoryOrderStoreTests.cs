using OrderTracker.Models.Orders;
using OrderTracker.Services.Orders;

namespace OrderTracker.Api.Tests;

public sealed class InMemoryOrderStoreTests
{
    [Fact]
    public void CreateAndAdvanceThroughAllStatuses()
    {
        var store = new InMemoryOrderStore();
        Order original = store.Create();
        Order other = store.Create();

        Assert.Equal(OrderStatus.Placed, original.Status);
        Assert.Equal(0, original.Version);
        Assert.NotEqual(original.Id, other.Id);
        Order current = original;

        foreach (OrderStatus status in new[] { OrderStatus.Preparing, OrderStatus.OnTheWay, OrderStatus.Delivered })
        {
            Assert.True(store.TryAdvance(original.Id, out Order? updated, out bool changed));
            Assert.NotNull(updated);
            Assert.True(changed);
            Assert.Equal(status, updated.Status);
            Assert.Equal(current.Version + 1, updated.Version);
            Assert.True(updated.UpdatedAt >= current.UpdatedAt);
            Assert.True(store.TryGet(original.Id, out Order? stored));
            Assert.Equal(updated, stored);
            current = updated;
        }

        Assert.True(store.TryAdvance(original.Id, out Order? delivered, out bool finalChanged));
        Assert.False(finalChanged);
        Assert.Equal(current, delivered);
        Assert.True(store.TryGet(other.Id, out Order? untouched));
        Assert.Equal(other, untouched);
    }

    [Fact]
    public void MissingOrderDoesNotAdvance()
    {
        var store = new InMemoryOrderStore();
        Assert.False(store.TryGet("missing", out Order? missing));
        Assert.Null(missing);
        Assert.False(store.TryAdvance("missing", out Order? advanced, out bool changed));
        Assert.Null(advanced);
        Assert.False(changed);
    }

    [Fact]
    public void ConcurrentAdvancesProduceExactlyThreeChanges()
    {
        var store = new InMemoryOrderStore();
        Order order = store.Create();
        var versions = new System.Collections.Concurrent.ConcurrentBag<long>();

        Parallel.For(0, 20, _ =>
        {
            Assert.True(store.TryAdvance(order.Id, out Order? updated, out bool changed));
            Assert.NotNull(updated);
            if (changed)
            {
                versions.Add(updated.Version);
            }
        });

        Assert.Equal(new long[] { 1, 2, 3 }, versions.Order());
        Assert.True(store.TryGet(order.Id, out Order? final));
        Assert.Equal(OrderStatus.Delivered, final!.Status);
    }
}
