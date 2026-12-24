// The contact form, the page after it, and the page of an address that does not exist.
export default {
  title: "Contact",
  description: "Write to Climate Diary with a question or a privacy request.",
  lead: "Questions, corrections and privacy requests. The answer comes by email.",
  email: "Your email address",
  message: "Message",
  limit: "Up to {count, plural, one {# character} other {# characters}}.",
  passedOn:
    "Web3Forms passes your address and message to us by email. <a>What is kept, and for how " +
    "long</a>.",
  send: "Send",
  sentTitle: "Message sent",
  sentDescription: "Your message to Climate Diary has been sent.",
  sentLead: "Thank you. The answer will come to the address you gave.",
  backToMap: "Back to the map",
  notFoundTitle: "Page not found",
  notFoundDescription: "There is no page at this address of Climate Diary.",
  notFoundLead: "There is no page at this address.",
  notFoundTry: "Try the <a>map</a> or the list of <a2>countries</a2>.",
} as const;
