# Jefinity

**Jefinity listens to the preacher and puts the right Bible verse on the screen.**

It is a desktop app for church services. It follows live speech, recognises Bible references and stories, and shows verses, songs, slides and media on a projector or in a live stream.

## Following the preacher

- **Spoken references:** "John three sixteen", "Psalm twenty-three verse one" and references given in pieces.
- **Changes of mind:** "John 3:16... no, sorry, Romans 8:28" moves to the corrected verse.
- **Bible stories:** more than 100 well-known stories, recognised by name ("the prodigal son") or from several of their details. Stories are only suggested; the operator approves them.
- **Live words, offline:** on macOS 26 or newer, the Mac's own speech engine shows words while they are being spoken. Other computers can use Whisper on the same machine.

## vMix, OBS and other streaming software

Everything Jefinity presents can be sent as a 1920×1080 picture, with or without a projector connected:

- **NDI:** install the free [NDI runtime or NDI Tools](https://ndi.video/tools/), start External Output in Jefinity, then in vMix choose **Add Input → NDI → Jefinity**.
- **Web stream:** the External Output panel also gives an address for a browser input, for computers without NDI.

## Getting started

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
git clone https://github.com/NkemJefersonAchia/jefinity-live.git
cd jefinity-live
npm install
npm start
```

## Credits and licence

Jefinity is built on **[AnchorCast](https://github.com/anchorcastapp-team/anchorcastapp)** by Kaitam Technical LLC, which is free, open-source software under the MIT licence. AnchorCast provides the foundation: projection, songs, themes, the presentation editor, the timer, recording and the remote-control server. The first commit in this repository is that import; everything after it is the work on Jefinity.

This project keeps the same [MIT licence](LICENSE) and the original copyright notice. It is an independent project, not endorsed by Kaitam Technical LLC. See also the [disclaimer](DISCLAIMER.md).

NDI® is a registered trademark of Vizrt NDI AB. The NDI runtime is not included here.
