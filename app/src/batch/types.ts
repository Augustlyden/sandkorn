export type ChangeField = "price" | "compareAtPrice" | "tags" | "productType" | "inventory";

export interface Change {
  productId: string;
  variantId: string | null; 
  field: ChangeField;
  oldValue: string | null;
  newValue: string | null;
  inventoryItemId?: string; 
  locationId?: string;      
}

export type TagMode = "add" | "remove" | "replace";
export type StockMode = "set" | "increase" | "decrease";

export type BatchInput =
  | { kind: "price"; tag: string; percent: number }
  | { kind: "tags"; tag: string; mode: TagMode; value: string; replacement: string }
  | { kind: "productType"; tag: string; value: string }
  | { kind: "inventory"; tag: string; mode: StockMode; amount: number };
