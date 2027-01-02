# How to write an asset

One JSON file, `assets/<id>.json`, describes one thing. Copy an example, change it:

```sh
npm run asset -- check assets/bell.json   # lists every mistake with its place and a fix
npm run asset -- show assets/bell.json    # three sides, small, and with Dev; --ways shows all ways
```

Fix the worst thing, look again, three times. [Every word](../asset.schema.json). Rare things, imports: [ASSETS-MORE.md](ASSETS-MORE.md).

## Example 1: turned parts, and one that moves

```json
{
  "card": {
    "what": "Hand bell.", "when": "a call for attention", "words": ["ring", "alarm"],
    "size": [0.15, 0.19, 0.15], "front": "any side", "stands": ["hand"],
    "grip": { "in": "bell", "at": [0, 0.14, 0], "thumb": "up", "fingers": "front" },
    "contacts": { "top": { "in": "bell", "at": [0, 0.186, 0], "faces": "up" } },
    "ways": [
      { "name": "rung", "pose": "holdMug", "hand": "R", "camera": { "angle": [-12, 20], "framing": "waist", "shift": [0.13, 0] } }
    ]
  },
  "options": {
    "color": { "type": "choice", "of": ["yellow", "steel"], "default": "yellow" },
    "swing": { "type": "number", "min": -1, "max": 1, "default": 0, "moving": true }
  },
  "lines": { "outline": 0.011, "edge": 0.0055, "fold": 0.0055 },
  "looks": { "metal": { "tone": "color" }, "wood": { "tone": "walnut" } },
  "parts": [
    { "kind": "group", "name": "bell", "turn": [0, 0, "swing * 23"], "parts": [
      { "kind": "lathe", "name": "cup", "look": "metal", "profile": [[0, 0], { "flow": [[0.075, 0], [0.062, 0.02], [0.045, 0.07], [0.012, 0.10]], "steps": 24 }, [0, 0.10]] },
      { "kind": "patch", "look": "metal", "on": "cup", "lit": 0.6, "shape": { "brush": [[-0.022, 0.076], [-0.032, 0.052], [-0.037, 0.028]], "width": 0.012 } },
      { "kind": "lathe", "look": "wood", "profile": [{ "flow": [[0, 0.09], [0.013, 0.095], [0.020, 0.16], [0.014, 0.182], [0, 0.186]], "steps": 24 }] }
    ] },
    { "kind": "shadow", "shape": { "ellipse": [0.08, 0.07] } }
  ]
}
```

## Example 2: boxes, copies, a hinge

```json
{
  "card": {
    "what": "Toolbox with a lid that opens.", "when": "repairs, being prepared", "words": ["tools", "fix"],
    "size": [0.44, 0.29, 0.21], "front": "the two latches", "stands": ["table", "floor"],
    "contacts": { "front": { "at": [0, 0.1, 0.1], "faces": "front", "area": [0.1, 0.03] } },
    "ways": [{ "name": "open on a table", "options": { "open": 1 } }]
  },
  "options": {
    "width": { "type": "number", "min": 0.3, "max": 0.6, "default": 0.44 },
    "color": { "type": "choice", "of": ["red", "blue"], "default": "red" },
    "open": { "type": "number", "min": 0, "max": 1, "default": 0, "moving": true }
  },
  "values": { "post": "width * 0.2", "left": "0.03 - width / 2" },
  "lines": { "outline": 0.0115, "edge": 0.0058, "fold": 0.0058 },
  "looks": { "body": { "tone": "color" }, "lid": { "tone": "color" }, "metal": { "tone": "steel" }, "grip": { "tone": "dark" } },
  "parts": [
    { "kind": "box", "look": "body", "size": ["width", 0.16, 0.2], "round": 0.012, "at": [0, 0.08, 0] },
    { "kind": "patch", "look": "body", "lit": 0.35, "shape": { "brush": [["left", 0.05], ["left", 0.14]], "width": 0.01 }, "at": [0, 0, 0.1004] },
    { "kind": "group", "name": "lid", "note": "turns at its back edge", "at": [0, 0.16, -0.09], "turn": ["open * -100", 0, 0], "parts": [
      { "kind": "box", "look": "lid", "size": ["width", 0.05, 0.2], "round": 0.012, "at": [0, 0.025, 0.09] },
      { "kind": "tube", "look": "grip", "radius": 0.014, "path": [["-post", 0.04, 0.09], ["-post * 0.9", 0.095, 0.09], ["post * 0.9", 0.095, 0.09], ["post", 0.04, 0.09]] },
      { "kind": "box", "look": "metal", "note": "latches", "repeat": { "side": [-1, 1] }, "size": [0.04, 0.05, 0.014], "round": 0.004, "at": ["side * width * 0.3", 0, 0.195] }
    ] },
    { "kind": "pen", "look": "body", "points": [["left", 0.03, 0.1], ["-left", 0.03, 0.1]], "out": [0, 0, 1], "width": 0.004 },
    { "kind": "shadow", "shape": { "rect": ["width + 0.04", 0.24], "round": 0.03 } }
  ]
}
```

## Rules

- Metres and degrees. x runs to the right, y up, z towards the viewer. The ground is y = 0, the middle x = z = 0. Dev is 1.75 tall, his fist 0.12 wide; draw things for the hand 1.5 times their real size.
- Any number may be a formula: `"width / 2 - 0.1"`, `"open > 0.5 ? 1 : 0"`. Words stand plain: `"kind == wood"`. `values` gives formulas a name; each may use those before it.
- Options: `choice`, `number`, `yes/no`, `numbers`; each has a `default` and may have an `about`. `words` names values for plans: `{"shut": 0, "open": 1}`. One with `"moving": true` may stand only in `at`, `turn`, `scale`, `if` and a behaviour's `with`.
- `stands` takes floor, table, hand, both hands, wall, air. `tops` lists flat tops: `{"height", "size": [w, d]}`. `contacts` lie on the surface; he points at the `heart`; `in` ties them, and the grip, to a named group, not to a box.

## Hands and ways

`grip`: the middle of the fist, where its `thumb` side points, and where the open `fingers` would. With the thumb up, `"left"` puts the right palm behind the thing, `"front"` at its left; the left hand mirrors this.

`ways` says how Dev uses it, the usual way first, in the words of a [scene](SCENE-MENU.md): `pose`, `hands`, `reach`, `headTurn`, `gaze`, `camera`; for the thing `hand`, `position`, `rotation`, `on`, `meet`, `options`; and `with`, the other props. Write only what differs. `pose` and `camera.angle` may be lists, the best first. Without `hand`, `on`, `meet` or `position` it stands beside him. `check` tries them all.

Hands: `grip` closes round a bar, `cup` lies behind something flat, `pen` holds something thin; also `fist`, `open`, `point`, `relaxed`, `thumbsUp`. What hangs crooked needs a `rotation`.

## Parts

Each may have `at`, `turn`, `if`, `repeat`, `name`, `note`. All that are drawn have a `look`.

- `lathe`: `profile` of [radius, height], bottom to top, both ends at radius 0
- `box`: `size`, `round`
- `plate`: `shape`, `thick`, `bevel`; flat, facing the viewer
- `tube`: `path`, `radius`, `closed`, `straight`
- `ball`, `disc`, `ring`: `radius`, `thick`, `stretch` [x, y, z]
- `pen`: `points`, `width`, `closed`, `out` (away from the surface)
- `patch`: `shape` with `lit` (share), `dim` or `tint` (colour); no outline
- `print`: flat colours without lines: `region`, `shapes` with a `color`: `{"box": [x, y, w, h]}`, `disc`, `poly`, `line`
- `shadow`: `shape` on the ground
- `group`: `parts`, `scale`, `mirror`; turns about its own `at`

`on: "cup"` lays a pen line or patch on a named part before it in the same group; give `facing: 90` for another side. Such a patch needs `lit`, `dim`, `tint` or `layer`.

Shapes: `rect` + `round`, `circle`, `ellipse`, `polygon`, `smooth`, `brush` + `width`, `sickle`; also `holes`. Among points, `{"arc": [x, y, r, from, to], "steps": 20}` and `flow` make many.

`repeat`: `{"i": 5}` counts 0 to 4, `{"side": [-1, 1]}` takes each value, `[{"x": 0, "tall": 1}, ...]` takes rows.

## Looks

`tone` (steel, pale, slate, dark, oak, walnut, birch, red, blue, coral, yellow, cream, terracotta, leaf, cork, brass), or `color` and `shade`.

- Neighbours with the same look melt together. For a line between them use two looks, even of one tone.
- Outline 0.0158 for furniture, 0.0105 to 0.0118 for the hand, 0.008 below 0.12 m; `edge` and `fold` half of it.
- Thin parts need 0.011 thickness, an outline of 0.0055 to 0.009 and `"inside": 0.25`.
- `shadowAt`: 0.1 little shadow, 0.4 much, -1 none.

## What looks good

- One silhouette, two or three colours.
- The base begins 5 to 10 mm above the ground, or its outline is lost.
- One light patch, upper left; at most one `dim`, lower right. Lift them 0.0004 off a flat face; on round parts use `on`.
- A patch takes the look it lies on. Round profiles need `flow`, or corners show.
- Two or three signs of how it is made, such as a hinge. No letters or logos.
- Tilt dials and pages towards the viewer. Check every colour, also small.
