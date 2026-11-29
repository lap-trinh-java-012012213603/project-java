import { beforeEach, describe, expect, it } from "vitest";
import { useAuthStore, type AuthUser } from "@/shared/stores/useAuthStore";

const sampleUser: AuthUser = {
  id: "0192e8f0-3b4a-7c11-8a22-3f4e5a6b7c8e",
  email: "minh.nguyen@analoghub.vn",
  fullName: "Nguyễn Quang Minh",
  phoneNumber: "0901234567",
  avatarUrl: "https://cdn.analoghub.vn/avatars/minh.webp",
  roles: ["CUSTOMER", "EXPERT"],
  stylePreferences: {
    favoriteFormats: ["FMT_135"],
    favoriteProcesses: ["C41"],
  },
};

describe("useAuthStore (Consumer Session + localStorage)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useAuthStore.getState().logout();
  });

  it("persists auth session into localStorage under analoghub_auth_session", () => {
    useAuthStore.getState().setAuth("jwt-access-01", sampleUser, "rft-token-01");

    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(state.accessToken).toBe("jwt-access-01");
    expect(state.refreshToken).toBe("rft-token-01");
    expect(state.user?.email).toBe("minh.nguyen@analoghub.vn");

    const rawPersisted = window.localStorage.getItem("analoghub_auth_session");
    expect(rawPersisted).not.toBeNull();
    const parsed = JSON.parse(rawPersisted!);
    expect(parsed.state.accessToken).toBe("jwt-access-01");
    expect(parsed.state.refreshToken).toBe("rft-token-01");
    expect(parsed.state.isAuthenticated).toBe(true);
    expect(parsed.state.user.id).toBe(sampleUser.id);
  });

  it("checks single and multiple consumer roles via hasRole and supports updateUser", () => {
    useAuthStore.getState().setAuth("jwt-access-01", sampleUser);

    expect(useAuthStore.getState().hasRole("CUSTOMER")).toBe(true);
    expect(useAuthStore.getState().hasRole("EXPERT")).toBe(true);
    expect(useAuthStore.getState().hasRole("LAB_OWNER")).toBe(false);
    expect(useAuthStore.getState().hasRole(["LAB_OWNER", "EXPERT"])).toBe(true);

    useAuthStore.getState().updateUser({ fullName: "Nguyễn Minh", phoneNumber: "0912345678" });
    expect(useAuthStore.getState().user?.fullName).toBe("Nguyễn Minh");
    expect(useAuthStore.getState().user?.phoneNumber).toBe("0912345678");
  });

  it("clears tokens, user and authentication flag on logout", () => {
    useAuthStore.getState().setAuth("jwt-access-01", sampleUser, "rft-token-01");
    useAuthStore.getState().logout();

    const state = useAuthStore.getState();
    expect(state.accessToken).toBeNull();
    expect(state.refreshToken).toBeNull();
    expect(state.user).toBeNull();
    expect(state.isAuthenticated).toBe(false);
  });
});
