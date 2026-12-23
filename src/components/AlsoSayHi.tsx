"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Glasses } from "./Glasses";

/** The quiet door to /hi. Home page only. */
export function AlsoSayHi() {
  if (usePathname() !== "/") return null;
  return (
    <Link href="/hi" className="group mt-5 flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2 self-start">
      <Glasses hoverWink className="h-auto w-[76px] text-accent" />
      <span className="font-display text-[20px]">
        Just here for the glasses?{" "}
        <span className="underline decoration-accent decoration-2 underline-offset-4 group-hover:text-accent">Also say hi.</span>
      </span>
    </Link>
  );
}
