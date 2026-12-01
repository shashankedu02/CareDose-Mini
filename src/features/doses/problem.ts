import { en } from "../../shared/i18n/en";
import { mapRpcError } from "../../shared/lib/map-rpc-error";
import type { Role } from "./dose";

const words = en.doses.sheet;

export interface Problem {
  text: string;
  /** The database wants a reason, so one must be asked for from now on. */
  needsReason: boolean;
}

/**
 * What to tell the person when `record_dose` failed. Each text says what
 * happened to the dose, because a tired person must know whether to try again.
 */
export function problemOf(error: unknown, role: Role): Problem {
  const code = (error as { message?: unknown } | null)?.message;
  const say = (text: string, needsReason = false): Problem => ({
    text,
    needsReason,
  });

  switch (code) {
    case "DOSE_ALREADY_RECORDED":
      return say(words.problem.alreadyRecorded);
    case "LATE_ENTRY_NOT_ALLOWED":
      return say(
        role === "supervisor"
          ? words.problem.lateSupervisor
          : words.problem.lateCaregiver,
      );
    case "DOSE_NOT_YET_DUE":
      return say(words.problem.notYetDue);
    case "REASON_REQUIRED":
      return say(words.problem.reasonNeeded, true);
    case "STALE_EVENT":
      return say(words.cancelled);
    case "RECORD_VOIDED":
      return say(words.voided);
    default: {
      // Known codes have their own text. Anything else, such as a lost
      // connection, leaves it unknown whether the dose was saved.
      const mapped = mapRpcError(error);
      return say(mapped === en.genericError ? words.problem.unsure : mapped);
    }
  }
}
