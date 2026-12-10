export type ChangeField = "price" | "compareAtPrice";

export interface Change {
  productId: string;
  variantId: string;
  field: ChangeField;
  oldValue: string | null;
  newValue: string | null;
}