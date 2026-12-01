// How the database reads a text field, so that form rules match it.

/** Only what the database trims: space, tab, carriage return, newline.
 * `String.trim` would also remove other characters. */
export const databaseTrim = (value: string) =>
  value.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "");

/** Postgres counts characters; `length` would count some characters twice. */
export const characters = (value: string) => [...value].length;
