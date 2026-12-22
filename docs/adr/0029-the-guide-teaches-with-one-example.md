# 29. The guide teaches with one example, and the AI keeps quiet

Date: 2026-12-22

## Context

The guide (ADR-0025) named the next button but left open what to type. For someone who was signed in, AI
offers appeared between the steps. Its frames had one fixed corner and did not fit what they framed.

## Decision

- Chapters go through one simple example, field by field: scrambled eggs, milk, bread.
- Chapters are either about the basics or about the AI. During the basics the AI offers are hidden
  (`useAiPaused`), also for someone signed in. They are back as soon as the chapter ends.
- The chapters about the AI (write a recipe, read a text, fill in details) begin with signing in.
- Typed text counts after a short pause, so the next hint does not come after two letters.
- Optional steps can be skipped. In a window the hint stands in the window, with the same text.
- A frame takes the shape of what it frames (`GuideTarget.tsx`), with the same space all around, and
  scrolls into view by itself.
- The names of buttons in the texts are taken from the buttons (`$t(recipes:form.keep)`).

## Consequences

- A new AI offer has to ask `useAiPaused`, otherwise it shows up in the chapters about the basics.
- A chapter about the AI uses a little of the daily limit.
