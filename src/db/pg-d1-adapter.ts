import { pool } from './index.ts';

function convertPlaceholders(sqlQuery: string): string {
  let out = '';
  let paramIdx = 0;
  let inSingleQuote = false;

  for (let i = 0; i < sqlQuery.length; i += 1) {
    const ch = sqlQuery[i];
    if (ch === "'") {
      out += ch;
      if (inSingleQuote && sqlQuery[i + 1] === "'") {
        out += "'";
        i += 1;
      } else {
        inSingleQuote = !inSingleQuote;
      }
      continue;
    }
    if (ch === '?' && !inSingleQuote) {
      paramIdx += 1;
      out += `$${paramIdx}`;
      continue;
    }
    out += ch;
  }
  return out;
}

function isManagedDdlOrPragma(sqlQuery: string): boolean {
  const trimmed = sqlQuery.trim().toUpperCase();
  return (
    trimmed.startsWith('PRAGMA ') ||
    trimmed.startsWith('CREATE TABLE ') ||
    trimmed.startsWith('ALTER TABLE ') ||
    trimmed.startsWith('CREATE UNIQUE INDEX ') ||
    trimmed.startsWith('CREATE INDEX ')
  );
}

export function createPgD1Adapter() {
  function makeStatement(rawQuery: string, boundParams: unknown[] = []) {
    const cleanParams = boundParams.map((v) => (v === undefined ? null : v));

    async function executeQuery(expectRows: boolean) {
      if (isManagedDdlOrPragma(rawQuery)) {
        return {
          results: [] as Record<string, unknown>[],
          success: true,
          meta: { last_row_id: 0, changes: 0 },
        };
      }

      let pgSql = convertPlaceholders(rawQuery);
      const isRoomEventInsert =
        /^\s*INSERT\s+INTO\s+room_events\b/i.test(pgSql) && !/\bRETURNING\b/i.test(pgSql);
      if (isRoomEventInsert) {
        pgSql = `${pgSql.replace(/;\s*$/, '')} RETURNING id`;
      }

      try {
        const res = await pool.query(pgSql, cleanParams);
        const lastRowId =
          isRoomEventInsert && res.rows[0] && res.rows[0].id !== undefined
            ? Number(res.rows[0].id)
            : 0;
        return {
          results: expectRows ? (res.rows as Record<string, unknown>[]) : [],
          success: true,
          meta: {
            last_row_id: lastRowId,
            changes: Number(res.rowCount || 0),
          },
        };
      } catch (error) {
        console.error('Database query failed:', error);
        throw new Error('Error en la consulta de base de datos.', { cause: error });
      }
    }

    return {
      bind(...values: unknown[]) {
        return makeStatement(rawQuery, values);
      },
      async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
        const out = await executeQuery(true);
        const row = out.results[0];
        if (!row) return null;
        if (colName) return (row[colName] ?? null) as T | null;
        return row as T;
      },
      async run() {
        return executeQuery(false);
      },
      async all<T = Record<string, unknown>>() {
        const out = await executeQuery(true);
        return {
          results: out.results as T[],
          success: true,
          meta: out.meta,
        };
      },
    };
  }

  return {
    prepare(query: string) {
      return makeStatement(query);
    },
    async batch(statements: Array<{ run: () => Promise<unknown> }>) {
      const results = [];
      for (const st of statements) {
        results.push(await st.run());
      }
      return results;
    },
    async exec(query: string) {
      if (isManagedDdlOrPragma(query)) {
        return { count: 0 };
      }
      try {
        await pool.query(query);
        return { count: 1 };
      } catch (error) {
        console.error('Database exec failed:', error);
        throw new Error('Error ejecutando operación en la base de datos.', { cause: error });
      }
    },
  };
}
