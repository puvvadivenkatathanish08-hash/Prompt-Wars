import { createClient } from '@supabase/supabase-js';
import { env } from './env.js';
import { createLocalSqliteClients } from './localSqliteAdapter.js';

let adminClient = null;
let anonClient = null;
let dbMode = 'not_configured';
let localDbPath = null;

if (env.supabaseConfigured) {
  adminClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  anonClient = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
  dbMode = 'supabase_cloud';
} else if (env.NODE_ENV !== 'test') {
  const local = createLocalSqliteClients();
  adminClient = local.supabaseAdmin;
  anonClient = local.supabaseAnon;
  dbMode = local.mode;
  localDbPath = local.dbPath;
}

export function getSupabaseClients() {
  return {
    supabaseAdmin: adminClient,
    supabaseAnon: anonClient,
    isConfigured: Boolean(adminClient && anonClient),
    mode: dbMode,
    localDbPath,
  };
}

export async function checkSupabaseHealth(clients = getSupabaseClients()) {
  if (!clients.isConfigured) {
    return {
      configured: false,
      connected: false,
      mode: 'not_configured',
      status: 'not_configured',
      message: 'Configure SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY in server/.env',
    };
  }

  try {
    const { error } = await clients.supabaseAdmin
      .from('users')
      .select('id', { count: 'exact', head: true });

    if (error) {
      return {
        configured: true,
        connected: false,
        mode: clients.mode || dbMode,
        status: 'schema_or_connection_error',
        message: error.message,
      };
    }

    return {
      configured: true,
      connected: true,
      mode: clients.mode || dbMode,
      status: clients.mode === 'local_sqlite_fallback' ? 'local_sqlite_connected' : 'connected',
      message:
        clients.mode === 'local_sqlite_fallback'
          ? 'Connected to persistent local SQLite database (server/data/findmate.db)'
          : 'Supabase PostgreSQL and Auth reachable',
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      mode: clients.mode || dbMode,
      status: 'unreachable',
      message: err instanceof Error ? err.message : 'Unknown database error',
    };
  }
}
