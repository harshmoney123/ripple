import { afterEach, expect, it, vi } from "vitest";
import { copyInvite, copyText } from "../src/app/copyInvite";

it("does not mark a merge command copied if permission is denied", async () => {
  vi.stubGlobal("navigator", { clipboard: undefined });
  const prompt = vi.fn();
  vi.stubGlobal("prompt", prompt);
  expect(await copyText("gh pr merge 1", "Copy command:")).toBe(false);
  expect(prompt).toHaveBeenCalledWith("Copy command:", "gh pr merge 1");
});

const link = "https://example.org/#invite";
afterEach(() => { vi.unstubAllGlobals(); });

it("reports success only once the clipboard write completes", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  const toast = vi.fn();
  const copying = copyInvite(link, toast);
  expect(toast).not.toHaveBeenCalled();
  await copying;
  expect(writeText).toHaveBeenCalledWith(link);
  expect(toast.mock.calls).toEqual([["invite link copied"]]);
});

it.each([undefined, { writeText: async () => { throw new Error("denied"); } }])(
  "offers manual copying when the clipboard is unavailable or blocked", async (clipboard) => {
    vi.stubGlobal("navigator", { clipboard });
    const prompt = vi.fn();
    vi.stubGlobal("prompt", prompt);
    const toast = vi.fn();
    await copyInvite(link, toast);
    expect(prompt).toHaveBeenCalledWith("Copy this invite link:", link);
    expect(toast).not.toHaveBeenCalled();
  },
);
