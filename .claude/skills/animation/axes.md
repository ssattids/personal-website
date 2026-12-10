# Axes

Draw both axes, and name each at its far end, the way a maths textbook does. Model: `OneBend` in `front-end/src/notes/activation-functions.tsx`.

## Drawing them

- **Draw both axes as lines:** the up axis as well as the across one, even where tick numbers already run beside it.
- **The axes are the lines through 0**, wherever they cross. When 0 is off the plot, the axis is the plot's edge.
- **Give both axes the same stroke**, stronger than the gridlines: `stroke-foreground/25` for the axes and `stroke-foreground/5` for gridlines.

## Naming them

- **Across axis:** its name sits just under its right end, flush right with that end.
- **Up axis:** its name sits just left of its top end, flush right against the axis, its top level with that end.
- **Run each axis a little past the plot** to hold its name (named constants such as `BD_X_PAST` and `BD_Y_PAST`). Out there, the plotted lines, shading and moving labels, such as a bend's name, never reach the name, whatever the reader drags.
- **Set names in muted `TICK` text.** Where one axis carries more than one line, name each line's symbol in its line's colour: `z and a`.

Done when both axes show as lines in the same stroke, each is named at its end, and no step or control position puts anything over an axis or a name.
