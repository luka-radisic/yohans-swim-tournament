"use client";

import React, { useEffect, useRef } from "react";
import { KitConfig, VenueConfig } from "@/game/types";
import { drawTessaPortraitCanvas, drawYohanPortraitCanvas } from "@/game/sprites";
import { drawVenueThumbnailCanvas } from "@/game/venues";

export function YohanPixelPortrait({
  kit,
  className = "w-16 h-16",
}: {
  kit: KitConfig;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      drawYohanPortraitCanvas(ref.current, kit);
    }
  }, [kit]);

  return (
    <canvas
      ref={ref}
      className={`pixelated rounded-md border-2 border-amber-300 shadow-md ${className}`}
    />
  );
}

export function TessaPixelPortrait({
  className = "w-16 h-16",
}: {
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      drawTessaPortraitCanvas(ref.current);
    }
  }, []);

  return (
    <canvas
      ref={ref}
      className={`pixelated rounded-md border-2 border-rose-300 shadow-md ${className}`}
    />
  );
}

export function VenuePixelThumbnail({
  venue,
  className = "w-full h-24",
}: {
  venue: VenueConfig;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      drawVenueThumbnailCanvas(ref.current, venue);
    }
  }, [venue]);

  return (
    <canvas
      ref={ref}
      className={`pixelated block rounded-sm border-2 border-slate-700 ${className}`}
    />
  );
}
