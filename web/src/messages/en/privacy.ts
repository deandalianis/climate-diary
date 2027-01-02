// The privacy page and the consent banner (docs/design/analytics.md, docs/design/contact.md).
// A promise to the reader: every language must say exactly the same.
export default {
  title: "Privacy and cookies",
  description: "What Climate Diary stores on your device, what it measures, and your choices.",
  leadCounted: "Visits are counted only if you allow it.",
  leadNotCounted: "This site does not measure visits.",
  leadForm: "It has no accounts or advertising.",
  leadNoForm: "It has no accounts, contact forms or advertising.",
  // Only on the pages in other languages.
  translated:
    "This page is a translation. Where it differs from the <a>English version</a>, the English " +
    "version applies.",
  who:
    "Climate Diary is run by Dean Dalianis, who is responsible for the data described here. For " +
    "questions and requests, use the <a>contact form</a>.",
  whoIssues:
    "Climate Diary is run by Dean Dalianis, who is responsible for the data described here. For " +
    "questions and requests, <a>open an issue on GitHub</a>. Issues are public, so leave " +
    "personal details out of the first message.",

  hostingTitle: "Hosting",
  hosting:
    "The site is served by Cloudflare Pages. To deliver a page, Cloudflare receives your IP " +
    "address, the address you ask for and what your browser sends with it, and uses them to " +
    "serve and protect the site. See <a>Cloudflare's privacy policy</a>.",

  storedTitle: "Stored on your device",
  storedSpin:
    "<code>{key}</code> (local storage): that you keep the globe on the map turning, written when you turn that on and removed when you turn it off.",
  storedTheme:
    "<code>{key}</code> (local storage): light or dark, written when you use the theme button. " +
    "It stays until you clear it.",
  storedConsent:
    "<code>{key}</code> (local storage): whether you accepted or rejected analytics, written " +
    "when you choose. It stays until you change or clear it.",
  storedVisitor:
    "<code>_ga</code> (cookie, only after you accept): a random number that tells visitors " +
    "apart. It expires up to 2 years after your last visit.",
  storedVisit:
    "<code>{key}</code> (cookie, only after you accept): the state of your visit. It expires up " +
    "to 2 years after your last visit.",
  storedSooner: "Your browser may remove the cookies sooner.",
  storedNone: "No cookies are set.",

  formTitle: "Contact form",
  form:
    "When you send the <a>contact form</a>, your browser sends your email address and your " +
    "message to Web3Forms, a form service of Web3Creative, a company in India, which emails them " +
    "to the project's mailbox at Gmail (Google). Web3Forms may also keep your IP address, " +
    "browser details, the time of sending and the site you sent from. It uses servers in the " +
    "United States and service providers in other regions. See the privacy policies of " +
    "<a2>Web3Forms</a2> and <a3>Google</a3>.",
  formTransfer:
    "India and the United States are outside the European Economic Area. Web3Forms publishes its " +
    "<a>data processing agreement</a>, with the European Union's standard contractual clauses " +
    "for such transfers.",
  formUse:
    "Your message is used only to answer you and to keep spam out, which is the site owner's " +
    "legitimate interest. Web3Forms keeps it for three years ({days} days), or 30 days if it " +
    "marks it as spam; deleting it then may take a few days more. In the mailbox it is deleted " +
    "within 12 months of the last message of the exchange.",
  formRights:
    "Under European data protection law you may ask to see, correct or delete your message and " +
    "what came with it, or to receive a copy. You may also limit or object to its use, and " +
    "complain to your data protection authority.",

  analyticsTitle: "Google Analytics",
  analytics:
    "Google Analytics 4 is used to see how many people visit, which pages they read and what " +
    "they do on them, to decide what to improve. It runs only with your consent, which is its " +
    "legal basis. Until you accept, and if you reject, nothing is loaded from Google, nothing is " +
    "sent to it and its cookies are not set.",
  sent: "After you accept, your browser sends Google:",
  sentAddress:
    "the address of the page, without anything after <code>?</code> or <code>#</code> when you " +
    "open it, and of the site you came from only its name, such as " +
    "<code>https://www.example.org</code>;",
  sentDevice:
    "the page's title, your browser's language, screen size and details of browser and device;",
  sentVisit:
    "the random number from the cookies, whether this is a first visit or the start of one, and " +
    "how long the page was in view;",
  sentIp:
    "your IP address, as with any connection. Google says that Google Analytics does not log or " +
    "store individual IP addresses of visitors from the European Union, Switzerland or the " +
    "United Kingdom; it works out an approximate location, down to the city, and keeps that.",
  actions: "Google Analytics also records some actions on its own:",
  actionScroll: "reaching the end of a page, when you have scrolled through {share} of it;",
  actionLink: "following a link to another site, with that link's address;",
  actionDownload: "downloading a file, with its address and the link's text;",
  actionSearch:
    "a search term, when the address you open carries one, such as after <code>?q=</code>;",
  actionForm:
    "starting to use or sending a form, such as the map's controls, with technical details of " +
    "the form, not what you type;",
  actionView:
    "a new page view when the address changes without a new page, as when you change the map's " +
    "year or measurement.",
  whole:
    "What it records after such a change, or about a form, can include the whole address on this " +
    "site with the part after <code>?</code>: the map's measurement, year and country, and " +
    "anything a link to the site added there, such as a search term or a campaign tag.",
  lifetime:
    "<a>Weather in your lifetime</a> has no analytics at all, whatever you chose: the year you " +
    "were born stays in your browser and in the address there, after the <code>#</code>, a part " +
    "browsers do not send.",
  lifetimeTowns:
    "<a>Weather in your lifetime</a> has no analytics at all, whatever you chose: the year you " +
    "were born stays in your browser and in the address there, after the <code>#</code>, a part " +
    "browsers do not send. So does a town you choose there. For it, the page asks this site for " +
    "the list of towns of the country and for the weather stations of the area around the town, " +
    "which holds at least 100 towns or all of the country's, so the request shows the country " +
    "and that area but not the town. Your browser's history and any link you share hold the " +
    "whole address, with the town and the year.",
  signals: "Google signals and personalised advertising are switched off.",
  processing:
    "Google processes this data for this site under its <a>data processing terms</a>. It may be " +
    "processed in the United States and other countries; Google LLC is certified under the EU–US " +
    "<a2>Data Privacy Framework</a2>. See also <a3>how Google uses data from sites that use its " +
    "services</a3>.",
  kept:
    "Google Analytics keeps data about individual visits, and data tied to a visitor identifier, " +
    "for 14 months and then deletes it. For an identifier the period starts again with each new " +
    "visit. Totals in its reports, which do not identify anyone, can be kept longer.",

  rightsTitle: "Your choice and your rights",
  choice:
    'You can change your answer at any time with "{settings}" at the foot of any page that has ' +
    'it (on the map, behind its "i" button). Rejecting after you have accepted stops ' +
    "collection and deletes the <code>_ga</code> cookies; what was already collected stays until " +
    "its period ends. You can also delete or block cookies in your browser.",
  rights:
    "Under European data protection law you may ask to see, correct or delete personal data " +
    "about you, to limit or object to its use, and to receive a copy, and you may complain to " +
    "your data protection authority. Visits are known only by the number in the " +
    "<code>_ga</code> cookie, so keep it if you want data about your visits found.",

  // The banner.
  askTitle: "May we count your visit?",
  ask:
    "With your permission, Google Analytics counts visits and records what is read and done " +
    "here, such as scrolling, links followed and map choices, using cookies. Until you accept, " +
    "nothing is sent to Google. <a>Privacy and cookies</a>",
  reject: "Reject",
  accept: "Accept",
} as const;
