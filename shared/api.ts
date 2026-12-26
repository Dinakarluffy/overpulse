import type { Bucket, Target } from "./cricket";
export type User = { id: string; name: string; role: "fan" | "admin" };
export type Pick = Target & {
  bucket: Bucket;
  points: number | null;
  runs?: number;
  voided?: boolean;
};
export type Rank = {
  id: string;
  name: string;
  points: number;
  correct: number;
  picks: number;
};
export type Message = {
  id: number;
  name: string;
  text: string;
  created: number;
};
export type Line = {
  ballSeq: number;
  commentary: string;
  source: "fresh" | "cached";
  provider?: "Granite" | "Gemini";
};
