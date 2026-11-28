import { z } from "zod";
export const gameSchema = z
  .object({
    timeClass: z.string().max(30).optional(),
    timeControl: z.string().max(100).optional(),
    endedAt: z.number().finite().nonnegative().optional(),
    id: z.string().max(100),
    pgn: z.string().min(10).max(50000),
    player: z.enum(["w", "b"]),
    white: z.string().max(100),
    black: z.string().max(100),
    date: z.string().max(50),
    source: z.string().max(250),
  })
  .strict();
export const gradeSchema = z
  .object({
    initialFen: z.string().max(150),
    prefix: z.array(z.string().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/)).max(240),
    move: z.string().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/),
  })
  .strict();
