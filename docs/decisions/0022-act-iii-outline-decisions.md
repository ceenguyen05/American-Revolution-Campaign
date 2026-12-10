# ADR 0022: Act III outline decisions (M8 and M9)

Status: accepted, 2026-12-04 (user decisions D-49 and D-50, asked after R-25b; D-51, asked after OUTLINE-ACT3; architect rulings the same day).

## Context
R-25b wrote `battles/boston-1765-1773.md` for M7 The Distributor, M8 King Street and M9 A Teapot Tonight. Two of the outline's segments needed the user's decision: the M9 petition segment, which now has a documented basis, and the M8 woman's segment, whose Boston setting has none.

## Decision
1. **D-49, M9: the player carries the printed petition letter to a representative's house.**
   - The basis is the letter of 20 April 1773, signed by Peter Bestes, Sambo Freeman, Felix Holbrook and Chester Joie.
   - Newton Prince is named as a documented deliverer of the letter, to Samuel Dexter (Bell, *Journal of the American Revolution*, 2014).
   - The player is not Prince, and the game gives no real person an invented inner life.
2. **D-50, M8: the woman's segment stays as a small indoor scene.**
   - Its History Note says spinning bees were typical of 1769 to 1770 and names the documented ones at Lexington and Taunton.
   - It does not claim a Boston bee.
3. **D-51, M8: the player keeps the Newton Prince segment at the trials, speaking only his recorded words.**
   - Prince's testimony ("heard no orders given to fire", NPS; Bell) is his documented public act.
   - The game gives him no invented thoughts or private scenes.
   - What-if options stay labelled as game frames (G).
   - This is consistent with D-49: M9 declines to invent Prince's inner life, and M8 does not invent it either.

## Architect rulings
- **ADR 0021's neutral-wording rule covers Act III.**
  - M8: the narrator says "a voice called 'fire'", and the divided testimony appears as testimony. Six witnesses put the word in Preston's mouth. Preston denied it, and the jury found that the evidence did not show he gave the order.
  - Crispus Attucks is a sailor at the head of the crowd with a club (NPS). He speaks no unsourced line, and the conflicting accounts of what he held stay attributed.
  - The convicted soldiers were branded on the thumb.
- **No unsourced beats are presented as fact.** These are game inventions (G) or are cut, per R-25b's mismatch tables:
  - M7: the midday delegation, the governor's guard, "keep your papers", and Oliver's house burning (it was damaged).
  - M8: doctors at the Main Guard and the boy at the sentry.
  - M9: the player's trade as a shipwright.
- **Native source handling after R-26 (applies to every act).**
  - Where sources disagree, the text says they differ and names each. For example, Chaney's 2024 essay has a delegate, Benevissica, signing at Fort Stanwix in 1768 "for the Mingos of Ohio Shawanese", while Edelson says the Shawnee and Mingo were not parties to the cession. The M9 note says the sources differ.
  - A member-authored essay hosted on a nation's site is labelled as the member's own work, never as the nation's statement. It may be used for date, place and named leaders, not for casualty figures.
  - A nation's published self-name (such as the Catawba "yeh is-WAH h'reh") does not go on a card. It may appear in a Codex entry, attributed to the nation's page.
  - The M20 Catawba card uses only the Nation's own sentence on alliance with the Patriots, attributed. It never says what Catawba men did at Camden or Kings Mountain.
  - MD-20a ruling (architect, 2026-12-08): the card may also state that the Nation's page does not say what Catawba men did at Camden, and where the Nation's lands are today (York County, South Carolina, from the Nation's page). Otho Williams's passage on the Catawba on the road after the battle may appear in History Notes `limits` only, quoted and labelled as an American officer's account, never on the card.
  - MD-21a rulings (architect, 2026-12-08), M21 The Ridge:
    - **Catawba note (Q4), the stricter reading, matching MD-20a.** `c-catawba` keeps line 1 (the Nation's sentence, attributed, and "The page does not name Kings Mountain") and line 4 (York County today). WFAE's photo caption ("Catawba warriors supported the patriots during the nearby Battle of Kings Mountain in 1780") moves to History Notes `limits` only, quoted and labelled as a news photo caption that names no source, with the statement that no other opened source places Catawba men on the ridge. A card or note never says what Catawba men did at a battle, even in a quotation, unless the Nation's own page says it.
    - Repeating the Nation's sentence from M20 is fine (Q5): missions replay in any order.
    - Limit 19 stands (Q6): the NPS buffer-zone sentence, the Forest page, ABT's "fraught relationships", with present-day lines for the Cherokee Nation, the United Keetoowah Band and the Absentee-Shawnee Tribe, each from its own site. The Eastern Band stays unnamed until its site opens.
    - Accepted as recommended: the Loyalist segment as a same-stage rewind (Q1), four nodes (Q2), the what-if `c-stand` with no grade (Q3), naming WFAE in `limits` (Q7), the branch-dependent N4 casualties at 35 m or more with no close view and none counted as losses (Q8, Q9), the 8 min 7 s clock and 9 min 28 s minimum wall time after MD-21b (11 min 23 s with all optionals; the master table keeps M21 at 11 minutes, sum 298), inside ADR 0007's 8 to 15 minutes (Q10), weights 20/35/45 (Q11), the attributed Queen City News sentence on Black soldiers with limit 16 (Q12), the KM crest-width rule (Q14), and the `historicalFigure` keys checked against `people.md` at data lock (Q15).
    - Research fixes (Q13) go to MD-21b: `battles/kings-mountain.md` and `native-nations.md` 1.8 (the WFAE caption is the station's, the "almost every major battle" line is the reporter's, the Nation's page URL, the Overmountain Victory page's author, the condemned counts, the Loyalist letter's claims) and the M19 limit 18 and `native-nations.md` 1.9 Wappinger attribution (the "sources differ" note is the doc's own; the NPS Van Cortlandt page says "Mohican, Wappinger, and Munsee").
  - MD-22a rulings (architect, 2026-12-08), M22 Cowpens:
    - **Cherokee card kept (Q1).** `c-cherokee` stays as four narrator lines over landscape. Line 2 (the Trust on Pickens's 1776 expedition that destroyed Cherokee towns, plus "The Nation's page does not describe that campaign") may stay on the card: it reports what a Patriot officer's expedition did, attributed, and says nothing of what Cherokee men did. Lines 1, 3 and 4 are the nations' own words. The Eastern Band is added only when its own site can be read (Q11, at data lock).
    - **Real people's lines (Q2).** Morgan's two lines (V, the Park Service's wording) and Pickens's "Fire." (S, Fleming's narration) are allowed; the History Notes say where each comes from.
    - **Bagpipes (Q8).** `snd-bagpipes-distant` is diegetic field sound, like drums and fifes, since Fleming and the Park Service place the Highlanders' pipes in the noise of the fight. ADR 0013's music rule covers score, not field sound.
    - Accepted as recommended: the `fc-ridden` timer fail with running early as a bad option that plays on (Q3), the `stay` what-if (Q4), 11 min 37 s (Q5; the master table moves M22 to 12 minutes), the 22 s two-volley hold with its one-round fallback (Q6), a South Carolina militiaman of Pickens's regiment (Q7), the fifteen-and-fourteen discrepancy in limit 13 (Q10), the Waxhaws wording (Q12), the 71st per Fleming with limit 7 (Q13).
    - `battles/cowpens.md` fixes (Q9) and the M21 and M22 master-table lengths go to MD-SYNC6.

## Consequences
- OUTLINE-ACT3 applied D-49, D-50, these rulings and R-25b's M7 to M9 mismatch tables. Its M9 closing card names the Kanien'kehá:ka today (the Saint Regis Mohawk Tribe and the Mohawk Council of Kahnawà:ke) and says the costume borrowed their name; the architect accepted it under `native-nations.md` 2.1 rule 4.
- The R-25b Boston crop distances are estimates from today's streets. Check them against a 1769 map before level assembly.
- The BRIEF is unchanged: these are mission content details under ADR 0011's approved list.
