// What each message is for, and its parameters: ../en/page.ts.
export default {
  prompt:
    "Δείξτε ένα σημείο στο γράφημα ή επιλέξτε το και χρησιμοποιήστε τα πλήκτρα με τα βέλη, για " +
    "να δείτε τις τιμές ενός έτους.",
  chart: "Γράφημα",
  roleDescription: "γράφημα",
  readout: "{year}: {values}",
  readoutNone: "{year}: δεν υπάρχει τιμή",
  stationsLoading: "Φόρτωση των σταθμών…",
  stationsFailed: "Δεν ήταν δυνατή η φόρτωση των σταθμών.",
  stationsAgain: "Δοκιμάστε ξανά",
} as const;
