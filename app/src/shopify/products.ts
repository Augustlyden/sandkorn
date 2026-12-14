import { graphql } from "./client.js";

export interface Variant {
  id: string;
  title: string;
  price: string;            
  compareAtPrice: string | null;
  inventoryItemId: string;
}

export interface Product {
  id: string;
  title: string;
  tags: string[];
  productType: string;
  variants: Variant[];
}

export interface StockLevel {
  locationId: string;
  locationName: string;
  available: number;
}

export interface Variant {
  id: string;
  title: string;
  price: string;
  compareAtPrice: string | null;
  inventoryItemId: string;
  tracked: boolean;
  stock: StockLevel[];
}

const QUERY = `
  query Products($filter: String) {
    products(first: 50, query: $filter) {
      nodes {
        id
        title
        tags
        productType
        variants(first: 50) {
          nodes {
            id
            title
            price
            compareAtPrice
            inventoryItem {
              id
              tracked
              inventoryLevels(first: 5) {
                nodes {
                  location { id name }
                  quantities(names: ["available"]) { name quantity }
                }
              }
            }
          }
        }
      }
    }
  }
`;

export async function fetchProducts(tag?: string): Promise<Product[]> {
  const data = await graphql<any>(QUERY, { filter: tag ? `tag:${tag}` : null });

  return data.products.nodes.map((p: any): Product => ({
    id: p.id,
    title: p.title,
    tags: p.tags,
    productType: p.productType,
    variants: p.variants.nodes.map((v: any): Variant => ({
      id: v.id,
      title: v.title,
      price: v.price,
      compareAtPrice: v.compareAtPrice,
      inventoryItemId: v.inventoryItem.id,
        tracked: v.inventoryItem.tracked,
        stock: v.inventoryItem.inventoryLevels.nodes.flatMap((level: any) => {
          const available = level.quantities.find((q: any) => q.name === "available");
          return available
            ? [{
                locationId: level.location.id,
                locationName: level.location.name,
                available: available.quantity,
              }]
            : [];
        }),
    })),  
  }));
}