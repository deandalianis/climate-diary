// What each message is for, and its parameters: ../en/meta.ts.
export default {
  homeTitle: "Παγκόσμιος κλιματικός χάρτης {first}–{last}",
  homeDescription:
    "Χάρτης με ετήσια κλιματικά δεδομένα ανά χώρα, {first}–{last}: {name:low}{more, plural, =0 " +
    "{} one { και # ακόμη μέτρηση} other { και # ακόμη μετρήσεις}}, σε σύγκριση με την κανονική " +
    "τιμή 1991–2020 κάθε χώρας.",
  countriesTitle: "Κλιματικά δεδομένα ανά χώρα και περιοχή",
  countriesDescription:
    "Σελίδες για {countries, plural, one {# χώρα} other {# χώρες}} και {regions, plural, one {# " +
    "περιοχή} other {# περιοχές}}, με ετήσια κλιματικά δεδομένα όπου υπάρχουν αρκετά.",
  dataTitle: "Κλιματικά δεδομένα ανά χώρα: λήψη CSV",
  dataDescription:
    "Από τι φτιάχνεται το Climate Diary: η έκδοση δεδομένων {version}, {sources, plural, one {# " +
    "πηγή και οι άδειές της} other {# πηγές και οι άδειές τους}}, και τα αρχεία του συνόλου.",
  era5: "επανανάλυση ERA5",
  countryTitle: "{place}: θερμοκρασία ανά έτος, {span}",
  countryTitleShort: "{place}: θερμοκρασία ανά έτος",
  countryDescription: "{subject}: {sentence} Πηγή: {source}.",
  emissionsTitle: "{place}: εκπομπές CO2 ανά έτος",
  emissionsDescription:
    "Ετήσιες εκπομπές CO2 {place:of} από ορυκτά καύσιμα. Το Climate Diary δεν έχει κλιματική " +
    "χρονοσειρά για αυτόν τον τόπο σε αυτή την έκδοση των δεδομένων.",
  emptyTitle: "{place}: δεν υπάρχει ακόμη κλιματική χρονοσειρά",
  emptyDescription:
    "Το Climate Diary δεν έχει κλιματική χρονοσειρά για {place:acc} σε αυτή την έκδοση των " +
    "δεδομένων.",
  recordsTitle: "{place}: κλιματικά δεδομένα {span}",
  recordsDescription: "Ετήσια κλιματικά δεδομένα, {subject}: {names}.",

  notCommercial: "Ορισμένες από αυτές τις τιμές δεν επιτρέπεται να χρησιμοποιηθούν εμπορικά.",
  sample: "Αυτά είναι επινοημένα δεδομένα παραδείγματος και όχι πραγματικά κλιματικά δεδομένα.",
  setName: "Climate Diary, έκδοση δεδομένων {version}",
  setDescription:
    "Ετήσια κλιματικά δεδομένα ανά χώρα και περιοχή{shown, select, yes {, από το {first} έως το " +
    "{last}} other {}}: {names}.",
  setEmissions: "Επίσης, ετήσιες εκπομπές CO2 από ορυκτά καύσιμα ανά χώρα.",
  setFires: "Επίσης, η έκταση που κάηκε από πυρκαγιές κάθε έτος ανά χώρα.",
  setMade: "Έκδοση δεδομένων {version}, από {count} πηγές.",
  placeName: "{place}: ετήσια κλιματικά δεδομένα {span}",
  placeFromEra5: "Από την επανανάλυση ERA5:",
  placeSource: "Πηγή: {source}.",
  placeEmissions: "Επίσης, οι ετήσιες εκπομπές CO2 από ορυκτά καύσιμα.",
  placeFires: "Επίσης, η έκταση που κάηκε από πυρκαγιές κάθε έτος.",

  imageSample: "Δεδομένα παραδείγματος: επινοημένα, όχι πραγματικά",
  imageEra5: "Επανανάλυση ERA5, {name:low}",
  imageStripes: "Μία λωρίδα ανά έτος, {first}–{last}, σε σχέση με τον μέσο όρο {base}.",
  imageHatched: "Διαγραμμισμένη: δεν υπάρχει τιμή.",
  imageLine: "Γραμμή: {name}, μία τιμή ανά έτος.",
  imageShapes: "Περιγράμματα χωρών: Natural Earth.",
  imageLicence: "Άδεια: {licence}.",
  imageConcept: "Οι λωρίδες είναι ιδέα του {author}, {address}, CC BY 4.0.",
  imageTerms: "Όροι των δεδομένων: {address}",
  imageVersion: "έκδοση δεδομένων {version}",
  altStripes:
    "Μία λωρίδα ανά έτος δείχνει τη διαφορά του από τον μέσο όρο {base}, με μπλε κάτω από αυτόν " +
    "και κόκκινο πάνω.",
  altLine: "Μια γραμμή δείχνει {name:acc}, ανά έτος.",
  altGlobe: "Μια υδρόγειος χρωματισμένη ανά χώρα ({name:low}, {year}).",
} as const;
