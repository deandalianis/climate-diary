// The "Use with AI" page (docs/design/use-with-ai.md): how a reader's own assistant can answer
// from the published data.
export default {
  title: "Ask your AI assistant about climate data",
  heading: "Use with AI",
  description:
    "Let Claude or another AI assistant on your computer answer climate questions from Climate " +
    "Diary's data: what it is, how to set it up and what to ask.",
  lead:
    "Ask your own AI assistant about the climate of any country, and let it look up the answer " +
    "in Climate Diary's data.",

  whatTitle: "What it is",
  what:
    "A small, free program that you install once. It lets an assistant app on your computer, such " +
    "as Claude Desktop, look things up in the data this site shows. Without it, an assistant " +
    "answers from memory or from what it finds on the web.",
  // `a`: the code on GitHub.
  whatName:
    "Programs like this are called <strong>MCP servers</strong>. You may see that name during the " +
    "setup, and need to know no more about it. The <a>code is open</a>.",
  // `a`: the methodology.
  noAi:
    "This site itself uses no AI. Its numbers are worked out from published climate records, as " +
    "<a>the methodology</a> explains.",
  where:
    "It works in apps that run MCP servers on your own computer, such as Claude Desktop and " +
    "Claude Code. It does not work yet on claude.ai or ChatGPT in a browser, or in phone apps.",

  setupTitle: "Set it up",
  desktopDownload: "<a>Download the install file</a> (version {version}).",
  desktopOpen: "Open the file with Claude Desktop and choose <strong>Install</strong>.",
  desktopAsk:
    "Start a new chat and ask a question, such as those below. Claude may first ask you to allow " +
    "the tool.",
  // `a`: how to install uv.
  desktopHelp:
    "If it does not start, install <a>uv</a>, the free tool that runs it, and restart Claude " +
    "Desktop. We have tried this on Windows, but not yet on a Mac.",
  terminal: "Install <a>uv</a>, the free tool that runs it. Then run this in a terminal:",
  codexUntried: "We have tried this command, but not yet a question in Codex.",
  otherTitle: "Other apps",
  other:
    "Any app that runs local MCP servers can use it. Install <a>uv</a>, then give the app this " +
    "command:",
  // What a screen reader calls a command, by the app it is for.
  command: "Command: {app}",
  copy: "Copy",
  copied: "Copied",

  askTitle: "What you can ask",
  askIntro:
    "Three examples, answered here from the published data. Your assistant will put it in its own " +
    "words.",
  askTrend: "How fast is {place} warming?",
  askWorld: "Is {place} warming faster than the world as a whole?",
  askWarmest: "Which was the warmest year in {place}?",
  // `years`: one year, or several that tie; `count`: how many.
  warmest:
    "Of the years {first}–{last}, the warmest {count, plural, one {was} other {were}} {years}, " +
    "with a mean temperature of {value}.",
  askSource: "Data version {version}. Source: {source}.",
  askSourceWorld: "Source of the comparison with the world: {source}.",
  askPage: "<a>Check these on the page of {place}</a>.",
  askMore:
    "You can also ask about rainfall, CO2 and the site's other measurements, compare countries, " +
    "or list those that have warmed fastest.",
  askProjections:
    "It can give what climate models show for a country's temperature this century, under several " +
    "paths of emissions. Those are not forecasts.",
  askNot:
    "It has one value per year: no weather forecasts, no daily or monthly values, and nothing " +
    "about single towns.",

  knowTitle: "Good to know",
  // `a`: the list of countries.
  knowMistakes:
    "<strong>Assistants make mistakes.</strong> One can misread a number, or add something that is " +
    "not in the data. Check what matters to you on the <a>country pages</a>.",
  // `a`: the licences on the Data page.
  knowTerms:
    "<strong>Some of the data is not for commercial use.</strong> The program tells your assistant " +
    "when that is so. The terms are on the <a>Data page</a>.",
  knowPrivacy:
    "<strong>It runs on your computer and sends us no usage data.</strong> Once it is set up, " +
    "it only downloads data files from this site. As with any visit, our host, Cloudflare, sees your network address and " +
    "the files you fetch, and so which country they are about.",
  knowProvider:
    "<strong>Your questions go to your assistant's provider,</strong> under its own terms, as in " +
    "any other chat.",
  // `a`: the issues on GitHub.
  knowHelp: "<strong>Something does not work?</strong> <a>Tell us on GitHub</a>.",
} as const;
