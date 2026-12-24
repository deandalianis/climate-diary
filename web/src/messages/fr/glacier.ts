// What each message is for, and its parameters: ../en/glacier.ts.
export default {
  countries: "Pays",
  breadcrumb: "Fil d’Ariane",
  title: "{name} ({place})\u00a0: bilan de masse du glacier",
  shortTitle: "{name}, {place}",
  description:
    "{name}, glacier ({place})\u00a0: bilan de masse annuel tel que communiqué, {span}, {years, " +
    "plural, one {# année mesurée} other {# années mesurées}}. Données\u00a0: WGMS.",
  line:
    "Glacier ({place}) · mesuré {span}, {years, plural, one {# année} other {# années}} avec une " +
    "valeur",

  factsLabel: "À propos de ce glacier",
  country: "Pays",
  place: "Lieu",
  position:
    "{latitude}° {north, select, no {S} other {N}}, {longitude}° {east, select, no {O} other {E}}",
  measured: "Années mesurées",
  measuredValue: "{span} ({years, plural, one {# année} other {# années}})",
  front: "Front",
  frontUnknown: "Inconnu. Cela ne veut pas dire que le glacier se termine sur terre.",
  frontLand: "Sur terre",
  frontCliff: "En falaise de glace",
  frontLake: "Dans un lac",
  frontMarine: "Dans la mer",
  frontShelf: "En plateforme de glace",
  frontRecorded: "{front} (dernier relevé\u00a0: {year})",
  frontRecordedAbout:
    "{front} (dernier relevé\u00a0: {year}, à {margin, plural, one {# année} other {# années}} " +
    "près)",
  calvingLabel: "Vêlage",
  calvingIncluded: "Compris",
  calvingLeftOut: "Non compris",
  calvingNotStated: "Non précisé",
  calvingIncludedLong:
    "La source dit que la glace qui se détache (vêlage) est comptée dans ces valeurs.",
  calvingLeftOutLong:
    "La source dit que la glace qui se détache (vêlage) n’est pas comptée dans au moins une " +
    "partie de ces valeurs.",
  calvingNotStatedLong:
    "La source ne dit pas si la glace qui se détache (vêlage) est comptée dans ces valeurs.",
  otherNames: "Autres noms",
  parent: "Glacier lié",
  parentNote: "La source relie les deux\u00a0: l’un fait, ou a fait autrefois, partie de l’autre.",
  wgmsNumber: "Numéro WGMS",

  totalHeading: "Cumul",
  metres: "{total} m éq. eau",
  lead: "Cumul du bilan de masse tel que communiqué, {span}\u00a0: {total}",
  openTotal:
    "Il contient des valeurs provisoires ou des valeurs de l’année la plus récente de la base de " +
    "données\u202f; il peut donc encore changer.",
  totalStarts:
    "Le cumul commence en {year}\u00a0: jusque-là, le glacier se terminait peut-être encore dans " +
    "l’eau, où la glace se détache.",
  noTotalCalving:
    "Aucun cumul n’est donné pour {span}\u00a0: la source dit que la glace perdue par vêlage " +
    "n’est pas comptée dans certaines de ces valeurs.",
  noTotalWater:
    "Aucun cumul n’est donné pour {span}\u00a0: le glacier se terminait peut-être dans l’eau, où " +
    "la glace se détache, et la source ne dit pas que cette perte est comptée.",
  stretchesHeading: "Périodes sans interruption",
  stretchesNote:
    "Un cumul ne franchit jamais une année manquante. Des cumuls portant sur des années " +
    "différentes ne peuvent pas être comparés et ne sont pas additionnés.",
  stretchYears: "Années",
  stretchFrom: "à partir de {year}",
  stretchNone: "Aucun",
  open: "Peut encore changer",

  unitHeading: "Ce que signifient les chiffres",
  unit:
    "Le bilan de masse est ce que la masse d’un glacier gagne et perd en une année, réparti " +
    "uniformément sur sa surface et exprimé par la hauteur d’eau que cela donnerait, en mètres " +
    "équivalent eau (m éq. eau). Un bilan de −1 m éq. eau équivaut à une couche de glace " +
    "d’environ 1,1 m d’épaisseur retirée à tout le glacier. Un bilan positif signifie que ce que " +
    "la valeur prend en compte a ajouté plus qu’il n’a retiré. Toutes les valeurs ne prennent " +
    "pas tout en compte.",
  hydrological:
    "Chaque année est une année hydrologique, désignée, presque toujours, par l’année civile où " +
    "se termine sa saison de fonte. Ne la comparez pas à des valeurs d’années civiles.",
  incomplete:
    "Une valeur peut aussi omettre de la glace pour d’autres raisons\u00a0: pour certains " +
    "glaciers, la source signale certaines années plus de pertes que n’en contient la valeur. " +
    "Une valeur que la source n’indique pas comme provisoire n’est pas pour autant dite " +
    "définitive, et toutes peuvent changer dans une version ultérieure.",

  marksHeading: "Lacunes et années marquées",
  gaps:
    "Aucune valeur n’a été communiquée pour {spans}. {count, plural, one {Cette année ne vaut " +
    "pas zéro\u00a0: la base de données ne donne pas de valeur annuelle pour elle.} other {Ces " +
    "années ne valent pas zéro\u00a0: la base de données ne donne pas de valeur annuelle pour " +
    "elles.}}",
  noGaps: "Aucune année ne manque entre la première et la dernière.",
  preliminary:
    "La source dit {count, plural, one {cette année provisoire} other {ces années " +
    "provisoires}}\u00a0: {spans}.",
  recent:
    "{count, plural, one {{spans} est l’année la plus récente de cette version de la base de " +
    "données, que les versions ultérieures modifient souvent.} other {Ces années sont les plus " +
    "récentes de cette version de la base de données, que les versions ultérieures modifient " +
    "souvent\u00a0: {spans}.}}",
  spread:
    "{count, plural, one {La valeur de {spans} fait partie d’une mesure de plusieurs années qui " +
    "a été répartie entre elles\u00a0: leur somme a été mesurée, l’année seule ne l’a pas été.} " +
    "other {Pour {spans}, une mesure de plusieurs années a été répartie entre elles\u00a0: leur " +
    "somme a été mesurée, les années seules ne l’ont pas été.}}",
  reconstructed:
    "La source dit {count, plural, one {cette année reconstituée} other {ces années " +
    "reconstituées}}\u00a0: {spans}.",

  sampleHeading: "Un échantillon de la glace",
  sample:
    "{measured, plural, =1 {{place}\u00a0: 1 glacier a un bilan de masse annuel dans cette base " +
    "de données, celui qui a une page ici. C’est un échantillon, et non toute la glace du pays.} " +
    "other {{place}\u00a0: # glaciers ont un bilan de masse annuel dans cette base de données, " +
    "dont {published} avec une page ici. C’est un échantillon, et non toute la glace du pays.}}",
  countryLink: "Relevés climatiques {place:of}",

  sourceHeading: "Source",
  cite: "À citer ainsi\u00a0: {citation}",
  dataPage: "Téléchargements et licences",
  wgms: "À propos de la base de données, au WGMS",

  heading: "Glaciers",
  sectionLeadOne:
    "{place}\u00a0: 1 glacier a un bilan de masse annuel dans la base de données du Service " +
    "mondial de surveillance des glaciers. Il compte au moins {minYears} années sans " +
    "interruption, hors années issues de la répartition de mesures plus longues, et figure ici. " +
    "C’est un échantillon, et non toute la glace du pays.",
  sectionLead:
    "{place}\u00a0: {measured} glaciers ont un bilan de masse annuel dans la base de données du " +
    "Service mondial de surveillance des glaciers. {published, plural, =1 {Un seul compte} other " +
    "{# d’entre eux comptent}} au moins {minYears} années sans interruption, hors années issues " +
    "de la répartition de mesures plus longues, et {published, plural, =1 {figure} other " +
    "{figurent}} ici. C’est un échantillon, et non toute la glace du pays.",
  sectionNote:
    "Le cumul est la somme des bilans de masse tels que communiqués, sur la dernière période " +
    "sans interruption qui compte au moins {minYears} années non issues de la répartition de " +
    "mesures plus longues. Il peut commencer plus tard que cette période, après les années où le " +
    "glacier se terminait peut-être dans l’eau. −1 m éq. eau équivaut à une couche de glace " +
    "d’environ 1,1 m d’épaisseur retirée à tout le glacier. Des cumuls portant sur des années " +
    "différentes ne peuvent pas être comparés et ne sont pas additionnés.",
  glacier: "Glacier",
  noFront: "Inconnu",
  noneCalving: "Aucun pour {span}\u00a0: le vêlage n’est pas compté",
  noneWater: "Aucun pour {span}\u00a0: se terminait peut-être dans l’eau, vêlage non précisé",
  totalValue: "{total}, {span}",
  sectionSource:
    "Données\u00a0: Service mondial de surveillance des glaciers (WGMS). <a>Téléchargements et " +
    "licences</a>",

  chartTotal: "Cumul du bilan de masse",
  chartBalance: "Bilan de masse annuel",
  axisTotal: "m éq. eau, cumulés depuis la première année de chaque période",
  axisBalance: "m éq. eau dans l’année",
  legendTotal: "Cumul",
  legendLoss: "Bilan négatif",
  legendGain: "Bilan positif",
  legendZero: "Bilan nul (une marque sur la ligne du zéro)",
  legendGap: "Pas de valeur",
  legendOpen: "Peut encore changer (creux)",
  legendSpread: "Réparti sur plusieurs années",
  legendReconstructed: "Reconstitué",
  captionTotal: "Cumul, année par année",
  captionBalance: "Bilan de masse annuel, année par année",
  columnYear: "Année",
  columnTotal: "Cumul (m éq. eau)",
  columnBalance: "Bilan (m éq. eau)",
  columnMark: "Marque",
  notMeasured: "Aucune valeur communiquée",
  noTotalYear: "Pas de cumul",
  markPreliminary: "Provisoire",
  markRecent: "Année la plus récente",
  markSpread: "Réparti",
  markReconstructed: "Reconstitué",
} as const;
