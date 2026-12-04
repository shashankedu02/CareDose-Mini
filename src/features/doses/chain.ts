import { z } from "zod";
import { en } from "../../shared/i18n/en";
import { characters, databaseTrim } from "../../shared/lib/database-text";
import { storableQuantity, type BoardRow, type Outcome } from "./dose";
import { momentToMs } from "./sheet-schema";

// The records of one dose as they were entered, and the rules of the forms that
// add to them (FR-20, D-077). Nothing is changed or deleted: a correction or a
// removal is a new entry. The database decides; this only asks for what it will
// need.

/** A row of `v_dose_record_chain` (DATABASE_SCHEMA section 6). */
export interface ChainRow {
  record_id: string;
  dose_event_id: string;
  sequence_no: number;
  entry_type: "original" | "correction" | "void";
  outcome: Outcome | null;
  quantity_given: number | null;
  reason: string | null;
  reported_at: string | null;
  recorded_at: string;
  recorded_by_name: string | null;
  recorded_after_missed: boolean;
}

export const CHAIN_COLUMNS =
  "record_id, dose_event_id, sequence_no, entry_type, outcome, " +
  "quantity_given, reason, reported_at, recorded_at, recorded_by_name, " +
  "recorded_after_missed";

/** Whether a dose has more to show than the record that stands now. */
export const hasChain = (row: BoardRow) =>
  row.head_entry_type === "correction" ||
  row.head_entry_type === "void" ||
  row.has_voided_record;

/** One dose's entries, the first one first. */
export const chainOf = (rows: ChainRow[], doseEventId: string) =>
  rows
    .filter((row) => row.dose_event_id === doseEventId)
    .sort((a, b) => a.sequence_no - b.sequence_no);

const text = en.doses.correction.invalid;

export interface EntryContext {
  opensAtMs: number;
  /** The server's time as the phone estimates it. */
  nowMs: () => number;
}

/** A correction or a re-entry. Nothing is filled in for the supervisor. */
export const entrySchema = (context: EntryContext) =>
  z
    .object({
      outcome: z.string(),
      quantity: z.string(),
      happenedAt: z.string(),
      reason: z.string(),
    })
    .superRefine(
      (values, issues) => {
        const fail = (path: string, message: string) =>
          issues.addIssue({ code: "custom", path: [path], message });

        if (!["given", "skipped", "refused"].includes(values.outcome)) {
          fail("outcome", text.outcome);
        }
        if (values.outcome === "given" && !storableQuantity(values.quantity)) {
          fail("quantity", en.doses.sheet.invalid.quantity);
        }
        const at = momentToMs(values.happenedAt);
        if (at === null) {
          fail("happenedAt", en.doses.sheet.invalid.happenedMissing);
        } else if (at > context.nowMs()) {
          fail("happenedAt", en.doses.sheet.invalid.happenedFuture);
        } else if (at < context.opensAtMs) {
          fail("happenedAt", en.doses.sheet.invalid.happenedBefore);
        }
        const problem = reasonProblem(values.reason);
        if (problem) fail("reason", problem);
      },
      // Also when another field is wrong, so every problem shows at once.
      { when: () => true },
    );

export type EntryValues = z.infer<ReturnType<typeof entrySchema>>;

function reasonProblem(reason: string): string | null {
  const length = characters(databaseTrim(reason));
  if (length === 0) return en.doses.sheet.invalid.reasonMissing;
  return length < 3 || length > 500
    ? en.doses.sheet.invalid.reasonLength
    : null;
}

export const removalSchema = z
  .object({ reason: z.string() })
  .superRefine((values, issues) => {
    const problem = reasonProblem(values.reason);
    if (problem) {
      issues.addIssue({ code: "custom", path: ["reason"], message: problem });
    }
  });

export type RemovalValues = z.infer<typeof removalSchema>;

/**
 * What to say when a correction or a removal failed. Each text says what
 * happened, because a tired person must know whether to try again.
 */
export function correctionProblem(error: unknown): string {
  const code = (error as { message?: unknown } | null)?.message;
  const words = en.doses.correction.problem;
  switch (code) {
    case "STALE_RECORD":
      return words.stale;
    case "NOT_RECORDED":
      return words.notRecorded;
    case "FORBIDDEN":
      return words.forbidden;
    case "NOT_AUTHENTICATED":
      return en.errors.NOT_AUTHENTICATED;
    case "REASON_REQUIRED":
      return words.reason;
    case "VALIDATION_FAILED":
      return words.invalid;
    case "IDEMPOTENCY_CONFLICT":
      return en.errors.IDEMPOTENCY_CONFLICT;
    case "NOT_FOUND":
      return en.errors.NOT_FOUND;
    default:
      return words.unsure;
  }
}
