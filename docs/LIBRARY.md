# Dev: the library menu

Which poses, faces, props and places to build, based on the 37 different scenes made or written so far.
A text model picks names from this menu. Code decides everything else.

**In short**
- The menu has **21 poses, 9 faces, 16 props, 5 places, 5 framings and 4 angles**.
- **Held-back test: 7 of 12 scenes were usable (3 covered, 4 with a small loss) and 5 were not covered.** This is the number to trust. It is a small sample, so the true rate could be anywhere from about 3 to 8 in 10.
- After fixing the gaps that test showed, all 37 past scenes fit (31 covered, 6 with a small loss). That says little about new posts, because the menu has now seen every scene.
- **Build first:** `point`, `present`, `adjust`, `headInHands`, `holdCable`, `fistPump`. With 6 props and 2 places they cover 19 of the 37 scenes.
- Four of the five misses in that test lacked a pose, and those poses are now on the menu. In a second check with nine unseen ideas, three of the four misses lacked a **prop**, so expect to keep adding props.

**Words used here**
- *Scene*: one different picture idea. Exact repeats are counted once.
- *Used*: how many of the 37 scenes need the entry.
- *Covered*: pose, main prop and place are all on the menu and the idea survives.
- *Small loss*: a side detail changes, but a reader still gets the idea.
- *Not covered*: the main action, object or place is missing, or the energy is wrong.
- Left and right are Dev's own, as in `DESIGN.md`. Any pose may be mirrored.

---

## 1. Past scenes

**Where they come from.** 31 picture files and 18 written examples, 49 in all. Merging repeats leaves 37: 20 seen only as pictures, 16 only as examples, and 1 as both. *Raw* counts the repeats; one gear scene was drawn six times.

`D` scenes were used to design the menu. `H` scenes were held back (section 3). Place, prop and angle use the menu names. Where a scene named no place, the nearest one is given.

| # | Source | Raw | Action | Prop | Place | Angle | Mood |
|---|---|---|---|---|---|---|---|
| D1 | `gen_09001` | 2 | waves hello | none | office | front | friendly |
| D2 | `gen_250886` | 3 | points at a wall of pinned charts and notes | noteWall | office | side | analytical |
| D3 | `gen_279500` | 2 | works on a laptop at a desk | laptop | office | threeQuarter | calm, confident |
| D4 | `gen_320088` | 1 | shows a screen of terminal output | monitor | office | threeQuarter | calm, confident |
| D5 | `gen_390856` | 2 | reaches towards a mirror that shows a maze | whiteboard | studio | threeQuarter | tense, inward |
| D6 | `gen_449156` | 1 | holds a glassy cube that changes shape | blocks | homeDesk | threeQuarter | analytical, curious |
| D7 | `gen_961228` | 1 | points at a bar chart on a monitor, standing | monitor | office | threeQuarter | analytical |
| D8 | `gen_961649` | 1 | points at a bar chart on a monitor, seated | monitor | office | side | analytical |
| D9 | `queue_008f9db4` | 1 | untangles cables while setting out parts on a desk | cable | office | threeQuarter | relieved, triumphant |
| D10 | `queue_3c613c3c` | 6 | adjusts a tiny gear with both hands | gear | homeDesk | side | focused, methodical |
| D11 | `queue_4aefe2e7` | 1 | reviews results on a shared screen with teammates | monitor | office | threeQuarter | resilient |
| D12 | `queue_51be90df` | 1 | shifts weights on a balance scale | scales | office | side | determined, confident |
| D13 | `queue_9bf5e4e7` | 1 | catches falling puzzle pieces in a net | net | office | threeQuarter | planning ahead |
| D14 | `queue_9e72eec3` | 1 | points at layered graphs on a whiteboard | whiteboard | office | threeQuarter | determined, persuasive |
| D15 | `queue_a86b0a15` | 1 | moves the lever of a heavy lock | controlBox | homeDesk | threeQuarter | resolute, analytical |
| D16 | `queue_b0a2989a` | 1 | erases old lines on a whiteboard and draws new ones | whiteboard | office | threeQuarter | focused, determined |
| D17 | `calm_technical_win/1` | 1 | presents a chart on a whiteboard | whiteboard | office | threeQuarter | calm, confident |
| D18 | `frustration_debugging/2` | 1 | rubs his temples at a dark screen | monitor | homeDesk | threeQuarter | exhausted, late night |
| D19 | `analytical_reviewing/2` | 1 | traces a line graph on a monitor with a finger | monitor | homeDesk | threeQuarter | engaged, curious |
| D20 | `reflective_lessons/1` | 1 | reads a thick book in an armchair | book, armchair | studio | side | thoughtful, warm |
| D21 | `reflective_lessons/2` | 1 | looks out of a window, one hand on the glass | none | office | side | quiet, reflective |
| D22 | `exploration_early_stage/1` | 1 | studies a wall of sticky notes, seen from behind | noteWall | studio | back | curious |
| D23 | `iterative_struggle/1` | 1 | stands fallen dominoes up again, one by one | dominoes | studio | side | focused, evening |
| D24 | `iterative_struggle/2` | 1 | juggles, about to drop one ball | balls | studio | front | strained, determined |
| D25 | `collaboration_without_people/2` | 1 | pulls out an empty chair at a round table | none | meetingRoom | side | warm, proud |
| H1 | `gen_232955` | 2 | reviews feedback on a screen | monitor | office | side | analytical |
| H2 | `gen_603580` | 1 | edges along a shaky plank bridge over a dark gap | none | bridge | side | frustrated, unsure |
| H3 | `gen_615009` | 1 | turns a dial with steady hands | controlBox | homeDesk | side | focused, analytical |
| H4 | `gen_833915` | 1 | presents a pipeline diagram | whiteboard | office | threeQuarter | calm, confident |
| H5 | `queue_90e90edf` | 1 | untangles cables, one strand comes free | cable | office | side | relieved, focused |
| H6 | `calm_technical_win/2` | 1 | closes a laptop with a satisfied nod | laptop | homeDesk | side | quiet satisfaction |
| H7 | `frustration_debugging/1` | 1 | covers his face with a hand at a laptop | laptop | office | front | frustrated, dim |
| H8 | `celebratory_ship/1` | 2 | celebrates with arms up in falling confetti | confetti | studio | front | elated |
| H9 | `celebratory_ship/2` | 1 | leans back in a chair with a fist pump | none | office | threeQuarter | relieved, triumphant |
| H10 | `celebratory_milestone/2` | 1 | punches the air as he rises from a chair | none | homeDesk | threeQuarter | triumphant |
| H11 | `exploration_early_stage/2` | 1 | sketches in a notebook, leaning over the page | book | homeDesk | threeQuarter | early, open |
| H12 | `collaboration_without_people/1` | 1 | pins the last thread between notes on a full board | noteWall | studio | threeQuarter | energised, connected |

**What the pictures show** (25 usable; 6 are black)
- **15 have a blank white background**, even when an office was asked for. Places have never really been tested, so they need as much care as poses.
- **All 14 pictures of "side view" scenes show both lenses.** He is turned roughly 45 to 70° and his face is never a true profile, so `side` means 65° here.
- Several have stray words or numbers, and one shows two Devs. Drawing with code removes both problems.
- 31 of the 37 scenes contain a screen, board or note wall. **What is drawn on it matters as much as the prop.**
- 7 of the 13 newest scenes share one background: whiteboard, mug and laptop.

**Limits of this evidence**
- Only the 13 scenes from August onwards look like they came from real posts through the current scene agent. The other pictures look like tests, and the examples were written by hand.
- The scene agent forbids still poses, so the count is biased against gestures such as a shrug.

---

## 2. The menu

### Poses
Hands not mentioned are relaxed. *Props* lists the only props the model may pair with the pose. *Used* is out of 37.

| Pose | Use when | Hands | Stance | Angles | Faces | Props | Used |
|---|---|---|---|---|---|---|---|
| **`point`** | one fact, number or finding is the whole post | L points, fingertip on the surface; R hangs, or rests on the desk when seated | stand, sit | threeQuarter, side | focused, determined, smile, thoughtful | monitor, whiteboard, noteWall | 7 |
| **`adjust`** | tuning, a trade-off, a careful change, closing something off | R grips the part that moves (lever, dial, weight, domino, laptop lid); L steadies it or rests on the desk | stand, sit | side, threeQuarter | focused, determined, smile | controlBox, scales, dominoes, laptop, blocks | 5 |
| **`present`** | explaining how something works, sharing a calm result | L open, palm up towards the surface; R hangs | stand | threeQuarter, front | smile, determined | whiteboard, monitor | 3 |
| **`workBoard`** | changing a plan, connecting pieces, redesigning | R grips a marker or a pin at the board; L grips the eraser or hangs | stand | threeQuarter, side | focused, determined, smile | whiteboard, noteWall | 2 |
| **`holdCable`** | untangling a mess, integrations, dependencies | both grip the cable, about 0.3 m apart | stand | side, threeQuarter | focused, bigSmile, frustrated | cable | 2 |
| **`touchWall`** | reflecting, longing, something just out of reach | L open, flat on glass or a panel at face height; R hangs | stand | side, threeQuarter, back | thoughtful, frustrated | whiteboard | 2 |
| **`headInHands`** | failure, long debugging, overload | both on the temples, elbows on the desk | sit | threeQuarter, front | tired, frustrated | laptop, monitor | 2 |
| **`fistPump`** | a win after a struggle, relief | R fist up beside the head; L fist at the waist, or on the armrest when seated | stand, sit | threeQuarter, front | bigSmile, determined | none | 2 |
| **`cheer`** | a milestone or launch worth shouting about | both open, up and well out to the sides | stand | front, threeQuarter | bigSmile | confetti | 1 |
| **`typing`** | everyday building and coding | both open on the keys | sit | threeQuarter, side | smile, focused, tired | laptop, monitor | 1 |
| **`write`** | planning, first ideas, goals | R holds a pen (hand shape `pen`); L flat on the page | sit | threeQuarter | thoughtful, focused | book | 1 |
| **`read`** | learning, lessons, advice from experience | both grip the open book | sit | side, threeQuarter | thoughtful, smile | book, armchair | 1 |
| **`think`** | an open question, a choice not made yet | R on the chin; L across the waist, under the R elbow | stand, sit | threeQuarter, side, back | thoughtful, neutral | noteWall, whiteboard | 1 |
| **`wave`** | hello, a new start, thanks | R open beside the head; L hangs | stand | front, threeQuarter | smile, bigSmile | none | 1 |
| **`tinker`** | fine detail, craft, precision | both pinch one small object at chin height, elbows on the desk | sit | side, threeQuarter | focused, smile | gear, net | 1 |
| **`holdUp`** | a new idea, one thing with many sides | both open, one under and one beside the object, at chest height | stand | threeQuarter, front | thoughtful, smile | blocks | 1 |
| **`swingNet`** | catching problems early, tests, prevention | both grip the handle, 0.15 m apart | stand | threeQuarter | determined, strained, bigSmile | net | 1 |
| **`juggle`** | too many things at once | both open, palms up | stand | front | strained, focused | balls | 1 |
| **`pull`** | making room for people, moving something heavy | both grip a chair back or a cable used as a rope | stand | side, threeQuarter | smile, determined, strained | cable | 1 |
| **`crawl`** | risk, uncertain ground, slow progress | both open, flat on the planks; hands and feet touch, knees do not | floor | side, threeQuarter | strained, frustrated | none | 1 |
| **`stand`** | nothing else fits and no prop is wanted; also the rest pose | both hang, relaxed | stand | front, threeQuarter | neutral, smile | none | 0 |

**Fixed links the code applies**
- `crawl` only works in `bridge`.
- `pull` without a prop uses a chair, so it needs `meetingRoom`.
- `touchWall` without a prop uses the window, so it needs `office` or `homeDesk`.
- `read` brings the armchair with it.

**Rules for building poses**
- **Store arms and legs separately.** `point`, `adjust`, `think` and `fistPump` work standing and sitting, so four poses do the job of eight. `adjust` needs a second set of arm angles for sitting: his shoulders drop 0.23 m but the desk only 0.11 m.
- **Bring the prop to the hand, not the hand to the prop.** Each pose names its contact point and each prop its grip point. The scene builder moves the prop until they meet, so nothing floats and no arm solver is needed.
- **Contact points**, worked out from the angles in the style spec:

| Pose | Hand height | In front of him |
|---|---|---|
| `point`, flat arm, standing | 1.14 m | 0.65 m |
| `point`, flat arm, seated | 0.91 m | 0.65 m |
| `point`, arm raised | 1.44 m | 0.48 m, and 0.43 m to his left |
| `holdCable` | 0.84 m left, 0.91 m right | 0.50 m |
| `typing` | 0.65 m | 0.43 m |

- **Reach with the arm farther from the camera**, so chest and face stay open.
- **His arms are short.** Straight up, his fingertips reach 1.83 m and his hair is at 1.75 m. In `cheer` the arms must go out to the sides or they vanish behind the hair.
- `headInHands` must leave the glasses and mouth visible. Without them the picture loses its feeling.

**Spares, not on the menu.** `walk`, `armsCrossed`, `shrug`, `thumbsUp` and `holdMug` already have measured angles, but no past scene uses them. Add one when a real post asks for it. `shrug` is the likeliest, for "I was wrong" and "it depends" posts.

### Faces
| Face | Use when | How it is drawn | Used |
|---|---|---|---|
| **`smile`** | calm good news, sharing, thanks | section 8 | 8 |
| **`focused`** | working, checking, analysing | section 8 | 7 |
| **`determined`** | persuading, a firm decision, taking control | `focused` brows with the `smile` mouth | 6 |
| **`thoughtful`** | ideas, questions, lessons, curiosity | new: one brow 0.010 higher, eyes up and to one side, small closed mouth | 6 |
| **`bigSmile`** | wins, relief, launches | section 8 | 5 |
| **`frustrated`** | something is broken or unfair | section 8 | 2 |
| **`strained`** | hard effort, about to lose control | `frustrated` brows with the open grimace from `bridge-crawl` (section 8) | 2 |
| **`tired`** | late night, long slog, burnout | section 8: `neutral` with the eyes 0.65 open | 1 |
| **`neutral`** | only with `think` or `stand`, when the post has no clear mood | section 8 | 0 |

`sceptical` and `surprised` are measured in the style spec, but no past scene uses them. They are spares too.

Eyes follow the work by default. They look at the reader in `wave`, `cheer`, `fistPump` and `stand`.

### Props
Sizes were estimated from the pictures against his 0.50 m head, then adjusted so his hands reach. Expect to correct them by up to 20% after the first renders. *Main* means the action needs it; *Background* means it only dresses the place.

| Prop | Use when | Held or standing | What moves or changes | Size (m) | Main | Background |
|---|---|---|---|---|---|---|
| **`monitor`** | data, dashboards, results, systems | stands on the desk, 0.65 m in front of him | the drawing on the screen; on or off | 0.62 wide, 0.40 high, foot 0.10 | 7 | 7 |
| **`whiteboard`** | explaining, plans, structure | on a stand behind or beside him; bottom edge at 0.80 | the drawing; half wiped; a framed panel version without the stand | 1.40 wide, 0.95 high | 5 | 8 |
| **`laptop`** | coding, writing, daily work | on the desk | lid angle, closed to open; screen on or off; the lid edge can be held | 0.42 × 0.29, 0.025 thick closed | 3 | 11 |
| **`noteWall`** | many inputs, research, shared work | flat on the wall | number of notes; charts, notes or threads between them | 2.0 wide, 1.2 high; notes 0.12 | 3 | 0 |
| **`controlBox`** | tuning, control, security, limits | stands on the desk | front is a lever, a dial or a lock; the part turns | 0.30 wide, 0.30 high, 0.22 deep | 2 | 0 |
| **`cable`** | messy systems, dependencies | held in both hands, the pile lies on the desk | tangled, one strand free, straight | pile 0.35 across, 0.15 high; cord 0.02 thick | 2 | 0 |
| **`book`** | learning, planning, notes | held open in both hands, or flat on the desk with a pen | closed, open; a page turns; pages stay blank | 0.42 × 0.30 open | 2 | 0 |
| **`scales`** | one real trade-off between two things | stand on the desk | beam tilts, pans hang level, weights move | 0.50 wide, 0.45 high | 1 | 0 |
| **`dominoes`** | one failure starts the next, starting over | in a row on the desk | each one stands, tips or lies | 0.20 × 0.10 × 0.036 each, 8 in a row | 1 | 0 |
| **`confetti`** | milestone, launch | falls around him | every piece falls and turns, placed by the seed | 60 pieces of 0.04 × 0.02 | 1 | 0 |
| **`gear`** | small detail, fine tuning | between the fingertips of both hands | turns | 0.12 across | 1 | 0 |
| **`blocks`** | building, structure, a new idea | one big cube in the hands, or a tower on the desk | cube opens; tower leans or topples | cube 0.30; tower of six 0.12 cubes | 1 | 0 |
| **`net`** | prevention, catching mistakes | handle in both hands | bag swings; three puzzle pieces fall, and can also be used without the net | 0.95 long, hoop 0.36; pieces 0.15 | 1 | 0 |
| **`armchair`** | slow, personal lessons | stands on the floor, he sits in it | nothing | 0.85 wide, 0.95 high, seat top 0.31 | 1 | 0 |
| **`balls`** | too much at once | one in each hand, one in the air | move along a fixed arc | three of 0.10 | 1 | 0 |
| **`mug`** | background only: a lived-in desk | on the desk | steam; colour from the seed | 0.15 high; real mugs are 0.10 | 0 | 7 |

**Built in the second batch.** Sizes are as built. *Pose* is what his arms must do; until the named pose exists, copy the joints from the example scene. How to add another: [`NEW-PROP.md`](NEW-PROP.md).

| Prop | Size (m) | Options that move | Other options | Pose, and how it is held | Example |
|---|---|---|---|---|---|
| `book` | 0.46 × 0.34 open, with its shadow | `turn` a page, `drawn` a sketch | `state` open, closed, notebook; `held`; `pile`; `pen`; `color` | `read`: both fists on the lower outer edges, 0.3 to 0.4 apart, with `held`. One fist: lower end of the spine. `write`: seated, R has the hand shape `pen` and meets `pen` | `lib-read`, `lib-sketch` |
| `scales` | 0.57 wide, 0.48 high | `tip` | `left`, `right`: what lies in the pans; `metal`, `wood` | `weigh`: his palm carries a pan at `underLeft` or `underRight`; a finger meets `inLeft`, `inRight` or the rim `left`, `right`. One fist round the column | `lib-weigh` |
| `dominoes` | 0.20 high, 8 in 0.75 | `fall`, `raised` | `count`, `row`, `color` | `nudge`: his right finger meets `first`; `row` straight and the camera near 40° show the dots. `adjust`: a hand meets `piece` | `lib-domino` |
| `gear` | loose 0.10 to 0.42; train 0.67 × 0.38 | `turn` | `wheels`, `size`, `color`, `wood` | loose: one fist on the lower rim, or `tinker`. Train: R meets `crank` in pose `crank`, his fist over the handle; seen from 35° on his right, with the first wheel in a colour that skin stands out against | `lib-gears`, `loop-gears` |
| `blocks` | 0.12 each, tower 0.60; one of 0.26 | `sway`, `lift` | `build`, `count`, `size`, `wobble` | tower: a finger meets `left`, `right` or `top`. `holdUp`: one big block on the R palm, L beside it | `lib-stack`, `lib-idea` |
| `net` | 0.98 long, hoop 0.36 | `fall`, `swing` | `held`, `upper`, `pieces`, `caught`, `color` | `swingNet`: fists 0.3 to 0.45 apart, the upper one out to the side, or the hoop hides his face | `lib-catch` |
| `balls` | 0.10 each | `round`, `slip`; the move `juggle` swings his arms with them (`swing`) | `state`, `count`, `height`, `size` | `juggle`: both palms up, 0.7 to 0.85 apart. `height` 1 clears his head | `lib-juggle`, `loop-juggle` |
| `armchair` | 0.90 wide, 1.02 high, seat 0.31 | none | `color`, `blanket`, `wood` | `lounge`: sunk into the back, legs stretched out, one hand on the arm and one in his lap | `lib-rest` |
| `compass` | 0.18 across; up to 0.60 as a sign | `needle` | `state` leaning, held; `size`, `color` | `consult`: in one hand in front of the chest, his weight on one leg, the other hand on the hip | `lib-direction` |
| `robot` | 1.35 tall | `marked` | `holds` page, none; `pen`, `color`, `mood` | `mark`: he stands beside it and corrects the page with his left hand, `"meet": {"to": "handL", "at": "pen"}` | `draft-ai-page` |
| `pipe` | 1.19 wide, 1.01 high | `leak`, `patch`, `flow`, `valve` | `height`, `color` | both palms on `top`, by `reach`; a fist on `valve` | `lib-leak` |

**Real sizes do not fit him.**
- His legs are short and his hands are big: a fist is 0.12 m high. Handheld props are about 1.5 times real size.
- **Seated:** seat top 0.31 m (a real chair is about 0.45), desk top 0.61 m (real: about 0.74).
- **Standing:** desk top 0.72 m, just above the hem of his shirt.
- Desk: 1.30 m wide, 0.60 m deep. The height follows from the stance and is never a choice.

### Drawings for screens, boards and walls
Shapes only, never letters or digits. The seed changes the exact shape.

| Drawing | Means | Used |
|---|---|---|
| `line` | growth, a trend over time | 7 |
| `nodes` | systems, networks, links | 7 |
| `bars` | comparing results | 3 |
| `flow` | steps, a pipeline: boxes and arrows | 3 |
| `codeLines` | code or a terminal: coloured bars, never letters | 2 |
| `avatars` | a team or a call: plain circles with shoulders, no faces | 2 |
| `off` | a dead or dark screen | 2 |
| `layers` | stacked bars, performance | 1 |
| `maze` | being lost, many wrong turns | 1 |
| `notes` | `noteWall` only: ideas | 1 |
| `charts` | `noteWall` only: printed results | 1 |
| `threads` | `noteWall` only: links between people or topics | 1 |

### Places
Each place has three lights: `day`, `lamp` and `night`. 9 of the 37 scenes ask for lamp light, dim light, evening or night.

| Place | Use when | What makes it recognisable | Behind Dev | In front of Dev | Used |
|---|---|---|---|---|---|
| **`office`** | work with others, results, systems at work | window wall with a plain skyline, ceiling light strips, a glass cabin, a wall clock with no numbers, a plant | windows and cabin 2 to 3 m behind; whiteboard between them and Dev | desk edge with laptop and mug, only in the `desk` framing | 19 |
| **`homeDesk`** | side projects, late nights, deep solo work | one window with a sill and a plant, wooden desk, bent-arm lamp, red toolbox | warm wall, window, shelf | desk; monitor to one side, never in front of his face | 9 |
| **`studio`** | the object is the idea and the place does not matter | plain coloured wall, a floor line, one pool of light | the wall and its light only | nothing, or a small plain table that carries the prop | 7 |
| **`meetingRoom`** | teams, hiring, mentoring, community, shown without people | round table, four empty chairs, hanging lamp, laptop with `avatars` | glass wall, two of the chairs | table edge and one chair back | 1 |
| **`bridge`** | risk, no safe path yet | sagging plank bridge with rope, dark gap, far edge with one lit window | dark rock and the lit window | near edge planks, never above his hands | 1 |

- `studio` as built has no wall or floor line, but large calm colour shapes: five `shape`s in six `mood`s. The lightest shape always lies behind his head. The seed picks both when the scene does not.
- `meetingRoom` as built has an oval table with four chairs, two lamps, a wall screen and a glass wall. With a desk of his own in the scene, set `table: false`.
- Desk, chair, lamp, plant and toolbox belong to the place. The model does not pick them.
- **`cafe` is in task T7 but no past scene uses it.** I would leave it out until a post needs it.
- `bridge` serves one scene, but `crawl` is a proof pose and means nothing on a flat floor.
- Night scenes need a mid-dark background, not black, or his black outline disappears.

### Framing and angle
Square picture. Camera 5 to 12° above him, long lens, as in the style spec.

| Framing | Use when | Height range shown (m) | Used |
|---|---|---|---|
| **`desk`** | working at a desk | hands, face and desk top: 0.45 to 1.65 seated, 0.55 to 1.90 standing | 16 |
| **`waist`** | standing at a board, wall or with a held prop | 0.55 to 1.90 | 14 |
| **`full`** | the whole body tells it: cheering, juggling, armchair | -0.10 to 2.00; up to 2.20 for confetti and balls | 4 |
| **`wide`** | the place tells it: bridge, meeting room | -0.30 to 2.50 | 2 |
| **`close`** | a small object in the fingers | 0.80 to 1.60 seated | 1 |

| Angle | Camera yaw | Use when | Used |
|---|---|---|---|
| **`threeQuarter`** | 35° | the default; face, chest and prop all read | 19 |
| **`side`** | 65°, head turned 15 to 20° back to the camera | work on something in front of him; **not** a true profile | 13 |
| **`front`** | 0° | talking to the reader: wave, cheer, juggle, despair | 4 |
| **`back`** | 150° | he and the reader look at the same thing; the face is hidden | 1 |

---

## 3. Coverage

### The held-back test
**How it was done**
1. Repeats were merged first, so the same scene could not land on both sides.
2. Scenes were sorted by a hash of their name. The first 12 of 37 were held back.
3. A menu of 18 poses, 10 faces, 15 props and 4 places was written from the other 25 scenes plus the four proof poses in `DESIGN.md`, then frozen.
4. The 12 were scored against the frozen menu before anything was added.

| # | Scene | Frozen menu | Why | Close twin on the design side |
|---|---|---|---|---|
| H1 | reviews feedback on a screen | covered |  | D8 |
| H2 | edges along a shaky plank bridge over a dark gap | **not covered** | no bridge |  |
| H3 | turns a dial with steady hands | small loss | a lever instead of a dial |  |
| H4 | presents a pipeline diagram | covered |  | D17 |
| H5 | untangles cables, one strand comes free | covered |  | D9 |
| H6 | closes a laptop with a satisfied nod | small loss | the lid was not a moving part he could hold |  |
| H7 | covers his face with a hand at a laptop | small loss | two hands on the temples, not one over the face |  |
| H8 | celebrates with arms up in falling confetti | **not covered** | no celebration pose, no confetti |  |
| H9 | leans back in a chair with a fist pump | **not covered** | no celebration pose |  |
| H10 | punches the air as he rises from a chair | **not covered** | no celebration pose |  |
| H11 | sketches in a notebook, leaning over the page | **not covered** | no writing pose |  |
| H12 | pins the last thread between notes on a full board | small loss | no threads between the notes |  |

**Result: 3 covered, 4 with a small loss, 5 not covered. 7 of 12 usable (58%).**

**Read it with care**
- **It was not fully blind.** The evidence comes as whole files, so I had read all the scenes before splitting them. The hash rule stopped me choosing the split, not remembering the scenes.
- **All 3 "covered" scenes have a close twin on the design side.** No truly new idea was fully covered.
- The cable and the bridge scenes also match two of the four proof poses.
- By chance, all three celebration scenes were held back. They account for 3 of the 5 misses.
- I scored it alone, and the line between "small loss" and "covered" is a judgement.

**What the test added to the menu:** poses `cheer`, `fistPump` and `write`; prop `confetti`; place `bridge`; a dial for `controlBox`, threads for `noteWall`, a pen for `book`, and a laptop lid he can hold.
Separately, a recount of moods in the design scenes added the face `determined` and dropped `sceptical` and `surprised`.

### An extra check with unseen ideas
The scene agent's instructions name nine more ideas that never became scenes. I did not design for them, and scored them against the **final** menu:

| Result | Ideas |
|---|---|
| Covered (1) | puzzle pieces clicking together |
| Small loss (4) | tug-of-war (`pull` on a cable), toppling books (`blocks` tower), chat bubbles (`avatars` on a screen), a stack of plain cards (`noteWall`) |
| Not covered (4) | compass, climbing, plugging one leak while another starts, a pile of papers |

5 of 9 usable, about the same as the held-back test. Three of the four misses need only a new prop.

### Every scene with the final menu
| # | Pose | Face | Prop | Drawing | Place | Framing | Result | What is lost |
|---|---|---|---|---|---|---|---|---|
| D1 | wave | smile | none |  | office | waist | covered |  |
| D2 | point | focused | noteWall | charts | office | waist | covered |  |
| D3 | typing | smile | laptop | codeLines | office | desk | covered |  |
| D4 | present | smile | monitor | codeLines | office | waist | covered |  |
| D5 | touchWall | frustrated | whiteboard | maze | studio | waist | small loss | a framed maze replaces the mirror (mirrors are banned by the scene rules) |
| D6 | holdUp | thoughtful | blocks | nodes | homeDesk | waist | small loss | solid cube that opens, no glass and no morphing |
| D7 | point | focused | monitor | bars | office | waist | covered |  |
| D8 | point (sit) | focused | monitor | bars | office | desk | covered |  |
| D9 | holdCable | bigSmile | cable | nodes | office | desk | small loss | the loose parts become plain blocks |
| D10 | tinker | focused | gear | line | homeDesk | close | covered |  |
| D11 | point (sit) | determined | monitor | avatars | office | desk | small loss | teammates are only blank avatars on the screen |
| D12 | adjust | determined | scales | nodes | office | desk | covered |  |
| D13 | swingNet | determined | net | nodes | office | waist | covered |  |
| D14 | point | determined | whiteboard | layers | office | waist | covered |  |
| D15 | adjust | determined | controlBox | line | homeDesk | desk | covered |  |
| D16 | workBoard | determined | whiteboard | nodes | office | waist | covered |  |
| D17 | present | smile | whiteboard | line | office | waist | covered |  |
| D18 | headInHands | tired | monitor | off | homeDesk | desk | covered |  |
| D19 | point (sit) | thoughtful | monitor | line | homeDesk | desk | covered |  |
| D20 | read | thoughtful | book, armchair |  | studio | full | covered |  |
| D21 | touchWall | thoughtful | none | flow | office | waist | covered |  |
| D22 | think | thoughtful | noteWall | notes | studio | waist | covered |  |
| D23 | adjust (sit) | focused | dominoes |  | studio | desk | covered |  |
| D24 | juggle | strained | balls |  | studio | full | covered |  |
| D25 | pull | smile | none | avatars | meetingRoom | wide | covered |  |
| H1 | point (sit) | focused | monitor | bars | office | desk | covered |  |
| H2 | crawl | strained | none |  | bridge | wide | covered |  |
| H3 | adjust (sit) | focused | controlBox | nodes | homeDesk | desk | covered |  |
| H4 | present | smile | whiteboard | flow | office | waist | covered |  |
| H5 | holdCable | bigSmile | cable | nodes | office | desk | covered |  |
| H6 | adjust (sit) | smile | laptop | line | homeDesk | desk | covered |  |
| H7 | headInHands | frustrated | laptop | off | office | desk | small loss | two hands on the temples, not one over the face |
| H8 | cheer | bigSmile | confetti |  | studio | full | covered |  |
| H9 | fistPump (sit) | bigSmile | none | flow | office | desk | small loss | he sits upright, does not lean back |
| H10 | fistPump | bigSmile | none | line | homeDesk | full | covered |  |
| H11 | write | thoughtful | book | line | homeDesk | desk | covered |  |
| H12 | workBoard | smile | noteWall | threads | studio | waist | covered |  |

| Total | Covered | Small loss | Not covered |
|---|---|---|---|
| Design scenes (25) | 21 | 4 | 0 |
| Held-back scenes (12), after the fixes | 10 | 2 | 0 |
| **All 37** | **31** | **6** | **0** |

---

## 4. Variety

**What went wrong before**
- The scene agent copied its worked examples, and three unrelated posts all got a balance scale as soon as its instructions mentioned one.
- The menu can fail the same way: `office` is 19 of 37 scenes and `point` is 7.

**Hide what was just used.** Asking a model to "be varied" does not work reliably. Code removes recent choices before the model sees the menu:

| Choice | Hidden when |
|---|---|
| Pose and prop together | used in the last 10 posts |
| Pose alone | used in the last 3 posts |
| Place | used in 2 of the last 4 posts |
| Angle | used in both of the last 2 posts |
| Drawing, wall colour | used in the last 3 posts |

- Never hide so much that fewer than 8 poses are left. Bring back the oldest first.
- Shuffle the menu order for every post, and give the model no finished example scenes.

**Small seeded changes.** The seed is the post's id, so drawing the same post again gives the same picture.
- Mirror the whole scene left to right.
- Camera yaw ±5°, height 5 to 12°, head tilt ±4°.
- Wall colour from six muted tones. No greens, because of the shirt.
- Shape of the graph, nodes or notes; mug colour; cable colour.
- Which 3 of about 6 background objects appear, and where.

**Dev himself never changes**: same hair, glasses, shirt, colours and line weights.

**What the model fills in** (names from the menu only)
```json
{
  "idea": "one sentence, for the log only",
  "pose": "adjust", "stance": "sit", "face": "focused",
  "prop": "controlBox", "drawing": "line",
  "place": "homeDesk", "light": "lamp", "angle": "side",
  "missing": null
}
```

**What it must not choose freely**
- Any number: joint angles, positions, sizes, camera, seed.
- Colours, line weights, or anything about how Dev looks.
- Words, letters, digits or logos anywhere in the picture.
- Other people, hands, reflections or a second Dev.
- Pairs the pose table does not allow, such as `typing` with `scales`. The table allows 30 pose and prop pairs.
- Framing, hand shape, eye direction, desk height and background objects. These follow from the pose and place.

**When nothing fits.** Use `present` with `whiteboard` and the closest drawing, and put the wanted object in `missing`. When two posts ask for the same missing thing, build it. If the answer cannot be read at all, use `think` in `studio`, which is close to today's fallback.

---

## 5. Build order

`stand` and `neutral` come with the mascot. `point` and `holdCable` are proof poses in T5, so only four of these six are new work.

| Kind | First batch, in order |
|---|---|
| 6 poses | `point`, `present`, `adjust`, `headInHands`, `holdCable`, `fistPump` |
| 4 faces | `focused`, `smile`, `bigSmile`, `frustrated` |
| 6 props | `monitor`, `whiteboard`, `controlBox`, `laptop`, `cable`, `noteWall` |
| 2 places | `office`, `homeDesk` |

| Step | Adds | Scenes covered so far, of 37 |
|---|---|---|
| 1 | `office`, `point`, `monitor` | 4 |
| 2 | `present`, `whiteboard` | 8 |
| 3 | `homeDesk`, `adjust`, `controlBox` | 11 |
| 4 | `headInHands`, `laptop` | 14 |
| 5 | `holdCable`, `cable` | 16 |
| 6 | `fistPump` | 18 |
| 7 | `noteWall` | **19** |

- Every set of 6 poses, 6 props and 2 places was checked by script. **None covers more than 19.** Four other pose sets tie. This one wins because `holdCable` is already being built.
- "Covered" here means pose, main props and place, including scenes with a small loss. The exact face is ready for 14 of the 19. The other 5 use the closest of the four.
- **Why `frustrated` and not `determined`.** `determined` would give 16 exact faces, but `focused` can stand in for it. Nothing can stand in for a bad day.
- This batch covers 6 of the 13 newest scenes. They lean more on single objects.
- Build the drawings `line`, `bars`, `nodes`, `flow` and `off` with the first screens.

**Second batch**

| Adds | Scenes covered so far, of 37 |
|---|---|
| `workBoard`; `typing`, `wave`, `touchWall` | 23 |
| `studio` | 25 |
| `write`, `read`, `book`, `armchair` | 27 |
| `cheer`, `confetti` | 28 |
| `scales`, `dominoes` (they reuse `adjust`) | 30 |

Then the faces `determined`, `thoughtful`, `tired` and `strained`.

**Last, one scene each:** `think`; `tinker` with `gear`; `holdUp` with `blocks`; `swingNet` with `net`; `juggle` with `balls`; `crawl` with `bridge`; `pull` with `meetingRoom`. `crawl` itself is built in T5. Before building the rest, check the `missing` list, because real posts may want something else first.

### Scene types that will stay hard
1. **A new metaphor with its own object:** a compass, a leaking pipe, a pile of papers. This is the main gap and it never fully closes.
2. **Teams and conversations.** Only one Dev is allowed, so empty chairs and avatars must do the work.
3. **Things that change shape or flow:** water, fire, smoke, glass, morphing.
4. **Climbing, falling, running or leaning far back.** Each needs its own whole-body pose and place.
5. **Two moments in one picture:** before and after, or one problem fixed while another appears.
6. **Ideas that need words:** an error message, a score, a named product.
7. **Soft things under tension:** a tight rope, cloth, a cable wrapped around fingers.

---

## 6. Loop ideas

3 to 5 seconds each. Every loop ends exactly where it began.

Built so far, as named moves (`npm run moves`, README "Movement"): `idle`, `wave`, `nod`, `tap`, `typing`, `sip`, `untangle`, `lever`, `cheer`, `walkOnSpot`, `juggle`. The examples are `scenes/loop-*.json`. What worked:

- One clear action, then a rest of a second or more. Life fills the rest.
- Raising an arm takes 0.5 to 0.8 s. In 0.3 s the hand moves 25 cm from one picture to the next, too far for the eye to follow.
- A blink hides a change of face. Eyes go first, then the head, then the body.
- For a raised arm, turn the upper arm about its own length and bend the elbow about x only. Bending it about z looks like rubber on the way up.
- Something on the screen or in the cup should answer the hand.

| Pose | Loop |
|---|---|
| `point` | taps the surface twice; the shape under the finger pulses |
| `adjust` | turns the part a little, waits for the needle or pans to follow, turns it back |
| `present` | the open hand sweeps along while the shapes light up in turn, then sweeps back |
| `workBoard` | draws one line, wipes it away, starts again |
| `holdCable` | hands pull apart, one strand slides free, then springs back |
| `touchWall` | fingers press, slide a little and relax while the view behind the glass drifts |
| `headInHands` | one long sigh: shoulders rise and sink, the screen dims and comes back |
| `fistPump` | fist pulls down and goes back up, the chair behind him rocks |
| `cheer` | arms bounce twice; confetti that leaves the bottom re-enters at the top |
| `typing` | fingers alternate, lines scroll on the screen, one blink |
| `write` | the pen runs along one line, stops, he looks up, then back to the page |
| `read` | eyes follow the lines, one page turns, and the next page looks the same |
| `think` | fingers tap the chin, eyes go up to one side and return |
| `wave` | the hand tilts left and right three times, the head tips with it |
| `stroll` | `walkOnSpot`: heel down, roll, push off, swing through; the floor seems to run under him. Best on a plain ground such as `studio` |
| `tinker` | turns the gear one tooth, checks it, turns it back |
| `holdUp` | the cube opens, shows a smaller cube inside, and closes |
| `swingNet` | the net dips, a falling piece lands in it, the net tips it out |
| `juggle` | three balls go round in full cycles; one wobbles and is saved |
| `pull` | the chair slides out a hand's width and back |
| `crawl` | one hand moves to the next plank, the bridge sways, he shifts back |
| `stand` | breathes, blinks twice, shifts his weight |
