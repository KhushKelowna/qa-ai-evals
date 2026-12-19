import { describe, expect, it } from "vitest";
import { parseSource, rawFileUrl } from "./source.ts";

const VALID = {
  repo: "KhushKelowna/flaky-test-radar",
  commit: "1071da626b82e0c7b67ab09178cfc8806f94dc2a",
  path: "specs",
  files: ["README.md", "01-ingest.md"],
};

describe("parseSource", () => {
  it("REQ-SRC-001: accepts repo, full commit SHA, folder and files", () => {
    expect(parseSource(VALID)).toEqual(VALID);
  });

  it("REQ-SRC-001: rejects a short commit SHA", () => {
    expect(() => parseSource({ ...VALID, commit: "1071da6" })).toThrow(/commit: .*40-character/);
  });

  it("REQ-SRC-001: rejects a folder that climbs out of the repo", () => {
    expect(() => parseSource({ ...VALID, path: "../secrets" })).toThrow(/path:/);
  });

  it("REQ-SRC-001: rejects a file name with a slash, so a file can't land outside its folder", () => {
    expect(() => parseSource({ ...VALID, files: ["../x.md"] })).toThrow(/files\.0:/);
  });

  it("REQ-SRC-001: needs at least one file", () => {
    expect(() => parseSource({ ...VALID, files: [] })).toThrow(/files:/);
  });

  it("REQ-SRC-001: rejects unknown keys", () => {
    expect(() => parseSource({ ...VALID, branch: "main" })).toThrow(/Invalid source/);
  });
});

describe("rawFileUrl", () => {
  it("REQ-SRC-002: builds the raw URL at the pinned commit", () => {
    expect(rawFileUrl(parseSource(VALID), "01-ingest.md")).toBe(
      "https://raw.githubusercontent.com/KhushKelowna/flaky-test-radar/1071da626b82e0c7b67ab09178cfc8806f94dc2a/specs/01-ingest.md",
    );
  });
});
