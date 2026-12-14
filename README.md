# The Missing Pin

**Can you pick up a note with tweezers?** Six notes play. The middle tooth stays still. One ruby pin puts the seventh note back.

[**Play the music box ↗**](https://arccipher0.github.io/the-missing-pin/) &nbsp; · &nbsp; [Controls](#at-the-workbench) &nbsp; · &nbsp; [How it works](#when-does-a-note-begin)

[![Tweezers hold a ruby-tipped pin above the empty socket in a brass music box cylinder](docs/instrument.jpg)](https://arccipher0.github.io/the-missing-pin/)

## At the workbench

Choose **Hear the gap**. Watch the center of the steel comb as the empty socket passes. When the tweezers return, drag the ruby down into the socket or choose **Fit the pin**. Listen to the same two seconds again.

The restored note is **A5, 880 Hz**. Turn the brass backward just past the ruby, then creep forward until the tooth lets go.

| Gesture or key | Action |
| --- | --- |
| Drag the brass or the ruler · ← / → | Wind forward to play, backward to rewind |
| Space · Shift + Space | Play or pause · hear a complete turn from the empty bench |
| P | Fit or lift the ruby |
| A S D F G H J K L | Pluck nine teeth by hand |
| B · M | Dampen the steel · mute or unmute |
| Z · R | Inspect through the loupe · reset |

[![The ruby descends, the cylinder turns and the center tooth rings](docs/preview.gif)](https://arccipher0.github.io/the-missing-pin/)

*The preview is silent. [Open the instrument](https://arccipher0.github.io/the-missing-pin/) to hear individual contacts.*

## When does a note begin?

A pin first bends a tooth. The tooth sounds as it slips free. That release is the event shared by the image, the note and the playhead.

**1 · Read the cylinder.** A turn takes 12 seconds at normal speed. The [geometry export](src/mechanism.json) stores each contact’s release angle, tooth and strength. [The player](src/player.js) checks every release between two angles, even when a quick drag crosses several pins or wraps through zero. Without the ruby, one turn produces 64 strikes. With it, 65.

**2 · Ring the steel.** [The sound engine](src/sound.js) builds a short contact transient and decaying resonances for each tooth. The same voice responds to a fingertip or a pin. The wooden body adds a shared resonance. Each strike can ring out while the cylinder stands still.

[![The restored center tooth at the moment the ruby releases it](docs/release.jpg)](https://arccipher0.github.io/the-missing-pin/)

**3 · Follow the hand.** The camera is fixed. Blender Cycles supplied the rendered poses. The browser chooses among 536 of them as the cylinder and tweezers move. [The decoder](src/decoder.js) requests short AVC segments on demand and seeks in groups of six frames with WebCodecs. Browsers without that path use video seeking and may skip intermediate poses.

The opening still is 3840 × 2400. Motion uses 1920 × 1200 web encodes. The 32 segments total about 58 MiB before transfer compression. Only nearby segments load as you play. Automatic winding waits for missing media on slower connections.

<details>
<summary><strong>Run locally and check the score</strong></summary>

Download and extract the full repository. Open [index.html](index.html) in current desktop Chrome, keeping the folders together. Audio starts on your first gesture. No installation or server is required.

With Node.js 20+ the following checks run without third-party packages.

```sh
node tests/score.cjs
node tests/build.cjs --check
node tests/media.cjs
```

The tests compare the [score](src/tune.json) with the mechanism, verify the unique ruby and release depths, check generated data and validate the packet ranges of every pose. Run `node tests/build.cjs` to refresh the browser data after changing the geometry or [pose index](src/poses.json). Moving pins requires matching renders.

This repository contains the browser instrument and web media. Blender production scenes and film masters are separate.

</details>

---

A self-directed piece by **Austin C.** made with AI assistance. Built with Blender Cycles, JavaScript, Canvas, WebCodecs and Web Audio.
