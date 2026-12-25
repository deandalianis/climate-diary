// What each message is for, and its parameters: ../en/compared.ts.
export default {
  title: "Comparaison avec sa région et avec le monde",
  titleWorld: "Comparaison avec le monde",
  bar: "Région et monde",
  temperature:
    "Température moyenne, {first}–{last}, d’après la réanalyse ERA5 pour tous les lieux\u00a0:",
  columnSeries: "Série",
  columnTrend: "Tendance par décennie",
  columnInterval: "Intervalle de confiance à 95\u202f%",
  columnDifference: "{place}, moins cette série",
  columnMeasurement: "Mesure",
  columnAgainst: "Comparaison avec {place:the}",
  ofStations: "{place}, stations météorologiques",
  ofEra5: "{name}, ERA5",
  ofGpcc: "{name}, GPCC",
  since: "Tendances depuis 1971",
  difference: "{difference} ({low} à {high})",
  detail: "{rate} contre {other} {unit} par décennie, {first}–{last}",
  detailDifference:
    "différence {difference}, intervalle de confiance à 95\u202f% de {low} à {high}",
  yearsAlone:
    "{years, plural, one {# année laissée} other {# années laissées}} de côté, où la moyenne " +
    "n’était que celle {place:of}",
  others: "Autres mesures, d’après les stations météorologiques",
  othersMixed: "Autres mesures, d’après les stations météorologiques sauf mention d’ERA5",
  othersMarked:
    "Autres mesures, d’après les stations météorologiques sauf mention contraire",
  stationTrend:
    "D’après ses stations météorologiques\u00a0: {rate} {unit} par décennie, {first}–{last}",
  noteTested:
    "Une différence est dite nette quand l’intervalle de confiance à 95\u202f% de la tendance de " +
    "l’écart annuel ne contient pas zéro. L’intervalle couvre les hasards d’une année à l’autre, " +
    "pas les défauts de la source.",
  notePart:
    "{place:The} {place:agree, select, p {représentent} other {représente}} {share} des terres " +
    "{region:of} et {place:agree, select, p {comptent} other {compte}} dans sa moyenne\u00a0: la " +
    "différence est donc plus petite que par rapport aux seuls autres pays.",
  notePartWorld:
    "{place:The} {place:agree, select, p {comptent} other {compte}} dans la moyenne du " +
    "monde\u00a0: la différence est donc un peu plus petite que par rapport au reste du monde.",
  noteMost:
    "{place:The} {place:agree, select, p {représentent} other {représente}} {share} des terres " +
    "{region:of}\u00a0: la moyenne de la région est donc surtout celle de ce pays.",
  noteNoSeries:
    "Une région n’a pas de série pour une mesure quand ses pays disposant de relevés couvrent " +
    "moins de la moitié de ses terres pendant trop d’années.",
  noteGauges:
    "Le GPCC est une grille établie à partir de pluviomètres, qui s’arrête en {last}. Les " +
    "intervalles ne tiennent pas compte des changements de pluviomètres, et une partie d’une hausse " +
    "dans les régions neigeuses peut venir de ce que les pluviomètres captent mieux la pluie que la " +
    "neige.",
  noteNoGauges:
    "Une région n’a pas de série du GPCC quand trop peu de ses terres ont des pluviomètres pendant " +
    "trop d’années.",
  ranking:
    "{place}\u00a0: rang {rank} sur {total} selon le réchauffement d’ERA5 depuis 1971\u202f; le " +
    "rang réel peut se situer n’importe où entre {best} et {worst}.",
  toRanking: "Voir le classement",
  toChart: "Les voir sur un même graphique",

  warmedFaster: "Réchauffement plus rapide",
  warmedFasterThan: "Le réchauffement {a:of} a été plus rapide que celui {b:of}.",
  warmedSlower: "Réchauffement plus lent",
  warmedSlowerThan: "Le réchauffement {a:of} a été plus lent que celui {b:of}.",
  cooledSlower: "Refroidissement plus lent",
  cooledSlowerThan: "Le refroidissement {a:of} a été plus lent que celui {b:of}.",
  cooledFaster: "Refroidissement plus rapide",
  cooledFasterThan: "Le refroidissement {a:of} a été plus rapide que celui {b:of}.",
  roseMore: "Hausse plus forte",
  roseMoreThan: "Par comparaison avec {b:the}, la hausse a été plus forte {a:in}.",
  roseLess: "Hausse moins forte",
  roseLessThan: "Par comparaison avec {b:the}, la hausse a été moins forte {a:in}.",
  fellLess: "Baisse moins forte",
  fellLessThan: "Par comparaison avec {b:the}, la baisse a été moins forte {a:in}.",
  fellMore: "Baisse plus forte",
  fellMoreThan: "Par comparaison avec {b:the}, la baisse a été plus forte {a:in}.",
  higher: "Tendance plus élevée",
  higherThan: "La tendance {a:of} est plus élevée que celle {b:of}.",
  lower: "Tendance plus basse",
  lowerThan: "La tendance {a:of} est plus basse que celle {b:of}.",
  unclear: "Pas de différence nette",
  unclearFrom: "Il n’y a pas de différence nette entre la tendance {a:of} et celle {b:of}.",
  alone: "Rien à comparer",
  aloneIn: "La moyenne {b:of} n’est que celle {a:of}\u202f; il n’y a donc rien à comparer.",
  noSeries: "Pas de série à comparer",
  noSeriesOf: "Il n’y a pas de série pour {b:the}.",
  noTrend: "Comparaison impossible",
  noTrendWith:
    "Les années communes aux deux séries, celle {a:of} et celle {b:of}, ne permettent pas de " +
    "comparaison.",
} as const;
