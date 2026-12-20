// Types de la base Supabase SHAKPOT (schéma supabase.sql V5.15).
// À maintenir synchronisés avec supabase.sql (ou à régénérer via `supabase gen types typescript`).

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type StaffRole = "owner" | "admin" | "staff"
export type VariationType = "single" | "multiple_with_quantity"
export type OrderModeDb = "sur_place" | "livraison" | "en_route" | "a_emporter"
export type OrderStatus =
  | "en_attente"
  | "confirmee"
  | "en_preparation"
  | "prete"
  | "en_livraison"
  | "livree"
  | "annulee"

export interface Database {
  public: {
    Tables: {
      restaurants: {
        Row: {
          id: string
          name: string
          slug: string
          logo_url: string | null
          phone: string | null
          address: string | null
          currency: string
          is_active: boolean
          created_at: string
          description: string | null
          email: string | null
          cover_url: string | null
          language: string
          order_limit_max: number | null
          order_limit_period_hours: number | null
          social_links: Json | null
          updated_at: string | null
          phone_country: string | null
          display_mode: string | null
          header_style: string | null
          layout_theme: string | null
          primary_color: string | null
          secondary_color: string | null
          company_addresses: Json | null
          company_phones: Json | null
          closure_enabled: boolean | null
          closure_start: string | null
          closure_end: string | null
          closure_reason: string | null
          timezone: string | null
          opening_hours_enabled: boolean | null
          opening_hours: Json | null
          service_delivery: boolean | null
          service_dine_in: boolean | null
          service_takeaway: boolean | null
          free_delivery_enabled: boolean | null
          seo_title: string | null
          seo_description: string | null
          seo_keywords: Json | null
          favicon_url: string | null
          og_image_url: string | null
          twitter_handle: string | null
          twitter_card: string | null
          google_site_verification: string | null
          home_delivery: Json | null
          language_scopes: Json | null
          order_alert_enabled: boolean
          order_alert_sound: string
          description_translations: Json | null
          home_content: Json | null
          branch_hours_enabled: boolean
        }
        Insert: {
          id?: string
          name: string
          slug: string
          logo_url?: string | null
          phone?: string | null
          address?: string | null
          currency?: string
          is_active?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          slug?: string
          logo_url?: string | null
          phone?: string | null
          address?: string | null
          currency?: string
          is_active?: boolean
          created_at?: string
        }
        Relationships: []
      }
      branches: {
        Row: {
          id: string
          restaurant_id: string
          slug: string
          name: string
          whatsapp_phone: string
          display_phone: string | null
          is_active: boolean
          delivery_enabled: boolean
          service_dine_in: boolean
          service_takeaway: boolean
          free_delivery_enabled: boolean
          free_delivery_start: number | null
          free_delivery_end: number | null
          opening_hours: Json | null
          created_at: string
        }
        Insert: {
          id?: string
          restaurant_id: string
          slug: string
          name: string
          whatsapp_phone: string
          display_phone?: string | null
          is_active?: boolean
          delivery_enabled?: boolean
          service_dine_in?: boolean
          service_takeaway?: boolean
          free_delivery_enabled?: boolean
          free_delivery_start?: number | null
          free_delivery_end?: number | null
          created_at?: string
        }
        Update: {
          id?: string
          restaurant_id?: string
          slug?: string
          name?: string
          whatsapp_phone?: string
          display_phone?: string | null
          is_active?: boolean
          delivery_enabled?: boolean
          service_dine_in?: boolean
          service_takeaway?: boolean
          free_delivery_enabled?: boolean
          free_delivery_start?: number | null
          free_delivery_end?: number | null
          created_at?: string
        }
        Relationships: []
      }
      delivery_zones: {
        Row: {
          id: string
          restaurant_id: string
          zone_slug: string
          name: string
          description: string | null
          branch_slug: string | null
          price: number
          estimated_time: string | null
          free_hour_start: number | null
          free_hour_end: number | null
          is_active: boolean
          created_at: string
        }
        Insert: {
          id?: string
          restaurant_id: string
          zone_slug: string
          name: string
          description?: string | null
          branch_slug?: string | null
          price: number
          estimated_time?: string | null
          free_hour_start?: number | null
          free_hour_end?: number | null
          is_active?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          restaurant_id?: string
          zone_slug?: string
          name?: string
          description?: string | null
          branch_slug?: string | null
          price?: number
          estimated_time?: string | null
          free_hour_start?: number | null
          free_hour_end?: number | null
          is_active?: boolean
          created_at?: string
        }
        Relationships: []
      }
      restaurant_domains: {
        Row: {
          id: string
          restaurant_id: string
          domain: string
          is_verified: boolean
          verification_token: string
          verified_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          restaurant_id: string
          domain: string
          is_verified?: boolean
          verification_token?: string
          verified_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          restaurant_id?: string
          domain?: string
          is_verified?: boolean
          verification_token?: string
          verified_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      restaurant_staff: {
        Row: {
          id: string
          restaurant_id: string
          user_id: string
          role: StaffRole
          display_name: string | null
          created_by: string | null
          /** Staff : branches affectées ; null = toutes ; [] = aucune (V5.17) */
          branch_slugs: string[] | null
          created_at: string
        }
        Insert: {
          id?: string
          restaurant_id: string
          user_id: string
          role?: StaffRole
          display_name?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          restaurant_id?: string
          user_id?: string
          role?: StaffRole
          display_name?: string | null
          created_by?: string | null
          created_at?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          id: string
          restaurant_id: string
          name: string
          slug: string
          image_url: string | null
          display_order: number
          is_active: boolean
          created_at: string
        }
        Insert: {
          id?: string
          restaurant_id?: string
          name: string
          slug: string
          image_url?: string | null
          display_order?: number
          is_active?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          restaurant_id?: string
          name?: string
          slug?: string
          image_url?: string | null
          display_order?: number
          is_active?: boolean
          created_at?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          id: string
          restaurant_id: string
          category_id: string
          name: string
          slug: string
          description: string | null
          price: number | null
          promotion_price: number | null
          image_url: string | null
          is_available: boolean
          is_promotion: boolean
          display_order: number | null
          variation_order: Json | null
          branch_slugs: string[] | null
          description_translations: Json | null
          availability_schedule: Json | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          restaurant_id?: string
          category_id: string
          name: string
          slug: string
          description?: string | null
          price?: number | null
          promotion_price?: number | null
          image_url?: string | null
          is_available?: boolean
          is_promotion?: boolean
          display_order?: number | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          restaurant_id?: string
          category_id?: string
          name?: string
          slug?: string
          description?: string | null
          price?: number | null
          promotion_price?: number | null
          image_url?: string | null
          is_available?: boolean
          is_promotion?: boolean
          display_order?: number | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      variation_groups: {
        Row: {
          id: string
          restaurant_id: string
          title: string
          type: VariationType
          is_required: boolean
          category_ids: string[]
          sort_order: number
          created_at: string
        }
        Insert: {
          id?: string
          restaurant_id?: string
          title: string
          type?: VariationType
          is_required?: boolean
          category_ids?: string[]
          sort_order?: number
          created_at?: string
        }
        Update: {
          id?: string
          restaurant_id?: string
          title?: string
          type?: VariationType
          is_required?: boolean
          category_ids?: string[]
          sort_order?: number
          created_at?: string
        }
        Relationships: []
      }
      variation_options: {
        Row: {
          id: string
          variation_group_id: string
          group_id: string | null
          name: string
          price_adjustment: number
          price: number
          base_price: number | null
          sort_order: number
          created_at: string
        }
        Insert: {
          id?: string
          variation_group_id: string
          group_id?: string | null
          name: string
          price_adjustment?: number
          price?: number
          base_price?: number | null
          sort_order?: number
          created_at?: string
        }
        Update: {
          id?: string
          variation_group_id?: string
          group_id?: string | null
          name?: string
          price_adjustment?: number
          price?: number
          base_price?: number | null
          sort_order?: number
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "variation_options_variation_group_id_fkey"
            columns: ["variation_group_id"]
            isOneToOne: false
            referencedRelation: "variation_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          id: string
          restaurant_id: string
          customer_name: string
          customer_phone: string
          mode: OrderModeDb
          table_number: string | null
          delivery_zone: string | null
          delivery_address: string | null
          pickup_time: string | null
          delivery_fee: number
          subtotal: number
          total: number
          payment_method: string | null
          payment_method_id: string | null
          instructions: string | null
          status: OrderStatus
          guest_token: string
          branch_slug: string | null
          branch_name: string | null
          received_at: string | null
          received_by: string | null
          created_at: string
          updated_at: string | null
        }
        Insert: {
          id?: string
          restaurant_id?: string
          customer_name: string
          customer_phone: string
          mode: OrderModeDb
          table_number?: string | null
          delivery_zone?: string | null
          delivery_address?: string | null
          pickup_time?: string | null
          delivery_fee?: number
          subtotal: number
          total: number
          payment_method?: string | null
          instructions?: string | null
          status?: OrderStatus
          guest_token?: string
          branch_slug?: string | null
          branch_name?: string | null
          created_at?: string
          updated_at?: string | null
        }
        Update: {
          id?: string
          restaurant_id?: string
          customer_name?: string
          customer_phone?: string
          mode?: OrderModeDb
          table_number?: string | null
          delivery_zone?: string | null
          delivery_address?: string | null
          pickup_time?: string | null
          delivery_fee?: number
          subtotal?: number
          total?: number
          payment_method?: string | null
          instructions?: string | null
          status?: OrderStatus
          guest_token?: string
          branch_slug?: string | null
          branch_name?: string | null
          created_at?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      order_items: {
        Row: {
          id: string
          order_id: string
          product_id: string | null
          product_name: string
          quantity: number
          unit_price: number
          total_price: number
          selected_options: Json
          created_at: string
        }
        Insert: {
          id?: string
          order_id: string
          product_id?: string | null
          product_name: string
          quantity?: number
          unit_price: number
          total_price: number
          selected_options?: Json
          created_at?: string
        }
        Update: {
          id?: string
          order_id?: string
          product_id?: string | null
          product_name?: string
          quantity?: number
          unit_price?: number
          total_price?: number
          selected_options?: Json
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_methods: {
        Row: {
          id: string
          restaurant_id: string
          branch_slug: string
          method_type: string
          name: string
          merchant_code: string | null
          qr_code_url: string | null
          logo_url: string | null
          instructions: string | null
          is_active: boolean
          sort_order: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          restaurant_id: string
          branch_slug: string
          method_type?: string
          name: string
          merchant_code?: string | null
          qr_code_url?: string | null
          logo_url?: string | null
          instructions?: string | null
          is_active?: boolean
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          restaurant_id?: string
          branch_slug?: string
          method_type?: string
          name?: string
          merchant_code?: string | null
          qr_code_url?: string | null
          logo_url?: string | null
          instructions?: string | null
          is_active?: boolean
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      is_restaurant_member: {
        Args: {
          lookup_restaurant_id: string
          required_roles?: string[]
        }
        Returns: boolean
      }
      is_restaurant_admin: {
        Args: {
          lookup_restaurant_id: string
        }
        Returns: boolean
      }
      is_restaurant_owner: {
        Args: {
          lookup_restaurant_id: string
        }
        Returns: boolean
      }
      get_user_restaurant_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      create_order_with_items: {
        Args: {
          p_restaurant_id: string
          p_customer_name: string
          p_customer_phone: string
          p_mode: string
          p_items: Json
          p_table_number?: string | null
          p_delivery_zone?: string | null
          p_delivery_address?: string | null
          p_pickup_time?: string | null
          p_delivery_fee?: number | null
          p_payment_method?: string
          p_instructions?: string | null
          p_branch?: string | null
        }
        Returns: Json
      }
      get_order_status_by_token: {
        Args: {
          p_order_id: string
          p_guest_token: string
        }
        Returns: Json
      }
      register_restaurant_owner: {
        Args: {
          p_user_id: string
          p_restaurant_id?: string
        }
        Returns: Json
      }
      verify_restaurant_domain: {
        Args: {
          p_domain_id: string
          p_token: string
        }
        Returns: Json
      }
      resolve_restaurant_domain: {
        Args: {
          p_domain: string
        }
        Returns: Json
      }
      admin_toggle_product_availability: {
        Args: {
          p_product_id: string
          p_is_available: boolean
        }
        Returns: Json
      }
      admin_upsert_product: {
        Args: {
          p_product_id: string
          p_restaurant_id: string
          p_category_id: string
          p_name: string
          p_slug: string
          p_description: string
          p_price: number | null
          p_promotion_price?: number | null
          p_image_url?: string | null
          p_is_available?: boolean
          p_is_promotion?: boolean
          p_display_order?: number | null
          p_variation_order?: Json | null
          p_branch_slugs?: string[] | null
          p_description_translations?: Json | null
          p_availability_schedule?: Json | null
        }
        Returns: Json
      }
      staff_acknowledge_order: {
        Args: {
          p_order_id: string
        }
        Returns: Json
      }
      admin_update_order_alerts: {
        Args: {
          p_restaurant_id: string
          p_enabled: boolean
          p_sound: string
        }
        Returns: Json
      }
      get_push_public_key: {
        Args: Record<PropertyKey, never>
        Returns: string | null
      }
      staff_register_push: {
        Args: {
          p_restaurant_id: string
          p_endpoint: string
          p_p256dh: string
          p_auth: string
          p_user_agent?: string | null
        }
        Returns: Json
      }
      staff_unregister_push: {
        Args: {
          p_endpoint: string
        }
        Returns: Json
      }
      staff_send_test_push: {
        Args: {
          p_restaurant_id: string
        }
        Returns: Json
      }
      push_claim: {
        Args: {
          p_id: string
          p_token: string
        }
        Returns: Json
      }
      push_remove_endpoints: {
        Args: {
          p_id: string
          p_token: string
          p_endpoints: string[]
        }
        Returns: number
      }
      admin_delete_product: {
        Args: {
          p_product_id: string
        }
        Returns: Json
      }
      admin_upsert_category: {
        Args: {
          p_category_id: string
          p_restaurant_id: string
          p_name: string
          p_slug: string
          p_display_order?: number
          p_image_url?: string | null
        }
        Returns: Json
      }
      admin_delete_category: {
        Args: {
          p_category_id: string
        }
        Returns: Json
      }
      admin_upsert_variation_group: {
        Args: {
          p_group_id: string
          p_restaurant_id: string
          p_title: string
          p_type: string
          p_is_required: boolean
          p_category_ids: string[]
          p_options: Json
        }
        Returns: Json
      }
      admin_delete_variation_group: {
        Args: {
          p_group_id: string
        }
        Returns: Json
      }
      admin_update_restaurant_settings: {
        Args: {
          p_restaurant_id: string
          p_settings: Json
        }
        Returns: Json
      }
      admin_update_restaurant_company: {
        Args: {
          p_restaurant_id: string
          p_settings: Json
        }
        Returns: Json
      }
      admin_set_branch_delivery: {
        Args: {
          p_restaurant_id: string
          p_branch_slug: string
          p_enabled: boolean
        }
        Returns: Json
      }
      admin_save_delivery_zone: {
        Args: {
          p_restaurant_id: string
          p_branch_slug: string
          p_zone_id: string | null
          p_name: string
          p_description: string | null
          p_price: number
        }
        Returns: Json
      }
      admin_delete_delivery_zone: {
        Args: {
          p_restaurant_id: string
          p_zone_id: string
        }
        Returns: boolean
      }
      admin_save_free_delivery: {
        Args: {
          p_restaurant_id: string
          p_enabled: boolean
          p_branches: Json
        }
        Returns: Json
      }
      admin_update_restaurant_appearance: {
        Args: {
          p_restaurant_id: string
          p_settings: Json
        }
        Returns: Json
      }
      admin_update_restaurant_seo: {
        Args: {
          p_restaurant_id: string
          p_settings: Json
        }
        Returns: Json
      }
      admin_save_payment_method: {
        Args: {
          p_restaurant_id: string
          p_method_id: string | null
          p_settings: Json
        }
        Returns: Json
      }
      admin_delete_payment_method: {
        Args: {
          p_method_id: string
        }
        Returns: Json
      }
      admin_set_branch_services: {
        Args: {
          p_restaurant_id: string
          p_branch_slug: string
          p_delivery: boolean
          p_dine_in: boolean
          p_takeaway: boolean
        }
        Returns: Json
      }
      admin_list_staff: {
        Args: {
          p_restaurant_id: string
        }
        Returns: {
          user_id: string
          display_name: string | null
          email: string
          role: StaffRole
          created_by: string | null
          created_by_name: string | null
          created_at: string
          can_delete: boolean
          is_self: boolean
          branch_slugs: string[] | null
        }[]
      }
      admin_create_staff_account: {
        Args: {
          p_restaurant_id: string
          p_name: string
          p_email: string
          p_password: string
          p_role: string
          p_branch_slugs?: string[] | null
        }
        Returns: Json
      }
      admin_set_staff_branches: {
        Args: {
          p_restaurant_id: string
          p_user_id: string
          p_branch_slugs: string[] | null
        }
        Returns: Json
      }
      admin_save_branch: {
        Args: {
          p_restaurant_id: string
          p_branch_slug: string | null
          p_name: string
          p_whatsapp_phone: string
          p_display_phone?: string | null
        }
        Returns: Json
      }
      admin_branch_usage: {
        Args: {
          p_restaurant_id: string
          p_branch_slug: string
        }
        Returns: Json
      }
      admin_delete_branch: {
        Args: {
          p_restaurant_id: string
          p_branch_slug: string
        }
        Returns: Json
      }
      admin_delete_staff_account: {
        Args: {
          p_restaurant_id: string
          p_user_id: string
        }
        Returns: Json
      }
      admin_update_home_content: {
        Args: {
          p_restaurant_id: string
          p_settings: Json
        }
        Returns: Json
      }
      admin_save_branch_hours: {
        Args: {
          p_restaurant_id: string
          p_enabled: boolean
          p_branches: Json
        }
        Returns: Json
      }
      admin_update_home_delivery: {
        Args: {
          p_restaurant_id: string
          p_settings: Json
        }
        Returns: Json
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
