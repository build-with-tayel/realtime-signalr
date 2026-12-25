namespace OrderTracker.Models.Orders;

public sealed record Order(
    string Id,
    OrderStatus Status,
    DateTimeOffset UpdatedAt,
    long Version);
