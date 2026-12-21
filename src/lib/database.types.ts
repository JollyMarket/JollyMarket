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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      accounts: {
        Row: {
          balance: number
          created_at: string
          id: string
          jolly_id: string
          kind: Database["public"]["Enums"]["account_kind"]
          owner_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          balance?: number
          created_at?: string
          id?: string
          jolly_id: string
          kind: Database["public"]["Enums"]["account_kind"]
          owner_user_id?: string | null
        }
        Update: {
          balance?: number
          created_at?: string
          id?: string
          jolly_id?: string
          kind?: Database["public"]["Enums"]["account_kind"]
          owner_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "accounts_jolly_id_fkey"
            columns: ["jolly_id"]
            isOneToOne: false
            referencedRelation: "jollies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_keys: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          jolly_id: string
          key_hash: string
          key_prefix: string
          last_used_at: string | null
          name: string
          revoked_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          jolly_id: string
          key_hash: string
          key_prefix: string
          last_used_at?: string | null
          name: string
          revoked_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          jolly_id?: string
          key_hash?: string
          key_prefix?: string
          last_used_at?: string | null
          name?: string
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_keys_jolly_id_user_id_fkey"
            columns: ["jolly_id", "user_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["jolly_id", "user_id"]
          },
        ]
      }
      analytics_events: {
        Row: {
          anon_id: string | null
          created_at: string
          id: number
          name: string
          path: string | null
          props: NonNullable<Json>
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          anon_id?: string | null
          created_at?: string
          id?: never
          name: string
          path?: string | null
          props?: NonNullable<Json>
          user_id?: string | null
        }
        Update: {
          anon_id?: string | null
          created_at?: string
          id?: never
          name?: string
          path?: string | null
          props?: NonNullable<Json>
          user_id?: string | null
        }
        Relationships: []
      }
      invites: {
        Row: {
          code: string
          created_at: string
          created_by: string
          expires_at: string | null
          id: string
          jolly_id: string
          max_uses: number | null
          revoked_at: string | null
          use_count: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by: string
          expires_at?: string | null
          id?: string
          jolly_id: string
          max_uses?: number | null
          revoked_at?: string | null
          use_count?: number
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          jolly_id?: string
          max_uses?: number | null
          revoked_at?: string | null
          use_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invites_jolly_id_fkey"
            columns: ["jolly_id"]
            isOneToOne: false
            referencedRelation: "jollies"
            referencedColumns: ["id"]
          },
        ]
      }
      jollies: {
        Row: {
          created_at: string
          creator_id: string
          default_b: number
          description: string | null
          id: string
          member_cap: number
          name: string
          starting_balance: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creator_id: string
          default_b?: number
          description?: string | null
          id?: string
          member_cap?: number
          name: string
          starting_balance?: number
        }
        Update: {
          created_at?: string
          creator_id?: string
          default_b?: number
          description?: string | null
          id?: string
          member_cap?: number
          name?: string
          starting_balance?: number
        }
        Relationships: [
          {
            foreignKeyName: "jollies_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_entries: {
        Row: {
          account_id: string
          amount: number
          created_at: string
          id: number
          jolly_id: string
          ref_id: string | null
          txn_id: string
          type: Database["public"]["Enums"]["ledger_type"]
        }
        ComputedFields: never
        Insert: {
          account_id: string
          amount: number
          created_at?: string
          id?: never
          jolly_id: string
          ref_id?: string | null
          txn_id: string
          type: Database["public"]["Enums"]["ledger_type"]
        }
        Update: {
          account_id?: string
          amount?: number
          created_at?: string
          id?: never
          jolly_id?: string
          ref_id?: string | null
          txn_id?: string
          type?: Database["public"]["Enums"]["ledger_type"]
        }
        Relationships: [
          {
            foreignKeyName: "ledger_entries_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_entries_jolly_id_fkey"
            columns: ["jolly_id"]
            isOneToOne: false
            referencedRelation: "jollies"
            referencedColumns: ["id"]
          },
        ]
      }
      market_maker_grants: {
        Row: {
          can_resolve: boolean
          created_at: string
          expires_at: string | null
          granted_by: string
          id: string
          jolly_id: string
          revoked_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          can_resolve?: boolean
          created_at?: string
          expires_at?: string | null
          granted_by: string
          id?: string
          jolly_id: string
          revoked_at?: string | null
          user_id: string
        }
        Update: {
          can_resolve?: boolean
          created_at?: string
          expires_at?: string | null
          granted_by?: string
          id?: string
          jolly_id?: string
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "market_maker_grants_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_maker_grants_jolly_id_user_id_fkey"
            columns: ["jolly_id", "user_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["jolly_id", "user_id"]
          },
        ]
      }
      markets: {
        Row: {
          account_id: string
          b: number
          cancel_reason: string | null
          cancelled_at: string | null
          close_time: string | null
          created_at: string
          creator_id: string
          description: string
          id: string
          jolly_id: string
          resolved_at: string | null
          status: Database["public"]["Enums"]["market_status"]
          title: string
          version: number
        }
        ComputedFields: never
        Insert: {
          account_id: string
          b: number
          cancel_reason?: string | null
          cancelled_at?: string | null
          close_time?: string | null
          created_at?: string
          creator_id: string
          description?: string
          id?: string
          jolly_id: string
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["market_status"]
          title: string
          version?: number
        }
        Update: {
          account_id?: string
          b?: number
          cancel_reason?: string | null
          cancelled_at?: string | null
          close_time?: string | null
          created_at?: string
          creator_id?: string
          description?: string
          id?: string
          jolly_id?: string
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["market_status"]
          title?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "markets_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "markets_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "markets_jolly_id_fkey"
            columns: ["jolly_id"]
            isOneToOne: false
            referencedRelation: "jollies"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          account_id: string
          invite_id: string | null
          joined_at: string
          jolly_id: string
          role: Database["public"]["Enums"]["member_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          invite_id?: string | null
          joined_at?: string
          jolly_id: string
          role?: Database["public"]["Enums"]["member_role"]
          user_id: string
        }
        Update: {
          account_id?: string
          invite_id?: string | null
          joined_at?: string
          jolly_id?: string
          role?: Database["public"]["Enums"]["member_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_invite_fk"
            columns: ["invite_id"]
            isOneToOne: false
            referencedRelation: "invites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_jolly_id_fkey"
            columns: ["jolly_id"]
            isOneToOne: false
            referencedRelation: "jollies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      outcomes: {
        Row: {
          id: string
          initial_q: number
          jolly_id: string
          label: string
          market_id: string
          position: number
          q: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          initial_q?: number
          jolly_id: string
          label: string
          market_id: string
          position: number
          q?: number
        }
        Update: {
          id?: string
          initial_q?: number
          jolly_id?: string
          label?: string
          market_id?: string
          position?: number
          q?: number
        }
        Relationships: [
          {
            foreignKeyName: "outcomes_jolly_id_fkey"
            columns: ["jolly_id"]
            isOneToOne: false
            referencedRelation: "jollies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outcomes_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
        ]
      }
      positions: {
        Row: {
          avg_cost: number
          jolly_id: string
          market_id: string
          outcome_id: string
          shares: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avg_cost?: number
          jolly_id: string
          market_id: string
          outcome_id: string
          shares?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          avg_cost?: number
          jolly_id?: string
          market_id?: string
          outcome_id?: string
          shares?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "positions_jolly_id_fkey"
            columns: ["jolly_id"]
            isOneToOne: false
            referencedRelation: "jollies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "positions_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "positions_outcome_id_fkey"
            columns: ["outcome_id"]
            isOneToOne: false
            referencedRelation: "outcomes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "positions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          id: string
          username: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name: string
          id: string
          username: string
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
          username?: string
        }
        Relationships: []
      }
      resolution_evidence: {
        Row: {
          agent_key_id: string | null
          content_type: string
          created_at: string
          file_name: string
          id: string
          jolly_id: string
          market_id: string
          sha256: string
          size_bytes: number
          source_url: string | null
          storage_path: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          agent_key_id?: string | null
          content_type: string
          created_at?: string
          file_name: string
          id?: string
          jolly_id: string
          market_id: string
          sha256: string
          size_bytes: number
          source_url?: string | null
          storage_path: string
          uploaded_by: string
        }
        Update: {
          agent_key_id?: string | null
          content_type?: string
          created_at?: string
          file_name?: string
          id?: string
          jolly_id?: string
          market_id?: string
          sha256?: string
          size_bytes?: number
          source_url?: string | null
          storage_path?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "resolution_evidence_agent_key_id_fkey"
            columns: ["agent_key_id"]
            isOneToOne: false
            referencedRelation: "agent_keys"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resolution_evidence_jolly_id_fkey"
            columns: ["jolly_id"]
            isOneToOne: false
            referencedRelation: "jollies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resolution_evidence_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resolution_evidence_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      resolutions: {
        Row: {
          agent_key_id: string | null
          jolly_id: string
          market_id: string
          resolved_at: string
          resolved_by: string
          winning_outcome_id: string
          writeup_md: string
        }
        ComputedFields: never
        Insert: {
          agent_key_id?: string | null
          jolly_id: string
          market_id: string
          resolved_at?: string
          resolved_by: string
          winning_outcome_id: string
          writeup_md?: string
        }
        Update: {
          agent_key_id?: string | null
          jolly_id?: string
          market_id?: string
          resolved_at?: string
          resolved_by?: string
          winning_outcome_id?: string
          writeup_md?: string
        }
        Relationships: [
          {
            foreignKeyName: "resolutions_agent_key_id_fkey"
            columns: ["agent_key_id"]
            isOneToOne: false
            referencedRelation: "agent_keys"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resolutions_jolly_id_fkey"
            columns: ["jolly_id"]
            isOneToOne: false
            referencedRelation: "jollies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resolutions_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: true
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resolutions_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resolutions_winning_outcome_id_fkey"
            columns: ["winning_outcome_id"]
            isOneToOne: false
            referencedRelation: "outcomes"
            referencedColumns: ["id"]
          },
        ]
      }
      trades: {
        Row: {
          cost: number
          counterparty_account_id: string
          created_at: string
          id: string
          jolly_id: string
          market_id: string
          outcome_id: string
          price: number
          qty: number
          side: Database["public"]["Enums"]["trade_side"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cost: number
          counterparty_account_id: string
          created_at?: string
          id?: string
          jolly_id: string
          market_id: string
          outcome_id: string
          price: number
          qty: number
          side: Database["public"]["Enums"]["trade_side"]
          user_id: string
        }
        Update: {
          cost?: number
          counterparty_account_id?: string
          created_at?: string
          id?: string
          jolly_id?: string
          market_id?: string
          outcome_id?: string
          price?: number
          qty?: number
          side?: Database["public"]["Enums"]["trade_side"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trades_counterparty_account_id_fkey"
            columns: ["counterparty_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trades_jolly_id_fkey"
            columns: ["jolly_id"]
            isOneToOne: false
            referencedRelation: "jollies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trades_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trades_outcome_id_fkey"
            columns: ["outcome_id"]
            isOneToOne: false
            referencedRelation: "outcomes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trades_user_id_fkey"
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
      _add_member: {
        Args: {
          p_invite: string
          p_jolly: string
          p_role: Database["public"]["Enums"]["member_role"]
          p_user: string
        }
        Returns: undefined
      }
      _agent_actor: {
        Args: { p_key_hash: string }
        Returns: {
          created_at: string
          expires_at: string
          id: string
          jolly_id: string
          key_hash: string
          key_prefix: string
          last_used_at: string | null
          name: string
          revoked_at: string | null
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "agent_keys"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      _agent_market_json: { Args: { p_market: string }; Returns: Json }
      _can_resolve_market_as: {
        Args: { p_market: string; p_user: string }
        Returns: boolean
      }
      _can_resolve_own_in_jolly: {
        Args: { p_jolly: string; p_user: string }
        Returns: boolean
      }
      _random_code: { Args: Record<PropertyKey, never>; Returns: string }
      _record_evidence: {
        Args: {
          p_actor: string
          p_agent_key: string
          p_content_type: string
          p_file_name: string
          p_market: string
          p_sha256: string
          p_size_bytes: number
          p_source_url: string
          p_storage_path: string
        }
        Returns: string
      }
      _require_uid: { Args: Record<PropertyKey, never>; Returns: string }
      _resolve_market: {
        Args: {
          p_actor: string
          p_agent_key: string
          p_market: string
          p_winning_outcome: string
          p_writeup_md: string
        }
        Returns: undefined
      }
      _sweep_market: { Args: { p_market: string }; Returns: undefined }
      _transfer: {
        Args: {
          p_amount: number
          p_from: string
          p_jolly: string
          p_ref: string
          p_to: string
          p_type: Database["public"]["Enums"]["ledger_type"]
        }
        Returns: undefined
      }
      accept_invite: { Args: { p_code: string }; Returns: string }
      add_resolution_evidence: {
        Args: {
          p_content_type: string
          p_file_name: string
          p_market: string
          p_sha256: string
          p_size_bytes: number
          p_storage_path: string
        }
        Returns: string
      }
      agent_add_evidence: {
        Args: {
          p_content_type: string
          p_file_name: string
          p_key_hash: string
          p_market: string
          p_sha256: string
          p_size_bytes: number
          p_source_url: string
          p_storage_path: string
        }
        Returns: string
      }
      agent_get_market: {
        Args: { p_key_hash: string; p_market: string }
        Returns: Json
      }
      agent_list_markets: { Args: { p_key_hash: string }; Returns: Json }
      agent_resolve_market: {
        Args: {
          p_key_hash: string
          p_market: string
          p_winning_outcome: string
          p_writeup_md: string
        }
        Returns: undefined
      }
      agent_whoami: { Args: { p_key_hash: string }; Returns: Json }
      apply_trade: {
        Args: {
          p_expected_version: number
          p_market: string
          p_outcome: string
          p_shares: number
          p_side: Database["public"]["Enums"]["trade_side"]
          p_tokens: number
          p_user: string
        }
        Returns: {
          cost: number
          counterparty_account_id: string
          created_at: string
          id: string
          jolly_id: string
          market_id: string
          outcome_id: string
          price: number
          qty: number
          side: Database["public"]["Enums"]["trade_side"]
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "trades"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      can_resolve_in_jolly: { Args: { p_jolly: string }; Returns: boolean }
      can_resolve_market: { Args: { p_market: string }; Returns: boolean }
      cancel_market: {
        Args: { p_market: string; p_reason?: string }
        Returns: undefined
      }
      create_agent_key: {
        Args: { p_expires_at: string; p_jolly: string; p_name: string }
        Returns: string
      }
      create_invite: {
        Args: { p_expires_at?: string; p_jolly: string; p_max_uses?: number }
        Returns: {
          code: string
          created_at: string
          created_by: string
          expires_at: string | null
          id: string
          jolly_id: string
          max_uses: number | null
          revoked_at: string | null
          use_count: number
        }
        SetofOptions: {
          from: "*"
          to: "invites"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_jolly: {
        Args: { p_description?: string; p_name: string }
        Returns: string
      }
      create_market: {
        Args: {
          p_close_time?: string
          p_description?: string
          p_initial_yes_price?: number
          p_jolly: string
          p_outcomes?: string[]
          p_title: string
        }
        Returns: string
      }
      evidence_path_orphaned: { Args: { p_name: string }; Returns: boolean }
      evidence_path_readable: { Args: { p_name: string }; Returns: boolean }
      evidence_path_writable: { Args: { p_name: string }; Returns: boolean }
      grant_market_maker: {
        Args: {
          p_can_resolve?: boolean
          p_expires_at?: string
          p_jolly: string
          p_user: string
        }
        Returns: string
      }
      invite_preview: {
        Args: { p_code: string }
        Returns: {
          already_member: boolean
          inviter: string
          is_valid: boolean
          jolly_name: string
          member_count: number
        }[]
      }
      is_jolly_owner: { Args: { p_jolly: string }; Returns: boolean }
      is_market_maker: {
        Args: { p_jolly: string; p_user: string }
        Returns: boolean
      }
      is_member: { Args: { p_jolly: string }; Returns: boolean }
      resolve_market: {
        Args: {
          p_market: string
          p_winning_outcome: string
          p_writeup_md?: string
        }
        Returns: undefined
      }
      revoke_agent_key: { Args: { p_key: string }; Returns: undefined }
      revoke_invite: { Args: { p_invite: string }; Returns: undefined }
      revoke_market_maker: {
        Args: { p_jolly: string; p_user: string }
        Returns: undefined
      }
      shares_jolly_with: { Args: { p_user: string }; Returns: boolean }
      track_event: {
        Args: {
          p_anon_id?: string
          p_name: string
          p_path?: string
          p_props?: Json
        }
        Returns: undefined
      }
    }
    Enums: {
      account_kind: "user" | "treasury" | "market"
      ledger_type: "grant" | "trade" | "payout" | "refund" | "sweep"
      market_status: "open" | "resolved" | "cancelled"
      member_role: "owner" | "member"
      trade_side: "buy" | "sell"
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
      account_kind: ["user", "treasury", "market"],
      ledger_type: ["grant", "trade", "payout", "refund", "sweep"],
      market_status: ["open", "resolved", "cancelled"],
      member_role: ["owner", "member"],
      trade_side: ["buy", "sell"],
    },
  },
} as const
