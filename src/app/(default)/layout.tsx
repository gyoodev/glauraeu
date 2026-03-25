
"use client";
import { type ReactNode } from 'react';


interface DefaultLayoutProps {
  children: ReactNode;
}

export default function DefaultLayout({ children }: DefaultLayoutProps) {
  // The useEffect logic for GSAP animations that was here has been removed
  // as it is no longer used and could slightly impact performance.
  return (
    <>
      {/* This layout primarily passes children through.
          It can be used to add wrappers or context specific to the (default) group 
          that should appear *inside* the main Header/Footer structure. 
          For now, it's just a pass-through.
      */}
      {children}
    </>
  );
}
