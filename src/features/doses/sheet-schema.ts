import { z } from "zod";
import { en } from "../../shared/i18n/en";
import { characters, databaseTrim } from "../../shared/lib/database-text";
import {
  reasonWhy,
  storableQuantity,
  type Outcome,
  type WhyReason,
} from "./dose";

// Mirrors the database rules for `record_dose` (API_DOCUMENTATION 3.1, FR-15,
// FR-17, FR-19). The database is still the authority.

const text = en.doses.sheet.invalid;
const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export interface SheetContext {
  outcome: Outcome;
  planned: number;
  /** Given, with the quantity box shown. */
  asksQuantity: boolean;
  lateEntry: boolean;
  forced: boolean;
  opensAtMs: number;
  /** The server's time as the phone estimates it. */
  nowMs: () => number;
}

export const sheetSchema = (context: SheetContext) =>
  z
    .object({
      quantity: z.string(),
      reason: z.string(),
      happenedAt: z.string(),
    })
    .superRefine(
      (values, issues) => {
        const fail = (path: string, message: string) =>
          issues.addIssue({ code: "custom", path: [path], message });

        if (context.asksQuantity && !storableQuantity(values.quantity)) {
          fail("quantity", text.quantity);
        }

        const quantity = context.asksQuantity
          ? values.quantity
          : String(context.planned);
        const why = reasonWhy({
          outcome: context.outcome,
          planned: context.planned,
          quantity,
          lateEntry: context.lateEntry,
          forced: context.forced,
        });
        const length = characters(databaseTrim(values.reason));
        if (why && length === 0) fail("reason", text.reasonMissing);
        else if (length > 0 && (length < 3 || length > 500)) {
          fail("reason", text.reasonLength);
        }

        if (context.lateEntry) {
          const at = momentToMs(values.happenedAt);
          if (at === null) fail("happenedAt", text.happenedMissing);
          else if (at > context.nowMs())
            fail("happenedAt", text.happenedFuture);
          else if (at < context.opensAtMs) {
            fail("happenedAt", text.happenedBefore);
          }
        }
      },
      // Also when another field is wrong, so every problem shows at once.
      { when: () => true },
    );

export type SheetValues = z.infer<ReturnType<typeof sheetSchema>>;

/** The "why" for the reason box, for the label under it. */
export const whyOf = (
  context: SheetContext,
  quantity: string,
): WhyReason | null =>
  reasonWhy({
    outcome: context.outcome,
    planned: context.planned,
    quantity: context.asksQuantity ? quantity : String(context.planned),
    lateEntry: context.lateEntry,
    forced: context.forced,
  });

/** "2026-12-02T08:15" typed by a person, meant in India, as milliseconds. */
export function momentToMs(value: string): number | null {
  if (!MOMENT.test(value)) return null;
  const ms = Date.parse(`${value}:00+05:30`);
  return Number.isFinite(ms) ? ms : null;
}
