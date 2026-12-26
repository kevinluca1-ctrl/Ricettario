# Feedback is read by the person before it becomes public

Status: Accepted. Date: 2026-12-26.

## Context

Family and friends find what is wrong or missing while they cook. Writing an issue on GitHub is not something they do.
The issues are in the public repository, so everything in them can be read by everybody.

## Decision

- Accounts with the plan `family` (ADR-0033) have "Feedback" in the settings and behind the question mark of every page.
- They say it in their own words. The AI makes a title and a short text in English and in their language, without names,
  addresses or anything private, and looks for an open issue that says the same.
- They read exactly what will be public, and send it or change it. Nothing is published without that tap.
- The Edge Function takes out email addresses, phone numbers, links, mentions and formatting once more, whatever the AI
  and the app left in. Then it makes an issue with the label `feedback`, or a comment on the one that says the same.
- The key for GitHub is a secret of the function. It may write issues in this one repository and nothing else.
- The phone keeps what was said from the first word on (table `feedback`, not in a backup). Confirmed feedback waits for a
  connection and goes out by itself. An id made by the phone stands hidden in the issue, so a second try is recognized.
- Once a day the app asks GitHub without an account what became of it, and says in which version it is done: the first
  release after the issue was closed.

## Consequences

- The issues are made by the owner's key and carry the owner's name, not that of the person. Who said it is written nowhere.
- Without the original words some detail can get lost. The person sees that and can change it.
- There is a daily limit even for the family, about 20, because the place is public.
- Screenshots are not possible. They would show more than somebody checks at a glance.

## Alternatives

- **A private repository only for feedback:** nobody else could read along, but there would be two lists to work on.
- **A table in Supabase:** easy, but then somebody has to carry everything over to the issues by hand.
- **Send at once, without reading:** one step less, but the AI could leave in something private or get it wrong.
