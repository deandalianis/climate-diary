// What each message is for, and its parameters: ../en/data.ts.
export default {
  title: "Données",
  lead:
    "Tout ce que montre ce site provient d’un seul jeu de données publié. Téléchargez-le en " +
    "Parquet, CSV ou JSON\u00a0: vous trouverez ci-dessous chaque fichier, ses conditions et le " +
    "sens de chaque colonne.",
  version: "Version des données",
  published: "Publiée le",
  publishedAt: "<time>{day}</time> (UTC)",
  pipeline: "Chaîne de traitement",
  pipelineAt: "<span>{version}</span> au commit <a>{commit}</a>",

  useTitle: "Utiliser les données",
  use:
    "Les valeurs sont calculées par Climate Diary à partir des sources ci-dessous\u202f; la page " +
    "<a>Méthodologie</a> dit comment, et ce qu’elles peuvent ou ne peuvent pas dire. Le code de " +
    "Climate Diary est sous licence MIT. Les données n’ont pas de licence unique\u00a0: chaque " +
    "fichier suit les conditions des sources dont il est tiré, et toutes les licences indiquées " +
    "pour un fichier s’y appliquent.",
  someRestricted: "Certains fichiers ne peuvent pas être utilisés à des fins commerciales.",
  citeTitle: "Comment citer",
  citeSample: "Les données d’exemple sont inventées et ne peuvent pas être citées.",
  citeSources:
    "Citez aussi les sources, comme leurs conditions le demandent\u00a0: leurs références " +
    "figurent sous <a>Sources</a>.",

  downloadsTitle: "Téléchargements",
  downloadsSample: "Les données d’exemple n’ont pas de téléchargements.",
  downloads:
    "Chaque fichier de la version <span>{version}</span> des données fait partie de la " +
    "publication <a>data-{version}</a>. Le lien propre au fichier est versionné\u00a0: il " +
    "fournit toujours les mêmes octets, et une version ultérieure est une nouvelle publication. " +
    "Le lien «\u00a0dernière version\u00a0», <code>{address}</code>, mène toujours au fichier de " +
    "la version que montre ce site. <a2>manifest.json</a2> donne le SHA-256 de chaque fichier.",
  latestExample: "fichier",
  perSource:
    "Chaque table contient les lignes d’une seule source et s’appelle " +
    "<code>{pattern}</code>\u202f; elle porte donc les conditions de cette source et des " +
    "contours des pays, et non celles d’autres sources. Les tables de projections font " +
    "exception\u00a0: elles portent aussi les conditions des séries qui ont donné le décalage de " +
    "chaque pays.",
  caption: "Version <span>{version}</span> des données, publiée le {day}",
  columnFile: "Fichier",
  columnFormat: "Format",
  columnHolds: "Contenu",
  columnSize: "Taille",
  columnLicences: "Licences",
  columnLatest: "Dernière version",
  unzipped: "{size} <span>décompressé</span>",
  latest: "dernière version",
  latestOf: "Dernière version de {file}",
  noCsvYet:
    "Cette version n’a pas encore de tables CSV\u00a0: elles arriveront avec la prochaine " +
    "publication. Le CSV de chaque pays, ci-dessous, contient déjà les séries que le site " +
    "affiche.",
  formatZip: "ZIP de fichiers JSON",
  holdsManifest:
    "La version, les sources et les licences, et chaque fichier avec sa taille et son SHA-256",
  holdsFiles:
    "{count, plural, one {# fichier JSON que le site lit} other {# fichiers JSON que le site " +
    "lit}}, {restricted, select, yes {avec les} other {sans les}} valeurs soumises à restriction",
  holdsTable:
    "{table}{source, select, none {} other {\u00a0: {source}}}{restricted, select, yes { (lignes " +
    "soumises à restriction)} other {}}",
  sizeB: "{n} o",
  sizeKB: "{n} ko",
  sizeMB: "{n} Mo",
  sizeGB: "{n} Go",

  countryTitle: "Un pays en CSV",
  country:
    "La page de chaque pays propose un CSV des séries qu’elle affiche, tiré du fichier de séries " +
    "publié de cette version\u00a0: les mêmes chiffres, une ligne par mesure, courbe et année. " +
    "Il porte les licences de ce fichier de séries. Un CSV dont les séries contiennent des " +
    "valeurs soumises à restriction, venant de <a>fournisseurs</a> dont les conditions " +
    "interdisent l’usage commercial, a <code>-restricted</code> dans son nom, comme les tables " +
    "soumises à restriction, et ne peut pas être utilisé à des fins commerciales. L’adresse du " +
    "CSV d’un pays reste la même d’une version à l’autre, sauf si cette restriction change.",
  countryList: "Le CSV de chaque pays et région ({count})",
  columnPlace: "Pays ou région",

  columnsTitle: "Colonnes",
  columns:
    "Les lignes sont triées selon leur clé, et une cellule vide est une valeur manquante. Les " +
    "valeurs sont arrondies selon l’unité, de la même façon dans tous les formats\u202f; les " +
    "fourchettes et les nombres de stations disent jusqu’où on peut se fier à une valeur. Quand " +
    "l’unité est une colonne, comme <code>unit</code>, chaque ligne donne la sienne\u202f; les " +
    "mesures et leurs unités sont énumérées plus bas. Le contenu des fichiers est en anglais.",
  noFile: "Aucun fichier de cette table dans cette version.",
  files: "Fichiers\u00a0: {files}, en {formats}.",
  key: "Clé\u00a0: <code>{key}</code>.",
  columnColumn: "Colonne",
  columnType: "Type",
  columnUnit: "Unité",
  columnMeaning: "Signification",
  unitIn: "selon <code>{column}</code>",
  unitInPerDecade: "selon <code>{column}</code>, par décennie",
  typeString: "texte",
  typeInteger: "entier",
  typeNumber: "nombre",
  typeBoolean: "booléen",
  typeList: "liste de textes",
  unitYear: "année",
  unitYears: "années",
  unitStations: "stations",
  unitBoxes: "mailles",
  unitFraction: "fraction",
  unitNorth: "degrés nord",
  unitEast: "degrés est",
  unitMonth: "mois",
  unitDay: "jour du mois",

  measurementsTitle: "Mesures",
  columnMeasurement: "Mesure",
  columnAnomalyUnit: "Unité de l’anomalie",
  columnDecimals: "Décimales",
  decimals:
    "Décimales de la valeur\u202f; s’il y a des anomalies, ensuite celles de l’anomalie et " +
    "celles d’une tendance par décennie.",

  jsonTitle: "Fichiers JSON",
  json:
    "Le site lit ces fichiers, que contiennent les deux zips. Un schéma JSON décrit chacun " +
    "d’eux, et la note <a>published outputs</a> (en anglais) explique chaque champ.",
  jsonFile: "<code>{file}</code>\u00a0: {holds}. Schéma\u00a0: <a>{schema}</a>",
  jsonManifest: "la version, les sources, les licences et chaque fichier",
  jsonMeasurements: "chaque mesure avec ses unités",
  jsonCountries: "chaque pays et région avec ses séries",
  jsonSeries: "les séries d’un pays ou d’une région",
  jsonMap: "les anomalies et les valeurs de tous les pays pour une mesure",
  jsonStations: "les stations météorologiques d’un pays",
  jsonStationValues: "leurs valeurs pour une mesure, sur une suite d’années",
  jsonStationCounts: "combien de stations de chaque pays ont une valeur chaque année",

  sourcesTitle: "Sources",
  credit: "Crédit",
  licence: "Licence",
  citation: "Référence à citer",
  newestFile: "Fichier le plus récent",
  licencesTitle: "Licences",
  licences: "Toutes les licences indiquées pour un fichier s’y appliquent.",
} as const;
