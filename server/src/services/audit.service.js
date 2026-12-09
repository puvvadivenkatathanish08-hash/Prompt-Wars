import { getSupabaseClients } from '../config/supabase.js';
import { logger } from '../utils/logger.js';

export function createAuditService(supabaseAdmin = getSupabaseClients().supabaseAdmin) {
  async function logEvent({
    actorId = null,
    actorRole = null,
    action,
    resourceType,
    resourceId = null,
    ipAddress = null,
    userAgent = null,
    metadata = {},
  }) {
    if (!supabaseAdmin) {
      return;
    }

    try {
      const { error } = await supabaseAdmin.from('audit_logs').insert({
        actor_id: actorId,
        actor_role: actorRole,
        action,
        resource_type: resourceType,
        resource_id: resourceId ? String(resourceId) : null,
        ip_address: ipAddress,
        user_agent: userAgent,
        metadata,
      });

      if (error) {
        logger.warn('Failed to write audit log', { action, error: error.message });
      }
    } catch (err) {
      logger.warn('Unexpected audit log error', {
        action,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return { logEvent };
}
