// What each message is for, and its parameters: ../en/stations.ts.
export default {
  notKnown: "Inconnue",
  noYears: "Aucune",
  years: "{span} ({years, plural, one {# année} other {# années}})",
  summary:
    "Stations ayant mesuré {name:the}\u00a0: {every}, dont {reported} avec une valeur en {year}.",
  matches: "{count, plural, one {# station correspond} other {# stations correspondent}} à ce nom.",

  heading: "Stations météorologiques",
  lead:
    "Cette version des données répertorie <span>{count}</span> {total, plural, one {station " +
    "météorologique} other {stations météorologiques}} {place:in}.",
  noneMeasured: "Aucune n’a de valeur pour une mesure de la carte.",
  needsScript:
    "La liste a besoin de JavaScript. La table des stations fait partie des " +
    "<a>téléchargements</a>.",
  show: "Afficher les stations",
  measurement: "Mesure",
  year: "Année",
  name: "Nom de la station",
  station: "Station",
  elevation: "Altitude",
  yearsWithData: "Années avec des données",
  value: "Valeur",
  valueOf: "{name}, {year}",
  terms:
    "Utilisation commerciale interdite\u00a0: la valeur vient d’un <a>fournisseur</a> dont les " +
    "conditions l’interdisent.",
  termsMark: ", utilisation commerciale interdite",
  more: "En afficher plus",
  about:
    "Les années avec des données sont celles qui ont une valeur pour au moins une mesure, quelle " +
    "qu’elle soit. Les valeurs qui n’ont pas passé les <a>contrôles de qualité</a> sont laissées " +
    "de côté.",
} as const;
