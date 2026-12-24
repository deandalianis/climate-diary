// What each message is for, and its parameters: ../en/about.ts.
export default {
  title: "À propos",
  heading: "À propos de Climate Diary",
  description:
    "Ce qu’est Climate Diary, qui le réalise, comment y contribuer et de qui viennent ses " +
    "données.",
  lead:
    "Climate Diary transforme des relevés climatiques publics en valeurs annuelles et en " +
    "tendances par pays, que chacun peut lire et vérifier.",
  what:
    "Ses valeurs par pays proviennent de relevés de stations météorologiques et d’une réanalyse, " +
    "c’est-à-dire d’une reconstitution du temps passé par un modèle météorologique alimenté par " +
    "des observations. Il lit aussi le dioxyde de carbone de l’atmosphère mondiale, l’étendue de " +
    "la banquise et les émissions de CO2 fossile de chaque pays. Un programme, la chaîne de " +
    "traitement, en fait des séries annuelles. Le site n’affiche que ce que cette chaîne a " +
    "écrit\u202f; il ne calcule lui-même aucun chiffre climatique. La page <a>Méthodologie</a> " +
    "dit comment les chiffres sont établis et où sont leurs faiblesses, et la <a2>page " +
    "Données</a2> dit à partir de quelles données ce site a été construit.",
  whoTitle: "Qui le réalise, et pourquoi",
  who:
    "Climate Diary a été lancé en 2023 par Dean Dalianis comme projet open source, pour que les " +
    "relevés climatiques publics soient faciles à consulter. Il est en cours de refonte, afin " +
    "que chaque valeur puisse être rattachée à son fichier source et au code qui l’a produite. " +
    "Ce n’est un produit d’aucun des organismes dont il utilise les données, et aucun d’eux ne " +
    "le cautionne.",
  checkTitle: "Vérifier et contribuer",
  check:
    "Le code, la méthode et les notes qui expliquent chaque décision sont sur <a>GitHub</a> (en " +
    "anglais). Si un chiffre semble faux ou si quelque chose n’est pas clair, merci d’<a2>ouvrir " +
    "un ticket</a2>. Avant de modifier le code, lisez le <a3>guide de contribution</a3> et le " +
    "<a4>code de conduite</a4>. Les problèmes de sécurité se signalent selon la <a5>politique de " +
    "sécurité</a5>.",
  privacyTitle: "Votre vie privée",
  privacy:
    "La page <a>Confidentialité et cookies</a> dit ce que ce site enregistre sur votre appareil " +
    "et ce qu’il mesure, le cas échéant.",
  sourcesTitle: "Sources des données et crédits",
  sources:
    "Le code est sous licence MIT. Les données ne le sont pas\u00a0: chaque source garde ses " +
    "propres conditions, et certaines valeurs ne peuvent être ni utilisées à des fins " +
    "commerciales ni transmises. Vérifiez les conditions avant toute réutilisation.",
  suppliersTitle: "Fournisseurs des valeurs des stations",
  suppliers:
    "Les deux collections de stations de la NOAA, GSOY et GHCN-Monthly, réunissent des valeurs " +
    "de nombreux fournisseurs. Certains n’autorisent qu’un usage non commercial de leurs " +
    "valeurs\u00a0: ECA&D, HadISD, HISTALP et SACA&D. De plus, l’avis de la NOAA sur les résumés " +
    "synoptiques venant d’autres pays que les États-Unis dit que ces résumés, et les produits " +
    "qui en sont dérivés, ne doivent pas être transmis à d’autres. La <a>page Données</a> " +
    "signale chaque fichier qui ne peut pas être utilisé à des fins commerciales. Ce que l’on a " +
    "pu lire des conditions de chaque fournisseur se trouve dans les recherches (en anglais) sur " +
    "<a2>les fournisseurs de GSOY</a2> et sur <a3>ceux de GHCN-Monthly</a3>.",
  unsettled:
    "Aucune condition propre n’a été trouvée pour les fournisseurs de GSOY qui suivent. Leurs " +
    "valeurs sont utilisées sur la foi de la déclaration de la NOAA selon laquelle sa collection " +
    "de données quotidiennes de stations n’est soumise à aucune restriction.",
  unsettledMonthly:
    "Aucune condition propre n’a été trouvée non plus pour les fournisseurs de GHCN-Monthly qui " +
    "suivent (celles des fournisseurs australiens sont probablement ouvertes). Leurs valeurs " +
    "sont publiées en s’appuyant sur le fait que le NCEI de la NOAA diffuse GHCN-Monthly\u202f; " +
    "cette base est plus faible, car la déclaration de la NOAA porte sur ses données " +
    "quotidiennes.",
  softwareTitle: "Logiciels",
  software:
    "Le site est construit avec <a>Astro</a>, et la chaîne de traitement est écrite en Python. " +
    "{count, plural, =0 {Les pages ne chargent aucune bibliothèque tierce dans votre " +
    "navigateur.} other {Les bibliothèques sur lesquelles repose le code exécuté dans votre " +
    "navigateur, avec les paquets dont elles dépendent, sont énumérées ici sous leurs propres " +
    "licences\u00a0:}}",
} as const;
