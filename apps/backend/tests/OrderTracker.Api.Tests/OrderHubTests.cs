using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.Channels;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;
using OrderTracker.Models.Orders;

namespace OrderTracker.Api.Tests;

public sealed class OrderHubTests(WebApplicationFactory<Program> factory) : IClassFixture<WebApplicationFactory<Program>>
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    [Fact]
    public async Task JoinAdvanceLeaveAndRejoinWithIsolatedGroups()
    {
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(15));
        CancellationToken token = deadline.Token;
        using HttpClient http = factory.CreateClient();
        Order first = await CreateOrder(http, token);
        Order second = await CreateOrder(http, token);
        await using HubConnection firstConnection = CreateConnection();
        await using HubConnection secondConnection = CreateConnection();
        var firstEvents = Channel.CreateUnbounded<Order>();
        var secondEvents = Channel.CreateUnbounded<Order>();
        using IDisposable firstHandler = firstConnection.On<Order>("OrderStatusChanged", order =>
        {
            firstEvents.Writer.TryWrite(order);
        });
        using IDisposable secondHandler = secondConnection.On<Order>("OrderStatusChanged", order =>
        {
            secondEvents.Writer.TryWrite(order);
        });

        await firstConnection.StartAsync(token);
        await secondConnection.StartAsync(token);
        await Assert.ThrowsAsync<HubException>(() => firstConnection.InvokeAsync<Order>("JoinOrder", "missing", token));
        Assert.Equal(first, await firstConnection.InvokeAsync<Order>("JoinOrder", first.Id, token));
        Assert.Equal(second, await secondConnection.InvokeAsync<Order>("JoinOrder", second.Id, token));

        Order preparing = await AdvanceOrder(http, first.Id, token);
        Assert.Equal(OrderStatus.Preparing, preparing.Status);
        Assert.Equal(preparing, await firstEvents.Reader.ReadAsync(token));

        await firstConnection.InvokeAsync("LeaveOrder", first.Id, token);
        Order onTheWay = await AdvanceOrder(http, first.Id, token);
        Assert.Equal(OrderStatus.OnTheWay, onTheWay.Status);
        Assert.Equal(onTheWay, await firstConnection.InvokeAsync<Order>("JoinOrder", first.Id, token));

        Order delivered = await AdvanceOrder(http, first.Id, token);
        Assert.Equal(OrderStatus.Delivered, delivered.Status);
        Assert.Equal(delivered, await firstEvents.Reader.ReadAsync(token));
        Assert.Equal(delivered, await AdvanceOrder(http, first.Id, token));

        Order otherPreparing = await AdvanceOrder(http, second.Id, token);
        Assert.Equal(otherPreparing, await secondEvents.Reader.ReadAsync(token));

        // Join the other group and advance it to provide a message after any unexpected duplicate.
        await firstConnection.InvokeAsync<Order>("JoinOrder", second.Id, token);
        Order otherOnTheWay = await AdvanceOrder(http, second.Id, token);
        Assert.Equal(otherOnTheWay, await firstEvents.Reader.ReadAsync(token));
        Assert.Equal(otherOnTheWay, await secondEvents.Reader.ReadAsync(token));
    }

    [Fact]
    public async Task RejoiningAfterNewConnectionReturnsLatestSnapshot()
    {
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(15));
        CancellationToken token = deadline.Token;
        using HttpClient http = factory.CreateClient();
        Order order = await CreateOrder(http, token);
        await using HubConnection connection = CreateConnection();
        await connection.StartAsync(token);
        Assert.Equal(order, await connection.InvokeAsync<Order>("JoinOrder", order.Id, token));
        await connection.StopAsync(token);

        Order advanced = await AdvanceOrder(http, order.Id, token);
        await connection.StartAsync(token);
        Assert.Equal(advanced, await connection.InvokeAsync<Order>("JoinOrder", order.Id, token));

        var events = Channel.CreateUnbounded<Order>();
        using IDisposable handler = connection.On<Order>("OrderStatusChanged", update =>
        {
            events.Writer.TryWrite(update);
        });
        Assert.Equal(await AdvanceOrder(http, order.Id, token), await events.Reader.ReadAsync(token));
    }

    [Fact]
    public async Task MissingOrderEndpointsReturnNotFound()
    {
        using HttpClient http = factory.CreateClient();
        using HttpResponseMessage get = await http.GetAsync("/orders/missing");
        using HttpResponseMessage advance = await http.PostAsync("/orders/missing/advance", null);
        Assert.Equal(HttpStatusCode.NotFound, get.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, advance.StatusCode);
    }

    private HubConnection CreateConnection() => new HubConnectionBuilder()
        .WithUrl(new Uri(factory.Server.BaseAddress, "/hubs/orders"), options =>
        {
            options.Transports = HttpTransportType.LongPolling;
            options.HttpMessageHandlerFactory = _ => factory.Server.CreateHandler();
        })
        .AddJsonProtocol(options => options.PayloadSerializerOptions.Converters.Add(new JsonStringEnumConverter()))
        .Build();

    private static async Task<Order> CreateOrder(HttpClient http, CancellationToken token)
    {
        using HttpResponseMessage response = await http.PostAsync("/orders", null, token);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return Assert.IsType<Order>(await response.Content.ReadFromJsonAsync<Order>(JsonOptions, token));
    }

    private static async Task<Order> AdvanceOrder(HttpClient http, string id, CancellationToken token)
    {
        using HttpResponseMessage response = await http.PostAsync($"/orders/{id}/advance", null, token);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return Assert.IsType<Order>(await response.Content.ReadFromJsonAsync<Order>(JsonOptions, token));
    }
}
