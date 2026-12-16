// Icône dessinée d'une activité. En base on garde l'emoji choisi (rien à migrer) :
// chaque emoji proposé correspond à une icône ; un emoji personnel sans équivalent reste affiché tel quel.
import { createElement } from "react";
import {
  BookOpen,
  Briefcase,
  CodeXml,
  Dumbbell,
  FlaskConical,
  Flower2,
  GraduationCap,
  Guitar,
  MessagesSquare,
  Palette,
  PenLine,
  Target,
  Timer,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const ACTIVITY_ICONS: { emoji: string; icon: LucideIcon; label: string }[] = [
  { emoji: "📚", icon: GraduationCap, label: "Études" },
  { emoji: "💼", icon: Briefcase, label: "Travail" },
  { emoji: "📖", icon: BookOpen, label: "Lecture" },
  { emoji: "🏋️", icon: Dumbbell, label: "Sport" },
  { emoji: "💻", icon: CodeXml, label: "Code" },
  { emoji: "🎨", icon: Palette, label: "Art" },
  { emoji: "🎸", icon: Guitar, label: "Musique" },
  { emoji: "🧘", icon: Flower2, label: "Bien-être" },
  { emoji: "✍️", icon: PenLine, label: "Écriture" },
  { emoji: "🧪", icon: FlaskConical, label: "Sciences" },
  { emoji: "🗣️", icon: MessagesSquare, label: "Langues" },
  { emoji: "🎯", icon: Target, label: "Objectif" },
];

// U+FE0F (« version en couleur ») est parfois présent, parfois non : on l'ignore pour comparer.
const bare = (e: string) => e.replace(/️/g, "");
const BY_EMOJI = new Map([...ACTIVITY_ICONS.map((a) => [bare(a.emoji), a.icon] as const), [bare("⏱️"), Timer] as const]);

export function ActivityIcon({ emoji, className }: { emoji: string; className?: string }) {
  const icon = BY_EMOJI.get(bare(emoji));
  if (!icon) return <span aria-hidden className="text-xl leading-none">{emoji}</span>;
  return createElement(icon, { "aria-hidden": true, strokeWidth: 1.75, className: cn("size-6", className) });
}

/** Jeton rond en relief : icône à la couleur de l'activité, ou plein quand elle est choisie. */
export function ActivityToken({
  emoji,
  color,
  selected = false,
  className,
}: {
  emoji: string;
  color: string;
  selected?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "raised flex size-13 shrink-0 items-center justify-center rounded-full transition-[transform,background-color,color] duration-200",
        selected ? "-translate-y-0.5 bg-(--activity) text-white" : "bg-raised text-(--activity-ink)",
        className,
      )}
      style={
        {
          "--activity": `color-mix(in srgb, ${color} 82%, #1b1a17)`,
          "--activity-ink": `color-mix(in srgb, ${color} 62%, var(--foreground))`,
        } as React.CSSProperties
      }
    >
      <ActivityIcon emoji={emoji} />
    </span>
  );
}

/** Petite icône au fil du texte, à la couleur de l'activité (taille = celle du texte). */
export function ActivityMark({ emoji, color, className }: { emoji: string; color?: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-flex shrink-0 align-[-0.2em] text-[1em] [&>span]:text-[1em]", className)}
      style={color ? { color: `color-mix(in srgb, ${color} 62%, var(--foreground))` } : undefined}
    >
      <ActivityIcon emoji={emoji} className="size-[1.2em]" />
    </span>
  );
}
