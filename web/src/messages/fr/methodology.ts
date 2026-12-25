// What each message is for, and its parameters: ../en/methodology.ts.
export default {
  title: "Méthodologie",
  description:
    "Comment Climate Diary transforme des relevés météorologiques en valeurs et en tendances par " +
    "pays, et où les chiffres sont fragiles.",
  lead:
    "Comment des relevés météorologiques deviennent une valeur par pays et par année, quand une " +
    "année est affichée, et où les chiffres sont fragiles.",
  short:
    "Cette page est la version courte. La méthode complète, avec les tests qui appuient chaque " +
    "choix, se trouve dans <a>la note de méthodologie</a> (en anglais).",

  sourcesTitle: "D’où viennent les données",
  sourceMean:
    "<strong>Stations météorologiques, température moyenne\u00a0:</strong> Global Historical " +
    "Climatology Network Monthly (GHCN-Monthly) de la NOAA, version 4, sous sa forme " +
    "ajustée\u00a0: la NOAA corrige les séries des effets des déplacements de stations, des " +
    "nouveaux instruments et des changements d’heure d’observation. L’année d’une station ne " +
    "compte que si les douze mois ont une valeur.",
  sourceOthers:
    "<strong>Stations météorologiques, tout le reste\u00a0:</strong> Global Summary of the Year " +
    "(GSOY) de la NOAA\u00a0: températures maximale et minimale, extrêmes, pluie et neige, " +
    "nombres de jours et degrés-jours. La qualité de GSOY est contrôlée, mais ses valeurs ne " +
    "sont pas corrigées des changements survenus aux stations.",
  sourceEra5:
    "<strong>Réanalyse ERA5</strong> (Copernicus, via la Banque mondiale)\u00a0: une " +
    "reconstitution du temps passé par un modèle météorologique alimenté par des observations, " +
    "pour la température moyenne{more, select, yes {, les températures maximale et minimale et " +
    "les précipitations} other {}} de chaque pays. Ce n’est pas une mesure.",
  sourceGpcc:
    "<strong>GPCC</strong> (Centre mondial de climatologie des précipitations, au Deutscher " +
    "Wetterdienst)\u00a0: précipitations mensuelles sur une grille établie à partir de " +
    "pluviomètres, pour le monde, ses régions et la comparaison des pays avec eux.",
  sourceGlobal:
    "<strong>Dioxyde de carbone de l’atmosphère</strong>, du Global Monitoring Laboratory de la " +
    "NOAA, et <strong>étendue de la banquise</strong>, du National Snow and Ice Data Center. Ce " +
    "sont des séries mondiales ou polaires, et non des valeurs par pays.",
  sourceEmissions:
    "<strong>Émissions de CO2 fossile</strong> de chaque pays, du Global Carbon Project. Elles " +
    "viennent de statistiques sur les combustibles, et non de relevés météorologiques.",
  sourceShapes:
    "<strong>Contours des pays</strong>, de Natural Earth. Une station appartient au pays dont " +
    "le contour contient ses coordonnées ou, à défaut, au pays le plus proche.",
  sourcesMore:
    "La <a>page À propos</a> crédite chaque source et indique ses conditions\u202f; la <a2>page " +
    "Données</a2> dit à partir de quelle version des données ce site a été construit.",

  countTitle: "Quelles valeurs des stations comptent",
  count:
    "GSOY ne donne une valeur annuelle que si aucun mois de l’année ne manque, mais il admet " +
    "qu’il manque jusqu’à cinq jours à un mois. Les cumuls annuels et les nombres de jours " +
    "peuvent donc être un peu trop bas quand une station a des lacunes, et les données ne disent " +
    "pas de combien. Ils sont utilisés tels que publiés.",
  dropped:
    "Les valeurs qui ne peuvent pas être justes sont écartées, par exemple une année sans aucune " +
    "pluie dans une station habituellement arrosée, ou une année dont les quantités de pluie ont " +
    "été enregistrées plusieurs fois trop faibles. Les précipitations de " +
    "quelques années dont un contrôle des valeurs quotidiennes a montré qu’elles étaient " +
    "fausses sont aussi écartées, par exemple parce que des mois sans données avaient été " +
    "saisis comme secs. Certaines valeurs de précipitations tirées " +
    "de messages météorologiques le sont aussi, car GSOY recommande lui-même la prudence à leur " +
    "sujet. Les <a>règles de qualité</a> énumèrent toutes les limites.",

  anomaliesTitle: "Normales et anomalies",
  anomalies:
    "Les stations se trouvent dans des vallées chaudes et sur des collines froides, et elles " +
    "ouvrent et ferment. Faire la moyenne de leurs valeurs brutes ferait paraître un pays plus " +
    "chaud ou plus froid simplement parce que la liste des stations a changé. Chaque station est " +
    "donc comparée à elle-même\u00a0: son <strong>anomalie</strong> est l’écart entre une année " +
    "et la <strong>normale</strong> de la station, sa valeur habituelle. Pour la pluie et le " +
    "jour le plus arrosé, c’est l’année exprimée en part de la normale, afin qu’une station " +
    "humide et une station sèche pèsent autant.",
  baseline:
    "Les résultats sont donnés par rapport à {base}, la période standard de l’Organisation " +
    "météorologique mondiale. C’est la <strong>période de référence</strong>\u00a0: une anomalie " +
    "de zéro, ou 100\u202f% de la normale pour la pluie, correspond à la moyenne de cette " +
    "période.",
  normals:
    "Une station n’a pas besoin de couvrir la période de référence. La chaîne de traitement " +
    "estime ensemble toutes les normales des stations d’un pays, à partir des années que les " +
    "stations ont en commun, puis décale toute la série pour que la moyenne du pays sur la " +
    "période de référence soit zéro. Pour être prise en compte, une station doit avoir au moins " +
    "{years} années de valeurs, qui recoupent celles d’autres stations. Après une interruption " +
    "de {gap} années ou plus, elle est traitée comme une nouvelle station, car une longue " +
    "interruption signifie souvent que quelque chose a changé.",

  countryTitle: "Comment la valeur d’un pays est établie",
  countryBoxes:
    "Le pays est découpé en mailles de {degrees}° sur {degrees}° (environ 280 km de côté à " +
    "l’équateur).",
  countryMeans:
    "Dans chaque maille, on fait la moyenne des anomalies des stations qui s’y trouvent.",
  countryWeights:
    "On fait la moyenne des mailles, chacune pondérée par la part de la superficie du pays " +
    "qu’elle couvre. Une maille qui a beaucoup de stations ne compte pas plus qu’une maille qui " +
    "en a une seule\u202f; une région urbaine dense ne peut donc pas parler pour tout le pays.",
  countryValue:
    "La valeur dans sa propre unité (degrés, millimètres ou jours) est la normale du pays pour " +
    "la période de référence, combinée à l’anomalie.",

  coverageTitle: "Quand une année est affichée",
  coverage: "L’année d’un pays n’est affichée que si ces deux conditions sont remplies\u00a0:",
  coverageBoxes:
    "des stations ont une valeur dans au moins {share} des mailles où le pays a déjà eu au moins " +
    "une station\u202f;",
  coverageStations:
    "au moins {stations} stations ont une valeur, ou {few} pour un pays de {area} km² au plus.",
  coverageGap:
    "Une année qui ne les remplit pas est une lacune. Rien n’est deviné pour la combler, ni à " +
    "partir d’autres années, ni à partir de pays voisins. Une série doit aussi avoir {years} " +
    "années de la période de référence qui remplissent les conditions, et un pays doit avoir 30 " +
    "années affichées pour que sa série de stations soit affichée.",
  band:
    "Pour chaque année, les données indiquent combien de stations et de mailles l’appuient et, " +
    "quand plus d’une station a une valeur, une <strong>fourchette d’incertitude</strong>\u00a0: " +
    "la fourchette à {share} de la valeur du pays quand on tire de nouveau les stations au sort, " +
    "{times} fois. Elle montre à quel point la valeur dépend des stations qui se trouvent avoir " +
    "une valeur. Elle ne couvre pas les changements survenus aux stations elles-mêmes.",

  trendsTitle: "Décennies et tendances",
  trendsDecade:
    "La <strong>valeur d’une décennie</strong> est la moyenne de ses années affichées, donnée " +
    "quand au moins {shown} de ses {years} années sont affichées.",
  trendsTrend:
    "Une <strong>tendance</strong> est la droite qui s’ajuste le mieux aux années affichées " +
    "(moindres carrés), exprimée en changement par décennie, avec un intervalle de confiance à " +
    "{share} élargi parce qu’une année chaude tend à en suivre une autre.",
  trendsSince:
    "Les tendances sont données depuis {since}, la même fenêtre pour tous les pays, et sur toute " +
    "la série. Une tendance demande des années affichées dans la première et la dernière " +
    "décennie de sa fenêtre, au moins {share} de ses années et au moins {years} années. Sinon, " +
    "il n’y a pas assez de données et aucun chiffre n’est donné.",
  trendsNormals:
    "Le <strong>changement entre deux normales</strong> est la différence entre les moyennes de " +
    "{base} et de {early}, quand chacune a au moins {years} années affichées.",
  trendsZero:
    "Si l’intervalle d’une tendance contient zéro, la bonne lecture est qu’il n’y a pas de " +
    "tendance nette.",
  trendsTheilSen:
    "Une seconde estimation, moins sensible aux années inhabituelles (la pente de Theil–Sen), " +
    "figure dans les tables de données à titre de contrôle.",
  trendsSmooth:
    "La chaîne de traitement ne cherche pas de points de rupture et n’ajuste aucune tendance " +
    "courbe\u00a0: sur des séries courtes ou lacunaires, ces résultats changeaient à chaque " +
    "nouvelle année de données. Elle calcule en revanche une courbe lissée sur {years} années, " +
    "simple repère visuel.{drawn, select, yes { Les graphiques des pays la tracent en trait " +
    "épais et pâle et n’en tirent aucun chiffre.} other {}}",

  chosenTitle: "Stations, ERA5, et laquelle vous voyez",
  chosenMean:
    "Pour la température moyenne, les stations ajustées de GHCN-Monthly passent en premier. " +
    "Quand elles donnent moins de 30 années affichées et que GSOY en donne au moins 30, le pays " +
    "prend GSOY, et sa page dit pourquoi.",
  chosenOthers:
    "Pour toutes les autres mesures, les stations de GSOY passent en premier{more, select, yes " +
    "{} other {\u202f; aucune autre source de ce site ne les couvre}}.",
  chosenEra5:
    "Quand les stations d’un pays ne donnent pas de série de température moyenne{more, select, " +
    "yes {, maximale ou minimale} other {}} (moins de 30 années affichées, ou pas de période de " +
    "référence), ERA5 prend le relais, sous son propre nom. Elle ne comble jamais une lacune " +
    "d’une série de stations, et aucune tendance ne mélange les deux.",
  era5Extremes:
    "Les températures maximale et minimale d’ERA5 sont moins sûres que sa moyenne, surtout sous " +
    "les tropiques. Ce sont des moyennes sur toute une superficie, souvent moins marquées que ce " +
    "que mesure une station\u202f; leur évolution en dit donc plus que leur niveau. Elles ne " +
    "sont pas assez sûres pour dire si, dans un pays, ce sont les journées ou les nuits qui se " +
    "sont réchauffées le plus vite.",
  era5Islands:
    "Les petites îles n’ont ni maximale ni minimale d’ERA5\u00a0: le modèle leur attribue l’air " +
    "au-dessus de la mer, où le jour et la nuit diffèrent à peine. La règle écarte tout lieu où " +
    "les deux sont séparées de moins de {degrees} °C en moyenne.",
  era5Rain:
    "Les précipitations d’ERA5 ne sont qu’une courbe à côté d’une série de stations, avec une " +
    "note qui dit à quel point elles suivent les stations d’une année à l’autre. Elles ne " +
    "prennent jamais le relais et n’ont pas de tendance ici\u00a0: au fil des décennies, elles " +
    "se décalent avec les observations fournies au modèle et s’écartent des pluviomètres.",
  era5Lines:
    "À côté d’une série de stations, ERA5 est une courbe de comparaison avec ses propres " +
    "tendances. Quand l’écart entre les deux tendances depuis 1971 dépasse la somme de leurs " +
    "deux marges d’erreur à 95\u202f%, la page du pays le dit et donne les deux.",
  era5Map:
    "Sur la carte, les pays affichés d’après ERA5 sont couverts de petits points. La carte ne " +
    "contient que leurs anomalies, car les valeurs d’ERA5 sur toute la superficie d’un pays ne " +
    "sont pas mélangées à celles des stations\u00a0: l’affichage des valeurs ne montre aucun " +
    "chiffre pour eux, et leurs pages donnent les valeurs.",
  era5Anomalies:
    "Seules les anomalies sont comparées. ERA5 fait la moyenne de toute la superficie d’un pays, " +
    "alors que les stations se trouvent là où les gens vivent et mesurent, souvent plus bas et " +
    "plus près de la côte.",
  era5Agree:
    "ERA5 suit de près les stations là où elles sont nombreuses, et peut s’en écarter davantage " +
    "là où elles sont rares. La comparaison est décrite dans <a>la section sur ERA5</a> de la " +
    "note de méthodologie.",
  berkeley:
    "La méthode a aussi été testée par rapport à Berkeley Earth, une analyse indépendante dont " +
    "la licence ne permet pas d’afficher les valeurs ici\u00a0: les deux concordaient bien là où " +
    "les stations sont nombreuses et stables, et moins bien là où le réseau de stations a " +
    "changé. Les chiffres sont dans <a>les résultats des tests</a>.",

  worldTitle: "Le monde",
  worldEra5:
    "{more, select, yes {Les températures moyenne, maximale et minimale du monde sont celles " +
    "d’ERA5} other {La température moyenne du monde est celle d’ERA5}}\u00a0: la moyenne de tous " +
    "les pays, pondérée par la superficie de leurs terres, Antarctique compris. Il s’agit des " +
    "terres du monde, et non des terres et des océans\u202f; le réchauffement y est donc plus " +
    "rapide que dans les chiffres mondiaux cités dans l’actualité.",
  worldRain:
    "Les précipitations du monde et de ses régions sont celles du GPCC, {first}–{last}\u00a0: la " +
    "moyenne sur toutes leurs terres, sans l’Antarctique pour le monde. Quand une maille n’a pas de " +
    "pluviomètre, sa valeur est estimée à partir de pluviomètres plus éloignés ou, sans aucun à moins " +
    "d’environ 5°, fixée à la moyenne de long terme, ce qui y masque tout changement. Une année n’est " +
    "affichée que si au moins {share} des terres se trouvent dans des mailles ayant un pluviomètre " +
    "pendant au moins {months} mois.",
  worldRainCare:
    "Les séries du GPCC s’arrêtent en {last}, car cette édition est fausse en Chine ensuite\u202f; " +
    "leur normale repose donc sur les {years} années {from}–{last}. L’intervalle d’une tendance ne " +
    "tient pas compte des changements de pluviomètres, et une partie d’une hausse dans les régions " +
    "neigeuses peut venir de ce que les pluviomètres captent mieux la pluie que la neige. Plus de " +
    "détails dans <a>la note sur le GPCC</a>.",
  worldOthers:
    "Pour toutes les autres mesures climatiques de la carte, la série du monde est la moyenne des pays que " +
    "la carte colore, pondérée par la superficie de leurs terres. Une année n’est affichée que " +
    "si ces pays couvrent au moins {share} des terres du monde, et la page Monde dit combien ils " +
    "en couvrent. Les stations météorologiques aux longues séries sont les plus denses en " +
    "Amérique du Nord, en Europe et en Australie, qui pèsent donc davantage dans ces " +
    "séries\u202f; celles-ci sont appelées «\u00a0pays disposant de relevés\u00a0».",
  worldWhy: "Les raisons de ce choix sont dans <a>la note sur la série du monde</a>.",

  stripesTitle: "Bandes du réchauffement",
  stripes:
    "La page d’un pays qui a des anomalies annuelles de température moyenne les montre sous " +
    "forme de <strong>bandes du réchauffement</strong>\u00a0: une bande par année, bleue quand " +
    "l’année a été plus froide que la moyenne {base} et rouge quand elle a été plus chaude. " +
    "L’idée vient d’{author}, dont les graphiques sur <a>showyourstripes.info</a> sont partagés " +
    "sous licence <a2>CC BY 4.0</a2>. Les images présentées ici sont tracées à partir des " +
    "données de ce site.",
  stripesScale:
    "Tous les pays ont la <strong>même échelle de couleurs</strong>\u00a0: neuf paliers de la " +
    "palette rouge–bleu de ColorBrewer, avec un dégradé entre les paliers, jusqu’à {degrees} °C " +
    "de part et d’autre de la moyenne. Une année au-delà prend la couleur de l’extrémité. Une " +
    "même teinte signifie donc partout le même écart.",
  stripesDiffer:
    "Cela diffère de showyourstripes.info, qui centre chaque lieu sur sa moyenne 1961–2010 et " +
    "adapte les couleurs à l’ampleur des variations de ce lieu. Les deux images d’un même pays " +
    "peuvent donc être différentes.",
  stripesGap:
    "Une année sans valeur, parce qu’elle ne respecte pas la <a>règle de couverture</a>, est une " +
    "lacune hachurée. Rien n’est comblé.",

  readTitle: "Comment lire chaque mesure",
  readMeasurement: "Mesure",
  readHow: "Comment la lire",
  readTemperature: "Températures moyenne, maximale et minimale",
  readTemperatureHow:
    "Anomalie en °C. Dans GSOY, la moyenne est à mi-chemin entre la moyenne des maximales " +
    "quotidiennes et celle des minimales quotidiennes, et non une moyenne de toutes les heures.",
  readExtremes: "Températures la plus élevée et la plus basse de l’année",
  readExtremesHow:
    "Anomalie de l’extrême annuel de chaque station, en moyenne sur le pays. Ce n’est pas le " +
    "record du pays, qui augmenterait du seul fait d’ajouter des stations.",
  readRain: "Précipitations et jour le plus arrosé",
  readRainHow: "Pourcentage de la normale.",
  readDays: "Jours au-dessus ou au-dessous d’un seuil",
  readDaysHow:
    "Jours par an. Les seuils sont ceux des États-Unis (par exemple 90 °F, soit 32,2 °C), et non " +
    "ceux des indices climatiques internationaux. Quand un seuil n’est jamais atteint, ou qu’il " +
    "l’est plus de {days} jours par an, la mesure est sans objet\u00a0: un tel nombre de jours " +
    "ne pourrait varier que selon les jours qui manquent aux stations.",
  readFrostFree: "Jours consécutifs sans gel autour de l’été",
  readFrostFreeHow:
    "Jours par an\u00a0: ceux qui séparent le dernier gel du printemps du premier gel de " +
    "l’automne, un gel étant une minimale quotidienne de 0 °C ou moins. L’année va de janvier à " +
    "décembre dans l’hémisphère nord, et d’août à juillet dans l’hémisphère sud, où elle est " +
    "désignée par l’année où elle se termine. Un côté sans gel est compté jusqu’à cette " +
    "extrémité de l’année. Aucune année n’est écartée parce qu’elle est douce, mais aucune ne " +
    "peut compter plus que ses 365 ou 366 jours\u00a0: là où l’hiver passe souvent sans gel, ce " +
    "nombre peut augmenter moins que la saison elle-même. Quand plus de {limit} des années " +
    "des stations sur la période {base} n’ont pas de gel d’un côté, la mesure n’est pas affichée.",
  readDegreeDays: "Degrés-jours de chauffage et de refroidissement",
  readDegreeDaysHow:
    "De combien et pendant combien de temps les températures ont été au-dessous ou au-dessus de " +
    "18,3 °C. Une année de chauffage va de juillet à juin dans l’hémisphère nord, une année de " +
    "refroidissement dans l’hémisphère sud\u202f; toutes deux sont désignées par l’année où " +
    "elles se terminent.",
  readSnow: "Chutes de neige",
  readSnowHow:
    "Conservées par station, et non combinées par pays\u00a0: trop peu de stations les relèvent.",
  readEmissions: "Émissions de CO2 fossile, au total et par habitant",
  readEmissionsHow:
    "Des valeurs, et non des anomalies. {note} Par habitant, c’est le total divisé par la " +
    "population que donne le même jeu de données, à partir de 1950. Les émissions du Kosovo sont " +
    "comptées séparément de celles de la Serbie à partir de 2000 et ne sont pas affichées, car " +
    "la carte ne dessine qu’un seul contour. Pour les pays qui faisaient partie d’un État plus " +
    "grand, comme l’Union soviétique, la source donne aussi des valeurs pour les années d’avant " +
    "leur indépendance.",

  limitsTitle: "Limites connues",
  limitsAdjusted:
    "Sauf pour la température moyenne de GHCN-Monthly, les relevés des stations ne sont pas " +
    "corrigés des effets des déplacements, des nouveaux instruments ou des changements d’heure " +
    "d’observation. De tels changements peuvent fausser une tendance.",
  limitsCities: "Aucun ajustement n’est fait pour la chaleur supplémentaire des villes.",
  limitsFew:
    "Là où il y a peu de stations, il y a des lacunes, de larges fourchettes ou aucune série.",
  limitsMissed:
    "Les cumuls et les nombres de jours annuels peuvent être trop bas quand il manque des jours " +
    "à une station, et un extrême peut tomber un jour manquant.",
  limitsTerms:
    "De nombreux fournisseurs alimentent les collections de la NOAA, et les conditions de " +
    "certains n’autorisent pas l’usage commercial. Les fichiers publiés qui contiennent leurs " +
    "valeurs, ou tout ce qui en est calculé, sont signalés comme interdits d’utilisation " +
    "commerciale. Pour beaucoup d’autres fournisseurs, aucune condition propre n’a été trouvée. " +
    "Voir <a>les fournisseurs</a>.",

  comingTitle: "Pas encore sur le site",
  coming:
    "La chaîne de traitement calcule déjà {absent}, mais {them, select, yes {tout cela} other " +
    "{cela}} ne figure pas encore dans les données que lit ce site.",
  comingEra5Trends: "les tendances des séries ERA5",
  comingEra5Lines: "une courbe de comparaison ERA5 à côté de chaque série de stations",
  comingEra5More:
    "les températures maximale et minimale d’ERA5, et ses précipitations à côté de celles des " +
    "stations",
  comingSmooth: "la courbe lissée",
  comingProjections:
    "des projections de température (issues des modèles climatiques CMIP6, selon cinq scénarios " +
    "d’émissions futures)",
  comingEmissions: "les émissions de CO2 fossile de chaque pays",
  comingUndrawn: "D’ici là, les graphiques des pays ne tracent {undrawn}.",
  comingNoSmooth: "aucune courbe lissée",
  comingNoLine: "aucune courbe ERA5 à côté de la série des stations",
  comingModels:
    "Les projections sont des résultats de modèles sur l’avenir, et non des observations.",
} as const;
