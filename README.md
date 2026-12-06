# Modern Waveform

![Modern Waveform: a waveform seek bar for Spotify Desktop](assets/cobalt/readme-banner-v2.png)

See the loud and quiet parts of a track right from Spotify's playback bar. Drag across the waveform to jump to another moment. No extra panel or menu.

[Install](#install) · [Features](#features) · [How it works](#how-it-works) · [Troubleshooting](#troubleshooting)

## Features

- **Track-level waveform.** See the track's dynamics instead of a flat line. The brighter part shows how far you've listened.
- **Song changes, without overlapping waves.** The outgoing wave closes before the new one opens, stroke by stroke from left to right.
- **Responsive seeking.** The progress preview follows your pointer before you release it. Spotify still handles the actual seek and keyboard controls.
- **Reduced motion.** Follows your system preference.

![The pointer scrubs forward and backward, then skips to the next song. The next waveform opens left to right.](assets/cobalt/waveform-demo-v2.gif)

*Illustrated demo. The waveform outlines are rendered by the extension from test data.*
[Animated SVG version](assets/cobalt/waveform-demo-v2.svg)

## Install

In Spotify Desktop, open **Marketplace → Extensions** and search for **Modern Waveform**. Select **Install** after the listing has been indexed.

**Manual install:** Copy `modern-waveform.js` into the `Extensions` directory under your Spicetify config folder (`spicetify config-dir`). Then run:

```sh
spicetify config extensions modern-waveform.js
spicetify apply
```

Already using the local Mono Waveform prototype? Remove the old entry first with `spicetify config extensions mono-waveform.js-` and apply the change. Use either Marketplace or manual installation, not both.

## How it works

Modern Waveform uses track analysis that Spotify Desktop exposes to Spicetify. It visualizes the track's measured segment levels rather than raw audio samples. It doesn't record playback, ask for an API key, or upload audio. This is an unofficial extension; changes to Spotify Desktop can affect analysis availability. When analysis is unavailable, Spotify's regular seek bar remains usable.

## Troubleshooting

| What you see | What to check |
| --- | --- |
| The original bar stays visible | Try another music track and make sure it's playing locally in Spotify Desktop. No waveform is invented when analysis is missing. |
| The bar looks doubled | Disable other waveform extensions and remove any duplicate manual copy. |
| Something broke after an update | Check that Spotify, Spicetify and the extension are up to date. When reporting a bug, include all three versions, your OS, and the steps to reproduce it. |

For manual removal, run `spicetify config extensions modern-waveform.js-` and `spicetify apply`. If you installed from Marketplace, uninstall it there.

The design is independent of Spotify and Spicetify. Thanks to [Waveform Playback Bar](https://github.com/Konsl/spicetify-extensions/tree/main/playback-bar-waveform) for the reference to Spotify's client-side track analysis.
