// Serves the words a country page fetches when its scripts need them
// (docs/design/translations.md, "In the browser"): /files/<version>/words/<language>.<hash>.json,
// as laterWordsPath writes it.
import type { APIRoute, GetStaticPaths } from "astro";
import { dataSet } from "../../../../lib/data/load";
import { langOf, laterWords, SITE_LOCALES } from "../../../../lib/i18n/server";

export const getStaticPaths = (() =>
  SITE_LOCALES.map((locale) => {
    const { path, body } = laterWords(langOf(locale), dataSet());
    const [, version, words] = /^\/files\/([^/]+)\/words\/(.+)\.json$/.exec(path)!;
    return { params: { version, words }, props: { body } };
  })) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  new Response(props["body"] as string, { headers: { "Content-Type": "application/json" } });
