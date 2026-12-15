"use client";

// Cadran de réglage : on tourne la molette (ou on touche la graduation voulue, ou flèches du clavier).
import { useRef } from "react";
import { DIAL_MAX, DIAL_STEP, clampMinutes, dragMinutes, pointToMinutes } from "@/lib/domain/dial";
import { t } from "@/lib/i18n";
import { DialArcPath, DialBody, DialKnob } from "./dial";

const hm = (m: number) => `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}`;

export function DurationDial({ value, onChange }: { value: number; onChange: (minutes: number) => void }) {
  const dragging = useRef(false);

  function minutesAt(e: React.PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    return pointToMinutes(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const step = { ArrowUp: DIAL_STEP, ArrowRight: DIAL_STEP, ArrowDown: -DIAL_STEP, ArrowLeft: -DIAL_STEP, PageUp: 15, PageDown: -15 }[e.key];
    const next = e.key === "Home" ? 0 : e.key === "End" ? DIAL_MAX : step ? clampMinutes(value + step) : null;
    if (next === null) return;
    e.preventDefault(); // sinon la page défile
    onChange(next);
  }

  return (
    <div className="relative mx-auto w-fit">
      <DialBody
        ring={
          <>
            <DialArcPath length={(value / DIAL_MAX) * 100} color="var(--primary)" />
            <DialKnob degrees={(value / DIAL_MAX) * 360} color="var(--primary)" />
          </>
        }
      >
        <span className="font-serif text-[21cqw] leading-none font-light tracking-tight tabular-nums">
          {value === 0 ? <span className="text-[15cqw]">{t("timer.dialFree")}</span> : value < 60 ? value : <span className="text-[16cqw]">{hm(value)}</span>}
        </span>
        <span className="mt-1.5 text-[13px] text-muted-foreground">
          {value === 0 ? t("timer.dialFreeHint") : value < 60 ? t("timer.dialMinutes") : t("timer.dialTarget")}
        </span>
      </DialBody>
      {/* Zone tactile = l'anneau. Le centre (au-dessus) laisse défiler la page normalement. */}
      <div
        role="slider"
        tabIndex={0}
        aria-label={t("timer.target")}
        aria-valuemin={0}
        aria-valuemax={DIAL_MAX}
        aria-valuenow={value}
        aria-valuetext={value === 0 ? t("timer.dialFreeHint") : value < 60 ? `${value} min` : hm(value)}
        className="absolute inset-0 cursor-grab touch-none rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring active:cursor-grabbing"
        onKeyDown={onKeyDown}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragging.current = true;
          onChange(minutesAt(e));
        }}
        onPointerMove={(e) => dragging.current && onChange(dragMinutes(value, minutesAt(e)))}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      />
      <div className="absolute inset-[19%] rounded-full" aria-hidden />
    </div>
  );
}
