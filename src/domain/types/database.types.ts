import type { Campaign } from "@/domain/types/campaign.types";
import type { Order, OrderItem } from "@/domain/types/order.types";
import type {
  Branch,
  CashMovement,
  CashShift,
  LayawayPayment,
  PosAuditLog,
  PosSale,
  PosSaleItem,
  StaffMember,
} from "@/domain/types/pos.types";
import type { Product } from "@/domain/types/product.types";
import type { InventoryPurchase } from "@/domain/types/purchase.types";

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type ProductRow = { [K in keyof Product]: Product[K] };
type InventoryPurchaseRow = {
  [K in keyof InventoryPurchase]: InventoryPurchase[K];
};
type CampaignRow = { [K in keyof Campaign]: Campaign[K] };
type OrderRow = { [K in keyof Order]: Order[K] };
type OrderItemRow = { [K in keyof OrderItem]: OrderItem[K] };
type BranchRow = { [K in keyof Branch]: Branch[K] };
type StaffMemberRow = { [K in keyof StaffMember]: StaffMember[K] };
type CashShiftRow = { [K in keyof CashShift]: CashShift[K] };
type PosSaleRow = { [K in keyof PosSale]: PosSale[K] };
type PosSaleItemRow = { [K in keyof PosSaleItem]: PosSaleItem[K] };
type LayawayPaymentRow = { [K in keyof LayawayPayment]: LayawayPayment[K] };
type CashMovementRow = { [K in keyof CashMovement]: CashMovement[K] };
type PosAuditLogRow = { [K in keyof PosAuditLog]: PosAuditLog[K] };

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "12";
  };
  public: {
    Tables: {
      products: {
        Row: ProductRow;
        Insert: Omit<ProductRow, "id" | "created_at" | "updated_at"> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Omit<ProductRow, "id" | "created_at" | "updated_at">>;
        Relationships: [];
      };
      inventory_purchases: {
        Row: InventoryPurchaseRow;
        Insert: Omit<InventoryPurchaseRow, "id" | "created_at"> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Omit<InventoryPurchaseRow, "id" | "created_at">>;
        Relationships: [
          {
            foreignKeyName: "inventory_purchases_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      campaigns: {
        Row: CampaignRow;
        Insert: Omit<CampaignRow, "id" | "created_at" | "updated_at"> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Omit<CampaignRow, "id" | "created_at" | "updated_at">>;
        Relationships: [];
      };
      orders: {
        Row: OrderRow;
        Insert: Omit<OrderRow, "id" | "folio" | "created_at" | "updated_at"> & {
          id?: string;
          folio?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<
          Omit<OrderRow, "id" | "folio" | "created_at" | "updated_at">
        >;
        Relationships: [];
      };
      order_items: {
        Row: OrderItemRow;
        Insert: Omit<OrderItemRow, "id" | "created_at"> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Omit<OrderItemRow, "id" | "created_at">>;
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      branches: {
        Row: BranchRow;
        Insert: Omit<BranchRow, "id" | "created_at" | "updated_at"> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Omit<BranchRow, "id" | "created_at" | "updated_at">>;
        Relationships: [];
      };
      staff_members: {
        Row: StaffMemberRow;
        Insert: Omit<StaffMemberRow, "id" | "created_at" | "updated_at"> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<
          Omit<StaffMemberRow, "id" | "created_at" | "updated_at">
        >;
        Relationships: [
          {
            foreignKeyName: "staff_members_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
        ];
      };
      cash_shifts: {
        Row: CashShiftRow;
        Insert: Omit<CashShiftRow, "id" | "opened_at"> & {
          id?: string;
          opened_at?: string;
        };
        Update: Partial<Omit<CashShiftRow, "id" | "opened_at">>;
        Relationships: [];
      };
      pos_sales: {
        Row: PosSaleRow;
        Insert: Omit<PosSaleRow, "id" | "folio" | "created_at" | "updated_at"> & {
          id?: string;
          folio?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<
          Omit<PosSaleRow, "id" | "folio" | "created_at" | "updated_at">
        >;
        Relationships: [];
      };
      pos_sale_items: {
        Row: PosSaleItemRow;
        Insert: Omit<PosSaleItemRow, "id" | "created_at"> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Omit<PosSaleItemRow, "id" | "created_at">>;
        Relationships: [
          {
            foreignKeyName: "pos_sale_items_sale_id_fkey";
            columns: ["sale_id"];
            isOneToOne: false;
            referencedRelation: "pos_sales";
            referencedColumns: ["id"];
          },
        ];
      };
      layaway_payments: {
        Row: LayawayPaymentRow;
        Insert: Omit<LayawayPaymentRow, "id" | "created_at"> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Omit<LayawayPaymentRow, "id" | "created_at">>;
        Relationships: [
          {
            foreignKeyName: "layaway_payments_sale_id_fkey";
            columns: ["sale_id"];
            isOneToOne: false;
            referencedRelation: "pos_sales";
            referencedColumns: ["id"];
          },
        ];
      };
      cash_movements: {
        Row: CashMovementRow;
        Insert: Omit<CashMovementRow, "id" | "created_at"> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Omit<CashMovementRow, "id" | "created_at">>;
        Relationships: [];
      };
      pos_audit_logs: {
        Row: PosAuditLogRow;
        Insert: Omit<PosAuditLogRow, "id" | "created_at"> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Omit<PosAuditLogRow, "id" | "created_at">>;
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      create_order_with_items: {
        Args: {
          p_customer_name: string;
          p_customer_email: string;
          p_customer_phone: string;
          p_shipping_method: string;
          p_shipping_zone: string | null;
          p_shipping_address: string | null;
          p_shipping_references: string | null;
          p_payment_method: string;
          p_items: Json;
          p_notes?: string;
        };
        Returns: {
          order_id: string;
          folio: string;
          total_amount: number;
        }[];
      };
      update_order_status: {
        Args: {
          p_order_id: string;
          p_new_status: string;
        };
        Returns: OrderRow;
      };
      register_inventory_purchase: {
        Args: {
          p_supplier_name: string;
          p_purchase_date: string;
          p_total_amount: number;
          p_quantity?: number | null;
          p_product_id?: string | null;
          p_notes?: string;
        };
        Returns: InventoryPurchaseRow;
      };
      create_pos_sale_atomic: {
        Args: {
          p_branch_id: string | null;
          p_shift_id: string | null;
          p_staff_id: string | null;
          p_staff_name: string;
          p_sale_type: string;
          p_customer_name: string;
          p_customer_phone: string;
          p_payment_method: string;
          p_amount_paid: number;
          p_layaway_percent: number | null;
          p_due_date: string | null;
          p_items: Json;
          p_notes?: string;
        };
        Returns: PosSaleRow;
      };
      add_layaway_payment_atomic: {
        Args: {
          p_sale_id: string;
          p_shift_id: string | null;
          p_staff_id: string | null;
          p_staff_name: string;
          p_amount: number;
          p_payment_method: string;
          p_notes?: string;
        };
        Returns: PosSaleRow;
      };
      cancel_pos_sale_atomic: {
        Args: {
          p_sale_id: string;
          p_reason: string;
          p_requested_by: string;
          p_authorized_by: string;
        };
        Returns: PosSaleRow;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
