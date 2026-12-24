import { describe, expect, it } from "vitest";
import { yearCounts, yearSentence } from "../src/lib/map/sentence";
import { langOf } from "../src/lib/i18n/server";

const en = langOf("en");

const map = (anomaly_unit: string | null, countries: Record<string, (number | null)[]>) => ({
  anomaly_unit,
  first_year: 2000,
  last_year: 2002,
  countries: Object.fromEntries(
    Object.entries(countries).map(([code, anomaly]) => [
      code,
      { value: anomaly.map(() => 1), anomaly },
    ]),
  ),
});

describe("yearCounts", () => {
  it("counts the countries with an anomaly and those above the normal, year by year", () => {
    const counts = yearCounts(
      "temperature.mean",
      map("°C", { AAA: [0.5, -0.2, null], BBB: [0, 1.1, null], CCC: [null, 0.3, 2] }),
    );
    expect(counts).toEqual({
      first: 2000,
      counts: [
        [2, 1],
        [3, 2],
        [1, 1],
      ],
      word: "warmer",
    });
  });

  it("takes 100 as the normal of a share of the normal", () => {
    const counts = yearCounts("precipitation.total", map("% of normal", { AAA: [100, 99, 101] }));
    expect(counts?.counts).toEqual([
      [1, 0],
      [1, 0],
      [1, 1],
    ]);
    expect(counts?.word).toBe("wetter");
  });

  it("says colder where more means colder", () => {
    expect(yearCounts("days.min_at_most_0c", map("days", { AAA: [1, 2, 3] }))?.word).toBe("colder");
  });

  it("has nothing for a measurement without anomalies", () => {
    expect(yearCounts("temperature.mean", map(null, { AAA: [null, null, null] }))).toBeNull();
  });
});

describe("yearSentence", () => {
  const counts = yearCounts(
    "temperature.mean",
    map("°C", { AAA: [0.5, 0.4, null], BBB: [-1, 0.2, null], CCC: [1, null, 0.1] }),
  );

  it("words a year's counts", () => {
    expect(yearSentence(en, counts, 2000)).toBe(
      "2000: 2 of 3 countries with data were warmer than their 1991–2020 normal.",
    );
    expect(yearSentence(en, counts, 2002)).toBe(
      "2002: 1 of 1 country with data was warmer than its 1991–2020 normal.",
    );
  });

  it("is left out for a year outside the file, or one without any anomaly", () => {
    expect(yearSentence(en, counts, 1999)).toBeNull();
    expect(yearSentence(en, counts, 2003)).toBeNull();
    expect(yearSentence(en, null, 2000)).toBeNull();
    const empty = yearCounts("temperature.mean", map("°C", { AAA: [null, null, null] }));
    expect(yearSentence(en, empty, 2001)).toBeNull();
  });
});
