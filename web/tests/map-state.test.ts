import { describe, expect, it } from "vitest";
import {
  defaultState,
  rangeChoices,
  readMapState,
  writeMapState,
  type MapStateOptions,
} from "../src/lib/map-state";

const options: MapStateOptions = {
  spans: {
    "temperature.mean": { first: 1875, last: 2025 },
    "precipitation.total": { first: 1890, last: 2024 },
  },
  defaultMeasurement: "temperature.mean",
};

describe("readMapState", () => {
  it("keeps the station layer in the address, off unless asked for", () => {
    const on = readMapState("?stations=1", options);
    expect(on.stations).toBe(true);
    expect(writeMapState(on, options)).toBe("?stations=1");
    expect(readMapState("?stations=yes", options)).not.toHaveProperty("stations");
  });

  it("gives the default view for an empty query", () => {
    expect(readMapState("", options)).toEqual({
      measurement: "temperature.mean",
      year: 2025,
      from: 1875,
      to: 2025,
    });
  });

  it("reads every parameter", () => {
    expect(readMapState("?m=precipitation.total&year=1990&from=1950&to=2000", options)).toEqual({
      measurement: "precipitation.total",
      year: 1990,
      from: 1950,
      to: 2000,
    });
  });

  it("falls back to the default measurement for an unknown one", () => {
    expect(readMapState("?m=nonsense", options).measurement).toBe("temperature.mean");
    for (const key of ["constructor", "__proto__", "toString"]) {
      expect(readMapState(`?m=${key}`, options)).toEqual(readMapState("", options));
    }
  });

  it("keeps years within the measurement's map years", () => {
    expect(readMapState("?m=precipitation.total&from=1700&to=2100", options)).toMatchObject({
      from: 1890,
      to: 2024,
      year: 2024,
    });
  });

  it("puts a reversed range in order and keeps the year in it", () => {
    expect(readMapState("?from=2000&to=1950&year=2010", options)).toMatchObject({
      from: 1950,
      to: 2000,
      year: 2000,
    });
  });

  it("ignores years that are not years", () => {
    expect(readMapState("?year=20x0&from=-1", options)).toEqual(
      defaultState("temperature.mean", { first: 1875, last: 2025 }),
    );
  });

  it("accepts URLSearchParams", () => {
    expect(readMapState(new URLSearchParams({ year: "1999" }), options).year).toBe(1999);
  });
});

describe("writeMapState", () => {
  it("writes nothing for the default view", () => {
    expect(writeMapState(readMapState("", options), options)).toBe("");
  });

  it("writes only what differs from the default", () => {
    expect(
      writeMapState({ measurement: "temperature.mean", year: 1990, from: 1875, to: 2025 }, options),
    ).toBe("?year=1990");
    expect(
      writeMapState(
        { measurement: "precipitation.total", year: 2024, from: 1890, to: 2024 },
        options,
      ),
    ).toBe("?m=precipitation.total");
  });

  it("round-trips through the URL, so a link reproduces the view", () => {
    const state = { measurement: "precipitation.total", year: 1990, from: 1950, to: 2000 };
    const query = writeMapState(state, options);
    expect(query).toBe("?m=precipitation.total&year=1990&from=1950&to=2000");
    expect(readMapState(query, options)).toEqual(state);
  });
});

describe("the country of a map link", () => {
  it("is read from its slug and written back", () => {
    const state = readMapState("?year=1990&country=grc", options);
    expect(state.country).toBe("GRC");
    expect(writeMapState(state, options)).toBe("?year=1990&country=grc");
  });

  it("is left out when the address names none or nonsense", () => {
    expect(readMapState("?country=GREECE", options)).not.toHaveProperty("country");
    expect(writeMapState(readMapState("", options), options)).toBe("");
  });
});

describe("the view", () => {
  it("is the difference from the normal unless the address asks for values", () => {
    expect(readMapState("", options).view).toBeUndefined();
    expect(readMapState("?view=nonsense", options).view).toBeUndefined();
    expect(readMapState("?view=value", options).view).toBe("value");
  });

  it("is written only when it shows values", () => {
    const state = readMapState("?view=value&year=1990", options);
    expect(writeMapState(state, options)).toBe("?view=value&year=1990");
  });
});

// Review F18: "from" could be set after "to".
describe("rangeChoices", () => {
  const span = { first: 1990, last: 2000 };

  it("offers no start after the end and no end before the start", () => {
    const choices = rangeChoices(span, 1993, 1997);
    expect(choices.from).toEqual([1990, 1991, 1992, 1993, 1994, 1995, 1996, 1997]);
    expect(choices.to).toEqual([1993, 1994, 1995, 1996, 1997, 1998, 1999, 2000]);
  });

  it("keeps a range of one year possible, and no reversed one", () => {
    const choices = rangeChoices(span, 1995, 1995);
    expect(Math.max(...choices.from)).toBe(1995);
    expect(Math.min(...choices.to)).toBe(1995);
  });
});

describe("the projection", () => {
  it("is the globe unless the address asks for the flat map", () => {
    expect(readMapState("", options)).not.toHaveProperty("projection");
    expect(readMapState("?proj=globe", options)).not.toHaveProperty("projection");
    expect(readMapState("?proj=round", options)).not.toHaveProperty("projection");
    const flat = readMapState("?proj=flat", options);
    expect(flat.projection).toBe("flat");
    expect(writeMapState(flat, options)).toBe("?proj=flat");
    expect(writeMapState(readMapState("?proj=globe", options), options)).toBe("");
  });
});
