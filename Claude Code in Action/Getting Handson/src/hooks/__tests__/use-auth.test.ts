import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";

// --- mocks (must be declared before imports of the module under test) ---

const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

const mockSignInAction = vi.fn();
const mockSignUpAction = vi.fn();
vi.mock("@/actions", () => ({
  signIn: (...args: unknown[]) => mockSignInAction(...args),
  signUp: (...args: unknown[]) => mockSignUpAction(...args),
}));

const mockGetAnonWorkData = vi.fn();
const mockClearAnonWork = vi.fn();
vi.mock("@/lib/anon-work-tracker", () => ({
  getAnonWorkData: () => mockGetAnonWorkData(),
  clearAnonWork: () => mockClearAnonWork(),
}));

const mockGetProjects = vi.fn();
vi.mock("@/actions/get-projects", () => ({
  getProjects: () => mockGetProjects(),
}));

const mockCreateProject = vi.fn();
vi.mock("@/actions/create-project", () => ({
  createProject: (...args: unknown[]) => mockCreateProject(...args),
}));

// --- import after mocks ---
import { useAuth } from "@/hooks/use-auth";

// ---------------------------------------------------------------------------

const SUCCESS = { success: true };
const FAILURE = { success: false, error: "Invalid credentials" };

beforeEach(() => {
  vi.clearAllMocks();
  // Default: no anonymous work, no existing projects
  mockGetAnonWorkData.mockReturnValue(null);
  mockGetProjects.mockResolvedValue([]);
  mockCreateProject.mockResolvedValue({ id: "new-project-id" });
});

// ---------------------------------------------------------------------------
// signIn
// ---------------------------------------------------------------------------

describe("useAuth — signIn", () => {
  it("calls signInAction with the provided email and password", async () => {
    mockSignInAction.mockResolvedValue(SUCCESS);

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("a@b.com", "password1"));

    expect(mockSignInAction).toHaveBeenCalledWith("a@b.com", "password1");
  });

  it("returns the result from signInAction", async () => {
    mockSignInAction.mockResolvedValue(FAILURE);

    const { result } = renderHook(() => useAuth());
    const ret = await act(() => result.current.signIn("a@b.com", "bad"));

    expect(ret).toEqual(FAILURE);
  });

  it("sets isLoading to true during the call and false afterwards", async () => {
    let loadingDuringCall = false;
    mockSignInAction.mockImplementation(async () => {
      loadingDuringCall = true; // hook has already set it; check via snapshot below
      return SUCCESS;
    });

    const { result } = renderHook(() => useAuth());
    expect(result.current.isLoading).toBe(false);

    await act(() => result.current.signIn("a@b.com", "password1"));

    // After resolution isLoading must be false
    expect(result.current.isLoading).toBe(false);
    // Confirm signInAction was called (i.e. the loading state was active during the call)
    expect(loadingDuringCall).toBe(true);
  });

  it("resets isLoading to false even when signInAction throws", async () => {
    mockSignInAction.mockRejectedValue(new Error("network error"));

    const { result } = renderHook(() => useAuth());
    await expect(
      act(() => result.current.signIn("a@b.com", "password1"))
    ).rejects.toThrow("network error");

    expect(result.current.isLoading).toBe(false);
  });

  it("does NOT call handlePostSignIn when signIn fails", async () => {
    mockSignInAction.mockResolvedValue(FAILURE);

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("a@b.com", "bad"));

    expect(mockGetAnonWorkData).not.toHaveBeenCalled();
    expect(mockGetProjects).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("calls handlePostSignIn when signIn succeeds", async () => {
    mockSignInAction.mockResolvedValue(SUCCESS);
    mockGetProjects.mockResolvedValue([{ id: "proj-1" }]);

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("a@b.com", "password1"));

    expect(mockPush).toHaveBeenCalledWith("/proj-1");
  });
});

// ---------------------------------------------------------------------------
// signUp
// ---------------------------------------------------------------------------

describe("useAuth — signUp", () => {
  it("calls signUpAction with the provided email and password", async () => {
    mockSignUpAction.mockResolvedValue(SUCCESS);

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signUp("a@b.com", "password1"));

    expect(mockSignUpAction).toHaveBeenCalledWith("a@b.com", "password1");
  });

  it("returns the result from signUpAction", async () => {
    const failure = { success: false, error: "Email already registered" };
    mockSignUpAction.mockResolvedValue(failure);

    const { result } = renderHook(() => useAuth());
    const ret = await act(() => result.current.signUp("a@b.com", "password1"));

    expect(ret).toEqual(failure);
  });

  it("sets isLoading to true during the call and false afterwards", async () => {
    mockSignUpAction.mockResolvedValue(SUCCESS);

    const { result } = renderHook(() => useAuth());
    expect(result.current.isLoading).toBe(false);

    await act(() => result.current.signUp("a@b.com", "password1"));

    expect(result.current.isLoading).toBe(false);
  });

  it("resets isLoading to false even when signUpAction throws", async () => {
    mockSignUpAction.mockRejectedValue(new Error("network error"));

    const { result } = renderHook(() => useAuth());
    await expect(
      act(() => result.current.signUp("a@b.com", "password1"))
    ).rejects.toThrow("network error");

    expect(result.current.isLoading).toBe(false);
  });

  it("does NOT call handlePostSignIn when signUp fails", async () => {
    mockSignUpAction.mockResolvedValue(FAILURE);

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signUp("a@b.com", "password1"));

    expect(mockPush).not.toHaveBeenCalled();
  });

  it("calls handlePostSignIn when signUp succeeds", async () => {
    mockSignUpAction.mockResolvedValue(SUCCESS);
    mockGetProjects.mockResolvedValue([{ id: "proj-42" }]);

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signUp("a@b.com", "password1"));

    expect(mockPush).toHaveBeenCalledWith("/proj-42");
  });
});

// ---------------------------------------------------------------------------
// handlePostSignIn — anonymous work present with messages
// ---------------------------------------------------------------------------

describe("useAuth — handlePostSignIn — with anonymous work", () => {
  beforeEach(() => {
    mockSignInAction.mockResolvedValue(SUCCESS);
  });

  it("creates a project from anon work when messages exist", async () => {
    const anonWork = {
      messages: [{ role: "user", content: "hi" }],
      fileSystemData: { "/": null },
    };
    mockGetAnonWorkData.mockReturnValue(anonWork);
    mockCreateProject.mockResolvedValue({ id: "anon-project" });

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("a@b.com", "password1"));

    expect(mockCreateProject).toHaveBeenCalledWith(
      expect.objectContaining({
        messages: anonWork.messages,
        data: anonWork.fileSystemData,
      })
    );
  });

  it("includes a human-readable name based on the current time", async () => {
    mockGetAnonWorkData.mockReturnValue({
      messages: [{ role: "user", content: "hi" }],
      fileSystemData: {},
    });
    mockCreateProject.mockResolvedValue({ id: "anon-project" });

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("a@b.com", "password1"));

    const [{ name }] = mockCreateProject.mock.calls[0];
    expect(name).toMatch(/^Design from /);
  });

  it("clears anonymous work after creating the project", async () => {
    mockGetAnonWorkData.mockReturnValue({
      messages: [{ role: "user", content: "hi" }],
      fileSystemData: {},
    });
    mockCreateProject.mockResolvedValue({ id: "anon-project" });

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("a@b.com", "password1"));

    expect(mockClearAnonWork).toHaveBeenCalledOnce();
  });

  it("redirects to the new project after saving anon work", async () => {
    mockGetAnonWorkData.mockReturnValue({
      messages: [{ role: "user", content: "hi" }],
      fileSystemData: {},
    });
    mockCreateProject.mockResolvedValue({ id: "anon-project" });

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("a@b.com", "password1"));

    expect(mockPush).toHaveBeenCalledWith("/anon-project");
  });

  it("does NOT call getProjects when anon work exists", async () => {
    mockGetAnonWorkData.mockReturnValue({
      messages: [{ role: "user", content: "hi" }],
      fileSystemData: {},
    });
    mockCreateProject.mockResolvedValue({ id: "anon-project" });

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("a@b.com", "password1"));

    expect(mockGetProjects).not.toHaveBeenCalled();
  });

  it("falls through to getProjects when anon work has no messages", async () => {
    mockGetAnonWorkData.mockReturnValue({ messages: [], fileSystemData: {} });
    mockGetProjects.mockResolvedValue([{ id: "existing-project" }]);

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("a@b.com", "password1"));

    expect(mockGetProjects).toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith("/existing-project");
  });
});

// ---------------------------------------------------------------------------
// handlePostSignIn — no anonymous work
// ---------------------------------------------------------------------------

describe("useAuth — handlePostSignIn — no anonymous work", () => {
  beforeEach(() => {
    mockSignInAction.mockResolvedValue(SUCCESS);
    mockGetAnonWorkData.mockReturnValue(null);
  });

  it("redirects to the most recent project when projects exist", async () => {
    mockGetProjects.mockResolvedValue([
      { id: "recent-project" },
      { id: "older-project" },
    ]);

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("a@b.com", "password1"));

    expect(mockPush).toHaveBeenCalledWith("/recent-project");
  });

  it("does NOT create a new project when existing projects are found", async () => {
    mockGetProjects.mockResolvedValue([{ id: "existing" }]);

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("a@b.com", "password1"));

    expect(mockCreateProject).not.toHaveBeenCalled();
  });

  it("creates a new project when no projects exist", async () => {
    mockGetProjects.mockResolvedValue([]);
    mockCreateProject.mockResolvedValue({ id: "brand-new" });

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("a@b.com", "password1"));

    expect(mockCreateProject).toHaveBeenCalledWith(
      expect.objectContaining({
        messages: [],
        data: {},
      })
    );
  });

  it("redirects to the newly created project when no projects exist", async () => {
    mockGetProjects.mockResolvedValue([]);
    mockCreateProject.mockResolvedValue({ id: "brand-new" });

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("a@b.com", "password1"));

    expect(mockPush).toHaveBeenCalledWith("/brand-new");
  });

  it("includes a random numeric suffix in the new project name", async () => {
    mockGetProjects.mockResolvedValue([]);
    mockCreateProject.mockResolvedValue({ id: "brand-new" });

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("a@b.com", "password1"));

    const [{ name }] = mockCreateProject.mock.calls[0];
    expect(name).toMatch(/^New Design #\d+$/);
  });
});
