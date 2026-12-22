# 26. Step photos are read from the page, and joined photos are cut apart

Date: 2026-12-22

## Context

A tiramisu from GialloZafferano arrived without its step photos. The machine-readable recipe of that
site lists only texts; the photos stand in the page alone. Three photos of a step are often one image
of 660 x 170 pixels, which is tiny on an upright phone.

## Decision

- The step texts are looked up in the page. The smallest block that holds one step and little other
  text is that step's block, and its images are the step's photos. No rule names a site.
- When unsure, no photo: short steps, icons, images shared by steps and blocks of several steps are
  left out.
- An image whose file name says that it joins photos (`_strip_4-6`) is saved as single photos. Any
  other wide image stays whole: shape alone does not tell a row of photos from a wide table.
- Taking the photos stays the user's choice on each import, off at first, with the site as credit.
- A photo finds its step by the text the form first showed, so translating keeps it. An edited step is
  found by its place while no step was added or removed.

## Consequences

- At most 60 photos per recipe and 6 images per step. They load after the recipe is saved; the user can
  skip the rest.
- If GialloZafferano changes its file names, the images are kept whole and still shown in full.
- Pages without a machine-readable recipe (read by the AI) get no step photos yet.
