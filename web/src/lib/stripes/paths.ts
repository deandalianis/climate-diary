// The countries that get stripes files: those whose page shows stripes.
import type { GetStaticPaths } from "astro";
import { dataSet } from "../data/load";
import { langOf } from "../i18n/server";
import { countrySlug } from "../paths";
import { stripesPage } from "./model";

export const stripesPaths = (() => {
  const data = dataSet();
  return Object.keys(data.countries()).flatMap((code) => {
    const page = stripesPage(langOf("en"), data, code);
    return page && "stripes" in page
      ? [{ params: { slug: countrySlug(code) }, props: { stripes: page.stripes } }]
      : [];
  });
}) satisfies GetStaticPaths;
