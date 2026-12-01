import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./app/App";
import { Providers } from "./app/Providers";
import { createSupabaseFromEnv } from "./shared/supabase/client";
import "./app/index.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

const supabase = createSupabaseFromEnv();

createRoot(root).render(
  <StrictMode>
    <Providers supabase={supabase}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </Providers>
  </StrictMode>,
);
