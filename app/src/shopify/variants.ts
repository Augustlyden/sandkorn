import { graphql } from "./client.js";

export interface VariantValues {
  price: string;
  compareAtPrice: string | null;
}

const CURRENT_VARIANTS_QUERY = `
  query CurrentVariants($ids: [ID!]!) {
    nodes(ids: $ids) {
      ... on ProductVariant {
        id
        price
        compareAtPrice
      }
    }
  }
`;

export async function getCurrentVariantValues(
  ids: string[]
): Promise<Map<string, VariantValues>> {
  const unique = [...new Set(ids)];
  const result = new Map<string, VariantValues>();

  for (let i = 0; i < unique.length; i += 100) {
    const chunk = unique.slice(i, i + 100);
    const data = await graphql<{
      nodes: Array<{ id?: string; price?: string; compareAtPrice?: string | null } | null>;
    }>(CURRENT_VARIANTS_QUERY, { ids: chunk });

    for (const node of data.nodes) {
      if (node?.id && node.price !== undefined) {
        result.set(node.id, {
          price: node.price,
          compareAtPrice: node.compareAtPrice ?? null,
        });
      }
    }
  }
  return result;
}