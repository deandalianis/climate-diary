// What each message is for, and its parameters: ../en/contact.ts.
export default {
  title: "Contact",
  description:
    "Écrivez à Climate Diary pour une question ou une demande relative à vos données " +
    "personnelles.",
  lead:
    "Questions, corrections et demandes relatives à vos données personnelles. La réponse vous " +
    "parvient par e-mail.",
  email: "Votre adresse e-mail",
  message: "Message",
  limit: "{count, plural, one {# caractère} other {# caractères}} au maximum.",
  passedOn:
    "Web3Forms nous transmet votre adresse et votre message par e-mail. <a>Ce qui est conservé, " +
    "et pendant combien de temps</a>.",
  send: "Envoyer",
  sentTitle: "Message envoyé",
  sentDescription: "Votre message à Climate Diary a été envoyé.",
  sentLead: "Merci. La réponse arrivera à l’adresse que vous avez donnée.",
  backToMap: "Retour à la carte",
  notFoundTitle: "Page introuvable",
  notFoundDescription: "Aucune page de Climate Diary ne se trouve à cette adresse.",
  notFoundLead: "Aucune page ne se trouve à cette adresse.",
  notFoundTry: "Essayez la <a>carte</a> ou la liste des <a2>pays</a2>.",
} as const;
