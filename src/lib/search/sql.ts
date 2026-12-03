import { sql, type SQL, type SQLWrapper } from "drizzle-orm";
import { SEARCH_RANK } from "@/lib/search/ranking";
import type { PreparedQuery } from "@/lib/search/types";

export function titlePredicateSql(title: SQLWrapper, query: PreparedQuery) {
  if (query.mode === "strict") {
    return sql<boolean>`lower(btrim(${title})) = ${query.normalized}`;
  }
  if (query.mode === "fuzzy") {
    return sql<boolean>`(
      ${title} ilike ${query.like}
      or similarity(lower(${title}), ${query.normalized}) >= ${query.fuzzyThreshold}
    )`;
  }
  return sql<boolean>`${title} ilike ${query.like}`;
}

/**
 * Combine title / metadata / body / optional FTS according to search mode.
 * Strict → title only. Contains → ILIKE paths (no prefix FTS). Fuzzy → title
 * similarity + contains on secondary fields.
 */
export function hitWhereSql(args: {
  title: SQLWrapper;
  metadata: SQL;
  body: SQL;
  query: PreparedQuery;
  fts?: SQL;
}) {
  const titlePred = titlePredicateSql(args.title, args.query);
  if (args.query.mode === "strict") {
    return titlePred;
  }
  if (args.query.mode === "contains") {
    return sql<boolean>`(
      ${titlePred}
      or ${args.metadata}
      or ${args.body}
    )`;
  }
  return sql<boolean>`(
    ${titlePred}
    or ${args.metadata}
    or ${args.body}
  )`;
}

export function matchScoreSql(args: {
  title: SQLWrapper;
  metadata: SQL;
  body: SQL;
  query: PreparedQuery;
}) {
  if (args.query.mode === "strict") {
    return sql<number>`case
      when lower(btrim(${args.title})) = ${args.query.normalized}
        then ${SEARCH_RANK.exactTitle}
      else 0
    end`.as("score");
  }

  if (args.query.mode === "fuzzy") {
    return sql<number>`greatest(
      case
        when lower(btrim(${args.title})) = ${args.query.normalized}
          then ${SEARCH_RANK.exactTitle}
        when lower(${args.title}) like ${args.query.prefixLike}
          then ${SEARCH_RANK.prefixTitle}
        when ${args.title} ilike ${args.query.like}
          then ${SEARCH_RANK.containsTitle}
        when similarity(lower(${args.title}), ${args.query.normalized}) >= ${args.query.fuzzyThreshold}
          then greatest(
            40,
            round(similarity(lower(${args.title}), ${args.query.normalized}) * 80)
          )
        else 0
      end,
      case when ${args.metadata} then ${SEARCH_RANK.metadata} else 0 end,
      case when ${args.body} then ${SEARCH_RANK.body} else 0 end
    )`.as("score");
  }

  return sql<number>`greatest(
    case
      when lower(${args.title}) = ${args.query.normalized} then ${SEARCH_RANK.exactTitle}
      when lower(${args.title}) like ${args.query.prefixLike} then ${SEARCH_RANK.prefixTitle}
      when ${args.title} ilike ${args.query.like} then ${SEARCH_RANK.containsTitle}
      else 0
    end,
    case when ${args.metadata} then ${SEARCH_RANK.metadata} else 0 end,
    case when ${args.body} then ${SEARCH_RANK.body} else 0 end
  )`.as("score");
}

export function jsonbFtsMatch(content: SQLWrapper, tsQuery: string) {
  return sql<boolean>`jsonb_to_tsvector(
    'simple',
    coalesce(${content}, '{}'::jsonb),
    '["string"]'::jsonb
  ) @@ to_tsquery('simple', ${tsQuery})`;
}

export function jsonbDocTextAgg(content: SQLWrapper) {
  return sql<string | null>`(
    select string_agg(value #>> '{}', ' ')
    from jsonb_path_query(${content}, '$.**.text') as value
  )`;
}

export function jsonbPromptTextAgg(content: SQLWrapper) {
  return sql<string | null>`(
    select string_agg(value #>> '{}', ' ')
    from jsonb_path_query(${content}, '$.**.prompt') as value
  )`;
}

export function snippetAroundSql(column: SQLWrapper, query: PreparedQuery, maxLength = 140) {
  return sql<string | null>`case
    when ${column} is null or btrim(${column}) = '' then null
    when position(${query.firstToken} in lower(${column})) > 0 then
      substring(
        ${column}
        from greatest(1, position(${query.firstToken} in lower(${column})) - 40)
        for ${maxLength}
      )
    else null
  end`;
}
