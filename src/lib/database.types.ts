export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      authors: {
        Row: {
          bio: string | null;
          created_at: string;
          id: string;
          name: string;
          photo_cover_id: string | null;
          sort_name: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          bio?: string | null;
          created_at?: string;
          id?: string;
          name: string;
          photo_cover_id?: string | null;
          sort_name?: string | null;
          updated_at?: string;
        };
        Update: {
          bio?: string | null;
          created_at?: string;
          id?: string;
          name?: string;
          photo_cover_id?: string | null;
          sort_name?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      blocks: {
        Row: {
          blocked_id: string;
          blocker_id: string;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          blocked_id: string;
          blocker_id: string;
          created_at?: string;
        };
        Update: {
          blocked_id?: string;
          blocker_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'blocks_blocked_id_fkey';
            columns: ['blocked_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'blocks_blocker_id_fkey';
            columns: ['blocker_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      book_external_ids: {
        Row: {
          author_id: string | null;
          created_at: string;
          edition_id: string | null;
          id: string;
          kind: Database['public']['Enums']['external_kind'];
          source: Database['public']['Enums']['external_source'];
          value: string;
          work_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          created_at?: string;
          edition_id?: string | null;
          id?: string;
          kind: Database['public']['Enums']['external_kind'];
          source: Database['public']['Enums']['external_source'];
          value: string;
          work_id?: string | null;
        };
        Update: {
          author_id?: string | null;
          created_at?: string;
          edition_id?: string | null;
          id?: string;
          kind?: Database['public']['Enums']['external_kind'];
          source?: Database['public']['Enums']['external_source'];
          value?: string;
          work_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'book_external_ids_author_id_fkey';
            columns: ['author_id'];
            isOneToOne: false;
            referencedRelation: 'authors';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'book_external_ids_edition_id_fkey';
            columns: ['edition_id'];
            isOneToOne: false;
            referencedRelation: 'editions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'book_external_ids_work_id_fkey';
            columns: ['work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
      editions: {
        Row: {
          cover_id: string | null;
          created_at: string;
          format: Database['public']['Enums']['edition_format'] | null;
          id: string;
          isbn_10: string | null;
          isbn_13: string | null;
          language: string | null;
          page_count: number | null;
          published_date: string | null;
          publisher: string | null;
          title: string | null;
          updated_at: string;
          work_id: string;
        };
        ComputedFields: never;
        Insert: {
          cover_id?: string | null;
          created_at?: string;
          format?: Database['public']['Enums']['edition_format'] | null;
          id?: string;
          isbn_10?: string | null;
          isbn_13?: string | null;
          language?: string | null;
          page_count?: number | null;
          published_date?: string | null;
          publisher?: string | null;
          title?: string | null;
          updated_at?: string;
          work_id: string;
        };
        Update: {
          cover_id?: string | null;
          created_at?: string;
          format?: Database['public']['Enums']['edition_format'] | null;
          id?: string;
          isbn_10?: string | null;
          isbn_13?: string | null;
          language?: string | null;
          page_count?: number | null;
          published_date?: string | null;
          publisher?: string | null;
          title?: string | null;
          updated_at?: string;
          work_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'editions_work_id_fkey';
            columns: ['work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
      feed_events: {
        Row: {
          actor_id: string;
          created_at: string;
          id: string;
          payload: NonNullable<Json>;
          read_id: string | null;
          subject_user_id: string | null;
          type: Database['public']['Enums']['feed_event_type'];
          work_id: string | null;
          user_cover_id: string | null;
        };
        ComputedFields: 'user_cover_id';
        Insert: {
          actor_id: string;
          created_at?: string;
          id?: string;
          payload?: NonNullable<Json>;
          read_id?: string | null;
          subject_user_id?: string | null;
          type: Database['public']['Enums']['feed_event_type'];
          work_id?: string | null;
        };
        Update: {
          actor_id?: string;
          created_at?: string;
          id?: string;
          payload?: NonNullable<Json>;
          read_id?: string | null;
          subject_user_id?: string | null;
          type?: Database['public']['Enums']['feed_event_type'];
          work_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'feed_events_actor_id_fkey';
            columns: ['actor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'feed_events_read_id_fkey';
            columns: ['read_id'];
            isOneToOne: false;
            referencedRelation: 'reads';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'feed_events_subject_user_id_fkey';
            columns: ['subject_user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'feed_events_work_id_fkey';
            columns: ['work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
      follows: {
        Row: {
          created_at: string;
          followee_id: string;
          follower_id: string;
          status: Database['public']['Enums']['follow_status'];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          followee_id: string;
          follower_id: string;
          status?: Database['public']['Enums']['follow_status'];
        };
        Update: {
          created_at?: string;
          followee_id?: string;
          follower_id?: string;
          status?: Database['public']['Enums']['follow_status'];
        };
        Relationships: [
          {
            foreignKeyName: 'follows_followee_id_fkey';
            columns: ['followee_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'follows_follower_id_fkey';
            columns: ['follower_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      import_items: {
        Row: {
          attempts: number;
          author: string | null;
          created_at: string;
          import_id: string;
          isbn13: string | null;
          payload: Json | null;
          position: number;
          status: Database['public']['Enums']['import_item_status'];
          title: string;
          updated_at: string;
          user_id: string;
          work_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          author?: string | null;
          created_at?: string;
          import_id: string;
          isbn13?: string | null;
          payload?: Json | null;
          position: number;
          status?: Database['public']['Enums']['import_item_status'];
          title: string;
          updated_at?: string;
          user_id: string;
          work_id?: string | null;
        };
        Update: {
          attempts?: number;
          author?: string | null;
          created_at?: string;
          import_id?: string;
          isbn13?: string | null;
          payload?: Json | null;
          position?: number;
          status?: Database['public']['Enums']['import_item_status'];
          title?: string;
          updated_at?: string;
          user_id?: string;
          work_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'import_items_import_id_fkey';
            columns: ['import_id'];
            isOneToOne: false;
            referencedRelation: 'imports';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'import_items_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'import_items_work_id_fkey';
            columns: ['work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
      imports: {
        Row: {
          created_at: string;
          finished_at: string | null;
          id: string;
          source: Database['public']['Enums']['import_source'];
          status: Database['public']['Enums']['import_status'];
          total: number;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          finished_at?: string | null;
          id?: string;
          source: Database['public']['Enums']['import_source'];
          status?: Database['public']['Enums']['import_status'];
          total: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          finished_at?: string | null;
          id?: string;
          source?: Database['public']['Enums']['import_source'];
          status?: Database['public']['Enums']['import_status'];
          total?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'imports_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      mutes: {
        Row: {
          created_at: string;
          muted_id: string;
          muter_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          muted_id: string;
          muter_id: string;
        };
        Update: {
          created_at?: string;
          muted_id?: string;
          muter_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'mutes_muted_id_fkey';
            columns: ['muted_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'mutes_muter_id_fkey';
            columns: ['muter_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          age_confirmed_at: string | null;
          avatar_path: string | null;
          bio: string | null;
          created_at: string;
          display_name: string | null;
          id: string;
          is_private: boolean;
          locale: string | null;
          updated_at: string;
          username: string | null;
          username_changed_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          age_confirmed_at?: string | null;
          avatar_path?: string | null;
          bio?: string | null;
          created_at?: string;
          display_name?: string | null;
          id: string;
          is_private?: boolean;
          locale?: string | null;
          updated_at?: string;
          username?: string | null;
          username_changed_at?: string | null;
        };
        Update: {
          age_confirmed_at?: string | null;
          avatar_path?: string | null;
          bio?: string | null;
          created_at?: string;
          display_name?: string | null;
          id?: string;
          is_private?: boolean;
          locale?: string | null;
          updated_at?: string;
          username?: string | null;
          username_changed_at?: string | null;
        };
        Relationships: [];
      };
      ranking_comparisons: {
        Row: {
          created_at: string;
          id: string;
          opponent_work_id: string;
          outcome: Database['public']['Enums']['comparison_outcome'];
          subject_work_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          opponent_work_id: string;
          outcome: Database['public']['Enums']['comparison_outcome'];
          subject_work_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          opponent_work_id?: string;
          outcome?: Database['public']['Enums']['comparison_outcome'];
          subject_work_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'ranking_comparisons_opponent_work_id_fkey';
            columns: ['opponent_work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ranking_comparisons_subject_work_id_fkey';
            columns: ['subject_work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ranking_comparisons_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      ranking_state: {
        Row: {
          user_id: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          user_id: string;
          version?: number;
        };
        Update: {
          user_id?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'ranking_state_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      rankings: {
        Row: {
          bucket: Database['public']['Enums']['rank_bucket'];
          position: number;
          ranked_at: string;
          updated_at: string;
          user_id: string;
          work_id: string;
        };
        ComputedFields: never;
        Insert: {
          bucket: Database['public']['Enums']['rank_bucket'];
          position: number;
          ranked_at?: string;
          updated_at?: string;
          user_id: string;
          work_id: string;
        };
        Update: {
          bucket?: Database['public']['Enums']['rank_bucket'];
          position?: number;
          ranked_at?: string;
          updated_at?: string;
          user_id?: string;
          work_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'rankings_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'rankings_work_id_fkey';
            columns: ['work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
      reads: {
        Row: {
          created_at: string;
          edition_id: string | null;
          finished_on: string | null;
          has_spoilers: boolean;
          id: string;
          is_reread: boolean;
          rating: number | null;
          review: string | null;
          started_on: string | null;
          status: Database['public']['Enums']['read_status'];
          updated_at: string;
          user_id: string;
          work_id: string;
          user_cover_id: string | null;
        };
        ComputedFields: 'user_cover_id';
        Insert: {
          created_at?: string;
          edition_id?: string | null;
          finished_on?: string | null;
          has_spoilers?: boolean;
          id?: string;
          is_reread?: boolean;
          rating?: number | null;
          review?: string | null;
          started_on?: string | null;
          status?: Database['public']['Enums']['read_status'];
          updated_at?: string;
          user_id: string;
          work_id: string;
        };
        Update: {
          created_at?: string;
          edition_id?: string | null;
          finished_on?: string | null;
          has_spoilers?: boolean;
          id?: string;
          is_reread?: boolean;
          rating?: number | null;
          review?: string | null;
          started_on?: string | null;
          status?: Database['public']['Enums']['read_status'];
          updated_at?: string;
          user_id?: string;
          work_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'reads_edition_id_work_id_fkey';
            columns: ['edition_id', 'work_id'];
            isOneToOne: false;
            referencedRelation: 'editions';
            referencedColumns: ['id', 'work_id'];
          },
          {
            foreignKeyName: 'reads_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reads_work_id_fkey';
            columns: ['work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
      reports: {
        Row: {
          created_at: string;
          details: string | null;
          id: string;
          reason: Database['public']['Enums']['report_reason'];
          reporter_id: string;
          status: Database['public']['Enums']['report_status'];
          target_id: string;
          target_type: Database['public']['Enums']['report_target'];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          details?: string | null;
          id?: string;
          reason: Database['public']['Enums']['report_reason'];
          reporter_id: string;
          status?: Database['public']['Enums']['report_status'];
          target_id: string;
          target_type: Database['public']['Enums']['report_target'];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          details?: string | null;
          id?: string;
          reason?: Database['public']['Enums']['report_reason'];
          reporter_id?: string;
          status?: Database['public']['Enums']['report_status'];
          target_id?: string;
          target_type?: Database['public']['Enums']['report_target'];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'reports_reporter_id_fkey';
            columns: ['reporter_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      series: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      shelf_entries: {
        Row: {
          cover_default: boolean;
          cover_edition_id: string | null;
          created_at: string;
          edition_id: string | null;
          status: Database['public']['Enums']['shelf_status'];
          updated_at: string;
          user_id: string;
          work_id: string;
          user_cover_id: string | null;
        };
        ComputedFields: 'user_cover_id';
        Insert: {
          cover_default?: boolean;
          cover_edition_id?: string | null;
          created_at?: string;
          edition_id?: string | null;
          status: Database['public']['Enums']['shelf_status'];
          updated_at?: string;
          user_id: string;
          work_id: string;
        };
        Update: {
          cover_default?: boolean;
          cover_edition_id?: string | null;
          created_at?: string;
          edition_id?: string | null;
          status?: Database['public']['Enums']['shelf_status'];
          updated_at?: string;
          user_id?: string;
          work_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'shelf_entries_cover_edition_id_work_id_fkey';
            columns: ['cover_edition_id', 'work_id'];
            isOneToOne: false;
            referencedRelation: 'editions';
            referencedColumns: ['id', 'work_id'];
          },
          {
            foreignKeyName: 'shelf_entries_edition_id_work_id_fkey';
            columns: ['edition_id', 'work_id'];
            isOneToOne: false;
            referencedRelation: 'editions';
            referencedColumns: ['id', 'work_id'];
          },
          {
            foreignKeyName: 'shelf_entries_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shelf_entries_work_id_fkey';
            columns: ['work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
      work_authors: {
        Row: {
          author_id: string;
          position: number;
          role: Database['public']['Enums']['author_role'];
          work_id: string;
        };
        ComputedFields: never;
        Insert: {
          author_id: string;
          position?: number;
          role?: Database['public']['Enums']['author_role'];
          work_id: string;
        };
        Update: {
          author_id?: string;
          position?: number;
          role?: Database['public']['Enums']['author_role'];
          work_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'work_authors_author_id_fkey';
            columns: ['author_id'];
            isOneToOne: false;
            referencedRelation: 'authors';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'work_authors_work_id_fkey';
            columns: ['work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
      work_series: {
        Row: {
          position: number | null;
          series_id: string;
          work_id: string;
        };
        ComputedFields: never;
        Insert: {
          position?: number | null;
          series_id: string;
          work_id: string;
        };
        Update: {
          position?: number | null;
          series_id?: string;
          work_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'work_series_series_id_fkey';
            columns: ['series_id'];
            isOneToOne: false;
            referencedRelation: 'series';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'work_series_work_id_fkey';
            columns: ['work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
      works: {
        Row: {
          created_at: string;
          default_cover_id: string | null;
          description: string | null;
          first_published_year: number | null;
          id: string;
          match_confidence: Database['public']['Enums']['match_confidence'];
          metadata_refreshed_at: string | null;
          subtitle: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          default_cover_id?: string | null;
          description?: string | null;
          first_published_year?: number | null;
          id?: string;
          match_confidence?: Database['public']['Enums']['match_confidence'];
          metadata_refreshed_at?: string | null;
          subtitle?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          default_cover_id?: string | null;
          description?: string | null;
          first_published_year?: number | null;
          id?: string;
          match_confidence?: Database['public']['Enums']['match_confidence'];
          metadata_refreshed_at?: string | null;
          subtitle?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      home_feed: {
        Row: {
          actor_id: string;
          created_at: string;
          id: string;
          payload: NonNullable<Json>;
          read_id: string | null;
          subject_user_id: string | null;
          type: Database['public']['Enums']['feed_event_type'];
          work_id: string | null;
          user_cover_id: string | null;
        };
        ComputedFields: 'user_cover_id';
        Insert: {
          actor_id?: string | null;
          created_at?: string | null;
          id?: string | null;
          payload?: Json | null;
          read_id?: string | null;
          subject_user_id?: string | null;
          type?: Database['public']['Enums']['feed_event_type'] | null;
          work_id?: string | null;
        };
        Update: {
          actor_id?: string | null;
          created_at?: string | null;
          id?: string | null;
          payload?: Json | null;
          read_id?: string | null;
          subject_user_id?: string | null;
          type?: Database['public']['Enums']['feed_event_type'] | null;
          work_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'feed_events_actor_id_fkey';
            columns: ['actor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'feed_events_read_id_fkey';
            columns: ['read_id'];
            isOneToOne: false;
            referencedRelation: 'reads';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'feed_events_subject_user_id_fkey';
            columns: ['subject_user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'feed_events_work_id_fkey';
            columns: ['work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
      ranked_books: {
        Row: {
          bucket: Database['public']['Enums']['rank_bucket'];
          bucket_size: number;
          overall_rank: number | null;
          position: number;
          ranked_at: string;
          score: number | null;
          user_id: string;
          work_id: string;
          user_cover_id: string | null;
        };
        ComputedFields: 'user_cover_id';
        Relationships: [
          {
            foreignKeyName: 'rankings_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'rankings_work_id_fkey';
            columns: ['work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Functions: {
      profile_stats: { Args: { p_user_id: string; p_year: number }; Returns: Json };
      user_cover_id:
        | {
            Args: { '': Database['public']['Tables']['feed_events']['Row'] };
            Returns: {
              error: true;
            } & 'the function public.user_cover_id with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache';
          }
        | {
            Args: { '': Database['public']['Views']['home_feed']['Row'] };
            Returns: {
              error: true;
            } & 'the function public.user_cover_id with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache';
          }
        | {
            Args: { '': Database['public']['Views']['ranked_books']['Row'] };
            Returns: {
              error: true;
            } & 'the function public.user_cover_id with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache';
          }
        | {
            Args: { '': Database['public']['Tables']['reads']['Row'] };
            Returns: {
              error: true;
            } & 'the function public.user_cover_id with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache';
          }
        | {
            Args: { '': Database['public']['Tables']['shelf_entries']['Row'] };
            Returns: {
              error: true;
            } & 'the function public.user_cover_id with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache';
          };
    };
    Enums: {
      author_role: 'author' | 'translator' | 'editor' | 'illustrator' | 'narrator';
      comparison_outcome: 'subject_better' | 'opponent_better' | 'too_close';
      edition_format: 'hardcover' | 'paperback' | 'ebook' | 'audiobook' | 'other';
      external_kind: 'work' | 'edition' | 'author';
      external_source: 'openlibrary' | 'google' | 'hardcover' | 'isbn';
      feed_event_type:
        'started_reading' | 'finished_read' | 'reviewed' | 'ranked' | 'want_to_read' | 'followed';
      follow_status: 'pending' | 'accepted';
      import_item_status:
        'pending' | 'imported' | 'already_there' | 'not_found' | 'failed' | 'skipped';
      import_source: 'goodreads' | 'storygraph';
      import_status: 'running' | 'done' | 'cancelled';
      match_confidence: 'exact' | 'fuzzy';
      rank_bucket: 'loved' | 'fine' | 'disliked';
      read_status: 'in_progress' | 'finished' | 'dnf';
      report_reason:
        | 'spam'
        | 'harassment'
        | 'hate'
        | 'sexual_content'
        | 'spoilers'
        | 'impersonation'
        | 'self_harm'
        | 'other';
      report_status: 'open' | 'actioned' | 'dismissed';
      report_target: 'profile' | 'read' | 'comment' | 'list';
      shelf_status: 'want_to_read' | 'reading' | 'read' | 'dnf';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      author_role: ['author', 'translator', 'editor', 'illustrator', 'narrator'],
      comparison_outcome: ['subject_better', 'opponent_better', 'too_close'],
      edition_format: ['hardcover', 'paperback', 'ebook', 'audiobook', 'other'],
      external_kind: ['work', 'edition', 'author'],
      external_source: ['openlibrary', 'google', 'hardcover', 'isbn'],
      feed_event_type: [
        'started_reading',
        'finished_read',
        'reviewed',
        'ranked',
        'want_to_read',
        'followed',
      ],
      follow_status: ['pending', 'accepted'],
      import_item_status: [
        'pending',
        'imported',
        'already_there',
        'not_found',
        'failed',
        'skipped',
      ],
      import_source: ['goodreads', 'storygraph'],
      import_status: ['running', 'done', 'cancelled'],
      match_confidence: ['exact', 'fuzzy'],
      rank_bucket: ['loved', 'fine', 'disliked'],
      read_status: ['in_progress', 'finished', 'dnf'],
      report_reason: [
        'spam',
        'harassment',
        'hate',
        'sexual_content',
        'spoilers',
        'impersonation',
        'self_harm',
        'other',
      ],
      report_status: ['open', 'actioned', 'dismissed'],
      report_target: ['profile', 'read', 'comment', 'list'],
      shelf_status: ['want_to_read', 'reading', 'read', 'dnf'],
    },
  },
} as const;
