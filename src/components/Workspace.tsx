"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Chess, DEFAULT_POSITION } from "chess.js";
import { fromPgn, play, splitPgn, uci } from "@/lib/chess";
import {
  CONCEPTS,
  type Attempt,
  type Evidence,
  type GameInput,
  type Concept,
} from "@/lib/types";
import { EMPTY, load, save, type Workspace as State } from "@/lib/storage";
import { report } from "@/lib/report";
import { Queue } from "@/lib/structures";
import { SAMPLE_PGNS } from "@/lib/samples";
import {
  DEFAULT_GAME_LIMIT,
  MAX_GAME_LIMIT,
  reconcileTasks,
} from "@/lib/game-window";
import {
  recommendedPattern,
  type Stage,
  type SaveStatus,
} from "@/lib/learning";
import { Journey, GameCount, EmptyState } from "./Journey";
import GameSetup from "./GameSetup";
import AnalysisDesk, { PhaseOverview } from "./AnalysisDesk";
import PracticeView from "./PracticeView";
const sampleWorkspace = (s: State) =>
  s.mode === "sample" ||
  (s.tasks.length > 0 &&
    s.tasks.every((t) => SAMPLE_PGNS.includes(t.input.pgn)));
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
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [tab, setTab] = useState<"analysis" | "practice" | "import">("import");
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
  const [verdict, setVerdict] = useState<Attempt["verdict"] | null>(null);
  const [promotion, setPromotion] = useState<string[]>([]);
  const [clearOpen, setClearOpen] = useState(false);
  const lastStage = useRef<Stage | null>(null);
  function update(fn: (s: State) => State) {
    const next = fn(current.current);
    current.current = next;
    setState(next);
    setSaveStatus("saving");
    writes.current = writes.current
      .catch(() => {})
      .then(() => save(next))
      .then(() => {
        if (current.current === next) setSaveStatus("saved");
      })
      .catch((e) => {
        setError(e.message);
        setSaveStatus("unavailable");
      });
  }
  function navigate(stage: Stage) {
    if (stage !== tab) setError("");
    setTab(stage);
    update((s) => ({ ...s, view: stage }));
    const url = new URL(window.location.href);
    url.searchParams.set("view", stage);
    window.history.pushState(null, "", url);
  }
  function changeLimit(value: string) {
    setLimitDraft(value);
    const limit = Number(value);
    if (Number.isInteger(limit) && limit >= 1 && limit <= MAX_GAME_LIMIT)
      update((s) => ({ ...s, gameLimit: limit }));
  }
  function chooseMove(value: string) {
    setMove(value);
    setPromotion([]);
    setFeedback("");
    setVerdict(null);
  }
  function clearWorkspace() {
    update(() => ({ ...EMPTY, view: "import" }));
    setUsername("");
    setLimitDraft(String(DEFAULT_GAME_LIMIT));
    setSelectedId("");
    setClearOpen(false);
    setNotice("");
    setError("");
    setFeedback("");
    setMove("");
    navigate("import");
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
          const requested = new URLSearchParams(window.location.search).get(
            "view",
          );
          const stage: Stage =
            requested === "import" ||
            requested === "analysis" ||
            requested === "practice"
              ? requested
              : (saved.view ?? (saved.tasks.length ? "analysis" : "import"));
          setTab(stage);
          if (saved.practice?.revealed) {
            const id = saved.practice.ids[saved.practice.index];
            setMove(saved.practice.answers?.[id] ?? "");
          }
          setReady(true);
        }
      })
      .catch((e) => {
        setError(e.message);
        setSaveStatus("unavailable");
        setReady(true);
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    const back = () => {
      const stage = new URLSearchParams(window.location.search).get("view");
      setTab(stage === "analysis" || stage === "practice" ? stage : "import");
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  useEffect(() => {
    if (ready && lastStage.current !== null && lastStage.current !== tab) {
      document.getElementById("page-title")?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    if (ready) lastStage.current = tab;
  }, [tab, ready]);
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
  const recommendation = recommendedPattern(groups);
  const games = useMemo(
    () => new Map(analyses.map((a) => [a.game.id, a.game])),
    [analyses],
  );
  const findings = useMemo(
    () => analyses.flatMap((a) => a.findings),
    [analyses],
  );
  const selected =
    findings.find((f) => f.id === selectedId) ?? recommendation?.examples[0];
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
  function enqueue(games: GameInput[], name: string, isSample = false) {
    if (
      current.current.username &&
      !sampleWorkspace(current.current) &&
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
      mode: isSample ? "sample" : "personal",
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
      `${tasks.length} recent games selected. ${tasks.filter((t) => t.status === "done").length} saved analyses reused. New positions are checked automatically.`,
    );
    navigate("analysis");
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
        !sampleWorkspace(current.current) &&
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
      if (!games.length) {
        setNotice(
          "No eligible completed standard games were found. Try uploading a PGN below. Your current report has been kept.",
        );
        return;
      }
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
      const games: GameInput[] = [];
      const skipped: string[] = [];
      for (const [index, pgn] of pgns.entries()) {
        try {
          games.push(fromPgn(pgn, username, fallback));
        } catch (error) {
          skipped.push(
            `Game ${index + 1}: ${error instanceof Error ? error.message : "Could not read this game."}`,
          );
        }
      }
      if (!games.length)
        throw new Error(
          `No supported completed games were found in this file. ${skipped[0] ?? "Choose a PGN containing standard chess games."}`,
        );
      enqueue(games, name);
      if (skipped.length)
        setNotice(
          `Using ${Math.min(games.length, current.current.gameLimit)} supported games. Skipped ${skipped.length} unsupported ${skipped.length === 1 ? "game" : "games"}. ${skipped[0]}`,
        );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    }
  }
  function sample() {
    setError("");
    try {
      const games = SAMPLE_PGNS.map((p) => fromPgn(p, "SamplePlayer"));
      setUsername("SamplePlayer");
      enqueue(games, "SamplePlayer", true);
      setNotice(
        "These are two constructed sample games, checked by the real engine. Switch to your own games whenever you’re ready.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load samples.");
    }
  }
  function startPractice(concept?: Concept, single?: Evidence) {
    const ranked = groups
      .flatMap((g) => g.examples)
      .filter(
        (f) =>
          f.concept !== "unclassified" && (!concept || f.concept === concept),
      );
    const ids = (single ? [single] : ranked.slice(0, 5)).map((f) => f.id);
    if (!ids.length) {
      setFeedback(
        "Analyze games first. Practice becomes available when a supported pattern is found.",
      );
      navigate("practice");
      return;
    }
    update((s) => ({
      ...s,
      practice: { ids, index: 0, revealed: false, outcomes: {}, answers: {} },
    }));
    setFeedback("");
    setMove("");
    setPromotion([]);
    setVerdict(null);
    navigate("practice");
  }
  async function submit(candidate: string) {
    if (!practiceFinding || grading || practice?.revealed) return;
    setError("");
    setPromotion([]);
    setGrading(true);
    setVerdict(null);
    setFeedback("");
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
            : "The engine checks were too close or disagreed. Choose a different move, or use Show answer and explanation to review it.",
      );
      setVerdict(result.verdict);
      if (result.verdict === "accepted")
        update((s) => ({
          ...s,
          practice: s.practice
            ? {
                ...s.practice,
                revealed: true,
                outcomes: {
                  ...s.practice.outcomes,
                  [practiceFinding.id]: "accepted",
                },
                answers: {
                  ...s.practice.answers,
                  [practiceFinding.id]: candidate,
                },
              }
            : undefined,
        }));
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "The move could not be checked.",
      );
    } finally {
      setGrading(false);
    }
  }
  function dragged(from: string, to: string) {
    const choices = legal
      .filter((m) => m.from === from && m.to === to)
      .map(uci);
    if (choices.length > 1) setPromotion(choices);
    else if (choices[0]) chooseMove(choices[0]);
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
    setVerdict(null);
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
  const pending = activeTasks.filter(
    (t) => t.status === "pending" || t.status === "running",
  ).length;
  const analyzing = working || pending > 0;
  const isSample = sampleWorkspace(state);
  const supported = findings.filter((f) => f.concept !== "unclassified");
  const completed = !!practice && practice.index >= practice.ids.length;
  const resumable = !!practice && !completed;
  const outcome = practiceFinding
    ? practice?.outcomes?.[practiceFinding.id]
    : undefined;
  const accepted = outcome === "accepted";
  const sessionOutcomes = Object.values(practice?.outcomes ?? {});
  const learned = practice?.ids
    .map((id) => findings.find((f) => f.id === id))
    .find(Boolean);
  const reviewExample = (finding: Evidence) => {
    select(finding);
    if (tab !== "analysis") navigate("analysis");
    requestAnimationFrame(() => {
      const target = document.getElementById("decision-heading");
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
        block: "start",
      });
    });
  };
  const go = (stage: Stage) => {
    if (stage === "practice" && !practice && supported.length) {
      startPractice(recommendation?.concept);
      return;
    }
    navigate(stage);
  };
  const limitControl = (
    <GameCount
      value={limitDraft}
      disabled={analyzing || importing}
      onChange={changeLimit}
      onBlur={() => setLimitDraft(String(current.current.gameLimit))}
    />
  );
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <div className="app-shell">
        <header className="topbar">
          <a
            href={activeTasks.length ? "/?view=analysis" : "/?view=import"}
            className="wordmark"
            aria-label="Second Move home"
          >
            <span className="brand-mark" aria-hidden="true">
              S<span>M</span>
            </span>
            <span>
              Second Move<small>Learn from your own games</small>
            </span>
          </a>
          <Journey
            stage={tab}
            hasGames={activeTasks.length > 0}
            hasReport={analyses.length > 0}
            onNavigate={go}
          />
        </header>
        <main id="main-content" tabIndex={-1}>
          {!ready ? (
            <section className="loading-state" role="status">
              <span className="spinner" aria-hidden="true" />
              <h1>Opening your saved progress…</h1>
              <p>
                Your completed analysis and practice position will appear here.
              </p>
            </section>
          ) : (
            <>
              <div className="page-intro">
                <div>
                  <span className="stage-label">
                    {tab === "import"
                      ? "Step 1 of 3"
                      : tab === "analysis"
                        ? "Step 2 of 3"
                        : "Step 3 of 3"}
                  </span>
                  <h1 id="page-title" tabIndex={-1}>
                    {tab === "import"
                      ? "Start with your recent games"
                      : tab === "analysis"
                        ? "Find your next improvement"
                        : completed
                          ? "Take this into your next game"
                          : "Try a better move"}
                  </h1>
                  <p>
                    {tab === "import"
                      ? "Find a recurring mistake, understand a better choice, and practice it."
                      : state.username
                        ? `${state.username} · ${done} of ${activeTasks.length} games analyzed`
                        : "Your own missed chances become your practice positions."}
                  </p>
                </div>
                {tab === "analysis" && activeTasks.length > 0 && (
                  <div className="report-settings">
                    <details>
                      <summary>Change games or game count</summary>
                      {limitControl}
                      <p className="small">
                        A smaller count narrows the report now. Load games again
                        to get a fresh window or missing older games.
                      </p>
                      <button onClick={() => navigate("import")}>
                        Update my games
                      </button>
                    </details>
                  </div>
                )}
              </div>
              {isSample && (
                <aside className="sample-banner">
                  <div>
                    <strong>You’re using sample games</strong>
                    <p>
                      Two constructed games, analyzed by the real engine. Try
                      the flow, then use your own games.
                    </p>
                  </div>
                  <button onClick={clearWorkspace} disabled={analyzing}>
                    Analyze my own games
                  </button>
                </aside>
              )}
              {error && tab !== "import" && (
                <div className="message error" role="alert">
                  <strong>We couldn’t finish that step</strong>
                  <p>{error}</p>
                  <p className="small">
                    {saveStatus === "unavailable"
                      ? "Allow site storage in your browser settings, or export a backup from game setup before closing this tab."
                      : "Retry the step, or return to game setup if you need a different input. Your completed results remain available."}
                  </p>
                  <div className="button-row">
                    <button onClick={() => setError("")}>
                      Dismiss message
                    </button>
                    <button onClick={() => navigate("import")}>
                      Open game setup
                    </button>
                  </div>
                </div>
              )}
              {notice && !isSample && (
                <p className="notice" role="status">
                  {notice}
                </p>
              )}
              {analyzing && (
                <section
                  className="progress-panel"
                  aria-label="Analysis progress"
                  aria-live="polite"
                >
                  <div className="progress-heading">
                    <span className="spinner" aria-hidden="true" />
                    <div>
                      <h2>Checking your decisions</h2>
                      <p>
                        {done} of {activeTasks.length} games finished
                        {failed.length ? `; ${failed.length} need a retry` : ""}
                        .
                      </p>
                    </div>
                    {findings.length > 0 && tab !== "analysis" && (
                      <button onClick={() => navigate("analysis")}>
                        Review available results
                      </button>
                    )}
                  </div>
                  <progress
                    aria-label="Games finished"
                    value={done + failed.length}
                    max={Math.max(1, activeTasks.length)}
                  />
                  <p className="small">
                    Keep this tab open while the engine works. Completed games
                    are saved; unfinished games resume when you return.
                    {findings.length > 0
                      ? " You can already review the patterns below."
                      : " Your first findings will appear here automatically."}
                  </p>
                </section>
              )}
              {failed.length > 0 && (
                <section className="message error">
                  <h2>
                    {failed.length}{" "}
                    {failed.length === 1 ? "game needs" : "games need"} another
                    try
                  </h2>
                  <p>
                    Your completed games are still included. Retry the remaining
                    games without starting over.
                  </p>
                  <button
                    disabled={analyzing}
                    onClick={() => {
                      setError("");
                      update((s) => ({
                        ...s,
                        tasks: s.tasks.map((t) =>
                          t.status === "failed"
                            ? { ...t, status: "pending", error: undefined }
                            : t,
                        ),
                      }));
                    }}
                  >
                    Retry failed games
                  </button>
                  <details>
                    <summary>See which games could not be checked</summary>
                    <ul>
                      {failed.map((t) => (
                        <li key={t.input.id}>
                          {t.input.white} vs {t.input.black}: {t.error}
                        </li>
                      ))}
                    </ul>
                  </details>
                </section>
              )}
              {tab === "import" ? (
                <GameSetup
                  username={username}
                  onUsername={setUsername}
                  limitDraft={limitDraft}
                  onLimit={changeLimit}
                  onLimitBlur={() =>
                    setLimitDraft(String(current.current.gameLimit))
                  }
                  fallback={fallback}
                  onFallback={setFallback}
                  busy={analyzing || importing}
                  importing={importing}
                  hasGames={activeTasks.length > 0}
                  onImport={() => void importPublic()}
                  onUpload={(file) => void upload(file)}
                  onSample={sample}
                  onExport={exportData}
                  clearOpen={clearOpen}
                  onClearOpen={setClearOpen}
                  onClear={clearWorkspace}
                  error={error}
                />
              ) : tab === "analysis" ? (
                <>
                  {recommendation && selected ? (
                    <>
                      <section
                        className="focus-panel"
                        aria-labelledby="focus-heading"
                      >
                        <div>
                          <span className="section-label">
                            {recommendation.recurring
                              ? "Your first focus"
                              : "Start with one decision"}
                          </span>
                          <h2 id="focus-heading">{recommendation.title}</h2>
                          <p>
                            {recommendation.recurring
                              ? `This appeared in ${recommendation.games} separate games. Compare one example below, then try the position yourself.`
                              : recommendation.concept === "unclassified"
                                ? "The engine found a better choice, but no supported pattern matched. Compare the lines to investigate this decision."
                                : "This is a useful example to revisit. More than one game is needed before calling it a recurring pattern."}
                          </p>
                          {recommendation.concept !== "unclassified" && (
                            <p className="focus-habit">
                              <strong>Remember:</strong>{" "}
                              {CONCEPTS[recommendation.concept].hint}
                            </p>
                          )}
                        </div>
                        <div className="focus-actions">
                          {supported.length > 0 ? (
                            <>
                              <button
                                className="primary"
                                onClick={() =>
                                  resumable
                                    ? navigate("practice")
                                    : startPractice(recommendation.concept)
                                }
                              >
                                {resumable
                                  ? "Resume practice"
                                  : "Practice this pattern"}
                              </button>
                              <button
                                onClick={() =>
                                  reviewExample(recommendation.examples[0])
                                }
                              >
                                Review an example
                              </button>
                              <span className="small">
                                {resumable
                                  ? `Your place is saved at position ${practice!.index + 1} of ${practice!.ids.length}.`
                                  : "Up to 5 positions from your own games."}
                              </span>
                            </>
                          ) : (
                            <button
                              className="primary"
                              onClick={() => {
                                reviewExample(selected);
                                setReview("best");
                                setStep(1);
                              }}
                            >
                              Compare the better choice
                            </button>
                          )}
                        </div>
                      </section>
                      <AnalysisDesk
                        groups={groups}
                        selected={selected}
                        game={selectedGame}
                        games={games}
                        fen={fen}
                        orientation={orientation}
                        review={review}
                        step={step}
                        line={line}
                        lastMove={previous}
                        onSelect={reviewExample}
                        onReview={(value) => {
                          setReview(value);
                          setStep(0);
                        }}
                        onStep={setStep}
                        onPractice={() => startPractice(undefined, selected)}
                      />
                    </>
                  ) : analyzing ? (
                    <section className="waiting-state">
                      <h2>Your report is on its way</h2>
                      <p>
                        The engine is checking moves and filtering uncertain
                        results. There is nothing else you need to start.
                      </p>
                      <p className="small">
                        You’ll get positions to review as soon as supported
                        evidence is ready.
                      </p>
                    </section>
                  ) : (
                    <EmptyState
                      title={
                        analyses.length
                          ? "No clear pattern found in this set"
                          : failed.length
                            ? "Retry the games above to build your report"
                            : "Your report starts with your games"
                      }
                      description={
                        analyses.length
                          ? "Our checks cover a few specific mistakes. No clear pattern does not mean every move was good. Try a larger window or a different set of games."
                          : failed.length
                            ? "Use Retry failed games to keep the same inputs, or choose a different game file."
                            : "Add your completed games. We’ll show you a supported pattern and a position to practice."
                      }
                      action={
                        analyses.length ? "Change or add games" : "Add my games"
                      }
                      onAction={() => navigate("import")}
                    >
                      {!state.tasks.length && (
                        <button onClick={sample}>Try two sample games</button>
                      )}
                    </EmptyState>
                  )}
                  {analyses.length > 0 && (
                    <PhaseOverview
                      analyses={analyses}
                      findings={findings}
                      onSelect={reviewExample}
                    />
                  )}
                </>
              ) : practiceFinding ? (
                <PracticeView
                  key={practiceFinding.id}
                  finding={practiceFinding}
                  orientation={orientation}
                  index={practice!.index}
                  total={practice!.ids.length}
                  revealed={practice!.revealed}
                  accepted={accepted}
                  saveStatus={saveStatus}
                  move={move}
                  grading={grading}
                  feedback={feedback}
                  verdict={verdict}
                  promotion={promotion}
                  onMove={chooseMove}
                  onDrag={dragged}
                  onCheck={() => void submit(move)}
                  onReveal={() => {
                    setMove("");
                    setFeedback("");
                    setVerdict(null);
                    update((s) => ({
                      ...s,
                      practice: s.practice
                        ? {
                            ...s.practice,
                            revealed: true,
                            outcomes: {
                              ...s.practice.outcomes,
                              [practiceFinding.id]: "revealed",
                            },
                          }
                        : undefined,
                    }));
                  }}
                  onNext={nextPractice}
                  onReview={() => reviewExample(practiceFinding)}
                />
              ) : completed ? (
                <section className="practice-complete">
                  <span className="section-label">Practice set complete</span>
                  <h2>
                    You revisited {practice!.ids.length}{" "}
                    {practice!.ids.length === 1 ? "position" : "positions"} from
                    your games.
                  </h2>
                  {sessionOutcomes.length > 0 && (
                    <p>
                      You found a strong move in{" "}
                      {sessionOutcomes.filter((v) => v === "accepted").length}{" "}
                      and reviewed the answer in{" "}
                      {sessionOutcomes.filter((v) => v === "revealed").length}.
                      One set is practice, rather than a measure of mastery.
                    </p>
                  )}
                  <div className="habit completion-habit">
                    <strong>Use this check in your next game</strong>
                    <p>
                      {learned
                        ? CONCEPTS[learned.concept].hint
                        : "Before moving, check captures and the opponent’s reply."}
                    </p>
                  </div>
                  <p>
                    Take this reminder into a game. Then update your games here
                    to choose your next focus.
                  </p>
                  <div className="button-row">
                    <button
                      className="primary"
                      onClick={() => {
                        if (learned) select(learned);
                        navigate("analysis");
                      }}
                    >
                      Review my focus
                    </button>
                    <button onClick={() => startPractice(learned?.concept)}>
                      Practice again
                    </button>
                    <button onClick={() => navigate("import")}>
                      Update my games
                    </button>
                  </div>
                  <a
                    className="play-link"
                    href="https://www.chess.com/play"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Play a game on Chess.com (opens a new tab)
                  </a>
                </section>
              ) : (
                <EmptyState
                  title={
                    supported.length
                      ? "Ready to try your own positions?"
                      : "Your practice positions come from your report"
                  }
                  description={
                    supported.length
                      ? "Choose a move before looking at the answer. Each position comes from a supported mistake in your games."
                      : findings.length
                        ? "There are decisions worth reviewing, but none matched a supported practice pattern yet. Compare those lines, then try another set of games."
                        : "Start by adding games. Once a supported pattern is found, you can try up to 5 of those positions here."
                  }
                  action={
                    supported.length
                      ? "Start practice"
                      : findings.length
                        ? "Review my decisions"
                        : "Analyze my games"
                  }
                  onAction={() =>
                    supported.length
                      ? startPractice()
                      : navigate(findings.length ? "analysis" : "import")
                  }
                />
              )}
            </>
          )}
        </main>
        <footer>
          <span>
            Second Move is independent and is not affiliated with Chess.com.
          </span>
          <span>
            Your saved progress stays in this browser.{" "}
            <a
              href="https://github.com/punit-r-k/second-move"
              target="_blank"
              rel="noreferrer"
            >
              Source and method
            </a>
          </span>
        </footer>
      </div>
    </>
  );
}
