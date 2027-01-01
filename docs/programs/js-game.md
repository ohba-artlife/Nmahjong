# Layers 4 and 5 in the JavaScript version (js/nmahjong-game.js)

Layers 4 (record) and 5 (annotation) of the Python implementation, moved to JavaScript with the same procedures. In a browser or on a server (Node.js), games can be run, verified and evaluated **without putting Python on the server**. Layers 1 to 3 (tileset, ruleset, wall) are in `js/nmahjong.js`.

```
Order of loading: js/bundled.js (bundled data) → js/nmahjong.js (layers 1–3) → js/nmahjong-game.js (layers 4 and 5)
Browser: load them in order with <script>. The globals are NMAHJONG_BUNDLE / NMAHJONG / NMAHJONG_GAME
Node   : const NM = require("./nmahjong.js"), B = require("./bundled.js"), G = require("./nmahjong-game.js")
```

## 1. What is in it

| Part | Python | JavaScript (G.…) | Role |
|---|---|---|---|
| Scores and settlement | scoring.py | `scoring` | Basic points, payments, places, settlement |
| Positions and legal actions | observe.py | `observe` | Rebuild a position from events; the list of actions that can be taken; furiten; waits |
| Judgement of yaku and fu | judge.py | `judge` | Yaku, fu and han of a win (the same as judge.md) |
| Verification of records | record.py | `record` | record.md §4 + cross-layer checks (comparison with wall and ruleset, scores, settlement) |
| Recorder | recorder.py | `recorder` | Checks events one by one and adds them to the record |
| Game runner | dealer.py | `dealer` | Holds the walls and runs one game (the same as dealer.md). Bundled players `dealer.bots` |
| Evaluation | evaluate.py | `evaluate` | All at once / each time an action arrives (LiveAnnotator) |
| Arena | arena.py | `arena` | Runs many games between players and gives a table of results |

## 2. How to use it (the game runner and players)

```js
const rs = B.rulesets.find(x => x.name === "nm-2p-4-mps");
const ts = B.tilesets.find(x => x.id === rs.tileset.id);
const human = msg => waitForClick(msg.legal);          // a person: return, as a Promise, the action chosen on the screen
const d = new G.dealer.Dealer(rs, ts, { players: { 0: human, 1: G.dealer.bots.simple(ts) } });
const live = new G.evaluate.LiveAnnotator(rs, ts, { onPoint: p => show(p) }).attach(d.rc);   // evaluate each time a discard arrives
const rec = await d.play(k => NM.wall.build(ts, `seed-${k}`));     // the record. The walls used are in d.walls
const ann = live.finish(rec);                                       // the annotation
```

- A player is a function `({seat, phase, round, at, obs, legal}) => action`. It may return at once or later (with a Promise). A person's operation is awaited with a Promise
- `phase`: A = declarations after a draw, B = the discard, C = reactions to another player's discard, D = the declaration of tenpai or noten at an exhaustive draw (rules with flow.tenpai_declaration=choice; `legal` is `[{type: "tenpai"}, {type: "noten"}]`; a seat in riichi is not asked; the answer `pass` is taken as tenpai). `legal` = the list of actions that can be taken now (return one of them). A seat that can only pass is not asked
- `obs` = the position visible from that seat (other players' hands are not in it)
- The form of an action: `{type: "discard", tile}` / `{type: "riichi", tile}` / `{type: "tsumo"}` / `{type: "ron"}` / `{type: "pon"|"chi", tiles}` / `{type: "kan", kind, tiles}` / `{type: "nuki", tile}` / `{type: "pass"}`
- `strict: false`: a broken response or an action that cannot be taken is replaced with the default action (discard the drawn tile / pass) and play goes on (kept in `d.faults`)
- `simultaneous: true`: reactions to a discard (C) are asked of every seat that can react at the same time (the default is one seat after another). The runner waits for all the answers. But once a ron has come, for the seats that can only pon, kan or chi and whose player function has `cancel`, it does not wait for the answer and calls `cancel({seat, round, at, phase})` to say that the question is no longer valid (an answer that arrives later is thrown away without being looked at). The seats that can ron, and the players without `cancel`, are waited for. The rule that decides whose action goes through is the same; only the way of asking differs. To change the way of asking, replace `_askReactions(seat, at)` (it returns a list of `[seat, action]` without passes, in turn order from the seat after the discarder)
- To add events yourself without the game runner, use `new G.recorder.Recorder(rs, ts)` (startRound → push … → endRound → finish)

## 3. What was checked (the same results as Python)

The results of the Python implementation were written out and compared with the results of the JavaScript implementation. The counts of the latest run are in conformance.md §4.

| What | Compared with | Result |
|---|---|---|
| The situation of a win; yaku and fu | 1,005 real Tenhou games (8,421 wins; public data at hand); N-tile mahjong: 3,000 games of 4 tiles (9,866 wins), 254 of 4 tiles with kans (778), 3,000 of 1 tile (6,795), 20 real games (29) | All the same |
| Positions, legal actions, the action actually taken | 40 Tenhou games (18,771 decision points); N-tile mahjong: 200 games of 4 tiles (14,405), 254 of 4 tiles with kans (19,144), 200 of 1 tile (10,884), 20 real games (396) | All the same |
| Verification of records (down to the text of warnings); recorder (the same ids) | 1,005 Tenhou games; N-tile mahjong: 3,000 of 4 tiles, 254 of 4 tiles with kans, 3,000 of 1 tile, 20 played by people (7,279 games in total) | All the same |
| Game runner: running again with the same walls and the same decisions (directly) | 1,005 Tenhou games; N-tile mahjong: 3,000 of 4 tiles, 254 of 4 tiles with kans, 3,000 of 1 tile, 18 played by people (without 2 that continue an earlier game) | All the same as the original |
| Game runner: the same, while checking against the legal actions | Same | All the same as the original |
| Evaluation: all at once / step by step (the same ids) | The same 7,279 games as for verification | All the same |
| Game runner + bundled players: the same game as Python with the same seed (the same id) | 27 games (1, 4, 7, 10 and 13 tiles; four players; three players) | All the same |
| The same games in a browser (Chromium) | 10 games under 4 rulesets | All the same |
| ruleset 2.0: the form that runs a game (`normalize`) and the notice of settings the game runner does not follow | The 51 bundled 2.0 rulesets (the 46 converted ones, the 4 successors and `akagi`), 1 three-player ruleset with flower tiles, 16 rulesets with settings added | All the same |
| Items added in ruleset 2.0: scores with the fixed fu, waits of seven pairs with four of a kind, legal actions under a rule where a kan shrinks the wall, yaku and fu with winds that are always yakuhai, with melds of flower tiles and under kanzen sakizuke, chankan | 156 scores, 12 waits, 195 lists of legal actions, 74 judgements, 6 chankan checks | All the same |
| Games under ruleset 2.0 rules: verification, positions and legal actions, the situation of a win, yaku and fu, the recorder, running again, evaluation | 12 games run by the Python game runner (7 on constructed walls, 5 between bundled players; 103 rounds, 42 wins, 725 decision points), 4 rounds on constructed walls started from 2 honba (pao, nagashi mangan, four winds after a nuki), and 1 check against the wall under a rule where a kan shrinks the wall | All the same |
| Game runner + bundled players under ruleset 2.0 rules: the same game as Python with the same seed (the same id) | 18 games (10 of the three-player ruleset with flower tiles, 8 under 4 bundled 2.0 rulesets; 5 of them ask every seat at the same time) | All the same |

Tests in the repository: `cd js && node test_game.js` (16 tests; the test data in js/testdata are made from the Python implementation by `python3 tools/gen_js_testdata.py`; add `--v2` to make again only the ruleset 2.0 part, js/testdata/v2.json and js/testdata/games2.jsonl).

## 4. What the JavaScript version does not have

- Conversion to the mjai form and connection to players that are other programs (gateway.py / mjai.py). A JavaScript player is passed as a function
- Import (logs of Tenhou and others → records), the command (cli), verification of annotation files (annotation.validate)
- For the complete verification of a ruleset (ruleset.md §5), Python is authoritative. JavaScript goes as far as the normal form, the id and the vocabulary
- The checks, the normal form and the calculation of the id of ruleset 2.0 are not in this file (`js/nmahjong-game.js`); they are in a separate file, `js/nmahjong-ruleset2.js` (§6). The conversion from 1.x to 2.0 is not in JavaScript (`ruleset2.convert` in Python; the command `ruleset convert`)
- `record.validate` takes the ruleset and the tileset as arguments (it does not look them up among the bundled data)

## 5. How it is built

`js/nmahjong-game.js` is a generated file made by joining `js/src/game_*.js` (`python3 tools/gen_js_game.py`). To change it, change src and join again.
After changing the Python side, put the same change into src and compare with `python3 tools/gen_js_testdata.py && (cd js && node test_game.js)`.

## 6. Files of ruleset 2.0

- When `G.normalize(rs)` receives a file whose `version` is `"2"`, it returns the same "form that runs a game" as `ruleset.normalize()` in Python: the file is turned into the 1.x form with only the inherited items, the defaults are filled in, and the items added in 2.0 are laid on top. The sections that exist only in 2.0 (furiten, overlapping calls, penalties, timing, manners, fees, the chips cap), the marks of visible tiles `marks`, and `extensions` go into `v2` (the game runner does not read them; the sets in `v2.marks` are not sorted either). Any other version that starts with `"2."` is an error. When the "form that runs a game" (the one that has `v2`) is passed again, it is returned as it is. `G.observe`, `G.judge`, `G.record`, `G.recorder`, `G.dealer` and `G.evaluate` take a 2.0 file as it is
- Where play follows the items added in 2.0: the fixed fu (`scoring.fixed_fu`), the breakdown of one honba (`scoring.honba`), the number of tiles the wall loses per kan (`wall_rules.kan_shrink`), nuki on the last draw (`nuki.on_last_draw`), nuki and ippatsu, double riichi and the like (`nuki.breaks_first_turn`), the replacement tile of a nuki and rinshan kaihou (`nuki.rinshan_yaku`), an indicator with no next tile (`dora.no_next`), winds that are always yakuhai (`yaku.common_winds` and the yaku `yakuhai_common`; 1 han for each triplet or kan), nuki tiles kept in the hand counted as dora (`nuki.dora_in_hand`), nuki tiles that cannot be discarded (`nuki.forbid_keep`), extra tiles that cannot be called. Under a rule without fu calculation, the `fu` of the result of a judgement is the fixed fu (20 under 1.x rules)
- Judgements that change under 1.x rules too (the same corrections as in Python): seven pairs with four of a kind (`yaku.chiitoi_four_of_kind`) are counted as a winning shape, in the waits and for tenpai / under a rule without furiten riichi, whether riichi can be declared is decided by whether the waits after discarding the riichi tile are in the seat's own river plus that tile (a tile passed in the same turn is not counted) / a triplet or a kan of a nuki tile that is always yakuhai (`nuki.as_yakuhai` is `common`) gets the yaku `yakuhai_common`
- `js/nmahjong-ruleset2.js` (the global `NMAHJONG_RULESET2`): `validate(rs)` (the check; returns [normal form, id, warnings]; an error is `Bad`; the sentences are the same as in Python), `normalForm(rs)`, `computeId(rs)`, `idWithoutTime(rs)`, `finalize(rs)` (puts the id again), `loads(text)` (reading JSON while checking duplicate keys, the range of numbers and the depth of nesting). The check of the items inherited from 1.x (the same as `ruleset.validate` in Python) is in it too. `js/test_ruleset2.js` confirms that the answers are the same as in Python (4,000 cases made by applying mutations to the 51 bundled rulesets and 2 samples: pass or fail, the id, the normal form, the id without time and the error sentences). Differences: an integer above 2^53 is refused when it is read (Python refuses it in the check); a decimal with an integer value (`3.0`) appears as `3` in an error sentence; in a ruleset with a key that looks like an integer (such as `"10"`), the order in which errors are listed can differ (an error found while making the normal form stops at the first one, so a different error may be reported; the ruleset is refused either way).
- The side that runs games (`G.normalize` and the like) assumes a file that has passed the checks, and uses the `id` written in the file as it is (it does not calculate it again). In the sections put into `v2`, only the values equal to the defaults are removed; sets are not sorted (a file whose sets are written in sorted order gives the same result as Python; the 51 bundled 2.0 rulesets are so). `normalize`, `validate` and `finalize` of `NM.ruleset` (layers 1 to 3) take 1.x files only
- The bundled 2.0 rulesets (nmahjong/data/rulesets-2.0/) are not in `js/bundled.js` (`B.rulesets` is still the 46 rulesets of 1.x). To use one, read the file and pass it. `v2_defaults` in `js/bundled.js` is the table of defaults of the sections that exist only in 2.0 (used when `v2` is made)
- The 2.0 settings that the game runner does not follow (variants of how dora are decided, furiten riichi for open riichi only, variants of the range of furiten, variants of how overlapping calls are decided, ways of going on after the time limit (ending with the current round is followed), required extensions, visible tiles, passing the dealership) are listed by `G.dealer.unsupported(rs)` (among the bundled 2.0 rulesets only `akagi`, which uses visible tiles, has one) in the same sentences as Python
