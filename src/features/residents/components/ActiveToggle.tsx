import { useEffect, useRef, useState } from "react";
import { en } from "../../../shared/i18n/en";
import { useOnlineStatus } from "../../../shared/lib/useOnlineStatus";
import { button, quietButton } from "../../../shared/ui/classes";
import { useSetResidentActive } from "../hooks/useSaveResident";
import type { Resident } from "../resident";
import { SaveFailure } from "./SaveFailure";

/** Deactivate or reactivate, always after a second, explicit tap (D-045). */
export function ActiveToggle({ resident }: { resident: Resident }) {
  const online = useOnlineStatus();
  const change = useSetResidentActive(resident.id);
  const [asking, setAsking] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef(false);

  // The pressed button disappears, so move focus to the one that replaces it.
  useEffect(() => {
    if (asking) cancel.current?.focus();
    else if (wasAsking.current) opener.current?.focus();
    wasAsking.current = asking;
  }, [asking]);

  const text = resident.active
    ? {
        start: en.residents.deactivate,
        question: en.residents.confirmDeactivate,
        yes: en.residents.yesDeactivate,
      }
    : {
        start: en.residents.reactivate,
        question: en.residents.confirmReactivate,
        yes: en.residents.yesReactivate,
      };

  if (!asking) {
    return (
      <button
        ref={opener}
        type="button"
        className={quietButton}
        onClick={() => {
          change.reset();
          setAsking(true);
        }}
      >
        {text.start}
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-labelledby="active-question"
      className="flex w-full flex-col gap-3 rounded-md border-2 border-ink p-3"
    >
      <p id="active-question" className="font-semibold">
        {text.question}
      </p>
      <SaveFailure error={change.error} />
      {!online && <p className="font-semibold">{en.residents.offlineSave}</p>}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={button}
          disabled={change.isPending || !online}
          onClick={() =>
            change.mutate(!resident.active, {
              onSuccess: () => setAsking(false),
            })
          }
        >
          {change.isPending ? en.residents.saving : text.yes}
        </button>
        <button
          ref={cancel}
          type="button"
          className={quietButton}
          disabled={change.isPending}
          onClick={() => setAsking(false)}
        >
          {en.residents.cancel}
        </button>
      </div>
    </div>
  );
}
