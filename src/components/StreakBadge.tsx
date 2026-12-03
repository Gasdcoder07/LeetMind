import { useEffect, useRef, useState } from "react";
import { FlameIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Racha de días junto al título. Cuando sube, brilla en ámbar ~1 s y el número entra
 * desde abajo. `ready` evita animar el salto inicial mientras cargan los datos.
 */
export function StreakBadge({ streak, ready }: { streak: number; ready: boolean }) {
  const prev = useRef<number | null>(null);
  const [bump, setBump] = useState(false);

  useEffect(() => {
    if (!ready) {
      prev.current = null;
      return;
    }
    if (prev.current !== null && streak > prev.current) setBump(true);
    prev.current = streak;
  }, [streak, ready]);

  const label = `${streak} ${streak === 1 ? "día" : "días"} de racha`;

  return (
    <span
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex items-center gap-1 text-sm font-semibold tabular-nums",
        bump && "streak-glow",
      )}
      onAnimationEnd={(e) => {
        if (e.animationName === "streak-glow") setBump(false);
      }}
    >
      <FlameIcon className={cn("size-4", streak > 0 ? "text-amber-500" : "text-muted-foreground")} />
      <span className="inline-flex overflow-hidden">
        <span key={streak} className={bump ? "streak-num-in" : undefined}>
          {streak}
        </span>
      </span>
    </span>
  );
}
