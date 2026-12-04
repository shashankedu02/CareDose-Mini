import { zodResolver } from "@hookform/resolvers/zod";
import { useController, useForm } from "react-hook-form";
import { Link } from "react-router";
import { en } from "../../../shared/i18n/en";
import { button, field, textLink } from "../../../shared/ui/classes";
import { UNITS, type RoundSlot } from "../prescription";
import { prescriptionSchema, type PrescriptionValues } from "../schemas";
import { slotName } from "../slot-names";

/** Nothing is filled in for the supervisor (D-048). */
export const emptyPrescription: PrescriptionValues = {
  medicineName: "",
  strengthText: "",
  quantity: "",
  unit: "",
  instructionNote: "",
  doctorName: "",
  prescribedOn: "",
  startDate: "",
  endDate: "",
  slotIds: [],
};

interface Props {
  initial: PrescriptionValues;
  /** The round times in use now. */
  slots: RoundSlot[];
  onReview: (values: PrescriptionValues) => void;
  cancelTo: string;
  /** The rules to check against; those of adding unless told otherwise. */
  schema?: typeof prescriptionSchema;
}

export function PrescriptionForm({
  initial,
  slots,
  onReview,
  cancelTo,
  schema = prescriptionSchema,
}: Props) {
  const words = en.prescriptions;
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<PrescriptionValues>({
    resolver: zodResolver(schema),
    defaultValues: initial,
  });
  const times = useController({ control, name: "slotIds" }).field;
  const timesError = errors.slotIds?.message;

  const labelled = (
    name: Exclude<keyof PrescriptionValues, "slotIds">,
    label: string,
    help?: string,
  ) => {
    const error = errors[name]?.message;
    const describedBy = [help && `${name}-help`, error && `${name}-error`]
      .filter(Boolean)
      .join(" ");
    return {
      label: (
        <>
          <label htmlFor={name} className="block font-semibold">
            {label}
          </label>
          {help && (
            <p id={`${name}-help`} className="text-sm">
              {help}
            </p>
          )}
        </>
      ),
      error: error && (
        <p id={`${name}-error`} className="font-semibold text-danger">
          {error}
        </p>
      ),
      props: {
        id: name,
        autoComplete: "off",
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy || undefined,
        ...register(name),
      },
    };
  };

  const input = (
    name: Exclude<keyof PrescriptionValues, "slotIds">,
    label: string,
    type: "text" | "date" = "text",
    inputMode?: "decimal",
  ) => {
    const part = labelled(name, label);
    return (
      <div>
        {part.label}
        <input
          type={type}
          inputMode={inputMode}
          className={field}
          {...part.props}
        />
        {part.error}
      </div>
    );
  };

  const unit = labelled("unit", words.unit);
  const note = labelled("instructionNote", words.note, words.noteHelp);

  return (
    <form
      noValidate
      onSubmit={(event) => void handleSubmit(onReview)(event)}
      className="mt-4 flex max-w-sm flex-col gap-4"
    >
      {input("medicineName", words.medicine)}
      {input("strengthText", words.strengthOptional)}
      {/* Text, not a number box: scrolling must never change a quantity. */}
      {input("quantity", words.quantity, "text", "decimal")}

      <div>
        {unit.label}
        <select className={field} {...unit.props}>
          <option value="">{words.chooseUnit}</option>
          {UNITS.map((value) => (
            <option key={value} value={value}>
              {words.units[value]}
            </option>
          ))}
        </select>
        {unit.error}
      </div>

      <div>
        {note.label}
        <textarea rows={3} className={`${field} py-2`} {...note.props} />
        {note.error}
      </div>

      {input("doctorName", words.doctor)}
      {input("prescribedOn", words.notedOn, "date")}
      {input("startDate", words.startDate, "date")}
      {input("endDate", words.endDateOptional, "date")}

      <fieldset
        aria-describedby={timesError ? "times-help times-error" : "times-help"}
      >
        <legend className="font-semibold">{words.times}</legend>
        <div id="times-help" className="text-sm">
          <p>{words.repeatsDaily}</p>
          <p>{words.pastTimes}</p>
        </div>
        {slots.map((slot, index) => (
          <label key={slot.id} className="flex min-h-12 items-center gap-3">
            <input
              type="checkbox"
              className="size-6 accent-accent"
              // So that a failed check can move to the first box.
              ref={index === 0 ? times.ref : undefined}
              checked={times.value.includes(slot.id)}
              onBlur={times.onBlur}
              onChange={(event) =>
                times.onChange(
                  event.target.checked
                    ? [...times.value, slot.id]
                    : times.value.filter((id) => id !== slot.id),
                )
              }
            />
            {slotName(slot)}
          </label>
        ))}
        {timesError && (
          <p id="times-error" className="font-semibold text-danger">
            {timesError}
          </p>
        )}
      </fieldset>

      <button type="submit" className={button}>
        {words.review}
      </button>
      <Link to={cancelTo} className={`${textLink} self-start`}>
        {words.cancel}
      </Link>
    </form>
  );
}
