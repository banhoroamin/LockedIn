"use client";

// Envoi d'une photo de profil :
//  1. l'image choisie est redimensionnée en 256×256 (format WebP) DANS le navigateur ;
//  2. envoyée dans Supabase Storage, dossier avatars/<mon id>/ ;
//  3. son URL est enregistrée dans le profil via une Server Action.
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/profile/user-avatar";
import { createClient } from "@/lib/supabase/client";
import { setAvatarUrl } from "@/lib/actions/profile";
import { t } from "@/lib/i18n";

const SIZE = 256;

/** Recadre l'image au centre en carré et la convertit en WebP. */
async function resizeToSquare(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    SIZE,
    SIZE,
  );
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("conversion"))),
      "image/webp",
      0.85,
    ),
  );
}

export function AvatarUploader({
  userId,
  name,
  url,
  color,
}: {
  userId: string;
  name: string;
  url: string | null;
  color: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      toast.error(t("profile.avatarTooBig"));
      return;
    }
    setBusy(true);
    try {
      const blob = await resizeToSquare(file);
      const supabase = createClient();
      const path = `${userId}/${Date.now()}.webp`;
      const { error } = await supabase.storage
        .from("avatars")
        .upload(path, blob, { contentType: "image/webp" });
      if (error) throw error;
      const { data } = supabase.storage.from("avatars").getPublicUrl(path);
      const res = await setAvatarUrl(data.publicUrl);
      if (res.error) throw new Error(res.error);
      toast.success(t("common.saved"));
      router.refresh();
    } catch (err) {
      console.error(err);
      toast.error(t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    const res = await setAvatarUrl(null);
    setBusy(false);
    if (res.error) toast.error(t("common.error"));
    else router.refresh();
  }

  return (
    <div className="flex items-center gap-4">
      <UserAvatar name={name} url={url} color={color} className="size-16 text-lg" />
      <div className="flex flex-wrap gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={onFile}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          {busy ? <Loader2 className="animate-spin" /> : <Camera />}
          {t("profile.avatarUpload")}
        </Button>
        {url && (
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={remove}>
            <Trash2 /> {t("profile.avatarRemove")}
          </Button>
        )}
      </div>
    </div>
  );
}
