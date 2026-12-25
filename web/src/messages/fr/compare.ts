// What each message is for, and its parameters: ../en/compare.ts.
export default {
  title: "Comparer des pays et des régions",
  description:
    "Tracez côte à côte le climat annuel de cinq lieux au plus (pays, régions du monde ou monde " +
    "entier), chacun par rapport à sa propre normale 1991–2020, avec sa tendance depuis 1971.",
  lead:
    "Jusqu’à cinq lieux (pays, régions ou monde entier) pour une même mesure, chacun par rapport " +
    "à sa propre normale 1991–2020.",
  measurement: "Mesure",
  place: "Pays ou région",
  choosePlace: "Choisissez un lieu",
  add: "Ajouter",
  chosen: "Lieux sur le graphique",
  remove: "Retirer {place}",
  groupWorld: "Monde",
  groupContinents: "Continents",
  groupRegions: "Régions",
  groupCountries: "Pays",
  loading: "Chargement des séries…",
  noScript:
    "Cette page a besoin de JavaScript pour tracer un graphique. Sans lui, voyez <a>les pages de " +
    "tous les pays et régions</a>.",
  noScriptRanking:
    "Cette page a besoin de JavaScript pour tracer un graphique. Sans lui, voyez <a2>les pays " +
    "classés selon leur réchauffement</a2> ou <a>les pages de tous les pays et régions</a>.",
  toRanking: "Tous les pays classés selon la vitesse de leur réchauffement",

  noticeLoad: "Les séries n’ont pas pu être chargées. Vérifiez votre connexion et réessayez.",
  noticeChoose: "Choisissez un lieu à ajouter.",
  noticeFull: "Le graphique contient au plus {most} lieux. Retirez-en un pour en ajouter un autre.",
  noticeAlready: "{place}\u00a0: déjà sur le graphique.",
  noticeEmpty: "Aucun lieu n’est choisi. Ajoutez-en un pour tracer le graphique.",
  noticeUnknown: "Lieux laissés de côté, car absents de ces données\u00a0: {places}.",
  noticeRepeated: "Un lieu nommé deux fois n’est tracé qu’une fois.",
  noticeExtra: "Seuls les {most} premiers lieux sont tracés.",
  noticeMeasurement:
    "Ces données ne permettent pas de comparer cette mesure\u202f; c’est donc la température " +
    "moyenne qui est affichée.",
  noticeNone: "Aucun des lieux choisis n’a de série pour cette mesure\u00a0: {name}.",

  figure: "{name}\u00a0: {places}",
  figurePlace: "{place}",
  axis: "{name}\u00a0: écart à la moyenne 1991–2020 de chaque lieu, {unit}",
  axisRatio: "{name}\u00a0: pourcentage de la moyenne 1991–2020 de chaque lieu",
  lines:
    "Les traits fins sont les années, les traits épais une courbe lissée (LOWESS), simple repère " +
    "visuel. Une interruption est une année sans valeur.",
  trends: "Tendance de chaque lieu depuis 1971",
  values: "Toutes les valeurs sous forme de tableau",
  caption: "{name}, {unit}, par année",
  year: "Année",
  columnPlace: "Lieu",
  columnTrend: "Tendance par décennie",
  columnInterval: "Intervalle de confiance à 95\u202f%",
  columnYears: "Années",
  columnAbout: "À propos de la série",
  noTrend: "Pas de tendance",
  noTrendWhy: "Pas de tendance\u00a0: {reason}",
  noClearTrend: "pas de tendance nette",
  land: "Moyenne des pays disposant de relevés, qui couvraient {share} des terres en {year}.",
  gauged: "En {year}, {share} de ses terres se trouvaient dans des mailles ayant un pluviomètre.",
  most:
    "{place:The} {place:agree, select, p {représentent} other {représente}} {share} des terres " +
    "de la région.",
  missingCountry: "Pas assez de données pour établir une série ici.",
  missingRegion:
    "Pas de série\u00a0: les années où les pays disposant de relevés couvrent la moitié des " +
    "terres sont trop peu nombreuses.",
  missingWorld:
    "Pas de série\u00a0: les années où les pays disposant de relevés couvrent un quart des " +
    "terres sont trop peu nombreuses.",
  missingGauges:
    "Pas de série\u00a0: pendant trop d’années, une trop petite part des terres a des pluviomètres.",
  missingAbsent: "Ces données ne contiennent pas de série pour cette mesure ici.",
  missingNotApplicable: "Sans objet ici.",
  untested:
    "La page ne dit pas lequel des lieux choisis a changé le plus vite\u00a0: des intervalles " +
    "qui se chevauchent ne permettent pas d’en décider. La page de chaque pays contient une " +
    "comparaison testée avec sa région et avec le monde.",

  how: "Comment lire cette page",
  howStations: "Toutes les mesures proviennent de stations météorologiques.",
  howEra5:
    "{names}\u00a0: {count, plural, one {cette mesure provient} other {ces mesures proviennent}} " +
    "de la réanalyse ERA5 pour tous les lieux, afin que toutes les courbes soient établies de la " +
    "même façon. {rain, select, yes {Sauf les précipitations, toutes} other {Toutes}} les autres " +
    "mesures proviennent de stations météorologiques. La page d’un " +
    "pays peut afficher sa température d’après les stations, avec une tendance différente{count, " +
    "plural, one {.} other {. Les deux peuvent différer nettement pour les maximales et les " +
    "minimales. Les petites îles n’ont ni maximale ni minimale d’ERA5, car le modèle leur " +
    "attribue l’air qui est au-dessus de la mer.}}",
  howGpcc:
    "Les précipitations proviennent du GPCC, une grille établie à partir de pluviomètres, pour tous " +
    "les lieux comparés, et s’arrêtent en {last}. Un pays n’en a que si ses stations " +
    "météorologiques donnent une série. La page d’un pays montre plutôt ses stations " +
    "météorologiques, avec une tendance qui peut différer. Les intervalles ne tiennent pas compte " +
    "des changements de pluviomètres, et une partie d’une hausse dans les régions neigeuses peut " +
    "venir de ce que les pluviomètres captent mieux la pluie que la neige.",
  howMeans:
    "Pour une région ou pour le monde, une mesure issue des stations est la moyenne des pays " +
    "disposant de relevés, pondérée par la superficie de leurs terres. Une année n’est affichée " +
    "pour une région que si ces pays couvrent au moins la moitié de ses terres, et pour le monde " +
    "que s’ils en couvrent un quart.",
  howNormal:
    "Chaque courbe est un écart à la propre normale du lieu. Elle montre de combien un lieu a " +
    "changé, et non s’il est plus chaud ou plus humide qu’un autre. La normale est toujours " +
    "1991–2020\u202f; une autre période déplacerait la ligne du zéro, mais pas les tendances.",
  howRegions:
    "Les régions sont celles de la norme M49 des Nations Unies, un découpage statistique qui " +
    "n’implique aucune prise de position sur l’appartenance politique d’un pays ou d’un " +
    "territoire.",
  toMethodology: "Comment les chiffres sont établis",
} as const;
