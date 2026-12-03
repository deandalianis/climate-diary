// The build settings of analytics and search-console verification
// (docs/design/analytics.md, "Build settings"). Read from the environment by
// astro.config.mjs only; none has a default, so a build without them measures nothing.

/**
 * @param {Record<string, string | undefined>} env
 * @param {string} name
 * @param {RegExp} shape
 * @returns {string} the trimmed value, or "" when unset
 */
function read(env, name, shape) {
  const value = env[name]?.trim() ?? "";
  if (value && !shape.test(value)) throw new Error(`${name} does not look like ${shape}`);
  return value;
}

/** @param {Record<string, string | undefined>} env */
export function siteSettings(env) {
  const verification = [
    ["google-site-verification", "PUBLIC_GOOGLE_SITE_VERIFICATION"],
    ["msvalidate.01", "PUBLIC_BING_SITE_VERIFICATION"],
  ].flatMap(([name = "", variable = ""]) => {
    const content = read(env, variable, /^[A-Za-z0-9_-]+$/);
    return content ? [{ name, content }] : [];
  });
  return {
    gaMeasurementId: read(env, "PUBLIC_GA_MEASUREMENT_ID", /^G-[A-Z0-9]+$/),
    verification,
  };
}
