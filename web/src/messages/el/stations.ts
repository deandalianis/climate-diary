// What each message is for, and its parameters: ../en/stations.ts.
export default {
  notKnown: "Άγνωστο",
  noYears: "Κανένα",
  years: "{span} ({years, plural, one {# έτος} other {# έτη}})",
  summary:
    "Από τους {every} σταθμούς που έχουν μετρήσει {name:acc}, {reported} έχουν τιμή το {year}.",
  matches: "{count, plural, one {# σταθμός ταιριάζει} other {# σταθμοί ταιριάζουν}} με το όνομα.",

  heading: "Μετεωρολογικοί σταθμοί",
  lead:
    "Αυτή η έκδοση των δεδομένων έχει καταχωρισμένους <span>{count}</span> {total, plural, one " +
    "{μετεωρολογικό σταθμό} other {μετεωρολογικούς σταθμούς}} {place:in}.",
  noneMeasured: "Κανένας δεν έχει τιμή για μέτρηση του χάρτη.",
  needsScript:
    "Ο κατάλογος χρειάζεται JavaScript. Ο πίνακας των σταθμών υπάρχει στις <a>λήψεις</a>.",
  show: "Εμφάνιση των σταθμών",
  measurement: "Μέτρηση",
  year: "Έτος",
  name: "Όνομα σταθμού",
  station: "Σταθμός",
  elevation: "Υψόμετρο",
  yearsWithData: "Έτη με δεδομένα",
  value: "Τιμή",
  valueOf: "{name}, {year}",
  terms:
    "Όχι για εμπορική χρήση: η τιμή προέρχεται από <a>πάροχο</a> του οποίου οι όροι την " +
    "απαγορεύουν.",
  termsMark: ", όχι για εμπορική χρήση",
  more: "Εμφάνιση περισσότερων",
  about:
    "Τα έτη με δεδομένα αφορούν οποιαδήποτε μέτρηση. Οι τιμές που δεν πέρασαν τους <a>ελέγχους " +
    "ποιότητας</a> παραλείπονται.",
  loading: "Φόρτωση των σταθμών…",
  failed: "Δεν ήταν δυνατή η φόρτωση των σταθμών.",
  again: "Δοκιμάστε ξανά",
} as const;
