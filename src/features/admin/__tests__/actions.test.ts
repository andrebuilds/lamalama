import { redirect } from "next/navigation"
import { beforeEach, describe, expect, it, vi } from "vitest"

// The admin check and the service are replaced: these tests are about the
// gate in front of them, so they need no database.
const requireAdmin = vi.fn()
vi.mock("@/features/auth", () => ({ requireAdmin }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("../service", () => ({
  createUserAsAdmin: vi.fn(),
  deactivateUser: vi.fn(),
  reactivateUser: vi.fn(),
  setAppSetting: vi.fn(),
}))

const actions = await import("../actions")
const service = await import("../service")
const { revalidatePath } = await import("next/cache")

const admin = {
  id: "admin-1",
  name: "Grace Hopper",
  email: "grace@example.com",
}

function userForm(name: string, email: string) {
  const formData = new FormData()
  formData.set("name", name)
  formData.set("email", email)
  return formData
}

beforeEach(() => {
  vi.clearAllMocks()
  requireAdmin.mockResolvedValue({ user: admin })
})

describe("admin actions for a non-admin", () => {
  beforeEach(() => {
    // What requireAdmin() does for a signed-in non-admin.
    requireAdmin.mockImplementation(() => redirect("/dashboard"))
  })

  it.each([
    [
      "createUser",
      () => actions.createUser(null, userForm("Ada", "ada@example.com")),
    ],
    ["deactivateUser", () => actions.deactivateUser("user-1")],
    ["reactivateUser", () => actions.reactivateUser("user-1")],
    [
      "updateSetting",
      () => actions.updateSetting({ key: "maintenance", value: true }),
    ],
  ])("%s redirects to the dashboard and changes nothing", async (_, run) => {
    await expect(run()).rejects.toMatchObject({
      digest: expect.stringContaining("/dashboard"),
    })
    expect(service.createUserAsAdmin).not.toHaveBeenCalled()
    expect(service.deactivateUser).not.toHaveBeenCalled()
    expect(service.reactivateUser).not.toHaveBeenCalled()
    expect(service.setAppSetting).not.toHaveBeenCalled()
  })
})

describe("createUser", () => {
  it("adds the user as the signed-in admin and refreshes the console", async () => {
    vi.mocked(service.createUserAsAdmin).mockResolvedValue({
      id: "new-1",
      name: "Ada",
      email: "ada@example.com",
    })

    const result = await actions.createUser(
      null,
      userForm("  Ada ", "ADA@example.com")
    )

    expect(result).toEqual({
      ok: true,
      data: { name: "Ada", email: "ada@example.com" },
    })
    expect(service.createUserAsAdmin).toHaveBeenCalledWith(
      { id: admin.id, name: admin.name },
      { name: "Ada", email: "ada@example.com" }
    )
    expect(revalidatePath).toHaveBeenCalledWith("/admin", "layout")
  })

  it("returns field errors for a bad name or email", async () => {
    const result = await actions.createUser(
      null,
      userForm("  ", "not-an-email")
    )

    expect(result).toMatchObject({
      ok: false,
      error: {
        code: "VALIDATION",
        fieldErrors: { name: expect.any(Array), email: expect.any(Array) },
      },
    })
    expect(service.createUserAsAdmin).not.toHaveBeenCalled()
  })
})

describe("updateSetting", () => {
  it("saves one known switch", async () => {
    const result = await actions.updateSetting({
      key: "signupsOpen",
      value: false,
    })

    expect(result).toEqual({
      ok: true,
      data: { key: "signupsOpen", value: false },
    })
    expect(service.setAppSetting).toHaveBeenCalledWith(
      { id: admin.id, name: admin.name },
      "signupsOpen",
      false
    )
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout")
  })

  it("refuses an unknown setting", async () => {
    const result = await actions.updateSetting({
      key: "retention",
      value: true,
    })

    expect(result).toMatchObject({ ok: false, error: { code: "VALIDATION" } })
    expect(service.setAppSetting).not.toHaveBeenCalled()
  })
})

describe("deactivateUser", () => {
  it("passes service errors back as a result", async () => {
    const { AppError } = await import("@/shared/lib/errors")
    vi.mocked(service.deactivateUser).mockRejectedValue(
      new AppError("FORBIDDEN", "Admins can’t be deactivated.")
    )

    const result = await actions.deactivateUser("user-1")

    expect(result).toEqual({
      ok: false,
      error: { code: "FORBIDDEN", message: "Admins can’t be deactivated." },
    })
  })
})
