// What each message is for, and its parameters: ../en/page.ts.
export default {
  prompt:
    "Pointez le graphique, ou sélectionnez-le et utilisez les touches fléchées, pour lire les " +
    "valeurs d’une année.",
  chart: "Graphique",
  roleDescription: "graphique",
  readout: "{year}\u00a0: {values}",
  readoutNone: "{year}\u00a0: pas de valeur",
  stationsLoading: "Chargement des stations…",
  stationsFailed: "Les stations n’ont pas pu être chargées.",
  stationsAgain: "Réessayer",
} as const;
