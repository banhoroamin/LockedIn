// Avatar : la photo si elle existe, sinon les initiales sur un fond coloré.
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { initials } from "@/lib/domain/profile";
import { cn } from "@/lib/utils";

type Props = {
  name: string;
  url?: string | null;
  color?: string;
  className?: string;
};

export function UserAvatar({ name, url, color = "#7c3aed", className }: Props) {
  return (
    <Avatar className={cn("size-10", className)}>
      {url && <AvatarImage src={url} alt={name} className="object-cover" />}
      <AvatarFallback
        className="font-semibold text-white"
        style={{ backgroundColor: color }}
      >
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}
