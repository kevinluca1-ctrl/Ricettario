# Several recipes are collected first and checked one by one

Status: Accepted. Date: 2026-12-26.

## Context

A box of recipe cards takes long when every card is photographed, read, checked and saved before the next one. The AI
needs up to a minute per recipe, and somebody has to stand by.

## Decision

- "Several recipes at once" collects up to ten: photographs of the pages, or links pasted one below the other. The user
  says where a recipe ends ("Next recipe").
- Each recipe is a draft of its own (ADR-0037) with a place among the others (`batch_position`, `batch_state` in
  `recipe_drafts`). Nothing new has to be kept, cleaned up or converted.
- One reader at the root of the app (`BatchWatcher`, `BatchReader`) reads them one after the other, wherever the user is.
  What is being read is not written down: after a restart it simply waits again.
- A recipe that cannot be read says why and offers another try. The others go on.
- Without a connection, with a busy AI or an allowance that is used up, the recipes wait, and it goes on by itself.
- Every recipe is looked at in the normal form. "Save and next" leads to the next one.

## Consequences

- There is one collection at a time. More can be added as long as there are fewer than ten.
- Reading costs exactly as much as single imports. An account with a limit reads about eight recipes with photos an hour.
- A closed app reads nothing. Reading in the background would need a service of the system, which phones like to stop.

## Alternatives

- **The AI sorts a pile of photos:** with handwriting it sometimes glues two recipes together, and that is hard to notice.
- **"Save all":** reading mistakes would slip into the collection unseen.
- **Reading several at once:** faster, but it runs into the limits of the AI, and an error would hit all of them.
