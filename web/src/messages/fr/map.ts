// What each message is for, and its parameters: ../en/map.ts.
export default {
  heading: "Climate Diary\u00a0: carte mondiale du climat",
  loading: "Chargement de la carte…",
  loadingMeasurement: "Chargement\u00a0: {name}…",
  failedMeasurement: "Chargement impossible\u00a0: {name}.",
  retry: "Réessayer",
  failed: "La carte n’a pas pu être chargée. Tous les pays sont aussi sur la <a>page Pays</a>.",
  noWebGl:
    "La carte ne peut pas être dessinée dans ce navigateur, car elle a besoin de WebGL. Tous les " +
    "pays sont sur la <a>page Pays</a>.",
  stationsFailed: "Les stations météorologiques n’ont pas pu être chargées.",

  view: "Affichage de la carte",
  zoomIn: "Zoom avant",
  zoomOut: "Zoom arrière",
  projection: "Projection",
  globe: "Globe",
  flat: "Plane",
  spin: "Faire tourner le globe en continu",

  legendShare: "Part de la normale {period} ({unit})",
  legendDifference: "Écart à la normale {period} ({unit})",
  legendValue: "{name} ({unit})",
  legendValueLog: "{name} ({unit}, échelle logarithmique)",
  legendEra5: "Réanalyse ERA5\u00a0: un modèle, pas des stations",
  legendEra5Value: "Réanalyse ERA5\u00a0: seulement des anomalies sur cette carte",
  noRecords: "Aucun relevé pour cette année",
  stationReported: "Station avec une valeur",
  stationNone: "Sans valeur",
  stationGroup: "Groupe\u00a0: plus clair si plus de stations en ont une",
  restricted: "Utilisation commerciale interdite.",
  licences: "Licences",
  restrictedMap:
    "La carte «\u00a0{name}\u00a0» contient des valeurs soumises à restriction, qui ne peuvent " +
    "pas être utilisées à des fins commerciales.",
  restrictedFiles: "La <a>page Données</a> signale chaque fichier soumis à restriction.",
  close: "Fermer",
  creditsAndPrivacy: "Crédits et confidentialité",
  dataVersion: "Version des données\u00a0: <a>{version}</a>",
  dataSample: "Version des données\u00a0: <span>{version}</span>",

  controls: "Commandes de la carte",
  measurementAndView: "Mesure et affichage",
  measurement: "Mesure",
  notMapped: "{name} (pas de carte)",
  viewChoice: "Affichage",
  viewDifference: "Écart à {period}",
  viewShare: "Part de la normale {period}",
  viewValue: "Valeur",
  stations: "Stations météorologiques",
  play: "Lecture",
  pause: "Pause",
  year: "Année",
  yearOf: "{year}, {name}",
  nameYear: "{name}, {year}",
  yearsMenu: "Années\u00a0: pas à pas et période",
  previousYear: "Année précédente",
  previous: "Précédente",
  nextYear: "Année suivante",
  next: "Suivante",
  yearsOnSlider: "Années du curseur",
  from: "De",
  to: "À",
  worldsLand: "Les terres du monde",
  nameNoReference: "{name} · pas de référence pour {period}",

  sentenceWarmer:
    "{year}\u00a0: plus chaud que la normale {period} dans {above} pays sur les {shown, plural, " +
    "one {#} other {#}} qui ont des données.",
  sentenceColder:
    "{year}\u00a0: plus froid que la normale {period} dans {above} pays sur les {shown, plural, " +
    "one {#} other {#}} qui ont des données.",
  sentenceWetter:
    "{year}\u00a0: plus arrosé que la normale {period} dans {above} pays sur les {shown, plural, " +
    "one {#} other {#}} qui ont des données.",

  placeYear: "{place}, {year}\u00a0: {text}",
  against: "{anomaly} par rapport à {period}",
  againstEra5: "{anomaly} par rapport à {period}, réanalyse ERA5",
  era5ValueOnly:
    "Réanalyse ERA5, seulement des anomalies sur cette carte\u00a0: {anomaly} par rapport à " +
    "{period}",
  noReferenceInline: "pas de référence pour {period}",
  supportStations: "{stations, plural, one {# station} other {# stations}}",
  support:
    "{stations, plural, one {# station} other {# stations}} dans {boxes, plural, one {# maille} " +
    "other {# mailles}}",
  open: "Ouvrir",
  openPlace: "Ouvrir la page {place:of}",
  allStations: "Toutes les stations {place:of}",
  canvas:
    "Carte du monde. Les touches fléchées {projection, select, globe {font tourner le globe} " +
    "other {déplacent la carte}}, plus et moins zooment. Le pays au centre est " +
    "sélectionné\u202f; Entrée ouvre sa page.",
  canvasStations:
    "Carte du monde. Les touches fléchées {projection, select, globe {font tourner le globe} " +
    "other {déplacent la carte}}, plus et moins zooment. La station ou le groupe au centre est " +
    "sélectionné, ou à défaut le pays\u202f; Entrée ouvre sa page ou zoome sur le groupe.",
  noCountry: "Aucun pays au centre de la carte.",

  stationText: "{place}. Altitude\u00a0: {elevation}. Années avec des données\u00a0: {years}.",
  stationTextRestricted:
    "{place}. Altitude\u00a0: {elevation}. Années avec des données\u00a0: {years}. Utilisation " +
    "commerciale interdite.",
  groupYear:
    "{stations, plural, one {# station} other {# stations}}, dont {reported, plural, =0 {aucune} " +
    "other {#}} avec une valeur en {year}.",
  groupLoading:
    "{stations, plural, one {# station} other {# stations}}\u202f; les valeurs de {year} sont en " +
    "cours de chargement.",
  groupZoom: "Zoomez pour les voir une par une.",
  groupFailed:
    "Elles n’ont pas pu être chargées une par une\u202f; déplacez la carte pour réessayer.",
} as const;
