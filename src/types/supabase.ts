export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      activities: {
        Row: {
          archived_at: string | null
          category: Database["public"]["Enums"]["activity_category"]
          color: string
          created_at: string
          emoji: string
          id: string
          name: string
          sort_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          category?: Database["public"]["Enums"]["activity_category"]
          color?: string
          created_at?: string
          emoji?: string
          id?: string
          name: string
          sort_order?: number
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          category?: Database["public"]["Enums"]["activity_category"]
          color?: string
          created_at?: string
          emoji?: string
          id?: string
          name?: string
          sort_order?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activities_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      challenge_messages: {
        Row: {
          body: string
          challenge_id: string
          created_at: string
          deleted_at: string | null
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          challenge_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          user_id: string
        }
        Update: {
          body?: string
          challenge_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenge_messages_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenge_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      challenge_participants: {
        Row: {
          challenge_id: string
          created_at: string
          invited_by: string | null
          is_winner: boolean
          joined_at: string | null
          payout: number
          rank: number | null
          stake_paid: number
          status: Database["public"]["Enums"]["participant_status"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          challenge_id: string
          created_at?: string
          invited_by?: string | null
          is_winner?: boolean
          joined_at?: string | null
          payout?: number
          rank?: number | null
          stake_paid?: number
          status?: Database["public"]["Enums"]["participant_status"]
          user_id: string
        }
        Update: {
          challenge_id?: string
          created_at?: string
          invited_by?: string | null
          is_winner?: boolean
          joined_at?: string | null
          payout?: number
          rank?: number | null
          stake_paid?: number
          status?: Database["public"]["Enums"]["participant_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenge_participants_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenge_participants_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenge_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      challenge_sessions: {
        Row: {
          challenge_id: string
          created_at: string
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          challenge_id: string
          created_at?: string
          session_id: string
          user_id: string
        }
        Update: {
          challenge_id?: string
          created_at?: string
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenge_sessions_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenge_sessions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenge_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      challenges: {
        Row: {
          categories: Database["public"]["Enums"]["activity_category"][] | null
          created_at: string
          creator_id: string
          description: string
          ends_at: string
          id: string
          is_public: boolean
          join_code: string
          name: string
          resolved_at: string | null
          stake: number
          starts_at: string
          status: Database["public"]["Enums"]["challenge_status"]
          target_seconds: number
          timezone: string
          type: Database["public"]["Enums"]["challenge_type"]
        }
        ComputedFields: never
        Insert: {
          categories?: Database["public"]["Enums"]["activity_category"][] | null
          created_at?: string
          creator_id: string
          description?: string
          ends_at: string
          id?: string
          is_public?: boolean
          join_code?: string
          name: string
          resolved_at?: string | null
          stake?: number
          starts_at: string
          status?: Database["public"]["Enums"]["challenge_status"]
          target_seconds: number
          timezone: string
          type: Database["public"]["Enums"]["challenge_type"]
        }
        Update: {
          categories?: Database["public"]["Enums"]["activity_category"][] | null
          created_at?: string
          creator_id?: string
          description?: string
          ends_at?: string
          id?: string
          is_public?: boolean
          join_code?: string
          name?: string
          resolved_at?: string | null
          stake?: number
          starts_at?: string
          status?: Database["public"]["Enums"]["challenge_status"]
          target_seconds?: number
          timezone?: string
          type?: Database["public"]["Enums"]["challenge_type"]
        }
        Relationships: [
          {
            foreignKeyName: "challenges_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      coin_ledger: {
        Row: {
          amount: number
          badge_id: string | null
          challenge_id: string | null
          created_at: string
          id: string
          note: string
          reason: Database["public"]["Enums"]["coin_reason"]
          session_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          badge_id?: string | null
          challenge_id?: string | null
          created_at?: string
          id?: string
          note?: string
          reason: Database["public"]["Enums"]["coin_reason"]
          session_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          badge_id?: string | null
          challenge_id?: string | null
          created_at?: string
          id?: string
          note?: string
          reason?: Database["public"]["Enums"]["coin_reason"]
          session_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coin_ledger_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coin_ledger_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coin_ledger_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      friendships: {
        Row: {
          accepted_at: string | null
          addressee_id: string
          created_at: string
          id: string
          requester_id: string
          status: Database["public"]["Enums"]["friendship_status"]
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          addressee_id: string
          created_at?: string
          id?: string
          requester_id: string
          status?: Database["public"]["Enums"]["friendship_status"]
        }
        Update: {
          accepted_at?: string | null
          addressee_id?: string
          created_at?: string
          id?: string
          requester_id?: string
          status?: Database["public"]["Enums"]["friendship_status"]
        }
        Relationships: [
          {
            foreignKeyName: "friendships_addressee_id_fkey"
            columns: ["addressee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friendships_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_outbox: {
        Row: {
          attempts: number
          body: string
          created_at: string
          dedup_key: string | null
          id: string
          kind: Database["public"]["Enums"]["notification_kind"]
          send_at: string
          sent_at: string | null
          session_id: string | null
          title: string
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          body?: string
          created_at?: string
          dedup_key?: string | null
          id?: string
          kind: Database["public"]["Enums"]["notification_kind"]
          send_at?: string
          sent_at?: string | null
          session_id?: string | null
          title: string
          url?: string
          user_id: string
        }
        Update: {
          attempts?: number
          body?: string
          created_at?: string
          dedup_key?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["notification_kind"]
          send_at?: string
          sent_at?: string | null
          session_id?: string | null
          title?: string
          url?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_outbox_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_outbox_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_settings: {
        Row: {
          challenges: boolean
          friends: boolean
          leaderboard: boolean
          reminder: boolean
          reminder_time: string
          streak: boolean
          timer: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          challenges?: boolean
          friends?: boolean
          leaderboard?: boolean
          reminder?: boolean
          reminder_time?: string
          streak?: boolean
          timer?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          challenges?: boolean
          friends?: boolean
          leaderboard?: boolean
          reminder?: boolean
          reminder_time?: string
          streak?: boolean
          timer?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          accent: string
          avatar_color: string
          avatar_frame: string | null
          avatar_url: string | null
          bio: string
          created_at: string
          daily_goal_minutes: number
          display_name: string
          equipped: NonNullable<Json>
          handle: string
          id: string
          is_activated: boolean
          is_demo: boolean
          locale: string
          onboarded_at: string | null
          pomodoro_defaults: NonNullable<Json>
          recap_effect: string | null
          referred_by: string | null
          role: Database["public"]["Enums"]["user_role"]
          share_theme: string | null
          strict_mode_seconds: number | null
          timezone: string
          title: string | null
          updated_at: string
          visibility: Database["public"]["Enums"]["profile_visibility"]
        }
        ComputedFields: never
        Insert: {
          accent?: string
          avatar_color?: string
          avatar_frame?: string | null
          avatar_url?: string | null
          bio?: string
          created_at?: string
          daily_goal_minutes?: number
          display_name?: string
          equipped?: NonNullable<Json>
          handle: string
          id: string
          is_activated?: boolean
          is_demo?: boolean
          locale?: string
          onboarded_at?: string | null
          pomodoro_defaults?: NonNullable<Json>
          recap_effect?: string | null
          referred_by?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          share_theme?: string | null
          strict_mode_seconds?: number | null
          timezone?: string
          title?: string | null
          updated_at?: string
          visibility?: Database["public"]["Enums"]["profile_visibility"]
        }
        Update: {
          accent?: string
          avatar_color?: string
          avatar_frame?: string | null
          avatar_url?: string | null
          bio?: string
          created_at?: string
          daily_goal_minutes?: number
          display_name?: string
          equipped?: NonNullable<Json>
          handle?: string
          id?: string
          is_activated?: boolean
          is_demo?: boolean
          locale?: string
          onboarded_at?: string | null
          pomodoro_defaults?: NonNullable<Json>
          recap_effect?: string | null
          referred_by?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          share_theme?: string | null
          strict_mode_seconds?: number | null
          timezone?: string
          title?: string | null
          updated_at?: string
          visibility?: Database["public"]["Enums"]["profile_visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "profiles_referred_by_fkey"
            columns: ["referred_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          last_used_at: string | null
          p256dh: string
          user_agent: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          last_used_at?: string | null
          p256dh: string
          user_agent?: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          last_used_at?: string | null
          p256dh?: string
          user_agent?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reactions: {
        Row: {
          created_at: string
          emoji: string
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji: string
          session_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reactions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sessions: {
        Row: {
          activity_id: string
          away_seconds: number
          break_seconds: number
          coins_earned: number
          created_at: string
          ended_at: string | null
          focus_blocks_done: number
          focus_seconds: number
          id: string
          is_manual: boolean
          last_interaction_at: string
          mode: Database["public"]["Enums"]["session_mode"]
          note: string
          pauses: NonNullable<Json>
          phase_seq: number
          pomodoro_config: Json | null
          pomodoro_phase: string | null
          segments: NonNullable<Json>
          started_at: string
          status: Database["public"]["Enums"]["session_status"]
          streak_days: number
          tab_exits: number
          target_seconds: number | null
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          away_seconds?: number
          break_seconds?: number
          coins_earned?: number
          created_at?: string
          ended_at?: string | null
          focus_blocks_done?: number
          focus_seconds?: number
          id?: string
          is_manual?: boolean
          last_interaction_at?: string
          mode?: Database["public"]["Enums"]["session_mode"]
          note?: string
          pauses?: NonNullable<Json>
          phase_seq?: number
          pomodoro_config?: Json | null
          pomodoro_phase?: string | null
          segments?: NonNullable<Json>
          started_at?: string
          status?: Database["public"]["Enums"]["session_status"]
          streak_days?: number
          tab_exits?: number
          target_seconds?: number | null
          updated_at?: string
          user_id: string
          version?: number
        }
        Update: {
          activity_id?: string
          away_seconds?: number
          break_seconds?: number
          coins_earned?: number
          created_at?: string
          ended_at?: string | null
          focus_blocks_done?: number
          focus_seconds?: number
          id?: string
          is_manual?: boolean
          last_interaction_at?: string
          mode?: Database["public"]["Enums"]["session_mode"]
          note?: string
          pauses?: NonNullable<Json>
          phase_seq?: number
          pomodoro_config?: Json | null
          pomodoro_phase?: string | null
          segments?: NonNullable<Json>
          started_at?: string
          status?: Database["public"]["Enums"]["session_status"]
          streak_days?: number
          tab_exits?: number
          target_seconds?: number | null
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "sessions_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_badges: {
        Row: {
          awarded_at: string
          badge_id: string
          session_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          awarded_at?: string
          badge_id: string
          session_id?: string | null
          user_id: string
        }
        Update: {
          awarded_at?: string
          badge_id?: string
          session_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_badges_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_badges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_items: {
        Row: {
          acquired_at: string
          id: string
          item_id: string
          price: number
          used_on: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acquired_at?: string
          id?: string
          item_id: string
          price: number
          used_on?: string | null
          user_id: string
        }
        Update: {
          acquired_at?: string
          id?: string
          item_id?: string
          price?: number
          used_on?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_daily_stats: {
        Args: { p_days: number; p_timezone: string }
        Returns: {
          active_users: number
          coins_earned: number
          coins_spent: number
          day: string
          focus_seconds: number
          new_users: number
          notif_failed: number
          notif_sent: number
          sessions: number
        }[]
      }
      admin_overview: {
        Args: Record<PropertyKey, never>
        Returns: {
          active_30d: number
          active_7d: number
          coins_spent_shop: number
          coins_total: number
          focus_7d: number
          jokers_stock: number
          jokers_used: number
          members: number
        }[]
      }
      admin_user_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          devices: number
          focus_seconds: number
          last_session: string
          sessions: number
          user_id: string
        }[]
      }
      are_friends: { Args: { a: string; b: string }; Returns: boolean }
      badge_stats: {
        Args: { p_user: string }
        Returns: {
          early_sessions: number
          late_sessions: number
          max_clean_seconds: number
          max_session_seconds: number
          pomodoro_sessions: number
          timed_sessions: number
          total_timed_seconds: number
        }[]
      }
      can_view_challenge: { Args: { p_challenge: string }; Returns: boolean }
      can_view_session: { Args: { sid: string }; Returns: boolean }
      can_view_user: { Args: { target: string }; Returns: boolean }
      challenge_join: {
        Args: { p_challenge: string; p_invited_by?: string; p_user: string }
        Returns: string
      }
      challenge_leave: {
        Args: { p_challenge: string; p_user: string }
        Returns: string
      }
      challenge_settle: {
        Args: {
          p_challenge: string
          p_results: Json
          p_status: Database["public"]["Enums"]["challenge_status"]
        }
        Returns: boolean
      }
      coin_balance: { Args: { p_user: string }; Returns: number }
      focus_days: {
        Args: { p_from: string; p_user: string }
        Returns: {
          day: string
          focus_seconds: number
        }[]
      }
      is_activated_user: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_challenge_member: { Args: { p_challenge: string }; Returns: boolean }
      leaderboard: {
        Args: { p_from: string; p_scope: string; p_to: string }
        Returns: {
          avatar_color: string
          avatar_frame: string
          avatar_url: string
          display_name: string
          focus_seconds: number
          handle: string
          sessions: number
          title: string
          user_id: string
        }[]
      }
      purge_notification_outbox: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      shop_buy: {
        Args: {
          p_item: string
          p_max_owned: number
          p_price: number
          p_user: string
        }
        Returns: string
      }
    }
    Enums: {
      activity_category:
        | "study"
        | "work"
        | "reading"
        | "sport"
        | "code"
        | "creative"
        | "other"
      challenge_status: "active" | "finished" | "cancelled"
      challenge_type: "solo_goal" | "race" | "team_goal" | "streak"
      coin_reason:
        | "session"
        | "badge"
        | "challenge_stake"
        | "challenge_win"
        | "adjustment"
        | "challenge_refund"
        | "shop"
      friendship_status: "pending" | "accepted"
      notification_kind:
        | "timer"
        | "still_there"
        | "reminder"
        | "streak"
        | "friend_request"
        | "friend_accepted"
        | "encourage"
        | "overtaken"
        | "challenge_invite"
        | "challenge_ending"
        | "challenge_result"
        | "test"
      participant_status: "invited" | "joined" | "declined"
      profile_visibility: "friends" | "public"
      session_mode: "stopwatch" | "pomodoro"
      session_status: "running" | "paused" | "finished"
      user_role: "user" | "admin"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      activity_category: [
        "study",
        "work",
        "reading",
        "sport",
        "code",
        "creative",
        "other",
      ],
      challenge_status: ["active", "finished", "cancelled"],
      challenge_type: ["solo_goal", "race", "team_goal", "streak"],
      coin_reason: [
        "session",
        "badge",
        "challenge_stake",
        "challenge_win",
        "adjustment",
        "challenge_refund",
        "shop",
      ],
      friendship_status: ["pending", "accepted"],
      notification_kind: [
        "timer",
        "still_there",
        "reminder",
        "streak",
        "friend_request",
        "friend_accepted",
        "encourage",
        "overtaken",
        "challenge_invite",
        "challenge_ending",
        "challenge_result",
        "test",
      ],
      participant_status: ["invited", "joined", "declined"],
      profile_visibility: ["friends", "public"],
      session_mode: ["stopwatch", "pomodoro"],
      session_status: ["running", "paused", "finished"],
      user_role: ["user", "admin"],
    },
  },
} as const
