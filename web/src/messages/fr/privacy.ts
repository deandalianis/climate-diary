// What each message is for, and its parameters: ../en/privacy.ts.
export default {
  title: "Confidentialité et cookies",
  description: "Ce que Climate Diary enregistre sur votre appareil, ce qu’il mesure, et vos choix.",
  leadCounted: "Les visites ne sont comptées que si vous l’autorisez.",
  leadNotCounted: "Ce site ne mesure pas les visites.",
  leadForm: "Le site n’a ni comptes ni publicité.",
  leadNoForm: "Le site n’a ni comptes, ni formulaires de contact, ni publicité.",
  translated:
    "Cette page est une traduction. En cas de différence avec la <a>version anglaise</a>, c’est " +
    "la version anglaise qui s’applique.",
  who:
    "Climate Diary est géré par Dean Dalianis, qui est responsable du traitement des données " +
    "décrites ici. Pour toute question ou demande, utilisez le <a>formulaire de contact</a>.",
  whoIssues:
    "Climate Diary est géré par Dean Dalianis, qui est responsable du traitement des données " +
    "décrites ici. Pour toute question ou demande, <a>ouvrez un ticket sur GitHub</a>. Les " +
    "tickets sont publics\u00a0: ne mettez donc aucune information personnelle dans le premier " +
    "message.",

  hostingTitle: "Hébergement",
  hosting:
    "Le site est servi par Cloudflare Pages. Pour vous fournir une page, Cloudflare reçoit votre " +
    "adresse IP, l’adresse que vous demandez et ce que votre navigateur envoie avec elle, et les " +
    "utilise pour servir et protéger le site. Voir la <a>politique de confidentialité de " +
    "Cloudflare</a>.",

  storedTitle: "Enregistré sur votre appareil",
  storedSpin:
    "<code>{key}</code> (stockage local) : que vous faites tourner le globe de la carte en continu, écrit quand vous l’activez et supprimé quand vous l’arrêtez.",
  storedTheme:
    "<code>{key}</code> (stockage local)\u00a0: clair ou sombre, écrit quand vous utilisez le " +
    "bouton de thème. Il reste jusqu’à ce que vous l’effaciez.",
  storedConsent:
    "<code>{key}</code> (stockage local)\u00a0: votre choix d’accepter ou de refuser la mesure " +
    "d’audience, écrit au moment où vous le faites. Il reste jusqu’à ce que vous le changiez ou " +
    "l’effaciez.",
  storedVisitor:
    "<code>_ga</code> (cookie, seulement après votre accord)\u00a0: un nombre aléatoire qui " +
    "distingue les visiteurs. Il expire au plus tard 2 ans après votre dernière visite.",
  storedVisit:
    "<code>{key}</code> (cookie, seulement après votre accord)\u00a0: l’état de votre visite. Il " +
    "expire au plus tard 2 ans après votre dernière visite.",
  storedSooner: "Votre navigateur peut supprimer les cookies plus tôt.",
  storedNone: "Aucun cookie n’est déposé.",

  formTitle: "Formulaire de contact",
  form:
    "Quand vous envoyez le <a>formulaire de contact</a>, votre navigateur envoie votre adresse " +
    "e-mail et votre message à Web3Forms, un service de formulaires de Web3Creative, une société " +
    "établie en Inde, qui les transmet par e-mail à la boîte du projet, chez Gmail (Google). " +
    "Web3Forms peut aussi conserver votre adresse IP, des détails sur votre navigateur, l’heure " +
    "d’envoi et le site depuis lequel vous avez envoyé le message. Il utilise des serveurs aux " +
    "États-Unis et des prestataires dans d’autres régions. Voir les politiques de " +
    "confidentialité de <a2>Web3Forms</a2> et de <a3>Google</a3>.",
  formTransfer:
    "L’Inde et les États-Unis sont hors de l’Espace économique européen. Web3Forms publie son " +
    "<a>accord de traitement des données</a>, avec les clauses contractuelles types de l’Union " +
    "européenne pour de tels transferts.",
  formUse:
    "Votre message ne sert qu’à vous répondre et à écarter le courrier indésirable, ce qui " +
    "constitue l’intérêt légitime du propriétaire du site. Web3Forms le conserve pendant trois " +
    "ans ({days} jours), ou pendant 30 jours s’il le marque comme indésirable\u202f; sa " +
    "suppression peut ensuite prendre quelques jours de plus. Dans la boîte du projet, il est " +
    "supprimé dans les 12 mois qui suivent le dernier message de l’échange.",
  formRights:
    "Le droit européen de la protection des données vous permet de demander à voir, à corriger " +
    "ou à supprimer votre message et ce qui l’accompagnait, ou à en recevoir une copie. Vous " +
    "pouvez aussi demander la limitation de son utilisation ou vous y opposer, et introduire une " +
    "réclamation auprès de votre autorité de protection des données.",

  analyticsTitle: "Google Analytics",
  analytics:
    "Google Analytics 4 sert à voir combien de personnes visitent le site, quelles pages elles " +
    "lisent et ce qu’elles y font, afin de décider quoi améliorer. Il ne fonctionne qu’avec " +
    "votre consentement, qui en est la base légale. Tant que vous n’avez pas accepté, et si vous " +
    "refusez, rien n’est chargé depuis Google, rien ne lui est envoyé et ses cookies ne sont pas " +
    "déposés.",
  sent: "Une fois que vous avez accepté, votre navigateur envoie à Google\u00a0:",
  sentAddress:
    "l’adresse de la page, sans ce qui suit <code>?</code> ou <code>#</code> au moment où vous " +
    "l’ouvrez, et, du site d’où vous venez, seulement son nom, par exemple " +
    "<code>https://www.example.org</code>\u202f;",
  sentDevice:
    "le titre de la page, la langue de votre navigateur, la taille de votre écran et des détails " +
    "sur le navigateur et l’appareil\u202f;",
  sentVisit:
    "le nombre aléatoire enregistré dans les cookies, une indication précisant s’il s’agit d’une " +
    "première visite ou du début d’une visite, et la durée pendant laquelle la page a été à " +
    "l’écran\u202f;",
  sentIp:
    "votre adresse IP, comme pour toute connexion. Google déclare que Google Analytics " +
    "n’enregistre ni ne conserve les adresses IP individuelles des visiteurs de l’Union " +
    "européenne, de la Suisse ou du Royaume-Uni\u202f; il en déduit une localisation " +
    "approximative, jusqu’à la ville, et conserve celle-ci.",
  actions: "Google Analytics enregistre aussi de lui-même certaines actions\u00a0:",
  actionScroll: "atteindre la fin d’une page, quand vous en avez fait défiler {share}\u202f;",
  actionLink: "suivre un lien vers un autre site, avec l’adresse de ce lien\u202f;",
  actionDownload: "télécharger un fichier, avec son adresse et le texte du lien\u202f;",
  actionSearch:
    "un terme de recherche, quand l’adresse que vous ouvrez en contient un, par exemple après " +
    "<code>?q=</code>\u202f;",
  actionForm:
    "commencer à utiliser un formulaire ou l’envoyer, par exemple les commandes de la carte, " +
    "avec des détails techniques sur le formulaire, mais pas ce que vous écrivez\u202f;",
  actionView:
    "une nouvelle page vue quand l’adresse change sans nouvelle page, par exemple quand vous " +
    "changez l’année ou la mesure de la carte.",
  whole:
    "Ce qu’il enregistre après un tel changement, ou à propos d’un formulaire, peut comprendre " +
    "toute l’adresse sur ce site, avec la partie qui suit <code>?</code>\u00a0: la mesure, " +
    "l’année et le pays de la carte, et tout ce qu’un lien vers le site y a ajouté, comme un " +
    "terme de recherche ou un marqueur de campagne.",
  lifetime:
    "<a>La météo de votre vie</a> n’a aucune mesure d’audience, quel que soit votre choix\u00a0: " +
    "votre année de naissance reste dans votre navigateur et dans l’adresse de cette page, après " +
    "le <code>#</code>, une partie que les navigateurs n’envoient pas.",
  lifetimeTowns:
    "<a>La météo de votre vie</a> n’a aucune mesure d’audience, quel que soit votre choix\u00a0: " +
    "votre année de naissance reste dans votre navigateur et dans l’adresse de cette page, après " +
    "le <code>#</code>, une partie que les navigateurs n’envoient pas. Il en va de même pour une " +
    "ville que vous y choisissez. Pour celle-ci, la page demande à ce site la liste des villes " +
    "du pays et les stations météorologiques de la zone qui entoure la ville, laquelle contient " +
    "au moins 100 villes ou toutes celles du pays\u202f; la demande montre donc le pays et cette " +
    "zone, mais pas la ville. L’historique de votre navigateur et tout lien que vous partagez " +
    "contiennent l’adresse entière, avec la ville et l’année.",
  signals: "Google Signals et la publicité personnalisée sont désactivés.",
  processing:
    "Google traite ces données pour ce site selon ses <a>conditions relatives au traitement des " +
    "données</a>. Elles peuvent être traitées aux États-Unis et dans d’autres pays\u202f; Google " +
    "LLC est certifiée au titre du <a2>cadre de protection des données</a2> UE–États-Unis. Voir " +
    "aussi <a3>comment Google utilise les données des sites qui utilisent ses services</a3>.",
  kept:
    "Google Analytics conserve pendant 14 mois les données sur les visites individuelles et " +
    "celles qui sont liées à un identifiant de visiteur, puis les supprime. Pour un identifiant, " +
    "ce délai recommence à chaque nouvelle visite. Les totaux de ses rapports, qui n’identifient " +
    "personne, peuvent être conservés plus longtemps.",

  rightsTitle: "Votre choix et vos droits",
  choice:
    "Vous pouvez changer de réponse à tout moment avec «\u00a0{settings}\u00a0», en bas de toute " +
    "page qui le propose (sur la carte, derrière le bouton «\u00a0i\u00a0»). Refuser après avoir " +
    "accepté arrête la collecte et supprime les cookies <code>_ga</code>\u202f; ce qui a déjà " +
    "été collecté reste jusqu’à la fin de son délai. Vous pouvez aussi supprimer ou bloquer les " +
    "cookies dans votre navigateur.",
  rights:
    "Le droit européen de la protection des données vous permet de demander à voir, à corriger " +
    "ou à supprimer les données personnelles qui vous concernent, ou à en recevoir une copie. " +
    "Vous pouvez aussi demander la limitation de leur utilisation ou vous y opposer, et " +
    "introduire une réclamation auprès de votre autorité de protection des données. Les visites " +
    "ne sont connues que par le nombre du cookie <code>_ga</code>\u202f; conservez-le donc si " +
    "vous voulez que les données sur vos visites puissent être retrouvées.",

  askTitle: "Pouvons-nous compter votre visite\u202f?",
  ask:
    "Avec votre accord, Google Analytics compte les visites et enregistre ce qui est lu et fait " +
    "ici, comme le défilement, les liens suivis et les choix sur la carte, au moyen de cookies. " +
    "Tant que vous n’avez pas accepté, rien n’est envoyé à Google. <a>Confidentialité et " +
    "cookies</a>",
  reject: "Refuser",
  accept: "Accepter",
} as const;
