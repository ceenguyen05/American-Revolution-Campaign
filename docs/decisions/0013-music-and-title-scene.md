# ADR 0013: Music style and title-screen scene (user decisions D-26, D-27, D-30)

Date: 2026-12-03. Status: accepted (user answered by multiple choice).

## Context
BRIEF §5d asks for a live in-engine title scene and ambient music, and §8 lists music style and art direction as the user's call. AU-01 (mission sound effects) was starting and UI-02 (title screen and menus) is next, so both needed an answer.

## Decisions
- **D-26 Music: music at key moments.** Procedural Web Audio, no files. Fife and drum for marches and musters, a few quiet strings or hymn-like tones for big moments (the choice that matters, the outcome screen, History Notes), and world sound (wind, birds, bells, distant drums) the rest of the time. No continuous score under play. Music sits on its own bus with a Settings slider.
- **D-27 Title scene: Boston harbour at night.** The live title background is the Charles River off Boston at night: the Old North Church steeple with its two lanterns, HMS *Somerset* at anchor in the ferry way, moonlight on the water, a slow camera drift, light fog. It reuses the M10 stage 1 set (`set-04-boston`), the slice water and night sky, and the *Somerset* model M10's crossing already needs.
- **D-30 Yankee Doodle as first printed (user, 2026-12-03, after R-18).** The fife plays the first strain as printed in Aird, *A Selection of Scotch, English, Irish and Foreign Airs*, vol. 1, no. 102 (Glasgow, [1782]), the closest notated source to 1775 the historian found, not the modern verse (which differs in bars 2, 6 and 7 and has no 18th-century print). The British Grenadiers keeps the standard form. Game text calls both tunes "traditional" and follows the avoid list in `docs/research/music.md` §4.

## Consequences
- New task AU-02 (music v1 at key moments) after AU-01.
- New task ART-13 (HMS *Somerset* set-dressing model, needed by M10 N1 and the title scene).
- UI-02 builds the title screen against a placeholder night scene until `set-04-boston`, water (E-12) and ART-13 exist, then switches to the real harbour scene; the swap is a data change, not new UI code.
- BRIEF LOCKED DECISIONS gains Music and Title scene rows; §5d's background line names the harbour scene.
