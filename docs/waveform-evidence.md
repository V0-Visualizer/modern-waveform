# How closely does Modern Waveform follow the audio?

**In brief:** Modern Waveform is a navigation aid built from Spotify's time-indexed segment analysis. It is not an oscilloscope. In the tested Self Aware passage, a dip already exists in the level we reconstruct from Spotify's reported segments. The nominal playback measurement goes the other way, but that comparison changes direction when the audio windows move. In Pepas, the local file and the drawing both fall, even when the audio windows move.

## 1. Measurement design

| Layer | What we measured |
| --- | --- |
| Spotify Desktop analysis | Segment onset and peak values at the supplied times (reported dB). The [published Spotify schema](https://developer.spotify.com/documentation/web-api/reference/get-audio-analysis) explains the fields; the extension consumes the desktop client's analysis, not that public Web API endpoint. |
| Modern Waveform intermediate | Reconstructed level between Spotify's points, then a pre-smoothing level for each bar window. This is our estimate, not a value Spotify sends. |
| Audio reference | Broadband RMS in dBFS from decoded stereo FLAC; for Self Aware only, a separate Windows process-loopback run of Spotify playback. Neither measures perceived loudness or an isolated instrument. |
| Modern Waveform output | Final shape as full height in the 32-unit SVG coordinate space. The zoom figures plot that height on its own baseline, not a screenshot of the mirrored playback rail. |

The tested renderer is [0.4.16-preview.5 at be82d91](https://github.com/V0-Visualizer/modern-waveform/blob/be82d91ad377c33c611167350fbe63646f37bc7d/modern-waveform.js). We fixed the width to the observed 216 bars and used equal, half-open windows on each native player timeline: 169.741 s for Self Aware and 276.120 s for Pepas. The selected windows are case studies, not random samples. No accuracy rate is inferred.

**How the values are built.** The implementation reconstructs piecewise linear-in-dB ramps. When the end value is not usable, it applies its documented fallback rather than plotting the reported end as an observed audio sample. It integrates linear power over the part of each ramp inside a window, divides by covered duration, and mixes mean power with the window peak's power attenuated by 6 dB: `P_blend = (P_mean + P_peak × 10^(-6/10))/2`. Track-relative scaling and limited local smoothing then map the result to SVG units. The diamonds and circles below are the supplied peak and onset values, not a line through measured samples; the purple ramps are our reconstruction. The two audio rows and the analysis use different measurements even when both are expressed in decibels.

**Audio and alignment.** FFmpeg decoded the local 44.1 kHz stereo FLACs. Each reported FLAC level is `10log10(mean(x²))` with equal weight for both channels and sample-rounded window edges. One Windows Spotify session yielded 48 kHz process-only loopback power packets for Self Aware; packet mean-square was weighted by overlap with each window, excluding timestamp-error packets, with at least 98% summed duration coverage required. Player-to-capture time used a median timestamp offset. This does not calibrate the audio path delay, establish exact sample alignment, or show that the FLAC matches Spotify's master. Playback and the local file therefore remain separate references.

## 2. Whole-track context

![Full-track context and the same nominal FLAC and SVG windows enlarged.](validation/track-overview-and-zoom.png)

The zoom enlarges the same bins; it does not calculate a higher-resolution waveform. Dashes mark each window's boundaries and the narrow glyph is centered in its window. Space between glyphs is not missing audio. The next figures add the source and intermediate layers to those selected windows. A is the earlier window and B is the next one; all deltas are B minus A. The full-track view and each zoom show nominal time alignment, not a proof of sample alignment.

## 3. Self Aware: the dip is present before drawing

![Self Aware from source to SVG: the pre-smoothing estimate falls 9.36 dB, while nominal FLAC and live playback RMS rise.](validation/self-aware-source-to-svg.png)

| Measure | A: 145.380–146.166 s | B: 146.166–146.952 s |
| --- | ---: | ---: |
| Reconstructed envelope peak (dB) | −3.47 | −13.14 |
| Reconstructed envelope RMS-equivalent (dB) | −14.39 | −22.89 |
| Drawing input, before smoothing (dB) | −11.26 | −20.62 |
| Final height (SVG units) | 12.02 | 2.95 |
| Local FLAC RMS, nominal (dBFS) | −10.59 | −9.25 |
| Live Spotify output RMS, nominal (dBFS) | −22.60 | −20.98 |

Analysis covers more than 99.99% of each window. Turning the local smoothing off does not change the estimated levels used for these two heights. Replaying the archived desktop analysis through the pinned code reproduced the observed live run's 19 instrumented bins to the displayed SVG precision, including the dip. A missing analysis segment, the smoothing step, or inverted SVG scaling does not explain this case. That isolates where the dip is already visible in our pipeline; it does not isolate Spotify's analyzer from our reconstruction. This dip is near 2:26, not the separate bass entrance near 2:29.5.

## 4. Pepas: an agreement case

![Pepas from source to SVG: estimated input, nominal FLAC RMS and bar height all fall across the same two windows.](validation/pepas-source-to-svg.png)

Across 168.740–170.018 s and 170.018–171.297 s, local FLAC falls from **−9.69 to −14.76 dBFS**, the pre-smoothing estimate from **−6.15 to −13.11 dB**, and height from **17.59 to 9.86 SVG units**. Live playback output was not measured for this example. This is evidence of a useful seek cue in this passage, not of general waveform accuracy.

## 5. How sensitive is the comparison to time?

![At 21 common offsets Self Aware changes sign; the Pepas FLAC delta remains below zero.](validation/alignment-sweep.png)

Keeping the Spotify analysis and the rendered bars fixed, we moved both audio windows together from −250 to +250 ms, every 25 ms. **Self Aware:** live output delta ranged from −1.89 to +8.75 dB, and FLAC from −2.38 to +7.64 dB. **Pepas:** FLAC stayed negative at all 21 tested offsets (−6.20 to −3.96 dB). These are sensitivity bounds on this tested grid, not estimated latency, confidence intervals, or 21 independent runs. No offset was fitted to make a preferred result match.

## 6. A drawing change we can isolate

![Wake Me Up: preview.5 offline redraw reduces the dip from 3.17 to 1.75 SVG units compared with preview.4's live geometry.](validation/wake-me-up-before-after.png)

Around 1:02, live output RMS varied by about **0.18 dB** over three nominal windows. Preview.4's observed dip was **3.17 SVG units**; applying preview.5's drawing calculation to the same input reduced it to **1.75 units** in offline replay. This shows what that drawing change does without attributing an effect to Spotify. It is not a second live run.

## Evidence and limits

- [Case-study bins](validation/source-to-svg.csv), [offset sweep](validation/alignment-sweep.csv), [earlier selected measurements](validation/selected-measurements.csv) and [contributor checklist](waveform-validation.md).
- Checked the averaging code with a constant-level fixture and an independently integrated linear-in-dB ramp before replaying the archived case. The case values and plotted labels are generated from the same rows.
- No audio files, raw Spotify response dumps, capture logs or account data are included. The archived live observation and local-file comparisons cannot prove a Spotify defect. A stronger test would measure more runs, calibrate the player-to-loopback timing against a known signal, and confirm the same release/master before comparing files.

[Replay scripts and input formats](validation/replay/README.md) document how the archived figures were produced.
