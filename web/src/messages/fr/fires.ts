// What each message is for, and its parameters: ../en/fires.ts.
export default {
  heading: "Feux",
  onlyFires: "feux seulement",
  emissionsAndFires: "émissions de CO2 et feux seulement",
  lead:
    "Surface brûlée chaque année de {first} à {last}, telle que les satellites l’ont repérée. " +
    "Elle comprend les feux de toute nature, y compris ceux des terres agricoles.",
  noData:
    "Le Global Wildfire Information System ne donne aucune valeur sur les feux pour {place:the}. " +
    "Ce sont des données manquantes, et non le constat d’une absence de feux.",
  chartTitle: "Surface brûlée par les feux",
  axis: "hectares",
  legendArea: "Surface brûlée",
  legendCropland: "Dont terres cultivées",
  legendNone: "Aucune relevée",
  legendNoData: "Pas de données",
  caption: "Surface brûlée par les feux, année par année",
  year: "Année",
  area: "Brûlé (ha)",
  cropland: "Terres cultivées (ha)",
  season: "Mois pour 80\u202f%",
  none: "Aucune relevée",
  rowNoData: "Pas de données",
  seasonTooLittle: "Moins de 10\u202f000 ha",
  nothing:
    "Les satellites n’ont relevé aucune surface brûlée {place:in}, quelle que soit l’année, de " +
    "{first} à {last}. De petits feux ont néanmoins pu brûler.",
  yearArea: "{year} ({area} hectares)",
  worst: "La plus grande surface brûlée\u00a0: {years}.",
  onlyYears:
    "Une surface brûlée n’a été relevée que pendant {count, plural, =1 {une année} =2 {deux " +
    "années} =3 {trois années} one {# année} other {# années}}\u00a0: {years}.",
  tied:
    "La plus grande surface brûlée en une année a été de {area} hectares, atteinte pendant " +
    "{count} années.",
  seasonLatest:
    "En {year}, 80\u202f% de la surface brûlée l’a été en {months, plural, one {un seul mois} " +
    "other {# mois de l’année, qui ne se suivent pas forcément}}.",
  seasonLatestTooLittle:
    "Moins de 10\u202f000 hectares ont brûlé en {year}\u00a0: c’est trop peu pour dire en " +
    "combien de mois.",
  seasonNever:
    "Moins de 10\u202f000 hectares ont brûlé chaque année\u00a0: c’est trop peu pour dire en " +
    "combien de mois.",
  limits:
    "Les relevés des satellites commencent en {first}. Ils sont trop courts pour montrer une " +
    "tendance climatique. Beaucoup de feux échappent aux satellites, surtout les petits\u202f; " +
    "les surfaces données ici sont donc en général inférieures à ce qui a brûlé.",
  end:
    "Les relevés s’arrêtent en {last}. Une année n’est ajoutée que lorsqu’elle est " +
    "complète\u202f; aucune année n’est donc inachevée ici. La surface de terres cultivées " +
    "brûlée est la partie la moins sûre\u00a0: la NASA juge faible la fiabilité des valeurs de " +
    "son produit pour les terres cultivées.",
  partsSRB: "La Serbie comprend ici le Kosovo.",
  partsCYP:
    "Chypre comprend ici Chypre du Nord et les bases britanniques d’Akrotiri et de Dhekelia.",
  partsSYR: "La Syrie comprend ici le Golan.",
  partsISR: "Israël est compté ici sans le Golan\u202f; la carte le dessine en Syrie.",
  partsGRL: "Le produit satellitaire ne couvre le Groenland que jusqu’à 70° N.",
  mapNote:
    "Les satellites repèrent les terres brûlées depuis {first}. Beaucoup de petits feux leur " +
    "échappent, et ils relèvent les feux de toute nature, y compris ceux des terres agricoles. " +
    "0 signifie qu’ils n’ont rien relevé dans le pays cette année-là. Les terres au nord de " +
    "70° N ne sont pas cartographiées\u202f; elles ne comptent donc pas dans la part. " +
    "Données\u00a0: <a>Global Wildfire Information System</a>, Centre commun de recherche de la " +
    "Commission européenne\u202f; Climate Diary calcule la part. <a2>{licence}</a2>. <a3>Crédit " +
    "complet</a3>.",
  mapGreenland:
    "Le produit satellitaire ne couvre le Groenland que jusqu’à 70° N\u202f; c’est donc la part " +
    "de ses terres situées au sud de cette limite.",
  credit:
    "Données\u00a0: <a>Global Wildfire Information System</a>, Centre commun de recherche de la " +
    "Commission européenne, d’après le produit MODIS de la NASA sur les surfaces brûlées. " +
    "Climate Diary additionne les régions et les mois. <a2>{licence}</a2>. <a3>Crédit " +
    "complet</a3>.",
  creditSeason:
    "Données\u00a0: <a>Global Wildfire Information System</a>, Centre commun de recherche de la " +
    "Commission européenne, d’après le produit MODIS de la NASA sur les surfaces brûlées. " +
    "Climate Diary additionne les régions et les mois et détermine la saison des feux. " +
    "<a2>{licence}</a2>. <a3>Crédit complet</a3>.",
} as const;
