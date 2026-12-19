# Email templates

Paste into Supabase, Authentication, Emails, Templates:

| Template       | File                  | Subject                            |
| -------------- | --------------------- | ---------------------------------- |
| Magic Link     | `magic-link.html`     | `Your Ricettario sign-in code`     |
| Confirm signup | `confirm-signup.html` | `Welcome to Ricettario: your code` |

Both show only the one-time code (`{{ .Token }}`). The app takes the code under Settings, Account.
There is no link button on purpose: the phone's browser does not hand `ricettario://auth/callback`
over to the app (empty page). Reliable links need https App Links and a new build. Colors match the app (terracotta, olive).
The mail is in English with short German and Italian lines, because a mail cannot know the
reader's language. Copy a file to the clipboard with `pbcopy < docs/email-templates/magic-link.html`.
