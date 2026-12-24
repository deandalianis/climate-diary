// The description inside the stripes files (docs/design/warming-stripes.md, "Files"). One file
// serves every language, so it is English, as the credits and terms in it are.
import type { Lang } from "../i18n/lang";
import { STRIPE_SPREAD } from "../map/colour";
import { spansText } from "../years";
import { BASELINE, CONCEPT_URL, type Stripes } from "./model";

export function stripesDescription(l: Lang, s: Stripes): string {
  return [
    `Mean temperature, one stripe per year from ${s.first} to ${s.last}: each year's ` +
      `difference from the ${BASELINE} mean, blue below and red above, on a scale of ` +
      `${STRIPE_SPREAD} °C each side shared by every country.`,
    s.gaps.length ? `Hatched: no value (${spansText(l, s.gaps)}).` : "",
    `Data: ${s.source}, as processed by Climate Diary. Credit: ${s.credit}.`,
    ...s.licences.map((licence) => `${licence.name}: ${licence.conditions} (${licence.url})`),
    s.commercialUse ? "" : "Not for commercial use: see the data terms of Climate Diary.",
    s.restrictions.length
      ? `The data file of this series includes restricted values. ` +
        s.restrictions
          .map((licence) => `${licence.name}: ${licence.conditions} (${licence.url})`)
          .join(" ")
      : "",
    `Warming stripes concept: ${l.t("stripes.author")}, ${CONCEPT_URL} (CC BY 4.0).`,
  ]
    .filter(Boolean)
    .join(" ");
}
