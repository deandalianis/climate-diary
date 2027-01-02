// What each message is for, and its parameters: ../en/map.ts.
export default {
  heading: "Climate Diary: παγκόσμιος κλιματικός χάρτης",
  loading: "Φόρτωση του χάρτη…",
  loadingMeasurement: "Φόρτωση: {name}…",
  failedMeasurement: "Δεν ήταν δυνατή η φόρτωση: {name}.",
  retry: "Δοκιμάστε ξανά",
  failed:
    "Δεν ήταν δυνατή η φόρτωση του χάρτη. Όλες οι χώρες υπάρχουν και στη <a>σελίδα Χώρες</a>.",
  noWebGl:
    "Ο χάρτης δεν μπορεί να σχεδιαστεί σε αυτό το πρόγραμμα περιήγησης, επειδή χρειάζεται WebGL. " +
    "Όλες οι χώρες υπάρχουν στη <a>σελίδα Χώρες</a>.",
  stationsFailed: "Δεν ήταν δυνατή η φόρτωση των μετεωρολογικών σταθμών.",

  view: "Προβολή χάρτη",
  zoomIn: "Μεγέθυνση",
  zoomOut: "Σμίκρυνση",
  projection: "Χαρτογραφική προβολή",
  globe: "Υδρόγειος",
  flat: "Επίπεδος",
  spin: "Συνεχής περιστροφή της υδρογείου",

  legendShare: "Ποσοστό της κανονικής τιμής {period} ({unit})",
  legendDifference: "Διαφορά από την κανονική τιμή {period} ({unit})",
  legendValue: "{name} ({unit})",
  legendValueLog: "{name} ({unit}, λογαριθμική κλίμακα)",
  legendEra5: "Επανανάλυση ERA5: μοντέλο, όχι σταθμοί",
  legendEra5Value: "Επανανάλυση ERA5: μόνο αποκλίσεις σε αυτόν τον χάρτη",
  noRecords: "Χωρίς μετρήσεις για αυτό το έτος",
  stationReported: "Σταθμός με τιμή",
  stationNone: "Χωρίς τιμή",
  stationGroup: "Ομάδα: πιο ανοιχτή αν έχουν τιμή περισσότεροι",
  restricted: "Όχι για εμπορική χρήση.",
  licences: "Άδειες",
  restrictedMap:
    "Ο χάρτης «{name}» περιέχει τιμές με περιορισμούς, που δεν επιτρέπεται να χρησιμοποιηθούν " +
    "εμπορικά.",
  restrictedFiles: "Η <a>σελίδα Δεδομένα</a> επισημαίνει κάθε αρχείο με περιορισμούς.",
  close: "Κλείσιμο",
  creditsAndPrivacy: "Πηγές και απόρρητο",
  dataVersion: "Έκδοση δεδομένων <a>{version}</a>",
  dataSample: "Έκδοση δεδομένων <span>{version}</span>",

  controls: "Στοιχεία ελέγχου του χάρτη",
  measurementAndView: "Μέτρηση και προβολή",
  measurement: "Μέτρηση",
  notMapped: "{name} (χωρίς χάρτη)",
  viewChoice: "Προβολή",
  viewDifference: "Διαφορά από το {period}",
  viewShare: "Ποσοστό της κανονικής τιμής {period}",
  viewValue: "Τιμή",
  stations: "Μετεωρολογικοί σταθμοί",
  play: "Αναπαραγωγή",
  pause: "Παύση",
  year: "Έτος",
  yearOf: "{year}, {name}",
  nameYear: "{name}, {year}",
  yearsMenu: "Έτη: βήμα και εύρος",
  previousYear: "Προηγούμενο έτος",
  previous: "Προηγούμενο",
  nextYear: "Επόμενο έτος",
  next: "Επόμενο",
  yearsOnSlider: "Έτη στη γραμμή χρόνου",
  from: "Από",
  to: "Έως",
  worldsLand: "Η ξηρά του κόσμου",
  nameNoReference: "{name} · χωρίς τιμή αναφοράς για {period}",

  sentenceWarmer:
    "{year}: σε {above} από {shown, plural, one {# χώρα} other {# χώρες}} με δεδομένα, η " +
    "θερμοκρασία ήταν πάνω από την κανονική τιμή {period}.",
  sentenceColder:
    "{year}: σε {above} από {shown, plural, one {# χώρα} other {# χώρες}} με δεδομένα, η " +
    "θερμοκρασία ήταν κάτω από την κανονική τιμή {period}.",
  sentenceWetter:
    "{year}: σε {above} από {shown, plural, one {# χώρα} other {# χώρες}} με δεδομένα, ο υετός " +
    "ήταν πάνω από την κανονική τιμή {period}.",

  placeYear: "{place}, {year}: {text}",
  against: "{anomaly} σε σχέση με {period}",
  againstEra5: "{anomaly} σε σχέση με {period}, επανανάλυση ERA5",
  era5ValueOnly:
    "Επανανάλυση ERA5, μόνο αποκλίσεις σε αυτόν τον χάρτη: {anomaly} σε σχέση με {period}",
  noReferenceInline: "χωρίς τιμή αναφοράς για {period}",
  supportStations: "{stations, plural, one {# σταθμός} other {# σταθμοί}}",
  support:
    "{stations, plural, one {# σταθμός} other {# σταθμοί}} σε {boxes, plural, one {# κελί " +
    "πλέγματος} other {# κελιά πλέγματος}}",
  open: "Άνοιγμα",
  openPlace: "Άνοιγμα της σελίδας {place:of}",
  allStations: "Όλοι οι σταθμοί {place:of}",
  canvas:
    "Παγκόσμιος χάρτης. Τα πλήκτρα με τα βέλη {projection, select, globe {γυρίζουν την υδρόγειο} " +
    "other {μετακινούν τον χάρτη}}, το συν και το πλην αλλάζουν τη μεγέθυνση. Επιλέγεται η χώρα " +
    "στο κέντρο· το Enter ανοίγει τη σελίδα της.",
  canvasStations:
    "Παγκόσμιος χάρτης. Τα πλήκτρα με τα βέλη {projection, select, globe {γυρίζουν την υδρόγειο} " +
    "other {μετακινούν τον χάρτη}}, το συν και το πλην αλλάζουν τη μεγέθυνση. Επιλέγεται ο " +
    "σταθμός ή η ομάδα στο κέντρο, αλλιώς η χώρα· το Enter ανοίγει την αντίστοιχη σελίδα ή " +
    "μεγεθύνει στην ομάδα.",
  noCountry: "Δεν υπάρχει χώρα στο κέντρο του χάρτη.",

  stationText: "{place}. Υψόμετρο: {elevation}. Έτη με δεδομένα: {years}.",
  stationTextRestricted:
    "{place}. Υψόμετρο: {elevation}. Έτη με δεδομένα: {years}. Όχι για εμπορική χρήση.",
  groupYear:
    "{stations, plural, one {# σταθμός} other {# σταθμοί}}, {reported, plural, =0 {κανένας} " +
    "other {#}} με τιμή το {year}.",
  groupLoading:
    "{stations, plural, one {# σταθμός} other {# σταθμοί}}· οι τιμές του {year} φορτώνονται.",
  groupZoom: "Μεγεθύνετε για να τους δείτε έναν έναν.",
  groupFailed:
    "Δεν ήταν δυνατή η φόρτωσή τους έναν έναν· μετακινήστε τον χάρτη για να δοκιμάσετε ξανά.",
} as const;
