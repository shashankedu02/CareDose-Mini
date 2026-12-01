import { z } from "zod";
import { en } from "../../shared/i18n/en";
import { characters, databaseTrim } from "../../shared/lib/database-text";

// Mirrors the database rules (API_DOCUMENTATION 3.1, D-039). The database is
// still the authority.

export const residentSchema = z.object({
  displayName: z.string().refine(
    (value) => {
      const length = characters(databaseTrim(value));
      return length >= 2 && length <= 100;
    },
    { message: en.residents.nameLength },
  ),
  // No length rule for either (D-039). The note is never trimmed or read.
  room: z.string(),
  allergyNote: z.string(),
});

export type ResidentValues = z.infer<typeof residentSchema>;
