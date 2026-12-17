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

## Lines in the 3D application

Use the colour constants in `front-end/src/notes/bert-3d-model.ts`. Colour each line by its role in the computation, independently of the plane it touches.

- Draw input lines in green (`EMBED`) into each operation, including the three embeddings → ⊕ and e_sum → LayerNorm.
- Draw the output line from every operation to its result values in pink (`SCORE`), including ⊕ → e_sum and LayerNorm → H_0.
- When those values feed another operation, start a new green line at the result plane. Keep the incoming line pink.
