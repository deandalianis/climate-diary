// The "Use with AI" page (docs/design/use-with-ai.md): its examples come from the data set, and
// its commands are those of the server's own install steps.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type DataSet, openDataSet } from "../src/lib/data/load";
import { langOf } from "../src/lib/i18n/server";
import {
  CLAUDE_CODE_COMMAND,
  CODEX_COMMAND,
  MCP_BUNDLE_URL,
  MCP_COMMAND,
  MCP_VERSION,
} from "../src/lib/mcp";
import { examples } from "../src/lib/use-with-ai";
import { SAMPLE_DIR } from "../scripts/sample-set.mjs";

const en = langOf("en");
const data = openDataSet(SAMPLE_DIR);

/** The sample set with another mean temperature of Greece. */
function withAnomalies(anomaly: (number | null)[], value: (number | null)[]): DataSet {
  const series = structuredClone(data.series("GRC")!);
  Object.assign(series.measurements["temperature.mean"]!, { first_year: 2001, anomaly, value });
  return { ...data, series: (code) => (code === "GRC" ? series : data.series(code)) };
}

describe("the examples", () => {
  it("answer from the data set", () => {
    const { items, projections } = examples(en, data)!;
    expect(items).toHaveLength(3);
    const entry = data.series("GRC")!.measurements["temperature.mean"]!;
    const rate = entry.trends.find(({ period }) => period === "since_1971")!.rate!;
    expect(items[0]!.answer).toContain(`${rate.toFixed(2)} °C per decade since 1971`);
    expect(items[1]!.answer).toBe("Greece warmed faster than the world.");
    expect(items[2]!.answer).toMatch(
      /the warmest was \d{4}, with a mean temperature of [\d.]+ °C\.$/,
    );
    expect(projections).toBe(data.projections("GRC") !== null);
  });

  it("name the warmest year, and all that tie", () => {
    const answer = (set: DataSet) => examples(en, set)!.items.at(-1)!.answer;
    expect(
      answer(withAnomalies([null, 0.2, 1.5, null, 0.9], [null, 15, 16.3, null, 15.7])),
    ).toMatch(
      /^Of the years 2002–2005, the warmest was 2003, with a mean temperature of 16\.30? °C\.$/,
    );
    expect(answer(withAnomalies([1.5, 0.2, 1.5], [16.3, 15, 16.3]))).toContain(
      "the warmest were 2001 and 2003",
    );
  });

  it("are left out where the set has no series of the country, as is a missing comparison", () => {
    expect(examples(en, { ...data, series: () => null })).toBeNull();
    const alone = examples(en, { ...data, compare: () => null })!;
    expect(alone.items).toHaveLength(2);
    expect(alone.sourceWorld).toBeNull();
  });

  it("speak of projections only where the set has them", () => {
    expect(examples(en, { ...data, projections: () => null })!.projections).toBe(false);
  });
});

describe("the install steps", () => {
  const readme = readFileSync("../mcp-server/README.md", "utf8");

  it("are those of the server's README", () => {
    expect(readme).toContain(CLAUDE_CODE_COMMAND);
    expect(readme).toContain(CODEX_COMMAND);
    expect(readme).toContain(MCP_COMMAND);
  });

  it("link the install file by its version", () => {
    expect(MCP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(MCP_BUNDLE_URL).toBe(
      `https://github.com/deandalianis/climate-diary/releases/download/mcp-v${MCP_VERSION}/climate-diary-mcp-${MCP_VERSION}.mcpb`,
    );
  });
});
