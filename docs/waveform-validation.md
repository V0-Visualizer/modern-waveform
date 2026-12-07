# Waveform release-candidate validation

For annotated full-track, zoomed, and live examples, see [the waveform evidence report](waveform-evidence.md).

The bars, current position and native seek rail all use the player clock. A shorter playable duration clips the recording analysis; it must not shift the audio features earlier or later relative to the seek control.

- Unit tests: `node --test`.
- Browser smoke: `node scripts/smoke-waveform.cjs` with Playwright and Chromium available. Set `PW` to an absolute module path to reuse an existing Playwright installation.
- Desktop smoke: select a Spotify track where the playable duration differs from the catalog duration. Seek to a known change in level, pause and resume, resize during playback, drag both directions and switch tracks. The highlight and the feature must stay on the native seek timeline.
- Local reference checks compared aggregate FLAC levels to the bars for Pepas, Self Aware, Song 2 and Exit Music, at 96, 144, 216 and 260 bins. No audio, cached Spotify payloads, or user data are checked in.

Spotify analysis is a full-track estimate of overall level, not raw audio or a bass meter. An interval with no measured analysis is not painted. If the provider has no supported analysis, the native seek bar remains available.

## Contrast follow-up (0.4.15)

The display curve is monotonic (power 1.2) and uses a little more of the existing SVG height. No time window, seek mapping, fallback, or audio data source changed.

For a local side-by-side, decode the four stereo FLACs without changing the sample rate. Compute PCM min/max and broadband RMS in exact time bins, clipped to the measured native seek extent. Render main (4cd885f), 0.4.14 (fd8fc6a), and the new candidate from identical Spotify segment payloads. Render Waveform Playback Bar from its own canvas renderer in an offline harness, with the same native duration. Compare at 86, 128, 216, and 260 bins. Compare the mean visual height for FLAC RMS percentiles 40–62 and 80–98, and track the whole-song Pearson correlation separately.

The middle-to-high height gap increased on all four reference tracks (roughly 20–26%). Whole-track linear correlation remains substantially closer to the audio file than main; it is slightly lower than 0.4.14 on some tracks because of the curved display scale. These are reference tracks, not a general guarantee of perceptual loudness accuracy.


## Accuracy of visible bars (0.4.16 previews 3 and 4)

Read bar height as an estimate of overall level over the time interval it covers. Compare quiet and loud passages within the same recording using the native player clock. Track-relative scaling limits comparisons across recordings.

On Windows Spotify, three tracks outside the four FLAC references were checked with preview.3: Coldplay's *Yellow*, The Weeknd's *Blinding Lights* and The Killers' *Mr. Brightside*. For each track, six playback windows were sampled with the Windows peak meter for the Spotify session. In all 16 within-track pairs whose median peak levels differed by at least 1 dB, the window with the higher peak level also had taller bars on average. Preview.4 uses the same height calculation. This small check measures level ordering. Perceived loudness and the prominence of individual instruments require separate evidence.
