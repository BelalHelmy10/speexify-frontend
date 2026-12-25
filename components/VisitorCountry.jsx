"use client";

import { createContext, useContext } from "react";

const VisitorCountryContext = createContext(null);

/**
 * The visitor's country, read on the server from Vercel's header, so prices
 * are right in the very first render. Null when it is unknown (e.g. locally).
 */
export function VisitorCountryProvider({ country, children }) {
  return <VisitorCountryContext.Provider value={country}>{children}</VisitorCountryContext.Provider>;
}

export function useVisitorCountry() {
  return useContext(VisitorCountryContext);
}
