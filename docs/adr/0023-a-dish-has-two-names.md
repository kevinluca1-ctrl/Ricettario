# 23. A dish shows two names, and the user picks the large one

Date: 2026-12-22

## Context

A recipe has the title its owner wrote, and often a name in another language: the name at home, a
translation, or the name in the built-in dish list. Only one was shown, and not all were searchable.

## Decision

- Both names stand on every card, list and page: the preferred one large, the other above it in small
  capitals. The setting `titleFirst` picks which. If both are the same word, there is one.
- Order of sources for the name in the app's language: a translation the user saved, the dish list,
  a name the AI gave. For the name at home: the user's own entry, the dish list, the title.
- A short name such as "Carbonara" finds its dish in the list, but the list never replaces it: what
  the user called their recipe stays.
- Where no source knows a name and the user is signed in, the AI is asked for the title only. The
  answer lands in `recipes.title_names`, is dropped when the title changes, and never touches the
  title itself.
- The search finds every name, whatever the setting.

## Consequences

- An AI name is shown without being confirmed first. It is a second label, not recipe data, and a
  saved translation always wins. This is a narrow exception to "AI results are confirmed".
- A recipe nobody can name in another language has one name until the user is online and signed in.
