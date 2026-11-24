export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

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
      }
      restaurant_staff: {
        Row: {
          id: string
          restaurant_id: string
          user_id: string
          role: "owner" | "admin" | "staff"
          created_at: string
        }
        Insert: {
          id?: string
          restaurant_id: string
          user_id: string
          role?: "owner" | "admin" | "staff"
          created_at?: string
        }
        Update: {
          id?: string
          restaurant_id?: string
          user_id?: string
          role?: "owner" | "admin" | "staff"
          created_at?: string
        }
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
      }
      products: {
        Row: {
          id: string
          restaurant_id: string
          category_id: string
          name: string
          slug: string
          description: string | null
          price: number
          promotion_price: number | null
          image_url: string | null
          is_available: boolean
          is_promotion: boolean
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
          price: number
          promotion_price?: number | null
          image_url?: string | null
          is_available?: boolean
          is_promotion?: boolean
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
          price?: number
          promotion_price?: number | null
          image_url?: string | null
          is_available?: boolean
          is_promotion?: boolean
          created_at?: string
          updated_at?: string
        }
      }
      variation_groups: {
        Row: {
          id: string
          restaurant_id: string
          title: string
          type: "single" | "multiple_with_quantity"
          is_required: boolean
          category_ids: string[]
          created_at: string
        }
        Insert: {
          id?: string
          restaurant_id?: string
          title: string
          type?: "single" | "multiple_with_quantity"
          is_required?: boolean
          category_ids?: string[]
          created_at?: string
        }
        Update: {
          id?: string
          restaurant_id?: string
          title?: string
          type?: "single" | "multiple_with_quantity"
          is_required?: boolean
          category_ids?: string[]
          created_at?: string
        }
      }
      variation_options: {
        Row: {
          id: string
          variation_group_id: string
          group_id?: string | null
          name: string
          price_adjustment: number
          price: number
          base_price: number | null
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
          created_at?: string
        }
      }
      orders: {
        Row: {
          id: string
          restaurant_id: string
          customer_name: string
          customer_phone: string
          mode: "sur_place" | "livraison" | "en_route" | "a_emporter"
          table_number: string | null
          delivery_zone: string | null
          delivery_address: string | null
          pickup_time: string | null
          delivery_fee: number
          subtotal: number
          total: number
          payment_method: string | null
          instructions: string | null
          status: string
          guest_token: string
          created_at: string
        }
        Insert: {
          id?: string
          restaurant_id?: string
          customer_name: string
          customer_phone: string
          mode: "sur_place" | "livraison" | "en_route" | "a_emporter"
          table_number?: string | null
          delivery_zone?: string | null
          delivery_address?: string | null
          pickup_time?: string | null
          delivery_fee?: number
          subtotal: number
          total: number
          payment_method?: string | null
          instructions?: string | null
          status?: string
          guest_token?: string
          created_at?: string
        }
        Update: {
          id?: string
          restaurant_id?: string
          customer_name?: string
          customer_phone?: string
          mode?: "sur_place" | "livraison" | "en_route" | "a_emporter"
          table_number?: string | null
          delivery_zone?: string | null
          delivery_address?: string | null
          pickup_time?: string | null
          delivery_fee?: number
          subtotal?: number
          total?: number
          payment_method?: string | null
          instructions?: string | null
          status?: string
          guest_token?: string
          created_at?: string
        }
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
          p_table_number?: string
          p_delivery_zone?: string
          p_delivery_address?: string
          p_pickup_time?: string
          p_delivery_fee?: number
          p_payment_method?: string
          p_instructions?: string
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
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
