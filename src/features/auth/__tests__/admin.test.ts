import { describe, expect, it } from "vitest"

import { hasAdminAccess } from "../lib/admin"

describe("hasAdminAccess", () => {
  it("lets in users with role ADMIN", () => {
    expect(hasAdminAccess({ id: "u1", role: "ADMIN" }, [])).toBe(true)
  })

  it("lets in users listed in ADMIN_USER_IDS, whatever their role", () => {
    expect(hasAdminAccess({ id: "u2", role: "USER" }, ["u1", "u2"])).toBe(true)
  })

  it("keeps everyone else out", () => {
    expect(hasAdminAccess({ id: "u3", role: "USER" }, ["u1"])).toBe(false)
    expect(hasAdminAccess({ id: "u3", role: null }, [])).toBe(false)
    // Roles are uppercase (UserRole enum); Better Auth's default isn't ours.
    expect(hasAdminAccess({ id: "u3", role: "admin" }, [])).toBe(false)
  })
})
