import { en } from "../../shared/i18n/en";
import { formatSlotTime } from "../../shared/lib/time";
import type { RoundSlot } from "./prescription";

export const slotName = (slot: RoundSlot) =>
  `${slot.label}, ${formatSlotTime(slot.slot_time)}`;

/** The chosen round times, in the list's order, one per line. */
export function slotNames(ids: string[], slots: RoundSlot[]): string {
  const known = slots.filter((slot) => ids.includes(slot.id)).map(slotName);
  const unknown = ids.filter((id) => !slots.some((slot) => slot.id === id));
  return [...known, ...unknown.map(() => en.prescriptions.unknownTime)].join(
    "\n",
  );
}
