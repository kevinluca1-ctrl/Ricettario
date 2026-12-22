# Step images are described scenes, checked for writing

Status: Accepted. Date: 2026-12-22. Replaces the prompt, model and look of 0011; its rules on
drafts, labels, storage and covers stay.

## Context

Images from the phone were full of garbled letters and numbers. The prompt itself contained
the step text ("Step: ... 200 g ... 10 minutes") and the words "no text, no letters, no
numbers". Diffusion models have no negation: a word in the prompt is painted, whatever stands
before it. The owner wants images strictly without letters and numbers, and the bright food
photo look of one image that came out well.

## Decision

Three stages, all inside the Edge Function (`ai/illustrate.ts`):

1. A text model turns the step into a short visual scene. A pure function refuses a scene
   with digits or words for writing (label, sign, recipe, clock, packaging and so on).
2. FLUX.2 klein 4B on Cloudflare makes the image from that scene and a fixed photo style.
   The step text never reaches the image model.
3. A vision model looks at the result and says whether there is any writing. If so, the image
   is thrown away and made again, up to three attempts. If all have writing, the user gets a
   message and no image.

The label is now "AI image, not a real photo", because the images no longer look drawn.

## Consequences

- The rule is enforced by checks, not by asking the model. The vision check can still miss a
  tiny mark, so the image stays a draft the user confirms.
- One image costs about 100 to 185 Neurons with its checks (estimated from Cloudflare's price
  list, to be measured). The day cap is 40 images.
- Photo-like images make the label more important. It is shown wherever 0011 asks for it.
