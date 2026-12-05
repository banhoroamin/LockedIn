// Avatar : la photo si elle existe, sinon les initiales (Fraunces italique) sur le fond « accent doux »
// du design Papier. `color` est gardé pour compatibilité mais n'est plus utilisé.
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { initials } from "@/lib/domain/profile";
import { cn } from "@/lib/utils";

type Props = {
  name: string;
  url?: string | null;
  color?: string;
  className?: string;
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function UserAvatar({ name, url, color, className }: Props) {
  return (
    <Avatar className={cn("size-10", className)}>
      {url && <AvatarImage src={url} alt={name} className="object-cover" />}
      <AvatarFallback className="bg-soft font-serif text-soft-foreground italic">
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}
