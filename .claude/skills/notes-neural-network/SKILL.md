---
name: notes-neural-network
description: Draw matrices and colour layers in a note's neural-network figures. Use when a note's figure shows a matrix, or a layer's inputs, weights or outputs.
---

## Matrices

Draw each element of a matrix as its own square, the way the attention note does: a small rounded cell filled in the matrix's colour, shaded by the size of its value. Model: `Projection` in `front-end/src/notes/attention.tsx`.

## Colours

Take the colours from the constants at the top of `front-end/src/notes/attention.tsx`. Where they differ from the animation skill's colours, these win.

- **Inputs:** x, or any other input into a layer, is always green (`EMBED`).
- **Weights:** preferably purple, orange or blue, the query, key and value colours (`QUERY`, `KEY`, `VALUE`).
- **Outputs:** a layer's output is always pink (`SCORE`).
