// What each message is for, and its parameters: ../en/reference.ts.
export default {
  comparedWith: "Σε σχέση με",
  presetWmo: "{period} · πρότυπο του WMO",
  custom: "Άλλη περίοδος…",
  from: "Από",
  to: "Έως",
  apply: "Εφαρμογή",
  note: "Τουλάχιστον 20 έτη. Κάθε χώρα συγκρίνεται με τον δικό της μέσο όρο σε αυτά τα έτη.",
  enterYears: "Γράψτε αρχικό και τελικό έτος, για παράδειγμα 1971 και 2000.",
  chooseYears: "Επιλέξτε έτη από {first} έως {latest}.",
  tooShort:
    "Επιλέξτε τουλάχιστον {least} έτη: {years, plural, one {# έτος είναι πολύ λίγο} other {# έτη " +
    "είναι πολύ λίγα}} για σταθερή αναφορά.",

  none: "Χωρίς αναφορά για {period}",
  noneWhy: "Χωρίς αναφορά για {period}: έχουν τιμές λιγότερα από {least} από τα {years} έτη.",
  noStripes:
    "Χωρίς αναφορά για {period}: έχουν τιμές λιγότερα από {least} από τα {years} έτη, οπότε δεν " +
    "υπάρχουν λωρίδες υπερθέρμανσης σε σχέση με αυτά τα έτη.",
  lineLeftOut: "{source}: χωρίς αναφορά για {period}, οπότε η γραμμή παραλείπεται.",
  redrawing: "Νέα σχεδίαση σε σχέση με {period}…",
  redrawn: "Η σελίδα σχεδιάστηκε σε σχέση με {period}.",
  failed: "Δεν ήταν δυνατή η σχεδίαση της σελίδας σε σχέση με {period}. Δοκιμάστε ξανά.",
} as const;
