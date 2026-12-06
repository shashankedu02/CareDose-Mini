import { z } from "zod";
import { en } from "../../shared/i18n/en";

// Sign-in has no database rules of its own; Supabase Auth decides. These only
// stop an obviously incomplete form. No password rule: it is only compared.
export const signInSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, en.signIn.emailRequired)
    .pipe(z.email(en.signIn.emailInvalid)),
  password: z.string().min(1, en.signIn.passwordRequired),
});

export type SignInValues = z.infer<typeof signInSchema>;

// A new password. Supabase Auth has its own rules and has the last word.
export const passwordSchema = z
  .object({
    password: z.string().min(10, en.passwordChange.short),
    again: z.string(),
  })
  .refine((values) => values.password === values.again, {
    path: ["again"],
    message: en.passwordChange.different,
    when: () => true,
  });

export type PasswordValues = z.infer<typeof passwordSchema>;
