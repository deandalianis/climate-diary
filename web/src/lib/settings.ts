// The build settings pages read (astro.config.mjs; docs/design/analytics.md, contact.md).

/** The GA4 measurement ID of this build, or "" for none. */
export const GA_MEASUREMENT_ID: string = __GA_MEASUREMENT_ID__;

/** Search consoles' verification meta tags of this build. */
export const SITE_VERIFICATION = __SITE_VERIFICATION__;

/** The contact form's Web3Forms access key, or "" where this build has no form. */
export const WEB3FORMS_ACCESS_KEY: string = __WEB3FORMS_ACCESS_KEY__;
