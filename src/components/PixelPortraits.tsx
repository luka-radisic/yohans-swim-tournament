"use client";

import React from "react";
import { KitConfig, VenueConfig } from "@/game/types";

export function YohanPixelPortrait({
  kit,
  className = "w-16 h-16",
}: {
  kit: KitConfig;
  className?: string;
}) {
  return (
    <img
      src={kit.portraitSrc}
      alt={kit.name}
      draggable={false}
      className={`object-cover rounded-lg border-2 border-amber-300 shadow-lg select-none ${className}`}
    />
  );
}

export function TessaPixelPortrait({
  className = "w-16 h-16",
}: {
  className?: string;
}) {
  return (
    <img
      src="/art/hero-tessa.jpg"
      alt="Mom Tessa"
      draggable={false}
      className={`object-cover rounded-lg border-2 border-rose-300 shadow-lg select-none ${className}`}
    />
  );
}

export function VenuePixelThumbnail({
  venue,
  className = "w-full h-28",
}: {
  venue: VenueConfig;
  className?: string;
}) {
  return (
    <img
      src={venue.imageSrc}
      alt={venue.name}
      draggable={false}
      className={`object-cover block rounded-md border-2 border-slate-700 select-none ${className}`}
    />
  );
}
