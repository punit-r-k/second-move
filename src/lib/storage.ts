import type { Analysis, Attempt, GameInput } from "./types";
import { normalizeStyle, type StyleFilter } from "./game-style";
import {
  DEFAULT_GAME_LIMIT,
  MAX_GAME_LIMIT,
  normalizeGameLimit,
  recentItems,
} from "./game-window";
export interface Task {
  input: GameInput;
  status: "pending" | "running" | "done" | "failed";
  error?: string;
  result?: Analysis;
}
export interface Workspace {
  version: 1;
  username: string;
  gameLimit: number;
  gameStyle?: StyleFilter;
  importedStyle?: StyleFilter;
  view?: "import" | "analysis" | "practice";
  mode?: "personal" | "sample";
  tasks: Task[];
  attempts: Attempt[];
  selection?: string;
  practice?: {
    ids: string[];
    index: number;
    revealed: boolean;
    outcomes?: Record<string, "accepted" | "revealed">;
    answers?: Record<string, string>;
  };
}
export const EMPTY: Workspace = {
  version: 1,
  username: "",
  gameLimit: DEFAULT_GAME_LIMIT,
  gameStyle: "all",
  tasks: [],
  attempts: [],
};
const DB = "second-move-v1";
function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("workspace");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(new Error("Browser storage is unavailable."));
  });
}
export async function load(): Promise<Workspace> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("workspace", "readonly");
    const read = tx.objectStore("workspace").get("current");
    let state: Workspace = EMPTY;
    read.onsuccess = () => {
      state = read.result?.version === 1 ? read.result : EMPTY;
    };
    tx.oncomplete = () => {
      db.close();
      resolve({
        ...state,
        gameLimit: normalizeGameLimit(state.gameLimit),
        gameStyle: normalizeStyle(state.gameStyle),
        tasks: recentItems(state.tasks, (t) => t.input, MAX_GAME_LIMIT).map(
          (t) => (t.status === "running" ? { ...t, status: "pending" } : t),
        ),
      });
    };
    tx.onerror = () => {
      db.close();
      reject(new Error("Could not read saved analysis."));
    };
  });
}
export async function save(value: Workspace) {
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("workspace", "readwrite");
    tx.objectStore("workspace").put(value, "current");
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(
        new Error(
          "Could not save analysis. Export a backup before closing this tab.",
        ),
      );
    };
  });
}
