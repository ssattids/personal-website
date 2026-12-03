# Axis names

Name each axis at its far end, the way a maths textbook does. Model: `OneBend` in `src/notes/activation-functions.tsx`.

- **Across axis:** its name sits just under its right end, flush right with that end.
- **Up axis:** its name sits just left of its top end, flush right against the axis, its top level with that end.
- **The axes are the lines through 0**, wherever they cross. When 0 is off the plot, the axis is the plot's edge.
- **Run each axis a little past the plot** to hold its name (named constants such as `BD_X_PAST` and `BD_Y_PAST`). Out there, the plotted lines, shading and moving labels, such as a bend's name, never reach the name, whatever the reader drags.
- **Set names in muted `TICK` text.** Where one axis carries more than one line, name each line's symbol in its line's colour: `z and a`.

Done when every axis is named at its end and no step or control position puts anything over a name.
