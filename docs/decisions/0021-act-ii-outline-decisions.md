# ADR 0021: Act II outline decisions (M4 to M6)

Status: accepted, 2026-12-04 (user decisions D-45 and D-46, asked after R-25a; D-47 and D-48, asked after R-25b; architect rulings the same day).

## Context
R-25a wrote the Act II battle docs for M4 Rain on the Great Meadows (`battles/great-meadows.md`) and M5 The Flying Column (`battles/monongahela.md`). Neither Native segment in the outline has a source published by the nation concerned, which `native-nations.md` requires for a playable segment. The two Native content questions were the user's; the parley node and the wording of contested points were the architect's.

## Decision
1. **D-45, M4: the Half King's band appears in an NPC beat before dawn, not a playable scout segment.**
   - Tanaghrisson (the Half King), Monacatoocha and Silverheels are named NPCs with sourced, full-sentence speech, and the beat ends on a present-tense closing card.
   - The player never plays inside the band, so the game does not put the player in the killing of Jumonville or the wounded.
   - His origin is shown as contested (Seneca per NPS; born Catawba and adopted per French accounts). "Thou art not yet dead, my father" appears only as a deserter's second-hand report, if at all.
2. **D-46, M5: the Native council and fighters appear in an opening NPC card, not a playable Odawa segment.**
   - The card shows the council at Fort Duquesne from the French relations: the fighters refused twice, then agreed.
   - It quotes the Citizen Potawatomi Nation Cultural Heritage Center line "It is said that a Potawatomi warrior dreamt and foresaw the battle", attributed and noted as naming no one, as D-42 did for the Stockbridge-Munsee line. It closes with a present-tense line.
   - Langlade's planning role is shown as his own claim. No plunder or prisoner choice exists.
3. **D-47, M6: the Native side of Edge Hill appears as an NPC card at the ambush and a closing present-tense card, not a playable fighter segment.**
   - No nation-run source covers Bushy Run, and Bouquet names no nation and no person. The only named Native person is Keelyuskung, a Delaware chief reported killed, and none of his words are recorded.
   - The History Note quotes the Delaware Nation's line on colonial bounties, attributed to the Nation and noted as giving no date in 1763. It also quotes Killbuck's 1765 sentence on the Shawnee smallpox losses, attributed to him as recorded by Johnson's clerk.
4. **D-48, M6: the smallpox blankets use neutral wording.** "The gift is documented; whether it caused an outbreak is disputed."
   - Trent's journal sentence and Amherst's 16 July 1763 letter are quoted, attributed, in the History Note only.

## Architect rulings
- **M4 parley node becomes a conduct choice at the hour:** hold the line, help the wounded, or drink the rum (documented: about half the regiment got drunk). The parley and the capitulation are seen from the line; a private cannot accept or refuse a parley.
- **Contested points use neutral wording.** Jumonville's death and the "assassinat" wording in the capitulation are shown as the French text, the English hearing of it (Van Braam's oral translation by one candle), Washington's signature and his later denial. The narrator says "died" or "was killed"; "murdered" or "assassinated" appear only in attributed quotes. The same rule applies to the other contested points in both docs.
- **Provincials in Act II fight on the Crown side.** In mission data, Virginia and other colonial provincials of 1754 to 1763 (M4, M5, M6) take side `british`, because they were Crown troops and the NPC friend-or-foe table puts `french` with `patriot`. Their kit, names and captions set them apart from the regulars. Native groups take a `camp` (ADR 0020 decision 10): the Half King's band `crown` in M4; the nations at the Monongahela and Edge Hill `against-crown`.

## Consequences
- OUTLINE-ACT2 applies D-45 to D-48, these rulings and the mismatch tables from R-25a (M4, M5) and R-25b (M6) to the M4 to M6 sheets. Among the M6 items: the fight is at Edge Hill; the flour bags covered the wounded; there are no water-run nodes; the sally is by Campbell's companies; the drivers do not default to cowardice.
- CREDITS Native history rows for M4 to M6 (R-25a's and R-25b's lists, nation-run rows labelled as such) are added when OUTLINE-ACT2 lands. Check the Seneca-Cayuga page against the live sctribe.com before citing it; it was read at a development address.
- Native groups need a side field before Act II is built (ADR 0020 decision 9).
- The BRIEF is unchanged: these are mission content details under ADR 0011's approved list.
