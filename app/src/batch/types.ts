export type ChangeField = "price";

export interface Change {
  productId: string;
  variantId: string;
  field: ChangeField;
  oldValue: string;
  newValue: string;
}