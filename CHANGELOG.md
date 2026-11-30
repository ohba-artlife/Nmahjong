# CHANGELOG — Nmahjong

A summary of the changes of each version, newest first. The version number is "major change.added feature.fix".

The id of a bundled ruleset is the hash of its content, so correcting a ruleset changes its id. Rulesets whose ids change are named in the entry of that version.

## 1.1.0 (2026-11-30)

Corrections and additions made in answer to the first reports from a user (issues #1 to #5).

- **Tenpai and noten are declared (#1)**: new ruleset item `game_rules.flow.tenpai_declaration` (`auto` / `choice`). Under `choice`, at an exhaustive draw a player whose hand is tenpai may declare noten; a player in riichi always declares tenpai. The game runner asks through `choose("tenpai", seat, scores)`. The bundled rulesets for play at a table are `choice` (stated in the rule texts of M.League and Saikouisen; listed in `unknown` for the others). Rulesets for online play stay `auto`
- **Kan dora after an open or added kan (#2)**: the bundled rulesets for play at a table now turn the kan dora when the kan is established, for all three kinds of kan (`dora.kan_timing`; stated in the rule texts of M.League, Saikouisen and RMU; listed in `unknown` for the others). Before, they had the value for online play (after the discard). The survey document said that the source of one organisation stated the timing when it does not; that sentence is corrected
- **Japanese output of the command (#3)**: the lines of `nmahjong play`, `judge`, `annotate` and `show` no longer mix English words (for example `東1局 0本場 親 席0  席1（子）が席0からロン和了 2,600点`)
- **Items decided when a game closes (#4)**: an item passed to `Dealer.play` as a function is called when the game is closed, so `ended_at` can be recorded without changing the id afterwards (`opt.top` in JavaScript)
- **A bundled player that calls (#5)**: `caller` (`bots.make_caller`; `dealer.bots.caller` in JavaScript) declares riichi, calls pon and chi, and makes kans at fixed rates, without random numbers. `nmahjong play --bot caller`. The check of all bundled rulesets (`tools/selfplay_all.py`) now also plays with it
- **Fix: rulesets that turn several dora indicators from the start** (the bundled `wareme-de-pon`, two indicators at all times): the game runner turned only the first at the start of a round and used the second as the first kan dora, and the ura dora after a kan did not agree with verification. Now all of them are turned at the start, kan dora follow, and the ura dora indicators match. Found by playing every bundled ruleset with the new player that calls
- Vocabulary: `draw_reason_names` (Japanese names of the reasons for a draw) is added to `vocab.json`. `draw_reasons` is unchanged
- **Ids**: the ids of these 23 bundled rulesets change (the two items above): jpml-official, jpml-wrc, jpml-wrc-r, kansai-3p, kenko, marchao-3p, marchao-4p, mleague, mu, npm, open-riichi-house, pocchi-house, rmu-a, rmu-b, rmu-m, saikouisen, saikouisen-classic, sakae-shibuya, sports-mahjong, toutenkou-3p, wareme-de-pon, zoo-3p, zoo-4p. The ids of the other 23 (Tenhou, Mahjong Soul, N-tile mahjong) do not change. Records made with 1.0.0 remain valid. A record holds the id of its ruleset; to verify a record made under the 1.0.0 form of one of these 23 rulesets, use the ruleset file saved with the record (or the file from the tag v1.0.0) and give its folder as a search directory

## 1.0.0 (2026-11-22)

The first public version.

- Specification (1.0): the five layers tileset, ruleset, wall, record and annotation (`docs/spec/`)
- Reference implementation (Python, standard library only): reading, writing, ids and verification of the five layers; cross-layer verification; judgement of yaku and fu of a win; scores and settlement; positions and legal actions; recorder; gateway for players (mjai-compatible); game runner; evaluation; arena; import of Tenhou game logs; the command `nmahjong`
- Second implementation (JavaScript, no dependencies): ids, verification, judgement, recorder, game runner, evaluation. Tests confirm that it gives the same results as Python (`docs/conformance.md`)
- Bundled data: 10 tilesets and 46 rulesets (organisations, online services, a TV programme, parlours, three-player rules, N-tile mahjong; `docs/spec/ruleset.md` §7). Items that the source text does not state are set to the most plausible value and listed in `unknown` of the ruleset
- Conformance: test vectors, JSON Schemas, and the results of comparisons with large numbers of games (`docs/conformance.md`)
