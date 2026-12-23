import type { Metadata } from "next";
import { Inbox } from "./Inbox";

export const metadata: Metadata = { title: "Term sheets", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function Page() {
  return <Inbox />;
}
