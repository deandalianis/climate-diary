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

  function apply(choice: Choice): void {
    host.hide();
    if (choice === "granted") analytics.grant();
    // Withdrawing again repeats the cleanup, in case a cookie outlived the rejection.
    else analytics.withdraw();
  }

  return {
    /** On every page view: apply the stored choice, or ask. */
    start(): void {
      const choice = stored();
      if (choice) apply(choice);
      else host.show();
    },
    choose(choice: Choice): void {
      try {
        host.storage().setItem(CONSENT_KEY, choice);
      } catch {
        // Storage off: the choice holds for this page.
      }
      apply(choice);
    },
    /** The footer button: ask again. */
    reopen(): void {
      host.show();
    },
    /** A `storage` event: an answer given in another tab applies here too. */
    storageChanged(key: string | null, value: string | null): void {
      if (key === CONSENT_KEY && (value === "granted" || value === "denied")) apply(value);
    },
    /** The page came back from the back/forward cache with its old state. */
    restored(): void {
      const choice = stored();
      if (choice) apply(choice);
    },
  };
}
