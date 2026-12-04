import { z } from "zod";
import { en } from "../../shared/i18n/en";
import { characters, databaseTrim } from "../../shared/lib/database-text";

// Mirrors the database rules for round times and settings (DATABASE_SCHEMA 3.1
// and 3.2, D-080). The database is still the authority.

const text = en.admin.invalid;

const name = (message: string) =>
  z.string().refine((value) => {
    const length = characters(databaseTrim(value));
    return length >= 1 && length <= 200;
  }, message);

/** A whole number between two limits, as typed. */
const whole = (min: number, max: number) =>
  z.string().refine(
    (value) => {
      const typed = databaseTrim(value);
      return /^\d{1,4}$/.test(typed) && +typed >= min && +typed <= max;
    },
    text.whole.replace("<min>", String(min)).replace("<max>", String(max)),
  );

export const roundTimeSchema = z.object({
  label: name(text.label),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, text.time),
  order: whole(0, 9999),
  active: z.boolean(),
});

export type RoundTimeValues = z.infer<typeof roundTimeSchema>;

export const settingsSchema = z
  .object({
    homeName: name(text.homeName),
    isDemo: z.boolean(),
    early: whole(1, 1440),
    notify: whole(1, 1440),
    overdue: whole(1, 1440),
    missed: whole(1, 1440),
    lateLimit: whole(1, 72),
    horizon: whole(24, 96),
  })
  .superRefine(
    (values, issues) => {
      if (Number(values.missed) <= Number(values.overdue)) {
        issues.addIssue({
          code: "custom",
          path: ["missed"],
          message: text.missedAfterOverdue,
        });
      }
    },
    { when: () => true },
  );

export type SettingsValues = z.infer<typeof settingsSchema>;

export const staffSchema = z.object({
  fullName: z.string().refine((value) => {
    const length = characters(databaseTrim(value));
    return length >= 2 && length <= 100;
  }, en.admin.invalid.fullName),
  email: z.string().trim().pipe(z.email(en.admin.invalid.email)),
  role: z
    .string()
    .refine(
      (value) => ["caregiver", "supervisor", "admin"].includes(value),
      en.admin.invalid.role,
    ),
});

export type StaffValues = z.infer<typeof staffSchema>;
