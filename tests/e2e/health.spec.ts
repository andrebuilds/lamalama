import { expect, hasDatabase, test } from "./fixtures"

test("the health check answers ok and is never cached", async ({ request }) => {
  test.skip(!hasDatabase, "The health check needs a database")
  const response = await request.get("/api/health")
  expect(response.status()).toBe(200)
  expect(await response.json()).toEqual({ status: "ok" })
  expect(response.headers()["cache-control"]).toContain("no-store")
})
