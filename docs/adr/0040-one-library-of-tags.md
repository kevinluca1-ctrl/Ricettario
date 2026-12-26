# One library of tags in eight groups

Status: Accepted. Date: 2026-12-26.

## Context

Recipes had tags (75, in five groups) and themes (40, in five types), each with a picker of its own
in the form. Several said the same: "Quick" and "Under 30 minutes", Lent as a season and as a way
of cooking, "Classic" and "Traditional". Whoever filed a recipe under Christmas had to know that
this is a theme, while "Festive" is a tag.

## Decision

- One library, "Tags", with 102 entries in eight groups: everyday and effort, occasion, feasts of
  the year, season, cooking method, character, main ingredient, history and tradition.
- Every theme is a tag with the same slug (`christmas` is `tag.christmas`). Thirteen entries became
  part of another one; `src/db/seed/oldTags.ts` lists them with their old names.
- The names of before are still understood: typed in the picker, in the search, and written by a
  website or the AI.
- The phone converts recipes by itself (`convertTags`, called by `convertOwnRows`): after an update,
  after an older backup was restored, and for a recipe that comes back from the recycle bin.
- The tables `themes` and `recipe_themes` stay. The links move out of `recipe_themes` into the tags
  of the recipe, so that a tag taken off later does not come back with the next update.
- A tag somebody made stays theirs. Only one that is called exactly like a library tag is replaced
  by it.
- The online function still accepts and may still answer with `themes`; the app reads them as tags.

## Consequences

- One field in the form, one filter in the list, one place to look.
- Dishes of the library keep their feasts in the column `theme_ids`; the app reads them as tags.
- Undoing a merge would need a decision per recipe: the merged tag no longer says which of the two
  it was.

## Alternatives

- **Moving the themes in without merging:** the doubles would have stayed, now next to each other.
- **Letting the AI choose the tags alone:** it already suggests some, but people look for their own words in a list.
