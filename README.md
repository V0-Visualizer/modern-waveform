# Modern Waveform

[![The pointer scrubs forward and backward, then skips to the next song. The next waveform opens left to right.](https://raw.githubusercontent.com/V0-Visualizer/modern-waveform/main/assets/demo.gif)](https://v0visualizer.com/)

*Illustrated demo using test data.*

See the loud and quiet parts of a track right from Spotify's playback bar. Drag across the waveform to jump to another moment. No extra panel or menu.

[Install](https://github.com/V0-Visualizer/modern-waveform#install) · [Features](https://github.com/V0-Visualizer/modern-waveform#features) · [How it works](https://github.com/V0-Visualizer/modern-waveform#how-it-works) · [Troubleshooting](https://github.com/V0-Visualizer/modern-waveform#troubleshooting) · [Contribute](https://github.com/V0-Visualizer/modern-waveform#contribute) · [Support](https://github.com/V0-Visualizer/modern-waveform#support)

Built by [HasanJWS](https://github.com/SwiftExplorer567), the developer behind [V0 Visualizer](https://v0visualizer.com/).

### Support

If Modern Waveform makes your Spotify a little better, you can [buy me a coffee](https://buymeacoffee.com/hasanjws).

<a href="https://buymeacoffee.com/hasanjws"><img src="https://raw.githubusercontent.com/V0-Visualizer/modern-waveform/main/assets/support.gif" alt="Support Modern Waveform on Buy Me a Coffee" width="620"></a>

## Features

- **Track-level waveform.** See the track's dynamics instead of a flat line. The brighter part shows how far you've listened.
- **Song changes, without overlapping waves.** The outgoing wave closes before the new one opens, stroke by stroke from left to right.
- **Responsive seeking.** The progress preview follows your pointer before you release it. Spotify still handles the actual seek and keyboard controls.
- **Reduced motion.** Follows your system preference.

## Install

In Spotify Desktop, open **Marketplace → Extensions** and search for **Modern Waveform**. Select **Install** after the listing has been indexed.

**Manual install:** Copy `modern-waveform.js` into the `Extensions` directory under your Spicetify config folder (`spicetify config-dir`). Then run:

```sh
spicetify config extensions modern-waveform.js
spicetify apply
```

Already using the local Mono Waveform prototype? Remove the old entry first with `spicetify config extensions mono-waveform.js-` and apply the change. Use either Marketplace or manual installation, not both.

## How it works

Modern Waveform uses track analysis that Spotify Desktop exposes to Spicetify. It visualizes the track's measured segment levels rather than raw audio samples. It doesn't record playback, ask for an API key, or upload audio. This is an unofficial extension; changes to Spotify Desktop can affect analysis availability.

The bars estimate overall level, not the raw waveform or any one instrument. The comparison below puts the extension next to measurements from a local FLAC file: the bars follow the drop in *Pepas*, but show a dip where the file gets louder in *Self Aware*.

[![Full-track views and close-ups comparing local FLAC levels with Modern Waveform’s bar heights in Self Aware and Pepas.](https://raw.githubusercontent.com/V0-Visualizer/modern-waveform/main/docs/validation/track-overview-and-zoom.png)](https://github.com/V0-Visualizer/modern-waveform/blob/main/docs/waveform-evidence.md)

[Read the full report: measurements, live Spotify checks, and limitations](https://github.com/V0-Visualizer/modern-waveform/blob/main/docs/waveform-evidence.md).

## Known limitation

Some recordings play normally but Spotify supplies no segment analysis for them. On those recordings, the standard progress bar stays visible and you can seek as usual. The waveform returns when you play a track with available analysis.

## Troubleshooting

| What you see | What to check |
| --- | --- |
| The original bar stays visible | Try another music track and make sure it's playing locally in Spotify Desktop. See the [known limitation](https://github.com/V0-Visualizer/modern-waveform#known-limitation). |
| The bar looks doubled | Disable other waveform extensions and remove any duplicate manual copy. |
| Something broke after an update | Check that Spotify, Spicetify and the extension are up to date. When reporting a bug, include all three versions, your OS, and the steps to reproduce it. |

For manual removal, run `spicetify config extensions modern-waveform.js-` and `spicetify apply`. If you installed from Marketplace, uninstall it there.

The design is independent of Spotify and Spicetify. Thanks to [Waveform Playback Bar](https://github.com/Konsl/spicetify-extensions/tree/main/playback-bar-waveform) for the reference to Spotify's client-side track analysis.

## Contribute

Found a bug or have an idea? [Open an issue](https://github.com/V0-Visualizer/modern-waveform/issues/new/choose). If you want to send a fix, the [contribution guide](https://github.com/V0-Visualizer/modern-waveform/blob/main/CONTRIBUTING.md) shows how to run it locally and what to test.

### Other Projects

<p align="center">
  <a href="https://v0visualizer.com/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/V0-Visualizer/modern-waveform/main/assets/v0-visualizer-dark.gif">
      <img src="https://raw.githubusercontent.com/V0-Visualizer/modern-waveform/main/assets/v0-visualizer-light.gif" width="250" alt="V0 Visualizer: Last.fm stats, collages, and live listening rooms.">
    </picture>
  </a>
  <a href="https://observer.hasanjws.com/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/V0-Visualizer/modern-waveform/main/assets/observer-dark.gif">
      <img src="https://raw.githubusercontent.com/V0-Visualizer/modern-waveform/main/assets/observer-light.gif" width="250" alt="Observer: See how much you watch, channel by channel.">
    </picture>
  </a>
  <a href="https://github.com/V0-Visualizer/who-added-this">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="./assets/who-added-this-dark.svg">
      <img src="./assets/who-added-this-light.svg" width="250" alt="Who Added This?!: Remove a track from multiple Spotify playlists at once.">
    </picture>
  </a>
</p>
