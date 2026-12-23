import type { Metadata } from "next";
import { HiPage } from "./HiPage";

// Handed out in person: works by link, stays out of search and the sitemap.
export const metadata: Metadata = {
  title: "Also say hi",
  description: "I'm raising one coffee.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <HiPage />;
}
