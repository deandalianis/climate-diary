// What each message is for, and its parameters: ../en/reference.ts.
export default {
  comparedWith: "Par rapport à",
  presetWmo: "{period} · norme de l’OMM",
  custom: "Autre période…",
  from: "De",
  to: "À",
  apply: "Appliquer",
  note: "Au moins 20 années. Chaque pays est comparé à sa propre moyenne sur ces années.",
  enterYears: "Indiquez une première et une dernière année, par exemple 1971 et 2000.",
  chooseYears: "Choisissez des années de {first} à {latest}.",
  tooShort:
    "Choisissez au moins {least} années\u00a0: {years, plural, one {# année ne suffit} other {# " +
    "années ne suffisent}} pas pour une référence stable.",

  none: "Pas de référence pour {period}",
  noneWhy:
    "Pas de référence pour {period}\u00a0: moins de {least} de ses {years} années ont une valeur.",
  noStripes:
    "Pas de référence pour {period}\u00a0: moins de {least} de ses {years} années ont une " +
    "valeur\u202f; il n’y a donc pas de bandes du réchauffement par rapport à ces années.",
  lineLeftOut:
    "{source}\u00a0: pas de référence pour {period}\u202f; cette courbe est donc laissée de côté.",
  redrawing: "Nouveau tracé par rapport à {period}…",
  redrawn: "La page est tracée par rapport à {period}.",
  failed: "La page n’a pas pu être tracée par rapport à {period}. Réessayez.",
} as const;
