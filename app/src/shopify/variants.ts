import { graphql } from "./client.js";

export interface VariantValues {
  price: string;
  compareAtPrice: string | null;
}

export interface ProductValues {
  tags: string[];
  productType: string;
}

const CURRENT_VARIANTS_QUERY = `
  query CurrentVariants($ids: [ID!]!) {
    nodes(ids: $ids) {
      ... on ProductVariant { id price compareAtPrice }
    }
  }
`;

const CURRENT_PRODUCTS_QUERY = `
  query CurrentProducts($ids: [ID!]!) {
    nodes(ids: $ids) {
      ... on Product { id tags productType }
    }
  }
`;

async function fetchNodes<T extends { id?: string }>(
  query: string,
  ids: string[]
): Promise<T[]> {
  const unique = [...new Set(ids)];
  const found: T[] = [];
  for (let i = 0; i < unique.length; i += 100) {
    const data = await graphql<{ nodes: Array<T | null> }>(query, {
      ids: unique.slice(i, i + 100),
    });
    for (const node of data.nodes) {
      if (node?.id) found.push(node);
    }
  }
  return found;
}

export async function getCurrentVariantValues(
  ids: string[]
): Promise<Map<string, VariantValues>> {
  const nodes = await fetchNodes<{ id: string; price: string; compareAtPrice: string | null }>(
    CURRENT_VARIANTS_QUERY,
    ids
  );
  return new Map(
    nodes.map((n) => [n.id, { price: n.price, compareAtPrice: n.compareAtPrice ?? null }])
  );
}

export async function getCurrentProductValues(
  ids: string[]
): Promise<Map<string, ProductValues>> {
  const nodes = await fetchNodes<{ id: string; tags: string[]; productType: string }>(
    CURRENT_PRODUCTS_QUERY,
    ids
  );
  return new Map(nodes.map((n) => [n.id, { tags: n.tags, productType: n.productType }]));
}