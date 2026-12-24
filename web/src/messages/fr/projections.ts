// What each message is for, and its parameters: ../en/projections.ts.
export default {
  ssp126: "Émissions faibles (SSP1-2.6)",
  ssp245: "Émissions intermédiaires (SSP2-4.5)",
  ssp370: "Émissions élevées (SSP3-7.0)",
  heading:
    "Projections\u00a0: ce que montrent les modèles selon différentes trajectoires d’émissions",
  lead:
    "Ces projections ne sont pas des prévisions. Pour {place:the}, elles montrent comment la " +
    "température moyenne évolue dans les modèles climatiques (CMIP6) si le monde suit l’une des " +
    "trois trajectoires d’émissions retenues ici. Les politiques actuelles mènent à un " +
    "réchauffement mondial d’environ 2,8 °C au-dessus des niveaux préindustriels au cours de ce " +
    "siècle, entre la trajectoire intermédiaire et la trajectoire élevée (<a>PNUE, Emissions Gap " +
    "Report 2025</a>). Ce chiffre est une moyenne mondiale mesurée à partir d’une autre période " +
    "de référence\u202f; il ne peut donc pas se lire dans les valeurs ci-dessous, qui sont des " +
    "écarts à la moyenne 1991–2020 du pays.",
  title: "Température moyenne, passée et projetée",
  axis: "{unit} par rapport à {base}",
  observedFrom: "Observé\u00a0: {source}",
  legendBar: "Barre\u00a0: fourchette des modèles (10e au 90e centile)\u202f; trait\u00a0: médiane",
  zoneProjected: "Projeté, périodes de 20 ans",
  zoneObserved: "Observé",
  zoneEra5: "Réanalyse ERA5",
  bar:
    "{scenario}, {period}\u00a0: médiane {median} {unit}, fourchette des modèles {low} à {high} " +
    "{unit}",
  noObserved:
    "Cette version des données n’affiche pas de série observée de température moyenne pour " +
    "{place:the}.",
  caption: "Médiane des modèles, {axis}, et fourchette des modèles (10e au 90e centile)",
  columnPeriod: "Période",
  upperEnd:
    "Le haut de chaque fourchette vient en partie de modèles qui se réchauffent plus vite que ne " +
    "l’indiquent les autres éléments disponibles\u202f; il est donc moins probable que le bas " +
    "(GIEC, 2021).",
  offset:
    "Les modèles donnent des changements par rapport à {models}. Pour les comparer à {base}, " +
    "Climate Diary ajoute l’anomalie moyenne de {models} d’une même série, {source}. Ici, elle " +
    "est de {shift} {unit}, sur {years, plural, one {# année} other {# années}}.",
  otherSeries: "Ce n’est pas la série tracée ici, qui a trop peu d’années dans cette période.",
  stationArea:
    "La série observée couvre les parties du pays qui ont des stations météorologiques\u202f; " +
    "les projections sont une moyenne sur tout le pays.",
  restricted:
    "<strong>Ces valeurs projetées ne peuvent pas être utilisées à des fins " +
    "commerciales.</strong> Les conditions de la série qui les ramène à 1991–2020 s’y appliquent " +
    "aussi\u202f; celles-ci l’interdisent\u00a0:",
  credit:
    "Projections\u00a0: Climate Change Knowledge Portal de la Banque mondiale, d’après NASA " +
    "NEX-GDDP-CMIP6 et les modèles CMIP6 (PMRC)\u202f; <a>CC BY 4.0</a>. Ramenées à 1991–2020 " +
    "par Climate Diary. <a2>Crédit complet et remerciements</a2>. La <a3>page Données</a3> " +
    "propose les téléchargements.",
} as const;
