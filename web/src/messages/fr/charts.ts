// What each message is for, and its parameters: ../en/charts.ts.
export default {
  groupTemperature: "Température",
  groupPrecipitation: "Précipitations",
  groupSnow: "Neige",
  groupOther: "Autres",
  groupFires: "Feux",
  groupEmissions: "Émissions de CO2",

  titleEra5: "{name}, réanalyse ERA5",
  axisAgainst: "{unit} par rapport à {base}",
  axisShare: "{unit} ({base} = 100)",

  legend: "Légende",
  range: "Fourchette à 95\u202f%",
  decadeMean: "Moyenne de la décennie",
  trendSince: "Tendance depuis {first}",
  trendYears: "Tendance {first}–{last}",
  trendInterval: "{trend}, avec son intervalle de confiance à 95\u202f%",
  smooth: "Courbe lissée, simple repère visuel",

  howMade: "Comment ce graphique est établi",
  showTable: "Afficher sous forme de tableau",
  caption: "{title}, année par année",
  columnYear: "Année",
  columnValue: "Valeur",
  columnAgainst: "Par rapport à {base}",
  columnStations: "Stations",
  notShown: "Non affiché",
  notShownWhy: "Non affiché\u00a0: {reason}",
  rangeOf: "{low} à {high} {unit}",
  percentagePoints: "points de pourcentage",
  decades: "Décennies dont au moins 7 des 10 années sont affichées",
  columnDecade: "Décennie",
  columnYearsShown: "Années affichées",
  columnChange: "Par rapport à la décennie précédente",

  madeShare:
    "Valeurs annuelles en part de la normale {base} ({unit}), de {first} à {last}\u00a0: {shown, " +
    "plural, one {# année affichée} other {# années affichées}}{missing, plural, =0 {} one {, # " +
    "non affichée} other {, # non affichées}}. Source\u00a0: {source}.",
  madeAnomaly:
    "Anomalies annuelles par rapport à la moyenne {base}, en {unit}, de {first} à {last}\u00a0: " +
    "{shown, plural, one {# année affichée} other {# années affichées}}{missing, plural, =0 {} " +
    "one {, # non affichée} other {, # non affichées}}. Source\u00a0: {source}.",
  madeValue:
    "Valeurs annuelles, en {unit}, de {first} à {last}\u00a0: {shown, plural, one {# année " +
    "affichée} other {# années affichées}}{missing, plural, =0 {} one {, # non affichée} other " +
    "{, # non affichées}}. Source\u00a0: {source}.",
  highestLatest:
    "Maximum\u00a0: {high} en {highYear}. Dernière valeur\u00a0: {latest} en {latestYear}.",
  highestLowest: "Maximum\u00a0: {high} en {highYear}. Minimum\u00a0: {low} en {lowYear}.",
  latestDecade:
    "Moyenne de la dernière décennie ayant assez d’années, {first}–{last}\u00a0: {value}.",
  latestDecadeChange:
    "Moyenne de la dernière décennie ayant assez d’années, {first}–{last}\u00a0: {value}, soit " +
    "{change} par rapport à la décennie précédente.",
  smoothLine:
    "L’épaisse courbe pâle est une courbe lissée (LOWESS) des valeurs annuelles, simple repère " +
    "visuel.",
  lineDashed: "La courbe en tirets montre, à titre de comparaison\u00a0: {source}.",
  lineDotted: "La courbe en pointillés montre, à titre de comparaison\u00a0: {source}.",
  correlation:
    "D’une année à l’autre, sa corrélation avec les stations est de {value}, 1 étant une " +
    "concordance parfaite. Son évolution à long terme n’est pas fiable pour cette mesure\u202f; " +
    "elle n’a donc pas de tendance ici.",
  bothTrends:
    "Les tendances des deux sources\u00a0: {source}, {trend}\u202f; {otherSource}, {otherTrend}.",
  bothTrendsDiffer:
    "Les tendances des deux sources\u00a0: {source}, {trend}\u202f; {otherSource}, {otherTrend}. " +
    "Leur écart dépasse la somme de leurs marges d’erreur.",
  era5Shown:
    "Les relevés des stations météorologiques ne suffisent pas ici à établir une série pour le " +
    "pays\u202f; c’est donc ERA5 qui est affichée.",
  era5DayAndNight:
    "ERA5 est une reconstitution du temps par un modèle, en moyenne sur toute la superficie. Ses " +
    "maximales et minimales quotidiennes peuvent être nettement moins marquées que celles que " +
    "mesure une station\u00a0: lisez leur évolution, pas leur niveau. Ne concluez pas d’ERA5 que " +
    "les journées ou les nuits se sont réchauffées plus vite\u00a0: elle n’est pas assez sûre " +
    "pour cela.",

  prompt:
    "Pointez le graphique, ou sélectionnez-le et utilisez les touches fléchées, pour lire les " +
    "valeurs d’une année.",
  chart: "Graphique",
  roleDescription: "graphique",
  readout: "{year}\u00a0: {values}",
  readoutNone: "{year}\u00a0: pas de valeur",
} as const;
