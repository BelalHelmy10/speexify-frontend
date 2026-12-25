import { headers } from "next/headers";
import { pageMetadata } from "@/app/seo";
import { VisitorCountryProvider } from "@/components/VisitorCountry";

export const metadata = pageMetadata("programs", "en");

export default async function ProgramsLayout({ children }) {
  const country = (await headers()).get("x-vercel-ip-country");
  return <VisitorCountryProvider country={country}>{children}</VisitorCountryProvider>;
}
