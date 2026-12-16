# Leafsort

Sort a crowded Downloads folder from the keyboard. Preview a file, press **→** to keep it or **←** to queue it for Trash. Press **Return** to look inside a folder and **Esc** to pick up where you left off.

**macOS 13+** · **MIT licensed** · [Download source](https://github.com/IsaiahPapa/Leafsort/archive/refs/heads/main.zip) · [Shortcuts](#shortcuts)

## A look inside

| Preview an image | Audition a sound |
|:---:|:---:|
| ![Leafsort previewing the blue Orbit SVG in the sample queue](docs/screenshots/image.png) | ![Leafsort displaying the Glass chime WAV waveform and playback controls](docs/screenshots/audio.png) |
| Tap **B** to switch backgrounds. | Press **P** to play or **A** to autoplay as you sort. |

Both screenshots use the built-in demo. Open [Leafsort.html](Leafsort.html) locally after downloading the source to try a read-only version.

## Install on macOS

With Apple’s free Command Line Tools installed, run these commands in Terminal.

```sh
git clone https://github.com/IsaiahPapa/Leafsort.git
cd Leafsort
bash Install.command
```

Prefer a ZIP? [Download and unzip the project](https://github.com/IsaiahPapa/Leafsort/archive/refs/heads/main.zip) in Downloads, then run `bash "$HOME/Downloads/Leafsort-main/Install.command"`.

The installer builds and signs the app locally, tries to prepare a short WAV without playing it, installs it in ~/Applications/Leafsort Flow.app and opens it. An existing copy is preserved. A repeated install uses a timestamped name. If Terminal says the free Apple Command Line Tools are missing, run `xcode-select --install` and finish that installation first.

The standard build downloads the optional [occt-import-js 0.0.23](https://github.com/kovacsv/occt-import-js) library from the npm registry for shaded STEP models. It checks the archive against the registry's SHA-512 digest, extracts the renderer and license notices, and runs no npm installation scripts. The included renderer is a separate third-party work subject to its own license and the Open CASCADE terms. See the notices under Contents/Resources in a build with the library. If redistributing a build, review those terms and source obligations. To skip the download and use the built-in approximate wireframe viewer, run this instead.

```sh
LEAFSORT_OFFLINE=1 bash "$HOME/Downloads/Leafsort-Flow/Install.command"
```

The app previews your files locally. The demo on launch uses generated samples. The browser demo simulates Trash and uses browser audio and wireframe STEP.

## Try the Mac app

1. Press ⌘O and choose the extracted **Samples** directory. Leave **Flatten subfolders** off.
2. Press Return on **Practice folder** and Return again on **Deeper**. Press P to play the 24-bit chime. Press ↓ to replay.
3. Press Esc to get back to the **Deeper** folder card. Press → to leave it in place and preview **Plate.step**. Try dragging to rotate.
4. Press Esc to return to **Practice folder**. Press ← to queue the folder, then ⌘Z to undo. The Samples directory contains real files. Confirming Trash moves them.
5. Press ⌘O to open Downloads. Press A once to autoplay audio as you advance. Autoplay starts off each time you launch.

## Shortcuts

| Key | Action |
| --- | --- |
| Return | Enter the current folder |
| Esc | Close a panel, exit focus or return to the parent folder |
| Backspace | Return to the parent folder |
| → | Keep the file or leave the folder in place |
| ← | Queue the file or entire folder for Trash |
| ↑ | Move the card to the end of this queue |
| ⌘Z | Undo a decision at the current level |
| ⌘Return | Review queued items from every level |
| P / ↓ | Play or pause / restart playback |
| A | Toggle automatic audio playback |
| F | Filter the current level by extension or folders |
| Space / I | Toggle focus / inspect details |
| [ / ] | Previous / next PDF page |
| B | Change the image background |
| ⌘R / ⌘O | Reveal in Finder / open a folder |
| ? | Show shortcuts |

## Folder decisions

Folders appear first. The count is for immediate contents. Hidden files, packages, links and other skipped items may be counted without being offered individually. Return opens one level. Esc returns to the same folder card. Re-entering it resumes the session. To sort files across a whole tree instead, check **Flatten subfolders** before opening a folder.

**Whole-folder Trash includes every item inside, including hidden files, subfolders, skipped items and files previously marked Keep.** Queueing a parent replaces the individual queue entries beneath it. Undo restores them. Keeping a folder leaves any separately queued children on the review list. If you want to preserve files inside a folder, keep the folder and queue only specific children.

Review shows full relative paths and marks entire folders. Unchecked items remain queued. The Mac confirmation defaults to Cancel. On confirmation, the app asks macOS to move checked items to Trash. It skips entries whose own identity, modification timestamp or size changed. This check does not inspect every descendant. Check folder contents before confirming. Restore moved items using Finder. A successful move clears undo history. Opening another root or quitting clears the in-memory session.

## Preview limits

- Native Mac playback for WAV, AIFF, CAF, MP3 and M4A uses AVAudioPlayer with no app-imposed 32 MiB cutoff. Waveforms are attempted for tracks up to five minutes. Unsupported or damaged files may fail. Small WAVs have an additional browser decoder with PCM and float conversion.
- STEP and STP up to 64 MiB use the optional renderer when available, then a best-effort wireframe for common text STEP edges. Assemblies, splines, units and transforms may be approximate or incomplete. This viewer is for identifying parts. Large or unsupported models may show only a Quick Look thumbnail or no preview.
- STL and OBJ use an interactive mesh viewer. PDFs use PDFKit. Images, text, fonts, ZIP directories and common media have direct previews within size limits. ZIP contents are never extracted. Other types depend on Quick Look.

## Development

From the extracted source folder, run `node Tests/test.js` for the UI and parser tests. Build with `bash "Build and Run.command" --build-only`. Run `Leafsort.app/Contents/MacOS/Leafsort --test-samples` on a clean build to check folder scans, WAV reading and PDFKit. The GitHub Actions workflow builds the offline edition. The build always regenerates the embedded interface from UI/. To refresh the browser copy, run `bash pack.sh > Leafsort.html`.


To refresh the README screenshots on a Mac, run `swift Tests/Screenshots.swift` from the repository root. The capture uses the demo in a WebKit view with no file access bridge.

## License

[MIT](LICENSE) for Leafsort. The optional STEP library has separate terms as described above.
