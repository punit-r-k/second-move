"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Chess, DEFAULT_POSITION } from "chess.js";
import { fromPgn, play, sanLine, splitPgn, uci } from "@/lib/chess";
import {
  CONCEPTS,
  type Attempt,
  type Evidence,
  type GameInput,
} from "@/lib/types";
import { EMPTY, load, save, type Workspace as State } from "@/lib/storage";
import { report, phaseReport } from "@/lib/report";
import { Queue } from "@/lib/structures";
import { SAMPLE_PGNS } from "@/lib/samples";
import {
  DEFAULT_GAME_LIMIT,
  MAX_GAME_LIMIT,
  reconcileTasks,
} from "@/lib/game-window";
const Board = dynamic(() => import("./Board"), {
  ssr: false,
  loading: () => <div className="board-placeholder">Loading board…</div>,
});
async function post(url: string, data: unknown) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(65000),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Request failed.");
  return result;
}
export default function Workspace() {
  const [state, setState] = useState<State>(EMPTY);
  const current = useRef<State>(EMPTY);
  const writes = useRef(Promise.resolve());
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<"analysis" | "practice" | "import">(
    "analysis",
  );
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [username, setUsername] = useState("");
  const [limitDraft, setLimitDraft] = useState(String(DEFAULT_GAME_LIMIT));
  const [fallback, setFallback] = useState<"w" | "b">("w");
  const [importing, setImporting] = useState(false);
  const [working, setWorking] = useState(false);
  const runner = useRef(false);
  const [selectedId, setSelectedId] = useState("");
  const [review, setReview] = useState<"played" | "best">("played");
  const [step, setStep] = useState(0);
  const [move, setMove] = useState("");
  const [grading, setGrading] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [promotion, setPromotion] = useState<string[]>([]);
  const [clearOpen, setClearOpen] = useState(false);
  function update(fn: (s: State) => State) {
    const next = fn(current.current);
    current.current = next;
    setState(next);
    writes.current = writes.current
      .catch(() => {})
      .then(() => save(next))
      .catch((e) => setError(e.message));
  }
  useEffect(() => {
    let live = true;
    load()
      .then((saved) => {
        if (live) {
          current.current = saved;
          setState(saved);
          setUsername(saved.username);
          setLimitDraft(String(saved.gameLimit));
          setSelectedId(saved.selection ?? "");
          setReady(true);
        }
      })
      .catch((e) => {
        setError(e.message);
        setReady(true);
      });
    return () => {
      live = false;
    };
  }, []);
  async function run() {
    if (runner.current) return;
    runner.current = true;
    setWorking(true);
    try {
      const queue = new Queue<string>();
      for (const task of current.current.tasks.slice(
        0,
        current.current.gameLimit,
      ))
        if (task.status === "pending") queue.enqueue(task.input.id);
      while (queue.size) {
        const id = queue.dequeue()!;
        const task = current.current.tasks.find(
          (t) => t.input.id === id && t.status === "pending",
        );
        if (!task) continue;
        update((s) => ({
          ...s,
          tasks: s.tasks.map((t) =>
            t.input.id === id
              ? { ...t, status: "running", error: undefined }
              : t,
          ),
        }));
        try {
          const result = await post("/api/analyze", task.input);
          update((s) => ({
            ...s,
            tasks: s.tasks.map((t) =>
              t.input.id === id ? { ...t, status: "done", result } : t,
            ),
          }));
        } catch (e) {
          update((s) => ({
            ...s,
            tasks: s.tasks.map((t) =>
              t.input.id === id
                ? {
                    ...t,
                    status: "failed",
                    error: e instanceof Error ? e.message : "Analysis failed.",
                  }
                : t,
            ),
          }));
        }
      }
    } finally {
      runner.current = false;
      setWorking(false);
    }
  }
  useEffect(() => {
    if (
      ready &&
      state.tasks
        .slice(0, state.gameLimit)
        .some((t) => t.status === "pending") &&
      !runner.current
    )
      void run();
  });
  const activeTasks = useMemo(
    () => state.tasks.slice(0, state.gameLimit),
    [state.tasks, state.gameLimit],
  );
  const analyses = useMemo(
    () => activeTasks.flatMap((t) => (t.result ? [t.result] : [])),
    [activeTasks],
  );
  const groups = useMemo(() => report(analyses), [analyses]);
  const phases = useMemo(() => phaseReport(analyses), [analyses]);
  const findings = useMemo(
    () => analyses.flatMap((a) => a.findings),
    [analyses],
  );
  const selected =
    findings.find((f) => f.id === selectedId) ?? groups[0]?.examples[0];
  const selectedGame = analyses.find(
    (a) => a.game.id === selected?.gameId,
  )?.game;
  const practice = state.practice?.ids.every((id) =>
    findings.some((f) => f.id === id),
  )
    ? state.practice
    : undefined;
  const practiceFinding = practice
    ? findings.find((f) => f.id === practice.ids[practice.index])
    : undefined;
  const practicing = tab === "practice" && !!practiceFinding;
  const focus = practicing ? practiceFinding : selected;
  const orientation = focus
    ? (analyses.find((a) => a.game.id === focus.gameId)?.game.player ?? "w")
    : "w";
  const line = focus
    ? review === "played"
      ? focus.playedLine
      : focus.bestLine
    : [];
  let fen = focus?.fen ?? DEFAULT_POSITION;
  let previous: string | undefined;
  if (!practicing && focus) {
    const board = new Chess(fen);
    for (const m of line.slice(0, step)) {
      try {
        play(board, m);
        previous = m;
      } catch {
        break;
      }
    }
    fen = board.fen();
  }
  const legal = practiceFinding
    ? new Chess(practiceFinding.fen).moves({ verbose: true })
    : [];
  function select(f: Evidence) {
    setSelectedId(f.id);
    setStep(0);
    setReview("played");
    setFeedback("");
    update((s) => ({ ...s, selection: f.id }));
  }
  function enqueue(games: GameInput[], name: string) {
    if (
      current.current.username &&
      current.current.username.toLowerCase() !== name.toLowerCase()
    )
      throw new Error(
        "This workspace belongs to " +
          current.current.username +
          ". Clear it before switching players.",
      );
    const tasks = reconcileTasks(
      current.current.tasks,
      games,
      current.current.gameLimit,
    );
    const retained = new Set(
      tasks.flatMap((t) => t.result?.findings.map((f) => f.id) ?? []),
    );
    update((s) => ({
      ...s,
      username: name,
      tasks,
      attempts: s.attempts.filter((a) => retained.has(a.findingId)),
      practice: undefined,
      selection: undefined,
    }));
    setSelectedId("");
    setStep(0);
    setReview("played");
    setFeedback("");
    setNotice(
      `${tasks.length} recent games selected; ${tasks.filter((t) => t.status === "done").length} saved analyses reused. Keep this tab open while analysis runs.`,
    );
    setTab("analysis");
  }
  async function importPublic() {
    setError("");
    setNotice("");
    setImporting(true);
    try {
      if (!/^[a-zA-Z0-9_-]{1,25}$/.test(username.trim()))
        throw new Error("Enter a valid Chess.com username.");
      if (
        current.current.username &&
        current.current.username.toLowerCase() !== username.trim().toLowerCase()
      )
        throw new Error(
          `This workspace belongs to ${current.current.username}. Clear it before switching players.`,
        );
      const limit = current.current.gameLimit;
      const games: GameInput[] = [];
      const seen = new Set<string>();
      let before: string | undefined;
      let monthsRead = 0,
        skipped = 0;
      do {
        const data = await post("/api/import", {
          username: username.trim(),
          limit: limit - games.length,
          ...(before ? { before } : {}),
        });
        for (const game of data.games as GameInput[]) {
          const key = JSON.stringify([game.pgn, game.player]);
          if (!seen.has(key)) {
            seen.add(key);
            games.push(game);
          }
        }
        monthsRead += data.monthsRead;
        skipped += data.skipped;
        if (data.nextBefore && before && data.nextBefore >= before)
          throw new Error(
            "The archive cursor did not advance. Try loading again.",
          );
        before = data.nextBefore ?? undefined;
        setNotice(
          `${games.length} of ${limit} recent games found across ${monthsRead} archive months${before && games.length < limit ? "; checking older archives…" : "."}`,
        );
      } while (before && games.length < limit);
      enqueue(games, username.trim());
      setNotice(
        games.length
          ? `Using the latest ${games.length} of up to ${limit} eligible games; ${skipped} skipped across ${monthsRead} archive months. Saved analyses are reused.`
          : "No eligible completed standard games were found. Try a PGN upload.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed.");
    } finally {
      setImporting(false);
    }
  }
  async function upload(file: File | undefined) {
    if (!file) return;
    setError("");
    try {
      if (file.size > 1_000_000)
        throw new Error("Choose a PGN smaller than 1 MB.");
      const name = username.trim() || "PGN player";
      const pgns = splitPgn(await file.text());
      const games = pgns.map((pgn) => fromPgn(pgn, username, fallback));
      enqueue(games, name);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    }
  }
  function sample() {
    setError("");
    try {
      const games = SAMPLE_PGNS.map((p) => fromPgn(p, "SamplePlayer"));
      setUsername("SamplePlayer");
      enqueue(games, "SamplePlayer");
      setNotice(
        "Two constructed sample games are being checked by Stockfish. These are not real player statistics.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load samples.");
    }
  }
  function startPractice() {
    const ranked = groups
      .flatMap((g) => g.examples)
      .filter((f) => f.concept !== "unclassified");
    const ids = ranked.slice(0, 5).map((f) => f.id);
    if (!ids.length) {
      setFeedback(
        "Analyze games first. Practice becomes available when a supported pattern is found.",
      );
      setTab("practice");
      return;
    }
    update((s) => ({ ...s, practice: { ids, index: 0, revealed: false } }));
    setFeedback("");
    setMove("");
    setPromotion([]);
    setTab("practice");
  }
  async function submit(candidate: string) {
    if (!practiceFinding || grading || practice?.revealed) return;
    setError("");
    setPromotion([]);
    setGrading(true);
    try {
      const id = practiceFinding.id + ":" + candidate;
      const prior = current.current.attempts.find((a) => a.id === id);
      const result =
        prior ??
        (await post("/api/grade", {
          initialFen: practiceFinding.initialFen,
          prefix: practiceFinding.prefix,
          move: candidate,
        }));
      if (!prior) {
        const attempt: Attempt = {
          id,
          findingId: practiceFinding.id,
          move: candidate,
          at: new Date().toISOString(),
          verdict: result.verdict,
          loss: result.loss,
        };
        update((s) => ({ ...s, attempts: [...s.attempts, attempt] }));
      }
      setFeedback(
        result.verdict === "accepted"
          ? "Good choice. Both engine checks consider this move close to the best option."
          : result.verdict === "retry"
            ? "There is a stronger move here. Check captures and threats, then try again."
            : "The engine checks were too close or disagreed. Try another move or compare the lines.",
      );
      if (result.verdict === "accepted")
        update((s) => ({
          ...s,
          practice: s.practice ? { ...s.practice, revealed: true } : undefined,
        }));
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "The move could not be checked.",
      );
    } finally {
      setGrading(false);
      setMove("");
    }
  }
  function dragged(from: string, to: string) {
    const choices = legal
      .filter((m) => m.from === from && m.to === to)
      .map(uci);
    if (choices.length > 1) setPromotion(choices);
    else if (choices[0]) void submit(choices[0]);
  }
  function nextPractice() {
    update((s) => ({
      ...s,
      practice: s.practice
        ? { ...s.practice, index: s.practice.index + 1, revealed: false }
        : undefined,
    }));
    setFeedback("");
    setMove("");
    setPromotion([]);
  }
  function exportData() {
    const blob = new Blob([JSON.stringify(current.current, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "second-move-backup.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const done = activeTasks.filter((t) => t.status === "done").length;
  const failed = activeTasks.filter((t) => t.status === "failed");
  const activeTask = activeTasks.find((t) => t.status === "running");
  return (
    <main>
      <header className="topbar">
        <a href="/" className="wordmark">
          <span className="brand-mark" aria-hidden="true">
            S<span>M</span>
          </span>
          Second Move
        </a>
        <span className="app-description">Personal chess analysis</span>
        <nav aria-label="Workspace">
          <button
            className={tab === "analysis" ? "nav-active" : ""}
            onClick={() => setTab("analysis")}
          >
            Analysis
          </button>
          <button
            className={tab === "practice" ? "nav-active" : ""}
            onClick={() => setTab("practice")}
          >
            Practice
          </button>
          <button
            className={tab === "import" ? "nav-active" : ""}
            onClick={() => setTab("import")}
          >
            Import games
          </button>
        </nav>
      </header>
      {!ready ? (
        <p className="loading">Opening your saved analysis…</p>
      ) : (
        <>
          <div className="page-intro">
            <div>
              <h1>
                {tab === "import"
                  ? "Bring your games"
                  : tab === "practice"
                    ? "Find a better move"
                    : "Your next improvement"}
              </h1>
              <p>
                {state.username
                  ? `${state.username} · ${done} of ${activeTasks.length} games analyzed`
                  : "Review your own decisions. Practice where you went wrong."}
              </p>
            </div>
            <div className="intro-actions">
              <div className="game-window-control">
                <label htmlFor="game-limit">Recent games</label>
                <input
                  id="game-limit"
                  type="number"
                  min={1}
                  max={MAX_GAME_LIMIT}
                  step={1}
                  value={limitDraft}
                  disabled={working || importing}
                  onChange={(e) => {
                    setLimitDraft(e.target.value);
                    const limit = Number(e.target.value);
                    if (
                      Number.isInteger(limit) &&
                      limit >= 1 &&
                      limit <= MAX_GAME_LIMIT
                    )
                      update((s) => ({ ...s, gameLimit: limit }));
                  }}
                  onBlur={() =>
                    setLimitDraft(String(current.current.gameLimit))
                  }
                  aria-describedby="game-window-help"
                />
              </div>
              {state.tasks.length > 0 && (
                <button onClick={exportData}>Export backup</button>
              )}
              {tab === "analysis" && (
                <button
                  className="primary"
                  onClick={startPractice}
                  disabled={!findings.some((f) => f.concept !== "unclassified")}
                >
                  Practice these positions
                </button>
              )}
            </div>
          </div>
          <p id="game-window-help" className="small game-window-help">
            Report uses the most recent {state.gameLimit} imported games. Change
            the count (1–{MAX_GAME_LIMIT}), then load public games to refresh or
            add older games.
          </p>
          {error && (
            <div className="message error" role="alert">
              {error}
              <button aria-label="Dismiss error" onClick={() => setError("")}>
                Dismiss
              </button>
            </div>
          )}
          {notice && (
            <p className="message" role="status">
              {notice}
            </p>
          )}
          {working && (
            <section className="progress" aria-label="Analysis progress">
              <div>
                <strong>
                  Checking game {done + failed.length + 1} of{" "}
                  {activeTasks.length}
                </strong>
                <span>
                  {activeTask
                    ? `${activeTask.input.white} vs ${activeTask.input.black}`
                    : "Preparing the engine…"}
                </span>
              </div>
              <progress value={done + failed.length} max={activeTasks.length} />
              <p>
                Close the tab to pause after the current request. Unfinished
                games resume when you return.
              </p>
            </section>
          )}
          {failed.length > 0 && (
            <section className="message error">
              <strong>
                {failed.length} game{failed.length === 1 ? "" : "s"} could not
                be analyzed.
              </strong>
              <ul>
                {failed.map((t) => (
                  <li key={t.input.id}>
                    {t.input.white} vs {t.input.black}: {t.error}
                  </li>
                ))}
              </ul>
              <button
                onClick={() =>
                  update((s) => ({
                    ...s,
                    tasks: s.tasks.map((t) =>
                      t.status === "failed"
                        ? { ...t, status: "pending", error: undefined }
                        : t,
                    ),
                  }))
                }
                disabled={working}
              >
                Retry failed games
              </button>
            </section>
          )}
          {tab === "import" ? (
            <section className="import-layout">
              <div className="import-panel">
                <h2>Use your public Chess.com games</h2>
                <p>
                  No password is needed. We read your latest completed standard
                  games across time controls, including rated and unrated play.
                  Older archives are checked until your selected count is
                  reached or no eligible games remain.
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void importPublic();
                  }}
                >
                  <label htmlFor="username">Chess.com username</label>
                  <div className="field-row">
                    <input
                      id="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Your username"
                      autoComplete="off"
                      maxLength={25}
                      disabled={importing || working}
                    />
                    <button className="primary" disabled={importing || working}>
                      {importing ? "Loading…" : "Load public games"}
                    </button>
                  </div>
                </form>
                <div className="upload">
                  <h3>Or upload a PGN</h3>
                  <label htmlFor="player-color">
                    If your username is not in the file, analyze as
                  </label>
                  <select
                    id="player-color"
                    value={fallback}
                    onChange={(e) => setFallback(e.target.value as "w" | "b")}
                  >
                    <option value="w">White</option>
                    <option value="b">Black</option>
                  </select>
                  <label className="file-label" htmlFor="pgn">
                    Choose a PGN file
                  </label>
                  <input
                    id="pgn"
                    type="file"
                    accept=".pgn,text/plain"
                    disabled={working || importing}
                    onChange={(e) => {
                      void upload(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                  <p className="small">
                    Upload up to {MAX_GAME_LIMIT} completed games; the latest{" "}
                    {state.gameLimit} in the file are selected by date. Maximum
                    240 half-moves per game and a 1 MB file. Loading games
                    replaces the current report window and reuses matching saved
                    analysis.
                  </p>
                </div>
              </div>
              <aside className="import-note">
                <h2>What you’ll get</h2>
                <p>
                  Repeated mistakes, examples from your games, and positions you
                  can try again.
                </p>
                <p>
                  We currently look for pieces left to be taken, missed
                  captures, and a narrow type of rook activity. Other costly
                  moves stay available for review.
                </p>
                <p>
                  Your saved games stay in this browser. Games you analyze are
                  sent to this app’s server for engine checks.
                </p>
                {!state.tasks.length && (
                  <button onClick={sample} disabled={working}>
                    Analyze two sample games
                  </button>
                )}
                {state.tasks.length > 0 && (
                  <>
                    <button
                      className="danger-button"
                      onClick={() => setClearOpen(true)}
                      disabled={working}
                    >
                      Clear this workspace
                    </button>
                    {clearOpen && (
                      <div role="alertdialog" aria-label="Clear workspace">
                        <p>
                          This removes saved games and attempts from this
                          browser. Export a backup first if you need one.
                        </p>
                        <button
                          className="danger-button"
                          onClick={() => {
                            update(() => ({ ...EMPTY }));
                            setLimitDraft(String(DEFAULT_GAME_LIMIT));
                            setUsername("");
                            setSelectedId("");
                            setClearOpen(false);
                          }}
                        >
                          Clear saved data
                        </button>
                        <button onClick={() => setClearOpen(false)}>
                          Keep saved data
                        </button>
                      </div>
                    )}
                  </>
                )}
              </aside>
            </section>
          ) : tab === "practice" && !practiceFinding ? (
            <section className="empty-state">
              <h2>
                {practice && practice.index >= practice.ids.length
                  ? "You’ve reached the end of this set."
                  : "Practice your own positions"}
              </h2>
              <p>
                {feedback ||
                  "Work on up to five positions from the supported patterns in your games."}
              </p>
              <button
                className="primary"
                onClick={startPractice}
                disabled={!findings.some((f) => f.concept !== "unclassified")}
              >
                Start a practice set
              </button>
              <button onClick={() => setTab("analysis")}>
                Back to analysis
              </button>
            </section>
          ) : (
            <>
              <div className="analysis-layout">
                <aside className="findings-panel">
                  <div className="panel-heading">
                    <h2>
                      {practicing
                        ? "This practice set"
                        : "Patterns in your games"}
                    </h2>
                    <span>
                      {practicing
                        ? `${practice!.index + 1} / ${practice!.ids.length}`
                        : groups.length}
                    </span>
                  </div>
                  {practicing ? (
                    <>
                      <p>Choose a move before looking at the comparison.</p>
                      <p className="small">
                        You can drag a piece, click its destination, or use the
                        move selector beside the board.
                      </p>
                      <button
                        onClick={() =>
                          setFeedback(CONCEPTS[practiceFinding!.concept].hint)
                        }
                      >
                        Show a hint
                      </button>
                    </>
                  ) : groups.length ? (
                    groups.map((g) => (
                      <section
                        key={g.concept}
                        className={
                          "finding-group " +
                          (selected?.concept === g.concept
                            ? "selected-group"
                            : "")
                        }
                      >
                        <button
                          className="group-title"
                          onClick={() => select(g.examples[0])}
                        >
                          <span className="kind">{g.kind}</span>
                          <strong>{g.title}</strong>
                          <span>
                            {g.games} game{g.games === 1 ? "" : "s"} ·{" "}
                            {g.examples.length} example
                            {g.examples.length === 1 ? "" : "s"}
                          </span>
                          <span
                            className={g.recurring ? "recurrence" : "small"}
                          >
                            {g.recurring
                              ? "Repeated pattern"
                              : "More games needed"}
                          </span>
                        </button>
                        {selected?.concept === g.concept && (
                          <div className="example-list">
                            {g.examples.map((f) => (
                              <button
                                key={f.id}
                                aria-pressed={selected?.id === f.id}
                                onClick={() => select(f)}
                              >
                                Move {Math.ceil(f.ply / 2)}
                                {analyses.find((a) => a.game.id === f.gameId)
                                  ?.game.player === "b"
                                  ? "…"
                                  : ""}
                                <span>{(f.loss / 100).toFixed(2)} loss</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </section>
                    ))
                  ) : (
                    <div className="empty-patterns">
                      <p>
                        {analyses.length
                          ? "No stable findings matched yet. This does not mean every move was good."
                          : "A clearer picture starts with your games."}
                      </p>
                      <button
                        className="primary"
                        onClick={() => setTab("import")}
                      >
                        Import games
                      </button>
                      {!state.tasks.length && (
                        <button onClick={sample}>Try sample games</button>
                      )}
                    </div>
                  )}
                </aside>
                <section className="board-panel">
                  <div className="board-heading">
                    <strong>
                      {focus
                        ? `${orientation === "w" ? "White" : "Black"} to move`
                        : "A place to revisit your decisions"}
                    </strong>
                    <span>
                      {focus
                        ? `Move ${Math.ceil(focus.ply / 2)}`
                        : "Ready when you are"}
                    </span>
                  </div>
                  <Board
                    key={
                      practicing
                        ? practiceFinding!.id +
                          ":" +
                          state.attempts.length +
                          ":" +
                          grading +
                          ":" +
                          promotion.join("")
                        : "review-board"
                    }
                    fen={fen}
                    orientation={orientation}
                    interactive={
                      practicing &&
                      !grading &&
                      !practice?.revealed &&
                      !promotion.length
                    }
                    onMove={dragged}
                    lastMove={previous}
                  />
                  {!practicing && focus ? (
                    <>
                      <div
                        className="line-tabs"
                        aria-label="Compare continuations"
                      >
                        <button
                          aria-pressed={review === "played"}
                          onClick={() => {
                            setReview("played");
                            setStep(0);
                          }}
                        >
                          Your move
                        </button>
                        <button
                          aria-pressed={review === "best"}
                          onClick={() => {
                            setReview("best");
                            setStep(0);
                          }}
                        >
                          Engine alternative
                        </button>
                      </div>
                      <div className="board-controls">
                        <button
                          onClick={() => setStep(0)}
                          disabled={step === 0}
                          aria-label="First position"
                        >
                          First
                        </button>
                        <button
                          onClick={() => setStep((s) => Math.max(0, s - 1))}
                          disabled={step === 0}
                        >
                          Back
                        </button>
                        <span>
                          {step} / {line.length}
                        </span>
                        <button
                          onClick={() =>
                            setStep((s) => Math.min(line.length, s + 1))
                          }
                          disabled={step >= line.length}
                        >
                          Next
                        </button>
                        <button
                          onClick={() => setStep(line.length)}
                          disabled={step >= line.length}
                        >
                          Last
                        </button>
                      </div>
                      <div
                        className="move-line"
                        aria-label="Engine continuation"
                      >
                        {sanLine(focus.fen, line).map((san, i) => (
                          <button
                            className={step === i + 1 ? "current-move" : ""}
                            key={i}
                            onClick={() => setStep(i + 1)}
                          >
                            {san}
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p className="board-caption">
                      {practicing
                        ? "Take your time. Find a move you would play."
                        : "Your analyzed positions will appear here."}
                    </p>
                  )}
                </section>
                <aside className="evidence-panel">
                  {practicing ? (
                    <>
                      <span className="kind">
                        Position {practice!.index + 1}
                      </span>
                      <h2>What would you play?</h2>
                      <label htmlFor="practice-move">Choose a legal move</label>
                      <select
                        id="practice-move"
                        value={move}
                        disabled={grading || practice?.revealed}
                        onChange={(e) => setMove(e.target.value)}
                      >
                        <option value="">Select a move</option>
                        {legal.map((m) => (
                          <option key={uci(m)} value={uci(m)}>
                            {m.san}
                          </option>
                        ))}
                      </select>
                      <button
                        className="primary full"
                        disabled={!move || grading || practice?.revealed}
                        onClick={() => void submit(move)}
                      >
                        {grading ? "Checking your move…" : "Check my move"}
                      </button>
                      {promotion.length > 0 && (
                        <div>
                          <p>Choose the promotion piece</p>
                          {promotion.map((m) => (
                            <button key={m} onClick={() => void submit(m)}>
                              {
                                {
                                  q: "Queen",
                                  r: "Rook",
                                  b: "Bishop",
                                  n: "Knight",
                                }[m[4]]
                              }
                            </button>
                          ))}
                        </div>
                      )}
                      {feedback && (
                        <p className="practice-feedback" role="status">
                          {feedback}
                        </p>
                      )}
                      {practice?.revealed ? (
                        <>
                          <p>
                            <strong>
                              Engine alternative: {practiceFinding!.bestSan}
                            </strong>
                          </p>
                          <p>{practiceFinding!.explanation}</p>
                          <button
                            className="primary full"
                            onClick={nextPractice}
                          >
                            Next position
                          </button>
                          <button
                            className="full"
                            onClick={() => {
                              select(practiceFinding!);
                              setTab("analysis");
                            }}
                          >
                            Review both lines
                          </button>
                        </>
                      ) : (
                        <button
                          className="full"
                          onClick={() => {
                            update((s) => ({
                              ...s,
                              practice: s.practice
                                ? { ...s.practice, revealed: true }
                                : undefined,
                            }));
                            setFeedback(
                              "Compare the continuations, then revisit this position later.",
                            );
                          }}
                          disabled={grading}
                        >
                          Show the comparison
                        </button>
                      )}
                    </>
                  ) : selected ? (
                    <>
                      <span className="kind">
                        {CONCEPTS[selected.concept].kind} evidence
                      </span>
                      <h2>{CONCEPTS[selected.concept].title}</h2>
                      <p className="game-label">
                        {selectedGame?.white} vs {selectedGame?.black}
                      </p>
                      <p className="small">
                        {selectedGame?.date} · {selected.phase}
                      </p>
                      <dl className="move-comparison">
                        <div>
                          <dt>Your move</dt>
                          <dd>{selected.playedSan}</dd>
                        </div>
                        <div>
                          <dt>Alternative</dt>
                          <dd>{selected.bestSan}</dd>
                        </div>
                      </dl>
                      <p>{selected.explanation}</p>
                      <div className="loss-note">
                        <strong>
                          {(selected.loss / 100).toFixed(2)} evaluation loss
                        </strong>
                        <span>
                          Both checks found at least this difference. It is not
                          a win probability.
                        </span>
                      </div>
                      <details>
                        <summary>How this was checked</summary>
                        <p>
                          Two searches compared your move with the best option
                          from the same position. Losses:{" "}
                          {selected.losses
                            .map((l) => (l / 100).toFixed(2))
                            .join(" and ")}
                          . Search depths: {selected.depths.join(", ")}.
                        </p>
                        <p>
                          The pattern appeared in{" "}
                          {
                            groups.find((g) => g.concept === selected.concept)
                              ?.games
                          }{" "}
                          separate games. Repetition needs at least two.
                        </p>
                      </details>
                    </>
                  ) : (
                    <>
                      <span className="kind">From your games</span>
                      <h2>Find what keeps happening</h2>
                      <p>
                        One mistake can be a one-off. When the same supported
                        pattern appears in separate games, it becomes a place to
                        focus.
                      </p>
                      <p>
                        Practice returns you to the moment before your move. Try
                        a better choice and check it with the engine.
                      </p>
                      <button onClick={() => setTab("import")}>
                        Choose your games
                      </button>
                    </>
                  )}
                </aside>
              </div>
              {!practicing && analyses.length > 0 && (
                <section className="phase-section">
                  <h2>Where mistakes showed up</h2>
                  <p>
                    Quick engine checks by game phase. These describe this
                    sample of games, not your rating or complete technique.
                  </p>
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Phase</th>
                          <th>Your decisions</th>
                          <th>Compared</th>
                          <th>Average loss</th>
                          <th>Loss ≥ 1.00</th>
                        </tr>
                      </thead>
                      <tbody>
                        {phases.map((p) => (
                          <tr key={p.phase}>
                            <th>
                              {p.phase === "middlegame"
                                ? "Middlegame"
                                : p.phase[0].toUpperCase() + p.phase.slice(1)}
                            </th>
                            <td>{p.decisions}</td>
                            <td>{p.finiteComparisons}</td>
                            <td>
                              {p.mean === null
                                ? "No data"
                                : (p.mean / 100).toFixed(2)}
                            </td>
                            <td>{p.screeningLargeLosses}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <details>
                    <summary>Coverage and limits</summary>
                    <p>
                      {analyses.reduce((n, a) => n + a.screened, 0)} decisions
                      screened; {analyses.reduce((n, a) => n + a.checked, 0)}{" "}
                      candidates checked more deeply;{" "}
                      {analyses.reduce((n, a) => n + a.unstable, 0)} withheld
                      after verification. Mate, bounded, or incomplete screening
                      comparisons:{" "}
                      {analyses.reduce((n, a) => n + a.mateSkipped, 0)}.
                    </p>
                    <p>
                      Opening means the first 10 moves unless material is
                      already low. Endgame means at most 13 points of non-pawn
                      material remain across both sides. Everything else is
                      middlegame. Short searches can miss mistakes.
                    </p>
                  </details>
                </section>
              )}
            </>
          )}
        </>
      )}
      <footer>
        <span>Independent project. Not affiliated with Chess.com.</span>
        <span>
          Saved in this browser.{" "}
          <a
            href="https://github.com/punit-r-k/second-move"
            target="_blank"
            rel="noreferrer"
          >
            Source and method
          </a>
        </span>
      </footer>
    </main>
  );
}
