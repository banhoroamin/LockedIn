// Types pratiques pour l'app, construits à partir des types GÉNÉRÉS par Supabase.
// ⚠️ Ne pas modifier src/types/supabase.ts à la main : il est régénéré par `npm run db:types`
// après chaque nouvelle migration.
import type { Database, Json } from "./supabase";

export type { Database, Json };

type PublicSchema = Database["public"];

export type ProfileVisibility = PublicSchema["Enums"]["profile_visibility"];
export type UserRole = PublicSchema["Enums"]["user_role"];
export type ActivityCategory = PublicSchema["Enums"]["activity_category"];

export type Profile = PublicSchema["Tables"]["profiles"]["Row"];
export type Activity = PublicSchema["Tables"]["activities"]["Row"];

export type SessionMode = PublicSchema["Enums"]["session_mode"];
export type SessionStatus = PublicSchema["Enums"]["session_status"];
export type SessionRow = PublicSchema["Tables"]["sessions"]["Row"];
export type SessionUpdate = PublicSchema["Tables"]["sessions"]["Update"];

export type FriendshipStatus = PublicSchema["Enums"]["friendship_status"];
export type FriendshipRow = PublicSchema["Tables"]["friendships"]["Row"];
export type ReactionRow = PublicSchema["Tables"]["reactions"]["Row"];
