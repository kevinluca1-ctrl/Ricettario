# Security

## Reporting a hole

Please do not open a public issue for it. Use
[Report a vulnerability](https://github.com/kevinluca1-ctrl/Ricettario/security/advisories/new) instead: only
the owner of the project can read it. Say what you did, what happened and with which version of the app
(Settings, About the app). An answer can take a few days, because this is a project for spare time.

## Which versions

Only the newest version gets fixes. The app looks for it once a day.

## What to know

- Recipes, stock and photos stay on the phone. There is no copy on a server.
- The address of the server and its publishable key are in this repository on purpose. They open nothing: who may
  read or write is decided on the server (docs/SUPABASE.md).
- Install the app only from the releases of this project. Each one has a `.sha256` file to compare with.
