# Step illustrations are labelled drawings from the same function

Status: Accepted; prompt, model, look and label replaced by ADR-0017. Date: 2026-12-21.

## Context

The owner wants an image for each step. D14 (2026-12-07) already allows AI step
illustrations if they are labelled as drawn and never shown as real photos, and the data
model has `ai_illustration` as a photo source. No open source has real photos for steps of
arbitrary dishes (PLAN 6.10).

## Decision

A new mode `illustrate` takes the dish title and one step's text and returns one image
from FLUX.1 schnell on the free provider (ADR-0010). The prompt is built by the app and the
function from fixed parts: a style line (simple flat illustration, no text, no letters, no
numbers, no faces), the dish title and the step text. Nothing else about the user is sent.

In the app: a button per step and "Illustrate all steps". Before running, the screen shows
how many images will be made and that they use the daily allowance. Each image is a draft:
shown full size, kept or discarded per step; nothing is stored without the tap. A kept image
is saved as a step photo with source `ai_illustration`, the model name as credit, and the
label "Drawn by AI" everywhere it is shown, including PDF, DOCX and WhatsApp exports. It is
never used as the recipe's cover automatically.

## Consequences

- Images carry no numbers or text by design, so they can never contradict a Final number.
- Quality will be uneven (hands, objects, no consistency between steps); the user can
  discard any image and keep the step as text only.
- A cost of about 43 Neurons per 512x512 image at 4 steps, so roughly 200 images a day if
  nothing else is used (arithmetic from Cloudflare's price table, to be measured).
- A cap per day in our usage table keeps text modes working (ADR-0010).
- Photo storage reuses the existing step photo path and `deletePhotoFiles` clean-up.
