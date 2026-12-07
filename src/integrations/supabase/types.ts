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
      admin_code_attempts: {
        Row: {
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      campaign_activity: {
        Row: {
          campaign_id: string
          character_id: string | null
          character_name: string
          created_at: string
          id: string
          summary: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          character_id?: string | null
          character_name?: string
          created_at?: string
          id?: string
          summary: string
        }
        Update: {
          campaign_id?: string
          character_id?: string | null
          character_name?: string
          created_at?: string
          id?: string
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_activity_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_activity_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_maps: {
        Row: {
          campaign_id: string
          cols: number
          description: string
          landmarks: NonNullable<Json>
          name: string
          rows: number
          tiles: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          cols?: number
          description?: string
          landmarks?: NonNullable<Json>
          name?: string
          rows?: number
          tiles?: string
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          cols?: number
          description?: string
          landmarks?: NonNullable<Json>
          name?: string
          rows?: number
          tiles?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_maps_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: true
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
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
          dm_rolls_visible: boolean
          id: string
          invite_code: string
          name: string
          rewards: NonNullable<Json>
          system_id: string | null
        }
        ComputedFields: never
        Insert: {
          combat_active?: boolean
          combat_round?: number
          combat_turn?: string | null
          created_at?: string
          description?: string
          dm_id: string
          dm_rolls_visible?: boolean
          id?: string
          invite_code?: string
          name: string
          rewards?: NonNullable<Json>
          system_id?: string | null
        }
        Update: {
          combat_active?: boolean
          combat_round?: number
          combat_turn?: string | null
          created_at?: string
          description?: string
          dm_id?: string
          dm_rolls_visible?: boolean
          id?: string
          invite_code?: string
          name?: string
          rewards?: NonNullable<Json>
          system_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_dm_id_fkey"
            columns: ["dm_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaigns_system_id_fkey"
            columns: ["system_id"]
            isOneToOne: false
            referencedRelation: "game_systems"
            referencedColumns: ["id"]
          },
        ]
      }
      characters: {
        Row: {
          alignment: string
          alt_mode: boolean
          backstory: string
          base: Json | null
          bio: NonNullable<Json>
          body_weight: number
          campaign_id: string | null
          charisma: number
          classes: string[]
          condition: NonNullable<Json>
          constitution: number
          copper: number
          created_at: string
          custom_stats: NonNullable<Json>
          dexterity: number
          factions: NonNullable<Json>
          fighting_mastery: number
          gold: number
          grown_in: string | null
          growth: NonNullable<Json>
          height: number
          hp: number
          id: string
          intelligence: number
          inventory: NonNullable<Json>
          ki: number
          left_as: Json | null
          level: number
          martial_path: string
          max_hp: number
          max_ki: number
          name: string
          next_cost: number | null
          owner_id: string
          portrait_path: string
          power: number
          prestige: number
          proficiencies: NonNullable<Json>
          race: string
          realm: number
          relationships: NonNullable<Json>
          shadow_mastery: number
          shadows: NonNullable<Json>
          silver: number
          spirit_stones: number
          stage: number
          strength: number
          system_id: string | null
          techniques: NonNullable<Json>
          title: string
          traits: NonNullable<Json>
          updated_at: string
          wisdom: number
        }
        ComputedFields: never
        Insert: {
          alignment?: string
          alt_mode?: boolean
          backstory?: string
          base?: Json | null
          bio?: NonNullable<Json>
          body_weight?: number
          campaign_id?: string | null
          charisma?: number
          classes?: string[]
          condition?: NonNullable<Json>
          constitution?: number
          copper?: number
          created_at?: string
          custom_stats?: NonNullable<Json>
          dexterity?: number
          factions?: NonNullable<Json>
          fighting_mastery?: number
          gold?: number
          grown_in?: string | null
          growth?: NonNullable<Json>
          height?: number
          hp?: number
          id?: string
          intelligence?: number
          inventory?: NonNullable<Json>
          ki?: number
          left_as?: Json | null
          level?: number
          martial_path?: string
          max_hp?: number
          max_ki?: number
          name: string
          next_cost?: number | null
          owner_id: string
          portrait_path?: string
          power?: number
          prestige?: number
          proficiencies?: NonNullable<Json>
          race?: string
          realm?: number
          relationships?: NonNullable<Json>
          shadow_mastery?: number
          shadows?: NonNullable<Json>
          silver?: number
          spirit_stones?: number
          stage?: number
          strength?: number
          system_id?: string | null
          techniques?: NonNullable<Json>
          title?: string
          traits?: NonNullable<Json>
          updated_at?: string
          wisdom?: number
        }
        Update: {
          alignment?: string
          alt_mode?: boolean
          backstory?: string
          base?: Json | null
          bio?: NonNullable<Json>
          body_weight?: number
          campaign_id?: string | null
          charisma?: number
          classes?: string[]
          condition?: NonNullable<Json>
          constitution?: number
          copper?: number
          created_at?: string
          custom_stats?: NonNullable<Json>
          dexterity?: number
          factions?: NonNullable<Json>
          fighting_mastery?: number
          gold?: number
          grown_in?: string | null
          growth?: NonNullable<Json>
          height?: number
          hp?: number
          id?: string
          intelligence?: number
          inventory?: NonNullable<Json>
          ki?: number
          left_as?: Json | null
          level?: number
          martial_path?: string
          max_hp?: number
          max_ki?: number
          name?: string
          next_cost?: number | null
          owner_id?: string
          portrait_path?: string
          power?: number
          prestige?: number
          proficiencies?: NonNullable<Json>
          race?: string
          realm?: number
          relationships?: NonNullable<Json>
          shadow_mastery?: number
          shadows?: NonNullable<Json>
          silver?: number
          spirit_stones?: number
          stage?: number
          strength?: number
          system_id?: string | null
          techniques?: NonNullable<Json>
          title?: string
          traits?: NonNullable<Json>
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
          {
            foreignKeyName: "characters_system_id_fkey"
            columns: ["system_id"]
            isOneToOne: false
            referencedRelation: "game_systems"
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
          npc_id: string | null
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
          npc_id?: string | null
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
          npc_id?: string | null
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
          {
            foreignKeyName: "combatants_npc_id_fkey"
            columns: ["npc_id"]
            isOneToOne: false
            referencedRelation: "npcs"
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
          hidden: boolean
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
          hidden?: boolean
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
          hidden?: boolean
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
      friendships: {
        Row: {
          addressee_id: string
          created_at: string
          id: string
          requester_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          addressee_id: string
          created_at?: string
          id?: string
          requester_id: string
          status?: string
        }
        Update: {
          addressee_id?: string
          created_at?: string
          id?: string
          requester_id?: string
          status?: string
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
      game_systems: {
        Row: {
          created_at: string
          description: string
          energy_label: string
          hp_label: string
          id: string
          is_builtin: boolean
          is_public: boolean
          name: string
          owner_id: string
          stats: NonNullable<Json>
          theme: string
          tiers: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          energy_label?: string
          hp_label?: string
          id?: string
          is_builtin?: boolean
          is_public?: boolean
          name: string
          owner_id: string
          stats?: NonNullable<Json>
          theme?: string
          tiers?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          description?: string
          energy_label?: string
          hp_label?: string
          id?: string
          is_builtin?: boolean
          is_public?: boolean
          name?: string
          owner_id?: string
          stats?: NonNullable<Json>
          theme?: string
          tiers?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "game_systems_owner_id_fkey"
            columns: ["owner_id"]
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
      map_secrets: {
        Row: {
          campaign_id: string
          created_at: string
          dc: number
          detail: string
          id: string
          radius: number
          skill: string
          title: string
          x: number
          y: number
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          dc?: number
          detail?: string
          id?: string
          radius?: number
          skill?: string
          title: string
          x?: number
          y?: number
        }
        Update: {
          campaign_id?: string
          created_at?: string
          dc?: number
          detail?: string
          id?: string
          radius?: number
          skill?: string
          title?: string
          x?: number
          y?: number
        }
        Relationships: [
          {
            foreignKeyName: "map_secrets_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      map_tokens: {
        Row: {
          campaign_id: string
          character_id: string | null
          created_at: string
          id: string
          kind: string
          name: string
          npc_id: string | null
          owner_character_id: string | null
          x: number
          y: number
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          character_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          name: string
          npc_id?: string | null
          owner_character_id?: string | null
          x?: number
          y?: number
        }
        Update: {
          campaign_id?: string
          character_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          name?: string
          npc_id?: string | null
          owner_character_id?: string | null
          x?: number
          y?: number
        }
        Relationships: [
          {
            foreignKeyName: "map_tokens_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "map_tokens_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: true
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "map_tokens_npc_id_fkey"
            columns: ["npc_id"]
            isOneToOne: false
            referencedRelation: "npcs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "map_tokens_owner_character_id_fkey"
            columns: ["owner_character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          created_at: string
          id: string
          read_at: string | null
          recipient_id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          read_at?: string | null
          recipient_id: string
          sender_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          read_at?: string | null
          recipient_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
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
      moderation_strikes: {
        Row: {
          banned_until: string | null
          created_at: string
          id: string
          kind: string
          permanent: boolean
          reason: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          banned_until?: string | null
          created_at?: string
          id?: string
          kind: string
          permanent?: boolean
          reason?: string
          user_id: string
        }
        Update: {
          banned_until?: string | null
          created_at?: string
          id?: string
          kind?: string
          permanent?: boolean
          reason?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "moderation_strikes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      npc_fates: {
        Row: {
          by_name: string
          campaign_id: string
          created_at: string
          id: string
          note: string
          npc_id: string | null
          npc_name: string
          outcome: string
          round: number | null
        }
        ComputedFields: never
        Insert: {
          by_name?: string
          campaign_id: string
          created_at?: string
          id?: string
          note?: string
          npc_id?: string | null
          npc_name: string
          outcome: string
          round?: number | null
        }
        Update: {
          by_name?: string
          campaign_id?: string
          created_at?: string
          id?: string
          note?: string
          npc_id?: string | null
          npc_name?: string
          outcome?: string
          round?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "npc_fates_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "npc_fates_npc_id_fkey"
            columns: ["npc_id"]
            isOneToOne: false
            referencedRelation: "npcs"
            referencedColumns: ["id"]
          },
        ]
      }
      npcs: {
        Row: {
          campaign_id: string
          created_at: string
          id: string
          items: NonNullable<Json>
          name: string
          personality: string
          role: string
          secret: string
          sheet: NonNullable<Json>
          thoughts: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          id?: string
          items?: NonNullable<Json>
          name: string
          personality?: string
          role?: string
          secret?: string
          sheet?: NonNullable<Json>
          thoughts?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          id?: string
          items?: NonNullable<Json>
          name?: string
          personality?: string
          role?: string
          secret?: string
          sheet?: NonNullable<Json>
          thoughts?: string
        }
        Relationships: [
          {
            foreignKeyName: "npcs_campaign_id_fkey"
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
      progress_claims: {
        Row: {
          amount: number
          campaign_id: string
          character_id: string
          character_name: string
          created_at: string
          dm_id: string
          expires_at: string
          id: string
          resolved_at: string | null
          status: string
          unit: string
          user_id: string
          what: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          campaign_id: string
          character_id: string
          character_name?: string
          created_at?: string
          dm_id: string
          expires_at?: string
          id?: string
          resolved_at?: string | null
          status?: string
          unit?: string
          user_id: string
          what: string
        }
        Update: {
          amount?: number
          campaign_id?: string
          character_id?: string
          character_name?: string
          created_at?: string
          dm_id?: string
          expires_at?: string
          id?: string
          resolved_at?: string | null
          status?: string
          unit?: string
          user_id?: string
          what?: string
        }
        Relationships: [
          {
            foreignKeyName: "progress_claims_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "progress_claims_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
        ]
      }
      purchases: {
        Row: {
          created_at: string
          environment: string
          id: string
          paddle_transaction_id: string
          price_id: string
          system_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          environment: string
          id?: string
          paddle_transaction_id: string
          price_id: string
          system_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          environment?: string
          id?: string
          paddle_transaction_id?: string
          price_id?: string
          system_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      saved_maps: {
        Row: {
          campaign_id: string
          cols: number
          created_at: string
          description: string
          id: string
          landmarks: NonNullable<Json>
          name: string
          rows: number
          secrets: NonNullable<Json>
          tiles: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          cols?: number
          created_at?: string
          description?: string
          id?: string
          landmarks?: NonNullable<Json>
          name?: string
          rows?: number
          secrets?: NonNullable<Json>
          tiles?: string
        }
        Update: {
          campaign_id?: string
          cols?: number
          created_at?: string
          description?: string
          id?: string
          landmarks?: NonNullable<Json>
          name?: string
          rows?: number
          secrets?: NonNullable<Json>
          tiles?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_maps_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      secret_discoveries: {
        Row: {
          campaign_id: string
          character_id: string
          created_at: string
          detail: string
          id: string
          secret_id: string
          title: string
          x: number
          y: number
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          character_id: string
          created_at?: string
          detail?: string
          id?: string
          secret_id: string
          title: string
          x?: number
          y?: number
        }
        Update: {
          campaign_id?: string
          character_id?: string
          created_at?: string
          detail?: string
          id?: string
          secret_id?: string
          title?: string
          x?: number
          y?: number
        }
        Relationships: [
          {
            foreignKeyName: "secret_discoveries_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "secret_discoveries_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "secret_discoveries_secret_id_fkey"
            columns: ["secret_id"]
            isOneToOne: false
            referencedRelation: "map_secrets"
            referencedColumns: ["id"]
          },
        ]
      }
      social_settings: {
        Row: {
          friend_code: string
          ghost_mode: boolean
          last_seen_at: string
          show_online: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          friend_code?: string
          ghost_mode?: boolean
          last_seen_at?: string
          show_online?: boolean
          user_id: string
        }
        Update: {
          friend_code?: string
          ghost_mode?: boolean
          last_seen_at?: string
          show_online?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      solo_adventures: {
        Row: {
          character_id: string
          created_at: string
          id: string
          messages: NonNullable<Json>
          owner_id: string
          turn_count: number
          turn_day: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          character_id: string
          created_at?: string
          id?: string
          messages?: NonNullable<Json>
          owner_id: string
          turn_count?: number
          turn_day?: string
          updated_at?: string
        }
        Update: {
          character_id?: string
          created_at?: string
          id?: string
          messages?: NonNullable<Json>
          owner_id?: string
          turn_count?: number
          turn_day?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "solo_adventures_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: true
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
        ]
      }
      solo_codes: {
        Row: {
          code_hash: string
          created_at: string
          id: string
          used_at: string | null
          used_by: string | null
        }
        ComputedFields: never
        Insert: {
          code_hash: string
          created_at?: string
          id?: string
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          code_hash?: string
          created_at?: string
          id?: string
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: []
      }
      solo_grants: {
        Row: {
          granted_at: string
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          source: string
          user_id: string
        }
        Update: {
          granted_at?: string
          source?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "solo_grants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      story_entries: {
        Row: {
          body: string
          campaign_id: string
          created_at: string
          id: string
          published: boolean
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          campaign_id: string
          created_at?: string
          id?: string
          published?: boolean
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          campaign_id?: string
          created_at?: string
          id?: string
          published?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "story_entries_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          cancel_at_period_end: boolean
          created_at: string
          current_period_end: string | null
          environment: string
          id: string
          paddle_customer_id: string
          paddle_subscription_id: string
          price_id: string
          status: string
          system_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          environment: string
          id?: string
          paddle_customer_id: string
          paddle_subscription_id: string
          price_id: string
          status?: string
          system_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          environment?: string
          id?: string
          paddle_customer_id?: string
          paddle_subscription_id?: string
          price_id?: string
          status?: string
          system_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_system_id_fkey"
            columns: ["system_id"]
            isOneToOne: false
            referencedRelation: "game_systems"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_friend: { Args: { _id: string }; Returns: undefined }
      can_message: { Args: { _from: string; _to: string }; Returns: boolean }
      delete_campaign: { Args: { _campaign_id: string }; Returns: undefined }
      end_turn: { Args: { _campaign_id: string }; Returns: undefined }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_rule_set_unlock: { Args: { _user_id: string }; Returns: boolean }
      is_banned: { Args: { _user_id: string }; Returns: boolean }
      is_campaign_dm: {
        Args: { _campaign_id: string; _user_id: string }
        Returns: boolean
      }
      is_campaign_member: {
        Args: { _campaign_id: string; _user_id: string }
        Returns: boolean
      }
      join_campaign: { Args: { _code: string }; Returns: string }
      mark_messages_read: { Args: { _from: string }; Returns: undefined }
      my_contacts: {
        Args: Record<PropertyKey, never>
        Returns: {
          can_message: boolean
          display_name: string
          friendship_id: string
          is_creator: boolean
          is_owner: boolean
          last_at: string
          online: boolean
          relation: string
          unread: number
          user_id: string
        }[]
      }
      owns_campaign_character: {
        Args: { _campaign_id: string; _character_id: string; _user_id: string }
        Returns: boolean
      }
      point_buy_cost: { Args: { _score: number }; Returns: number }
      progress_of: { Args: { _row: Json }; Returns: Json }
      remove_campaign_member: {
        Args: { _campaign_id: string; _user_id: string }
        Returns: undefined
      }
      request_friend: { Args: { _code: string }; Returns: string }
      touch_presence: { Args: Record<PropertyKey, never>; Returns: undefined }
    }
    Enums: {
      app_role: "admin" | "user" | "owner"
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
      app_role: ["admin", "user", "owner"],
    },
  },
} as const
