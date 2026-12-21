"use client";

import { forwardRef, type ButtonHTMLAttributes, type PointerEvent } from "react";

type Variant = "decree" | "tile" | "seal" | "medallion" | "plain";

interface RoyalButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

/** Spawns a radial gold ripple at the pointer position. */
export function spawnRipple(e: PointerEvent<HTMLElement>) {
  const el = e.currentTarget;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const rect = el.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height) * 2;
  const span = document.createElement("span");
  span.className = "darbar-ripple";
  span.style.width = span.style.height = `${size}px`;
  span.style.left = `${e.clientX - rect.left - size / 2}px`;
  span.style.top = `${e.clientY - rect.top - size / 2}px`;
  el.appendChild(span);
  span.addEventListener("animationend", () => span.remove(), { once: true });
}

/** Button with the Darbar's tactile press and gold ripple. */
export const RoyalButton = forwardRef<HTMLButtonElement, RoyalButtonProps>(function RoyalButton(
  { variant = "decree", className = "", onPointerDown, type = "button", ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      className={`darbar-btn darbar-btn--${variant} ${className}`}
      onPointerDown={(e) => {
        if (!props.disabled) spawnRipple(e);
        onPointerDown?.(e);
      }}
      {...props}
    />
  );
});
