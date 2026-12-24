// What each message is for, and its parameters: ../en/region.ts.
export default {
  own: "Région qui a ses propres séries",
  continent: "Continent, avec ses régions",
  regionOf: "Région\u00a0: {place}",
  regions: "Régions",
  worldAndPoles: "Le monde et les régions polaires",
  notShown:
    "Une mesure n’est donnée que si la région a une normale 1991–2020 et au moins 30 années où " +
    "les pays disposant de relevés couvrent la moitié de ses terres.",
  countries: "Pays",
  countriesOf: "Pays {place:of}",
  regionsOf: "Régions {place:of}",
  share: "{share} des terres",
  most:
    "{place:The} {place:agree, select, p {représentent} other {représente}} {share} des " +
    "terres\u00a0: la moyenne est donc surtout celle de ce pays.",
  m49:
    "Ce découpage est la norme M49 des Nations Unies, établie à des fins statistiques. Il " +
    "n’implique aucune prise de position sur l’appartenance politique d’un pays ou d’un " +
    "territoire.",
  toChart: "Comparer cette région avec d’autres",
  toRanking: "Ses pays classés selon leur réchauffement",
} as const;
