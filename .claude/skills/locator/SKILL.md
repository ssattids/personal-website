---
name: locator
description: Wrap a note's pieces in Locators so each one can be pointed at by id. Use when adding or changing anything in a note: a section, title, paragraph, bullet, figure or accordion.
---

`Locator` from `@/components/locator` names what it wraps. In dev mode (`VITE_DEV_MODE=1`) hovering it shows its id, and clicking copies it in quotes, led by the page's path, so the user can point Claude Code at one exact piece of a note: `"url: /notes/network-normalization/ › network-normalization › depth-figures › too-big-with step 3/7"`. Outside dev mode it renders only its children.

## The rule

Every piece of a note the reader can see gets its own Locator, so every id points at exactly one thing:

- **each title**: every `H2` and `H3`, named after the block it heads plus `-title`: `<Locator name="healthy-gradients-title"><H3>…</H3></Locator>`.
- **each paragraph**: its own Locator, named for what it says.
- **each bullet list**: one Locator around the `Bullets`. Each bullet and sub-bullet already gets its own (`bullet 2 › sub-bullet 1`) from `Bullets` and `SubBullets` in `@/notes/parts`.
- **each animation or figure**: its own Locator, named after the component in kebab case: `<Locator name="loss-valleys"><LossValleys /></Locator>`. A component that draws several animations, like `DepthFigures` drawing two figures, wraps each one in its own Locator inside the component, so each animation's id carries its own step.
- **each accordion**: one Locator around it; a figure or "Learn more" inside gets its own too.

Done when hovering any title, paragraph, bullet or animation on the note shows an id that names only that piece.

## Where a new section goes

The FAQ is always a note's last section. A new section goes just above the FAQ, even when it's asked for "at the end" of the note.

## Names

- Kebab case, short, unique among the Locators that share a parent. Ids lead with the Locators around them, so a name only has to be unique where it sits.
- The note page wraps the whole body in `<Locator name={slug}>`, so a note's ids start with its URL slug.

## Gotcha

In dev mode a Locator is a `div`, so a CSS selector for a direct child (`[&>h2]`) stops matching what it wraps. Select descendants (`[&_h2]`) instead, as `Section` does for its `§ 01` counter.
