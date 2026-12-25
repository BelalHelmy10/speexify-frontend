import { headers } from "next/headers";
import { pageMetadata } from "@/app/seo";
import { VisitorCountryProvider } from "@/components/VisitorCountry";

export const metadata = pageMetadata("programs", "ar");

export default async function ArabicProgramsLayout({ children }) {
  const country = (await headers()).get("x-vercel-ip-country");
  return <VisitorCountryProvider country={country}>{children}</VisitorCountryProvider>;
}
