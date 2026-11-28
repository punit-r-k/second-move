# Guided analysis and practice

## User story and baseline

A player adds completed games, sees what to focus on, compares one decision, tries a better move, and leaves practice with a concrete habit for their next game. The browser starts public import and bounded analysis requests; results and progress are saved in IndexedDB; the report feeds a server-graded practice position.

The existing working flow passed import/analysis/practice checks, but its presentation had several gaps: a new visitor saw an empty board before a useful start action; the same 'Move 1' labels did not distinguish games; score/depth details competed with the learning task; a disabled practice button offered no route forward; and the practice set ended without explaining what to carry into actual play. Sample mode also made switching to personal games unnecessarily difficult.

## Design plan and review before implementation

Use the existing independent lavender chess identity: page #f6f7fb, surface #ffffff, ink #202536, muted #596175, line #d7dbe6, action #3f42a8. Success and error remain text-labeled rather than color-only. Segoe UI remains the body/control family; 30/22/18/16/14/12 px roles, left-aligned prose, and tabular numerals for game counts. Keep the licensed board and pieces.

```text
Second Move                    1 Add games   2 Review   3 Practice

New player:                     Returning player:
Start with your recent games    Your focus and next action
username + count                pattern list | board | what to notice
Analyze my games                comparison controls + practice this position
PGN or sample alternatives      phase summary / engine detail below

Practice:
position and saved progress | choose move, check, helpful feedback
finish: what you tried + one habit to use in the next game
```

This is a chess decision workspace, not a generic metrics dashboard. The sequence numbers represent real actions, rather than decorative labels. The large empty board is removed from onboarding; it appears when there is a real finding or practice position. A recommended next action is based on existing evidence and session state, never invented progress or a fabricated skill score. Technical verification details move behind expandable disclosure. A short 'In your next game' reminder connects a supported pattern to actual play without adding lessons or a course.

## Interaction contract

- New visitors start at game setup. Returning players go to their report and can resume saved practice.
- Add games → analyze automatically → show the report; no separate hidden start button.
- Loading explains what is happening, what is saved, and whether reviewing early results is possible.
- A report identifies one place to start, explains recurrence, and names the next action.
- Board controls name whose line is shown and how to advance it. Turn labels follow the displayed position.
- Practice uses the same interaction for drag and keyboard: choose a move, then check it. Users can change their choice before checking.
- Retry, inconclusive, hint, reveal, success, and completion states each provide a useful next action.
- A finished set offers an honest session recap and a habit to apply next game, rather than a mastery claim.
- Empty and unsupported-pattern states offer game setup or review instead of disabled dead ends.
- Sample mode has a direct route to personal games. Personal saved data retains explicit export and clear controls.
- The 50-game default and adjustable 1–100 window remain available. Lowering the window still changes all report aggregates and the practice pool.

## Verification

Source review checked labeled controls, semantic buttons, current-step navigation, error/status announcements, URL/history state, skip navigation, keyboard move entry, reduced motion, and screen-reader position descriptions. The primary learning flow and exceptional empty/error states are covered in [VALIDATION.md](VALIDATION.md).

```text
src/components/Journey.tsx:26 - pass: current step uses aria-current.
src/components/Board.tsx:105 - pass: board has a piece/square description.
src/components/GameSetup.tsx:57 - pass: username input has label and help.
src/components/PracticeView.tsx:70 - pass: actual storage status is announced.
src/components/Workspace.tsx:608 - pass: skip navigation reaches main content.
```

Check initial setup, real sample analysis, line comparison, choosing/changing/checking a move, revealed answers, resumed practice, completion, sample-to-personal transition, empty reports, error recovery, saved game-window settings, keyboard operation, mobile layout, and console errors. Use the real Stockfish path for the primary learning loop. Fixtures may cover exceptional UI states without claiming they measure engine accuracy.
