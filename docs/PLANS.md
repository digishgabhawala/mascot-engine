# A picture from a plan

You say in words what is in the picture. The engine works out sizes, places, hands and camera. A plan has no numbers.

1. `node tools/cli.ts find "too much work, a deadline"` lists the assets that fit, with their ways, places and choices, and all people, poses, faces, backdrops and moods. Use only those names. `--schema` gives the same as a JSON schema.
2. Write the plan, one JSON object.
3. `node tools/cli.ts plan my.json` writes the scene and checks it. If it cannot work, it says what to change: do that, and run it again.
4. `node tools/cli.ts render out/my.scene.json` draws it.

## The fields

- `who` is in it: `dev` (developer, glasses; the usual one), `meera` (founder), `kabir` (operations engineer, beard), `tara` (young designer) or `rao` (customer, shop owner, about 60). Here "he" is whoever you choose.
- `does`, always there: the one thing he does. Either `{"asset": "mug", "way": "held"}`, with a way of that asset, word for word, or `{"pose": "thinks"}`. A way brings what it needs, such as a desk or a chair.
- `things`: up to 5 more. Each has an `asset` and says where it is, in one of two ways:
  - `"on": "desk"`, or another thing with a top. `at` picks the spot: `left`, `middle`, `right`, `front`, `back`, `near his hand`.
  - `"place"`: `beside him`, `in front of him`, `behind him`, `on the wall`, `in the air`. Beside him, behind him and on the wall, `at` may be `left` or `right`.
- `choices`, for both: what `find` lists for the asset. LEVEL means `lowest`, `low`, `middle`, `high` or `highest`. What a thing is like must be said here, or nobody sees it: a server that is `off`, an open parcel.
- `faces` of a thing: `viewer`, or `him`.
- `face`, `backdrop`, `mood`: one word each.

Left and right are those of the picture.

## What makes a good plan

- One idea. What he does carries it, and one or two things explain it. Four are many.
- Say `at` only if it matters: the engine finds a better spot without it.
- He points at the first of the `things`, and looks at it: put what matters first. He `shows` and `points` to the right, so it belongs there.
- A small thing, such as a compass or a mug, is best in his hand or `on` the desk. Beside him it gets a table of its own. What a full desk has no room for stands next to it.
- The same thing twice, to compare: name it twice, one `left` and one `right`, with different `choices`, such as two paper stacks with `"height": "low"` and `"height": "highest"`. Without them they look the same.
- What he uses goes into `does`, never into `things`.

## Examples

Too much work, late in the evening:

```json
{
  "does": {"pose": "holds his head"},
  "things": [{"asset": "paperStack", "on": "desk", "at": "right", "choices": {"height": "highest"}}],
  "face": "tired", "backdrop": "homeDesk", "mood": "evening"
}
```

A bug fixed at night, with coffee:

```json
{
  "does": {"asset": "laptop", "way": "typed on"},
  "things": [{"asset": "mug", "on": "desk"}, {"asset": "plant", "place": "behind him"}],
  "face": "focused", "backdrop": "office", "mood": "evening"
}
```

He explains how the numbers grew:

```json
{
  "does": {"pose": "shows"},
  "things": [{"asset": "whiteboard", "place": "beside him", "choices": {"design": "bars"}}],
  "face": "proud", "backdrop": "meetingRoom"
}
```

A customer who waits:

```json
{
  "who": "rao",
  "does": {"pose": "thinks"},
  "things": [
    {"asset": "calendar", "place": "on the wall", "at": "right"},
    {"asset": "clock", "place": "beside him", "at": "right"}
  ],
  "face": "worried", "backdrop": "homeDesk"
}
```
