import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { en } from "../shared/i18n/en";
import { App } from "./App";

test("shows the app name", () => {
  render(<App />);

  expect(
    screen.getByRole("heading", { level: 1, name: en.appName }),
  ).toBeInTheDocument();
});
