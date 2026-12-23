import { describe, expect, it } from "vitest";
import { createOrdersApi } from "./api.js";

describe("the demo's orders API", () => {
  it("lists orders and reads one", () => {
    const api = createOrdersApi();
    expect(api("GET", "/api/orders")).toMatchObject({ status: 200, body: [{ id: "A-100" }, { id: "B-200" }] });
    expect(api("GET", "/api/orders/A-100")).toMatchObject({ status: 200, body: { item: "Keyboard", status: "paid" } });
  });

  it("keeps a refund, and changes only that order", () => {
    const api = createOrdersApi();
    expect(api("POST", "/api/orders/A-100/refund")).toMatchObject({ status: 200, body: { status: "refunded" } });
    expect(api("GET", "/api/orders")).toMatchObject({ body: [{ status: "refunded" }, { status: "paid" }] });
    expect(createOrdersApi()("GET", "/api/orders/A-100")).toMatchObject({ body: { status: "paid" } });
  });

  it("answers 404 for unknown paths, orders and methods, without refunding", () => {
    const api = createOrdersApi();
    for (const [method, path] of [
      ["GET", "/api/users"],
      ["GET", "/api/orders/Z-1"],
      ["GET", "/api/orders/A-100/refund"],
      ["DELETE", "/api/orders/A-100"],
    ] as const) {
      expect(api(method, path).status, `${method} ${path}`).toBe(404);
    }
    expect(api("GET", "/api/orders/A-100")).toMatchObject({ body: { status: "paid" } });
  });

  it("can start with an order already refunded", () => {
    const api = createOrdersApi("A-100");
    expect(api("GET", "/api/orders")).toMatchObject({ body: [{ status: "refunded" }, { status: "paid" }] });
  });
});
