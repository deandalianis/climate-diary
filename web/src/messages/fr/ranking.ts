// What each message is for, and its parameters: ../en/ranking.ts.
export default {
  title: "Pays classés selon leur réchauffement",
  description:
    "À quelle vitesse {total} pays et territoires se sont réchauffés de {first} à {last}, avec " +
    "le degré de certitude de chaque rang et les stations météorologiques qui l’appuient.",
  lead:
    "{total} pays et territoires selon la tendance de leur température moyenne, {first}–{last}. " +
    "L’ordre est moins certain qu’il n’y paraît.",
  sureTitle: "À quel point un rang est-il sûr\u202f?",
  sure:
    "Les fourchettes de rangs sont larges\u00a0: la moitié d’entre elles s’étendent sur {median} " +
    "rangs ou plus. Seuls {upper} des {total} sont nettement dans la moitié supérieure, et " +
    "{lower} dans la moitié inférieure. Des fourchettes qui se chevauchent ne permettent pas de " +
    "dire lequel de deux pays s’est réchauffé le plus vite.",
  region: "Région",
  allRegions: "Toutes les régions",
  hide: "Masquer les pays sans tendance des stations",
  showing: "{shown} affichés sur {total}. Les rangs restent ceux parmi les {total}.",
  none: "Aucun pays ne correspond à ce choix.",
  columnPlace: "Rang",
  columnCountry: "Pays",
  columnRate: "Tendance d’ERA5, °C par décennie",
  columnRange: "Fourchette de rangs",
  columnStation: "Tendance des stations météorologiques",
  columnLess: "Stations moins ERA5",
  columnRecords: "Relevés des stations",
  noStationTrend: "Pas de tendance des stations",
  whyNoStations: "pas de série de stations",
  whyNotEnoughData: "pas assez de données pour une série",
  whyNotApplicable: "sans objet",
  noRecords:
    "Aucune station dans une année typique{years, plural, =0 {} one {\u202f; # année a une " +
    "valeur} other {\u202f; # années ont une valeur}}",
  records:
    "{stations, plural, one {# station} other {# stations}}, {years, plural, one {# année} other " +
    "{# années}}, {land} des terres près d’une station",
  how: "Comment lire ce classement",
  howOrder:
    "L’ordre suit la réanalyse ERA5, une reconstitution du temps par un modèle à partir " +
    "d’observations. Elle est établie de la même façon pour tous les pays et n’a pas de " +
    "lacunes\u202f; les vitesses peuvent donc être comparées. La page d’un pays peut donner à la " +
    "place la tendance de ses stations météorologiques.",
  howRange:
    "La fourchette de rangs contient le vrai rang d’un pays environ 95 fois sur 100, pour un " +
    "pays à la fois. Elle vient d’un test de la différence entre tous les pays pris deux à deux, " +
    "avec une correction pour le grand nombre de tests. Des tendances égales partagent un même " +
    "rang.",
  howStations:
    "ERA5 a un chiffre partout, même là où presque personne n’a mesuré. Les colonnes des " +
    "stations montrent ce qu’il y a à côté\u00a0: les stations d’une année typique, le nombre " +
    "d’années qui ont une valeur sur les {window} de la période, et la part des terres du pays " +
    "située dans des mailles qui ont une station dans une année typique. Une ligne sans tendance " +
    "des stations ne repose que sur le modèle.",
  howLess:
    "«\u00a0Stations moins ERA5\u00a0» est la différence entre les deux tendances sur les mêmes " +
    "années, avec son intervalle de confiance à 95\u202f%. Quand l’intervalle ne contient pas " +
    "zéro, les deux sources diffèrent.",
  howErrors:
    "Les fourchettes ne couvrent pas les erreurs d’ERA5 elle-même. Celles-ci sont plus grandes " +
    "là où peu d’observations l’alimentent, et des décalages sont surtout probables autour de " +
    "1979, quand les satellites sont arrivés.",
  howTerritories:
    "La liste contient l’Antarctique, des îles inhabitées et beaucoup de petits territoires. Les " +
    "plus petits prennent la valeur des quelques mailles qu’ils touchent, qui peuvent être " +
    "surtout de la mer.",
  toCompare: "Comparer des lieux sur un graphique",
} as const;
