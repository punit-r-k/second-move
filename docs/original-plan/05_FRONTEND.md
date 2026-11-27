# 05 — Frontend design and behavior

## Design direction

A quiet analysis desk: the chessboard is the visual anchor; a compact finding list selects the question, and an adjacent inspector explains the evidence. Use the screen for positions and decisions rather than decorative statistics.

The first design considered a dashboard with three large score cards. Reject it: the project does not estimate reliable skill scores, and cards would compete with the board. The final design uses a finding list, one board, and one evidence inspector.

No landing-page hero, onboarding tour, course chapters, streaks, badges, decorative graphs, or chatbot bubble.

## Tokens

```css
:root {
  --page: #f6f7fb;
  --surface: #ffffff;
  --ink: #202536;
  --muted: #596175;
  --line: #d7dbe6;
  --accent: #3f42a8;
  --danger: #9a2634;
  --success: #246347;
  --board-light: #e9e5f4;
  --board-dark: #8a83a6;
  --focus: #234cc4;
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-6: 24px;
  --space-8: 32px;
}
```

Typography: `Segoe UI, system-ui, sans-serif`; 16px body, 14px supporting labels, 20px panel headings, 28px page heading. Use tabular numerals for scores/counts. Left-align prose; keep explanations below roughly 65 characters per line.

Use 6px radius for controls and 10px for the inspector surface, restrained borders, no shadows. Retain coordinates on the board. Distinguish tactical and positional evidence with text, not only color.

Buttons: primary indigo for the next meaningful action; text/outlined secondary for comparison and navigation. Minimum 44px touch targets and visible keyboard focus. Avoid copying Chess.com's palette or move-classification icons.

## Routes

| Route | View |
| --- | --- |
| `/` | Import if no profile/data; otherwise redirect to `/analysis` |
| `/import` | Input and active job progress |
| `/analysis?concept=...&decision=...` | Analysis workspace; selection survives refresh |
| `/practice/:sessionId` | One persistent practice session |

Use React Router. Data stays in backend state; URL stores selection, not analysis results. The last job ID can be kept in localStorage for reconnecting after a refresh. Do not store raw PGN or solutions there.

## View A: import

```text
Second Move                                  Personal analysis

Study the mistakes in your recent games
Public Chess.com username
[ username________________ ] [Load public games]

or upload a PGN
[Choose PGN file] [Analyze PGN]

Up to 20 completed games. Analysis runs on your computer.
Public games only; no Chess.com password is needed.
```

Use the same username field for both inputs. Once a profile is populated, lock that field and explain that the local database belongs to that username. File validation states the exact size and format limits.

After submission:

```text
Analyzing example_player
Checking candidate decisions in game 8 of 12
[progress based on completed games, when total is known]
7 complete   0 failed   4 skipped
[Show skipped reasons]

[Open previous report]  (only if one exists)
```

Do not provide Cancel in v1; cancellation needs durable worker semantics and adds little to the core. Navigating away does not stop the worker.

## View B: analysis workspace

```text
Second Move     example_player                 [Import games]
12 recent games analyzed | 48 candidates checked | View coverage

Findings                 Before 18...                         Evidence
-------------------      +---------------------------+       Game vs opponent
Allowing a capture       |                           |       Date / color / move
3 games / 4 examples     |                           |
                         |        Chessboard         |       Your move: ...
Missed capture           |                           |       Alternative: ...
2 games / 2 examples     |                           |
                         +---------------------------+       Explanation
Rook opportunity         [Your line] [Alternative]           [Previous] [Next ply]
One example              [Start] [Back] [Forward] [End]      1... / 2. ...

Other decisions (5)      Source example list                  [Practice this pattern]
                         Game A / Game B / ...
```

Actual desktop grid: approximately 240px finding rail, flexible 420–600px board column, 280–340px inspector. Container maximum 1440px with 24px outer padding/gaps. At smaller widths prioritize board readability over simultaneous columns.

### FindingsList

- Show only categories with evidence, not empty placeholder cards.
- Text includes title, tactical/positional kind, distinct game count, example count, recurrence label.
- Selecting a category updates URL and selects its first evidence example.
- Isolated examples appear after recurring findings.
- `Other decisions` selects an unclassified list; practice is unavailable with a plain explanation.

### EvidenceList

- Order by confirmed loss descending, then recency, then earlier ply.
- Row: opponent, color, move label, known/unknown date, estimated difference.
- Clicking a row resets the board to the before position and the preferred-line index to zero.
- Link to original game opens only validated provider URLs; imported PGN has a `PGN upload` label.

### ChessBoard and line comparison

- Review board is read-only in v1; freeform exploration is deferred.
- Orient with the focal player's pieces at the bottom.
- Toggle between actual analyzed line and stronger alternative.
- Both lines start at the original before position. Switching line resets index to zero.
- Store `(decisionId, lineKind, plyIndex)` in component state. Derive display FEN by replaying the selected prefix; never mutate the source decision object.
- Show SAN for the active line and highlight its current move.
- Arrows highlight actual/suggested root moves only when at the initial position; do not show stale arrows several plies later.
- Clicking a line move sets the board index to the position after that move.
- ArrowLeft/ArrowRight step the active line only when focus is not in an input or another control.
- No animated autoplay; use immediate or short user-triggered movement and respect reduced motion.

### DecisionInspector

Order content: game context → your move/alternative → score comparison → verified facts → caution → practice action.

Call out positional suggestions with `Interpretation to inspect`. Do not show a fake confidence percentage. Explain engine scores from the player's perspective and distinguish the analyzed reply from what the historical opponent actually did.

### Coverage disclosure

An expandable section shows games analyzed, screened decisions, confirmed candidates, candidate cap, skipped games, data fetched time, engine/version, and the recent-game window. These details explain the result's limits and belong under disclosure rather than dominating the interface.

## View C: practice

```text
[Back to analysis]                      Position 2 of 5

Find a sound move
You play Black
+--------------------------------+
|            Chessboard          |
+--------------------------------+
Move: [SAN or UCI________] [Check move]
[Reveal explanation]

After grading only:
Accepted / Try a different idea / Close call / Revealed
Your move and engine-supported comparison
[Next position]
```

Dragging/clicking a legal move stages it on the board. The text field mirrors its SAN, with a `Reset move` action before submission. No engine request on hover or piece pickup. Explicit Check move submits UCI.

Promotion opens a four-choice piece selector before submission. Keyboard-only users can enter SAN/UCI, including promotion. Use chess.js for immediate syntax/legal feedback, and always let the backend be final authority.

Feedback and session persistence are specified in `06_PRACTICE.md`.

## UI state matrix

| State | Required presentation/action |
| --- | --- |
| No data | Import form, no fake findings |
| Input invalid | Inline reason linked with aria-describedby |
| Import running | Stage and counts; disable duplicate submission |
| Worker offline/stale | `Analysis worker is not running`; show local restart instruction; retain job |
| Partial batch | Show completed report plus retryable failures |
| No eligible games | Explain filters and offer PGN upload |
| No confirmed themes | `No supported recurring patterns found in this batch`; link other decisions if present |
| Only one example | `One example`; do not call it a recurring weakness |
| Decision loading | Stable board-sized placeholder, retain selection heading |
| Decision fetch error | Inline Retry; do not silently substitute another game |
| Practice pending | Hide answers; input enabled |
| Practice grading | Disable submission/reveal; preserve staged move |
| Grader unavailable | Retain input; Retry; no attempt counted |
| Practice feedback | Restore persisted outcome; enable line playback and Next |
| Session complete | Accepted/incorrect/inconclusive/revealed counts; return to source finding |

## State and network design

- `api/client.ts`: one typed fetch wrapper and standardized errors.
- `useJob`: poll every two seconds until terminal; stop polling on unmount and abort stale requests. After transient network error retain job state and allow retry.
- `useReport`: fetch at entry and after job completion. No timer for static report data.
- Increment a request token or use AbortController when selecting decisions rapidly so a slower old response cannot overwrite the latest selection.
- Keep practice state on the server. A lost POST response is retried with the same request UUID; refresh GET restores the committed attempt.
- Only one current username and one active job; no Redux or global state framework is necessary.
- Catch render errors around the workspace with a simple error boundary and a reload action.

## Responsive and accessibility requirements

- At 1024px and below: findings full-width above a two-column board/inspector.
- At 720px and below: finding selector, board, inspector in one column; board width fits the viewport without horizontal scrolling.
- Semantic buttons, labeled controls, keyboard move input, visible focus, and text outcomes.
- Announce job stage changes and grade results with polite live regions; do not announce every poll.
- No color-only distinction or automatically moving focus after polling.
- On manual category selection move focus to the evidence heading only when it improves navigation; preserve focus during background refresh.
- Test board resizing after panel changes, Black orientation, promotion, long usernames, and a missing date.

## Frontend completion gate

A user can reach any supported finding, inspect both legal lines, complete practice with keyboard or pointer, and recover after refreshing the browser. Additional visual polish must not delay these behaviors.
