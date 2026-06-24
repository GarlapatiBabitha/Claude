// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

const mockCookieStore = {
  set: vi.fn(),
};

vi.mock("next/headers", () => ({
  cookies: vi.fn(() => Promise.resolve(mockCookieStore)),
}));

const { createSession } = await import("../auth");

const TEST_USER_ID = "user-123";
const TEST_EMAIL = "test@example.com";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("createSession", () => {
  it("sets a cookie named auth-token", async () => {
    await createSession(TEST_USER_ID, TEST_EMAIL);

    const [name] = mockCookieStore.set.mock.calls[0];
    expect(name).toBe("auth-token");
  });

  it("sets the cookie value to a JWT (three dot-separated parts)", async () => {
    await createSession(TEST_USER_ID, TEST_EMAIL);

    const token = mockCookieStore.set.mock.calls[0][1];
    expect(typeof token).toBe("string");
    expect(token.split(".")).toHaveLength(3);
  });

  it("sets httpOnly, sameSite lax, and path /", async () => {
    await createSession(TEST_USER_ID, TEST_EMAIL);

    const options = mockCookieStore.set.mock.calls[0][2];
    expect(options.httpOnly).toBe(true);
    expect(options.sameSite).toBe("lax");
    expect(options.path).toBe("/");
  });

  it("sets an expiry ~7 days in the future", async () => {
    const before = Date.now();
    await createSession(TEST_USER_ID, TEST_EMAIL);
    const after = Date.now();

    const { expires } = mockCookieStore.set.mock.calls[0][2];
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    expect(expires).toBeInstanceOf(Date);
    expect(expires.getTime()).toBeGreaterThanOrEqual(before + sevenDaysMs - 1000);
    expect(expires.getTime()).toBeLessThanOrEqual(after + sevenDaysMs + 1000);
  });
});
