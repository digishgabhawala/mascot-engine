# Assets: the rare things

What [ASSETS.md](ASSETS.md) leaves out. Most assets need none of it.

## The contract

`asset.schema.json` is the form of an asset file as a JSON schema (draft 7), with an explanation of every word. Begin a file in `assets` with `"$schema": "../asset.schema.json"`, and an editor suggests words and marks mistakes. It is made from the rules in `src/assets/recipe.ts` and the words in `src/assets/schema.ts`. After a change to either: `npm run asset -- schema -o asset.schema.json`. It knows the form only; `check` also finds names that stand for nothing and parts that float.

## Formulas

Also `and or not == !=`, `sin cos sqrt pow abs sign round floor min max`, `soft` (0 to 1, slow at both ends), `chance` (a number from 0 to 1 that looks random, the same for the same input), and for colours `light(oak)`, `dark(oak)`, `mix(#a, #b, 0.5)`.

- `t` runs from 0 to 1 along a tube's `radius` and a band's `width`.
- `around`, the degrees from the front, stands in the profile of a `lathe`: `"0.1 - 0.02 * abs(sin(around * 4))"` makes crowns, scalloped edges and pleats.
- Inside a run of points, `point` says what to make of each: it knows `x`, `y`, `i`, `t` and the names of its `repeat`: `{ "repeat": { "i": 14, "u": ["i / 13"] }, "point": ["0.1 * u", "0.2 * u * u"] }`. `if` leaves points out. `edge` takes the points round a shape.
- A default may be a formula too; it holds for as long as nobody sets the option.

## Parts

- `band`: `path`, `out`, `width`; a strip of colour on a curved surface. Its `out` may use `x y i t`, and so may that of a `pen` with `"plain": true`. Any other pen line has one `out`: for a line round a corner write several, or lay it `on` the part.
- `"sign": true` on a group: marks for sound, light or speed, which may hang in the air beside the thing.
- `behaviour`: `do`, `with`; what shapes cannot say, such as `steam`, `water`, `cable` or `drawing`. See `src/assets/behaviours`.
- `pen`: `taper` [start, end], `dash` [long, gap], `layer`, `color`. `box`: `lines` (pen lines on its edges), `bend`. `plate`: `bend`.
- `print`: give `layer` 1 to 9 to what lies over something else, and lift the print 0.0006 off its surface. Each shape may have `repeat`, `if`, `round`, `tilt`; `line` has a `width`.
- `wrap`: what is `on` a part is bent round a thing of this radius.
- `sickle`: a mark along a circle of this radius, with `from`, `to` in degrees and `width`. `peak` says where a mark is widest, `middle` moves any shape.
- `"edge"` of a part's look is the line towards other looks, `"fold"` the one where the same look passes in front of itself.

## Free models

A thing with many small shapes, such as a pizza, is quicker to import than to write. Take a `.glb` file whose licence allows it, such as the sets by Kenney (CC0):

```sh
npm run asset -- import burger.glb --id burger --height 0.16 --source "Food Kit by Kenney, CC0, https://kenney.nl/assets/food-kit"
```

This writes the shape, `assets/meshes/burger.json`, and a first recipe, `assets/burger.json`: size, ground, shadow, and one look for each colour, a tone where one is close. What is left for you: `when`, `words`, `stands`, `grip` and `ways`. Then `check` and `show`.

- The part is `{ "kind": "mesh", "mesh": "burger" }`. It has no `look` of its own: the file names one for each colour, and they stand in `looks` as always. Others may lie `on` it.
- `smooth`: faces that meet at less than so many degrees are one round surface, 40 if nothing is said. Corners on what should be round: 50 to 70. Soft edges on what should be folded: 20.
- Crumbs that drown in their lines get the `region` of what they lie on.
- The card needs a `source` with `name`, `licence` and `address`.
- At most 20,000 faces and 24 colours. A few hundred faces look best.

## Sketches

A small text model cannot work out places, but it can say what sits on what. `asset sketch` does the rest: places, roundings, lines, a light patch, grip, ground, size and the ways that pass the check.

```sh
npm run asset -- sketch --guide            # what the model must know: under 600 words, with two examples
npm run asset -- sketch --schema           # the form of its answer, as a JSON schema
npm run asset -- sketch lamp.sketch.json   # writes out/lamp.json, or says in the words of the sketch what to correct
```

The result is a recipe like any other: look at it with `asset show`, improve it, and put it into `assets`. Some things are done as they are meant, not as they are written: a flat thing as wide as the bottle it is on becomes a label round it, a hoop round something round lies flat, a second ribbon at the same place crosses the first, and a plate on something much wider lies there. `tests/sketches` holds eight answers of a 27B model.

## Looks

- `region`: looks of one region join without a line. `apart`: copies of a repeated part get a line between them, one for each value, as in `"apart": "i"`.
- `layer` lifts a whole look over what it lies on, `opacity` makes a part clear but takes its outline, `casts` lets a part shade others nearby.
- Glass with something inside, such as a bulb: a `lathe` whose `profile` runs from top to bottom, in a look with `"layer": 1`. Only its far side is drawn, so the outline stays and what is inside is seen from everywhere. `lightBulb` shows how, also for the light on the glass (a `band`).

## Cards

- A thing with `"air"` in `stands` may float, as a sign over his head does.
- A small copy may stand on his open palm: pose `holdUp`, a `grip` at the foot of the thing, `scale` in the way. `rocket` does it.
- `as` says which options a thing needs in one of its places, where the defaults will not do: `"as": { "wall": { "stand": false } }`. [Plans](PLANS.md) put it there with them.
- A thing that hangs on a wall starts well above y = 0, so that a scene need not lift it. One whose top is y = 0 is a floor.
- `tops`, `grip` and `contacts` may be lists with `if`, of which the first that applies counts.
- A way may also have `scale`. What stands on the thing, such as scales on a counter, goes into `with` and says `"on": "counter"`.
- A way says nothing about mood, colours, place or movement: those belong to the scene. It names at most 6 poses and 6 angles, and a pose that needs another hand or `reach` is a way of its own.

## Why it is like this

Shapes are data, so people and small models can write them, and mistakes give messages. A small parser reads formulas, they are never run as code; counts and sizes have limits (6 metres, 8 groups in each other, 40 values of options, 230,000 triangles), and `check` says when something is too much. What bends, flows or draws itself stays code, as behaviours: as parts it would make the format large. Moving options may stand in few places, so every moment can be drawn by itself. Ways use the words of a scene file, so there is nothing new to learn, and the scene check can judge them.
