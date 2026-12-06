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
      campaign_members: {
        Row: {
          campaign_id: string
          joined_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          joined_at?: string
          user_id: string
        }
        Update: {
          campaign_id?: string
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_members_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          combat_active: boolean
          combat_round: number
          combat_turn: string | null
          created_at: string
          description: string
          dm_id: string
          id: string
          invite_code: string
          name: string
        }
        ComputedFields: never
        Insert: {
          combat_active?: boolean
          combat_round?: number
          combat_turn?: string | null
          created_at?: string
          description?: string
          dm_id: string
          id?: string
          invite_code?: string
          name: string
        }
        Update: {
          combat_active?: boolean
          combat_round?: number
          combat_turn?: string | null
          created_at?: string
          description?: string
          dm_id?: string
          id?: string
          invite_code?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_dm_id_fkey"
            columns: ["dm_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      characters: {
        Row: {
          backstory: string
          campaign_id: string | null
          charisma: number
          constitution: number
          copper: number
          created_at: string
          dexterity: number
          factions: NonNullable<Json>
          fighting_mastery: number
          gold: number
          hp: number
          id: string
          intelligence: number
          inventory: NonNullable<Json>
          ki: number
          martial_path: string
          max_hp: number
          max_ki: number
          name: string
          owner_id: string
          realm: number
          relationships: NonNullable<Json>
          shadow_mastery: number
          shadows: NonNullable<Json>
          silver: number
          spirit_stones: number
          stage: number
          strength: number
          techniques: NonNullable<Json>
          title: string
          updated_at: string
          wisdom: number
        }
        ComputedFields: never
        Insert: {
          backstory?: string
          campaign_id?: string | null
          charisma?: number
          constitution?: number
          copper?: number
          created_at?: string
          dexterity?: number
          factions?: NonNullable<Json>
          fighting_mastery?: number
          gold?: number
          hp?: number
          id?: string
          intelligence?: number
          inventory?: NonNullable<Json>
          ki?: number
          martial_path?: string
          max_hp?: number
          max_ki?: number
          name: string
          owner_id: string
          realm?: number
          relationships?: NonNullable<Json>
          shadow_mastery?: number
          shadows?: NonNullable<Json>
          silver?: number
          spirit_stones?: number
          stage?: number
          strength?: number
          techniques?: NonNullable<Json>
          title?: string
          updated_at?: string
          wisdom?: number
        }
        Update: {
          backstory?: string
          campaign_id?: string | null
          charisma?: number
          constitution?: number
          copper?: number
          created_at?: string
          dexterity?: number
          factions?: NonNullable<Json>
          fighting_mastery?: number
          gold?: number
          hp?: number
          id?: string
          intelligence?: number
          inventory?: NonNullable<Json>
          ki?: number
          martial_path?: string
          max_hp?: number
          max_ki?: number
          name?: string
          owner_id?: string
          realm?: number
          relationships?: NonNullable<Json>
          shadow_mastery?: number
          shadows?: NonNullable<Json>
          silver?: number
          spirit_stones?: number
          stage?: number
          strength?: number
          techniques?: NonNullable<Json>
          title?: string
          updated_at?: string
          wisdom?: number
        }
        Relationships: [
          {
            foreignKeyName: "characters_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "characters_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      combatants: {
        Row: {
          campaign_id: string
          character_id: string | null
          created_at: string
          hp: number
          id: string
          initiative: number
          max_hp: number
          name: string
          note: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          character_id?: string | null
          created_at?: string
          hp?: number
          id?: string
          initiative?: number
          max_hp?: number
          name: string
          note?: string
        }
        Update: {
          campaign_id?: string
          character_id?: string | null
          created_at?: string
          hp?: number
          id?: string
          initiative?: number
          max_hp?: number
          name?: string
          note?: string
        }
        Relationships: [
          {
            foreignKeyName: "combatants_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combatants_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
        ]
      }
      dice_rolls: {
        Row: {
          campaign_id: string | null
          created_at: string
          detail: string
          expression: string
          id: string
          label: string
          roller: string
          total: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          campaign_id?: string | null
          created_at?: string
          detail?: string
          expression: string
          id?: string
          label?: string
          roller?: string
          total: number
          user_id: string
        }
        Update: {
          campaign_id?: string | null
          created_at?: string
          detail?: string
          expression?: string
          id?: string
          label?: string
          roller?: string
          total?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dice_rolls_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dice_rolls_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          campaign_id: string
          created_at: string
          danger: number
          description: string
          id: string
          kind: string
          name: string
          region: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          danger?: number
          description?: string
          id?: string
          kind?: string
          name: string
          region?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          danger?: number
          description?: string
          id?: string
          kind?: string
          name?: string
          region?: string
        }
        Relationships: [
          {
            foreignKeyName: "locations_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      missions: {
        Row: {
          campaign_id: string
          created_at: string
          description: string
          id: string
          rank: string
          reward: string
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          description?: string
          id?: string
          rank?: string
          reward?: string
          status?: string
          title: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          description?: string
          id?: string
          rank?: string
          reward?: string
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "missions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string
          id: string
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      is_campaign_dm: {
        Args: { _campaign_id: string; _user_id: string }
        Returns: boolean
      }
      is_campaign_member: {
        Args: { _campaign_id: string; _user_id: string }
        Returns: boolean
      }
      join_campaign: { Args: { _code: string }; Returns: string }
      point_buy_cost: { Args: { _score: number }; Returns: number }
      remove_campaign_member: {
        Args: { _campaign_id: string; _user_id: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
