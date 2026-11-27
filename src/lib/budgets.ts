export interface Budget {
  nodes: number;
  maxMs: number;
}
// Fixed node budgets reduce dependence on machine speed. Time remains a hard safety cap.
export const BUDGETS = {
  screen: { nodes: 3000, maxMs: 100 },
  verify: { nodes: 15000, maxMs: 500 },
  confirm: { nodes: 30000, maxMs: 1000 },
} as const;
