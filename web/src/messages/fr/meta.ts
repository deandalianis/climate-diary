// What each message is for, and its parameters: ../en/meta.ts.
export default {
  homeTitle: "Carte mondiale du climat {first}–{last}",
  homeDescription:
    "Carte des relevés climatiques annuels par pays, {first}–{last}\u00a0: {name:low}{more, " +
    "plural, =0 {} one { et # autre mesure} other { et # autres mesures}}, par rapport à la " +
    "normale 1991–2020 de chaque pays.",
  countriesTitle: "Relevés climatiques par pays et par région",
  countriesDescription:
    "Des pages pour {countries, plural, one {# pays} other {# pays}} et {regions, plural, one {# " +
    "région} other {# régions}}, avec des relevés climatiques annuels quand les données le " +
    "permettent.",
  dataTitle: "Données climatiques par pays\u00a0: CSV à télécharger",
  dataDescription:
    "À partir de quoi Climate Diary est construit\u00a0: la version {version} des données, " +
    "{sources, plural, one {# source et ses licences} other {# sources et leurs licences}}, et " +
    "les fichiers du jeu de données.",
  era5: "réanalyse ERA5",
  countryTitle: "{place}\u00a0: température par année, {span}",
  countryTitleShort: "{place}\u00a0: température par année",
  countryDescription: "{subject}\u00a0: {sentence} Source\u00a0: {source}.",
  emissionsTitle: "{place}\u00a0: émissions de CO2 par année",
  emissionsDescription:
    "Émissions annuelles de CO2 fossile {place:of}. Climate Diary n’a pas de série climatique " +
    "pour ce lieu dans cette version des données.",
  emptyTitle: "{place}\u00a0: pas encore de série climatique",
  emptyDescription:
    "Climate Diary n’a pas de série climatique pour {place:the} dans cette version des données.",
  recordsTitle: "{place}\u00a0: relevés climatiques {span}",
  recordsDescription: "Relevés climatiques annuels, {subject}\u00a0: {names}.",

  notCommercial: "Certaines de ces valeurs ne peuvent pas être utilisées à des fins commerciales.",
  sample: "Ce sont des données d’exemple inventées, et non des relevés climatiques.",
  setName: "Climate Diary, version {version} des données",
  setDescription:
    "Relevés climatiques annuels par pays et par région{shown, select, yes {, affichés de " +
    "{first} à {last}} other {}}\u00a0: {names}.",
  setEmissions: "Aussi les émissions annuelles de CO2 fossile par pays.",
  setFires: "Aussi la surface brûlée par les feux chaque année, par pays.",
  setMade: "Version {version} des données, établie à partir de {count} sources.",
  placeName: "{place}\u00a0: relevés climatiques annuels {span}",
  placeFromEra5: "D’après la réanalyse ERA5\u00a0:",
  placeSource: "Source\u00a0: {source}.",
  placeEmissions: "Aussi ses émissions annuelles de CO2 fossile.",
  placeFires: "Aussi la surface brûlée par les feux chaque année.",

  imageSample: "Données d’exemple\u00a0: inventées, et non des relevés climatiques",
  imageEra5: "Réanalyse ERA5, {name:low}",
  imageStripes: "Une bande par année, {first}–{last}, par rapport à la moyenne {base}.",
  imageHatched: "Hachuré\u00a0: pas de valeur.",
  imageLine: "Courbe\u00a0: {name}, une valeur par année.",
  imageShapes: "Contours des pays\u00a0: Natural Earth.",
  imageLicence: "Licence\u00a0: {licence}.",
  imageConcept: "Idée des bandes\u00a0: {author}, {address}, CC BY 4.0.",
  imageTerms: "Conditions des données\u00a0: {address}",
  imageVersion: "version {version} des données",
  altStripes:
    "Une bande par année montre son écart à la moyenne {base}, en bleu au-dessous et en rouge " +
    "au-dessus.",
  altLine: "Une courbe montre {name:the}, année par année.",
  altGlobe: "Un globe coloré selon {name:the} de chaque pays en {year}.",
} as const;
