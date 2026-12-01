import { createContext } from "react";
import {
  unavailableServerTime,
  type GetServerTime,
} from "../shared/lib/server-time";

export const ServerTimeContext = createContext<GetServerTime>(
  unavailableServerTime,
);
