import { describe, expect, it } from "vitest";
import { parseFixture, routeFixture } from "./fixture.ts";

const fixture = parseFixture({
  description: "d",
  projects: [{ slug: "demo-shop", name: "Demo Shop" }],
  tests: {
    "demo-shop": [
      { testId: "t-1", suite: "s", name: "n", score: 0.3, countedResults: 4, repeatedCommits: 2, flippedCommits: 1, label: "Flaky", lastFailureAt: null },
    ],
  },
  details: {
    "t-1": {
      id: "t-1",
      suite: "s",
      name: "n",
      project: { slug: "demo-shop", name: "Demo Shop" },
      score: { score: 0.3, countedResults: 4, repeatedCommits: 2, flippedCommits: 1, label: "Flaky" },
      history: [],
      latestFailure: null,
    },
  },
});

describe("routeFixture", () => {
  it("REQ-AGT-002: serves the project list", () => {
    expect(routeFixture(fixture, "/api/projects")).toEqual({ status: 200, body: { projects: [{ slug: "demo-shop", name: "Demo Shop" }] } });
  });

  it("REQ-AGT-002: serves a project's tests, ignoring the query string", () => {
    const response = routeFixture(fixture, "/api/projects/demo-shop/tests?branch=main");
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ project: { slug: "demo-shop" }, tests: [{ testId: "t-1" }] });
  });

  it("REQ-AGT-002: serves a test's detail", () => {
    expect(routeFixture(fixture, "/api/tests/t-1")).toMatchObject({ status: 200, body: { test: { id: "t-1" } } });
  });

  it("REQ-AGT-002: unknown projects, tests and paths are 404 with an error, like the radar", () => {
    expect(routeFixture(fixture, "/api/projects/nope/tests")).toEqual({ status: 404, body: { error: "Project not found" } });
    expect(routeFixture(fixture, "/api/tests/nope")).toEqual({ status: 404, body: { error: "Test not found" } });
    expect(routeFixture(fixture, "/api/other")).toEqual({ status: 404, body: { error: "Not found" } });
  });

  it("REQ-AGT-002: decodes encoded path parts", () => {
    expect(routeFixture(fixture, "/api/tests/t%2D1").status).toBe(200);
  });
});

describe("parseFixture", () => {
  it("REQ-AGT-002: rejects a test list for a project that does not exist", () => {
    expect(() => parseFixture({ description: "d", projects: [], tests: { ghost: [] }, details: {} })).toThrow(/ghost/);
  });

  it("REQ-AGT-002: rejects a listed test with no detail", () => {
    const broken = { ...fixture, details: {} };
    expect(() => parseFixture(broken)).toThrow(/t-1/);
  });
});
