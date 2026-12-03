// Google Analytics 4 behind consent (docs/design/analytics.md). Nothing here reaches
// Google until grant() is called.

export interface AnalyticsHost {
  /** The window: carries gtag's dataLayer and its ga-disable flag. */
  scope: EventTarget;
  cookies: { cookie: string };
  hostname: string;
  href: string;
  referrer: string;
  loadScript: (src: string) => void;
}

export interface Analytics {
  grant(): void;
  withdraw(): void;
}

/** What GA may know about the page: no query or fragment, and no referrer path. */
export function pageContext(href: string, referrer: string) {
  const { origin, pathname } = new URL(href);
  let referrerOrigin = "";
  try {
    const url = new URL(referrer);
    if (url.protocol === "https:" || url.protocol === "http:") referrerOrigin = url.origin;
  } catch {
    // No referrer, or one that is not a URL.
  }
  return { page_location: origin + pathname, page_referrer: referrerOrigin };
}

/** The host and each parent domain a cookie of it could have been set on. */
export function cookieDomains(hostname: string): string[] {
  if (/^[\d.]+$|:/.test(hostname)) return [];
  const labels = hostname.split(".");
  return labels.slice(0, -1).map((_, index) => labels.slice(index).join("."));
}

function deleteAnalyticsCookies({ cookies, hostname }: AnalyticsHost): void {
  const names = cookies.cookie
    .split(";")
    .map((cookie) => cookie.trim().split("=")[0] ?? "")
    .filter((name) => name === "_ga" || name.startsWith("_ga_"));
  const domains = ["", ...cookieDomains(hostname).map((domain) => `; Domain=.${domain}`)];
  for (const name of names)
    for (const domain of domains)
      cookies.cookie = `${name}=; Max-Age=0; Path=/${domain}; SameSite=Lax`;
}

export function createAnalytics(measurementId: string, host: AnalyticsHost): Analytics {
  const scope = host.scope as EventTarget & {
    dataLayer?: unknown[];
    [flag: `ga-disable-${string}`]: boolean;
  };
  let gtag: ((...args: unknown[]) => void) | null = null;

  function load(): void {
    const dataLayer = (scope.dataLayer ??= []);
    gtag = function () {
      // gtag.js ignores plain arrays: it needs the arguments object.
      // eslint-disable-next-line prefer-rest-params
      dataLayer.push(arguments);
    };
    gtag("consent", "default", {
      analytics_storage: "granted",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
    // Set for every event, before the tag starts: fields given only to `config` or to one
    // event do not reach what the tag records on its own (docs/design/analytics.md).
    gtag("set", pageContext(host.href, host.referrer));
    gtag("js", new Date());
    // Sends the page view.
    gtag("config", measurementId, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });
    host.loadScript(
      `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`,
    );
  }

  return {
    grant() {
      scope[`ga-disable-${measurementId}`] = false;
      if (gtag) gtag("consent", "update", { analytics_storage: "granted" });
      else load();
    },
    withdraw() {
      // Google's opt-out flag stops a loaded tag from sending anything, including the
      // pings that denied consent would still allow.
      scope[`ga-disable-${measurementId}`] = true;
      gtag?.("consent", "update", { analytics_storage: "denied" });
      deleteAnalyticsCookies(host);
    },
  };
}
