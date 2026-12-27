# Jefinity

**Jefinity listens to the preacher and puts the right Bible verse on the screen.**

It is a desktop app for church services. It follows live speech, recognises Bible references and stories, and shows verses, songs, slides and media on a projector or in a live stream.

![The main window and Settings, in light and dark](screenshots/desktop.jpg)

## Contents

[What it does](#what-it-does) · [Getting started](#getting-started) · [Speech recognition](#speech-recognition) · [vMix and OBS](#vmix-obs-and-other-streaming-software) · [Phone remote](#phone-remote) · [Shortcuts](#keyboard-shortcuts) · [How it works](#how-it-works) · [Tests](#tests) · [Current limits](#current-limits) · [Credits](#credits-and-licence)

## What it does

### Follows the preacher

- **Spoken references:** "John three sixteen", "Psalm twenty-three verse one" and references given in pieces.
- **Changes of mind:** "John 3:16... no, sorry, Romans 8:28" moves to the corrected verse.
- **Bible stories:** more than 100 well-known stories, recognised by name ("the prodigal son") or from several of their details. Stories are only suggested; the operator approves them.
- **Live words, offline:** on macOS 26 or newer, the Mac's own speech engine shows words while they are being spoken. Other computers can use Whisper on the same machine.
- **You stay in control:** in Manual mode nothing reaches the screen until you send it. Auto mode sends clearly detected verses by itself.

### Runs the service

- Bible search with preview before going live
- Song library, lyrics search and import
- Slides, images, video and presentations
- Service schedule, countdown timer, alerts and logo
- Sermon transcript, notes and history

### Looks and feels like a native app

- Light and dark appearance that follow the system
- One set of design tokens for every colour, text size and corner ([theme.css](src/renderer/css/theme.css))
- Keyboard focus, screen-reader labels, AA text contrast and reduced-motion support

## Getting started

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
git clone https://github.com/NkemJefersonAchia/jefinity-live.git
cd jefinity-live
npm install
npm start
```

**Add the King James Version.** The Bible text is not stored in this repository. In the app, open **Settings → Bible Versions → Download Bible** and download it once; it is free and then works offline. You can also upload your own `kjv.json` there.

## Speech recognition

Choose the source under **Settings → Audio & AI**.

| Source | Internet | Notes |
|---|---|---|
| Mac speech engine | No | macOS 26 or newer. The included helper is built for Intel; on Apple silicon run `native/macos-speech/build.sh` |
| Whisper | No | Run `setup_whisper.sh` (Mac) or `setup_whisper.bat` (Windows) once |
| Deepgram | Yes | Needs your own API key |
| OpenAI | Yes | Needs your own API key |

An Anthropic API key is optional. It adds AI verse detection and sermon notes. Keys are entered in Settings and are never part of this repository.

## vMix, OBS and other streaming software

Everything Jefinity presents can be sent as a 1920×1080 picture, with or without a projector connected:

- **NDI:** install the free [NDI runtime or NDI Tools](https://ndi.video/tools/), start External Output in Jefinity, then in vMix choose **Add Input → NDI → Jefinity**.
- **Web stream:** the External Output panel also gives an address for a browser input, for computers without NDI.

The Mac NDI sender included here is built for Intel. On Apple silicon, install `node-addon-api` and run `ndi-addon/build-mac.sh`. On Windows, build it with `ndi-addon/build-ndi.bat`.

## Phone remote

Open the address shown by the app on a phone on the same Wi-Fi and enter the PIN. The remote shows what is on screen and controls scripture, songs, media and slides. Different PINs give different roles.

![The phone remote](screenshots/phone-remote.jpg)

## Keyboard shortcuts

Use Cmd on a Mac and Ctrl on Windows.

| Action | Keys |
|---|---|
| Send the preview live | Enter |
| Go live | Cmd/Ctrl + L |
| Next or previous item | Cmd/Ctrl + → or ← |
| Clear the display | Cmd/Ctrl + Backspace |
| Open the projection | Cmd/Ctrl + P |
| Song Manager | Cmd/Ctrl + M |
| Bible Manager | Cmd/Ctrl + B |
| Settings | Cmd/Ctrl + , |

## How it works

```mermaid
flowchart LR
  Mic[Microphone] --> Speech[Speech engine]
  Speech -->|live words| Refs[Reference grammar]
  Speech -->|live words| Stories[Story recognition]
  Refs --> Detect[Detections]
  Stories --> Detect
  Detect -->|operator or Auto mode| Live[Live display]
  Remote[Phone remote] --> Live
  Live --> Projector
  Live --> NDI[NDI and web stream]
```

| Path | What it holds |
|---|---|
| `src/main.js` | Electron main process: windows, projection, servers |
| `src/native-speech.js`, `native/macos-speech/` | The Mac speech engine and its Swift helper |
| `src/offline-speech.js`, `whisper_server.py` | Offline speech with Whisper |
| `src/output-window.js`, `ndi-addon/` | NDI and web stream output |
| `src/remote/` | The phone remote |
| `src/renderer/js/scripture-references.js` | Turning spoken words into references |
| `src/renderer/js/bible-stories.js` | Bible story recognition |
| `src/renderer/css/theme.css`, `components.css` | Design tokens and shared components |
| `scripts/test-*.cjs` | Tests |

Built with Electron, plain JavaScript, HTML and CSS, Swift, C++ and Python.

## Tests

```bash
node scripts/test-live-detection.cjs
node scripts/test-spoken-phrases.cjs
node scripts/test-offline-speech.cjs
node scripts/test-native-speech.cjs
node scripts/test-theme.cjs
```

These cover verse detection, corrections and fast or slow speech, offline sentence splitting, the Mac helper, and colour contrast. The older presentation and PDF suites that came with AnchorCast (`test-presentation-persistence.cjs`, `test-bundled-pdf.cjs`) have known failures.

## Current limits

- **Registration:** Remote Control and extra Bible translations still ask for registration, and the registration email service is not set up in this version, so they cannot be unlocked yet.
- **NDI:** the output has not been tested with a real vMix setup yet.
- **Installers:** there are no ready-made downloads. Run the app from source as shown above.
- **Accuracy:** speech recognition makes mistakes. Keep an operator at the computer during a service.

## Credits and licence

Jefinity is built on **[AnchorCast](https://github.com/anchorcastapp-team/anchorcastapp)** by Kaitam Technical LLC, which is free, open-source software under the MIT licence. AnchorCast provides the foundation: projection, songs, themes, the presentation editor, the timer, recording and the remote-control server. The first commit in this repository is that import; everything after it is the work on Jefinity.

This project keeps the same [MIT licence](LICENSE) and the original copyright notice. It is an independent project, not endorsed by Kaitam Technical LLC. See also the [disclaimer](DISCLAIMER.md).

NDI® is a registered trademark of Vizrt NDI AB. The NDI runtime is not included here.
