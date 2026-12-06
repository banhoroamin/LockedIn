// Avatar : la photo si elle existe, sinon les initiales (Fraunces italique) sur le fond « accent doux »
// du design Papier. `color` est gardé pour compatibilité mais n'est plus utilisé.
// `frame` : cadre acheté en boutique (anneau dessiné autour, avec un fin liseré couleur du fond).
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { initials } from "@/lib/domain/profile";
import { frameRing } from "@/lib/domain/shop";
import { cn } from "@/lib/utils";

type Props = {
  name: string;
  url?: string | null;
  color?: string;
  frame?: string | null;
  className?: string;
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function UserAvatar({ name, url, color, frame, className }: Props) {
  const avatar = (
    <Avatar className={cn("size-10", className)}>
      {url && <AvatarImage src={url} alt={name} className="object-cover" />}
      <AvatarFallback className="bg-soft font-serif text-soft-foreground italic">
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
  const ring = frameRing(frame);
  if (!ring) return avatar;
  return (
    <span className="inline-flex shrink-0 rounded-full p-[2.5px]" style={{ background: ring }} data-frame={frame}>
      <span className="inline-flex rounded-full bg-background p-[1.5px]">{avatar}</span>
    </span>
  );
}
