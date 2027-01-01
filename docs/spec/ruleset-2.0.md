# ruleset 2.0 — specification of the ruleset (nmahjong-ruleset 2)

The 1.x specification is ruleset.md. A 1.x file can be converted to 2.0 (§6).
Scope: the ruleset layer only. The tileset and the wall stay at 1.0, unchanged. The record and the annotation keep their form; only the id of the ruleset they refer to is new.
Normative words: MUST, MUST NOT, MAY. Addressees: [A] the authors of the specification; [W] the side that writes a ruleset (validators included); [R] the side that reads a ruleset (referee programs included).

This document is one of a pair with the **checking program** (`nmahjong/ruleset2.py`: the check of the form, the normal form, the id, the id without time, and the conversion from 1.x). Items, values and constraints MUST be the same in the text and in the checking program. A difference between them is treated as a defect.
The bundled 2.0 rulesets are in `nmahjong/data/rulesets-2.0/`; the tests are in `tests/test_ruleset2.py`. The collection of real rules written out in this format (45 files) is not included in the public version (§8). Which settings the bundled game runner follows, and which it does not, is in §11.

**Conditions this specification meets**
- Always zero cases of: (1) a sentence that can be read in two ways; (2) rules that behave differently and get the same id; (3) a major provision of a major real rule that cannot be written; (4) the collection of real rules disagreeing with its source text; (5) the text and the checking program disagreeing.
- "A rule with one behaviour can be written in two ways (and so has two ids)": except for what falls under "differences accepted from the start" (a) to (h) below, every kind that was found is made an error and put into the mechanical check.

**What an id promises**
- If the ids are the same, the rules are the same (always kept).
- **Supplements to the sentences of meaning**: when a situation that the "how it behaves" sentences of this document leave undecided is found after publication, a supplement (2.0.x) decides it in one way. A supplement changes neither how a file is written, nor the result of the check, nor the normal form, nor the id.
- **Corrections of mistakes in the way of writing and in the check**: when a difference between the text and the checking program, or between sentences of the text, is found after publication, it is corrected in 2.0.1 or later. A correction keeps rule 4 of §9: a file that was valid with the published checking program stays valid, and its id does not change. Only two things can be corrected: a sentence of the text (to agree with the checking program), and, in the direction of accepting more, a form that did not pass. When a form that must not pass was passing, it is made a warning, not an error. What was corrected is written in the list of changes. **A mistake by which different behaviours get the same id is not corrected in 2.0.x** (the promise not to change ids is kept). The ids are made again in a format of a higher generation (rules 1 and 12 of §9); until then, the form is named in the list of changes.
- Rules with different ids may still behave the same. The checking program makes an error of every kind of "second way of writing" that was **found before publication**, except (a) to (h) below. Those found after publication are handled by rule 6 of §9 (a warning). The bundled rulesets and the conversion program write in the one fixed way.
- The following are accepted from the start as having different ids even when the behaviour is the same:
  - (a) Rules that differ only in the marks of unknown ("not in the source" and "the default is asserted" are different settings).
  - (b) "Forbidden, with no penalty" and "allowed" (for example `flow.kuikae: "forbidden"` with `acts.kuikae` giving no penalty, and `flow.kuikae: "allowed"`. The first is a foul that is not punished; the second is not a foul).
  - (c) Ways of writing that come to the same amount by converting units (in a rule where the value of one chip is fixed, an entry fee of "500 in the reward unit" and "one chip". Where the number of chips is recorded, these behave differently).
  - (d) Relabelling within a vocabulary whose names carry meaning (the warning levels `caution` / `yellow` / `red`; the chombo names `minor` / `major`).
  - (g) **Different ways of dividing the rows of a penalty** (the sequence of conditional rows of `acts` in §3.3): the same mapping "case → result" written with the rows divided differently, in a different order, or with the conditions placed differently. The forms named in "Rules for writing rows" in §3.3 are errors; a way of dividing that is not in those rules may have a different id even when the behaviour is the same. The bundled rulesets and the conversion program write in the one fixed way.
  - (h) **Different allocations among the parts of a time allowance** (the combinations of free time, periods, rounding, minimum spend and cap in §4.2). The forms named in the constraints of §4.2 are errors; a combination that is not named and gives the same behaviour may have a different id.
  - Examples of (e): `per: "tile"` and `"once"` of `pay_others` in a row where the number of tiles can take only one value (`tiles_max: 1` and the like) / `passes_except_last_round` against `stays` and `passes` in a game of one round only or an endless game / the two values of `unmeasured` in a rule with neither calls nor kans / `at_own_win_or_exhaustive_draw` and `at_exhaustive_draw` for an act after which the player cannot win correctly (`noten_riichi`, `karaten_riichi`, a chombo written together with agari houki) / `repeat` of a warning whose `then` is a result that ends the game (`lose`, `disqualify`). / `at_exhaustive_draw` and `at_wall_exhaustion` in a rule with no abortive draws (likewise the two `at_own_win_or_…` values, and `exhaustive_draw` and `wall_exhaustion` of an entry fee) / `at_own_win_or_wall_exhaustion` and `at_wall_exhaustion` for an act after which the player cannot win correctly. / `"self"` and `"none"` of `dora.no_next` under a way of deciding in which the indicator itself is the dora (`"same"` of `dora.rule` and the like).
  - (e) Ways of writing that happen to be the same because of other settings of the rule (for example, in a rule with neither double ron nor a chombo with `replay: false`, an entry fee "per round" and one "per win + per draw").
  - Of the ways of writing that fall under (a) to (h), only the forms named under "Constraints" and "Forms that cannot be written" in each section are errors.
  - (f) Among the items inherited from 1.1.1 (§2), values that have no effect because of other settings (for example "kan dora used" in a rule with no kan; the honba points in a rule with additive scoring), and numbers that come to the same amount because the calculation rounds down (for example 999 and 1000 of `honba_points`). In the sections added in 2.0 (§3 to §4), and for the "values that have no effect" listed in §2, such values cannot be written (an error). For the items added in §2 (`honba`, `on_last_draw`, `kan_shrink`, `fixed_fu`, `breaks_first_turn`, `rinshan_yaku`, `dora_in_hand`, `no_next`, `common_winds`, `dealer_pass`), a value that has no effect cannot be written (an error) only in the forms named in the rules below the table of §2. Forms that are not named (for example a `dealer_pass` in a rule where the dealer never stays, or with `from_honba` above `max_honba`; `no_next: "self"` in a rule whose tileset has no tile kind without a next tile; `breaks_first_turn: false` in a rule with no ippatsu, no double riichi and no abortive draws) and other values of inherited items that have no effect are not errors.

---

## 0 The division

| Division | Content | Library | Id of the ruleset |
|---|---|---|---|
| **Rules of mahjong** | The rules of play (`wall_rules` `game_rules` `end` `settlement`) + the **rules of time** (`timing`) | Holds them | Included |
| **Manners** | What is asked of the players' conduct (`manners`) | Holds them | Not included |
| Room arrangements | Rotation of players (the second-place player sits out), opening and closing a table, substitutes and the number of returns, late arrival, delay for spectators, publication of records, automatic win and no-call buttons, the pause when nobody can call, deposits, fees per table or per time | **Does not hold them** (the platform) | — |
| Refereeing | The procedure of a ruling, the order in which reports are accepted, how time is measured, network delay | **Does not hold them** (the platform) | — |

- **The boundary**: something is a rule of mahjong if a referee program that does not know it can no longer say "the game was played under this rule". Something is a manner if it is asked of a player's conduct and, even when all of it is ignored, not one win, point, place, final score or penalty changes.
- **The place is decided by the cause**: a result caused by using too much time (expiry of time, long thought) goes in `timing.expiry`. A result caused by an act (a false ron, too many tiles, slamming a tile) goes in `game_rules.penalties`.
- **Deadlines** (until when something can be done) are gathered in one place, `timing.deadlines`.
- **One thing in one place, in one way.**
- The same ruleset may be used in rooms with different arrangements. The arrangements are not part of the id of the ruleset.

---

## 1 The form of a file, the normal form and the id

### 1.1 The top level

| Item | Required | Id | Content |
|---|---|---|---|
| format | MUST | Included | `"nmahjong-ruleset"` |
| version | MUST | Included | `"2"`. The generation of the id calculation. It does not change within 2.x. Every function reports a `"1.0"` file as "a 1.x file" and does not read it |
| name | MUST | Not included | A name for display. `[a-z0-9]+` joined by hyphens (no line breaks and the like) |
| id | MUST | — | §1.4. An error if it does not agree with the value calculated from the content |
| tileset | MUST | Only `id` is included | `{name, id}` (only these two; id is `sha256:` + 64 hexadecimal digits). Only `tileset.id` is used in the id calculation (`tileset.name` is not included) |
| players, hand_size | MUST | Included | An integer of 1 or more |
| winds | MUST | Included | An array of length players, of `E` `S` `W` `N` without repetition (ordered) |
| length | MUST | Included | `one` / `east` / `east_south` / `full` / `custom` / `endless` |
| rounds_total | Required when length is custom; otherwise cannot be written | Included | An integer of 1 or more. A number of rounds equal to that of a named length (`one` = 1, `east` = the number of players, `east_south` = players × 2, `full` = players × 4) can also be written. The meaning of custom is as in 1.1.1 (in 1.1.1, custom and the named lengths differ in how extension and the ending on a dealer repeat (renchan) apply). So, even with the same number of rounds, it is treated as a different rule (a different id), and conversion does not rewrite it |
| wall_rules | MUST | Included | The same items as 1.x (Appendix D). Unknown keys and `null` cannot be written. `rinshan_reserved: false` is the same as not writing it (removed in the normal form) |
| game_rules, end, settlement | MAY | Included | Objects. An omitted item has its default (§1.2). `null` cannot be written |
| timing | MAY | Included | The rules of time (§4) |
| unknown | MAY | Included | The set of paths of the items that the source does not state (§1.3) |
| extensions | MAY | Included | Private extensions (§1.6) |
| manners | MAY | **Not included** | Manners (§5). `null` cannot be written |
| meta | MAY | Not included | An object (`null` and an empty `{}` cannot be written; `spec` cannot be empty either). `source` (a string or an array of strings), `note` (a string), `spec: {written, requires}` (strings of the form `"2.1"`), `supersedes` (an array of ids, ascending and without repetition), `converted_from` (an id). Only these five |

An item that is not in the table MUST NOT be written at the top level. A function that reads a file MUST make an error of: a repeated key in one object, a value that is not a number (NaN, Infinity, a number so large that it becomes infinite), an integer of 18 digits or more, a byte sequence that is not UTF-8, nesting deeper than 40 levels, and input longer than 4 million characters. **Every function (reading, normal form, id, id without time, check, conversion) returns the one fixed error (`Bad`) for input whose form is wrong.** It MUST NOT raise any other exception.

### 1.2 The four kinds of item

Every item is one of the following four.

| Kind | Meaning when not written | Can it be written in unknown |
|---|---|---|
| **Default** | The default. All defaults are written in the tables and in `defaults.json` | Yes |
| **Required** | Not writing it is an error (when the parent object is written) | Yes (then the check of being required is lifted) |
| **Part** | That part **does not exist** (for example: no `cap_ms` = there is no cap on one move) | Yes (then "it is not known whether it exists") |
| **Undecided** | This rule **does not decide** that point (it is left to the table) | **No** (simply do not write it) |

- **Inherited items** (§2): every item inside an object with fixed keys under `game_rules` `end` `settlement` is "default" (as in the rules of 1.x). However, `scoring.honba` and `flow.dealer_pass`, added in §2, are "parts" (every item inside is required; an empty `{}` cannot be written; `honba` not written = the part does not exist, and the amounts are decided from `honba_points`; `dealer_pass` not written = there is no passing of the dealership). The form of the items inside a single whole value (§1.4) is in Appendix D, and "the value that is the same as not writing it" inside one is in Appendix C.
- An item written in a table as "required when …" (conditionally required) is "required" when the condition holds, and "MUST NOT be written" when it does not.
- "Does not exist" and "not decided" are different meanings. To say "does not exist": for a **part**, do not write it; for anything else, write it with a value (`"none"`, `"not_allowed"` and the like).
- `null` is not used in the items added in 2.0. Among the inherited items, `null` can be written only in the following seven, where it means "does not exist": `end.cold_points` `end.max_honba` `flow.max_kans_per_player` `scoring.limits.kazoe_from` `scoring.shibari.from_honba` `settlement.payout` `scoring.tsumo_table` (for the last two `null` is the default, so it is removed in the normal form).
- **Types are checked strictly.** 0 or 1 MUST NOT be written in a boolean item, a string or a boolean in a number item, `null` in an object item. A decimal with an integer value (`4.0`) is read as the integer (`4`) in every item (JSON cannot tell them apart).
- **Empty objects and empty arrays**:
  - In a default item that is "a single whole value" (§1.4), empty is a value (`marks: {}` is "no effects of marks", `pao.yakuman: []` is "no pao", `fees: []` is "no entry fees").
  - In a default item that is "an object with fixed keys", empty is "all defaults", the same as not writing it (removed in the normal form).
  - An empty object or an empty array MUST NOT be written in a **required, part or undecided** item (`timing: {}`, `acts: {}`, `when: {}`, `game: {}`, `unknown: []`, `extensions: {}` and so on).

### 1.3 unknown

The **set** of paths of the items that are not known because the source is silent.

- unknown is a **mark**; it does not change how a value is read. If the item has a value written, that value is read; if not, it is read as in §1.2.
- Its only effect on the check is (1) below ((2) confirms that nothing else changes):
  - (1) A **required** item (conditionally required items included) that is listed in unknown is not an error when it is not written. Listing an object in unknown does not lift the requirement of the required items inside it (list the required item itself).
  - (2) **Not one other check changes.** A mark lifts no constraint (a constraint is a rule between items). The same holds for a mark on an item that is written. Constraints are checked against the file as written:
    - A "default" item that is not written is checked as its default (a mark makes no difference).
    - When a "required" or "part" item is not written (including when a mark saves it from being a missing required item), the item is checked as "absent, with no value". In the **condition** of a constraint ("when X is v", "when X exists"), an X that is not written matches no value and does not count as "exists" (it does count for "when X is not v" and "when X does not exist"). When the **demand** of a constraint ("X MUST be …") is about the value or content of the unwritten X itself, it is not checked (the absence of X is handled by (1)).
    - When judging a demand needs the value of a required item that is not written (the value to compare with is not written; the material for the "reachable time" is not written; `seat_kind` or `role`, which decide the shape of the sets, is not written), that constraint is not checked. **This rule is applied only when the demand is still undetermined after applying the rule for "conditions" and the rule for "a demand about the item itself" above.**
    - The material for the "reachable time" is, for a stage, `bank.initial_ms`, `increment.max`, and `count`, `ms` and `moves` of `periods`. The reachable time of a stage in which one of these is not written is treated as infinite (the `cap_ms` of that stage does not count as "unreachable"; `increment.within_ms` is compared with `cap_ms` if there is one). The **conditions** inside the way the reachable time is decided (`carry_over` of the previous stage is true; `increment` of the response is true), and the condition inside the rule for sets by `role` (`bank.restore` is hand), are treated as conditions (not written = no match).
    - The unreachable `cap_ms` of a scene (response, declaration of tenpai, confirmation of the result) is not checked if even one stage has material for the reachable time that is not written. The shape of the sets (the four shapes; sets with the same content) is not checked if `seat_kind` or `role` of any set is not written, even when it would be decided by the number of sets or by the values that are written.
    - When several values are compared ("the smallest `initial_ms`" and the like), only the values that are written are compared. "The same content" (of sets, stages, definitions) is compared between the forms as written.
    - An empty object (`{}`) cannot be written even if every required item inside it is marked (mark the object itself, and do not write it).
    - Examples: `reset` cannot be written in a stage where `bank.restore` is not written and is marked (it does not meet the condition "only when never"). When `unmeasured` is not written and is marked, `hand_first_move` cannot be written (it does not meet "only when none"). When `sets` is not written and is marked, `rounding` and `min_spend_ms` are none and 0 (it does not meet "only when there is a bank").
    - Examples: `after_kan.restart_free: true` cannot be written in a set where `stages` is not written and is marked (it does not meet the condition "only when there is a stage with free time"). When `response.clock` is not written and is marked, the other items of the response cannot be written (it does not meet "only when clock is asked_seats"). When `periods.moves` of an `on_enter` is not written and is marked, "moves is 1" is not checked (the demand is about the unwritten item). When `expiry.move.results` is not written and is marked, "a result that ends … is needed" is not checked (likewise). A definition or level that only that result used counts as "not used".
    - A mark on an inherited item is checked against the normal form (a "value that is the same as not writing it", removed by Appendix C, cannot be pointed to; `visible_where` of `marks` cannot be pointed to).
  - Of the items added in §2, `/game_rules/scoring/honba`, `/game_rules/scoring/fixed_fu`, `/game_rules/nuki/on_last_draw`, `/game_rules/nuki/breaks_first_turn`, `/game_rules/nuki/rinshan_yaku`, `/game_rules/nuki/dora_in_hand`, `/game_rules/dora/no_next`, `/game_rules/yaku/common_winds` and `/game_rules/flow/dealer_pass` can be pointed to. For `honba` and `dealer_pass`, the required items inside (`/game_rules/scoring/honba/tsumo_each`, `/game_rules/flow/dealer_pass/from_honba` and so on) can be pointed to as well (the parent object must then be written in the file). Nothing inside `wall_rules` (`kan_shrink` included) can be pointed to. The display names that are not part of the id (`/settlement/unit/name`, `/settlement/payout/unit/name`) cannot be pointed to.
- **How a path is written**: JSON Pointer (RFC 6901). It begins with `/`; an empty segment and a trailing `/` are not allowed. An array index is `0` or ASCII digits not beginning with 0.
- **The empty string (`""`) cannot be written in any string item** (including `name`, `tileset.name`, the display name of a unit, `meta.note`, `meta.source` and the texts of manners; the same for items that are not part of the id. Values inside `extensions` are excepted).
- **What can be pointed to**:
  - The sections added in 2.0 (`furiten` `claims` `penalties` `dora.rule` / `cycle` / `spread` `fees` `chips_cap` `timing`): default, required and part items, and objects that contain only those. An "undecided" item, and an object that contains an "undecided" item (`/game_rules/penalties`, `/timing`, `/timing/expiry` and the like), cannot be pointed to. To point to a required or part item, the parent object MUST be written in the file (not allowed either when the parent is a value such as `"none"`).
  - To point to an item inside an item whose value is "either a value or an object" (`claims.simultaneous`, `clocks`, `game` and the like), that item MUST be written as an object.
  - Inside an object whose keys are named by the user (`results.chombo` and the like), only what is under a **name that remains in the normal form** can be pointed to (not what is under a name that is removed because its content equals the default; in that case point to the object itself, `/game_rules/penalties/results/chombo`).
  - Inside an "ordered" array, only the indices present in the file can be pointed to. **Nothing inside a set, and nothing inside an "object whose form changes with its kind" added in 2.0 (a result, `pay`), can be pointed to. For deadlines (`timing.deadlines`), neither a name nor anything inside can be pointed to** (they are "undecided" items: if not known, do not write them).
  - **In the rows of penalties (inside `penalties.acts`), none of an act, a step, a row, or `when` and `results` inside a row can be pointed to** (`acts` is of the kind "undecided": a row that is not known is not written). The results of an expiry of time (`/timing/expiry/slow_play/results` and the like) are required items inside `expiry`, so they can be pointed to.
  - Inherited items: an item under `/game_rules/…` `/end/…` `/settlement/…` that exists in the form with the defaults applied (second level and below), and the four items that have a value when not written (`flow.next_dealer` `flow.tenpai_declaration` `scoring.tsumo_table` `yaku.wheel`). A path can go as far as the keys of objects can be followed (also the keys inside `settlement.uma` and `settlement.payout`). Nothing inside a set, and nothing inside `settlement.chips` or `mark_overrides`, can be pointed to. An array index is allowed only for `settlement.external_points`. An item that does not exist in 2.0 (§2) cannot be pointed to. Besides these, only `/tileset` (the tileset is not in the source) can be pointed to.
- No repetition. The order of writing is free; in the normal form the paths are sorted in ascending order of the code points of the strings. A path and a path below it MUST NOT be written together.

### 1.4 The normal form and the id

- **Kinds of object** (Appendix B):
  - **Object with fixed keys**: an object whose item names are decided by the specification. It is compared with the default **item by item**.
  - **A single whole value**: an object whose keys are named by the user, an object whose form changes with its kind, and every array. It is compared with the default **once, as a whole**. Defaults are not laid over it item by item (if `marks: {"gold": …}` is written, the only mark is gold).
- How the **normal form** is made (in this order):
  1. Turn decimals with an integer value into integers (absolute value at most 2^53−1), check the ranges of numbers, and check the types and the form (§1.2, Appendix D; an error if they do not fit).
  2. Inside a single whole value, remove "the values that are the same as not writing them" of Appendix C (nested ones from the inside).
  3. Sort the arrays that are "sets" in ascending order (nested ones from the inside; by code point if all elements are strings, otherwise by the bytes of the canonical JSON of the elements). Two equal elements are an error (compared after step 2).
  4. Remove every **default** item whose value equals the default (steps 2 and 3 are applied to the default as well before comparing). An object with fixed keys is compared item by item, and when all of its items have been removed the object itself is removed.
  5. Required, part and undecided items stay as written.
- Conditional defaults are all written in `defaults.json` as data: the defaults that apply only when `enabled: true` (`enabled_defaults`), the defaults when `scoring.table` is additive (`additive_defaults`), the default of `uma` by number of players (`[30,10,-10,-30]` for four; otherwise 0 for each player), and the items that have a value when not written (`optional_keys`: `flow.next_dealer` `flow.tenpai_declaration` `scoring.tsumo_table` `yaku.wheel`). These are removed in the same way.
- **Constraints and the check of required items are applied to the normal form** (a constraint across sections looks at the normal form with the defaults applied).
- Canonical JSON: UTF-8; keys in ascending order of code points (this differs from the order of UTF-16 code units of RFC 8785); the only separators are `,` and `:`; no whitespace; non-ASCII characters as they are. Numbers are in the shortest notation of ECMAScript (an integer value has no decimal point: `4.0` is `4`).
- **Keys**: a key whose name the specification decides, and a name whose vocabulary the specification decides, is `[a-z0-9_]+`. A key named by the user (the name of a mark, a wind, the name of a rank, the name of a system of external points) is a non-empty NFC string that contains no control character, `/` or `~`. The key of an extension is a reverse domain name (`[a-z0-9-]+(\.[a-z0-9-]+)+`).
- **Strings**: a reader does not convert them; it only checks them. A string that is not NFC, or that contains a control character (U+0000 to U+001F, U+007F; line breaks included) or a lone surrogate, is an error, in keys and in values alike (inside `extensions` only lone surrogates are looked at: with one, the id cannot be calculated). The key `__proto__` cannot be written in any object (inside extensions too; depending on the implementation language it would be dropped silently). Code points unassigned in Unicode are not looked at (no table of assignments is bundled).
- **Numbers**: an integer has an absolute value of at most 2^53−1. A number that is not an integer (a decimal) MUST, anywhere in the file (inside extensions too), satisfy `round(x × 1000) ÷ 1000 = x` and have an absolute value of at most 2147483.648. A decimal can be written only in `settlement.uma`, `rank_points` of `external_points`, `payout.per_pt`, `payout.chip_value`, and inside extensions. For numbers in this range, the notation of ECMAScript and the shortest round-trip notation of each language agree (no exponent notation). **A function that makes the normal form MUST fail on a number outside the range.**
- **id** = `"sha256:"` + (the SHA-256, as 64 hexadecimal digits, of the canonical JSON of the normal form without `id`, `name`, `meta`, `manners` and `tileset.name`).
- **Id without time** (calculated; not written in the file) = calculated from the normal form after removing `timing.clocks`, `timing.game`, `timing.expiry` and the paths of unknown that point below them (and, if `timing` or `unknown` becomes empty, removing that too).
  - Rules that differ **only in the settings** of the time allowance of a turn, the cut-off time of the game, and the results caused by time have the same value.
  - `timing.deadlines` (the deadlines) is not removed (it changes whether a ron or a call is established).
  - A chombo definition or a rule for warnings (`penalties.results`) added only for an expiry of time, and extensions, are not removed. If they differ, the id without time differs too.
  - **The display name of a unit (`settlement.unit.name`, `settlement.payout.unit.name`) is not part of the normal form or of the id** (it is a string for display, treated like the name of the ruleset).
  - When an item is added to `timing` in the future, whether it is removed from the id without time is decided when it is added, and written here.
- The Python and the JavaScript implementations MUST pass common test data (input → bytes of the canonical JSON → id).

### 1.5 Unknown items and unknown values

- **May be ignored**: `manners`, `meta`, and an extension with `"required": false`. **Everything else must be understood.**
- [R] On reading an item that must be understood and is not known, or an unknown value of an item that must be understood, the reader MUST report it, with its path, as "a setting that cannot be followed". It MUST NOT ignore it or put a default in its place.
- [R] For an unknown item that may be ignored, the reader MAY warn and continue. It MUST keep unknown items when saving, without deleting them.
- [R] The id of a ruleset that contains unknown items is not recalculated; it is "unverified", and MUST NOT be treated as "agreed". A reader that knows everything always recalculates, and refuses the file if the id does not agree.

### 1.6 Extensions

- The only place is `extensions` at the top level. The form is `{"<reverse domain name of the owner>": {"required": true|false, …}}`. `required` is required.
- Extensions are part of the id (and of the id without time). The name of an extension does not change even after it becomes an official item. The method of a leading `x-` is not used.
- Arrays inside an extension stay in the order written (they are not sorted).

---

## 2 Items inherited from 1.x

Names, meanings, values and defaults are inherited as in 1.1.1. Whether an array is "ordered or a set" is in Appendix A, the kinds of object in Appendix B, "the values that are the same as not writing them" inside a single whole value in Appendix C, and the forms of the single whole values and of the wall in Appendix D. The only difference from 1.x is that the check is stricter:
- Types are checked strictly. `null` only in the seven items. An unknown key is an error anywhere. The same element cannot be written twice in a set.
- The same value cannot be written in two ways ("forms that cannot be written" in Appendix D): `"yakuman:1"` in a yaku override (write `"yakuman"`); `{closed, open}` with the same han concealed and open (write one number); `open: null` (do not write it); an empty `{}`; an override equal to the value of the yaku table; `false` for a yaku that is not in the table / in the renchan settings by round wind, a value equal to the setting that does not depend on the round wind, and an empty wind / in `uma.threshold`, a number equal to the return points or to the starting points / a mark whose only effect is `none` / writing a condition together with one that contains it / for chips, two rows that differ only in `when` being tsumo and ron (write one row without `when`), and all kinds in `kan_kind` / a second element of `mark_overrides` pointing to the same tile and the same mark / `external_points` is in ascending code-point order of `system`.
- **Values that have no effect** cannot be written (a rule about the values that remain in the normal form, that is, values different from the default): `dora.values` for a dora that is not used (`dora.ura` or the like is false) / the details of fu in a rule that does not use fu (`scoring.fu.enabled` is false) / the details of shibari in a rule with no shibari (`scoring.shibari.from_honba` is null) / `scoring.tsumo_loss` in a rule that is not for three players / `flow.max_kans` in a rule with no kan (a rule with no kan is written `flow.kan_kinds: []`; `max_kans: 0` cannot be written).

**Items added in 2.0 to the inherited sections** (for each, not writing it gives the same behaviour as 1.1.1. There is one exception: under a 1.x rule with `nuki.as_yakuhai: "common"`, a correction of the judgement now gives the yaku `yakuhai_common` to a triplet or a kan of the nuki tile; §6):

| Item | Kind | Content |
|---|---|---|
| `game_rules.scoring.honba` | Part | `{"ron": 0 or more, "tsumo_each": 0 or more}` (both required). Per honba, the amount the player who dealt in pays on a ron (ron), and the amount one player pays on a tsumo (tsumo_each). Not written = decided from `honba_points` as in 1.1.1 (when `payment` is `"standard"` and the scoring is not additive: one player's share on a tsumo = `honba_points` ÷ 3 rounded down, ron = that × (players − 1). Honba under other ways of payment and under additive scoring is also as in 1.1.1). When one player pays everything, as in liability payment (pao), the honba is the `ron` amount even for a win by tsumo. When payment is made as for a win by tsumo, as in nagashi mangan, it is `tsumo_each`. A table of three-player mahjong with "1,000 points per honba" meaning 1,000 on a ron and 1,000 from each player on a tsumo is written with this |
| `game_rules.nuki.on_last_draw` | Default (`false`) | Whether a nuki can be made in the turn with 0 tiles left to draw (the turn of the last draw), whether with the tile drawn in that turn or with a tile already in the hand. false = it cannot (the same as 1.1.1). true = it can while tiles for replacement remain. When `rinshan_yaku` is true, the replacement tile is treated as a replacement tile (rinshan), as in 1.1.1 (it is not haitei). When it is false, the row of `rinshan_yaku` applies (if it is the last tile of the round, it is treated as haitei) |
| `wall_rules.kan_shrink` | Part | An integer of 1 or more. In a rule that sets aside the tiles for replacement (`rinshan_reserved`), the number of tiles moved, for each kan, from the end of the live wall to the dead wall (the tiles that can be drawn decrease by that number). When fewer tiles than this number remain to be drawn, a kan cannot be made. In a rule that writes `kan_shrink`, once the tiles set aside for replacement (the number written in `rinshan`) are used up, neither a kan nor a nuki can be made. A rule that does not write `kan_shrink` is as in 1.1.1 (after they are used up, the replacement is taken from the end of the live wall, and the tiles that can be drawn decrease by that). Not written = no shrinking (the same as 1.1.1). A nuki does not shrink the wall |
| `game_rules.scoring.fixed_fu` | Default (`20`) | One of `20`, `30` and `40`. In a rule that does not calculate fu (`scoring.fu.enabled` is false), the fixed fu used for calculating points. 20 = the same as 1.1.1. A ron of 3 han by a non-dealer is 2,600 points (in units of 100) / 3,000 points (in units of 1000) with 20 fu, and 3,900 points (in units of 100) / 4,000 points (in units of 1000) with 30 fu. This fixed fu is written in the result of a judgement and in `fu` of a record (20 for a 1.x file) |
| `game_rules.nuki.breaks_first_turn` | Default (`true`) | Whether a nuki cancels ippatsu, double riichi, tenhou, chiihou and renhou, and prevents the abortive draws "nine terminals and honors" and "four winds". true = it is treated like a call and does so (the same as 1.1.1). false = it does not (for each of ippatsu, double riichi, tenhou, chiihou, renhou, "nine terminals and honors" and "four winds", the nuki is counted as not having happened) |
| `game_rules.nuki.rinshan_yaku` | Default (`true`) | Whether a tsumo on the replacement tile of a nuki is treated as a rinshan tsumo. true = it is (the same as 1.1.1; the win has rinshan kaihou and is not haitei). false = it is treated as an ordinary tsumo: no rinshan kaihou, and the special fu of a rinshan tsumo (`scoring.fu.rinshan_tsumo_fu`) and the conditions of marks (`rinshan_ok`) are also counted as not rinshan. Then, if the replacement tile is the last tile of the round, the win is treated as haitei. A tsumo on the replacement tile of a kan is a rinshan tsumo in either case (it has rinshan kaihou) |
| `game_rules.nuki.dora_in_hand` | Default (`"none"`) | Whether a nuki tile (a tile kind in `nuki.tiles`) that is kept without being set aside counts as nuki dora. `"none"` = it does not count. Only the tiles set aside are nuki dora (the same as 1.1.1). `"hand"` = the tiles in the concealed hand (including tiles in a concealed kan) also count, `nuki.value` each. Tiles in a pon, open kan or added kan do not count (a pon makes them no longer dora). `"all"` = tiles in a pon, open kan or added kan also count. With any value, when a tile set aside or kept is also the tile that follows a dora indicator, it also counts as ordinary dora (added separately from nuki dora; for example, when the indicator is West, one North set aside is 2 han: 1 han of nuki dora and 1 han of dora) |
| `game_rules.dora.no_next` | Default (`"none"`) | What to do when the tile kind of a dora indicator has no "next tile" (an extra tile of the tileset and the like; number tiles, wind tiles and dragon tiles always have a next). `"none"` = no dora (the same as 1.1.1). `"self"` = that tile kind itself is the dora. It is counted for the tiles set aside by nuki (a tile kind with no next tile forms neither a set nor a pair, so a player never wins with one left in the hand; when one was ponned or kanned, it is counted for those tiles too). It is added separately from `nuki.value` of the nuki dora |
| `game_rules.yaku.common_winds` | Default (`[]`) | A set of wind tile kinds (`"E"` `"S"` `"W"` `"N"`). A wind listed here is always treated as a yakuhai, even when it is neither the seat wind nor the round wind (each triplet or kan gets 1 han of the yaku `yakuhai_common`; 2 han if two kinds are both triplets; the fu of a pair is the same as for a yakuhai pair). When it coincides with the seat wind or the round wind, only the yaku of the seat wind or round wind is counted (`yakuhai_common` is not added). This setting is separate from nuki: whether the listed tile is set aside is decided by `nuki.tiles` (for example, three-player "North is not set aside but is always a yakuhai" = `common_winds: ["N"]`, with `"N"` not in `nuki.tiles`). The same yaku `yakuhai_common` is also given under `nuki.as_yakuhai: "common"` of 1.1.1 (the nuki tile is always a yakuhai) |
| `game_rules.flow.dealer_pass` | Part | Passing the dealership. `{"kind": "optional" or "forced", "from_honba": an integer of 1 or more, "honba": "clear" or "keep"}` (all three required). At a point where the dealer would stay (where, by `flow.renchan` including `by_bakaze`, `renchan_on_abort` and `nagashi_mangan.renchan_if_dealer_tenpai`, the dealer remains the dealer for the next round; under `next_dealer: "winner"`, a dealer win, or a draw after which the dealer stays; a round ended by a chombo after which the dealer remains is not included), when the honba count of the round that ended (the count that round was played with, before any increase) is `from_honba` or more, the dealership moves to the next seat (example: `from_honba: 5` = it moves when a round at 5 honba ends with the dealer staying; the same dealer never plays 6 honba; honba also grow on draws, so this is not necessarily the number of times that dealer stayed). `kind`: `"optional"` = the dealer may choose (if not passed, the dealer stays; the dealer chooses after the result of the round is settled and before the next deal), `"forced"` = it always moves. `honba`: the honba of the round after the move. `"clear"` = 0 after a win or a draw alike, `"keep"` = the count it would have been had the dealer stayed. When it moves, the game goes on **exactly as when the dealer loses the dealership**: the round advances, and if that round is one after which the game ends when the dealer changes (the last round and the like), the game ends in the same way (the extension likewise). `end.agari_yame`, `end.tenpai_yame` and `end.extension.renchan_first` apply only when the dealership is not passed (the dealer stays) (in a round where agari-yame or tenpai-yame can be chosen, an `"optional"` dealer chooses one of: stop, pass, stay). `end.max_honba` is checked against the honba of the round after the move. Not written = there is no passing of the dealership (the same as 1.1.1) |

- `honba` can be written only when `scoring.payment` is `"standard"` and the scoring is not additive (`scoring.table` is not `"additive"`); otherwise it has no effect. When `honba` is written, `honba_points` MUST NOT be written (it has no effect; the default 300 is the same as not writing it, so it passes). A value whose ron amount is "one player's tsumo share × (players − 1)" is written not with `honba` but with `honba_points` (= one player's tsumo share × 3).
- `on_last_draw` can be written only in a rule that has nuki (`nuki.enabled`) and sets aside the tiles for replacement (`rinshan_reserved` is true) (in a rule that does not set them aside, each replacement takes one tile off the wall, so no replacement is possible with 0 tiles left).
- `fixed_fu` can be written only when `scoring.fu.enabled` is false and `scoring.table` is `"standard"`. `breaks_first_turn`, `rinshan_yaku` and `dora_in_hand` can be written only in a rule with nuki (`nuki.enabled` is true). `dora.no_next` can be written in any rule (in a rule whose tileset has no tile kind without a next tile it has no effect; (f) at the beginning. Under a way of deciding in which the indicator itself is the dora, `"self"` and `"none"` behave the same; (e) at the beginning). When `nuki.as_yakuhai` is `"common"`, the same tile as a nuki tile (`nuki.tiles`) MUST NOT be written in `common_winds` (it is already always a yakuhai).
- **Extra tiles cannot be called**: an extra tile of the tileset (a tile that is neither a number tile nor an honor tile, such as a flower tile) cannot be used for a pon, a kan (concealed kan, added kan, open kan) or a chi. This is fixed behaviour, not a setting. A nuki tile that is an honor tile, such as North, can be used for a pon or a kan (whether it can be discarded is `nuki.forbid_keep`).
- `kan_shrink` can be written only when `rinshan_reserved` is true. It cannot be written in a rule with no kan. In a rule with no nuki, `1` cannot be written (the behaviour would be the same as the way of writing without setting aside).
- When `rinshan_reserved` is true: a negative position cannot be written in `rinshan` (the tiles set aside are written by their position in the dead wall). When `kan_dora` or `kan_ura` has a negative position (a position counted from the end of the live wall), `kan_shrink` is required, and the depth (absolute value) of the i-th position (counting from 1) MUST be at most `kan_shrink × i` (a tile that has not left the live wall by the i-th kan cannot be an indicator). The depth of a negative position is, as in 1.1.1, at most the number of tiles of `dead_wall`.
- **Because of these two rules, a file with "setting aside + negative positions" that passed the check in 1.1.1 cannot be written in 2.0** (in 1.1.1 the behaviour was that somebody drew the same tile as an indicator; see "What cannot be converted" in §6). None of the 46 bundled rulesets is such a file.

Items that are not inherited (an error if written in a 2.0 file; they cannot be pointed to by unknown either):

| 1.x | 2.0 |
|---|---|
| `version: "1.0"` | `version: "2"` |
| `game_rules.flow.riichi.furiten_riichi` | `game_rules.furiten.riichi` (§3.1) |
| `game_rules.penalties.chombo` / `false_call` / `noten_riichi` | `game_rules.penalties.results` / `acts` (§3.3) |
| `end.time_limit_sec` | `timing.game` (§4.4) |
| `settlement.payout.fees` | `settlement.fees` (§3.6) |

---

## 3 Items added to, or made anew in, the rules of play

### 3.1 game_rules.furiten — furiten (all "default"; the first value is the default)

| Item | Value | Content |
|---|---|---|
| river | `"all_waits"` / `"discarded_only"` / `"none"` | Furiten by the player's own discards (the river). all_waits = if even one kind of the waits is in the player's own river, no wait can be ronned. discarded_only = only the tile kinds the player has discarded cannot be ronned. none = no furiten by the river |
| river_counts | `{"kakan": false, "nuki": false, "called": true}` | The tiles counted as the river. kakan = a tile the player exposed by an added kan; nuki = a tile the player set aside by nuki; called = a discard of the player that another player called |
| same_turn | `"until_own_discard"` / `"until_own_draw_discard"` / `"none"` | Furiten by passing. until_own_discard = after passing a tile that could have been won on, no ron until the player's own next discard (a discard after a call also releases it; a turn skipped by another player's call does not). until_own_draw_discard = until the player next **draws** and discards (a discard after a call does not release it) |
| same_turn_scope | `"all_waits"` / `"same_tile"` | The range of the furiten by passing. same_tile = only the same tile kind as the one passed cannot be ronned. **It applies only to a pass while not in riichi, and to a pass after riichi when `riichi_pass.effect` is `"same_turn"`.** When `effect` is `"permanent"`, a player who has passed even once after riichi cannot ron on any tile until the end of the round (this item is not applied) |
| pass_counts | `{"yakuless": true, "chankan": true, "nuki": true}` | What counts as a "pass". yakuless = a tile that could not be won on for lack of a yaku; chankan = the tile of an added kan that could have been robbed; nuki = a tile another player set aside by nuki. Applied alike to a pass before riichi (same_turn) and a pass after riichi (riichi_pass) |
| riichi_pass | `{"allowed": true, "effect": "permanent"}` | Passing after riichi. allowed = whether passing is allowed (when false, the penalty is `pass_after_riichi` of the penalty table. Whether a player can win after a forbidden pass is decided by effect and `tsumo.riichi_pass`, whatever the value of allowed). effect = after a pass: `"permanent"` (no ron until the end of the round) / `"same_turn"` (treated like a pass while not in riichi) / `"none"` (a pass after riichi never makes the player furiten; not furiten by passing either) |
| tsumo | `{"river": true, "same_turn": true, "riichi_pass": true}` | For each kind of furiten, whether a win by tsumo is possible. When two or more kinds of furiten apply at once, a win by tsumo is possible only when the values of all the kinds that apply are true. In a setting whose range is decided by tile kind (`river: "discarded_only"`, `same_turn_scope: "same_tile"`), that kind of furiten applies **only when the tile drawn is of a tile kind that cannot be ronned**. For furiten by passing after riichi (whether effect is permanent or same_turn), `riichi_pass` is used |
| riichi | `"allowed"` / `"forbidden"` / `"open_only"` | Whether riichi can be declared while furiten. When the value is not `"allowed"`, the result is `furiten_riichi` of the penalty table. **Furiten here means only this: the waits after discarding the riichi tile, compared with the player's own river including the riichi tile (the tiles counted by `river_counts`). If even one kind of the waits is in the river, it is a furiten riichi (the same whether `river` is `"all_waits"` or `"discarded_only"`).** A tile another player discarded in the same turn (a pass) is not counted (it disappears when the player discards). The bundled game runner of 1.1.1 also counted the tiles other players discarded in the same turn, and did not count the tile about to be discarded. The meaning in 2.0 is as written here |

A "wait" is a tile kind that makes the hand a winning shape, with or without a yaku.

Constraints ("MUST NOT be written" is a rule about the values that remain in the normal form, that is, values different from the default. A value equal to the default is removed in the normal form):
- When `river: "none"`, `river_counts` and `tsumo.river` MUST NOT be written.
- **A "pass" is counted as in 1.1.1**: a tile of the waits (including the tiles counted by `pass_counts`) came out and the player did not ron. Whether a ron would have been established then (whether it could not be won on because of furiten or the lack of a yaku) does not matter. However, the penalty act `pass_after_riichi` (§3.3) applies only when the player passed a **tile on which a ron would have been established** (passing a tile that cannot be ronned because of furiten and the like is not the penalty act).
- A ron that was declared but not established (it lost in the overlap of §3.2; it was past the deadline; it was not established after a restatement) also counts as a pass. However, a ron that lost in the overlap, or was past the deadline, is not the penalty act `pass_after_riichi` (the player tried to ron).
- "Draws and discards" of `same_turn: "until_own_draw_discard"` is a discard after a draw from the wall (a replacement tile included). A discard after the replacement tile of an open kan, a concealed kan or an added kan counts as "draws and discards". A discard after a chi or a pon does not.
- When `same_turn: "none"`, `same_turn_scope` and `tsumo.same_turn` MUST NOT be written. `"same_turn"` MUST NOT be written in `riichi_pass.effect`. If in addition `riichi_pass.effect` is `"none"`, `pass_counts` MUST NOT be written either.
- In a rule with no calls (none of chi, pon and open kan), `same_turn: "until_own_draw_discard"` MUST NOT be written (it is the same as until_own_discard).
- When `riichi_pass.effect: "none"`, `tsumo.riichi_pass` MUST NOT be written.
- When `river` is `"none"`, `riichi` MUST NOT be written (a furiten riichi is decided only by the river after the riichi tile is discarded, so it cannot happen in a rule with no furiten by the river).
- When `riichi: "open_only"`, `flow.open_riichi.enabled` MUST be true.
- In a rule where a pass after riichi always leads to agari houki (this_hand) or to an immediate chombo (`pass_after_riichi` is one unconditional row that has that result), `riichi_pass.effect` and `tsumo.riichi_pass` MUST NOT be written (they have no effect).
- In a rule with no calls, `river_counts.called` MUST NOT be written.
- In a rule with no nuki (`nuki.enabled` is false), `river_counts.nuki` and `pass_counts.nuki` MUST NOT be written. In a rule with no added kan (kakan is not in `flow.kan_kinds`), `river_counts.kakan` and `pass_counts.chankan` MUST NOT be written.

### 3.2 game_rules.claims — how overlapping calls and rons are decided (all "default")

When two or more players declare ron, pon, kan or chi on one tile **within the deadline**: this section decides which one is established. How several rons are handled is in the inherited `flow.double_ron` and `flow.triple_ron`.

| Item | Value | Content |
|---|---|---|
| audible | `"not_required"` / `"required"` | required = a declaration that is not spoken is void (the penalty is `no_declaration`) |
| precedence | `"by_kind"` / `"first_declared_calls"` / `"first_declared_all"` | by_kind = decided by kind, without regard to who declared first (ron > pon and kan > chi). first_declared_calls = only between pon or kan and chi, the one declared first; a ron has priority whatever the timing. first_declared_all = the one declared first, ron included |
| simultaneous | `"unclear"` / `"unless_markedly_late"` / `"never"` / `{"window_ms": an integer of 1 or more}` | The standard for "simultaneous". unclear = simultaneous unless it is clear which was first. unless_markedly_late = the later one is "later" only when it is **markedly** late; otherwise simultaneous (slightly late is simultaneous). never = never simultaneous (always the earlier one; at exactly the same time, by kind, then by the seat nearer to the discarder). window_ms = simultaneous if the difference from the first declaration is at most this value. Between declarations regarded as simultaneous, the decision is by kind (for the same kind, the seat nearer to the discarder) |

- A declaration that loses here is not an empty pon or an empty chi (`empty_call`). There is no penalty either.
- **A declaration that is not correctly established (a ron with no yaku, a pon on a tile that cannot be called, and other spoken declarations that are penalty acts), and a declaration withdrawn before the tiles were exposed or the hand revealed, are not part of the overlap.** When one is withdrawn, the decision is made again among the remaining declarations. A declaration established after a restatement (§3.3) is treated as declared **at the time of the restatement** for the overlap and the deadline (if, at the time of the restatement, the deadline of the declaration restated to has passed, it is treated as a declaration that is not correctly established). The decision is made among the remaining declarations only (the act of the penalty table is applied to the player who made the declaration that is not established).
- When `simultaneous` is written as an object, `window_ms` is required. An empty object (`{}`) cannot be written.
- When rons overlap, they are decided by `flow.double_ron` and `flow.triple_ron` (including "only the nearest player wins"), whatever the value of `precedence`. `first_declared_all` means that the timing between a ron and a call is looked at: among the declarations within the deadline, **the earliest ron** and **the earliest call** are compared. If the ron is earlier, no call is established, all the rons declared within the deadline are valid, and they are decided among themselves by `double_ron` and `triple_ron` (rons declared later included). If the call is earlier, the call is established and no ron is (when calls overlap, the one established is the one decided by the rule between chi and pon or open kan = the one declared first; if simultaneous, by `simultaneous`).
- Constraints: when `precedence: "by_kind"`, `simultaneous` MUST NOT be written. `first_declared_calls` MUST NOT be written in a rule that does not have both "chi" and "pon or open kan" (it is the same as by_kind). `precedence` and `simultaneous` MUST NOT be written in a rule for two players or in a rule with no calls (declarations do not overlap).

**What goes here and what goes in the deadlines of §4.1**:
- A sentence that says only "of two declarations the later one loses", where the late declaration is not a foul → `precedence`.
- A sentence that says "a markedly late declaration is not established / is a foul" (it applies even with no declaration by anyone else) → `timing.deadlines` (`{"by": "adjudicator"}`). The penalty is `late_declaration`.
- An event of the progress of another player's call (`call_started` and the like) cannot be written in the deadline of pon, kan or chi (§4.1). The order between calls is written here (`precedence`).

### 3.3 game_rules.penalties — penalties (results caused by an act)

#### results — definitions of named results (all "default")

| Item | Default | Content |
|---|---|---|
| chombo | `{"standard": {"pay": {"kind": "rank_points", "value": 20}, "replay": true, "honba_increase": false, "dealer_on_own": "stays", "dealer_on_other": "stays", "riichi_sticks": "returned"}}` | **Name → definition of a chombo** (a single whole value). The vocabulary of names: `standard` (an ordinary chombo), `minor` (a light one), `major` (a heavy one), `intentional` (deliberate). All six items of a definition are required |
| agari_houki | `{"calls": false, "riichi": false, "tenpai_at_draw": false}` | Whether a player in agari houki (a player who has lost the right to win) can do the following. calls = chi, pon, every kan (concealed and added kan included) and nuki. riichi = riichi. tenpai_at_draw = being treated as tenpai at a draw |
| warnings | `{}` | **Level of warning → what happens when they accumulate** (a single whole value; the levels are `caution` `yellow` `red`). `{"count": 2 or more, "scope": "hanchan"\|"day"\|"event", "then": one result, "repeat": boolean}` (all required). When the same level has accumulated count times within scope, `then` is imposed. repeat = if true, `then` is imposed each time after that; if false, the count goes back to 0 after it is imposed. `none` `choice` `warning` `correct` `cancel` cannot be written in `then` (a chain from level to level is not written; it is written by counts) |

Definition of a chombo:

| Item | Value | Content |
|---|---|---|
| pay | Its form changes with its kind (below) | How it is paid |
| replay | Boolean | true = the round is treated as not having happened, and the same round is played again. false = the round ends there and play goes on to the next (it advances like a draw, but no noten penalty is paid; the dealer is decided by the two items below; it counts as one round) |
| honba_increase | Boolean | Whether honba increases when play goes on |
| dealer_on_own | `"stays"` / `"passes"` / `"passes_except_last_round"` | The dealer when the dealer committed the chombo. passes_except_last_round = the dealer passes; however, when the round is "a round in which the game ends if the dealer passes" (the last regular round; a round of the extension if the game is in extension), the dealer does not pass |
| dealer_on_other | The same | The dealer when a non-dealer committed the chombo |
| riichi_sticks | `"returned"` / `"kyotaku"` | The riichi sticks put out in that round: returned to their owners / left on the table (kyotaku) |

- `pay`: `{"kind": "points", "dealer_offender": {"to_each": 1 or more}, "non_dealer_offender": {"to_dealer": 1 or more, "to_non_dealer": 1 or more}}` (the points a dealer who did it pays to each non-dealer / the points a non-dealer who did it pays to the dealer and to each other non-dealer) / `{"kind": "rank_points", "value": 1 or more}` (taken off the player's final score) / `{"kind": "kyotaku", "value": 1 or more}` (put on the table as kyotaku) / `{"kind": "removed", "value": 1 or more}` (removed from the player's points; added to nobody).
- **A chombo is a result that ends the round.** Taking points or final score off while the round continues is `deduct`; paying the other players is `pay_others`; putting points on the table is `kyotaku`.
- Constraints:
  - When `replay: true`, `honba_increase` MUST be false, `dealer_on_own` and `dealer_on_other` MUST be `"stays"`, and `riichi_sticks` MUST be `"returned"` (in a round that is played again, nothing moves).
  - A form with `replay: false` in which honba, the dealer and the riichi sticks all do not move (false, stays, stays, returned) MUST NOT be written (it cannot be told from `replay: true`).
  - A definition written in the file MUST be used by some result (a penalty row, `timing.expiry`, `warnings.*.then`). An empty `chombo: {}` cannot be written. Definitions with the same content MUST NOT be written under two names. A name other than `standard` can be used only in a rule that uses `standard`.
  - `intentional` can be used only in a penalty row whose `when.intentional` is true (not in `timing.expiry` or `warnings.*.then`). The kind of payment (`pay.kind`) of `minor` and `major` is the same as that of `standard`; `minor` cannot be a larger amount than `standard`, and `major` cannot be a smaller one (when the payment is `points`, the three amounts — what a dealer pays each player, what a non-dealer pays the dealer, what a non-dealer pays a non-dealer — are each compared; it cannot be written if even one is the other way round).
  - In a game of one round only (`length: "one"`), `passes_except_last_round` MUST NOT be written (it is the same as stays).
  - A level written in `warnings` MUST be used by some result (`warning`). The setting `agari_houki` can be written only when a result of agari houki exists somewhere (counted as in the description of the row `houki_declaration`).

#### acts — the table by act ("undecided": an act or step that is not written is not decided by this rule)

`acts.<act>.<step>` = **an array of rows (ordered)**. `when` is examined from the first row written, and only the first row that is satisfied is applied. If no row is satisfied, that case is undecided. Even a single row is written as an array.

**Steps**: `declared` (it stopped at the spoken declaration) / `exposed` (it stopped where tiles were exposed) / `discarded` (it went as far as the discard) / `revealed` (the hand was revealed). **A row is applied only when the act stopped exactly at that step.** If there is no row for that step, the case is undecided (the rows of an earlier step are not applied). `found` is the single step for acts that have no distinction of steps.

A row:

| Item | Kind | Content |
|---|---|---|
| when | Part | The conditions. The row applies only when all are satisfied. Not written = unconditional |
| results | Required | A **set** of results (all are imposed; one or more) |

Conditions (the items of when. For each, not written = that condition is not set. The acts each can be used with are in the table below):

| Item | Value | Meaning |
|---|---|---|
| intentional | Boolean | Deliberate |
| pointed_out | Boolean | Another player pointed it out |
| in_riichi | Boolean | The player is in riichi |
| ippatsu_turn | Boolean | While somebody's ippatsu after riichi is still alive |
| after_dealer_first_discard | Boolean | After the dealer's first discard is finished |
| tiles_min, tiles_max | An integer of 2 or more / 1 or more | The lower and upper limit of the number of tiles involved (a lower limit of 1 is no condition, so it cannot be written) |
| declaration | A set of `"ron"` `"tsumo"` `"pon"` `"kan"` `"chi"` `"riichi"` (one or more) | The kind of declaration is one of these |
| within_deadline | The name of a deadline (§4.1) | The player reported or corrected it within that deadline |
| conduct | A set of names of conduct (§5) (one or more) | The conduct violated is one of these (can be used only with `rough_play` and `other_conduct`) |

Rules for writing rows (so that there are not two ways):
- An unconditional row: only one, at the end. Two rows with the same `when` MUST NOT be written. `tiles_min` is at most `tiles_max`.
- **Set conditions** (`declaration`, `conduct`): only the kinds that can happen for that act under that rule can be written ("kinds that can happen" below). The complete set of them MUST NOT be written (remove the condition instead). Rows with the same results that differ only in the set condition are merged into one row. A row with exactly all the kinds left over by the earlier rows MUST NOT be written (remove the condition).
- **Boolean conditions**: if the same array has a row with a condition true, that condition false MUST NOT be written (write the true row first, and leave the condition out in the later rows).
- **What an earlier row has exhausted is not written in a later row** (in both cases, when the other conditions of the earlier row are the same as, or wider than, the other conditions of the later row): a kind that is in the set condition of an earlier row MUST NOT be written in the same set condition of a later row. When an earlier row has `tiles_max: k` (no lower limit), `tiles_min` of a later row cannot be k+1 or less (k and below are exhausted; k+1 is the same as not writing it).
- **Adjacent rows**: when exchanging them does not change the meaning (the conditions do not overlap, or the results are the same), they are written in ascending order of the canonical JSON of `when`. When the results are the same and the condition of one contains that of the other, write the one wider row. When the results are the same and the ranges of the number of tiles are contiguous, merge them into one row. A row with the same results as the unconditional row MUST NOT be written immediately before it.
- **When two rows exhaust everything** (a row with exactly one condition + the unconditional row), the side that carries the condition is fixed: for a boolean, the true side / for the number of tiles, the `tiles_max` side / for a set, the group whose canonical JSON is smaller.
- A row that is never used because it is wholly contained in an earlier row MUST NOT be written.
- **`conduct` of `other_conduct` is an open whole**: a violation of a conduct that is not in the vocabulary also falls under `other_conduct`, so a row that lists all the corresponding names of conduct and a row with no condition have different meanings (the former does not include conduct outside the vocabulary). Therefore, for `other_conduct`, the three rules "the complete set of kinds MUST NOT be written", "a row with exactly all the kinds left over MUST NOT be written" and "the side that carries the condition when two rows exhaust everything" are not applied.
- **Kinds that can happen**: for `declaration`, the kinds for each act (table below) less the declarations that cannot be made under the rule (chi in a rule with no chi, pon in a rule with no pon, kan in a rule with no kan). For `late_declaration`, only the kinds that have a deadline in `timing.deadlines`. For `conduct`: with `rough_play`, `gentle_discard` and `hand_over_sticks`; with `other_conduct`, the conduct that corresponds to this act in the table of §5.

Results (the form changes with the kind; all items are required):

| kind | Items | Meaning |
|---|---|---|
| none | — | No penalty (a foul that is not punished; play continues as it is). Written alone. It cannot be used for acts that are settled by restating or redoing (`misworded_declaration` `call_order` `no_declaration`); write `correct` |
| correct | — | Put it into the correct form and continue (draw the missing tile, restate, redo) |
| cancel | — | Treat the act as not having happened and continue |
| kyotaku | `value` 1 or more | Put on the table (kyotaku) |
| pay_others | `value` 1 or more, `per`: `"once"` / `"tile"` | Pay each of all the other players (once / for each tile involved) |
| agari_houki | `scope`: `"this_hand"` / `"next_hand"` | Agari houki (the content is in results.agari_houki) |
| ron_restricted | `tiles`: `"involved_tile"` / `"all"` | Until the end of the round, no ron on the tile kind involved in the act (the tile the mistaken declaration was aimed at, the tile shown, the tile hesitated over) / no ron at all (in both cases a win by tsumo is possible). involved_tile can be written only for acts that involve a tile |
| chombo | `name` | Chombo (a name of results.chombo; a name that does not exist is an error) |
| deduct | `unit`: `"pt"` / `"points"`, `value` 1 or more | Taken off the final score (or the points); the round continues |
| warning | `level`: `"caution"` / `"yellow"` / `"red"` | A caution or warning (what happens when they accumulate is in results.warnings) |
| lose | — | The game ends there, with that player in last place. The places of the other players are decided by the points at that moment. The round that was cut off is treated as not having happened, and its riichi sticks go back to their owners. The kyotaku from the rounds before is handled by the rules of `end` and `settlement` for the end of a game |
| disqualify | — | Disqualification (the player's final score for the game is void; how it is handled is up to the organiser) |
| choice | `options`: a set of sets of results (two or more) | The player chooses one. A choice cannot be written inside a choice. **A choice is written alone in a set of results** (a result that follows whichever is chosen is written inside each option) |

The parts `enforce` (not written = enforced on the spot) and `void_if`:

| kind | enforce that can be attached |
|---|---|
| chombo | `"at_exhaustive_draw"` / `"at_own_win_or_exhaustive_draw"` / `"at_hand_end"` / `"at_wall_exhaustion"` / `"at_own_win_or_wall_exhaustion"`. Their meaning is in the table "Enforcement of a chombo and how the round ends" below |
| kyotaku, pay_others | `"at_exhaustive_draw"` / `"at_hand_end"` / `"at_wall_exhaustion"` |
| deduct | `"at_exhaustive_draw"` / `"at_wall_exhaustion"` |
| Others | Cannot be attached |

- A **draw** here means both an exhaustive draw and an abortive draw (nine terminals and honors, four winds and the like). A round in which nagashi mangan is established is also treated as a draw (an exhaustive draw).
- **Values enforced only at an exhaustive draw**: `"at_wall_exhaustion"` and `"at_own_win_or_wall_exhaustion"` mean the same as `"at_exhaustive_draw"` and `"at_own_win_or_exhaustive_draw"` respectively, with one difference: **they are not enforced in a round that ended in an abortive draw** (in the table below, an abortive draw is treated as the fourth row). `"at_wall_exhaustion"` of a result other than a chombo is also carried out only at an exhaustive draw. When one set has both an `at_exhaustive_draw` result and an `at_wall_exhaustion` result, both are carried out at an exhaustive draw.
- `void_if: "simultaneous_win"` (not enforced if a correct win by another player comes at the same time) can be attached only to a chombo enforced on the spot (one without `enforce`).
- Two results whose kind, time of enforcement and name (level, unit) are all the same MUST NOT be written in one set.
- A chombo and a `deduct`, `kyotaku` or `pay_others` with the same time of enforcement MUST NOT be written together (write it in `pay` of the chombo definition).
- A chombo enforced later and a `deduct`, `kyotaku` or `pay_others` at a time when that chombo is always enforced MUST NOT be written together (it would never be carried out): when the chombo is `at_exhaustive_draw`, `at_own_win_or_exhaustive_draw` or `at_hand_end`, results of `at_exhaustive_draw` and `at_wall_exhaustion`; when the chombo is `at_wall_exhaustion` or `at_own_win_or_wall_exhaustion`, results of `at_wall_exhaustion`.
- Agari houki (this_hand) and `ron_restricted` MUST NOT be written together (it is contained in agari houki).
- **Enforcement of a chombo and how the round ends** (this table is authoritative for the meaning of the values of `enforce`. A "win" and a "declaration of a win" here mean only a win that is correctly established. A spoken declaration that is not established only gets its penalty act (`false_ron` and the like) and does not count for the time of enforcement):

| How the round ends | `at_exhaustive_draw` | `at_own_win_or_exhaustive_draw` | `at_hand_end` |
|---|---|---|---|
| A draw | Enforced | Enforced | Enforced |
| Only the player who has the chombo wins | Not enforced (the win is valid) | Enforced (the player's win is void) | Enforced (the player's win is void) |
| Another player wins (whether or not the player wins too) | Not enforced | Not enforced | Not enforced |
| The round ends by another player's chombo on the spot, `lose`, `disqualify`, a result of an expiry of time, or the cutting off of the game | Not enforced | Not enforced | Enforced |

  - **A win by a player who has a chombo to be enforced later (`at_own_win_or_exhaustive_draw`, `at_hand_end`) does not count as a win from the other players' point of view either.** Overlaps (atamahane, where only the nearest player wins; double ron; triple ron), the "correct win" of `void_if`, and "another player wins" of the table are decided after leaving those players out (if both of two players are such players and there is no other win, each falls under "only the player who has the chombo wins" and both are enforced).
  - In a round where "another player wins", that win is settled.
  - The fourth row of the table is every way of ending that is none of rows 1 to 3 (including when the round ends by the player's own chombo on the spot, and when it ends by another player's chombo enforced later).
  - A round in which it was enforced ends with the chombo definition alone: the noten penalty, the entry fee per draw and the entry fee per exhaustive draw, and the results at a draw (kyotaku and point penalties of `at_exhaustive_draw` and `at_wall_exhaustion`), whether the player's own or another player's, are not carried out. The results of `at_hand_end` (kyotaku and point penalties) are carried out. Another player's chombo is enforced together with it by the rule for "two or more" below.
  - **`enforce` of a result other than a chombo (kyotaku, `pay_others`, `deduct`)** decides only the time: `at_exhaustive_draw` = only at a draw; `at_wall_exhaustion` = only at an exhaustive draw; `at_hand_end` = however the round ends (even if it ends by another player's win). "Not enforced if another player wins" is a rule for the chombo only. The kyotaku of `at_hand_end` is put on the table after the settlement of that round and carried over to the next round (the winner of that round does not take it). When the game ends with that round (`lose`, a cut-off and the like), the results of `at_hand_end` are carried out and then the places are decided.
  - **A chombo on the spot (no `enforce`)**: if it has `void_if: "simultaneous_win"` and there is a correct win at the same time, the chombo is void and the win is settled. If it does not, the chombo is enforced and the round ends with the chombo definition alone (a simultaneous ron is not settled). When there are two or more chombos on the spot at the same time, if even one has no `void_if`, that one is enforced and the win is not settled (those with `void_if` are void, because there is a correct win).
  - **When two or more chombos are enforced in the same round**: the payments are each made. How the round advances (the dealer, honba, the riichi sticks) follows one definition: if even one definition has `replay: true`, the round is played again. If not, the dealer's definition if the dealer is among the offenders; otherwise the definition of the offender who comes first counting from the dealer in the order of play. When the same player falls under two definitions, the definition of the act that happened first. When simultaneous, the one that comes first in the order of names (`intentional`, `major`, `standard`, `minor`).
  - **A round played again (`replay: true`)**: the penalties already carried out in that round (kyotaku, point penalties, the count of warnings) remain (they are not undone). "Agari houki for this round" of that round disappears. "Agari houki for the next round" is applied to the round played again (an agari houki that came from the round before and applied to that round is also applied to the round played again).
- A result that ends the round or the game on the spot (a chombo without `enforce`, `lose`, `disqualify`): only one in a set. Agari houki (this_hand), `ron_restricted`, `correct`, `cancel`, and a result with `enforce` MUST NOT be written with it (they have no effect, or their time never comes). With `lose` or `disqualify`, agari houki for the next round cannot be written either.
- `involved_tile` of `ron_restricted` cannot be written for acts that involve no tile (`houki_declaration` `rough_play` `other_conduct` `call_order` `no_declaration` `late_declaration` `empty_riichi` `karaten_riichi` `noten_riichi` `furiten_riichi` `wrong_turn` `missed_nuki` `wall_collapse_*`). `per: "tile"` of `pay_others` can be written only for the acts that can use the conditions on the number of tiles (`tiles_min`, `tiles_max`): `shown_tile` `tahai` `shouhai` `peek_ura` `wall_collapse_minor` (the number counted is the same as for those conditions). Neither can be written in `then` of a warning or in the results of an expiry of time (`timing.expiry`).

The vocabulary of acts (an act, step, condition or result that is not in the table is an error):

| Act | Steps | Content | Conditions that can be used (besides intentional and pointed_out) | correct / cancel |
|---|---|---|---|---|
| houki_declaration | found | A player in agari houki spoke a declaration they cannot make (a call, kan or nuki when `results.agari_houki.calls` is false; riichi when `riichi` is false; ron and tsumo always). The declaration is not established. A spoken nuki is included in `kan` of `declaration` (for this act, `kan` can be written in a rule with nuki even if it has no kan). It can be written only in a rule that has a result of agari houki somewhere (the results of the rows of this act, and `then` of a warning level used only by the rows of this act, do not count). Agari houki for this round and `ron_restricted` cannot be written in the results (the player is already in agari houki). For a spoken declaration by a player in agari houki, this is applied, not `false_ron` `false_tsumo` `empty_call` `empty_riichi` (it is the topmost in this table) | declaration (of the six kinds, those the player in agari houki cannot make) | — |
| late_declaration | found | A declaration after `ron` `pon` `kan` `chi` of `timing.deadlines` (whether or not the content of the declaration is correct. For a ron or a call past the deadline, this is applied, not `false_ron` or `empty_call`) | in_riichi, declaration (ron, pon, kan, chi) | — |
| false_ron, false_tsumo | declared, revealed | Ron or tsumo when it is not a win | in_riichi | — |
| empty_call | declared | Saying pon, chi or kan and not doing it (withdrawal included) | in_riichi, ippatsu_turn, declaration (pon, chi, kan) | — |
| empty_riichi | declared | Saying riichi and withdrawing it before the discard (whether tenpai or not) | — | — |
| misworded_declaration | declared | A slip of the tongue in a declaration, a restatement (`declaration` is the kind of the original spoken declaration) | in_riichi, declaration (six kinds), within_deadline (`correct_declaration`) | correct |
| wrong_call | exposed, discarded | Exposing tiles that do not form a valid call; exposing the wrong tiles | in_riichi, ippatsu_turn | cancel |
| false_nine_terminals | revealed | Revealing the hand when it is not nine terminals and honors (can be written only when `flow.ryukyoku.nine_terminals` is true) | — | — |
| no_declaration | found | An act without a spoken declaration (if `claims.audible` is required the act is void and not established; if not_required the act is valid. A penalty can be written in either case) | in_riichi, declaration (six kinds) | correct (only when audible is not_required) |
| call_order | found | A violation of the order of the procedure of a call (declare → expose → discard) | in_riichi, declaration (pon, chi, kan) | correct |
| noten_riichi | found | A noten riichi. The case where the player reported and withdrew it within the deadline `withdraw_noten_riichi` is written in a row with `when.within_deadline` | within_deadline (`withdraw_noten_riichi`) | — |
| karaten_riichi | found | A riichi with no wait left (karaten) | — | — |
| furiten_riichi | found | A furiten riichi (can be written only when `furiten.riichi` is not `"allowed"`) | — | — |
| pass_after_riichi | found | Passing after riichi (can be written only when `furiten.riichi_pass.allowed` is false) | — | — |
| illegal_kan_after_riichi | found | A kan after riichi that is not allowed | — | cancel |
| missed_kan | found | Forgetting a kan after riichi | — | — |
| hand_discard_after_riichi | found | Discarding from the hand after riichi | — | cancel |
| open_riichi_deal_in | found | Mistakenly discarding the winning tile of an open riichi (can be written only when `flow.open_riichi.enabled` is true) | — | — |
| tahai, shouhai | found | Too many tiles (tahai), too few tiles (shouhai) | in_riichi, tiles_min and tiles_max, within_deadline (`correct_tahai` / `correct_shouhai`) | correct |
| kuikae | found | Kuikae (can be written only when `flow.kuikae` is not `"allowed"`) | — | cancel |
| sakizumo | found | Drawing ahead of one's turn (sakizumo) | in_riichi, ippatsu_turn, after_dealer_first_discard | cancel |
| wrong_turn | found | A mistake of turn (drawing or discarding when it is not one's turn) | in_riichi, after_dealer_first_discard | cancel |
| wrong_draw | found | A mistake of the tile or the place drawn from (it is the player's turn, but the wrong tile was taken) | in_riichi, after_dealer_first_discard | cancel |
| missed_nuki | found | Forgetting to take the replacement of a nuki (can be written only when `nuki.enabled` is true) | in_riichi | correct |
| peek_ura | found | Looking at a tile that must not be seen | in_riichi, after_dealer_first_discard, tiles_min and tiles_max | — |
| wall_collapse_major, wall_collapse_minor | found | Knocking over the wall or the discards (play cannot / can continue) | after_dealer_first_discard (minor also tiles_min and tiles_max) | — |
| shown_tile | found | Showing a tile | in_riichi, ippatsu_turn, after_dealer_first_discard, tiles_min and tiles_max | — |
| koshi | found | Hesitating over a tile (koshi) | in_riichi, ippatsu_turn | — |
| rough_play | found | Slamming a tile; throwing point sticks | in_riichi, conduct (`gentle_discard`, `hand_over_sticks`) | — |
| other_conduct | found | A violation of conduct that is none of the above (kotegaeshi, criticising a win, revealing a hand without sorting it, and so on: the conduct of §5 that has no act of its own) | in_riichi, conduct (the conduct that corresponds to this act in the table of §5) | — |

- A row for an act that cannot happen cannot be written: `empty_call` `call_order` `wrong_call` in a rule with neither calls nor kans; `illegal_kan_after_riichi` `missed_kan` in a rule with no kan; `late_declaration` in a rule with no deadline (ron, pon, kan, chi).
- **When one event falls under two or more acts, only the act that is higher in this table is applied** (for example, if the wall was knocked over and tiles were seen, it is `wall_collapse_*`, not `shown_tile` or `peek_ura`).
- **A restatement is the exception**: when a player speaks one declaration and restates it as another, and the declaration restated to is one that is **correctly established** in that position ("pon… no, chi" with a group of tiles that can be chi'd; "tsumo… no, ron" with a yaku, not furiten, and a win by ron established), only `misworded_declaration` is applied (`declaration` is the kind of the original spoken declaration; `false_ron` `false_tsumo` `empty_call` `empty_riichi` are not applied to the original). When the player withdraws without restating, those acts are applied to the original (also when the player said ron or tsumo with a hand that does win and withdrew before revealing it: the `declared` row of `false_ron` / `false_tsumo` is applied). When the declaration restated to is not correctly established, it is not treated as a restatement, and an act is applied to each of the original and the restated declaration.
  - **`misworded_declaration` is applied to a restatement from a declaration of a win (ron, tsumo) only when the declaration restated to is also a declaration of a win (tsumo ⇄ ron).** A restatement from a declaration of a win to a call or riichi ("ron… no, pon") is not accepted: the call or riichi restated to is not established, and no act (`empty_call`, `empty_riichi`) is applied to it. The original declaration of a win is established as a win if the hand does win; if it does not, `false_ron` / `false_tsumo` is applied.
  - For a restatement to riichi, "correctly established" means meeting the conditions of riichi (concealed hand, tenpai, points, tiles left and so on, as that rule requires).
  - For `misworded_declaration` the `declared` row is applied, whether or not tiles were exposed or the hand revealed after the original declaration.
  - Whether the declaration restated to is established is decided by the results of the row that applies: **if the results include `correct`, it is established; if not, it is not** (both the original and the restated declaration are void, and play continues as it is; the other results still apply).
  - In a rule whose `timing.deadlines` has a deadline for correcting that act (`correct_declaration`, `correct_tahai`, `correct_shouhai`), the result `correct` can be written only in a row with `when.within_deadline` (a correction past the deadline is not established).
- When the winning tile of an open riichi is discarded and there is a row of `open_riichi_deal_in`, the win is established, the points are calculated as `flow.open_riichi.deal_in` says, and the results of the row are imposed as well.
- A row that uses `within_deadline` can be written only when that deadline is in `timing.deadlines` and is not `"not_allowed"`. In a rule where `correct_declaration` is `"not_allowed"`, `correct` MUST NOT be written in the results of `misworded_declaration`.
- What is caused by time (expiry of time, long thought) cannot be written here (§4.5). Late arrival is a room arrangement.
- **When a noten riichi is withdrawn within the deadline** (the row with `when.within_deadline` applies): the riichi is treated as not having happened, and the riichi stick goes back to the player. The only payment is the results of that row (a rule that leaves the riichi stick on the table writes it with `kyotaku` in the row).
- **No penalty act is applied to an automatic action caused by an expiry of time or by no operation (an automatic pass, an automatic discard of the drawn tile)** (`pass_after_riichi`, `open_riichi_deal_in` and the like). Only the results of `timing.expiry` are imposed. The effects of the rules of play, such as furiten, follow as when the player did it themself.
- **An act that happens between rounds** (conduct while point sticks change hands, criticising a win and the like. "Between rounds" here is from after the settlement of the result of the round is finished until the deal of the next round begins. An act before the settlement, such as a spoken ron on the last discard, is judged as an act of that round. When an act after a correct declaration of a win and before the settlement gets a chombo on the spot, and there is a correct win by another player, it is handled as when simultaneous (with `void_if` the win is settled; without it the chombo is enforced and the win is not settled). When the act is by the player who declared the win, `void_if` is not applied (it protects only another player's win): the chombo is enforced and the player's win is not settled): when a result that attaches to a round (agari houki, `ron_restricted`, a result with `enforce`, a chombo) is written for it, it is applied to the next round ("agari houki for this round" is agari houki for the next round; a chombo on the spot is enforced before the next round begins, and how the round advances is decided for the next round). If it is after the last round of the game, only the payment is made.
- **In a round treated as not having happened** (a round cut off by `lose`, `disqualify` or `stop_now`), the penalties already carried out in that round (kyotaku, point penalties, the count of warnings) still remain (they are not undone). The kyotaku put out is handled, as kyotaku at the end of the game, by the rules of the inherited items.

### 3.4 game_rules.dora — how the dora is decided (added items; all "default")

| Item | Value | Content |
|---|---|---|
| rule | `{"indicator": "next", "ura": "next", "kan": "next", "kan_ura": "next"}` | How it is decided for each kind of indicator: `"next"` (the next tile) / `"same"` (the indicator itself) / `"same_and_next"` / `"prev_and_next"`. The way of deciding MUST NOT be written for a kind that is not used (`dora.ura` or the like is false) |
| cycle | `"tileset"` / `"full"` | The cycle of "the next tile". tileset = the cycle goes only through the tile kinds in the tileset (if the characters suit has only 1 and 9, the next after 1m is 9m). full = tile kinds that are not in the tileset are counted too. With a tileset that has all tile kinds the two behave the same (this cannot be known without looking at the tileset, so it is not checked; the bundled rulesets and the conversion write the default) |
| spread | `"none"` / `"same_number"` / `"honors_if_honor"` | How it spreads. same_number = the tiles with the same number as the dora are dora in every suit. honors_if_honor = if the indicator is an honor tile, all honor tiles are dora |

A tile that is always a dora whatever is turned ("every 5 is a dora" and the like) is written with a **mark of the tileset** (mark every such tile). The ruleset has no item for it.

### 3.5 game_rules.marks — effects of marks (an added value)

`"visible"` is added to the values of an effect: a tile with that mark is seen by everyone while it is in one of the places listed in `visible_where` (transparent tiles). A mark whose effects include `"visible"` has `visible_where` (required; a set; one or more): `"hand"` (in a hand; including the tile just drawn, which is seen from the moment it is drawn) / `"draw"` (the drawn tile is seen only until the discard or the win; it is not seen after it is put into the hand; MUST NOT be written together with `"hand"`, which includes it) / `"wall"` (in the wall) / `"dead_wall"` (in the dead wall). `visible_where` MUST NOT be written for a mark without `"visible"`. `"visible"` can be written only in `marks` (not in `mark_overrides`).
Out of scope: team play (two against two), and signals to a partner.

### 3.6 settlement — entry fees and venue fees, the cap on chips (added items; all "default")

**fees** (default `[]`. A set. Two rows in which `when`, `unit` and `to` are all the same MUST NOT be written)

| Item | Kind | Value | Content |
|---|---|---|---|
| when | Required | `"game"` / `"hand"` / `"win"` / `"exhaustive_draw"` / `"wall_exhaustion"` | When: per game / per round / per win / per draw (abortive draws included) / per exhaustive draw (abortive draws not included) |
| who | Required | `"all"` / `"by_rank"` / `"winner"` | Who: everyone, the same number / by place (only when when is game) / the player who won (only when when is win) |
| unit | Required | `"reward"` / `"points"` / `"chips"` | In what: the unit of the final reward (only when there is `settlement.payout`) / points (cannot be written when when is game) / a number of chips |
| value | Required unless who is by_rank | An integer of 1 or more | The number per player |
| by_rank | Required when who is by_rank | An array of integers of 0 or more (ordered; from first place; its length is the number of players) | The number for each place. "First place pays for everyone" is `[total, 0, 0, 0]`. One in which everyone has the same number cannot be written (write `who: "all"`) |
| to | Required | `"venue"` / `"top"` | Where it goes. venue = paid to the venue (it leaves the settlement among the players). top = it is piled up and given to first place at the end of the game (cannot be written when when is game) |

- A row whose unit is points is taken from the players' points immediately after the exchange of points for that event (round, win, draw) is finished. The places are decided by the points after it is taken. When taking it leaves a player short of points, it is handled by the rules of `end.tobi` and `end.negative_points`.
- `when: "win"` is once for each player who won (twice for a double ron; the same with `who: "all"`).
- `when: "hand"` is for each round whose result is settled (a win, a draw, a chombo with `replay: false`). A round played again (`replay: true`) is not counted. `when: "exhaustive_draw"` is both exhaustive draws and abortive draws. `when: "wall_exhaustion"` is exhaustive draws only. When these two rows are written together, both are taken at an exhaustive draw.
- Deposits, and fees per table or per time, are room arrangements and are not held.

**chips_cap**: `{"per_win": "none", "per_game": "none"}`. A value is `"none"` or an integer of 1 or more (a number of chips). per_win = the upper limit of the chips one paying player pays for one win. per_game = the upper limit of the total chips one player pays in one game. It can be written only in a rule with chips (`settlement.chips`). When both are written as numbers, per_win is smaller than per_game. Only the payments of the rows of `settlement.chips` are counted (for `per_win`, the rows paid at a win; the tobi bonus included). The rows of `fees` in the unit of chips, and the yakitori penalty, are not counted. When the cap leaves too little (when paying two or more players at once, as in a double ron), payment is made in order from the player nearest to the discarder in the order of play. For `per_win`, a double ron counts as a separate time for each win.

- "Win" and "draw" for entry fees and `chips_cap`: nagashi mangan counts as a win only when the inherited item `nagashi_mangan.as` is `"win"`; otherwise it counts as a draw.

---

## 4 The rules of time: timing

The four items of `timing` (`clocks` `game` `deadlines` `expiry`) are all of the kind "undecided". Not writing `timing` itself means that none of the four is decided.
Every unit is an integer of milliseconds. "One move" is one discard of one's own. A response to another player's tile (ron, pon, open kan, chi, pass) is not counted as a move. A declaration of riichi, of a win by tsumo, of a concealed kan, of an added kan and of nine terminals and honors is part of the player's own turn. An automatic discard of the drawn tile after riichi is not measured, but is counted in the number of moves.

**The start of a turn** (`clocks.turn_start`; required):
- `"draw"` = when the player receives the drawn tile. When the turn was obtained by a call, when the tiles have been exposed (for an open kan, when the replacement tile is received).
- `"previous_discard"` = when the discard of the upper seat (the player before) is finished (the way of measuring at a real table). Deciding whether to chi that tile is also part of the time of the turn. When the player calls the upper seat's tile (chi, pon or open kan), the turn has already begun, so the time is not started again but continues (if `pause_on_declaration.call` is `"until_exposed"`, it stops from the spoken declaration to the end of the range in which it stops). When the turn is obtained by a pon or open kan on the tile of a seat that is not the upper seat (the turn jumps to the player), it is measured from when the tiles have been exposed (for an open kan, when the replacement tile is received). **A move with no discard by the upper seat (the dealer's first discard of each round), and the turn of the lower seat (the player after) of a player who has declared riichi (when `pause_on_declaration.riichi` is `"until_next_draw"`), are measured from when the drawn tile is touched.** When the turn is obtained by calling the riichi declaration tile, it is measured, for the lower seat too, from when the tiles have been exposed (for an open kan, when the replacement tile is received), not as a continuation.
- **At the moment another player's spoken call or ron (within the deadline) is made, the turn counts as having jumped, or the ron as established** (not when the tiles have been exposed or the hand revealed). The clock of the turn of the lower seat that is running under `"previous_discard"` stops at that declaration. When the declaration is not established (it lost in the overlap, or was withdrawn), the time continues, leaving out the time it was stopped.
- **Spoken declarations within one's own turn (win by tsumo, nine terminals and honors, riichi, concealed kan, added kan)**: for a win by tsumo and for nine terminals and honors, the clock of the turn stops at the declaration and the move counts as finished (no expiry of time happens between the declaration and the revealing of the hand). When that declaration is not established and the round continues (for example, agari houki for nothing more than a spoken false tsumo), the time continues in the same move, leaving out the time it was stopped (the move count and the increment are counted once only, at the discard of that move). Riichi, concealed kan and added kan are as `pause_on_declaration` says.
- **An expiry of time that happened before the turn jumped is not cancelled** (under `"previous_discard"`, even if another player's call comes after the clock of the player's own turn has run out, the result of the expiry still applies). If it had not run out, the time that had passed until then is not spent.
- **When a ron is established on the upper seat's discard** (`"previous_discard"`): the time that had passed on the clock of the lower seat's turn until then is not spent (the same as when the turn jumps because of a call). An expiry of the lower seat's time that happened before the ron was established is not cancelled (the same as the rule above). The lower seat is not measured afterwards, going back, with the clock of a response.
- **When it is settled at the moment of a discard that there is no next turn** (the last discard, houtei, and the like): the lower seat's turn does not begin (the clock of the turn does not run, and no expiry of time happens). In a set that measures the response seat by seat (`clock: "asked_seats"`), the lower seat is then measured with the clock of a response, like the other seats.
- A move finished at exactly `cap_ms`, or with `bank` at exactly 0, is not an expiry of time.
- **A nuki (three-player mahjong) is treated, as regards time, like a concealed kan or an added kan** (`after_kan` after the replacement tile, `pause_on_declaration.call`, "until a call or a kan comes" of `unmeasured`, the response of a ron on the tile set aside).

### 4.1 deadlines — deadlines (until when something can be done)

`deadlines.<name>` = one deadline. A name that is not written is undecided. The value of a deadline is `"not_allowed"` (it cannot be done), or `{"by": "adjudicator"}` (the adjudicator decides; written alone), or an object with one or more of the parts below (when two or more are written, until **the earliest of them**).

| Part | Value | Content |
|---|---|---|
| events | A set of events (one or more) | It can be done until before the first of these events happens |
| within_ms | An integer of 1 or more | It can be done until this time after the player's original act |
| own_discards | An integer n of 1 or more | It can be done until before the player's n-th discard of the round |

The vocabulary of names, and the forms that can be written for each name (names that divide more finely than this will not be added in the future either):

| Name | Deadline of what | not_allowed | Events that can be written | within_ms | own_discards |
|---|---|---|---|---|---|
| ron | The declaration of ron | × | next_draw, next_discard, lower_seat_discard, call_started, call_shown | × | × |
| pon, kan, chi | The declaration of pon / open kan / chi | × | next_draw, next_discard, lower_seat_discard | × | × |
| correct_declaration | Restating a spoken declaration | ○ | own_next_discard, next_draw, next_discard | ○ | × |
| withdraw_noten_riichi | Reporting the withdrawal of a noten riichi | × | lower_seat_discard, next_discard, next_draw | ○ | × |
| correct_tahai, correct_shouhai | Correcting too many / too few tiles | × | dealer_first_discard | × | ○ |

- `{"by": "adjudicator"}` can be written for any name.
- The meaning of the events: `"next_draw"` (after that tile is discarded, somebody next touches a tile to draw from the wall; the replacement tile after an open kan included) / `"next_discard"` (the next discard, by anyone; the discard of a player who called included) / `"lower_seat_discard"` (for the deadlines of ron, pon, kan and chi, the next discard of the lower seat of **the player who discarded that tile**; for the deadlines of reporting and correcting, the next discard of the lower seat of **the player who reports**) / `"own_next_discard"` (the player's own next discard) / `"call_started"` (another player's act of calling begins = the spoken declaration) / `"call_shown"` (the tiles of another player's call are exposed) / `"dealer_first_discard"` (the dealer's first discard).
- In a rule with no calls, the events of a call (`call_started`, `call_shown`) MUST NOT be written in a deadline.
- In the deadline of `ron`, an event of a call (`call_started` or `call_shown`) and `lower_seat_discard` MUST NOT be written together (if there is no call, the next discard is always the discard of the lower seat; write `next_discard`).
- Events of which one always happens later MUST NOT be written together: `call_started` and `call_shown` / `next_discard` and `lower_seat_discard` / `next_discard` and `own_next_discard` / an event of a discard (`next_discard` `lower_seat_discard`) when both `next_draw` and an event of a call (`call_started` or `call_shown`) are present / `dealer_first_discard` and `own_discards`.
- An object with no part at all (`{}`) cannot be written.
- A deadline for a declaration that cannot be made cannot be written: `chi` in a rule with no chi, `pon` in a rule with no pon, `kan` in a rule with no open kan (minkan is not in `flow.kan_kinds`).
- A declaration past the deadline is not established. The penalty for a declaration past it is `late_declaration`. To use a report or correction within a deadline in a penalty row, write the name in `when.within_deadline`.
- **"The response is within N seconds" of online play is written not here but in `scenes.response.cap_ms` of `clocks`.** A number of seconds (`within_ms`) cannot be written in the deadline of ron, pon, kan or chi.

- **Where the counting starts for the deadlines of reporting and correcting (`withdraw_noten_riichi`, `correct_*`)**: when the original act is finished (for riichi, when the discard of the declaration tile is finished; for a slip of the tongue, at the original spoken declaration; for too many or too few tiles, when the deal has been taken). "Next" of the events and `within_ms` are counted from there (the declaration tile itself is not counted as "the next discard").

### 4.2 clocks — the time allowance of a turn

`clocks` = `"none"` (there is no limit on the time of a turn) or the following object.

```
clocks: {
  "turn_start": "draw" | "previous_discard",                          // required. The start of a turn (beginning of §4)
  "rounding": "none" | {"unit_ms": 2 or more, "mode": "floor"|"ceil"},   // required. Rounding of what is spent from the bank
  "min_spend_ms": 0 or more,                                          // required. The time always spent in a move that used the bank (0 if none). With rounding, a multiple of unit_ms
  "sets": [ {                                                         // required. Ordered. One or more. A seat uses the one set whose applies_to fits
    "applies_to": {"seat_kind": "any"|"human"|"ai", "role": "any"|"dealer"|"non_dealer"},   // required (both required)
    "stages": [ {                                                     // required. Ordered. One or more. Used from the first
      "moves": 1 or more,                                             // part. The number of moves played in this stage. Required in a stage that is not the last (conditionally required). MUST NOT be written in the last stage
      "carry_over": true|false,                                       // required in a stage with moves and bank; MUST NOT be written in other stages. Whether the bank left over is carried to the next stage
      "free_ms": 1 or more,                                           // part. Free time
      "free_spend": "all",                                            // part. A move that goes over the free time has all the time it used taken from the bank (not written = only the part over it)
      "cap_ms": 1 or more,                                            // part. The cap on one move
      "bank": {"initial_ms": 1 or more, "restore": "never"|"hand",    // part. The two inside are required. restore = the unit at which it returns to the initial value (never / every round)
               "reset": {"value_ms": 1 or more, "effective": "next_hand", "times": 1 or more|"unlimited"}},   // part. The three inside are required
      "increment": {"ms": 1 or more, "max": "none"|"initial"|1 or more,   // part. ms, max and on_auto_action are required
                    "within_ms": 1 or more,                           // part. Added only to a move played within this time from the start of the turn
                    "on_auto_action": true|false},
      "periods": {"count": 1 or more, "ms": 1 or more, "moves": 1 or more, "consume": "on_exceed"|"on_enter"}   // part. Everything inside is required
    } ],
    "scenes": { … }                                                   // required. §4.3
  } ],
  "unmeasured": "none" | "first_go_around_unbroken" | "own_first_discard",   // required. The range that is not measured
  "pause_on_declaration": "none" | {"riichi": "until_next_draw"|"none", "call": "until_exposed"|"none"}   // required
}
```

Meaning (decided in one way):
- **The order of spending**: within one move, the free time `free_ms` is used first (it does not accumulate when not used). After the free time, the bank `bank` decreases. When `bank` reaches 0, the periods `periods` (byoyomi) begin. `cap_ms` is the cap on the total time from the start of the turn (free time included); if it comes before any of the above, time expires there. Time also expires when everything that can be used is gone and the player still has not played. A move finished with `bank` at exactly 0 is not an expiry of time.
- **`free_spend: "all"`**: a move played within the free time does not decrease `bank`. A move that goes over the free time has all the time used for that move (the free time included) taken from `bank`. Time expires when the time of the move goes over the free time and over what is left of `bank` (if what is left of `bank` is not more than the free time, when the free time has passed). When a move that went over the free time is finished in exactly the time left in `bank`, it is not an expiry of time, and `bank` becomes 0. When the free time is started again after a kan (`after_kan.restart_free: true`), both whether the free time was exceeded and the time taken are counted with the time after the restart (for a move that had gone over the free time before the kan, all the time used up to the kan is taken at the moment of the kan). The reachable time of this stage is the larger of `free_ms` and "the most `bank` can be". It can be written only in a stage that has `free_ms` and `bank` and no `periods`. `bank.initial_ms` MUST be larger than `free_ms`. It is not applied to the free time of a scene (a response and the like): in a scene it is always only the part over the free time.
- **Minimum spend and rounding**: whether time has expired is decided by the actual time before rounding. **They are not applied to a move played within the free time.** To what a move that went past the free time and used `bank` spends from `bank`, the minimum spend and then the rounding are applied (if the result would make `bank` negative, it is 0). They are not applied to responses or to automatic actions.
- **Stages**: when `moves` moves have been played, the next stage begins (not in the middle of a move). Moves that are not measured are counted in the number of moves too. If `carry_over` is true, the `bank` left is added to the initial value of the `bank` of the next stage; if false, it is thrown away. The count of `periods` of the next stage starts from the `count` of that stage.
- **Periods (byoyomi)**: one period is `ms`.
  - When a response, a declaration of tenpai or a confirmation of the result uses the periods (`uses_bank: true` of the scene), that one time counts like one move for the counting of periods (with `on_exceed` and with `on_enter` alike. With `on_enter`, `count` decreases by 1 each time a period is entered in a response. It is not counted in `moves` of the stage).
  - `on_exceed`: if `moves` moves are played within a period, the count does not decrease and the next period starts with `ms` and `moves` moves. Each time the time of a period is exceeded, `count` decreases by 1 and a new period begins (`ms` and `moves` moves; the moves played until then are counted afresh). Time expires at the moment `count` becomes 0. **After `count` has become 0 under `on_exceed`**, when a next move or response comes to that seat (when the result of the expiry does not end the round or the game; when the round is played again because of a chombo for expiry of time; when it became 0 in a response), each later move or response can use one period (`ms`) per move, and time expires each time that is exceeded. A move or response finished within the free time (`free_ms` of the stage or the scene) is also counted in the moves of the period (`moves`). "N moves in a fixed time, repeating if they are played" (the Canadian system) is `count: 1`, `moves: N`.
  - `on_enter` (`moves` is fixed at 1): each time the free time and `bank` are used up in a move and a period is entered, `count` decreases by 1. If the time of the period entered is exceeded, it decreases by 1 again and the next period is entered. When `count` is 0 no period can be entered, and time expires. A move or response after `count` has become 0 cannot use a period (only the free time and `bank`; after those, time expires: "after the ten thinking times are used up, 30 seconds a move"). "30 seconds a move, plus ten thinking times of one minute" is `free_ms: 30000`, `periods: {count: 10, ms: 60000, moves: 1, consume: "on_enter"}`.
  - The count of `periods` returns to `count` every round when `bank.restore` of the same stage is `"hand"`. Otherwise (including when there is no `bank`) it does not return.
- **Increment**: when a move is finished, `ms` is added to `bank` (a system that adds before the move is written by adding one increment to the initial value). It is not added for a move that is not measured (`unmeasured`). `within_ms` is counted from the start of the turn. `max: "initial"` means nothing is added beyond the initial value of `bank` at that moment (`value_ms` after a reset). `on_auto_action` = whether it is also added for an automatic discard of the drawn tile after riichi and for an automatic discard of the drawn tile caused by no operation (idle of §4.5). It is not added for an automatic discard caused by an expiry of time. "Giving back only what was used" (Bronstein, simple delay) is written not as an increment but with `free_ms`.
- **Reset**: when `bank` has become 0 within a round (including a move finished at exactly 0; not including the case where time merely expired by `cap_ms`), `bank` is set to `value_ms` at the beginning of the next round. From then on `value_ms` is the initial value. After `times` times have been used up, there is no reset (it stays 0).
- **Stopping at a declaration** (`pause_on_declaration`):
  - `riichi: "until_next_draw"` = the player's clock stops from the moment riichi is declared (the time of the discard after the declaration is not measured). When `turn_start` is `"previous_discard"`, in addition the lower seat's turn is measured from when the lower seat touches the tile to draw (not from when the riichi discard is finished; in between, the clock of the lower seat's turn does not run). The clock of a response runs as in §4.3, and the lower seat's decision on the riichi declaration tile is measured with the clock of a response like the other seats (in a set that measures the response seat by seat). When the declaration tile is called, the clock of the player who called follows the rules for a call.
  - `call: "until_exposed"` = from the moment pon, chi or kan (open, concealed and added kan, all of them) is declared, **the turn clock of the declaring player, if one is running at that moment,** stops (when calling the upper seat's tile under `"previous_discard"`, and for a concealed or added kan within the player's own turn). The range in which it stops ends, for pon and chi, when the tiles have been exposed, and for a kan when the replacement tile is received (it also stays stopped while the kan dora is turned).
- `game_first_move` is applied to one discard only: the first discard actually made in the game (when the first round ended without a discard, or was played again because of an expiry of time before a discard, it is applied to the first discard made after that. Once applied, it is not applied again, even in a round played again).
- **How a period with `moves` of 2 or more (`on_exceed`) is counted**: moves that are not measured (`unmeasured`, automatic discards of the drawn tile after riichi) and moves finished with only the free time or `bank` are counted in the moves of the period too. In a stage with no `bank`, the period starts at the beginning of the stage. In a stage with `bank`, it starts when `bank` first becomes 0; when `bank` becomes 0 again after being restored by an increment, the period continues from where it was. In a stage with `restore: "hand"`, when the round changes the period goes back to before its start (the count, the time elapsed and the number of moves return, and it starts again when `bank` first becomes 0 in that round). A move in which `bank` became exactly 0 because of rounding or the minimum spend is not counted in the moves of the period, and the period starts from the next move.
- The beginning of **a round played again** (`replay: true` by a chombo) counts as the beginning of a round for `restore: "hand"`, `reset` and the counts that return every round (the bank and the counts return).
- **The range that is not measured**:
  - own_first_discard = each player's first discard of each round (from the beginning of that turn until the first discard is completed). Even if the player calls or makes a kan within that turn, nothing is measured until the first discard is completed.
  - first_go_around_unbroken = each player's first discard of each round. However, once anybody's call (chi, pon, kan; concealed kan included) has been established before it, every move after that moment is measured (including the discard, after that call, of the player who called). When the player's own call or kan is established within a turn that is not measured, measuring starts when the tiles have been exposed (for a kan, when the replacement tile is received), and the time that passed before that is not measured.
- **Sets**: for a seat that fits no set, nothing is decided.

Constraints so that there are not two ways of writing:
- A stage has at least one of `free_ms` `cap_ms` `bank` `periods`.
- `free_ms` can be written only in a stage that has `bank` or `periods`. "Only N seconds a move" is written with `cap_ms` alone.
- `cap_ms` is larger than `free_ms`. A `cap_ms` that cannot be reached (at or over the reachable time) MUST NOT be written.
- `periods` with `on_exceed`, `count: 1`, `moves: 1` and no `bank` MUST NOT be written (write it with `cap_ms`). `periods` with `on_enter` can be written only with `moves` 1, in a stage that has `free_ms` or `bank`. `on_enter` in a stage with no `bank` can be written only when `free_ms` is smaller than `periods.ms` (otherwise the behaviour is the same as `on_exceed` with the free time made `free_ms − ms`). In a stage with no `bank`, with `on_exceed` and `moves: 1`, when `cap_ms` is at most "the free time + one period", `periods` has no effect and MUST NOT be written (with `on_enter`, and when `moves` is 2 or more, it can be written).
- `increment` can be written only in a stage that has `bank`. The same number as `bank.initial_ms` MUST NOT be written in `max` (write `"initial"`). When `max` is `"initial"`, `ms` is smaller than `bank.initial_ms` (at or over it, `bank` would return to full every move, the same as "N seconds a move"). `within_ms` is smaller than the most time that can be used for that move (the smaller of the "reachable time" below and `cap_ms`). When `max` is a number, `ms` is smaller than `max` (if equal, the bank would return to `max` every move, the same as one period of byoyomi).
- **The reachable time**: the most time that can be used for one move when there is no `cap_ms`: `free_ms` + the most `bank` can be (the initial value if there is no increment or `max: "initial"`; the larger of the initial value and that number if `max` is a number) + all of the periods (`count × ms` when `moves` is 1). It is treated as infinite for a stage with none of `free_ms`, `bank` and `periods`, and when there are periods with `moves` of 2 or more, a reset, an increment with `max: "none"`, or a carry-over from the previous stage.
- `reset` can be written only when `bank.restore` is `"never"`.
- `bank.restore` of a stage with `moves` is `"never"`. The stage after a stage whose `carry_over` is true needs a `bank`. A stage with neither `bank` nor `periods` whose content (other than `moves`) is the same as that of the stage next to it MUST NOT be written.
- A set divided by `role` cannot have a time allowance that spans rounds (a bank with `restore: "never"`, `periods` that do not return every round, `moves`).
- **The sets are divided in one of the following four shapes** (`applies_to` is written in this order): (1) one for all seats (any, any) / (2) two by seat_kind (ai, human; role is any) / (3) two by role (dealer, non_dealer; seat_kind is any) / (4) all four (ai-dealer, ai-non_dealer, human-dealer, human-non_dealer). Sets with the same content are written in the merged shape: (1) if the two of (2) or (3) have the same content; in (4), (2) if the dealer and non-dealer contents are the same, and (3) if the ai and human contents are the same. **When the content of a dealer set and a non-dealer set is compared, `scenes.game_first_move` is left out** (the first discard of the game is only the dealer's, so writing it in the set for all seats and writing it only in the dealer's set are the same; write it in the set for all seats).
- With rounding up (`ceil`), a clocks that meets all of the following MUST NOT be written (its behaviour is the same as byoyomi = `periods`; write it with `periods`): every set has one stage / every stage has `free_ms`, and otherwise only "a `bank` that spans rounds (`restore: "never"`, no `reset`, `initial_ms` a multiple of `unit_ms`)" and `cap_ms` / `min_spend_ms` is 0 / no scene has `uses_bank: true` / `after_kan.restart_free` is false. A form of rounding up that does not meet these (a bank with no free time and the like) can be written. `unit_ms` of `rounding` is 2 or more and smaller than the smallest `bank.initial_ms` (the smallest value including the `value_ms` of a `reset`, if any). The same holds for `min_spend_ms`. In a clocks with no `bank`, `rounding` is `"none"` and `min_spend_ms` is 0 (rounding and the minimum spend apply only to what is spent from `bank`). With rounding up (`ceil`), a `min_spend_ms` of `unit_ms` or less MUST NOT be written (it is contained in the rounding up; write 0).
- In `pause_on_declaration`, when neither stops, write `"none"`. In a rule with no calls, no kan and no nuki, `call` is `"none"`. In a clocks where no **clock of a turn** is running at the time of a declaration (`turn_start` is `"draw"` and there is no concealed kan, no added kan and no nuki), `call` is `"none"` too (a concealed kan, an added kan and a nuki are declarations within the player's own turn, so in a rule that has them it can be written). **The clock of a response stops at a declaration or a pass** (whatever the value of `call`; the time until the tiles have been exposed is not measured with the clock of a response).
- The objects of a stage, a set and a scene cannot be written empty (`{}`).

### 4.3 scenes — rules for each scene (`sets[].scenes`)

| Scene | Kind | Items | Content |
|---|---|---|---|
| response | Required | `clock` (required): `"none"` / `"asked_seats"` | The response to another player's tile (the decision on ron, pon, kan or chi by a seat whose turn it is not). none = not measured. asked_seats = the clocks of the responses of the seats that were asked for an answer run at the same time, one for each. When `turn_start` is `"previous_discard"`, the decision of the seat whose turn comes next is measured with the clock of that seat's turn, so it is not included here |
| | | Only when clock is asked_seats: `uses_bank` (required; boolean), `increment` (required; boolean), `free_ms` (part; 1 or more), `cap_ms` (part; 1 or more) | Whether a response uses `bank` and `periods` / whether the increment is given for a response too / the free time of a response / the cap of a response (the total time since the answer was asked for). **"The response is within N seconds" of online play is `cap_ms`** |
| after_kan | Required | `restart_free` (required; boolean) | Whether, after a kan, the free time is started again from when the replacement tile is received (`cap_ms` is not started again). In a stage with periods (`periods`), when the restarted free time has passed, the time continues in the period that had been entered (the restart does not decrease the count of periods) |
| hand_first_move | Part | `cap_ms` (required) | For each player's first discard of each round, this cap is used in place of the `cap_ms` of the stage (it can be longer or shorter) |
| game_first_move | Part | `cap_ms` (required) | For the first discard of the game (the first discard actually made in the game (§4.2)), this cap is used. It has priority over `hand_first_move`. It cannot be written in a non-dealer set (`role: "non_dealer"`) |
| tenpai_declaration | Part | `uses_bank` (required), `free_ms` (part), `cap_ms` (part) | Whether the declaration of tenpai at a draw is measured. Not written = not measured. It can be written only in a rule in which the players declare tenpai themselves (`flow.tenpai_declaration` is choice) |
| result_confirm | Part | The same | Whether the confirmation of the result is measured. Not written = not measured |

Constraints:
- When `clock` is not asked_seats, other items MUST NOT be written in `response`.
- When `uses_bank: false`: `free_ms` MUST NOT be written; `cap_ms` is required (with no cap either, it is the same as not measuring, so write `clock: "none"` or do not write the scene); `increment` is false.
- `cap_ms` is larger than `free_ms`. In a scene whose `uses_bank` is true, a `cap_ms` that cannot be reached (at or over the `free_ms` of the scene + the most `bank` can be in any stage) MUST NOT be written. "The most `bank` can be" here is decided as for the reachable time of §4.2; a stage with a reset (`reset`), a stage with an increment of `max: "none"`, and a stage that receives a carry-over from the previous stage (`carry_over: true`) are infinite. In a set that has a stage with `periods`, no scene is checked. When `increment` of the response is true, only the `cap_ms` of the response is left unchecked (the `cap_ms` of the declaration of tenpai and of the confirmation of the result are checked).
- `cap_ms` of `hand_first_move` and `game_first_move` MUST NOT be the same value as the `cap_ms` of the first stage, and MUST be smaller than the reachable time of the first stage.
- In a set with no stage that has free time, `restart_free` is false. It is also false in a rule with no kan and no nuki. In a set with no stage that has an increment, `response.increment` is false. In a set with no stage that has `bank` or `periods`, `uses_bank` is false.
- When `unmeasured` is not `"none"`, `hand_first_move` and `game_first_move` MUST NOT be written. A `game_first_move` with the same value as `hand_first_move` MUST NOT be written.

### 4.4 game — the time of the whole game

`game` = `"none"` (there is no cut-off) or `{"limit_ms": 1 or more, "then": …}` (both required).

| then | Content |
|---|---|
| `"stop_now"` | When the time comes, the game is cut off there, even in the middle of a round. The round cut off is treated as not having happened, and its riichi sticks go back to their owners |
| `{"during_hand": n, "between_hands": m}` (0 or more; both required) | If the time comes **in the middle of a round**, the current round is played to its end and then n more rounds are played. If it comes **between rounds**, m more rounds are played |

- "In the middle of a round" is from the beginning of the deal until: a correctly established win is declared, or the last discard of the round (the houtei discard, or the discard or declaration that establishes an abortive draw) is finished, or a ruling that ends the round (a chombo on the spot, `lose`, `disqualify`) is made. A spoken win that is not established does not end it. What comes after that (confirming a ron on the last discard, the exchange of point sticks) is "between rounds".
- A round played again because of a chombo, and the time: when the time comes in the middle of a round and that round is then played again because of a chombo, the round played again is played to its end as "the current round", and the n rounds are counted after it. When the time comes after the ruling of the chombo and before the deal of the round played again, it is "between rounds", and the round played again is counted as the first of the m rounds (with `between_hands: 0` the game ends without playing it again).
- How "rounds" are counted: a round in which the dealer continues is also one round. A round played again because of a chombo (`replay: true`) is not counted (it is counted when it is played again). A round ended by a chombo with `replay: false` counts as one round.
- Examples: the game ends with that round = `{0, 0}` (the meaning of `end.time_limit_sec` of 1.x). 45 minutes + 1 round, or 2 more rounds if points are being exchanged = `{"during_hand": 1, "between_hands": 2}`.
- This item does not make the players play longer, when the time comes, than the rules of `end` (the regular number of rounds, tobi and the like) allow.

### 4.5 expiry — results caused by time

Every item is "undecided". All the items inside are required.

| Item | Form | Content |
|---|---|---|
| move | `{"action": "auto_discard"\|"continue"\|"none", "results": a set of results, "rest_of_hand": "normal"\|"unlimited"}` | When time expires in the player's own turn. action = what is done with that move (auto_discard = the drawn tile is discarded; no win and no kan are made. Which tile is discarded when there is no drawn tile, just after a call, is decided by the platform. continue = that move is no longer measured, and the table waits until the player plays. The results are imposed once only, and after that move is finished, measuring starts again from the first response or turn). results = the results imposed (`[{"kind": "none"}]` if there are none). rest_of_hand = whether the rest of that round can be played with no limit of time |
| move_cap | The same form as `move` | When time expires by the cap on one move (`cap_ms` of the stage, `cap_ms` of the scene of the first move) while a time allowance (`bank`, periods) was still left. Not written = `move` is applied. When the cap and the time allowance run out at the same time, it is `move` |
| response | `{"action": "auto_pass", "results": a set of results}` | When the clock of a response expires. auto_pass = a pass (furiten is handled as in §3.1) |
| declaration | `{"tenpai": "auto_tenpai"\|"auto_noten"}` | When the clock of the declaration of tenpai at a draw expires |
| idle | `{"after_ms": 1 or more, "then": "auto_discard_mode"}` | When this time has passed in real time since the player's last operation (the time during other players' turns counts too), the player is put into automatic discarding of the drawn tile. It is released when the player operates. It continues when the round changes |
| slow_play | `{"limit": {"by": "adjudicator"}, "results": a set of results}` | Using too much time, not decided in seconds (long thought, delay, stalling; judged by the adjudicator), and its results |

- The results use the type of result of §3.3. However, `correct` `cancel` `ron_restricted` `choice`, and `enforce` and `void_if`, cannot be written.
- When the results of `move` include one that ends the round or the game (`lose` `disqualify` `chombo`), `action` is written `"none"` and `rest_of_hand` is written `"normal"`. Conversely, `action: "none"` together with `rest_of_hand: "normal"` can be written only then (a form in which nothing is done and the round continues would make time expire over and over).
- When `clocks` is `"none"`, `move` `response` `declaration` `idle` MUST NOT be written. `response` and `declaration` can be written only when `clocks` is written as an object and has a set that measures the response seat by seat (`clock: "asked_seats"`) / a set that measures the declaration of tenpai (`scenes.tenpai_declaration`) (they cannot be written when `clocks` is not written either).
- When `action: "continue"`, `rest_of_hand` is `"normal"`, one or more results other than `none` are written, and a result that ends the round or the game cannot be written (for example: a warning for going over 60 seconds on a move, and the next move is measured again). The move waited for is counted in the number of moves (of the stage and the period), and gets no increment. `bank` and the count of periods stay at their values when time expired. In a rule that writes `idle`, the time of `idle` is counted while waiting too, and when it has passed the player is put into automatic discarding of the drawn tile. Only that one move waited for is not measured. After that move is finished, measuring is as usual from that seat's next scene (a response, a turn, a declaration of tenpai or a confirmation of the result, whichever).
- `move_cap` can be written only when `move` is written and one of the following holds: a stage with `bank` or `periods` has `cap_ms` / a set that has a stage with `bank` or `periods` has `cap_ms` of `hand_first_move` / a set whose first stage has `bank` or `periods` has `cap_ms` of `game_first_move`. The same content as `move` MUST NOT be written. It cannot be written when `clocks` is `"none"`.
- **When time expires after a spoken declaration and before the discard or the exposing** (after declaring riichi, after declaring a call): the declaration is taken as established, and the move is handled as `action` says (with `auto_discard`, for a riichi the tile discarded is one, decided by the platform, of the tiles with which the riichi is established; for a call the tiles are exposed and then a tile is discarded). No penalty act (`empty_riichi`, `empty_call`) is applied.
- **`rest_of_hand: "unlimited"`**: for the rest of that round, none of that seat's turns, responses, declarations of tenpai and confirmations of the result is measured. The moves in that time are counted in the number of moves and get no increment. `bank` goes to the next round at its value when time expired (`restore` and `reset` work as usual).
- When the clock of the confirmation of the result expires, play goes on as if it had been confirmed (there is no item for it).
- Systems not handled in 2.0 (kinds for the future): an hourglass; buying time by paying points; a different time allowance for each seat; a deduction for each overrun; moving to the next stage when the time allowance runs out; two kinds of byoyomi laid one over the other (to be added as a part with a name other than `periods`); a time allowance of which only a part returns every round (to be added as another part, without adding values to `bank.restore`); the "beginning" of a deadline; dividing the cap of a response by kind of declaration; an item to choose "continue / start again" for the turn after a call. When they are added, they are added as new parts (not written = does not exist), and the form of the values of existing items does not change.

---

## 5 Manners: manners (may be ignored; not part of the id)

| Item | Form | Content |
|---|---|---|
| items | An array of names of conduct (those in the vocabulary; no repetition; one or more) | The conduct this rule asks for |
| text | `[{"lang": "ja", "text": "…"}]` (one or more) | Free text. The language is BCP 47 |

The vocabulary of names of conduct, and the corresponding act in the penalty table:

| Corresponding act | Conduct |
|---|---|
| `call_order` | `call_sequence` (the order of a call: declare → expose → discard) |
| `no_declaration` | `audible_declaration` (declarations that can be heard) |
| `rough_play` | `gentle_discard` (no slamming of tiles), `hand_over_sticks` (point sticks and chips are handed over politely) |
| `sakizumo` | `no_sakizumo` (no drawing ahead of one's turn) |
| `shown_tile` | `no_shown_tile` (no showing of tiles) |
| `koshi` | `no_koshi` (no hesitating over a tile) |
| `other_conduct` | `chi_after_beat` (wait a beat before a chi), `reveal_both_hands` (reveal the hand with both hands, after sorting it), `drawn_tile_apart` (place the drawn tile apart, not in the hand), `lower_rinshan` (take the replacement tile down), `score_call` (announcing the points), `no_criticism` (no criticising a win), `announce_long_think` (say a word before a long thought), `six_per_row` (discards in rows of six), `no_talk_about_hand` (no talking about the content of a hand), `no_kotegaeshi` (no kotegaeshi) |

Conduct that is not in the vocabulary is written in `text`.

**Penalties are not written here.** A rule that changes the final score, the points or the places is always written in the penalty table (the side that is part of the id):
- Which conduct is punished is written with the condition `when.conduct` of a penalty row (a set of names of conduct) (rows of `rough_play` and `other_conduct`). Conduct that has an act of its own (`no_sakizumo` and the like) is written in the rows of that act.
- A penalty for conduct that is not in the vocabulary is written in a row of `other_conduct` with no `conduct` condition.
- The manners side has no mark for "there is a penalty" (it is known from the penalty table; it is not written in two places). So even for a reader that ignores manners, not one penalty changes.

Files with the same id that differ only in `manners` are both correct. Their `name` MUST be different.

---

## 6 Conversion from 1.x to 2.0

A conversion program is provided (`convert` in `nmahjong/ruleset2.py`). All 46 bundled rulesets of 1.1.1 pass the check after conversion.

| 1.x | 2.0 |
|---|---|
| `flow.riichi.furiten_riichi: false` | `furiten.riichi: "forbidden"` (true is the default, so it is not written) |
| `chombo: {kind: "rank_points"\|"kyotaku", value: V, replay, honba_increase}` | `results.chombo.standard: {pay: {kind, value: V}, replay, honba_increase, …}` |
| `chombo: {kind: "points", value: V, …}` | The same, with `pay: {kind: "points", dealer_offender: {to_each: V/2}, non_dealer_offender: {to_dealer: V/2, to_non_dealer: V/4}}` (as the 1.x specification means by "a mangan payment = 8000, dealer 12000") |
| The remaining three items of a chombo | If `replay: true`: `dealer_on_own: "stays"`, `dealer_on_other: "stays"`, `riichi_sticks: "returned"`. If `replay: false`: 1.x does not decide them, so they are not written and the three paths are put in unknown |
| `false_call: {kind: "agari_houki"}` / `{kind: "chombo"}` | `acts.empty_call.declared: [{results: [agari houki (this_hand) / chombo (standard)]}]` |
| `false_call: {kind: "kyotaku"}` | There is no form to convert (the validator of 1.1.1 accepts neither the amount `value` of the kyotaku nor the form without an amount, so no correct 1.x file has this form) |
| `noten_riichi: "chombo"` | `acts.noten_riichi.found: [{results: [{kind: "chombo", name: "standard", enforce: "at_exhaustive_draw"}]}]` |
| `noten_riichi: "agari_houki"` | `acts.noten_riichi.found: [{results: [{kind: "agari_houki", scope: "this_hand"}]}]` |
| `end.time_limit_sec: null` | `timing: {"game": "none"}` |
| `end.time_limit_sec: N` | `timing: {"game": {"limit_ms": N×1000, "then": {"during_hand": 0, "between_hands": 0}}}` |
| `payout.fees: {by_rank, collect}` | `settlement.fees: [{when: "game", who: "by_rank", unit: "reward", by_rank, to: "venue"}]` (`top_pays_all` is taken to mean "first place bears everyone's share": `by_rank: [total, 0, …]`. So files with `top_pays_all` and the same total, and a file in which only first place pays the total, get the same id in 2.0. If everyone has the same number, `who: "all"`; if all are 0, nothing is written) |
| Paths of `unknown` (separated by periods) | JSON Pointer. `penalties` and `penalties.chombo` → `/game_rules/penalties/results/chombo`; `flow.riichi.furiten_riichi` → `/game_rules/furiten/riichi`. For `penalties.false_call` and `penalties.noten_riichi` (penalty rows are of the kind "undecided" and cannot be marked) and `end.time_limit_sec`, the mark is dropped. When `end.time_limit_sec` is unknown, `timing.game` is not written. When there is a mark on a parent path (`game_rules.flow`, `game_rules.flow.riichi`, `settlement.payout`), the items that moved out of the section (`/game_rules/furiten/riichi`, `/settlement/fees`) are marked too. When `flow.max_kans: 0` is marked, its destination `/game_rules/flow/kan_kinds` is marked too (not when the parent `game_rules.flow` is marked, because the mark on the parent covers it). An empty display name (`""`) and an empty `meta.note` are dropped by the conversion |
| Two ways of writing the same value | Brought to the one fixed way (the meaning does not change): `"yakuman:1"` in a yaku override → `"yakuman"`; `{closed, open}` the same concealed and open → a number; `open: null` → not written; an empty `{}` → `false`; an override equal to the value of the yaku table → not written / in the renchan settings by round wind, a value equal to the setting that does not depend on the round wind → not written / in `uma.threshold`, a number equal to the return points → not written, a number equal to the starting points → `"start"` / `kan_kind` of chips empty or all kinds → not written / a mark whose only effect is `none` → not written / `external_points` → ascending order of `system` (the indices of unknown are renumbered too) |
| Values that have no effect (§2) | Not written (`dora.values` of a dora that is not used, the details of fu in a rule that does not use fu, the details of shibari in a rule with no shibari, `tsumo_loss` in a rule that is not for three players, `max_kans: 0` → `kan_kinds: []`) |
| `false_call` in a rule with neither calls nor kans | The row is not written (an empty call cannot happen) |
| When unknown is `penalties` or `penalties.chombo` | If the chombo definition differs from the default (it remains in the normal form), each of the six items of the definition is marked. If it is the same as the default (it does not remain in the normal form), or no definition is written, `/game_rules/penalties/results/chombo` is marked |

- The conversion program makes an error of input that does not pass the verification of 1.x, and always passes the result of the conversion through the check of 2.0. Every failure is returned as an error with its reason (`Bad`).
- **What cannot be converted** (none of the 46 bundled rulesets):
  - `value` of the chombo is 0 / `value` of a points chombo is not divisible by 4 / `replay` and `honba_increase` are both true.
  - The chombo definition differs from the default (20 off the final score, the round played again) although neither an empty pon nor a noten riichi is a chombo (in 2.0 a definition that is not used cannot be written; dropping it silently would give two rules with different amounts the same id).
  - An endless game (`endless`) whose only way of ending is time, with that time (`end.time_limit_sec`) unknown.
  - A path of unknown points into the chombo definition (`penalties.chombo.value` and the like), to a top-level item (other than `tileset`: `players`, `wall_rules.…` and the like), to a section itself (`game_rules` `end` `settlement`), or inside a set (`pao.yakuman.0` and the like).
  - `payout.fees` has `unit` (another unit) / `payout.fees.by_rank` is not integers.
  - `meta` has something other than `source` and `note`.
  - Of the forms that could be written in two ways in 1.x, those that are "forms that cannot be written" in 2.0 (Appendix D): for chips, a `when` equal to the row's `kind`, two rows that differ only in `when` being tsumo and ron; for the condition of a mark, a contained condition such as "riichi + concealed"; `mark_overrides` pointing to the same tile and the same mark.
  - Forms of unknown: `null`; a path written together with a path below it; an element of an array (`uma.0` and the like); one that points to an item that disappears in the conversion (`false_call.kind`, `payout.fees`, a dropped override).
  - A rule that sets aside the tiles for replacement (`rinshan_reserved`) and has a negative position in `kan_dora`, `kan_ura` or `rinshan` (2.0 needs `kan_shrink`; 1.x has no such item, so it cannot be decided mechanically).
  - A 1.x unknown that points to an item written with a "value that is the same as not writing it" of Appendix C (`uma.threshold: "return"`, `marks.*.value: 1` and the like) (in 2.0 a value that does not remain in the normal form cannot be pointed to).
  - The name of the ruleset is not in the 2.0 form (`[a-z0-9]+` joined by single hyphens).
  - Anything else that fails the check of 2.0 (differences of type, `null`, unknown keys and repetitions in sets that the 1.x validator let through; for example `open_tanyao: null`, a repetition in `pao.yakuman`).
- Two 1.x files that differ only in the display name of a unit (`settlement.unit.name`) get the same id in 2.0 (the display name is not part of the id). When a 1.x unknown points to a display name (`settlement.unit.name`, `settlement.payout.unit.name`), that mark is dropped.
- **For the three bundled three-player rulesets (`zoo-3p`, `marchao-3p`, `kansai-3p`), `honba_points: 1000` of 1.x gives points different from "1,000 points per honba" of the source** (666 on a ron, 333 from each player on a tsumo). The mechanical conversion keeps the meaning of 1.x; a successor ruleset corrects it to `honba` (ron as in the source; the breakdown of tsumo is not in the source, so `/game_rules/scoring/honba/tsumo_each` is marked unknown).
- **Ids of 1.x and ids of 2.0 can be many to one.** Files that differ only in the marks of unknown that were dropped (the table above), and files that differ only in the order of the 1.x unknown, get the same id in 2.0. The 46 bundled rulesets become 46 different ids.
- **Five corrections of the judgement change the behaviour under 1.x files too**: (1) The judgement of a furiten riichi (`riichi` of §3.1) differs from the behaviour of the bundled game runner of 1.1.1 (1.1.1 also counted the tiles other players discarded in the same turn, and did not count the tile about to be discarded). Bundled rulesets that change (those that do not allow furiten riichi): `kansai-3p`, `zoo-3p`, `marchao-3p`. (2) Seven pairs with four of a kind: in a rule where `yaku.chiitoi_four_of_kind` is true, it is counted as a winning shape, in the waits and for tenpai. Bundled rulesets that change: `kansai-3p`, `zoo-3p`. (3) A triplet or a kan of a nuki tile that is always a yakuhai (`nuki.as_yakuhai` is `"common"`) gets the yaku `yakuhai_common`. No bundled ruleset changes. The yaku `yakuhai_common` is a yaku of 2.0 and cannot be written in `yaku.overrides` of a 1.x file (the 1.x validator refuses it). (4) In a rule with `nuki.forbid_keep` true, a nuki tile can no longer be discarded (the game runner of 1.1.1 did not follow it). (5) An extra tile can no longer be used for a pon, a kan or a chi (§2). No bundled ruleset changes by (4) or (5).
- The defaults of 2.0 are made the same as the defaults of 1.1.1 and the actual behaviour of the bundled game runner (furiten: all waits; tiles called by others count as the river; the player's own added kans and nuki do not; until the player's own next discard; yaku are not looked at; the tile of a chankan and tiles others set aside by nuki count; after riichi until the end of the round; tsumo possible. Overlaps: priority by kind. The chombo definition: 20 off the final score and the round played again).
- **The penalty rows (`acts`) have no defaults.** The defaults of 1.x (an empty pon or chi is agari houki; a noten riichi is a chombo at a draw) are written as rows at conversion. Omitting `acts` in a file newly written in 2.0 means "penalties are not decided".
- **For two bundled rulesets the 1.x values disagree with the source** (because the 1.x validator did not accept `all: true`, which is in the specification): `kenko` (the source says 3000 points to each of three players), `marchao-3p` (the source says 8000 to each player). The mechanical conversion keeps the meaning of the 1.x values, and the values that agree with the source are added as "successor" rulesets.
- **The correspondence table of ids** (bundled: `nmahjong/data/rulesets-2.0/id-map.json`) has one row (in the array `map`) for each of the 46 rulesets bundled with 1.1.1. The items of a row: `name` (the name of the ruleset), `from` (the id of 1.1.1), `to` ((1) **the id of the mechanical conversion**: the id of 2.0 converted as it is; the converted ruleset has `from` in `meta.converted_from`), `successor` ((2) **the successor**: only when there is a ruleset whose values were corrected to agree with the source; `{name, id}`; the successor has `to` in `meta.supersedes` and has no `converted_from`). Old records are read by `from` → `to`. A ruleset with no 1.x original (`akagi`) and the successors themselves have no row. In the table of 2.0.0, 4 rows have `successor` (§7).
- The same entrances as 1.x (`validate`, `normalize`, `finalize`, `compute_id` and `find` of `nmahjong/ruleset.py`) receive a file whose `version` is `"2"` by handing it to the 2.0 checking program (`nmahjong/ruleset2.py`). How a 1.x file is read does not change. The 2.0 validator reports a `version: "1.0"` file as "a 1.x file".

---

## 7 Bundled rulesets (2.0)

- The existing 46: the mechanically converted ones are bundled ((1) of the correspondence table).
- The 4 successor rulesets ((2) of the correspondence table): among the mechanically converted bundled rulesets, the places whose values differ from the source are corrected to agree with the source. They are added as **different rulesets** (the name is the original name plus `-2`; `meta.supersedes` has the original 2.0 id). What is corrected: `zoo-3p-2`, `kansai-3p-2` and `marchao-3p-2` write one honba with `scoring.honba` (ron 1000, tsumo 1000 each) (the amount of ron is as in the source; the breakdown of tsumo is not in the source, so `/game_rules/scoring/honba/tsumo_each` is marked unknown). `marchao-3p-2` makes the chombo payment 8000 to each player. `kenko-2` makes the chombo payment 3000 to each of the three players. The other values are the same as the original ruleset.
- Those to which values of §3, §4 and §5 (furiten, overlapping calls, penalties, time, manners) are added to agree with the source (ZOO four-player and three-player, Tenhou, Mahjong Soul and others; made from the collection of real rules written out, §8) are added in a later version, likewise as **different rulesets**.
- The tiles of Akagi (Washizu mahjong): a tileset (three of the four tiles of each kind have the mark `clear`) and one ruleset, `akagi` (the effect of the mark `clear` is `visible`, and `visible_where` is `["hand"]`), are bundled. It is a sample that writes only how the transparent tiles are seen; the rules of play are borrowed from the bundled `jpml-wrc`.

---

## 8 The collection of real rules written out (test)

The collection of real rules written out (each in full; 45 files) and the judgement of each sentence of the sources (a version for machines and a version for people) are not included in the public version. That all the files pass the check is confirmed every time. A line that cannot be written is kept, with the reason. A file that borrows the base of the rules of play from another ruleset and "tries only the rows" says so in `meta.source`.

---

## 9 The rules of growth (2.0 and later)

1. [A] The name, meaning, type, unit, kind (§1.2), default, kind of object (Appendix B) and kind of array (Appendix A) of a published item do not change. The content of a published ruleset does not change either. Things are only added. No renaming, moving or reuse. A name that is retired is only "no longer written anew"; it is read forever.
2. [A] An added item is of the kind "default", "part" or "undecided" (a "required" item cannot be added to an existing object; "required" can be used only inside a new object). A default is made the same as the behaviour the versions until then assumed, and is frozen when it is released. For an item added as "part" or "undecided", the meaning of not writing it MUST be the same as the behaviour of the versions until then.
3. [A] The form of the value of an existing item does not change (for example, an integer item is not made "an integer or an object"). To divide more finely, add another part and forbid, by a constraint, writing it together with the original item.
4. [A] A file that was valid in an earlier version stays valid, and its id does not change. A constraint may be added only if it affects only files that contain a newly added item or value.
5. [A, W] One thing in one place, in one way. When a new item or value is added, a mechanical check confirms that it does not give the same behaviour as an existing way of writing. When it does, one of the two is forbidden by a constraint.
6. [A] **When "two ways" between existing ways of writing are found after publication**: both files stay valid (rule 4). The recommended way of writing is registered in the vocabulary table, and the validator gives a warning for the other. The bundled rulesets and the conversion program write the recommended way. What an id promises (at the beginning) assumes this.
7. [A, W] Things of which there is one per kind are written as an object keyed by name. An array is always decided to be "ordered" or "a set". No new item with "a default when not written" is made inside an element.
8. [R] How unknown items and values are handled is in §1.5 (in principle, they must be understood).
9. [A, W] Rules are not written as free text. Text can be written only in `manners` and `meta`.
10. [W] A private extension is `extensions.<reverse domain name>` (§1.6).
11. [A] Items, values, acts (the steps, conditions and results that can be used), names of deadlines (the forms that can be written), events, conduct, retired names, constraints and conditional defaults are registered as **data** (the vocabulary table and `defaults.json`) in one place, with the version in which they were added and their state (in use / retired). They are not written only inside the program.
12. [A] `version` is the generation of the id, and is `"2"` within 2.x. The version in which something was added is shown by `meta.spec`. When a meaning is changed, the generation is raised and a correspondence table of old and new ids is provided.
13. [A] To correct a bundled ruleset, add it as a different ruleset. The earlier ruleset is neither deleted nor corrected (the correspondence table of §6).
14. [A] A table referred to by name (the yaku table `riichi-standard` and the like) is frozen byte for byte as published in 2.0.0. To add to or change its content after 2.0.0, make a table with a different name. The yaku table `riichi-standard` of 2.0.0 is the table of 1.1.1 with the yaku `yakuhai_common` added (this is the table that is frozen). A 1.x file is not allowed to write this yaku in `yaku.overrides`, so the result of the check of a 1.x file does not change.

Mechanisms that enforce this by machine (tests of the repository):
- **A list of frozen ids**: the names and ids of the published bundled rulesets. It fails if even one changes.
- **Hashes of frozen tables**: the table of defaults, the tables referred to by name. It fails if they are changed. For the vocabulary table, it is checked that the difference is only additions.
- **A check of the difference of the form**: compared with the previous public version, it fails if an item was deleted, a type changed, a kind changed, a default changed, "ordered / set" changed, or a constraint that affects existing files was added.
- **A test of the files that were valid in the past**: the files that were valid in the previous public version (the bundled rulesets, the collection of real rules, the common test data) are all still valid as they are, with the same ids.
- **Checks of two ways**:
  - A: the same id even when all defaults are written out, and when the order of sets and keys is changed.
  - B, F: a valid file with one value changed always has a different id (F changes every leaf of the normal form to a value of a different type and to a nearby value; it also confirms that values of a different type and `null` do not pass).
  - C, G, H, I, J: the lists of "second ways of writing", "ways of writing that must not pass" and "ways of writing that should pass" found in the checks before publication (C 55, G 76, H 79, I 41, J, K, L) all come out as expected. For nine kinds of input whose form is wrong, every function returns the fixed error.
  - D: what should be distinguished has different ids, and what should be the same has the same id.
  - E: a file written in the normal form as it is, and a file with empty objects added, have the same id.
- **The test of the collection of real rules** (§8), and **the common test data for the normal form and the id** (§1.4).

---

## 10 What the check of 2.0.0 does not yet look at

The checking program of 2.0.0 (`nmahjong/ruleset2.py`; Python only) does not have the following. Of the rules of this document, those named here cannot be confirmed by machine in 2.0.0.

- **The check of strings** (§1.4) is made inside the check (`validate`). The functions that calculate the normal form and the id (`normal_form`, `compute_id`, `id_without_time`) do not look at strings (an id can be calculated even for a file that contains a string that is not NFC). Whether a string is NFC is judged with the Unicode version of the runtime. The check of the digits and the range of decimals, and the check of lone surrogates and of the key `__proto__`, are in every function.
- **The JavaScript version**: the JavaScript version (`js/nmahjong-game.js`) can read a 2.0 file that has passed the check and run games with it (§6 of js-game.md). The check, the normal form, the id calculation, the id without time and the conversion of 2.0 are not in the JavaScript version (it uses the id written in the file as it is). The common test data of Python and JavaScript of §1.4 (input → bytes of the canonical JSON → id) does not exist either.
- Moving the conditional defaults, the table of acts and the table of deadlines into data (`defaults.json`, the vocabulary table) (rule 11 of §9; at present they are tables inside the program). The defaults of the sections added in 2.0 are also inside the program (the bundled `defaults.json` has only the items of 1.x).
- Among the inherited items, for the vocabulary of the values of **the items inside objects with fixed keys**, and for the relations between items (for example `wareme` and `break.by`; the comparison with the tileset), the validator of 1.1.1 is called. Types, `null`, emptiness, unknown keys, repetitions in sets, the forms of the single whole values and of the wall (Appendix D), and the removal of Appendix C are looked at by the 2.0 checking program itself.
- Of the "mechanisms that enforce this by machine" of §9: the list of frozen ids, the hashes of tables, the check of the difference of the form, and the test of the files that were valid in the past (these have meaning once a public version is out). The "checks of two ways" and the test of the collection of real rules (§8) are not in the tests of the public version either. What `tests/test_ruleset2.py` of the public version looks at is: that all 46 bundled rulesets can be converted, pass the check and have ids different from one another; that, of the bundled 2.0 files, the 46 mechanically converted ones are the same as the results of the conversion; that the 4 successors and `akagi` pass the check and agree with the table and `meta.supersedes`; how a file is received at the same entrances as 1.x (the same result however many times it is passed, the id calculated from the content, the error for broken input); that the settings the game runner does not follow are named; and that a game runs as the items added in 2.0 say.
- A table of the kinds and types of the inherited items (a version for people). The checking program derives them mechanically from `defaults.json`.
- **Unknown extensions** (§1.5): the checking program knows the content of no extension. A file that contains an extension with `"required": true` also passes the check. The bundled game runner names it as "a setting that cannot be followed" (`unsupported()` of §11).

---

## 11 Settings the bundled game runner follows, and settings it does not

That a setting can be written and passes the check is one thing; that the bundled game runner (`nmahjong/dealer.py`) runs a game accordingly is another. The distinction as of 2.0.0 is written here.

**How a file is handed over**: when a file whose `version` is `"2"` is given to the same entrances as 1.x (`validate` and `normalize` of `nmahjong/ruleset.py`), `engine_form()` of `nmahjong/ruleset2.py` makes the form that runs a game: the inherited items are put into the normal form of 1.x (the form with the defaults filled in), and the items added in 2.0 are laid over it (in a ruleset with the breakdown of one honba, `scoring.honba`, `scoring.honba_points` is not present). The id is the id of 2.0. The sections that exist only in 2.0 go, in their normal form, into an object called `v2` in that form (`furiten` `claims` `penalties` `timing`, and `fees` and `chips_cap` of `settlement`). `manners` goes into `v2` too (as written in the file, because it is not part of the id). A mark whose effects include `"visible"` goes, in its normal form (sets sorted), into `marks` of `v2` (`game_rules.marks` is in the form of 1.x, so there the effects without `"visible"` remain, and a mark with only `"visible"` becomes `["none"]`). A program that handles visible tiles reads `v2.marks`. The extensions `extensions`, when written, go into `v2` too. `unsupported()` of the game runner gives the same answer for this form as for the file. An object that has `v2` is treated as the form that runs a game (a file MUST NOT have `v2`; the check makes it an error).

**Settings the game runner follows** (items added in 2.0):

| Item | What the game runner does |
|---|---|
| The items added in §2: `scoring.honba` `scoring.fixed_fu` `nuki.on_last_draw` `nuki.breaks_first_turn` `nuki.rinshan_yaku` `nuki.dora_in_hand` `dora.no_next` `yaku.common_winds` `wall_rules.kan_shrink` | Follows them |
| `furiten.riichi` | Follows `"forbidden"` (a furiten riichi is not among the actions offered; it is judged as in §3.1). Does not follow `"open_only"` (the table below) |
| `limit_ms` of `timing.game` | Handled like `end.time_limit_sec` of 1.x (rounded down to seconds; 1 second if shorter than that): the round in which the time comes is played to its end and the game ends. When `then` is `{"during_hand": 0, "between_hands": 0}`, this is what the game runner does. Other values are not followed (the table below) |
| `flow.kan_kinds: []` (a rule with no kan) | Run the same as `max_kans: 0` of 1.x |

**Settings the game runner does not follow and reports as "settings that cannot be followed"** (`unsupported()` of `nmahjong/ruleset2.py`; `unsupported()` of `nmahjong/dealer.py` returns them together with those of 1.x):

| Setting (when it remains in the normal form, that is, a value different from the default is written) | What the game runner does |
|---|---|
| `dora.rule` `dora.cycle` `dora.spread` (§3.4) | Runs with the default way of deciding |
| `"open_only"` of `furiten.riichi` (§3.1) | Runs as if an ordinary riichi could also be declared while furiten |
| The items of `furiten` other than `riichi` (§3.1) | Runs in the way of 1.1.1 |
| `claims` (§3.2) | Runs with ron > pon and kan > chi |
| A mark whose effects include `"visible"` (§3.5) | Does not treat the tiles as visible |
| A rule whose `timing.game.then` is not `{"during_hand": 0, "between_hands": 0}` (§4.4) | The game ends with the round in which the time comes |
| An extension with `"required": true` (§1.6) | Not read |
| `flow.dealer_pass` (§2; passing the dealership) | Runs with the dealer staying |
| A ruleset in which one of `ron` and `tsumo_each` of `scoring.honba` is left out with an unknown mark (§1.3) | Cannot run (the amount is not known; even with `allow_unsupported=True` it stops at a win with honba) |

With a ruleset that has even one of these, the game runner does not start a game (an error). Only when `allow_unsupported=True` is passed does it run, in the way of the right-hand column. Among the bundled 2.0 rulesets, only `akagi`, which uses visible tiles, is such a ruleset (none of the 46 converted ones or the 4 successors is). The inherited items that the game runner does not follow (wareme other than with four players, `atozuke: "forbidden"`, `nuki.pao`, chips other than for a win and tobi) are reported by the same function. `nuki.forbid_keep` (a nuki tile cannot be discarded) is followed from 2.0.0. What the game runner does: on a turn where nuki is possible, only nuki or a win can be chosen (nine terminals and honors, riichi and kan cannot be chosen). On a turn where nuki is not possible (the last draw when `on_last_draw` is false; when the replacement tiles have run out), the nuki tile is kept in the hand and another tile is discarded. Only when there is no other tile that can be discarded (including the draw-discard after riichi) can a nuki tile be discarded. A riichi that discards a nuki tile cannot be declared. For a player who gives no answer or a broken answer, nuki is taken on a turn where nuki is possible (a win is not chosen). The check of the recorder (the check against the legal actions) treats a record in which a tile was discarded without nuki on a turn where nuki is possible as an error.

**Settings the game runner neither follows nor reports** (the side of the refereeing mechanism):

| Setting | How it is handled in 2.0.0 |
|---|---|
| Penalties (`results` and `acts` of `game_rules.penalties`; §3.3) | The game runner neither finds fouls nor imposes penalties (it offers the players only the actions that can be made, and goes on) |
| Time (`clocks`, `deadlines` and `expiry` of `timing`; §4) | The game runner does not measure the time of turns or responses, and does not look at deadlines (it looks only at `limit_ms` above) |
| Manners (`manners`; §5) | Not read |
| Entry fees and venue fees, the cap on chips (`settlement.fees`, `settlement.chips_cap`; §3.6) | The game runner does not take or apply them |

These can be read as settings (they pass the check, those that are part of the id are in the id, and they go into `v2` of the form that runs a game), but the bundled game runner does not follow them. They are not named by `unsupported()` either, so the game runner starts a game even with a ruleset that writes them. Reading and enforcing them is the work of the refereeing mechanism (the side of the platform); the library of 2.0.0 has no program for it.

---

## Appendix A Arrays: "ordered / set"

| Array | Kind |
|---|---|
| `unknown` | Set |
| `winds`, the arrays inside `wall_rules`, `settlement.uma` (and inside `by_floating`), `fees[].by_rank`, `external_points`, `external_points[].rank_points`, inside `scoring.tsumo_table`, inside `by_player_rank` | Ordered |
| `flow.kan_kinds`, `pao.yakuman`, `nuki.tiles`, `yakitori.revive`, `marks.*.effects`, `marks.*.visible_where`, `mark_overrides[].effects`, `chips[].kan_kind` | Set |
| `mark_overrides` | Ordered (the first one that fits is used) |
| `settlement.chips` | Set (all are added together) |
| `settlement.fees` | Set |
| `penalties.acts.*.*` (rows) | Ordered |
| `results` of a row, `expiry.*.results`, `choice.options` and the sets inside it, `when.declaration` | Set |
| `deadlines.*.events` | Set |
| `clocks.sets`, `sets[].stages` | Ordered (for `sets`, a constraint demands that they be written in the fixed order) |
| `manners.items`, `manners.text`, `meta.supersedes` | Not part of the id |
| Arrays inside an extension | Ordered (they stay in the order written) |

## Appendix B Kinds of object

| Kind | Objects |
|---|---|
| Fixed keys (compared with the default item by item; empty is the same as not written) | `game_rules` `end` `settlement`, and every object under them that is not in the rows below (`flow` `flow.riichi` `scoring` `yaku` `dora` `dora.rule` `pao` `nuki` `furiten` `claims` `penalties` `penalties.results` `results.agari_houki` `chips_cap` and so on; except the part objects `scoring.honba` and `flow.dealer_pass`: when written, all the required items inside are needed, and empty cannot be written) |
| A single whole value: keys named by the user | `marks`, `yaku.overrides`, `flow.renchan.by_bakaze`, `penalties.results.chombo`, `penalties.results.warnings` |
| A single whole value: the form changes with the kind | `chombo.*.pay`, a result, a deadline, `settlement.payout`, `settlement.uma` (an array or an object), `settlement.yakitori.penalty`, `scoring.tsumo_table`, `wall_rules` (has no default) |
| A single whole value: every array and its elements | Everything in Appendix A |
| Has no default (stays as written) | All of `timing`, `penalties.acts`, `extensions`, `unknown` |

## Appendix C "Values that are the same as not writing them" inside a single whole value (inherited items)

They are removed in the normal form. The objects added in 2.0 have no such items (everything is required or a part).

| Place | Item and the value that is the same as not writing it |
|---|---|
| `marks.*`, `mark_overrides[]` | `value: 1`, `forced_high: false`, `as_ura_indicator: "normal"`, `when.state: "any"`, `when.how: "any"`, `when.ippatsu_only: false`, `when.menzen_only: false`, `when.rinshan_ok: true`, `when.haitei_ok: true` (when `when` becomes empty, `when` itself) |
| `settlement.uma` (in the object form) | `threshold: "return"`, `includes_threshold: true` |
| `settlement.payout` | `rounding: "none"` |
| `settlement.chips[]` | `when: "always"`, `win_tile: false` |
| `settlement.external_points[]` | `rounding: "none"` |
| `wall_rules` | `rinshan_reserved: false` |

## Appendix D Forms of the single whole values and of the wall (inherited items; a key not in the table, and `null`, are errors)

The forms after the values of Appendix C have been removed. For a "part", not written = the value of Appendix C (or: does not exist).

| Place | Form |
|---|---|
| `wall_rules` | `deal` (required; `"N_each_then_1_to_dealer"`), `dead_wall` (required; 0 or more), `dora_indicator` `ura_indicator` (part; an array of integers of 0 or more), `kan_dora` `kan_ura` (part; an array of integers), `rinshan` (part; `"live"` or an array of integers), `rinshan_reserved` (part; only `true`), `kan_shrink` (part; an integer of 1 or more; §2), `break` (required; `{by: "dice"\|"fixed"\|"none"}`) |
| `marks.<name of the mark>` | `effects` (required; a set; one or more; `dora` `yaku` `almighty` `reverse` `none` `visible`. `none` can be used only alone and only in `mark_overrides` (in `marks`, a mark whose only effect is none cannot be written). `reverse` goes together with `almighty`). **Forms that cannot be written** (contained conditions): in `when`, `state: "riichi"` with `menzen_only`; `ippatsu_only` with `state: "riichi"`; `how: "ron"` with `rinshan_ok: false`. , `when` (part; `state: "riichi"`, `how: "tsumo"\|"ron"`, `ippatsu_only: true`, `menzen_only: true`, `rinshan_ok: false`, `haitei_ok: false`; each a part), `forced_high` (part; `true`), `value` (part; 2 or more), `as_ura_indicator` (part; `"choose_any"`), `visible_where` (required when there is `visible`; cannot be written when there is not) |
| `mark_overrides[]` | The same as above (without `visible` and `visible_where`) + `tile_kind` (part; a string), `tile_id` (part; 0 or more), `mark` (part; a string). `tile_kind` or `tile_id` is required. Two elements pointing to the same tile (`tile_kind`, `tile_id`) and the same mark cannot be written |
| `yaku.overrides.<name of the yaku>` | `false` (the yaku is not used) / an integer of 1 or more (the han, the same concealed and open) / `{closed, open}` (parts; 1 or more; if only one is written, the other is not established) / `"yakuman"` / `"yakuman:n"` (n is 2 or more). **Forms that cannot be written**: `"yakuman:1"`, `closed` and `open` the same number, `null`, an empty `{}`, the same value as the yaku table (`yaku.base`), `false` for a yaku that is not in the yaku table |
| `flow.renchan.by_bakaze.<wind>` | `dealer_win` `dealer_tenpai` `all_noten` `draw` `dealer_noten` (parts; boolean). **Forms that cannot be written**: empty; the same value as the setting that does not depend on the round wind (the same item of `flow.renchan`; for `dealer_noten`, false) |
| `settlement.uma` | An array of numbers (its length is the number of players), or `{by_floating (required; number of players above the threshold → an array of numbers), threshold (part; "start" or an integer of 0 or more), includes_threshold (part; false)}`. **Forms that cannot be written**: in `threshold`, a number equal to the return points or the starting points (`"return"` = do not write it; or write `"start"`) |
| `settlement.chips[]` | `on` (required), `per` (required; `tile` / `event`), `count` (required; 1 or more), `payer` (required), `kind` `mark` `tile_kind` `tile_id` (parts), `when` (part; `menzen` / `tsumo` / `ron`), `kan_kind` (part; a set; one or more), `win_tile` (part; `true`). **Forms that cannot be written**: `when` the same as `kind` (tsumo, ron); all kinds in `kan_kind`; two rows that differ only in `when` being tsumo and ron |
| `settlement.external_points[]` | `system` (required; a string; no repetition; written in ascending code-point order), `kind` (required; `rank_only` / `rank_plus_raw` / `formula`), `raw_base` (part; an integer), `raw_divisor` (part; 1 or more), `rank_points` (part; an array of numbers or `{by_player_rank: name of a rank → an array of numbers}`), `rounding` (part; a string of `[a-z0-9_.]+`) |
| `settlement.payout` | `null` or `{unit: {code (required; 2 to 8 capital letters), name (part; a string; the display name; not part of the id)} (required), per_pt (required; 0.001 or more), chip_value (part; 0 or more), rounding (part; "round_100")}` |
| `settlement.yakitori.penalty` | `{kind: "chips", count}` or `{kind: "points", value}` (1 or more) |
| `settlement.yakitori.revive` | A set. An element is `all_cleared` / `feed_yakitori` / `last_cleared_returns` or `{time_limit_sec: 1 or more}` |
| `scoring.tsumo_table` | `null` or `{points of the ron ("0", or ASCII digits not beginning with 0): [the dealer's payment, a non-dealer's payment]}` |
