# How closely does Modern Waveform follow the audio?

Modern Waveform is a guide to the louder and quieter parts of a track. It draws from Spotify's **segment analysis**, not from the audio samples. You can use it to find a section when seeking, but one short dip or bass entrance may not look the way it sounds.

## What Spotify provides, and what the extension does

[Spotify's published analysis schema](https://developer.spotify.com/documentation/web-api/reference/get-audio-analysis) describes timed segments with estimated loudness values. The extension reads analysis exposed by Spotify Desktop; it does not call the public Web API endpoint. It uses segment timing, start and peak levels, time to peak, and an end level when usable.

The extension estimates how level changes between those points and combines the estimates into equal time bins along Spotify's seek bar. Short peaks contribute to the height, but height is scaled relative to the track and small isolated changes can be softened. A bar's height is **not** a dBFS reading, a sample-by-sample waveform, or a measurement of the bass, vocals, or drums alone. If analysis is unavailable, the native seek bar remains usable.

## 1. A full track and the same bins up close

![Full-track and zoomed views for Self Aware and Pepas, showing aligned FLAC RMS and Modern Waveform heights.](validation/track-overview-and-zoom.png)

The upper line is broadband RMS from the local FLAC. The bars are an offline redraw of 0.4.16-preview.5 from Spotify analysis. Each track uses 216 bins across its playable duration. The zoom panels magnify the **same bins**, not a higher-resolution recalculation. In the zoomed view, a FLAC step is the RMS of the entire window between two dashed boundaries, not a sample taken at the center. The blue glyph is centered in that same window; its side spacing does not indicate missing audio. The shaded region covers both complete adjacent windows being compared. The two zoom panels share the same dBFS scale and the same, separate 0 to 32 SVG-unit scale.

In **Pepas**, the FLAC RMS drops from −9.69 to −14.76 dBFS across the bins centered at 2:49.38 and 2:50.66, and the extension height drops from 17.59 to 9.86 SVG units. That is a useful navigation cue, not a guarantee that every bar follows the file.

## 2. A closer look at Self Aware on live Spotify

![Three adjacent bars show a narrow dip in extension height, while the nominal live output RMS rises. A timing check shows the direction can change.](validation/self-aware-live.png)

At the short dip near **2:26.6**, the first two bins each span about 0.786 seconds (145.380–146.166 s and 146.166–146.952 s).

| Quantity | First bin | Second bin |
| --- | ---: | ---: |
| Peak of the envelope reconstructed from Spotify analysis | −3.47 dB | −13.14 dB |
| Extension height | 12.02 SVG units | 2.95 SVG units |
| Live Windows Spotify output RMS, nominal alignment | −22.60 dBFS | −20.98 dBFS |
| Local FLAC RMS, nominal alignment | −10.59 dBFS | −9.25 dBFS |

The dip already exists in the estimate before the small-reversal correction. The analysis covers essentially both entire bins, and that correction changes neither height. In one live Windows run, process-only loopback captured short-window power from Spotify playback while a temporary diagnostic recorded player time and the extension's actual geometry. The nominal live comparison is **+1.63 dB**. Using the same capture but moving both measurement windows 250 ms earlier gives **−1.89 dB**; moving them 250 ms later gives **+8.75 dB**. The nominal FLAC comparison (+1.34 dB) also changes direction when moved 250 ms earlier (−2.38 dB).

These shifts are sensitivity tests, **not** measured latency or evidence that any specific offset is correct. The local file is not known to be the same master or sample-aligned with the stream. The player timestamps and Windows audio packets share an estimated clock mapping; its stability is not proof of zero output latency. This run confirms a visible dip, and where it enters the drawing pipeline, but does not establish that Spotify incorrectly analyzed its stream.

## 3. A drawing change we can isolate: Wake Me Up

![Wake Me Up: live output RMS stays nearly level in three adjacent windows; a redraw with preview.5 reduces the dip seen in preview.4.](validation/wake-me-up-before-after.png)

Around **1:02**, live output RMS varied by about **0.18 dB** across three nominal windows, while preview.4's drawn dip was **3.17 SVG units**. Replaying the same analysis-derived inputs through preview.5's drawing calculation reduces that dip to **1.75 units**. Preview.4 geometry was observed in the live client; preview.5 in this figure is an offline redraw, not a second live capture. Holding the input fixed isolates what the drawing change does.

See [the selected measurements](validation/selected-measurements.csv) and [the test checklist](waveform-validation.md). This report uses selected examples, not a representative accuracy score. No audio files, raw Spotify analysis responses, or account data are included.
