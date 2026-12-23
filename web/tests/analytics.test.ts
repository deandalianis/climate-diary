// Consent and GA4 against a stand-in for the browser (docs/design/analytics.md).
import { describe, expect, it } from "vitest";
import { siteSettings } from "../scripts/site-settings.mjs";
import { cookieDomains, createAnalytics, pageContext } from "../src/lib/analytics";
import { CONSENT_KEY, createConsent } from "../src/lib/consent";

const ID = "G-TEST123";

/** A cookie jar behaving as `document.cookie` does for this code. */
function jar(initial: Record<string, string> = {}) {
  const held = new Map(Object.entries(initial));
  return {
    names: () => [...held.keys()],
    get cookie() {
      return [...held].map(([name, value]) => `${name}=${value}`).join("; ");
    },
    set cookie(text: string) {
      const [pair = "", ...attributes] = text.split(";").map((part) => part.trim());
      const [name = "", value = ""] = pair.split("=");
      if (attributes.includes("Max-Age=0")) held.delete(name);
      else held.set(name, value);
    },
  };
}

function browser({ cookies = {}, choice = null as string | null, storage = true } = {}) {
  const requests: string[] = [];
  const stored = new Map<string, string>(choice ? [[CONSENT_KEY, choice]] : []);
  const cookieJar = jar(cookies);
  const scope = new EventTarget() as EventTarget & {
    dataLayer?: IArguments[];
    "ga-disable-G-TEST123"?: boolean;
  };
  const analytics = createAnalytics(ID, {
    scope,
    cookies: cookieJar,
    hostname: "climatediary.org",
    href: "https://climatediary.org/?country=grc&year=2022#top",
    referrer: "https://www.example.org/search?q=greece",
    loadScript: (src) => requests.push(src),
  });
  const banner = { open: false };
  const consent = createConsent(analytics, {
    storage: () => {
      if (!storage) throw new Error("storage is off");
      return {
        getItem: (key: string) => stored.get(key) ?? null,
        setItem: (key: string, value: string) => void stored.set(key, value),
      };
    },
    show: () => (banner.open = true),
    hide: () => (banner.open = false),
  });
  const sent = () => (scope.dataLayer ?? []).map((args) => [...args]);
  return { requests, stored, cookieJar, scope, banner, consent, sent };
}

describe("before consent", () => {
  it("asks, and requests nothing from Google", () => {
    const page = browser();
    page.consent.start();
    expect(page.banner.open).toBe(true);
    expect(page.requests).toEqual([]);
    expect(page.sent()).toEqual([]);
    expect(page.cookieJar.names()).toEqual([]);
  });
});

describe("after a reject", () => {
  it("requests nothing from Google, and remembers", () => {
    const page = browser();
    page.consent.start();
    page.consent.choose("denied");
    expect(page.banner.open).toBe(false);
    expect(page.stored.get(CONSENT_KEY)).toBe("denied");
    expect(page.requests).toEqual([]);
    expect(page.sent()).toEqual([]);
    expect(page.cookieJar.names()).toEqual([]);
  });

  it("stays silent on later pages and deletes cookies left behind", () => {
    const page = browser({ choice: "denied", cookies: { _ga: "1", _ga_TEST123: "2", theme: "x" } });
    page.consent.start();
    expect(page.banner.open).toBe(false);
    expect(page.requests).toEqual([]);
    expect(page.cookieJar.names()).toEqual(["theme"]);
  });

  it("stops a tag already loaded and deletes its cookies", () => {
    const page = browser({ choice: "granted" });
    page.consent.start();
    page.cookieJar.cookie = "_ga=1";
    page.cookieJar.cookie = "_ga_TEST123=2";
    page.consent.reopen();
    expect(page.banner.open).toBe(true);
    page.consent.choose("denied");
    expect(page.scope["ga-disable-G-TEST123"]).toBe(true);
    expect(page.sent().at(-1)).toEqual(["consent", "update", { analytics_storage: "denied" }]);
    expect(page.cookieJar.names()).toEqual([]);
    expect(page.requests).toHaveLength(1);
  });

  it("applies a rejection made in another tab, or before a page came back from cache", () => {
    const tab = browser({ choice: "granted" });
    tab.consent.start();
    tab.consent.storageChanged("theme", "denied");
    expect(tab.scope["ga-disable-G-TEST123"]).toBe(false);
    tab.consent.storageChanged(CONSENT_KEY, "denied");
    expect(tab.scope["ga-disable-G-TEST123"]).toBe(true);

    const cached = browser({ choice: "granted" });
    cached.consent.start();
    cached.stored.set(CONSENT_KEY, "denied");
    cached.consent.restored();
    expect(cached.scope["ga-disable-G-TEST123"]).toBe(true);
  });
});

describe("an answer given elsewhere", () => {
  it("closes the banner of another tab, and of a page back from cache", () => {
    const tab = browser();
    tab.consent.start();
    tab.consent.storageChanged(CONSENT_KEY, "granted");
    expect(tab.banner.open).toBe(false);
    expect(tab.requests).toHaveLength(1);

    const cached = browser();
    cached.consent.start();
    cached.consent.restored();
    expect(cached.banner.open).toBe(true);
    cached.stored.set(CONSENT_KEY, "granted");
    cached.consent.restored();
    expect(cached.banner.open).toBe(false);
    expect(cached.requests).toHaveLength(1);
  });
});

describe("after consent", () => {
  it("loads the tag once, with one page view that has no query or referrer path", () => {
    const page = browser();
    page.consent.start();
    page.consent.choose("granted");
    expect(page.requests).toEqual([`https://www.googletagmanager.com/gtag/js?id=${ID}`]);
    expect(page.sent().map(([command]) => command)).toEqual(["consent", "set", "js", "config"]);
    expect(page.sent()[0]).toEqual([
      "consent",
      "default",
      {
        analytics_storage: "granted",
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
      },
    ]);
    // Set before the config, so the events Google's tag adds itself get them too.
    expect(page.sent()[1]).toEqual([
      "set",
      {
        page_location: "https://climatediary.org/",
        page_referrer: "https://www.example.org",
      },
    ]);
    // The config sends the page view; a second page_view event would count it twice.
    expect(page.sent()[3]).toEqual([
      "config",
      ID,
      { allow_google_signals: false, allow_ad_personalization_signals: false },
    ]);
    page.consent.choose("denied");
    page.consent.choose("granted");
    expect(page.requests).toHaveLength(1);
    expect(page.scope["ga-disable-G-TEST123"]).toBe(false);
    expect(page.sent().at(-1)).toEqual(["consent", "update", { analytics_storage: "granted" }]);
  });

  it("is remembered on the next page", () => {
    const page = browser({ choice: "granted" });
    page.consent.start();
    expect(page.banner.open).toBe(false);
    expect(page.requests).toHaveLength(1);
  });

  it("still applies to the page when storage is off", () => {
    const page = browser({ storage: false });
    page.consent.start();
    expect(page.banner.open).toBe(true);
    page.consent.choose("granted");
    expect(page.banner.open).toBe(false);
    expect(page.requests).toHaveLength(1);
  });

  it("takes only a stored choice it wrote", () => {
    const page = browser({ choice: "yes" });
    page.consent.start();
    expect(page.banner.open).toBe(true);
    expect(page.requests).toEqual([]);
  });
});

describe("what Google may know of an address", () => {
  it("leaves out query, fragment and the referrer's path", () => {
    expect(pageContext("https://a.test/x/?y=1#z", "")).toEqual({
      page_location: "https://a.test/x/",
      page_referrer: "",
    });
    expect(pageContext("https://a.test/", "android-app://com.example/x").page_referrer).toBe("");
  });

  it("names every domain a cookie could sit on", () => {
    expect(cookieDomains("climatediary.org")).toEqual(["climatediary.org"]);
    expect(cookieDomains("www.climatediary.org")).toEqual([
      "www.climatediary.org",
      "climatediary.org",
    ]);
    expect(cookieDomains("localhost")).toEqual([]);
    expect(cookieDomains("127.0.0.1")).toEqual([]);
  });
});

describe("the build settings", () => {
  it("are empty unless set", () => {
    expect(siteSettings({})).toEqual({ gaMeasurementId: "", verification: [], web3formsKey: "" });
    expect(siteSettings({ PUBLIC_GA_MEASUREMENT_ID: "  " }).gaMeasurementId).toBe("");
  });

  it("are read trimmed", () => {
    expect(
      siteSettings({
        PUBLIC_GA_MEASUREMENT_ID: ` ${ID}\n`,
        PUBLIC_GOOGLE_SITE_VERIFICATION: "ab_C-1",
        PUBLIC_BING_SITE_VERIFICATION: "0F1E",
        PUBLIC_WEB3FORMS_ACCESS_KEY: " 00000000-0000-4000-8000-000000000000\n",
      }),
    ).toEqual({
      gaMeasurementId: ID,
      verification: [
        { name: "google-site-verification", content: "ab_C-1" },
        { name: "msvalidate.01", content: "0F1E" },
      ],
      web3formsKey: "00000000-0000-4000-8000-000000000000",
    });
  });

  it("stop the build on a value of the wrong shape", () => {
    for (const value of ["UA-1234-1", "G-", "g-abc", 'G-ABC"']) {
      expect(() => siteSettings({ PUBLIC_GA_MEASUREMENT_ID: value }), value).toThrow(
        /PUBLIC_GA_MEASUREMENT_ID/,
      );
    }
    expect(() =>
      siteSettings({ PUBLIC_GOOGLE_SITE_VERIFICATION: '<meta name="x" content="y">' }),
    ).toThrow(/PUBLIC_GOOGLE_SITE_VERIFICATION/);
    expect(() => siteSettings({ PUBLIC_WEB3FORMS_ACCESS_KEY: "me@example.org" })).toThrow(
      /PUBLIC_WEB3FORMS_ACCESS_KEY/,
    );
  });
});
