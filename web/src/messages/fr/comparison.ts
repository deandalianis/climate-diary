// What each message is for, and its parameters: ../en/comparison.ts.
export default {
  heading: "Comparaison des stations et d’ERA5",
  lead:
    "Les pays sur lesquels la méthode a été testée, avec la série des stations de chaque pays à " +
    "côté d’ERA5, telles que les contient cette version des données.",
  sameSource: "Série des stations de chacun\u00a0: {source}.",
  columnCountry: "Pays",
  columnSource: "Série des stations",
  columnYears: "Années comparées",
  columnCorrelation: "Corrélation",
  columnDifference: "Écart quadratique moyen ({unit})",
  columnStations: "Tendance {years}, stations ({unit} par décennie)",
  columnEra5: "Tendance {years}, ERA5 ({unit} par décennie)",
  since: "depuis {first}",
  years: "{years} ({first}–{last})",
  trend: "{rate} ({low} à {high})",
  trendYears: "{trend} ({years})",
  notEnough: "pas assez de données",
  aboutYears:
    "Les <strong>années comparées</strong> sont celles où les deux séries ont une valeur, que " +
    "l’année des stations soit affichée ou non.",
  aboutCorrelation:
    "La <strong>corrélation</strong> dit à quel point les deux séries montent et descendent " +
    "ensemble\u202f; 1 signifie parfaitement à l’unisson.",
  aboutDifference:
    "L’<strong>écart quadratique moyen</strong> est l’écart typique entre les deux séries au " +
    "cours d’une année, une fois retirée de chacune sa propre moyenne sur les années " +
    "comparées\u202f; un décalage constant ne compte donc pas.",
  aboutTrend:
    "Une <strong>tendance</strong> est l’évolution par décennie, avec son intervalle de " +
    "confiance à 95\u202f% entre parenthèses.",
  differ:
    "L’écart entre les deux dépasse la somme de leurs deux marges d’erreur à 95\u202f% {places}.",
  noneDiffers:
    "Là où les deux sont données, l’écart entre elles ne dépasse pas la somme de leurs deux " +
    "marges d’erreur à 95\u202f%.",
  data: "Données\u00a0:",
  restricted:
    "Ces chiffres ne peuvent pas être utilisés à des fins commerciales\u202f; la <a>page " +
    "Données</a> en donne les conditions.",
} as const;
