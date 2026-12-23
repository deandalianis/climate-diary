# Contact form

Design for CLIMATEDIARY-73: a contact form that reaches the project's mailbox, so privacy
requests no longer need a public GitHub issue. Dean chose on 2026-12-23: Web3Forms, spam
protection without a captcha, a new mailbox that the site does not show, and Web3Forms'
default retention. Until the new mailbox exists, the key is for a Gmail mailbox Dean already
has. Facts about Web3Forms were read from its documentation [W1] on that day.

## Build setting

| Setting | Effect when set | When unset |
|---|---|---|
| `PUBLIC_WEB3FORMS_ACCESS_KEY` | `/contact/` and `/contact/sent/`, links to the form in the footer, the map's "i" and the privacy page, the form service in the CSP | No contact page and no link to one, privacy requests go to GitHub issues, the CSP allows no other site's forms |

It is read like the [analytics settings](analytics.md) ("Build settings"): no default, and
in the deploy a GitHub repository variable given to the build step **only for pushes to
`main`**. Web3Forms says the key is public [W1]: it is written into the page. It names the
mailbox without showing it.

## The form

```mermaid
sequenceDiagram
  Browser->>Web3Forms: POST email address and message
  Web3Forms->>Mailbox: email, reply goes to the sender
  Web3Forms-->>Browser: redirect to /contact/sent/
```

- A plain HTML form posted to `https://api.web3forms.com/submit`. It needs no script, so it
  works without JavaScript and the page loads nothing from the service.
- It asks for an email address, to answer, and a message. No name, no subject.
- Web3Forms redirects back only to the same site on its free plan, so the `redirect` field
  is built from the site's address (`SITE_URL`, [page metadata](seo.md)).

## Spam

- A hidden checkbox, `botcheck`: a sender that fills in every field ticks it, and
  Web3Forms drops the message. Web3Forms calls this field deprecated and recommends a
  captcha [W1].
- Web3Forms filters every submission for spam itself.
- If spam still arrives, the next step is hCaptcha, which adds its script to the contact
  page, its origins to the CSP and a paragraph to the privacy page.

Anyone who reads the key from the page can send to the mailbox through Web3Forms; limiting
it to this site's address is a paid feature [W1].

## Content-Security-Policy

With the form on, `form-action` is `'self' https://api.web3forms.com`. Nothing else
changes.

## Privacy page

In builds with the form it names the contact page for requests and says what is sent, that
Web3Forms (Web3Creative, India; servers in the United States and elsewhere) passes it to
the mailbox at Gmail, where the transfer clauses are [W2], and how long it is kept:

- at Web3Forms, three years (1,095 days), 30 days for what it marks as spam: its defaults
  [W1]. Changing the form's retention there means changing the page;
- in the mailbox, at most 12 months after the last message of the exchange, answered or
  not. Dean keeps to this by hand.

A fork that switches the form on must first make the privacy page its own.

## Switching it on

Steps only the owner can do:

1. Create the project's mailbox (Gmail).
2. At <https://web3forms.com/#start>, ask for an access key for that address; it arrives by
   email. Leave the form's retention and spam settings at their defaults.
3. Set the repository variable `PUBLIC_WEB3FORMS_ACCESS_KEY` (GitHub, Settings > Secrets
   and variables > Actions > Variables) and rebuild `main`.
4. Send a message through the live form and check that it arrives.

## Tests

- `web/tests/security-headers.test.ts`: the CSP with and without the form.
- `web/tests/build.test.ts`: a build without the key has no contact page, link or form
  origin; a build with it has them, and the form's fields.
- `web/tests/e2e/accessibility.spec.ts`: the contact page, built with a made-up key.

A delivery cannot be tested without the real key; it is checked by hand on the live site.

## Sources

- [W1] <https://docs.web3forms.com/getting-started/faq.md> and the pages on installation,
  spam protection, redirection and domain restriction beside it
- [W2] <https://web3forms.com/dpa> (linked from [W1]; it refuses automated readers, so its
  text has not been checked)
