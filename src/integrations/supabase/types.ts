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
      email_sends: {
        Row: {
          created_at: string
          detail: string | null
          id: string
          item_count: number
          kind: string
          recipients: string[]
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string | null
          id?: string
          item_count?: number
          kind?: string
          recipients?: string[]
          status: string
        }
        Update: {
          created_at?: string
          detail?: string | null
          id?: string
          item_count?: number
          kind?: string
          recipients?: string[]
          status?: string
        }
        Relationships: []
      }
      job_leases: {
        Row: {
          expires_at: string | null
          job: string
          pause_reason: string | null
          paused_until: string | null
          token: string | null
        }
        ComputedFields: never
        Insert: {
          expires_at?: string | null
          job: string
          pause_reason?: string | null
          paused_until?: string | null
          token?: string | null
        }
        Update: {
          expires_at?: string | null
          job?: string
          pause_reason?: string | null
          paused_until?: string | null
          token?: string | null
        }
        Relationships: []
      }
      job_runs: {
        Row: {
          detail: Json | null
          finished_at: string | null
          id: string
          job: string
          started_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          detail?: Json | null
          finished_at?: string | null
          id?: string
          job: string
          started_at?: string
          status?: string
        }
        Update: {
          detail?: Json | null
          finished_at?: string | null
          id?: string
          job?: string
          started_at?: string
          status?: string
        }
        Relationships: []
      }
      news_items: {
        Row: {
          bullets: string[]
          category: string
          created_at: string
          id: string
          published_at: string
          read_minutes: number
          section: string
          source: string
          state: string
          summary: string
          tax: string | null
          title: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          bullets?: string[]
          category?: string
          created_at?: string
          id?: string
          published_at?: string
          read_minutes?: number
          section?: string
          source?: string
          state?: string
          summary?: string
          tax?: string | null
          title: string
          url?: string | null
        }
        Update: {
          bullets?: string[]
          category?: string
          created_at?: string
          id?: string
          published_at?: string
          read_minutes?: number
          section?: string
          source?: string
          state?: string
          summary?: string
          tax?: string | null
          title?: string
          url?: string | null
        }
        Relationships: []
      }
      news_sources: {
        Row: {
          active: boolean
          category: string
          consecutive_pauses: number
          created_at: string
          id: string
          kind: string
          last_note: string | null
          last_saved_at: string | null
          name: string
          needs_review: boolean
          pause_reason: string | null
          paused_until: string | null
          state: string
          url: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category?: string
          consecutive_pauses?: number
          created_at?: string
          id?: string
          kind: string
          last_note?: string | null
          last_saved_at?: string | null
          name: string
          needs_review?: boolean
          pause_reason?: string | null
          paused_until?: string | null
          state?: string
          url: string
        }
        Update: {
          active?: boolean
          category?: string
          consecutive_pauses?: number
          created_at?: string
          id?: string
          kind?: string
          last_note?: string | null
          last_saved_at?: string | null
          name?: string
          needs_review?: boolean
          pause_reason?: string | null
          paused_until?: string | null
          state?: string
          url?: string
        }
        Relationships: []
      }
      race_events: {
        Row: {
          channel: string
          created_at: string
          duration_minutes: number
          external_id: string | null
          id: string
          modality: string
          series: string
          source: string
          starts_at: string
          stream_url: string | null
          title: string
          youtube_source_id: string | null
        }
        ComputedFields: never
        Insert: {
          channel: string
          created_at?: string
          duration_minutes?: number
          external_id?: string | null
          id?: string
          modality?: string
          series: string
          source?: string
          starts_at: string
          stream_url?: string | null
          title: string
          youtube_source_id?: string | null
        }
        Update: {
          channel?: string
          created_at?: string
          duration_minutes?: number
          external_id?: string | null
          id?: string
          modality?: string
          series?: string
          source?: string
          starts_at?: string
          stream_url?: string | null
          title?: string
          youtube_source_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "race_events_youtube_source_id_fkey"
            columns: ["youtube_source_id"]
            isOneToOne: false
            referencedRelation: "youtube_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          active: boolean
          categories: string[]
          daily_limit: number
          emails: string[]
          id: number
          last_sent_on: string | null
          recipient_sections: NonNullable<Json>
          send_time: string
          states: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          categories?: string[]
          daily_limit?: number
          emails?: string[]
          id?: number
          last_sent_on?: string | null
          recipient_sections?: NonNullable<Json>
          send_time?: string
          states?: string[]
          updated_at?: string
        }
        Update: {
          active?: boolean
          categories?: string[]
          daily_limit?: number
          emails?: string[]
          id?: number
          last_sent_on?: string | null
          recipient_sections?: NonNullable<Json>
          send_time?: string
          states?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      youtube_sources: {
        Row: {
          active: boolean
          channel_id: string | null
          created_at: string
          id: string
          modality: string
          name: string
          search_query: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          channel_id?: string | null
          created_at?: string
          id?: string
          modality?: string
          name: string
          search_query: string
        }
        Update: {
          active?: boolean
          channel_id?: string | null
          created_at?: string
          id?: string
          modality?: string
          name?: string
          search_query?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      acquire_job_lease: {
        Args: { p_job: string; p_token: string }
        Returns: boolean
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
