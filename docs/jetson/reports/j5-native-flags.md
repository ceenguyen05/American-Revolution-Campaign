# J-5: Native-content flags for the user (2026-12-16)

Nothing here is a final ruling. The Native content of M13 to M24 follows `docs/research/native-nations.md` and ADRs 0011, 0019, 0021, 0022 and 0024 (sources only, no outreach, no claim of nation review). J-5 changed no Native wording. These are the points a person should look at.

## 1. History Notes entries over 200 words (left as they are)

The tested "card" budget (whatHappened plus dramatized, at most 200 words) holds in all of M13 to M24. The separate `limits` list has three entries over 200 words. M23's was trimmed (non-Native). The other two are Native notes, pinned by unit tests, and were not touched:

| Mission | Entry | Words | Pinned by | If you want it under 200 |
|---|---|---|---|---|
| M21 | `limits[17]`, the Catawba note | 260 | `mission-data-m21.test.ts` lines 345 to 352 | Drop the sentence on "one of only three tribes" and the Washington journals (about 30 words), shorten the archivist and reporter sentence (about 20), and drop the population sentence (about 25). The WFAE caption, the "not the Nation's" sentence and "The game does not say what Catawba men did on the ridge" must stay. |
| M22 | `limits[11]`, "The Native content" | 298 | `mission-data-m22.test.ts` lines 394 to 400 | Split into two entries (a to c, d to f) rather than cut, because the expired-certificate line, "theirs to tell" and the "Indian haloo" phrase are pinned. Splitting changes the pinned length of 14 and the index, so the laptop's test must move with it. |

## 2. Words that read as loaded, all inside attributed quotations or official names

Rule 1 and the Names table allow "Indian", "warriors" and similar only inside a quote or an institutional name. Each below is such a case; please confirm you are content with it on screen.

- M14 `limits[2]`: the Declaration's "the merciless Indian Savages", with the note that it names no nation.
- M16 `d-s1[0]`: the Oneida Nation of Wisconsin's own sentence, "many Oneida Warriors had decided to show their support".
- M17 `d-allies[3]`: the Park Service on Station C, "about 150 Fort Hunter Mohawk warriors and their families". M17 `limits[15]`: "dozens of Iroquois and Algonquin warriors from the Seven Nations of Canada".
- M19 `d-company[3]`: the official name "Stockbridge-Munsee Community, Band of Mohican Indians".
- M20 `limits[11]`: Williams (1822) on "the whole tribe of Catawba Indians", labelled as an American officer's account.
- M22 `d-cherokee[3]` and `[4]`: official names of the Eastern Band of Cherokee Indians and the United Keetoowah Band of Cherokee Indians.
- M24 `d-gnaden`, `d-land`: the Delaware Tribe of Indians (an official name).

## 3. Native caption lines over 170 characters (two lines at the shipped width; not shortened)

These carry quotations or attributions that the rulings fix, so J-5 did not tighten them: M16 `d-circle[1]` (186) and `d-close[0]` (195); M18 `d-oneida[1]` (195) and `[7]` (205); M19 `d-company[0]` (207); M20 `d-catawba[0]` (195); M21 `d-catawba[0]` (195); M22 `d-cherokee[1]` (195) and `[3]` (198); M24 `d-land[0]` (200), `[2]` (207) and `[3]` (217). The M20 and M21 Catawba lines are the Nation's own sentence under ADR 0022.

## 4. Flags removed near Native content

M16 flag `asked-scouts` (the "ask for scouts" option at the Herkimer node) was a choice record that nothing read. It carried no Native wording. The option's captions and the optional Oneida scout segment are unchanged.

## 5. Not verified in this pass

No nation-run page was re-opened (no browser, text edits only). Every attribution in the text is as the earlier research passes left it.
