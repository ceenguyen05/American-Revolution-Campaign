# Period tunes: "Yankee Doodle" and "The British Grenadiers" (check of `src/audio/music/score.ts`)

> **Status:** COMPLETE (R-18) · **Last updated:** 2026-12-03 (historian instance A) · **Scope:** the two traditional tunes in the music cues `march` and `march-regulars`: early printed sources I could open, a bar-by-bar comparison with the note data, fife and drum context, what the game should not claim, and History Notes lines. Tags: **V** opened and read (page scan or page text), **S** search summary only (check before quoting), **G** general knowledge or my estimate, **READ** my own reading of a music scan (not a published transcription). Bracket numbers point to the Sources list at the end.

## Summary

- **"Yankee Doodle" does not match the earliest print.** The earliest printed music I could open is James Aird, *A Selection of Scotch, English, Irish and Foreign Airs*, vol. 1 (Glasgow, [1782]), no. 102 "Yanky Doodle", p. 36 [1]. Its first strain is in D, 2/4, eight bars. Five bars agree with `score.ts` (1, 3, 4, 5, 8). Three bars differ: bar 2 (notes 2 and 4), bar 6 (all four notes) and bar 7 (note 1). The version in `score.ts` is the familiar modern one ("Yankee Doodle went to town, riding on a pony"); Aird prints an earlier, plainer form. Correction table and ready-to-paste data are in 1.4 and 1.5.
- **"The British Grenadiers" matches the standard modern form exactly** (all four bars, in G; the cue leaves out the one-beat pickup) [7]. I could not find a clean notation from before 1775. The earliest legible notated copy of the song tune I opened is *The Edinburgh Musical Miscellany*, vol. 2 (1793), song 87, p. 211 [2]. It is in D, and its first two bars differ from the modern form (section 2.3). That is a variant, not proof that the modern form is wrong.
- **Neither tune can be called "the tune played in 1775".** No notated copy of either exists from April 1775. The game should say "traditional" and "an early printed form", never "exactly as played".
- **Recommendation to the Lead.** (1) For `march`: switch to the Aird 1782 strain (data in 1.5; same 16 beats, so no cue timing changes). It is the closest notated source to 1775 and the game's own note on the tune can then say so. If you prefer the modern tune because players know it, keep it and word the Credits and History Notes as "traditional" only; do not cite Aird as the source of that form. (2) For `march-regulars`: no note change. (3) Do not describe the `march-regulars` cue as what the regiments played in 1775 (section 3.3).
- **Two CREDITS.md rows added** under a new "Music" section.

## How to use this doc

- **Level-ui worker:** apply 1.5 (if the Lead chooses Aird) to the `yankee-doodle` entry of `TUNES` in `src/audio/music/score.ts`. Nothing else in the file needs to change for the Grenadiers.
- **Mission designers and History Notes:** use section 5 and the "avoid" list in section 4.
- **Pitch numbers** are MIDI note numbers as in `score.ts` (60 = middle C, D5 = 74). Beats are quarter notes.
- **Quotes** are words I read on a page or scan I opened, or that a search summary printed (tagged S).

## 1. "Yankee Doodle"

### 1.1 Source opened

- **Aird, vol. 1, no. 102 "Yanky Doodle", p. 36.** *A Selection of Scotch, English, Irish and Foreign Airs, adapted to the Fife, Violin, or German Flute* (the title page and the archive record both say this), Glasgow, printed and sold by James Aird, undated; the catalogue date is [1782] (Early American Secular Music database "Aird 1, 1782", National Library of Scotland copy) [1][3]. I opened the scan of the National Library of Scotland (Inglis Collection) copy on archive.org, identifier `selectionofscotc00ingl`, image 44 (printed page 36, tune number 102 printed at the left of the first staff) [1] (**V**, **READ**). IMSLP lists the same volume with the dates "n.d. (1782, 1788)" and marks the scans public domain [4] (**V**). A second archive.org item of the same edition, `selectionofscotc02rugg`, and a 1788 edition, `selectionofscov100ingl`, exist; I did not compare them, so treat the notes below as one copy's reading.
- **Why Aird.** The Traditional Tune Archive and other tune references name Aird (1782) as the earliest corroborated print of the music, though one search summary says that view is now questioned [5] (**S**: the tune archive page returned an error to my fetch). Separately, Lemay (1976, cited in an MHS footnote) argues the tune was already in America by the 1740s [6] (**V**, via the footnote); that is an argument about origin, not a notated source. I found no print of the tune from before 1775 and no 18th-century print of the modern verse form. That is a gap in my search, not proof that none exists. A Morgan Library catalogue entry describes a sheet as an "early, if not the earliest" printing of the music, undated in the summary I saw (**S**); I did not open it.
- **The printed page.** The air is in D (two sharps), 2/4. The first strain has repeat marks and is followed on the same page by variations printed as numbers 2 to 5 [1] (**V**). The game uses only the first strain.

### 1.2 How I read it, and how sure I am

I fetched the page image from the archive.org image server and read the notes against the staff lines. The key signature is F sharp and C sharp, so every C on the page is C sharp. Bars 1 to 6 and 8 are clear; the heads sit on the lines and spaces I give. The one reading I would like a second pair of eyes on is the **second note of bar 7**: its head sits about a third of a step above the first note (a step is half a line gap), which is scan noise, so the notes are the same pitch (A4), not a step apart. The pattern A4 A4 B4 C#5 follows from that. All other readings are **READ, high confidence**. No one should call this a published edition of the tune; it is my reading of a scan.

### 1.3 Aird's first strain, bar by bar

Eight bars of 2/4. Eighth notes unless marked. Repeat sign after bar 8.

| Bar | Aird 1782 (note names) | MIDI | Beats |
|---|---|---|---|
| 1 | D5 D5 E5 F#5 | 74 74 76 78 | 0.5 each |
| 2 | D5 D5 E5 C#5 | 74 74 76 73 | 0.5 each |
| 3 | D5 D5 E5 F#5 | 74 74 76 78 | 0.5 each |
| 4 | D5 C#5 | 74 73 | 1 each |
| 5 | D5 D5 E5 F#5 | 74 74 76 78 | 0.5 each |
| 6 | D5 D5 E5 C#5 | 74 74 76 73 | 0.5 each |
| 7 | A4 A4 B4 C#5 | 69 69 71 73 | 0.5 each |
| 8 | D5 D5 | 74 74 | 1 each |

### 1.4 Correction table (`score.ts` `yankee-doodle` against Aird 1782)

Current data, in order: bars 1 and 2 `[74,74,76,78,74,78,76,69]`; bar 3 `[74,74,76,78]`; bar 4 `n(74,1) n(73,1)`; bars 5 and 6 `[74,74,76,78,79,78,76,74]`; bar 7 `[73,69,71,73]`; bar 8 `n(74,1) n(74,1)`.

| Bar | Current notes in `score.ts` | Aird 1782 | Match? | Fix |
|---|---|---|---|---|
| 1 | 74 74 76 78 | 74 74 76 78 | yes | none |
| 2 | 74 78 76 69 (D F# E A) | 74 74 76 73 (D D E C#) | **no** | note 2: 78 to 74; note 4: 69 to 73 |
| 3 | 74 74 76 78 | 74 74 76 78 | yes | none |
| 4 | 74 (1) 73 (1) | 74 (1) 73 (1) | yes | none |
| 5 | 74 74 76 78 | 74 74 76 78 | yes | none |
| 6 | 79 78 76 74 (G F# E D) | 74 74 76 73 (D D E C#) | **no** | all four: 79 78 76 74 to 74 74 76 73 |
| 7 | 73 69 71 73 (C# A B C#) | 69 69 71 73 (A A B C#) | **no** | note 1: 73 to 69 |
| 8 | 74 (1) 74 (1) | 74 (1) 74 (1) | yes | none |

The total length stays 16 beats (8 bars of 2/4), so the `march` cue (16 bars, the tune twice) and every test that counts beats are unaffected. A note-count test on the tune stays at 4+4+4+2+4+4+4+2 = 28 notes.

### 1.5 Ready-to-paste data (if the Lead chooses Aird)

```ts
notes: [
  ...[74, 74, 76, 78].map((m) => n(m, 0.5)), // bar 1
  ...[74, 74, 76, 73].map((m) => n(m, 0.5)), // bar 2
  ...[74, 74, 76, 78].map((m) => n(m, 0.5)), // bar 3
  n(74, 1), // bar 4
  n(73, 1),
  ...[74, 74, 76, 78].map((m) => n(m, 0.5)), // bar 5
  ...[74, 74, 76, 73].map((m) => n(m, 0.5)), // bar 6
  ...[69, 69, 71, 73].map((m) => n(m, 0.5)), // bar 7
  n(74, 1), // bar 8
  n(74, 1),
],
```

Update the tune's comment to say "first strain as printed in Aird, vol. 1, no. 102 (Glasgow, [1782])" and drop the sentence in the file header that says both tunes are written from the traditional melodies.

### 1.6 Why the modern tune differs

The version in `score.ts` is the one every modern listener knows. I did not find a dated print of it from the 18th century. The difference between it and Aird's strain suggests the tune changed between the 18th century and the modern form, or that Aird printed a plainer local variant (**G**). The Traditional Tune Archive describes Aird's second part as "in a transitional phase" between 18th-century forms and later ones (**S**, from a search summary; the page itself returned an error to my fetch) [5]. I cannot say which form soldiers played in 1775.

## 2. "The British Grenadiers"

### 2.1 The note data against the modern standard form

`score.ts` has the four-bar opening strain in G, 4/4: pickup left out, then bars of `67 62 67 69` (G D G A), `71 (2) 69 (1) 71 (.5) 72 (.5)` (B A B C), `74 67 71 69 67 66` (D G B A G F#) and `67 (3)` plus a rest. I compared it with the LilyPond source of the score shown on the English Wikipedia article for the song, which reproduces a late 19th-century printing (James S. Kerr, *Merry Melodies*, vol. 3, c. 1880s, no. 380, p. 42) [7] (**V**: the code block read; the Kerr volume itself not opened). That score is `d4 | g' d g a | b2 a4 b8 c | d4 g, b8 a g fis | g2.` in G, 4/4 with a one-beat pickup on D.

| Bar | `score.ts` | Standard form (Kerr, c. 1880s) | Match? |
|---|---|---|---|
| (pickup) | none (cue starts on bar 1) | D4 quarter | by design |
| 1 | 67 62 67 69 (G D G A), 1 beat each | G D G A quarters | yes |
| 2 | 71 (2) 69 (1) 71 (.5) 72 (.5) | B half, A quarter, B eighth, C eighth | yes |
| 3 | 74 (1) 67 (1) 71 (.5) 69 (.5) 67 (.5) 66 (.5) | D quarter, G quarter, B A G F# eighths | yes |
| 4 | 67 (3) then rest (1) | G dotted half, then the pickup of the repeat | yes |

**Verdict: the notes match the standard modern form. No correction.** The comment in the file calls the strain "the refrain"; it is the opening line of the verse ("Some talk of Alexander, and some of Hercules"), and the refrain is the later "With a tow, row, row" part. Suggest the comment says "opening strain of the verse".

### 2.2 What I could not find

I looked for an early print or fife-book copy of the song tune before 1775 and did not find a clean one. Search summaries attribute printings to 1706 ("The Granadeer's March", unclear if the same tune), 1738 ("Edinburgh Musical Miscellany") and 1745, and place the first printed words about 1750 (**S**) [8][9][10]. The Miscellany I opened is dated 1792 and 1793, so the 1738 date cannot be that book; treat it as unverified. Wikipedia lists Playford's 1728 "The New Bath" as a possible ancestor with no citation; I did not open Playford (**S**). The Thompson fife tutor's "Grenadiers March" is a different tune (section 3.2).

### 2.3 Earliest legible notated copy I opened (1793)

*The Edinburgh Musical Miscellany*, vol. 2 (Edinburgh, 1793), song LXXXVII "British Grenadiers", p. 211, with the words "Some talk of Alexander" [2]. I read the British Library scan on archive.org (`bim_eighteenth-century_the-edinburgh-musical-mi_1793`, image 214) (**V**, **READ**). The copy is cut time, D major, with a pickup bar, so I compared it with the modern form moved down a fifth to G.

| Bar | `score.ts` (G) | 1793 print (D), moved to G | Match? |
|---|---|---|---|
| Pickup | D4 | A4 (is D4 in G) | yes |
| 1 | G D G A | D5 C#5 D5 E5 (is G F# G A) | **no**: note 2 is a step (F#), not a leap down (D) |
| 2 | B (2) A (1) B (.5) C (.5) | F#5 half, G5 dotted quarter, G5 eighth (is B half, C dotted quarter, C eighth) | **no**: rhythm and notes differ |
| 3 | D G B A G F# | opens A5, D5 (is D, G) then an eighth pair and an accidental I could not read | opening two notes match; the rest not read |

**Confidence: medium for bars 1 and 2, low for bar 3, none for the rest.** The 1793 print is 18 years after 1775 and set as a song, so I do not recommend changing `score.ts` on its strength. It shows that variants of the opening were in print in the 1790s.

## 3. Fife and drum context

### 3.1 Yankee Doodle

- **British soldiers played it at Boston before the war.** A letter of 17 June 1769 from three Boston men to Colonel Alexander Mackay, commanding the troops in the town, complains that at the Sunday relief of the Main Guard a young man was made to stay for a performance of the "Yankee Tune", by fifes, at the order of officers of the 29th Regiment; the writers thought it was meant to insult the town. The Massachusetts Historical Society post (Boos, 17 December 2019) says the tune was very likely "Yankee Doodle" [6] (**V**). This is one side's account of one incident.
- **April 1775.** The Massachusetts Spy of 20 May 1775, quoted by Dolle, said that when the second brigade marched out of Boston to reinforce the first, "nothing was played by the fifes and drums but Yankee Doodle" [11] (**V**, as quoted by Dolle). William Gordon's letter in the Pennsylvania Gazette of 7 June 1775 says the brigade under Lord Percy "marched out, playing, by way of contempt", and that they were afterwards told "they had been made to dance to it" [11][12] (**V**, as quoted). J. L. Bell shows that Gordon's later tellings (1788) add details, naming Percy and a Roxbury boy, and that his late-1775 accounts do not name the tune, so "the details seem to have appeared later" [12] (**V**). The Library of Congress "Lyrical Legacy" text on Digital History says British troops played it as they marched to battle on the first day of the war and that the rebels "quickly claimed the song as their own" [13] (**V**). So the claim is supported by two 1775 newspaper reports (both American, both partisan) and grew in later retellings.
- **American adoption.** The MHS footnote says the turning point was "likely the British retreat from Lexington and Concord in 1775" [6] (**V**). I did not find a 1775 document of American fifes playing it. By 1781 it was a point of pride (LC text via Digital History) [13] (**V**).
- **Origin.** Lemay (1976, cited in the MHS footnote) argues the tune was American, likely from the 1740s, though British soldiers used it to mock colonists [6] (**V**, via the footnote). A search summary credits Sonneck's 1909 LC report with a link to an English tune used for "Kitty Fisher's Jig" (**S**) [11]; I did not open that report.
- **Fife books.** Aird's title says the airs are "adapted to the fife, violin or German flute", so the 1782 print was meant for fife players among others [1] (**V**).

### 3.2 Fife and drum music and "Grenadiers March"

- **Thompson, *The Compleat Tutor for the Fife*, London, C. and S. Thompson**, catalogued as [1765] by the archive record and c.1760 by the Early American Secular Music database. The title says it holds "a collection of celebrated march's & airs perform'd in the Guards & other regiments" [14][15] (**V**). The tutor prints drum doublings and many marches, including a "Grenadiers March" on p. 13 (archive image 21) [14] (**V**).
- **That "Grenadiers March" is not the song tune.** The page's opening notes (G, then B B B D, in cut-time with dotted rests) do not follow G D G A B; the database incipit for the piece agrees (`112 3335 ...`) [15] (**V** for the page, **READ** for my comparison). A comment on Bell's blog also says "The British Grenadiers" and "The Grenadiers March" are different tunes; Bell says some scholars held the song tune was called "The Granadeer's March" early, which "muddies the waters" [10] (**V**, from the post and its comments as summarised). Do not use fife-book "Grenadiers March" evidence to show regimental use of the song tune.

### 3.3 The British Grenadiers

- **The tune was well known in Boston.** Josiah Flagg introduced new words to the tune in Boston in February 1770; the Library of Congress holds a broadside titled "The new Massachusetts liberty song, to the tune of the British grenadier", dated April 1770 [10][16] (**V** for Bell's post and the Pitt page; the LC record itself returned an error). Words attributed to Joseph Warren, "Free America", went to the same tune and ran in the Massachusetts Spy on 26 May 1774 and the Connecticut Courant on 8 May 1775; authorship is attributed, not proved [16][17] (**V** for the Pitt page; **S** for Bell's caution).
- **Regimental use in 1775 is not shown.** I found no source that says which regiments' fifes played the song tune in April 1775. Grenadier companies were in Boston (the 14th, 29th, 64th and 65th in 1769 to 1770, per Bell) [10]. That the regulars knew the song tune is likely (**G**); that the cue `march-regulars` records what they played on a given day is not sourced.

## 4. What the game should avoid claiming

1. **"This is the tune as played in 1775."** No 1775 notation exists. Say "traditional".
2. **That Aird's form is "the" original.** It is the earliest printed form I could read, from 1782, in a book for fife, violin and flute.
3. **"The British played Yankee Doodle at Lexington."** The claim is from 1775 newspapers and later retellings; Percy's brigade is the reported unit, and the names and the repartee were added later [11][12].
4. **That American fifes played it in 1775.** No 1775 source found.
5. **That "Yankee Doodle" began as a British insult.** British soldiers used it to mock colonists, but Lemay argues for an American origin in the 1740s [6].
6. **That fife-book "Grenadiers March" is "The British Grenadiers".** They are different tunes (3.2).
7. **That the regulars played the song tune on any named day in 1775.** Not sourced (3.3).
8. **Both sides playing both tunes.** Nothing opened shows the British Grenadiers tune used by the Americans as a march; they used its tune for Warren's words.

## 5. Lines for a History Notes card

Use these as a base; each is supported by the sources above.

- **Yankee Doodle (on the `march` cue).** "Yankee Doodle was already a tune soldiers played before the war. In 1769 a Boston letter complained that British fifes at the Main Guard played it to mock the town. The earliest printed music for it that survives is in a Scottish book of tunes for the fife, violin and flute, from about 1782. No one wrote down how it sounded in April 1775." (sources 1, 6, 1.1)
- **Yankee Doodle, April 1775.** "American newspapers said the fifes and drums of Lord Percy's brigade played it as they marched out of Boston. The story grew in later telling. After the retreat from Concord, Americans took the tune as their own." (sources 11, 12, 6)
- **The British Grenadiers (on the `march-regulars` cue).** "The British Grenadiers was a well-known song tune. Boston patriots set new words to it in 1770 and again in 1774, which shows how widely the tune was known on both sides of the quarrel." (sources 10, 16)
- **Fife and drum.** "Fifes and drums gave each company its signals and set the march. Fife tutors of the period, such as Thompson's, list the marches played in the Guards and other regiments." (source 14; the first sentence is general knowledge **G**, check against the drill sources in `weapons-and-tactics.md` before use)
- **Credits line.** "Both tunes are traditional and in the public domain. The versions heard in the game are arranged by Casey Nguyen."

## 6. Open questions

1. **Which Yankee Doodle?** Lead's choice: Aird 1782 form (recommended) or the modern form with "traditional" wording only (section 1.4, 1.5).
2. **Second reading of Aird bar 7, note 2** (section 1.2). A musician looking at image 44 of `selectionofscotc00ingl` would settle it in a minute.
3. **A pre-1775 notated source for either tune** was not found. Worth one more look in the Thompson tutor's other editions and in Walsh's country-dance books, and in the Early American Secular Music database (the CDSS site returned errors during this task, so I could not read its incipit pages for Aird or the Grenadiers in full).
4. **Grenadiers 1793 bar 3 and later** were not read.
5. **Rhythm.** I recorded only pitches and note lengths. The game's fife voice and drum cadence are the audio worker's; I make no claim about period ornaments (shakes and slurs appear on the Thompson drum pages and fife tunes, but are not in the note data).

## Sources

1. Aird, James. *A Selection of Scotch, English, Irish and Foreign Airs, adapted to the Fife, Violin, or German Flute*, vol. 1. Glasgow, [1782]. National Library of Scotland copy, Internet Archive: https://archive.org/details/selectionofscotc00ingl , image 44 (printed p. 36, no. 102 "Yanky Doodle"). Image link used: https://iiif.archive.org/iiif/selectionofscotc00ingl$44/full/max/0/default.jpg (**V**, **READ**).
2. *The Edinburgh Musical Miscellany*, selected by D. Sime, vol. 2. Edinburgh, 1793. British Library copy, Internet Archive: https://archive.org/details/bim_eighteenth-century_the-edinburgh-musical-mi_1793 , image 214 (printed p. 211, song LXXXVII "British Grenadiers"). The National Library of Scotland copy `edinburghmusicv200ingl` has the same page at lower quality (**V**, **READ**).
3. Early American Secular Music and Its European Sources, 1589 to 1839 (CDSS): bibliography entry "Aird 1, 1782", Glasgow, [1782], instruments flute, violin, fife: https://cdss.org/elibrary/Easmes/Source1/S011813.htm (**V**).
4. IMSLP, "A Selection of Scotch, English, Irish and Foreign Airs (Aird, James)", scans from archive.org, public domain: https://imslp.org/wiki/A_Selection_of_Scotch,_English,_Irish_and_Foreign_Airs_(Aird,_James) (**V**).
5. The Traditional Tune Archive, "Yankee Doodle Dandy" and "British Grenadiers (1) (The)" annotations: https://www.tunearch.org/wiki/Annotation:Yankee_Doodle_Dandy and https://tunearch.org/wiki/Annotation:British_Grenadiers_(1)_(The) (**S**: both returned errors to my fetch; claims come from search summaries only; check before quoting).
6. Boos, Lance. "The Curious Incident of the Music in the Morning." Massachusetts Historical Society, Beehive blog, 17 December 2019 (the 17 June 1769 letter, Lemay 1976, footnote 3): https://www.masshist.org/beehiveblog/2019/12/the-curious-incident-of-the-music-in-the-morning (**V**).
7. English Wikipedia, "The British Grenadiers", wikitext (LilyPond score of Kerr, *Merry Melodies*, vol. 3, c. 1880s, no. 380, p. 42): https://en.wikipedia.org/w/index.php?title=The_British_Grenadiers&action=raw (**V** for the notation; the origin claims in the article are uncited and I use them only as pointers).
8. Wikipedia, "The British Grenadiers", article text (1706 "Granadeer's March", Playford 1728 "The New Bath", Walker 1907, uncited): https://en.wikipedia.org/wiki/The_British_Grenadiers (**S**).
9. Military Heritage, "How Soldiers Originally Sung the song The British Grenadiers": https://militaryheritage.com/british-grenadiers.htm (**S**, search summary only).
10. Bell, J. L. "With a Tow, Row, Row, Row, Row, Row, to the British Grenadiers." *Boston 1775*, 16 February 2018 (Flagg, February 1770; Granadeer's March by 1706; first print about 1750; comments on the two tunes): https://boston1775.blogspot.com/2018/02/with-tow-row-row-row-row-row-to-british.html (**V**, via fetch of the mobile page).
11. Dolle, Raymond F. "Yankee Doodle and the Country Dance from Lexington to Yorktown." *Archiving Early America* (2011): https://www.varsitytutors.com/earlyamerica/winterspring-2011/yankee-doodle-country-dance-lexington-yorktown (**V**: quotes the Massachusetts Spy, 20 May 1775, and Gordon's letter of 7 June 1775).
12. Bell, J. L. "The Repartee Stuck by His Lordship?" *Boston 1775*, 20 May 2007: https://boston1775.blogspot.com/2007/05/repartee-stuck-by-his-lordship.html (**V**, via the mobile page).
13. Library of Congress, *Lyrical Legacy*, "Yankee Doodle", as published by Digital History (University of Houston): https://www.digitalhistory.uh.edu/active_learning/explorations/revolution/yankee_doodle.cfm (**V**).
14. Thompson, C. and S. *The Compleat Tutor for the Fife*, London, [1765]. National Library of Scotland copy, Internet Archive: https://archive.org/details/compleattutorfor00ingl , image 21 (printed p. 13, "Grenadiers March") (**V**, **READ**).
15. Early American Secular Music database, "Grenadiers March (t)", Thompson Fife, c.1760, p. 13, incipit: https://www.cdss.org/elibrary/Easmes/Source1/S015747.htm (**V**).
16. "Free America." Voices of the American Revolution teaching guide (University of Pittsburgh): https://voices.pitt.edu/TeachersGuide/Unit 2/FreeAmerica.htm , and the "Score" page crediting the Library of Congress broadside "The new Massachusetts liberty song. To the tune of the British grenadier. April. 1770" (rbpe.03700400): https://voices.pitt.edu/TeachersGuide/Unit 2/Score FreeAmerica.htm (**V**; the LC record itself not opened).
17. Bell, J. L. "'Composed, it is supposed, by General WARREN'." *Boston 1775*, February 2018 (caution on Warren's authorship): https://boston1775.blogspot.com/2018/02/composed-it-is-supposed-by-general.html (**S**, search listing only).
