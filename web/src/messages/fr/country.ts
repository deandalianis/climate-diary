// What each message is for, and its parameters: ../en/country.ts.
export default {
  countriesWithRecords: "Pays disposant de relevés, {source}",
  landShare:
    "Moyenne des pays dont les séries de stations météorologiques sont affichées, pondérée par " +
    "la superficie de leurs terres\u202f; en {year}, ils couvraient {share}\u202f% des terres " +
    "{of, select, world {du monde} other {de la région}}.",

  gaugedShare:
    "Moyenne sur {of, select, world {toutes les terres sauf l’Antarctique} other {toutes les terres " +
    "de la région}}, d’après les pluviomètres. En {year}, {share}\u202f% des terres se trouvaient " +
    "dans des mailles ayant un pluviomètre\u202f; le reste est estimé à partir de pluviomètres plus " +
    "éloignés ou, quand aucun n’est proche, fixé à la moyenne de long terme.",
  gaugedTrend:
    "L’intervalle de confiance à 95\u202f% d’une tendance ne tient pas compte des changements de " +
    "pluviomètres, et une partie d’une hausse dans les régions neigeuses peut venir de ce que les " +
    "pluviomètres captent mieux la pluie que la neige.",
  trendRate:
    "{rate} {unit} par décennie {when, select, since {depuis {first}} other {de {first} à " +
    "{last}}}",
  trendUnclearShort:
    "pas de tendance nette {when, select, since {depuis {first}} other {de {first} à {last}}}",
  trendNone: "Cette version des données ne donne pas de tendance pour cette série.",
  trendUnclear:
    "Pas de tendance nette {when, select, since {depuis {first}} other {de {first} à {last}}} " +
    "pour {name:the} (intervalle de confiance à 95\u202f%\u00a0: {low} à {high} {unit} par " +
    "décennie).",
  trendClear:
    "{name:The} {name:agree, select, p {ont} other {a}} {way, select, cooled {diminué} fell " +
    "{diminué} other {augmenté}} d’environ {rate} {unit} par décennie {when, select, since " +
    "{depuis {first}} other {de {first} à {last}}} (intervalle de confiance à 95\u202f%\u00a0: " +
    "{low} à {high}).",
  trendMissing: "Pas de tendance depuis {first}.",
  trendMissingWhy: "Pas de tendance depuis {first}\u00a0: {reason}.",
  trendWithInterval:
    "{rate} {unit} par décennie, {first}–{last} (intervalle de confiance à 95\u202f%\u00a0: " +
    "{low} à {high})",

  normalsSame: "La moyenne {later} est la même que la moyenne {earlier}.",
  normalsChange:
    "La moyenne {later} est {way, select, up {supérieure} other {inférieure}} de {amount} {unit} " +
    "à la moyenne {earlier}.",

  era5World:
    "Il s’agit de la réanalyse ERA5, une reconstitution du temps par un modèle à partir " +
    "d’observations, en moyenne sur toutes les terres, Antarctique compris\u00a0: les terres du " +
    "monde, et non les terres et les océans.",
  era5Region:
    "Il s’agit de la réanalyse ERA5, une reconstitution du temps par un modèle à partir " +
    "d’observations, en moyenne sur les terres des pays de la région.",
  era5Country:
    "Les relevés des stations météorologiques ne suffisent pas ici à établir une série pour le " +
    "pays\u202f; il s’agit donc de la réanalyse ERA5, une reconstitution du temps par un modèle " +
    "à partir d’observations.",
  shownInstead:
    "Source affichée\u00a0: {shown}. {primary}\u00a0: pas de série ici\u202f; raison pour la " +
    "plupart de ses années\u00a0: {reason}.",
  shownInsteadYears:
    "Source affichée\u00a0: {shown}. {primary}\u00a0: seulement {years, plural, one {# année " +
    "affichée} other {# années affichées}} ici, trop peu pour une série.",

  recordsNone:
    "Cette version des données ne contient ici aucune valeur de station météorologique pour " +
    "{name:the}.",
  recordsYears:
    "{source}\u00a0: des valeurs pour {years, plural, one {# année} other {# années}} ({runs}).",
  recordsYearsStations:
    "{source}\u00a0: des valeurs pour {years, plural, one {# année} other {# années}} ({runs}), " +
    "avec au plus {most, plural, one {# station prise en compte} other {# stations prises en " +
    "compte}} dans une même année.",
  recordsNotApplicable: "La mesure est sans objet pour elles.",
  recordsRules:
    "Une série de stations doit avoir une normale 1991–2020 et au moins 30 années " +
    "affichées\u202f; {shown, plural, =0 {aucune de ces années ne remplit} one {seule # de ces " +
    "années remplit} other {seules # de ces années remplissent}} les conditions pour être " +
    "affichée{shown, plural, one {} other {s}}.",
  recordsWhy: "Pourquoi des années des stations sont laissées de côté\u00a0:",
  recordsReason: "{reason}\u00a0: <span>{years}</span> {years, plural, one {année} other {années}}",

  tileTrend:
    "{way, select, warming {Réchauffement} cooling {Refroidissement} other {Tendance}} depuis " +
    "{first}",
  tileEra5: "{label}, ERA5",
  perDecade: "par décennie",
  interval: "Intervalle de confiance à 95\u202f%\u00a0: {low} à {high} {unit}.",
  intervalUnclear:
    "Pas de tendance nette\u00a0: intervalle de confiance à 95\u202f% de {low} à {high} {unit}.",
  tileNormal:
    "{level, select, above {au-dessus de} below {au-dessous de} other {à}} la normale {period}",
  yearsCovered: "Années couvertes",
  stations: "Stations météorologiques",

  lineStripes: "Température moyenne, une bande par année, {first}–{last}",
  lineStripesEra5:
    "Température moyenne d’après la réanalyse ERA5, une bande par année, {first}–{last}",
  lineRecords: "Relevés climatiques {first}–{last}",
  lineNone: "Pas encore de série climatique",
  lineStations:
    "{count, plural, one {# station météorologique} other {# stations météorologiques}}",
  breadcrumb: "Fil d’Ariane",
  showOnMap: "Voir {place:the} sur la carte →",
  showOnMapShort: "Voir <span>{place:the}</span> sur la carte →",

  onThisPage: "Sur cette page",
  barLeft: "Faire défiler les rubriques vers la gauche",
  barRight: "Faire défiler les rubriques vers la droite",
  barLatest: "Dernières valeurs",
  barProjections: "Projections",
  barNearby: "Pays voisins",
  atAGlance: "En bref",
  notCommercial: "Utilisation commerciale interdite",
  restricted:
    "<strong>Utilisation commerciale interdite.</strong> Le fichier de données des séries " +
    "{place:of} contient des valeurs soumises à restriction, qui ne peuvent pas être utilisées à " +
    "des fins commerciales. Leurs licences\u00a0: {licences}. La <a>page Données</a> signale " +
    "chaque fichier soumis à restriction.",
  termsAsk: "Ce que demandent les conditions",
  staysAgainst:
    "Les fichiers CSV, les fichiers des bandes du réchauffement et les projections restent " +
    "établis par rapport à 1991–2020, tels que la version des données les donne.",
  differ:
    "Les stations météorologiques et la réanalyse ERA5 ne donnent pas la même tendance depuis " +
    "1971\u00a0: leur écart dépasse la somme de leurs deux marges d’erreur à 95\u202f%.",
  differYears:
    "Les deux ont été comparées sur les mêmes années, celles des stations météorologiques.",
  noTemperatureApplicable: "Température moyenne\u00a0: sans objet ici.",
  noTemperature: "Pas assez de données pour une série de température moyenne {place:of}.",

  noDataTitle: "Pas assez de données",
  noData: "Cette version des données n’a pas de série climatique pour {place:the}.",
  noDataNoStation: "Aucune station météorologique n’y est répertoriée.",
  noDataStations:
    "Elle y répertorie {count, plural, one {<span>#</span> station météorologique} other " +
    "{<span>#</span> stations météorologiques}}, mais aucune mesure ne remplit les conditions " +
    "d’une série pour le pays.",

  latestTitle: "Dernières valeurs",
  columnMeasurement: "Mesure",
  columnYear: "Année",
  columnValue: "Valeur",
  columnAgainst: "Par rapport à <span>1991–2020</span>",
  columnStations: "Stations cette année-là",
  columnSource: "Source",
  degreeDays:
    "Les degrés-jours sont additionnés sur les années de chauffage et de refroidissement de la " +
    "NOAA, désignées par l’année où elles se terminent\u00a0: dans l’hémisphère nord, une année " +
    "de chauffage va de juillet à juin\u202f; dans l’hémisphère sud, c’est l’année de " +
    "refroidissement.",
  dayCounts:
    "Les nombres de jours utilisent les seuils des États-Unis\u202f; ce ne sont pas les indices " +
    "internationaux de l’ETCCDI.",
  frostFree:
    "Les jours consécutifs sans gel sont ceux qui séparent le dernier gel du printemps du " +
    "premier gel de l’automne (0 °C ou moins) au cours d’une même année. Quand il n’y a pas de " +
    "gel d’un côté, ils sont comptés jusqu’à cette extrémité de l’année\u00a0: un hiver doux ne " +
    "peut rien ajouter de plus, et là où c’est fréquent, le changement réel peut être plus grand.",
  charts: "Graphiques",
  emissionsNote:
    "CO2 issu de la combustion du charbon, du pétrole et du gaz et de la fabrication du ciment, " +
    "compté dans le pays où il est émis. Il ne comprend ni l’utilisation des terres, ni les " +
    "transports maritimes et aériens internationaux, ni les biens qu’un pays importe. Le CO2 se " +
    "mélange dans toute l’atmosphère\u00a0: les émissions d’un pays ne déterminent donc pas sa " +
    "propre température.",
  emissionsData: "Données\u00a0: <a>Global Carbon Project</a>, <a2>{licence}</a2>.",
  emissionsPerPerson: "Les émissions par habitant sont calculées par Climate Diary.",
  restrictedCharts: "<a>Utilisation commerciale interdite</a>\u00a0: {names}.",

  notShownTitle: "Non affiché",
  notShownRule:
    "Une série pour un pays doit avoir une normale 1991–2020 et au moins 30 années comptant " +
    "assez de stations.",
  statusNotApplicable: "Sans objet",
  statusNoBaseline: "Pas assez de données\u00a0: pas de normale 1991–2020",
  statusYears:
    "Pas assez de données\u00a0: <span>{years}</span> {years, plural, one {année} other {années}}",

  sourcesTitle: "Sources",
  downloadCsv: "Télécharger ces séries en CSV",
  notCommercialSentence: "Utilisation commerciale interdite.",
  downloadRestricted:
    "Le fichier contient des valeurs soumises à restriction, venant de <a>fournisseurs</a> dont " +
    "les conditions interdisent l’usage commercial\u202f; ces conditions s’y appliquent.",
  columnsAndLicences: "Colonnes et licences",
  nearbyTitle: "Pays voisins",
} as const;
