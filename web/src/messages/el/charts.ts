// What each message is for, and its parameters: ../en/charts.ts.
export default {
  groupTemperature: "Θερμοκρασία",
  groupPrecipitation: "Υετός (βροχή και χιόνι)",
  groupSnow: "Χιόνι",
  groupOther: "Άλλα",
  groupFires: "Πυρκαγιές",
  groupEmissions: "Εκπομπές CO2",

  titleEra5: "{name}, επανανάλυση ERA5",
  axisAgainst: "{unit} σε σχέση με {base}",
  axisShare: "{unit} ({base} = 100)",

  legend: "Υπόμνημα",
  range: "Εύρος 95%",
  decadeMean: "Μέσος όρος δεκαετίας",
  trendSince: "Τάση από το {first}",
  trendYears: "Τάση {first}–{last}",
  trendInterval: "{trend}, με το διάστημα εμπιστοσύνης 95%",
  smooth: "Εξομαλυμένη γραμμή, μόνο ως οπτικός οδηγός",

  howMade: "Πώς φτιάχτηκε το γράφημα",
  showTable: "Προβολή ως πίνακα",
  caption: "{title}, ανά έτος",
  columnYear: "Έτος",
  columnValue: "Τιμή",
  columnAgainst: "Σε σχέση με {base}",
  columnStations: "Σταθμοί",
  notShown: "Δεν εμφανίζεται",
  notShownWhy: "Δεν εμφανίζεται: {reason}",
  rangeOf: "{low} έως {high} {unit}",
  percentagePoints: "ποσοστιαίες μονάδες",
  decades: "Δεκαετίες στις οποίες εμφανίζονται τουλάχιστον 7 από τα 10 έτη",
  columnDecade: "Δεκαετία",
  columnYearsShown: "Έτη που εμφανίζονται",
  columnChange: "Σε σχέση με την προηγούμενη δεκαετία",

  madeShare:
    "Ετήσιες τιμές ως ποσοστό της κανονικής τιμής {base} ({unit}), από το {first} έως το {last}: " +
    "{shown, plural, one {εμφανίζεται # έτος} other {εμφανίζονται # έτη}}{missing, plural, =0 {} " +
    "one {, δεν εμφανίζεται #} other {, δεν εμφανίζονται #}}. Πηγή: {source}.",
  madeAnomaly:
    "Ετήσιες αποκλίσεις από τον μέσο όρο {base}, σε {unit}, από το {first} έως το {last}: " +
    "{shown, plural, one {εμφανίζεται # έτος} other {εμφανίζονται # έτη}}{missing, plural, =0 {} " +
    "one {, δεν εμφανίζεται #} other {, δεν εμφανίζονται #}}. Πηγή: {source}.",
  madeValue:
    "Ετήσιες τιμές, σε {unit}, από το {first} έως το {last}: {shown, plural, one {εμφανίζεται # " +
    "έτος} other {εμφανίζονται # έτη}}{missing, plural, =0 {} one {, δεν εμφανίζεται #} other {, " +
    "δεν εμφανίζονται #}}. Πηγή: {source}.",
  highestLatest: "Υψηλότερη τιμή: {high} το {highYear}. Τελευταία: {latest} το {latestYear}.",
  highestLowest: "Υψηλότερη τιμή: {high} το {highYear}. Χαμηλότερη: {low} το {lowYear}.",
  latestDecade: "Μέσος όρος της τελευταίας δεκαετίας με αρκετά έτη, {first}–{last}: {value}.",
  latestDecadeChange:
    "Μέσος όρος της τελευταίας δεκαετίας με αρκετά έτη, {first}–{last}: {value}, δηλαδή {change} " +
    "σε σχέση με την προηγούμενη δεκαετία.",
  smoothLine:
    "Η παχιά αχνή γραμμή είναι μια εξομαλυμένη γραμμή (LOWESS) των ετήσιων τιμών, μόνο ως " +
    "οπτικός οδηγός.",
  lineDashed: "Η διακεκομμένη γραμμή δείχνει, για σύγκριση: {source}.",
  lineDotted: "Η γραμμή με τελείες δείχνει, για σύγκριση: {source}.",
  correlation:
    "Από έτος σε έτος, η συσχέτισή της με τους σταθμούς είναι {value}, όπου 1 σημαίνει απόλυτη " +
    "συμφωνία. Η μακροχρόνια μεταβολή της δεν είναι αξιόπιστη για αυτή τη μέτρηση, γι’ αυτό δεν " +
    "δίνεται εδώ τάση.",
  bothTrends: "Οι τάσεις των δύο πηγών: {source}, {trend}· {otherSource}, {otherTrend}.",
  bothTrendsDiffer:
    "Οι τάσεις των δύο πηγών: {source}, {trend}· {otherSource}, {otherTrend}. Διαφέρουν " +
    "περισσότερο από το άθροισμα των περιθωρίων σφάλματός τους.",
  era5Shown:
    "Οι μετρήσεις των μετεωρολογικών σταθμών δεν επαρκούν εδώ για μια χρονοσειρά της χώρας, γι’ " +
    "αυτό εμφανίζεται η ERA5.",
  era5DayAndNight:
    "Η ERA5 είναι ανακατασκευή του καιρού από μοντέλο, με μέσο όρο σε όλη την έκταση. Οι " +
    "ημερήσιες μέγιστες και ελάχιστες τιμές της μπορεί να είναι σαφώς ηπιότερες από εκείνες που " +
    "μετρά ένας σταθμός, γι’ αυτό διαβάστε τη μεταβολή τους και όχι το επίπεδό τους. Μην κρίνετε " +
    "από την ERA5 αν θερμάνθηκαν ταχύτερα οι ημέρες ή οι νύχτες: δεν είναι αρκετά βέβαιη για " +
    "κάτι τέτοιο.",

  prompt:
    "Δείξτε ένα σημείο στο γράφημα ή επιλέξτε το και χρησιμοποιήστε τα πλήκτρα με τα βέλη, για " +
    "να δείτε τις τιμές ενός έτους.",
  chart: "Γράφημα",
  roleDescription: "γράφημα",
  readout: "{year}: {values}",
  readoutNone: "{year}: δεν υπάρχει τιμή",
} as const;
