import assert from "node:assert/strict";
import { HubConnectionBuilder, LogLevel } from "@microsoft/signalr";

const baseUrl = (process.env.API_BASE_URL ?? "http://localhost:5065").replace(/\/$/, "");

async function request(path, method = "GET", status = 200) {
  const response = await fetch(baseUrl + path, { method, signal: AbortSignal.timeout(5000) });
  assert.equal(response.status, status, `${method} ${path}`);
  return response.json();
}

function connect() {
  const connection = new HubConnectionBuilder()
    .withUrl(baseUrl + "/hubs/orders")
    .configureLogging(LogLevel.Warning)
    .withAutomaticReconnect()
    .build();
  const events = [];
  connection.on("OrderStatusChanged", (order) => {
    events.push(order);
  });
  return { connection, events };
}

async function waitForEvent(events, version) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const event = events.find((order) => order.version === version);
    if (event) return event;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`Timed out waiting for version ${version}`);
}

const environment = process.env.DEPLOY_ENVIRONMENT;
if (environment && !["dev", "staging", "prod"].includes(environment)) {
  throw new Error(`Unsupported DEPLOY_ENVIRONMENT: ${environment}`);
}

async function verifyDocumentation() {
  if (!environment) return;
  const expectedStatus = environment === "prod" ? 404 : 200;
  for (const path of ["/swagger/index.html", "/openapi/v1.json"]) {
    const response = await fetch(baseUrl + path, { signal: AbortSignal.timeout(5000) });
    assert.equal(response.status, expectedStatus, path);
    if (expectedStatus === 200 && path.endsWith(".json")) {
      const document = await response.json();
      assert.ok(document.paths["/hubs/orders"], "Hub path is documented");
      assert.ok(document.info.description.includes("JoinOrder"), "Hub methods are documented");
    }
  }
}

const deadline = setTimeout(() => {
  console.error("SignalR smoke test exceeded 90 seconds.");
  process.exit(1);
}, 90_000);

const first = connect();
const second = connect();

try {
  assert.equal((await request("/health")).status, "Healthy");
  await verifyDocumentation();
  const order = await request("/orders", "POST", 201);
  const other = await request("/orders", "POST", 201);
  assert.equal(order.status, "Placed");
  assert.equal(order.version, 0);
  assert.deepEqual(await request(`/orders/${order.id}`), order);
  await request("/orders/ORD-UNKNOWN", "GET", 404);
  await request("/orders/ORD-UNKNOWN/advance", "POST", 404);

  await Promise.all([first.connection.start(), second.connection.start()]);
  await assert.rejects(first.connection.invoke("JoinOrder", "ORD-UNKNOWN"));
  assert.deepEqual(await first.connection.invoke("JoinOrder", order.id), order);
  assert.deepEqual(await second.connection.invoke("JoinOrder", other.id), other);

  const preparing = await request(`/orders/${order.id}/advance`, "POST");
  assert.equal(preparing.status, "Preparing");
  assert.deepEqual(await waitForEvent(first.events, 1), preparing);
  await first.connection.invoke("LeaveOrder", order.id);

  const onTheWay = await request(`/orders/${order.id}/advance`, "POST");
  assert.equal(onTheWay.status, "OnTheWay");
  assert.deepEqual(await first.connection.invoke("JoinOrder", order.id), onTheWay);
  const delivered = await request(`/orders/${order.id}/advance`, "POST");
  assert.equal(delivered.status, "Delivered");
  assert.deepEqual(await waitForEvent(first.events, 3), delivered);
  assert.deepEqual(await request(`/orders/${order.id}/advance`, "POST"), delivered);

  const otherPreparing = await request(`/orders/${other.id}/advance`, "POST");
  assert.deepEqual(await waitForEvent(second.events, 1), otherPreparing);
  // Allow unexpected messages to arrive before asserting group isolation.
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.deepEqual(first.events, [preparing, delivered]);
  assert.deepEqual(second.events, [otherPreparing]);

  await first.connection.stop();
  await first.connection.start();
  assert.deepEqual(await first.connection.invoke("JoinOrder", order.id), delivered);
  console.log("SignalR smoke passed: lifecycle, group isolation, leave/rejoin, terminal state and reconnect snapshot.");
} finally {
  await Promise.allSettled([first.connection.stop(), second.connection.stop()]);
  clearTimeout(deadline);
}
