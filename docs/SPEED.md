# Speed, and what works in which browser

Measured on 24 December 2026 on an Apple M5 Pro (15 cores, 24 GB), on mains power, with nothing else of ours running. Another job on the machine used less than one core. Each number is the middle of three runs, for `scenes/loop-tap-chart.json` at 1080 x 1080.

## Before and after

| | Before | After | |
|---|---|---|---|
| Still, no graphics card | 4.8 s | **3.4 s** | same to the last bit |
| Still, graphics card | 1.4 s | 1.4 s | same to the last bit |
| 4 s loop, no graphics card | about 5 min 40 s ¹ | **58 s** | looks the same, see below |
| 4 s loop, no graphics card, `--twos` | not possible | **31 s** | 12 drawings a second |
| 4 s loop, graphics card | 6.2 s | **4.7 s** | looks the same |
| 4 s loop, no graphics card, `--quality normal` | about 5 min 40 s ¹ | about 1 min 45 s ² | same to the last bit |

Times are for the whole command. A still includes about 1 s for building Dev and 0.3 s for starting the browser.

¹ 3.5 s for each of 8 pictures spread over the loop, times 96. The whole loop was not run.
² 1.06 s a picture, from 4 pictures, times 96.

Other loops differ with how much of the picture moves. The slowest example, `loop-tangle`, takes 0.74 s a picture instead of 0.53 s. That makes about 1 min 40 s for its 5 seconds (calculated).

## Where the time went

One picture without a graphics card, in ms. Each step waits for the one before, so the sum is a little higher than the real time.

| Step | Before | Now, in a loop | What changed |
|---|---|---|---|
| Moving the figure | 10 | 10 | |
| Shadow map | 7 | 7 | not measured again |
| Surfaces | 397 | 167 | half the shifts; parts outside the changed area are left out |
| Finding edges | 318 | 60 | half the shifts, and only where something changed |
| Evening out widths | 285 | 72 | the same |
| Growing lines | 2224 | 208 | the same, and only in tiles that a line can reach |
| Putting it together, reading pixels | 73 | 15 | |
| Building the scene, once | 1000 | 1000 | |

Sending the pictures to ffmpeg, which works at the same time, adds about 10%.

## What gave the gain

| Step | Per picture | Same picture? |
|---|---|---|
| Start | 3.24 s | |
| Lines grow only in 8 x 8 tiles that they can reach (`near.ts`) | 1.62 s | to the last bit; helps stills too |
| Loops draw only what changed since the last picture (`changes.ts`) | 1.06 s | to the last bit |
| Loops use 2 shifted drawings instead of 4 (quality `film`) | 0.53 s | not quite, see below |
| `--twos`: 12 drawings a second, each shown twice | half as many | a choice of style |

A picture in which nothing changed is not drawn at all. With `life` above 0 there are hardly any.

## What 2 shifts instead of 4 lose

- About 4% of the pixels differ, all on edges, mostly by a few steps out of 255. 0.01 to 0.03% differ by more than 32.
- Where a line comes and goes from one picture to the next, a spot of about 6 x 6 pixels can be darker or lighter for a 24th of a second. In every third picture of all six example loops there were 12 such spots in 212 pictures, 7 of them in `loop-tangle`.
- After video compression both films are 99.9% alike (SSIM).
- `out/final/loop-*-before-after.png` show it enlarged. `--quality normal` avoids it.

## Tried and dropped

| Idea | Result |
|---|---|
| Several browsers sharing one loop | 57 s with one, 50.5 s with two, 51 s with three, 52 s with four. Software drawing already uses most cores, so it was not worth twice the memory |
| Drawing the unmoving background once and reusing it | Not built. In four loops the unmoving parts cost 20 to 45 of 80 to 110 ms for each shifted drawing, and part of that is now left out anyway. Dev's 430,000 triangles are the larger share. Estimated gain: about 5%, for over 100 MB more memory |
| Skipping empty places inside the shaders | Edges 17% faster, growing lines 15% slower. Leaving out tiles does more |
| One shifted drawing instead of two | About 3 times as many pixels differ by more than 16 steps. It is still there as `--quality draft` |

## Browsers

The built page (`npm run build`) from a plain file server, `loop-tap-chart`, with a graphics card unless noted. Nothing was asked of any server except the page's own files.

| Browser | PNG | MP4 | Slides as PDF | Cancel | Longest pause of the page |
|---|---|---|---|---|---|
| Chromium 161 | 1.1 s | 4.8 s | 3.3 s | yes | 33 ms |
| Chromium 161, no graphics card | 3.1 s | 28 s on twos | 12.6 s | yes | 29 ms |
| Firefox 148 | 1.4 s | 6.1 s | 4.3 s | yes | 16 ms |
| WebKit 26.4 (the engine of Safari) | 1.8 s | 5.9 s | 5.1 s | yes | 17 ms |

One run each. All are the test builds that come with Playwright, on this Mac. The MP4s are H.264 High, 24 pictures a second, with colours marked BT.709, and match the command line's film closely (51 dB). PNGs are the same pixel for pixel in Chromium and WebKit; in Firefox a few edge pixels differ.

- **No H.264, no https, or no video encoder:** the page says so, and PNG and PDF still work. Chromium builds without licensed codecs, common on Linux, may be such a case.
- **Not tried:** the released Chrome, Edge and Safari, older versions, Windows, Linux, phones, and Firefox or WebKit without a graphics card.

**Download.** 245 KB compressed (875 KB unpacked) to look at scenes, and the same again for the worker at the first save. No package was added: the MP4 writer is 67 lines of our own.

## On an older laptop

Not measured, only estimated. A 4 s loop without a graphics card takes about 11 minutes of processor time, spread over all cores here.

- With four cores, each a third to half as fast as here, expect **6 to 9 minutes for a 4 s loop, half of that with `--twos`**, and 10 to 20 seconds for a still.
- Most laptops have a small graphics chip, which the browser uses by itself. Even a slow one should beat these numbers by far.
- Memory: about 0.8 GB for the hidden browser during a loop at 1080 x 1080.
