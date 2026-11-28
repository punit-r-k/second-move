"use client";
import { useRef } from "react";
import { GameCount } from "./Journey";
interface Props {
  username: string;
  onUsername: (name: string) => void;
  limitDraft: string;
  onLimit: (value: string) => void;
  onLimitBlur: () => void;
  fallback: "w" | "b";
  onFallback: (color: "w" | "b") => void;
  busy: boolean;
  importing: boolean;
  hasGames: boolean;
  onImport: () => void;
  onUpload: (file: File | undefined) => void;
  onSample: () => void;
  onExport: () => void;
  clearOpen: boolean;
  onClearOpen: (open: boolean) => void;
  onClear: () => void;
  error: string;
}
export default function GameSetup(p: Props) {
  const usernameField = useRef<HTMLInputElement>(null);
  return (
    <section className="setup-layout">
      <div className="setup-panel">
        <div className="setup-heading">
          <span className="section-label">Your starting point</span>
          <h2>Which games should we look at?</h2>
          <p>
            Enter your public Chess.com username. Analysis starts as soon as
            your games are found.
          </p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!/^[a-zA-Z0-9_-]{1,25}$/.test(p.username.trim()))
              usernameField.current?.focus();
            p.onImport();
          }}
        >
          <label htmlFor="username">Chess.com username</label>
          <input
            ref={usernameField}
            id="username"
            name="username"
            value={p.username}
            onChange={(e) => p.onUsername(e.target.value)}
            placeholder="For example, yourchessname…"
            autoComplete="off"
            spellCheck={false}
            maxLength={25}
            disabled={p.busy}
            aria-describedby="username-help"
            aria-invalid={
              /username|profile|player|workspace/i.test(p.error) || undefined
            }
          />
          <p id="username-help" className="field-help">
            Your profile name, not your email. No password needed.
          </p>
          <GameCount
            value={p.limitDraft}
            disabled={p.busy}
            onChange={p.onLimit}
            onBlur={p.onLimitBlur}
          />
          {p.error && (
            <p className="field-error" role="alert">
              {p.error}{" "}
              {/storage|save/i.test(p.error)
                ? "Allow site storage in your browser settings, or export a backup of your current report before leaving."
                : "Check the username or use a PGN file below."}
            </p>
          )}
          <button className="primary setup-submit" disabled={p.busy}>
            {p.importing ? (
              <>
                <span className="spinner" aria-hidden="true" />
                Finding your games…
              </>
            ) : p.busy ? (
              "Analyzing your games…"
            ) : (
              "Analyze my games"
            )}
          </button>
          <p className="field-help">
            Games are sent to this app’s server for analysis. Your saved report
            stays in this browser.
          </p>
        </form>
        <details className="upload-option">
          <summary>Upload a PGN instead</summary>
          <p>
            A PGN is a text file containing chess games. Choose one to start
            analysis; we use the most recent games in the file.
          </p>
          <p>
            Enter your player name above to match both colors automatically. If
            it is omitted or not found, the color below is used.
          </p>
          <label htmlFor="player-color">
            If your username is not in the file, analyze as
          </label>
          <select
            id="player-color"
            name="playerColor"
            value={p.fallback}
            onChange={(e) => p.onFallback(e.target.value as "w" | "b")}
            disabled={p.busy}
          >
            <option value="w">White</option>
            <option value="b">Black</option>
          </select>
          <label htmlFor="pgn">Upload and analyze a PGN file</label>
          <input
            id="pgn"
            name="pgn"
            type="file"
            accept=".pgn,text/plain"
            disabled={p.busy}
            onChange={(e) => {
              p.onUpload(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <p className="field-help">
            Up to 100 games, 120 full moves per game, and a 1 MB file.
            Unsupported games are skipped.
          </p>
        </details>
        {p.hasGames && (
          <details className="saved-data">
            <summary>Manage saved data or switch player</summary>
            <p>
              Your report and attempts are saved in this browser. Export a
              backup before clearing them.
            </p>
            <div className="button-row">
              <button onClick={p.onExport}>Export backup</button>
              <button
                className="danger-button"
                onClick={() => p.onClearOpen(true)}
                disabled={p.busy}
              >
                Switch player or clear data
              </button>
            </div>
            {p.clearOpen && (
              <div
                className="confirm-panel"
                role="alertdialog"
                aria-label="Clear saved workspace"
              >
                <h3>Start a new workspace?</h3>
                <p>
                  This removes this browser’s saved games and practice attempts.
                  Export a backup first if you want to keep them.
                </p>
                <div className="button-row">
                  <button className="danger-button" onClick={p.onClear}>
                    Clear saved data
                  </button>
                  <button onClick={() => p.onClearOpen(false)}>
                    Keep my report
                  </button>
                </div>
              </div>
            )}
          </details>
        )}
      </div>
      <aside className="setup-guide">
        <h2>From a mistake to a better habit</h2>
        <ol className="learning-path">
          <li>
            <strong>Find what keeps happening</strong>
            <p>
              We check your decisions and group supported patterns across
              separate games.
            </p>
          </li>
          <li>
            <strong>See the better choice</strong>
            <p>
              Revisit the moment before your move. Compare your continuation
              with the engine’s alternative.
            </p>
          </li>
          <li>
            <strong>Try it yourself</strong>
            <p>
              Play a move in that position, check it, and take one useful
              reminder into your next game.
            </p>
          </li>
        </ol>
        {!p.hasGames && (
          <div className="sample-invitation">
            <strong>Want to see how it works first?</strong>
            <p>
              Try 2 constructed games. The engine runs real checks, and you can
              switch to your own games afterward.
            </p>
            <button onClick={p.onSample} disabled={p.busy}>
              Try two sample games
            </button>
          </div>
        )}
        <p className="scope-note">
          This version checks missed captures, pieces left to be taken, and a
          narrow rook-activity opportunity. It gives practice suggestions, not a
          rating or a complete account of every mistake.
        </p>
      </aside>
    </section>
  );
}
