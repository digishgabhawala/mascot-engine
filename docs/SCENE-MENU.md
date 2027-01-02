# Scene menu

Made by `node tools/cli.ts menu`. Do not edit it by hand.

A scene is one JSON object. Start from an example at the end, change as little as needed, then run `node tools/cli.ts check <file>` and follow what it says.

- Lengths are metres, angles degrees. `[x, y, z]`: x to his left (the right of the picture from the front), y up, z ahead of him, towards the viewer. He stands at `[0, 0, 0]`.
- Mascots, who share all poses and faces: "dev" (developer: glasses, green T-shirt), "kabir" (operations engineer, about 30: beard, maroon hoodie), "meera" (founder, mid 30s: long hair, mustard kurta), "rao" (customer, a shop owner of about 60: grey moustache, knitted vest), "tara" (designer, mid 20s: bob, red glasses, denim jacket). "He" is whoever you choose.
- Fields: `mascot`, `pose`, `face`, `hands`, `headTurn`, `reach` (puts a hand at a point: `{"handL": [x, y, z]}`), `props`, `backdrop`, `seed`, `camera`, `motion`. Use only names from this page.
- A prop has an `id` and one of these: `"hand": "R"` (held in that hand); `"position"` (stands there); `"on": "desk"` (stands on an earlier prop, `position` then counts from the middle of its top); `"meet": {"to": "handR", "at": "lever"}` (slides until that place touches his hand). `to`: `handL`, `handR`, `fingerL`, `fingerR` or `seat`. `on` and `meet` go together. Choices go into `"options": {}`.
- Props face the viewer (+z). When he uses a laptop, a monitor or a book, turn it to him with `"rotation": [0, 180, 0]`.

## Poses

In brackets: the shape of his hands, L and R being his own. Then the angle and props of an approved scene: copy them, then change options.

- **stand**: At ease: weight on his right leg, that hip pushed out and up, shoulders tilted the other way, one hand in his pocket.
- **point** (L point, R open): Leaning into it, chest open to the viewer, his left arm out and ahead with the elbow soft.
- **present** (L open, R open): Here it is: weight and shoulders go towards the open palm, the head stays with the viewer.
- **fistPump** (L fist, R fist): Got it: one fist up beside his head, the other pulled in at his waist.
- **carry** (L grip): A long stride with a closed laptop tucked under his left arm, fingers round its lower edge: left heel lands, right arm swings forward. Angle 60, props `{"id":"laptop","hand":"L","position":[0.002,0.072,-0.087],"rotation":[118,0,-6],"options":{"open":0}}`
- **stroll**: The middle of a walk, both sides alike: what `walkOnSpot` swings to and fro.
- **strollMug** (R grip): A long stride with a mug held at his chest, the other arm swinging. Angle 40, props `{"id":"mug","hand":"R"}`
- **mark** (L pen, R open): Turned to a page that somebody holds up at his left, pen in his left hand, the other hand on his hip. Angle -20, props `{"id":"robot","meet":{"to":"handL","at":"pen"},"rotation":[0,-22,0],"options":{"marked":0.97,"pen":true}}`
- **typing**: At a desk with its top at 0.61 m, seat at 0.31 m. Angle 64, props `{"id":"chair","meet":"seat","options":{"seat":0.31}}, {"id":"desk","position":[0.05,0,0.62],"options":{"height":0.61,"width":1.4}}, {"id":"laptop","on":"desk","position":[-0.03,0,-0.13],"rotation":[0,180,0],"options":{"open":118}}`, and in the scene `"reach": {"handL":[0.1,0.676,0.4],"handR":[-0.1,0.676,0.43]}`
- **holdCable** (L grip, R grip): Leaning over a desk, one fist round each end of what he untangles. Angle 60, props `{"id":"desk","position":[0,0,0.6],"options":{"width":1.4}}, {"id":"cable","on":"desk","position":[-0.02,0,0],"options":{"state":"tangled"}}`
- **pointUp** (L point): Up, ahead and to his left, as at something on a high shelf.
- **cheer** (L open, R fist): One fist straight up, the other arm flung wide, one foot off the ground.
- **wave** (R open): Right hand open beside his head, elbow well out, leaning a little into it.
- **holdMug** (R grip): A mug held at his chest, the other hand in his pocket: the calm of a job done. Angle -12, props `{"id":"mug","hand":"R"}`
- **tap** (L point, R open): A finger on a screen that stands on a desk ahead of him, the other hand on his hip. Angle -66, props `{"id":"desk","position":[0.05,0,0.78],"options":{"width":1.4,"depth":0.62}}, {"id":"monitor","on":"desk","rotation":[0,236,0],"meet":{"to":"fingerL","at":"screen","spot":[-0.1,0]}}`
- **adjust** (L open, R grip): Leaning over a desk of 0.72 m: right fist round what he sets, left hand flat on the desk. Angle -40, props `{"id":"desk","position":[0.12,0,0.55],"options":{"width":1.5}}, {"id":"controlBox","on":"desk","rotation":[0,-30,0],"meet":{"to":"handR","at":"lever"},"options":{"value":0.8}}`
- **lounge**: Sunk back in an armchair with its seat at 0.31 m: legs out, ankles crossed, one arm along the side of the chair, the other hand on his belly. Angle 26, props `{"id":"armchair","meet":"seat"}`
- **consult** (L open, R grip): Reading something small and round in his right hand, a compass or a watch: head bent over it, weight on that leg, the left hand on his hip. Angle -14, props `{"id":"compass","hand":"R","position":[0,0.045,0],"options":{"state":"held","needle":40,"size":0.22}}`
- **weigh** (L open, R cup): Behind a pair of scales on a desk of 0.72 m: a pan lies in his right palm, the left hand on the desk. Angle 17, props `{"id":"desk","position":[0.05,0,0.54],"options":{"width":1.3}}, {"id":"scales","on":"desk","rotation":[0,16,0],"meet":{"to":"handR","at":"underLeft"},"options":{"tip":0.5}}`
- **nudge** (L open, R point): Bent over a desk of 0.62 to 0.72 m: his right finger gives something small a push towards his left, the other hand on his hip. Angle 40, props `{"id":"desk","position":[0.1,0,0.67],"options":{"width":1.6,"depth":0.7}}, {"id":"dominoes","on":"desk","rotation":[0,-6,0],"meet":{"to":"fingerR","at":"first"},"options":{"count":6,"row":"straight","fall":0.3}}`
- **holdUp** (L open, R open): Here is one thing worth looking at: a big block on his flat right hand, the left beside it. Angle 14, props `{"id":"blocks","hand":"R","position":[0.014,0,0.02],"rotation":[-40,0,-90],"options":{"count":1,"size":0.26}}`
- **juggle** (L cup, R cup): Both palms up and out, elbows at his sides. Angle 0, props `{"id":"balls","options":{"state":"juggled","height":1,"round":0}}`
- **crank** (L open, R grip): Turning a crank on a desk to his right front, his fist over the handle with the fingers down its front. Angle -35, props `{"id":"desk","position":[0.06,0,0.615],"options":{"width":1.4,"depth":0.9}}, {"id":"gear","on":"desk","rotation":[0,-85,0],"meet":{"to":"handR","at":"crank"},"options":{"wheels":3}}`
- **think** (L cup, R point): A finger at his chin, that elbow resting on the other forearm.
- **crawl** (L open, R open): On hands and feet, not knees: back arched, head up, one foot ahead of the other.
- **headInHands**: Seated at a desk of 0.61 m, elbows on it, head sunk into both hands, fingers in his hair.
- Plain ones: rest, t-pose, hold, sit, walk

## Faces

neutral, smile, grin, surprised, worried, angry, skeptical, asleep, bigSmile, laugh, focused, determined, thoughtful, sceptical, frustrated, strained, tired, hopeful, curious, excited, proud, relieved, confused, sad, embarrassed

## Hands

The pose shapes them. To change one: `"hands": {"L": "open"}`. relaxed, fist, point, open, cup, grip, pen, thumbsUp

## Props

In brackets: width x height x depth in cm, whether a hand can hold it, whether other props can stand on its top, and places to touch; in square brackets: only with these options. Then its options: the first value after `=` is the default, with its range; after `:` the seed chooses. `~`: can change in a moving scene. A wrong value is answered with the right ones.

- **armchair** (88x102x64; touch: seat, armL, armR, back). Deep armchair facing +Z. color=blue|coral|yellow|slate|terracotta|red; also blanket, wood.
- **balls** (20x10x19; holdable [state==resting]; touch: ball [state==resting]). Three balls. state=resting|juggled (`juggled` needs a pose with both palms up, 0.7 to 0.85 m apart to clear his head); round=0~; height=0.62(0.25..1) (highest point above the hands); also count, slip~, swing~, size.
- **blocks** (14x60x14; holdable [build==tower&count==1]; top [build==tower&count==1]; touch: top, topLeft, topRight, left, right). Wooden toy blocks. count=5(1..7); size=0.12(0.08..0.3); wobble=0.35(0..1) (how badly the tower is stacked: 0 = neat, 1 = it only just stands); sway=0(-1..1)~ (the tower leans: -1 = far to the left of the picture); also build, lift~.
- **book** (43x6x33; holdable; top [state==closed]; touch: pen [state==notebook&pen!=none], cover [state==closed], right, left, page [state!=closed]). Book lying at the origin. state=open|closed|notebook (`notebook` is open, wire-bound, with a sketch on its left page); color=coral|blue|yellow|red|slate|terracotta; held=false; pen=lying|writing|none (notebook: the pen lies on the page, or stands on the line it draws, for a hand that meets `pen`); drawn=1(0..1)~; also turn~, pile.
- **bucket** (37x50x36; holdable; touch: handle, rim). Metal bucket with a handle. water=0(0..1)~ (how full it is); color=steel|blue|coral|yellow.
- **cable** (39x11x35). Cable whose pile lies at the origin. state=tangled|free|straight (`tangled`: a knot of loops. `free`: fewer loops, one strand out. `straight`: one clean line between the hands); color=pale|yellow|coral|blue|slate; second=coral|pale|yellow|blue|slate; also held, pull~.
- **calendar** (40x35x21; touch: page, day, pen [pen]). Calendar for desk or wall. place=desk|wall; done=0.4(0..1)~ (days crossed out); day=19(1..31) (the ringed one); ringed=1(0..1)~; pen=false; color=red|blue|coral|yellow.
- **cctv** (40x174x44; touch: lens, pole [pole]). Security camera on a pole or on a wall. mount=pole|wall (`wall`: put it at z = -1.84, the wall of `homeDesk`); pan=-35(-90..90)~ (degrees to the right in the picture, below 0 to the left); tilt=16(-20..45)~ (degrees down); on=true~ (`false`: its lamp is dark and its head hangs); height=1.6(0.9..2.6) (of the lens); color=pale|slate|yellow|blue.
- **chair** (57x85x57; touch: seat, back). Chair facing +Z. color=blue|coral|yellow|slate|pale; seat=0.28(0.2..0.6) (top of the seat. Dev sits best at 0.28); also kind, wood.
- **clock** (28x35x12; touch: dial, top [not wall]). Alarm clock. place=desk|wall; time=10.15(0..24)~ (in hours); ring=0(-1..1)~ (0 = silent); color=red|blue|coral|yellow|slate.
- **compass** (18x24x15; holdable; touch: glass, rim). Pocket compass with a lid. state=leaning|held (`leaning`: on a table or the ground, propped up by its open lid. `held`: upright for a hand, lid folded away behind it); needle=28~ (where the red end points, in degrees with the clock: 0 = up, 90 = right); color=yellow|steel|coral|blue; size=0.18(0.14..0.6).
- **confetti** (260x270x100). Paper falling around whoever stands at its origin. count=54(4..120); width=2.6(0.8..5); height=2.7(1..4).
- **controlBox** (32x48x20; touch: lever [control==lever], knob [control==lever], dial [control==dial], shackle [control==lock]). Table-top control box. value=0.7(0..1)~ (how far the part has moved. Gauge and lamps follow); color=blue|yellow|pale|slate; also control, needle~.
- **counter** (120x72x52; top; touch: edge, bell [bell]). Small shop counter with a striped valance and a free flat top. height=0.72(0.6..1); width=1.2(0.8..1.6); color=coral|blue|yellow|leaf; bell=false.
- **desk** (130x72x60; top; touch: edge). Desk with a thick wooden top. height=0.72(0.4..1.1) (top of the desk: 0.72 to stand at, 0.61 to sit at); width=1.3(0.6..2.4); depth=0.6(0.4..0.9); wood=oak|walnut|birch|pale; legs=frame|drawers.
- **dominoes** (76x20x19; touch: piece, first, last). A row of dominoes from left to right. count=8(3..12); fall=0(0..1)~ (0 = all stand, 1 = all lie); color=cream|mixed|slate; row=bow|straight; also raised~.
- **door** (106x205x24; touch: handle, frame). Door in its frame. open=0(0..1)~; color=coral|blue|yellow|oak.
- **envelope** (34x23x2; holdable). Large envelope. state=closed|open (`open`: a letter looks out); color=cream|yellow|coral|blue; foot=false.
- **gear** (22x22x5; holdable [wheels==1]; touch: left [wheels==1], right [wheels==1], under [wheels==1], crank [wheels>1], board [wheels>1]). One toothed wheel to hold by its rim. wheels=1(1..3) (1 = a loose wheel, standing on its teeth. 2 or 3 = a train on a board); turn=0~ (rounds the first wheel has made); color=yellow|coral|blue|steel|terracotta; wood=birch|oak|walnut; also size.
- **hourglass** (23x37x23; holdable; touch: glass). Hourglass in a wooden frame. run=0.5(0..1)~ (the share of the sand that is below); color=yellow|coral|blue.
- **key** (15x42x4; holdable [place==hand]). Very large key. place=hand|stand|wall; color=yellow|steel|coral|blue.
- **ladder** (62x142x90; top; touch: rail, top, step). Wooden step ladder. steps=5(2..7); color=oak|birch|red|blue|steel.
- **laptop** (42x29x37; holdable; top [open<5]; touch: keys, lid). Laptop with its keys towards +Z. open=108(0..150)~ (degrees between lid and keys: 0 is closed); design=terminal|line|falling|bars|nodes|flow|notes|error|off; also paper, body, drawn~.
- **lightBulb** (35x40x19; holdable; touch: glass). Light bulb with a filament. glow=1(0..1)~ (0 = dark).
- **magnifier** (22x42x4; holdable [not foot]; touch: glass). Large magnifying glass. color=coral|blue|yellow|slate; foot=false.
- **megaphone** (29x39x43; holdable; touch: mouthpiece, side). Megaphone. sound=0(0..1)~ (0 = silent); color=red|blue|coral|yellow.
- **moneyBag** (57x41x40; holdable; touch: belly, coin [coins>2]). Money bag. coins=9(0..12); full=1(0.3..1)~; color=cork|leaf|blue|coral.
- **monitor** (64x52x17; touch: screen). Computer screen on a foot. design=line|falling|bars|nodes|flow|notes|terminal|error|off; drawn=1(0..2)~; also paper, tilt, body, glow, pulse~, pulseAt~.
- **mug** (11x13x16; holdable; touch: rim). Coffee mug. color=cream|coral|yellow|blue|slate; steam=false; also heat~.
- **net** (39x124x46; holdable; touch: low, high, hoop). Hand net with jigsaw pieces that drop into it. held=false; color=wood|blue|coral; also upper, pieces, caught, fall~, swing~.
- **noteWall** (160x180x54; touch: surface). Pin board facing +Z. content=notes|charts|threads; count=10(1..18); width=1.6(0.8..2.4); height=1.05(0.6..1.4); also bottom, board, stand, free.
- **padlock** (21x30x9; holdable; touch: keyhole). Large padlock. open=0(0..1)~; color=yellow|blue|coral|steel.
- **paperStack** (42x33x33; holdable [height>0.2]; top; touch: top). Pile of paper with folders in it. height=0.32(0.05..1.15)~; lean=0.25(-1..1)~ (above 0.6 it is about to fall).
- **parcel** (44x29x33; holdable; top [open<0.02]; touch: label, right, left). Cardboard parcel. open=0(0..1)~; color=cork|pale|blue|coral.
- **phone** (11x22x3; holdable; touch: screen). Smartphone in a slim case. state=held|leaning|lying (`held`: for a hand of the shape `cup`, the screen faces as the palm does. `leaning`: on a flap of its case); design=chat|bars|line|falling|nodes|terminal|off; paper=light|dark; color=coral|blue|yellow|slate; drawn=1(0..2)~; pulse=0(0..1)~ (the ring of a touch); pulseAt=[0,0]~ (metres from the middle).
- **pipe** (114x103x41; touch: patch, top, under, valve, side). A pipe that comes out of the ground. leak=1(0..1)~ (water from the crack: 0 = dry, 1 = a strong jet); patch=0(0..1)~ (0 = no patch, 1 = wrapped on); color=yellow|steel|coral|blue; also flow~, valve~, height.
- **plant** (91x90x99). Potted plant. kind=leafy|sword|small; height(0.12..1.8) (height of the whole plant. Default: 0.95 leafy, 0.8 sword, 0.24 small); pot=terracotta|cream|blue|slate|yellow.
- **priceTag** (21x46x3; holdable [not foot]; touch: sign). Large price tag on a string. sign=percent|rising|blank (`rising`: an arrow that goes up); color=yellow|coral|blue|cream; foot=false.
- **robot** (65x136x53; touch: head, shoulder, page [holds==page], pen [holds==page&pen]). Friendly robot on a round foot. color=pale|yellow|coral|blue; marked=0(0..1)~ (corrected in red: 0 = clean, 1 = fully); pen=false (a red pen, for a hand that meets `pen`); also holds, mood.
- **rocket** (54x110x48; holdable [lift<1]; touch: window, nose). Rocket that stands or lifts off. flame=0(0..1)~; lift=0(0..3)~ (metres); smoke=true; color=red|blue|coral|yellow.
- **scales** (57x48x22; holdable; touch: left, right, ring, inLeft, inRight, underLeft, underRight). Balance on a wooden foot. tip=-0.6(-1.2..1.2)~ (which side is heavier: -1 = the left one in the picture); left=weights|block|coins|ball|none (what lies in the pans, as seen from the front); right=block|weights|coins|ball|none; also metal, wood.
- **serverRack** (66x162x66; touch: unit, handle). Server rack. state=fine|busy|broken|off (its lamps; `broken`: one unit is red; `off`: all dark); blink=0(0..1)~; pull=0(0..1)~ (a unit slides out).
- **sheet** (32x43x2; holdable [place==hand]; touch: page). One sheet of paper. content=list|ticks|text|blank (`ticks`: boxes to tick); done=1(0..1)~ (share of the boxes that are ticked); color=blue|coral|yellow|leaf; place=hand|foot|wall|lying.
- **target** (70x136x74; touch: middle). Round target with rings. arrow=middle|missed|none (`middle`: a hit. `missed`: near the edge); place=easel|wall; color=red|blue|coral.
- **toolbox** (47x30x22; holdable; touch: handle, lid). Metal toolbox with two latches. open=0(0..1)~ (0 = shut, 1 = wide open); color=red|blue|yellow|slate.
- **trophy** (33x41x19; holdable; touch: star). Trophy cup with two handles and a star. metal=gold|silver|bronze.
- **umbrella** (112x117x112; holdable; touch: handle). Umbrella with a wooden J handle. open=1(0..1)~ (0 = rolled up); color=yellow|red|blue|slate.
- **warningSign** (61x128x38; touch: mark). Warning sign. place=stand|wall; color=yellow|red.
- **whiteboard** (140x175x54; touch: surface). Whiteboard facing +Z. design=flow|line|falling|bars|nodes|notes|terminal|off; width=1.4(0.6..2); height=0.95(0.5..1.3); bottom=0.8(0..1.4); dim=false; also stand, wiped, frame, drawn~, pulse~, pulseAt~.
- Without options: **birthdayCake** (35x20x35; holdable), **burger** (22x16x22; holdable), **donut** (18x7x20; holdable), **frappe** (12x23x12; holdable), **paperBag** (21x30x11; holdable), **pizza** (54x3x54; holdable)

## Places

As `"backdrop": {"id": "office", "options": {"light": "evening"}}`.

- **homeDesk**: Room at home: one window, a shelf, a low cupboard, a lamp and a rug. light=day|evening; foreground=none|left|right; without=[]; wall:cream|blush|sand|sky|lilac|mist; window:left|right|none; sillPlant=true; cupboard=true; shelf=true.
- **meetingRoom**: Meeting room after everyone has left: an oval table with empty chairs, hanging lamps, a wall screen and a glass wall. light=day|evening; foreground=none|left|right; without=[]; wall:clay|sand|mist|lilac; screen=true; table=true (table and chairs behind him); lamps=true.
- **office**: Open office: a glass front with a plain skyline, and one or two pieces of furniture well behind Dev. light=day|evening; foreground=none|left|right; without=[]; middle:desk|whiteboard|cabinet|none (what stands behind him, on the side with more room); clock=true; solid:left|right|all (where something hangs on the wall: that side of his head is wall, not glass).
- **studio**: No room at all: a few large, calm shapes that lead the eye to him. light=day|evening; foreground=none|left|right; without=[]; mood:sand|coral|sky|lilac|butter|mist; shape:sun|arch|hills|sweep|pebble (`sun`: discs. `arch`: a tall doorway of colour. `hills`: soft waves. `sweep`: one broad band from corner to corner. `pebble`: a rounded, uneven spot).

## Camera

- `angle`: front, three-quarter, side, profile, back, three-quarter-right, side-right, profile-right, three-quarter-back, or degrees: 0 from the front, 45 from his left, -45 from his right.
- `framing`: full, waist, closeup, all, handL, handR.
- `zoom`: 1 = as framed, 0.8 = more room for props. `shift`: `[0.2, 0]` moves the picture 20% to the right, `[0, 0.1]` 10% up. `pitch`: degrees from above, 6 to 14 is usual.

## Moves

As `"motion": {"duration":4,"moves":["wave"]}`. `"motion": {}` alone lets him breathe and blink. A prop option marked `~` changes like this: `"motion": {"props":{"monitor":{"drawn":[{"at":0,"to":0,"ease":"cut"},{"at":0.5,"to":1,"take":1.5}]}}}`.

- **cheer** (needs a free hand): crouches, throws his arms up and bounces; for a milestone or launch
- **idle**: shifts his weight, looks aside for a moment and comes back; for calm pictures
- **juggle** (needs a free hand): juggles the balls: each hand sinks to catch and lifts to throw, eyes and head follow them over; for too much at once, keeping it all going
- **lever** (needs a touching hand): moves the lever or dial he holds to the other side, watches the needle follow, and moves it back; for a trade-off, control, a careful change
- **nod**: nods, the first nod deeper than the next; for yes, agreed, that works
- **sip** (needs a mug in the hand): lifts the mug, drinks with his eyes shut, lowers it and is content; for a break, calm after work
- **tap** (needs a touching hand): the finger that touches a screen or board taps it, and a ring runs out from the spot; for one fact or number
- **typing** (needs a touching hand): types with both hands, in bursts with short pauses; for everyday building and writing
- **untangle**: pulls at what both hands hold, harder each time, until it gives; for a mess, dependencies, integrations
- **walkOnSpot** (needs a free hand): walks with long strides and stays in his place, as if the floor ran under him; for progress, on the way, a routine
- **wave** (needs a free hand): raises one hand beside his head and waves; for hello, thanks, a new start

## Examples

He holds something (lib-coffee):

```json
{
 "mascot": "dev",
 "pose": "holdMug",
 "face": "smile",
 "props": [{"id":"mug","hand":"R","options":{"color":"yellow","steam":true}}],
 "backdrop": {"id":"homeDesk","options":{"wall":"cream","window":"left"}},
 "seed": 1,
 "camera": {"angle":-12,"framing":"waist","pitch":6,"zoom":1.06,"shift":[0.13,-0.02]}
}
```

He shows something beside him (lib-pipeline):

```json
{
 "mascot": "dev",
 "pose": "present",
 "face": "bigSmile",
 "props": [{"id":"whiteboard","position":[0.98,0,-0.2],"rotation":[0,-12,0],"options":{"design":"flow","width":1.2,"height":0.86,"bottom":0.84,"dim":true}}],
 "backdrop": {"id":"office","seed":7,"options":{"light":"evening","middle":"none"}},
 "seed": 3,
 "camera": {"angle":-6,"framing":"full","pitch":8,"zoom":0.9,"shift":[-0.235,0]}
}
```

He touches something on a desk (lib-rising):

```json
{
 "mascot": "dev",
 "pose": "tap",
 "face": {"name":"smile","gaze":[-0.002,-0.001]},
 "props": [
  {"id":"desk","position":[0.05,0,0.78],"options":{"width":1.4,"depth":0.62}},
  {"id":"monitor","on":"desk","rotation":[0,236,0],"meet":{"to":"fingerL","at":"screen","spot":[-0.1,0]},"options":{"design":"line"}},
  {"id":"mug","on":"desk","position":[-0.44,0,-0.12],"rotation":[0,150,0],"options":{"color":"coral"}}],
 "backdrop": {"id":"office","seed":4,"options":{"middle":"none"}},
 "seed": 2,
 "camera": {"angle":-66,"framing":"waist","pitch":9,"zoom":0.74,"shift":[-0.17,0.05]}
}
```

He sits at a desk and types (lib-late-fix):

```json
{
 "mascot": "dev",
 "pose": "typing",
 "face": {"name":"focused","gaze":[-0.0035,-0.005]},
 "props": [
  {"id":"chair","meet":"seat","options":{"color":"coral","seat":0.31}},
  {"id":"desk","position":[0.05,0,0.62],"options":{"height":0.61,"width":1.4}},
  {"id":"laptop","on":"desk","position":[-0.03,0,-0.13],"rotation":[0,180,0],"options":{"design":"terminal","open":118}},
  {"id":"mug","on":"desk","position":[0.42,0,0.13],"rotation":[0,75,0],"options":{"color":"cream","steam":false}}],
 "headTurn": 22,
 "reach": {"handL":[0.1,0.676,0.4],"handR":[-0.1,0.676,0.43]},
 "backdrop": {"id":"homeDesk","options":{"light":"evening","cupboard":false,"wall":"blush"}},
 "seed": 4,
 "camera": {"angle":64,"framing":"waist","pitch":14,"zoom":0.86,"shift":[0.14,0.045]}
}
```

He moves (loop-wave):

```json
{
 "mascot": "dev",
 "pose": "stand",
 "face": "smile",
 "backdrop": {"id":"office","seed":3,"options":{"middle":"none"}},
 "seed": 2,
 "camera": {"angle":-8,"framing":"waist","pitch":7,"zoom":0.82,"shift":[0.06,-0.03]},
 "motion": {"duration":4,"moves":["wave"]}
}
```
