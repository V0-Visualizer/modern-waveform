# Contributing to Modern Waveform

Bug reports, ideas, and small fixes are welcome. For a larger change to the playback bar, open an issue first so we can agree on what it should do.

## Report a bug or suggest a change

Use the [issue templates](https://github.com/V0-Visualizer/modern-waveform/issues/new/choose). For a waveform that doesn't match what you hear, include the Spotify track link and the exact timestamp. Tell us what you saw and expected. If you can, check whether it happens on another track as well. A short screenshot or recording of the interface helps; crop or redact account details and don't attach the song audio.

## Try your changes in Spotify

1. Fork and clone the repo. Create a branch from `main`.
2. Make your change in `modern-waveform.js`. There is no build step.
3. In Spotify, uninstall the Marketplace copy before testing a local copy so the two versions don't run together. Copy the file into the `Extensions` folder under the path printed by `spicetify config-dir`.
4. Run these commands. Repeat the copy and apply steps after editing the file.

   ```sh
   spicetify config extensions modern-waveform.js
   spicetify apply
   ```

To return to the Marketplace version, run `spicetify config extensions modern-waveform.js-` and `spicetify apply`, then install it from Marketplace again.

## Check the change

Run the unit tests from the repo root with Node.js 22 or newer:

```sh
node --test
```

For the optional browser smoke test, install Playwright in your local checkout without adding it to the repo:

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node scripts/smoke-waveform.cjs
```

For changes to drawing or seeking, also test in Spotify Desktop: seek both ways, pause and resume, resize the window, change tracks, and make sure the native bar still works if analysis is unavailable. When changing the height of the bars, compare the same track and timestamp before and after. See [waveform validation](docs/waveform-validation.md) for the distinction between track-level estimates and actual audio measurements.

## Open a pull request

Open the PR against `main`. Describe what changed, why, and how you verified it. A before-and-after screenshot or clip is useful for visual changes. Keep test fixtures synthetic. Do not commit audio files, Spotify analysis payloads, credentials, or personal data.
