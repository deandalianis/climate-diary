// What each message is for, and its parameters: ../en/stripes.ts.
export default {
  heading: "Bandes du réchauffement",
  missing:
    "Cette version des données ne donne pas d’anomalies pour la série de température moyenne " +
    "{place:of}\u202f; il n’y a donc pas de bandes du réchauffement.",
  title: "Bandes du réchauffement, {place}, {first}–{last}",
  alt:
    "Bandes du réchauffement, {place}, {first}–{last}\u00a0: une bande de couleur par année. Les " +
    "valeurs annuelles se trouvent plus bas, dans le tableau de la température moyenne.",
  caption:
    "Température moyenne {place:of}, une bande par année de <span>{first}</span> à " +
    "<span>{last}</span>\u00a0: écart de chaque année à la moyenne <span2>{base}</span2>. " +
    "Source\u00a0: {source}.",
  gaps:
    "Hachuré, {spans}\u00a0: pas de valeur, car {years, plural, one {l’année ne respecte} other " +
    "{les années ne respectent}} pas la <a>règle de couverture</a>.",
  gapsWhy:
    "Hachuré, {spans}\u00a0: pas de valeur, car {years, plural, one {l’année ne respecte} other " +
    "{les années ne respectent}} pas la <a>règle de couverture</a> ({reasons}).",
  downloadPng: "Télécharger en PNG",
  downloadSvg: "Télécharger en SVG",
  restricted:
    "<strong>Le fichier de données de cette série contient des valeurs soumises à " +
    "restriction.</strong> Ses bandes, téléchargées ou intégrées ailleurs, restent soumises aux " +
    "conditions de leurs fournisseurs.",
  terms: "{count, plural, one {Les conditions} other {Les # séries de conditions}}",
  embed: "Intégrer à votre site",
  embedHow:
    "Copiez ce HTML (un clic ou la touche Tab le sélectionne). Il renvoie à cette page par un " +
    "lien.",
  embedLabel: "HTML à intégrer",
  credit:
    "Les bandes du réchauffement sont une idée d’{author}, <a>showyourstripes.info</a> (<a2>CC " +
    "BY 4.0</a2>). Celles-ci sont tracées à partir des données de ce site, avec <a3>une même " +
    "échelle de couleurs pour tous les pays</a3>. Si vous en partagez une, citez Climate Diary " +
    "et Ed Hawkins.",
  notCommercial: "Pour cette série\u00a0: <a>utilisation commerciale interdite</a>.",
  author: "Ed Hawkins (professeur à l’université de Reading)",

  colder: "−{degrees} °C ou plus froid",
  warmer: "+{degrees} °C ou plus chaud",

  embedTitle: "Bandes du réchauffement, {place}",
  embedCaption:
    "<a>{title}</a>\u00a0: température moyenne annuelle par rapport à {base}, par Climate Diary. " +
    "Données\u00a0: {source}.",
  embedNotCommercial: "<a>Utilisation commerciale interdite</a>.",
  embedConcept: "Idée\u00a0: <a>{author}</a>, CC BY 4.0.",
  embedCredit:
    "Crédit\u00a0: {credit}. Licences des données\u00a0: {licences}\u202f; <a>crédits des " +
    "fournisseurs</a>.",
  embedRestricted:
    "Le fichier de données de cette série contient des valeurs soumises à restriction.",
} as const;
