// What each message is for, and its parameters: ../en/ai.ts.
export default {
  title: "Interroger votre assistant IA sur le climat",
  heading: "Utiliser avec l’IA",
  description:
    "Laissez Claude ou un autre assistant IA de votre ordinateur répondre à partir des données de " +
    "Climate Diary\u00a0: ce que c’est, comment l’installer et que demander.",
  lead:
    "Interrogez votre propre assistant IA sur le climat de n’importe quel pays\u00a0: il cherche " +
    "la réponse dans les données de Climate Diary.",

  whatTitle: "De quoi s’agit-il\u202f?",
  what:
    "D’un petit programme gratuit, à installer une seule fois. Il permet à une application " +
    "d’assistant de votre ordinateur, comme Claude Desktop, de consulter les données que montre " +
    "ce site. Sans lui, un assistant répond de mémoire ou d’après ce qu’il trouve sur le web.",
  whatName:
    "Ce type de programme s’appelle un <strong>serveur MCP</strong>. Vous verrez peut-être ce nom " +
    "pendant l’installation\u202f; il n’est pas nécessaire d’en savoir plus. Le <a>code est " +
    "ouvert</a>.",
  noAi:
    "Ce site n’utilise lui-même aucune IA. Ses chiffres sont calculés à partir de relevés " +
    "climatiques publiés, comme l’explique <a>la méthodologie</a>.",
  where:
    "Il fonctionne dans les applications qui lancent des serveurs MCP sur votre ordinateur, comme " +
    "Claude Desktop et Claude Code. Il ne fonctionne pas encore sur claude.ai ni ChatGPT " +
    "dans un navigateur, ni dans les applications pour téléphone.",

  setupTitle: "Installation",
  desktopDownload: "<a>Téléchargez le fichier d’installation</a> (version {version}).",
  desktopOpen: "Ouvrez le fichier avec Claude Desktop et choisissez <strong>Installer</strong>.",
  desktopAsk:
    "Ouvrez une nouvelle conversation et posez une question, par exemple l’une de celles " +
    "ci-dessous. Claude peut d’abord vous demander d’autoriser l’outil.",
  desktopHelp:
    "S’il ne démarre pas, installez <a>uv</a>, l’outil gratuit qui le fait fonctionner, puis " +
    "relancez Claude Desktop. Nous l’avons essayé sous Windows, mais pas encore sur un Mac.",
  terminal:
    "Installez <a>uv</a>, l’outil gratuit qui le fait fonctionner. Lancez ensuite cette commande " +
    "dans un terminal\u00a0:",
  codexUntried: "Nous avons essayé cette commande, mais pas encore une question dans Codex.",
  otherTitle: "Autres applications",
  other:
    "Toute application qui lance des serveurs MCP locaux peut l’utiliser. Installez <a>uv</a>, " +
    "puis donnez cette commande à l’application\u00a0:",
  command: "Commande\u00a0: {app}",
  copy: "Copier",
  copied: "Copié",

  askTitle: "Que demander\u202f?",
  askIntro:
    "Trois exemples, avec ici la réponse des données publiées. Votre assistant la donnera avec " +
    "ses propres mots.",
  askTrend: "À quelle vitesse la température {place:of} augmente-t-elle\u202f?",
  askWorld: "Le réchauffement {place:of} est-il plus rapide que celui du monde entier\u202f?",
  askWarmest: "Quelle a été l’année la plus chaude {place:in}\u202f?",
  warmest:
    "Parmi les années {first}–{last}, {count, plural, one {la plus chaude a été} other {les plus " +
    "chaudes ont été}} {years}, avec une température moyenne de {value}.",
  askSource: "Version des données\u00a0: {version}. Source\u00a0: {source}.",
  askSourceWorld: "Source de la comparaison avec le monde\u00a0: {source}.",
  askPage: "<a>Vérifiez ces réponses sur la page {place:of}</a>.",
  askMore:
    "Vous pouvez aussi l’interroger sur les précipitations, le CO2 et les autres mesures du site, " +
    "comparer des pays ou demander lesquels se sont réchauffés le plus vite.",
  askProjections:
    "Il peut donner ce que les modèles climatiques indiquent pour la température d’un pays au " +
    "cours de ce siècle, selon plusieurs trajectoires d’émissions. Ce ne sont pas des prévisions.",
  askNot:
    "Il a une valeur par an\u00a0: pas de prévisions météo, pas de valeurs quotidiennes ou " +
    "mensuelles, et rien sur une ville en particulier.",

  knowTitle: "Bon à savoir",
  knowMistakes:
    "<strong>Les assistants font des erreurs.</strong> Ils peuvent mal lire un chiffre ou ajouter " +
    "quelque chose qui n’est pas dans les données. Vérifiez ce qui compte pour vous sur les " +
    "<a>pages des pays</a>.",
  knowTerms:
    "<strong>Une partie des données est interdite d’usage commercial.</strong> Le programme le " +
    "signale à votre assistant quand c’est le cas. Les conditions sont sur la <a>page " +
    "Données</a>.",
  knowPrivacy:
    "<strong>Il fonctionne sur votre ordinateur et ne nous envoie aucune donnée " +
    "d’utilisation.</strong> Une fois installé, il ne fait que télécharger des fichiers de données de ce site. Comme " +
    "pour toute visite, notre hébergeur, Cloudflare, voit votre adresse réseau et les fichiers " +
    "demandés, et donc le pays dont il s’agit.",
  knowProvider:
    "<strong>Vos questions sont envoyées au fournisseur de votre assistant,</strong> selon ses " +
    "propres conditions, comme dans toute autre conversation.",
  knowHelp:
    "<strong>Quelque chose ne fonctionne pas\u202f?</strong> <a>Dites-le-nous sur GitHub</a>.",
} as const;
