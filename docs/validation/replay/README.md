# Replaying the waveform case study

These scripts are the reference implementation for the case-study figures, not part of the extension. The published CSVs document the selected results. A full replay needs equivalent local inputs that are not shipped in this repository.

1. Save the tested `modern-waveform.js` from commit `be82d91ad377c33c611167350fbe63646f37bc7d`.
2. For the archived replay, provide the private desktop-analysis export (a JSON array of payloads; the first is Self Aware, with `uri` and `playerDuration` in ms), Pepas's analysis split over six numbered text parts, and the Self Aware geometry export. The Pepas analysis stores each segment as `[start, duration, loudness_start, loudness_max, loudness_max_time, loudness_end]`. The geometry export contains `id`, native `duration` in ms, `bars`, and `stats` rows of `[center_s, envelope_rms_db, envelope_peak_db, pre_smoothing_db, svg_height]`. The fixed indices are specific to these captured recordings.
3. Run the offline replay with Node.js. It checks the analytic fixtures and the captured geometry before writing the intermediate file. Then render with Python, NumPy, Pillow, FFmpeg and FFprobe. The archived Windows run used Segoe UI. The renderer expects the original case-study FLAC names and two private playback logs in the working folder.

```text
node replay-evidence.cjs <pinned-runtime.js> <analysis.json> <pepas-part-prefix> <self-aware-bars.json> <work>/evidence-replay-private.json
python render-evidence.py <work> <local-flac-folder> <output-folder>
```

The renderer expects a `audit-self-live-clock.txt` log with `CLOCK4|track-id|unix-ms|playhead-ms` entries and `audit-self-live-energy.csv` with `unix_ms,frames,mean_square,peak,flags` columns. Raw points and fitted ramps in the private intermediate file are not an audio recording. Do not commit intermediates, source media, account data, or the capture logs. With a new capture, use a distinguishable run label, check input durations and peak mapping, and treat the prior-run assertions as reference checks rather than expected outcomes for a new recording.
