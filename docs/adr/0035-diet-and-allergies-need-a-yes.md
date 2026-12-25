# Diet and allergies go to the AI only after a yes

Status: Accepted. Date: 2026-12-25.

## Context

Ideas and full drafts are only useful if they fit the person, so the app sent the diets and allergens from Settings
along. It did this without asking, and the form ("Fill in with AI") did not even mention it. Allergies can count as
health data (Art. 9 GDPR), which usually needs explicit consent before anything is sent.

## Decision

- Before diet and allergies go to the AI for the first time, the app asks. The question shows what would be sent, to
  whom, that a no is fine, and where to change the answer. Both answers are equally easy to give.
- After a no the AI works all the same, only without this information. Closing the question starts nothing and decides
  nothing.
- `useDietConsent` is the only way for these words to a request: ideas, full drafts and the gaps of a form use it.
- The answer can be changed in Settings, Account and AI. A draft can also leave the diet out once.
- The answer stays on this phone. It does not travel in a backup, so another phone asks again.
- Our own checks do not depend on the answer. The recipe list, Discover and the check of a draft against the profile run
  on the phone.

## Consequences

- After a no the ideas may contain something the person avoids. The card with the ideas says so.
- There is no record of the answer on the server. What shows that people agreed is the code: without a yes the request
  carries empty lists.
- Existing users are asked too, at the next idea or draft.
- The function on the server is unchanged; the two lists were always allowed to be empty.

## Alternatives

- **A line in the privacy text only:** nobody has to have read it, so it is no consent.
- **Asking when the allergies are entered:** most of what they are used for never leaves the phone.
- **Never sending them:** simple, but then somebody with a nut allergy gets ideas with nuts.
- **Asking every time:** soon nobody reads it, and a draft has a switch for it already.
