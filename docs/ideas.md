# Consolidated Keys & Frequencies: visualizer ideas and improvements

Written Dec 16 2026 (when the program was still called Harmony Lens) for Alex's ask to research visualizer ideas, brainstorm boldly, and suggest improvements. Alex plans to build most of these and pick between them in Settings, so nothing good is cut; ideas are grouped the way a Settings menu could group them, and each carries a rank (1 = build first).

Rules every idea keeps: one HTML file, opens in Chrome/Edge on the CKF PC, nothing installed, no admin, small network footprint (Bitdefender EDR on that machine). The Spotify data and pre-rendering work belongs to the other build thread; ideas that need Spotify data say so and simply consume what that thread provides.

Marks used:
- **[read]** I read it on the linked page.
- **[search]** the link only came up in a search result; I didn't open it.
- **[inferred]** my own judgement, not from a source.
- Effort in one HTML file: **S** (an evening, under ~200 lines), **M** (a day or two), **L** (several days or a library to inline).

## Status in this repo (Dec 20 2026, app/index.html at 1.1.1)

Built as views: Big screen (idea 1), Camelot wheel (2), DJ waveform (8), Song map (4), Harmony weather (original 1), Fingerprint (original 3), alongside the six earlier views (Keyboard, Pitch clock, Function flow, Progression map, Tension, Note waterfall). Camelot codes and a screen wake lock are in.

Not built yet, among others: Tonnetz flythrough, ghost of the next song, beat/tempo pulse, energy meter, self-similarity matrix, spiral array, DFT dials, Milkdrop-style ambient, the key-profile setting, and the AudioWorklet and Google Fonts fixes (the app still uses ScriptProcessor and loads Google Fonts).

The "Improvements" section below was written against Harmony Lens v3; line numbers there refer to that file, not to app/index.html.

---

## Top 12, ranked

| # | Idea | Settings group | Effort |
|---|------|----------------|--------|
| 1 | Big-screen readout (key + Camelot, chord, numeral, BPM, energy) | Stage | S |
| 2 | Camelot wheel with this song and the next queued song | Stage | S |
| 3 | Song map strip: sections and intensity across the song | Song memory | M |
| 4 | DJ-style 3-band colour waveform with chord labels and beat grid | DJ | M |
| 5 | Energy meter 1-10 | DJ | S |
| 6 | Beat and tempo pulse | DJ | M |
| 7 | Self-similarity matrix (song repetition picture) | Song memory | M |
| 8 | Harmonic fingerprint per song | Original | M |
| 9 | Harmony as weather | Original | M |
| 10 | Spiral array 3D (Chew) | Theory | M |
| 11 | DFT "coefficient spaces" (diatonic / triadic / whole-tone dials) | Theory | S |
| 12 | Milkdrop-style ambient shader background tinted by key | Ambient | L |

---

## Group: Stage (readable from across the warehouse)

### 1. Big-screen readout [rank 1, S]
- **Shows:** key in standard and Camelot (e.g. "A minor · 8A"), current chord very large, Roman numeral, next chord (look-ahead already has it), BPM, energy 1-10. Nothing else.
- **Why here:** the existing panel text is 11-17 px; a TV 40+ ft away in a 30-40 ft-tall space needs ~15% of screen height per line [inferred]. This is the mode that will actually be on most of the day.
- **Build:** one full-viewport DOM layout, text sized in `vh`, updated only when values change.
- **Source:** coordinator's suggestion; Camelot codes per the wheel rules at [dj.studio Camelot guide](https://dj.studio/blog/camelot-wheel) [read].
- Note: v3 has zero Camelot labels today (checked the file). Add a notation setting: Standard / Camelot / both. Open Key (Traktor's "1m/1d") is another common notation [inferred].

### 2. Camelot wheel, now and next [rank 2, S]
- **Shows:** the 24-key clock (minor inner ring A, major outer ring B, clockwise = up a fifth) [read, dj.studio]. Current song's key lit; when Spotify data gives the next queued track, its key shows as a hollow marker, and the arrow between them is labelled with the move type: Same, ±1, A↔B, Energy boost (+2), Diagonal, Jaw's mix (+7), Mood change [read, dj.studio]. Colour the arrow green / amber / red for smooth / "changes the feel" / clash (DJ.Studio uses those labels) [read].
- **Why here:** Alex's Spotify shows Camelot keys; this makes the queue's harmonic flow visible.
- **Build:** canvas, reuses the circle-of-fifths drawing. Needs next-track key from the Spotify thread.
- **Extra:** "Key path of the day": every song heard today drawn as a route around the wheel.
- **Sources:** [dj.studio](https://dj.studio/blog/camelot-wheel) [read]; [Mixed In Key workflows](https://mixedinkey.com/workflows/how-to-use-the-camelot-wheel/) [search]; [LANDR](https://blog.landr.com/camelot-wheel) [search].

### 3. Clock / idle screen [S]
- When nothing plays: time, today's most-heard key and chord, songs heard today. Stops the screen looking broken between songs [inferred].

---

## Group: Song memory (whole-song pictures)

### 4. Song map strip [rank 3, M]
- **Shows:** one horizontal bar for the whole song: sections (intro / verse / chorus-like blocks found by repetition), coloured by key/chord family, height = intensity. Live songs grow left to right; files and Spotify-pre-rendered songs show complete up front.
- **How:** chroma self-similarity + Foote novelty. Slide a checkerboard kernel along the matrix diagonal; peaks are section boundaries; small kernel = short-scale changes, big kernel = section scale; use adaptive threshold and a minimum gap [read, FMP]. Repeated sections show as diagonal stripes, steady sections as blocks [read, FMP].
- **Live caveat:** the last L frames of a novelty curve are unreliable until later audio arrives [read, FMP's zero-padding note + inferred], so live boundaries land a few seconds late. Look-ahead or Spotify section data hides that.
- **Sources:** [FMP: self-similarity](https://www.audiolabs-erlangen.de/resources/MIR/FMP/C4/C4S2_SSM.html) [read], [FMP: novelty segmentation](https://audiolabs-erlangen.de/resources/MIR/FMP/C4/C4S4_NoveltySegmentation.html) [read].

### 5. Self-similarity matrix view [rank 7, M]
- **Shows:** the song as a square picture; bright diagonal lines mean "this part repeats that part". Choruses pop out as a pattern of parallel stripes [read, FMP].
- **Build:** downsample chroma (e.g. 2 frames/s), store N×N for a 5-min song = 600×600 floats, fine. Downsampling by H cuts cost ~H² [read, FMP].

### 6. Keyscape / wavescape triangle per song [M]
- **Shows:** a triangle whose bottom row is short windows across the song and whose tip is the whole song, so you see local key at every time scale [read: midiVERTO paper's description of wavescapes]. Colour = key (or DFT phase); opacity = how strongly [read, midiVERTO].
- **Sources:** [Sapp keyscape gallery](https://ccrma.stanford.edu/~craig/keyscape) [read, gallery only]; [Wavescapes abstract](https://infoscience.epfl.ch/record/291958) [read]; [midiVERTO paper](https://arxiv.org/abs/2203.13158) [read].

### 7. Song structure panel set [M]
- Savelsberg's web app shows six modules per song: repetitive structure, tempo over time, timbre segments, timbral events, tonality changes, chord structure [read]. A good template for a "Song report" screen after each song.
- **Source:** [JobSavelsberg/music-structure](https://github.com/JobSavelsberg/music-structure) [read].

---

## Group: DJ

### 8. 3-band colour waveform [rank 4, M]
- **Shows:** scrolling waveform coloured by band: lows (kick, bass), mids (vocals, synths, snare), highs (cymbals) [read, Digital DJ Tips]. Add chord names along the top and beat ticks.
- **Why here:** instantly readable "drop coming" picture; with pre-rendered Spotify/file data the upcoming 10 s can be drawn ahead of the playhead like DJ software.
- **Build:** three band energies per frame from the existing FFT; draw columns. Serato can recolour by EQ setting [read]; ours could recolour by chord instead (novel).
- **Sources:** [Digital DJ Tips: reading waveform colours](https://www.digitaldjtips.com/?p=2475091) [read]; [Serato EQ-coloured waveforms](https://serato.com/latest/blog/18238/learn-eq-colored-waveforms) [search].

### 9. Energy meter 1-10 [rank 5, S]
- Mixed In Key's scale: 1-2 chill, 3-5 low-medium, 6-7 danceable, 8-10 peak; high-frequency content (hi-hats, sharp synths) and arrangement intensity raise it; the formula isn't published [read].
- **Ours [inferred]:** loudness (LUFS-ish) + high-band share + onset density, normalised over the last few songs. Show as a big 1-10 number and a song-long line.
- **Source:** [Mixed In Key energy level](https://mixedinkey.com/workflows/use-energy-level-detection/) [read].

### 10. Beat and tempo pulse [rank 6, M]
- **Shows:** BPM, a beat dot / flash, bar counter (1-2-3-4), and chords snapped to beats.
- **Build options:** `realtime-bpm-analyzer` is dependency-free, Apache-2.0, uses an AudioWorklet and emits BPM / BPM_STABLE events, works on live streams [read]. Or own spectral-flux onset + autocorrelation (~150 lines) [inferred]. Spotify tempo from the other thread can seed it.
- **Sources:** [realtime-bpm-analyzer](https://www.npmjs.com/package/realtime-bpm-analyzer) [read]; [BeatViewer](https://www.github.com/ychalier/beatviewer) (Python, real-time onsets/tempo/beats, GPL) [read, idea only].

### 11. Pro spectrum analyzer [S-M]
- Octave-band bars, LED-segment look, radial and mirror modes, peak hold, A/C weighting [read, audioMotion-analyzer]. Also useful for Alex's EQ tuning of the Bose stacks.
- audioMotion-analyzer is ~25 kB ESM but **AGPL-3.0** [read]; fine for personal use, but writing our own (~200 lines) avoids the licence question [inferred].
- **Source:** [audioMotion-analyzer](https://npmjs.com/package/audiomotion-analyzer) [read].

---

## Group: Theory (the heart of the program; these deepen it)

### 12. Spiral array 3D [rank 10, M]
- **Shows:** pitches on a helix, a quarter turn per fifth, so vertical neighbours are major thirds; chords and keys sit inside as "centres of effect" (weighted averages of their notes); keys are built from I, IV, V [read, Wikipedia]. The live centre of effect wanders; modulations are visible as it moves to another key's point. Chew's MuSA.RT did this in real time [read].
- **Build:** WebGL or a hand-rolled 3D projection on canvas (no library).
- **Sources:** [Spiral array model](https://en.wikipedia.org/wiki/Spiral_array_model) [read]; [MuSA.RT](https://infolab.usc.edu/imsc/research/project/musart/musart.pdf) [search].

### 13. DFT coefficient dials [rank 11, S]
- **Shows:** six unit-circle dials, one per Fourier coefficient of the 12-note chroma; a dot moves inside each. Coefficient 5 tracks diatonic scales and modulations, 4 lights on diminished sevenths, 3 on augmented / hexatonic [read, midiVERTO]. Chroma is L1-normalised so dots stay inside the circle [read].
- **Build:** a 12-point DFT per frame: trivial. Labels in plain words ("how diatonic", "how triadic").
- **Source:** [midiVERTO](https://ar5iv.arxiv.org/html/2203.13158) [read]. midiVERTO itself takes MIDI only [read]; ours would be the audio version.

### 14. Newton colour keyboard option [S]
- Chord Colourizer colours each note by Newton's colour wheel and drives LEDs; it uses CQT chroma with confidence gating [read]. Offer "Colour scheme: Fifths (current) / Newton / Scriabin / colour-blind safe" [inferred for the last two].
- **Source:** [Chord Colourizer, arXiv 2510.10173](https://arxiv.org/abs/2510.10173v1) [read].

### 15. Music Animation Machine scroll [S]
- Malinowski's moving bar-graph score [read]: notes as bars scrolling past a "now" line. v3 already keeps note columns (notesBuf), so this is mostly drawing [read in v3 code].
- **Source:** [The Marginalian on the Music Animation Machine](https://www.themarginalian.org/index.php/2010/11/09/stephen-malinowski-music-animation-machine/) [read].

### 16. Fretboard view [S]
- Guitar and bass necks with chord tones lit and the bass note marked [inferred]. Many listeners read frets better than keys.

### 17. Next-chord prediction [S]
- v3's Progression map already counts which chord follows which. Turn that into "probably next: IV (62%)" and score hits [inferred].

---

## Group: Ambient / eye candy

### 18. Milkdrop presets steered by harmony [rank 12, L]
- Butterchurn is a WebGL 2 Milkdrop, MIT licensed, API `createVisualizer`, `connectAudio`, `loadPreset(preset, blendSeconds)` [read]. Packaged as ES modules with a build step [read]; inlining it plus a few presets into one file is doable but large [inferred].
- **Novel twist [inferred]:** pick presets by harmony: calm presets in major/diatonic stretches, wilder ones when tension rises, preset change on each section boundary, blend time = one bar.
- **Sources:** [butterchurn](https://github.com/jberg/butterchurn) [read]; [projectM](https://github.com/projectM-visualizer/projectm) [search].

### 19. Own shader backgrounds driven by note bands [M]
- Clubber's approach: bin energy into MIDI notes instead of linear FFT bins, define bands as note-range × power windows, "snap" smoothing (fast rise, slow fall) for kicks, adaptive thresholds, outputs straight into shader uniforms [read]. Write ~5 GLSL fragment shaders (plasma, tunnel, starfield, liquid stone) tinted by the key's hue.
- **Sources:** [Clubber](https://npmjs.com/package/clubber) [read]; [Shadertoy-style audio texture example](https://gist.github.com/soulthreads/2efe50da4be1fb5f7ab60ff14ca434b8) [search].

### 20. Spotify-synced visual timing [needs Spotify thread]
- Kaleidosync is the known open-source Spotify-synced visualizer [search]. Whatever beat/section timing the other thread can get feeds ideas 4, 8, 10, 18.
- **Source:** [kaleidosync](https://awesome.ecosyste.ms/projects/github.com%2Fzachwinter%2Fkaleidosync) [search].

---

## Original ideas (bold, experimental)

B = buildable in one HTML file now. S = stretch (needs data, hardware, or a lot of work).

Alex liked (Dec 16): harmony as weather, Tonnetz flythrough, fingerprint art, ghost of the next song.

1. **Harmony as weather [B, M].** The screen is a weather map. Key = climate zone colour; each chord is the day's weather (tonic = clear, dominant = gathering clouds, diminished = lightning); tension is barometric pressure drawn as isobars; a modulation sweeps across as a front with a labelled line ("Front: G major → E minor"). Cadences break the storm. (Coordinator's seed.)
2. **Tonnetz flythrough [B, L].** The song's chord path is a 3D road through the Tonnetz; the camera flies along it; upcoming chords (look-ahead / Spotify) are the road ahead in fog. Loops in the progression become literal loops of road. (Coordinator's seed.)
3. **Harmonic fingerprint art [B, M].** At the end of each song, generate one deterministic image from its key and chord history (e.g. a radial plot: angle = time, radius = fifths distance from tonic, colour = chord). Songs heard becomes a gallery wall. (Coordinator's seed.)
4. **Ghost of the next song [B once Spotify gives queue + key, M].** 20 s before the current song ends, the next song's key, tempo and Camelot position fade in as a translucent layer; when it starts, the ghost becomes solid. (Coordinator's seed.)
5. **Song barcodes [B, S].** Each song as a thin barcode of chord colours, one bar per beat. Songs heard becomes a shelf of barcodes; songs whose chord-transition matrices are similar sit next to each other (cosine similarity). Stretch variant: print a song's barcode label on the CKF label printer (that's Alex's step to approve, not automatic).
6. **Gravity harmony [B, M].** Notes are particles; the tonic is a sun; chord tones are planets with gravity; non-chord tones drift. A modulation literally moves the sun and the whole system re-orbits.
7. **Cadence fireworks [B, S].** Authentic cadence = full burst; plagal = slow bloom; deceptive cadence = a rocket that fizzles sideways; half cadence = a burst that freezes mid-air until resolved.
8. **Voice-leading string art [B, S].** Each voice is a coloured string across time; strings bend by the semitones they move; smooth voice leading looks like silk, big leaps look like snapped wire.
9. **Mode as daylight [B, S].** Background brightness follows the mode lens: Lydian brightest, Ionian day, Mixolydian late afternoon, Dorian dusk, Aeolian night, Phrygian midnight, Locrian eclipse.
10. **Key terrain [B, M].** A 3D landscape: x = circle of fifths, y = time, height = key score. The music walks along the ridge; modulations are mountain passes.
11. **Bridge planner [B, S].** Given the current key and the next queued key (Camelot), show the pivot chords both keys share, ranked, so you can see how a smooth transition would be built.
12. **Crew game: guess the next chord [B, S].** The app predicts (idea 17), shows the top 3, then reveals; keeps a running score of "the app vs the song". Songs that fool it are the interesting ones.
13. **Daily harmony report [B, S].** End of shift: most common key, longest loop heard, most surprising chord, today's Camelot path, songs that modulated. Saved locally.
14. **Room vs source [S].** With a measurement mic on the UMC404HD input, compare what the speakers produce in the warehouse with the captured system audio: show the reverb tail and which bands the room swallows. Turns the visualizer into a tuning tool for the Bose stacks. (Needs a mic; no install.)
15. **Light the warehouse [S].** Send key colour and beat to DMX or LED strips through Web Serial from Chrome. No install, but needs hardware and is a new device on an EDR machine, so ask first.
16. **Ask Big Bertha [S].** Send each song's chord summary to the local Ollama model at home for a one-line plain-English commentary ("a I-V-vi-IV loop with a borrowed iv at the bridge"). Needs a network path from work to home, which the Bitdefender rule argues against; listed for completeness.
17. **Harmony time-zoom [B, M].** One continuous zoom: scroll from "this chord" to "this phrase" to "this song" to "today", each level re-summarising (chord → loop → key → Camelot path).

### Maybe (low priority)
- **Slab Yard [B, M].** A stone yard seen from above; each chord drops in as a slab whose veining comes from that moment's chroma; colour by Camelot. Alex's concern (a guess, not tested): too many chords at once could overwhelm a viewer. Calmer form if built: only the last ~8 chords stay on the floor, older slabs fade out, and a repeated chord stacks onto its existing slab instead of adding a new one, so a 4-chord loop stays 4 slabs getting taller.

---

## Improvements (from reading Harmony Lens v3)

Performance (CKF PC is an OptiPlex 5060, likely on integrated graphics [inferred]):
1. **renderKey runs every animation frame** and on each call sets `--key` and `--keyInk` on `:root` (forces a whole-page style recalculation) and rebuilds the scale-degree bars and key-ranking HTML with `innerHTML` [read, lines ~1275-1293]. Update only when the key or values change, or at ~4 Hz.
2. **frame() redraws every panel every frame** (circle, Tonnetz, chromagram, now-panel, key, strip, up-next, view) [read]. Skip panels that are hidden or off-screen (e.g. when the Views card is full screen) and cap static panels at 10-15 fps.
3. **ScriptProcessorNode** drives analysis [read]; it's deprecated and runs on the main thread. Move to an AudioWorklet loaded from a Blob URL [inferred: should work from file://; test].
4. Canvas sizing caps DPR at 2 [read]; on a 4K TV add a "performance" setting to cap at 1.

Big screen and usability:
5. **No Screen Wake Lock** [read: none in file]. Add `navigator.wakeLock.request('screen')` while listening so the TV doesn't sleep.
6. **Canvas text is fixed 11-17 px** [read]. Scale fonts with canvas size and add a "viewing distance" setting.
7. **Only one keyboard shortcut (F)** [read]. Add 1-9 for views, Space to pause, arrows to cycle, and an **auto-cycle** setting (change view every N seconds or on each section boundary).
8. **Settings are scattered** (row order, chord tier, key lock, look-ahead, song filter, theme) [read]. One Settings drawer with named presets ("Warehouse", "Study") and export / import as JSON.
9. **Kiosk option** for the app shortcut (`--kiosk` with Edge/Chrome) [inferred]. Capture still needs a click each launch (browser rule) [inferred], so make that the one big button.

Accuracy:
10. **Key uses Krumhansl-Kessler only** [read in v3 notes]. Add a profile setting: EDMA (built from electronic dance music, usually beats Shaath), bgate (Beatport median), Krumhansl (fine for pop), Temperley (classical, strong in minor) [read, Essentia docs]. Or score all and vote. Spotify's key (other thread) can act as a prior.
11. Show **Camelot** next to every key name (0 occurrences today) [read].
12. **Percussion suppression** before chroma (median-filter harmonic/percussive split on the spectrogram) should steady chords in drum-heavy tracks [inferred; not sourced].
13. **Truth log for tuning**: a "mark wrong" button that saves time, detected chord and key; later compared with Spotify's key or Alex's notes. Gives real-music accuracy data, which nothing has yet.

Look and robustness:
14. **Fonts load from Google Fonts** [read, line 10]. On the work network that's an outside request every launch and fails offline; embed a small subset or fall back to system fonts.
15. Colour-scheme setting including a colour-blind-safe palette [inferred].
16. drawView logs only the first error and then fails silently [read]. Show a small "view error" badge so a broken view is visible.

---

## Sources not opened (search hits worth a look)
- [TonnetzViz](https://github.com/cifkao/tonnetz-viz) (MIDI only) [search]
- [JazzVis](https://jazzvis-web.onrender.com/) [search]
- [Chew & François, MuSA.RT paper](https://kclpure.kcl.ac.uk/ws/files/266871545/ChewFrancois-MM03-957013.957106.pdf) [search]
- [Sapp, visual hierarchical key analysis](https://esf.ccarh.org/254-old/254_LiteraturePack1/Sapp_VisualHierKeyAnal05.pdf) [search]
- [O'Brien & Lerch, genre-specific key profiles](https://musicinformatics.gatech.edu/wp-content_nondefault/uploads/2015/09/O'Brien_Lerch_2015_Genre-Specific%20Key%20Profiles.pdf) [search]
