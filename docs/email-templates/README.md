# Email templates

Paste into Supabase, Authentication, Emails, Templates:

| Template       | File                  | Subject                            |
| -------------- | --------------------- | ---------------------------------- |
| Magic Link     | `magic-link.html`     | `Your Ricettario sign-in code`     |
| Confirm signup | `confirm-signup.html` | `Welcome to Ricettario: your code` |

Both show the one-time code (`{{ .Token }}`) and a button with the link (`{{ .ConfirmationURL }}`).
The app takes the code under Settings, Account. Colors match the app (terracotta, olive).
The mail is in English with short German and Italian lines, because a mail cannot know the
reader's language. Copy a file to the clipboard with `pbcopy < docs/email-templates/magic-link.html`.
