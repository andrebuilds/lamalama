import { expect, hasDatabase, test } from "./fixtures"

for (const path of ["/api/health", "/api/health/database"]) {
  test(`${path} answers ok and is never cached`, async ({ request }) => {
    test.skip(
      path.endsWith("/database") && !hasDatabase,
      "The database check needs a database"
    )
    const response = await request.get(path)
    expect(response.status()).toBe(200)
    expect(await response.json()).toEqual({ status: "ok" })
    expect(response.headers()["cache-control"]).toContain("no-store")
  })
}
