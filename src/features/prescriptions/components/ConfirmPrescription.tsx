import { useEffect, useId, useRef, useState } from "react";
import { en } from "../../../shared/i18n/en";
import { useOnlineStatus } from "../../../shared/lib/useOnlineStatus";
import { button, quietButton } from "../../../shared/ui/classes";
import { useConfirmPrescription } from "../hooks/useSavePrescription";
import type { Prescription } from "../prescription";
import { SaveFailure } from "./parts";

/** One prescription at a time, always after a second, explicit tap (D-065). */
export function ConfirmPrescription({
  prescription,
}: {
  prescription: Prescription;
}) {
  const online = useOnlineStatus();
  const confirm = useConfirmPrescription(prescription.id);
  const words = en.prescriptions;
  const questionId = useId();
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

  if (!asking) {
    return (
      <button
        ref={opener}
        type="button"
        className={`${button} mt-2`}
        aria-label={`${words.confirm}: ${prescription.medicine_name}`}
        onClick={() => {
          confirm.reset();
          setAsking(true);
        }}
      >
        {words.confirm}
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-labelledby={questionId}
      className="mt-2 flex flex-col gap-3 rounded-md border-2 border-ink p-3"
    >
      <p id={questionId} className="font-semibold">
        {words.confirmQuestion}
      </p>
      <SaveFailure error={confirm.error} />
      {!online && <p className="font-semibold">{words.offlineSave}</p>}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={button}
          disabled={confirm.isPending || !online}
          onClick={() => {
            if (navigator.onLine) confirm.mutate();
          }}
        >
          {confirm.isPending ? words.saving : words.yesConfirm}
        </button>
        <button
          ref={cancel}
          type="button"
          className={quietButton}
          disabled={confirm.isPending}
          onClick={() => setAsking(false)}
        >
          {words.cancel}
        </button>
      </div>
    </div>
  );
}
