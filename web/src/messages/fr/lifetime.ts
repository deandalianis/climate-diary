// What each message is for, and its parameters: ../en/lifetime.ts.
export default {
  title: "La météo de votre vie",
  description:
    "Choisissez un pays et votre année de naissance, et voyez comment les jours de forte " +
    "chaleur, les jours de gel et la pluie ont changé depuis vos dix premières années.",
  lead:
    "Les jours de forte chaleur, les jours de gel et la pluie pendant vos dix premières années, " +
    "comparés aux dix dernières. Choisissez un pays et votre année de naissance.",
  country: "Pays",
  chooseCountry: "Choisissez un pays",
  born: "Votre année de naissance",
  bornHint: "Quatre chiffres, de {first} à {last}",
  submit: "Voir le changement",
  private:
    "L’année reste dans votre navigateur\u00a0: elle ne nous est pas envoyée, et cette page n’a " +
    "pas de mesure d’audience.",
  privateTown:
    "L’année et la ville restent dans votre navigateur\u00a0: elles ne nous sont pas envoyées, " +
    "et cette page n’a pas de mesure d’audience. Pour une ville, la page nous demande les villes " +
    "de son pays et les stations météorologiques de la zone qui l’entoure, laquelle contient au " +
    "moins 100 villes ou toutes celles du pays. L’adresse d’un résultat contient la ville et " +
    "l’année\u202f; un lien que vous partagez les contient donc aussi.",
  loading: "Chargement de la comparaison…",
  noScript:
    "Cette page a besoin de JavaScript pour comparer. Les pages des pays donnent toutes les " +
    "valeurs annuelles sans lui. <a>Tous les pays</a>",

  town: "Ville (facultatif)",
  townHint: "Laissez vide pour tout le pays",
  townList: "Villes",
  townLoading: "Chargement des villes…",
  townMatches: "{found, plural, one {# résultat.} other {# résultats.}}",
  townMatchesMore:
    "Les {shown} premiers résultats sur {found}. Continuez à écrire pour les préciser.",
  townNoMatch: "Aucune ville de la liste ne commence ainsi.",
  townNone:
    "{place}\u00a0: aucune station météorologique ne peut répondre pour une ville\u202f; la " +
    "comparaison est donc celle du pays.",
  townCredit: "Noms et positions des villes\u00a0: <a>GeoNames</a>, <a2>CC BY 4.0</a2>",
  townNear: "vers {town}",

  errorTownUnknown:
    "«\u00a0{typed}\u00a0» n’est pas dans la liste des villes. Choisissez une ville de la liste, " +
    "ou laissez le champ vide.",
  errorTownSeveral:
    "Plusieurs villes s’appellent «\u00a0{typed}\u00a0». Choisissez-en une dans la liste, ou " +
    "laissez le champ vide.",
  errorTownGone:
    "La ville de cette adresse n’est pas dans la liste. Choisissez-en une, ou laissez le champ " +
    "vide.",
  errorTowns: "Les villes n’ont pas pu être chargées. Réessayez, ou laissez le champ vide.",
  errorCountry: "Choisissez un pays.",
  errorBorn: "Écrivez votre année de naissance en quatre chiffres, de {first} à {last}.",
  errorLoad: "La comparaison n’a pas pu être chargée. Vérifiez votre connexion et réessayez.",

  result: "{place}, pour une personne née en {born}",
  average:
    "Chaque chiffre est une moyenne des stations météorologiques du pays\u202f; votre ville peut " +
    "s’en écarter.",
  none:
    "{place}\u00a0: aucune comparaison possible, quelle que soit l’année de naissance. Chaque " +
    "mesure dit pourquoi.",
  overlap:
    "Vos dix premières années, {firstSpan}, ont des années en commun avec les dix dernières, " +
    "{latestSpan}\u202f; elles ne peuvent donc pas encore être comparées. Une comparaison " +
    "demande une naissance en {limit} ou avant.",
  source: "Source\u00a0: {source}",
  countryPage: "Toutes les années et d’autres mesures\u00a0: {place}",

  townResult: "{town}, {place}, pour une personne née en {born}",
  oneStation:
    "Chaque encadré montre les relevés d’une seule station météorologique proche de la ville. " +
    "Ils ne sont pas corrigés des effets d’un déplacement de la station, d’un changement " +
    "d’instruments ou d’un changement d’heure de relevé.",
  notTheTown:
    "Les chiffres et leurs intervalles sont ceux de la station, et non ceux de la ville. La " +
    "ville peut s’en écarter, surtout au bord de la mer ou à une autre altitude, et une station " +
    "voisine peut ne montrer aucun changement net.",
  differentStations: "Les encadrés proviennent de stations différentes.",
  station: "Station\u00a0: {name}",
  stationAbroad: "Station\u00a0: {name} ({place})",
  distance: "{km, plural, =0 {À moins de 1 km de la ville} other {À # km de la ville}}",
  sameHeight: "À peu près à l’altitude de la ville",
  higher: "{metres} m plus haut que la ville",
  lower: "{metres} m plus bas que la ville",
  record: "Relevés\u00a0: {span}, {years, plural, one {# année} other {# années}} avec une valeur",
  townNoStation:
    "Aucune station météorologique ne peut répondre pour cette ville\u00a0: {town}. Il en faut " +
    "une à moins de 75 km et à moins de 200 m d’écart d’altitude, avec au moins 30 années de " +
    "relevés qui vont jusque dans les dix dernières années. Les stations des environs sont " +
    "peut-être trop loin, trop hautes ou trop basses, ont trop peu d’années ou ont cessé leurs " +
    "relevés.",
  townNoneForThis:
    "Aucune station météorologique à moins de 75 km et à moins de 200 m d’écart d’altitude n’a " +
    "pour cette mesure des relevés assez longs qui vont jusque dans les dix dernières années.",
  townNoneForYear:
    "Aucune station des environs n’a de relevés utilisables pour vos dix premières années, " +
    "{span}. Il faut des valeurs pour 7 d’entre elles, et aucune interruption de 10 années ou " +
    "plus depuis.",
  townCountry:
    "La moyenne des stations météorologiques du pays ({place}), pour une personne née en {born}",

  hotMore: "Plus de jours de forte chaleur",
  hotFewer: "Moins de jours de forte chaleur",
  hotUnclear: "Pas de changement net des jours de forte chaleur",
  hotRare: "Les jours de forte chaleur sont rares ici",
  hotNone: "Jours de forte chaleur\u00a0: pas de comparaison",
  hotAbout: "Un jour de forte chaleur atteint 32,2 °C (90 °F) ou plus.",
  hotChart:
    "Jours de forte chaleur chaque année. Les traits sont les moyennes des deux périodes de dix " +
    "ans.",
  hotMeans:
    "En moyenne {first} {firstNumber, plural, one {jour} other {jours}} de forte chaleur par an " +
    "pendant vos dix premières années ({firstSpan}), et {latest} pendant les dix dernières " +
    "({latestSpan}).",
  frostMore: "Plus de jours de gel",
  frostFewer: "Moins de jours de gel",
  frostUnclear: "Pas de changement net des jours de gel",
  frostRare: "Les jours de gel sont rares ici",
  frostNone: "Jours de gel\u00a0: pas de comparaison",
  frostAbout: "Un jour de gel descend à 0 °C (32 °F) ou moins.",
  frostChart:
    "Jours de gel chaque année. Les traits sont les moyennes des deux périodes de dix ans.",
  frostMeans:
    "En moyenne {first} {firstNumber, plural, one {jour} other {jours}} de gel par an pendant " +
    "vos dix premières années ({firstSpan}), et {latest} pendant les dix dernières " +
    "({latestSpan}).",
  rainMore: "Plus de pluie",
  rainFewer: "Moins de pluie",
  rainUnclear: "Pas de changement net de la pluie",
  rainRare: "La pluie est rare ici",
  rainNone: "Pluie\u00a0: pas de comparaison",
  rainAbout: "La pluie comprend la neige fondue, en millimètres par an.",
  rainChart:
    "Millimètres de pluie chaque année. Les traits sont les moyennes des deux périodes de dix " +
    "ans.",
  rainMeans:
    "En moyenne {first} mm de pluie par an pendant vos dix premières années ({firstSpan}), et " +
    "{latest} mm pendant les dix dernières ({latestSpan}).",

  changeClear:
    "Cela fait un changement de {change} par an. Compte tenu des variations d’une année à " +
    "l’autre, il se situe entre {low} et {high} (intervalle de confiance à 95\u202f%).",
  changeUnclear:
    "La différence de {change} par an peut venir des variations ordinaires d’une année à " +
    "l’autre\u00a0: le vrai changement pourrait se situer n’importe où entre {low} et {high} " +
    "(intervalle de confiance à 95\u202f%). Cela ne veut pas dire que rien n’a changé.",
  changeRare:
    "Avec si peu de jours, une différence ne veut pas dire grand-chose\u202f; aucune n’est donc " +
    "donnée.",

  sideNone: "{span}\u00a0: aucune année n’a de valeur",
  side: "{span}\u00a0: {years} années sur 10 ont une valeur",
  sideShort: "{span}\u00a0: {years} années sur 10 ont une valeur, pour {shown} seulement",

  missingFirst:
    "{years, plural, =0 {Aucune de vos dix premières années, {span}, n’a de valeur ici.} one " +
    "{Seule # de vos dix premières années, {span}, a une valeur ici\u202f; une comparaison en " +
    "demande 7.} other {Seules # de vos dix premières années, {span}, ont une valeur ici\u202f; " +
    "une comparaison en demande 7.}}",
  missingLatest:
    "{years, plural, =0 {Aucune des dix dernières années, {span}, n’a de valeur ici\u202f; " +
    "aucune année de naissance ne peut donc être comparée.} one {Seule # des dix dernières " +
    "années, {span}, a une valeur ici\u202f; une comparaison en demande 7, et aucune année de " +
    "naissance ne peut donc être comparée.} other {Seules # des dix dernières années, {span}, " +
    "ont une valeur ici\u202f; une comparaison en demande 7, et aucune année de naissance ne " +
    "peut donc être comparée.}}",
  comparable: "Années de naissance qui peuvent être comparées ici\u00a0: {spans}.",
  noneComparable: "Aucune année de naissance ne peut être comparée ici.",
  tooFewYears:
    "{years, plural, =0 {Aucune année ne peut être affichée ici, faute de relevés\u202f; il en " +
    "faut 30 pour un pays.} one {Seule # année peut être affichée ici, faute de relevés\u202f; " +
    "il en faut 30 pour un pays.} other {Seules # années peuvent être affichées ici, faute de " +
    "relevés\u202f; il en faut 30 pour un pays.}}",
  noBaseline:
    "Les relevés couvrent ici une trop petite partie de 1991–2020, les années dont a besoin la " +
    "série de chaque pays.",
  neverReached:
    "{years, plural, =1 {La seule année avec des relevés ici n’a aucun jour de ce type.} other " +
    "{Aucune des # années avec des relevés ici n’a de jour de ce type.}}",
  nearlyEveryDay:
    "Presque tous les jours de l’année sont de tels jours ici\u00a0: leur nombre ne peut donc " +
    "pas montrer de changement.",
  absent: "Les données n’ont pas ici de valeurs utilisables pour cette mesure.",

  how: "Comment ce résultat est établi",
  howSides:
    "Vos dix premières années commencent l’année de votre naissance. Les dix dernières sont les " +
    "mêmes pour tous les pays. Chaque chiffre est la moyenne des années qui ont une valeur, et " +
    "chaque période doit en avoir au moins 7 sur 10. Les années sans valeur sont laissées de " +
    "côté, jamais complétées.",
  howInterval:
    "L’intervalle dit de combien le hasard seul pourrait déplacer la différence entre deux " +
    "séries de dix années, en tenant compte du fait que des années voisines se ressemblent. Un " +
    "changement n’est dit net que si tout l’intervalle se trouve du même côté de zéro.",
  howTests:
    "Trois mesures sont testées à la fois. Même si rien n’avait changé, jusqu’à environ une page " +
    "sur sept annoncerait un changement net pour au moins l’une d’elles, et essayer d’autres " +
    "années ou d’autres pays augmente ce risque.",
  howStations:
    "L’intervalle ne couvre que le hasard d’une année à l’autre. Il ne couvre pas les stations " +
    "déplacées, celles dont les instruments ont changé, ni celles qui ont ouvert ou fermé\u202f; " +
    "les stations derrière les deux périodes peuvent donc différer. Il peut manquer jusqu’à 60 " +
    "jours à un nombre ou à un cumul annuel, et rien n’est ajouté pour les remplacer\u202f; il " +
    "peut donc être trop bas. Quand une période a plus de lacunes que l’autre, cela suffit à " +
    "créer une différence.",
  howTrends:
    "Vingt années de relevés sont utilisées ici, et toutes le sont pour les tendances des pages " +
    "des pays. Ces deux calculs répondent à des questions différentes et peuvent donc différer. " +
    "Aucun ne dit pourquoi quelque chose a changé.",
  howTowns:
    "Pour une ville, la page prend la station météorologique la plus proche, à moins de 75 km et " +
    "à moins de 200 m d’écart d’altitude, qui a au moins 30 années de relevés, dont assez de vos " +
    "dix premières années et des dix dernières. Seuls comptent les relevés qui suivent sa " +
    "dernière interruption de 10 années ou plus. Ce peut être une autre station pour la pluie " +
    "que pour les jours de forte chaleur, et une autre encore pour une autre année de " +
    "naissance\u202f; deux résultats peuvent donc différer parce que leurs stations diffèrent. " +
    "Des stations proches peuvent avoir changé en même temps d’instruments ou d’heure de " +
    "relevé\u202f; qu’elles concordent ne prouve donc pas un changement du temps.",
  toMethodology: "La méthodologie",

  fromCountry:
    "La météo de votre vie\u00a0: comparez vos dix premières années ici aux dix dernières",
} as const;
