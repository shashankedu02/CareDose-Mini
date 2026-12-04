import { z } from "zod";
import { en } from "../../shared/i18n/en";
import { characters, databaseTrim } from "../../shared/lib/database-text";
import { todayInIndia } from "../../shared/lib/time";
import { UNITS } from "./prescription";

// Mirrors the database rules (API_DOCUMENTATION 3.1, D-048, D-054, D-055). The
// database is still the authority. Nothing here judges a medicine or a dose: the
// quantity rule is about what can be stored without rounding.

const text = en.prescriptions.invalid;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const length = (value: string) => characters(databaseTrim(value));

const between = (min: number, max: number, message: string) =>
  z.string().refine((value) => length(value) >= min && length(value) <= max, {
    message,
  });

function storableQuantity(value: string) {
  const typed = databaseTrim(value);
  // At most two decimals as typed, so nothing is ever rounded.
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(typed)) return false;
  return Number(typed) > 0 && Number(typed) <= 999;
}

export const prescriptionSchema = z
  .object({
    medicineName: between(2, 100, text.medicine),
    strengthText: between(0, 100, text.strength),
    quantity: z.string().refine(storableQuantity, { message: text.quantity }),
    unit: z
      .string()
      .refine((value) => (UNITS as readonly string[]).includes(value), {
        message: text.unit,
      }),
    instructionNote: between(0, 500, text.noteLength),
    doctorName: between(2, 100, text.doctor),
    prescribedOn: z.string().regex(DATE, text.notedMissing),
    startDate: z.string().regex(DATE, text.startMissing),
    endDate: z.string(),
    slotIds: z.array(z.string()).min(1, text.times),
  })
  .superRefine(
    (values, context) => {
      const today = todayInIndia();
      const fail = (path: string, message: string) =>
        context.addIssue({ code: "custom", path: [path], message });

      if (values.unit === "other" && length(values.instructionNote) === 0) {
        fail("instructionNote", text.noteRequired);
      }
      if (DATE.test(values.prescribedOn) && values.prescribedOn > today) {
        fail("prescribedOn", text.notedFuture);
      }
      if (values.endDate) {
        if (values.endDate < values.startDate) {
          fail("endDate", text.endBeforeStart);
        } else if (values.endDate < today) {
          fail("endDate", text.endBeforeToday);
        }
      }
    },
    // Also when another field is wrong, so every problem shows at once.
    { when: () => true },
  );

/**
 * The same rules, with those of a replacement (D-019, D-049, D-054): the first
 * dose date is today or later, not after a stop that is already waiting on the
 * old prescription, and not while a still earlier one in the chain runs.
 */
export const replacementSchema = (
  oldStop: string | null,
  earlierStop: string | null,
) =>
  prescriptionSchema.superRefine(
    (values, context) => {
      if (!DATE.test(values.startDate)) return;
      const fail = (message: string) =>
        context.addIssue({ code: "custom", path: ["startDate"], message });

      if (values.startDate < todayInIndia()) {
        fail(text.replaceStartPast);
      } else if (oldStop && values.startDate > oldStop) {
        fail(text.replaceAfterStop);
      } else if (earlierStop && values.startDate < earlierStop) {
        fail(text.replaceEarlierRuns);
      }
    },
    { when: () => true },
  );

export type PrescriptionValues = z.infer<typeof prescriptionSchema>;

/** `currentStop` is the date of a stop that is already waiting, if any. */
export const stopSchema = (currentStop: string | null) =>
  z.object({
    effectiveOn: z
      .string()
      .regex(DATE, text.stopDateMissing)
      .refine((value) => !DATE.test(value) || value >= todayInIndia(), {
        message: text.stopDatePast,
      })
      .refine((value) => !currentStop || value < currentStop, {
        message: text.stopDateLater,
      }),
    reason: between(3, 500, text.reason),
  });

export type StopValues = z.infer<ReturnType<typeof stopSchema>>;
