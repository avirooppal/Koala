"use client";

import { useEffect, useState } from "react";

export function KoalaCompanion() {
  const [pos, setPos] = useState({ x: 24, y: 24 });
  const [tilt, setTilt] = useState(0);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      // Smoothly follow mouse with a gentle offset so it never covers the cursor
      const targetX = Math.min(window.innerWidth - 88, Math.max(16, e.clientX + 28));
      const targetY = Math.min(window.innerHeight - 88, Math.max(16, e.clientY + 28));
      const dx = e.clientX - window.innerWidth / 2;
      setTilt(Math.max(-12, Math.min(12, dx / 45)));
      setPos({ x: targetX, y: targetY });
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    return () => window.removeEventListener("mousemove", onMove);
  }, []);

  const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

  return (
    <div
      className="pointer-events-none fixed z-50 hidden md:block transition-all duration-300 ease-out"
      style={{
        left: `${pos.x}px`,
        top: `${pos.y}px`,
        transform: `rotate(${tilt}deg)`,
      }}
      aria-hidden="true"
    >
      <img
        src={`${basePath}/koala.webp`}
        alt="Koala"
        className="h-14 w-14 border-2 border-black bg-[#fde047] object-cover shadow-[3px_3px_0px_#111111]"
      />
    </div>
  );
}
