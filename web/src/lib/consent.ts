// The visitor's choice about analytics (docs/design/analytics.md, "Consent").
import type { Analytics } from "./analytics";

/** The localStorage key of the choice. */
export const CONSENT_KEY = "climate-diary.analytics-consent";

export type Choice = "granted" | "denied";

export interface ConsentHost {
  /** localStorage; reading it may throw when storage is off. */
  storage: () => Pick<Storage, "getItem" | "setItem">;
  /** Show and hide the banner. */
  show: () => void;
  hide: () => void;
}

export function createConsent(analytics: Analytics, host: ConsentHost) {
  function stored(): Choice | null {
    try {
      const value = host.storage().getItem(CONSENT_KEY);
      return value === "granted" || value === "denied" ? value : null;
    } catch {
      return null;
    }
  }

  function withdrawHere(): void {
    host.hide();
    analytics.withdraw();
  }

  return {
    /** On every page view: apply the stored choice, or ask. */
    start(): void {
      const choice = stored();
      if (choice === "granted") analytics.grant();
      // Repeats the cleanup in case a cookie outlived the rejection.
      else if (choice === "denied") analytics.withdraw();
      else host.show();
    },
    choose(choice: Choice): void {
      try {
        host.storage().setItem(CONSENT_KEY, choice);
      } catch {
        // Storage off: the choice holds for this page.
      }
      host.hide();
      if (choice === "granted") analytics.grant();
      else analytics.withdraw();
    },
    /** The footer button: ask again. */
    reopen(): void {
      host.show();
    },
    /** A `storage` event: a rejection made in another tab applies here too. */
    storageChanged(key: string | null, value: string | null): void {
      if (key === CONSENT_KEY && value === "denied") withdrawHere();
    },
    /** The page came back from the back/forward cache with its old state. */
    restored(): void {
      if (stored() === "denied") withdrawHere();
    },
  };
}
