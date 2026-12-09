import { getSupabaseClients } from '../config/supabase.js';
import { AppError, logger } from '../utils/logger.js';

export function createNotificationService(deps = {}) {
  const supabaseAdmin = deps.supabaseAdmin ?? getSupabaseClients().supabaseAdmin;
  const sseSubscribers = new Map(); // userId -> Set<ExpressResponse>

  function ensureConfigured() {
    if (!supabaseAdmin) {
      throw new AppError('Supabase is not configured', 503, 'SUPABASE_NOT_CONFIGURED');
    }
  }

  function subscribeSse(userId, res) {
    if (!sseSubscribers.has(userId)) {
      sseSubscribers.set(userId, new Set());
    }
    sseSubscribers.get(userId).add(res);

    return () => {
      const set = sseSubscribers.get(userId);
      if (set) {
        set.delete(res);
        if (set.size === 0) sseSubscribers.delete(userId);
      }
    };
  }

  function broadcastToUser(userId, eventName, payload) {
    const clients = sseSubscribers.get(userId);
    if (!clients || clients.size === 0) return;
    const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of clients) {
      try {
        res.write(frame);
      } catch {
        // Closed socket cleanup handled on 'close'
      }
    }
  }

  async function notifyOnce({
    userId,
    eventKey,
    type,
    title,
    message,
    relatedItemType = null,
    relatedItemId = null,
    relatedMatchId = null,
    metadata = {},
  }) {
    if (!supabaseAdmin || !userId || !eventKey) return null;

    try {
      const { data: existing } = await supabaseAdmin
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .eq('event_key', eventKey)
        .maybeSingle();

      if (existing) {
        return { notification: existing, created: false };
      }

      const { data: inserted, error } = await supabaseAdmin
        .from('notifications')
        .insert({
          user_id: userId,
          event_key: eventKey,
          type,
          title,
          message,
          related_item_type: relatedItemType,
          related_item_id: relatedItemId,
          related_match_id: relatedMatchId,
          metadata,
          is_read: false,
        })
        .select('*')
        .single();

      if (error) {
        logger.warn('Notification insert skipped/failed', { eventKey, error: error.message });
        return null;
      }

      broadcastToUser(userId, 'notification', inserted);
      return { notification: inserted, created: true };
    } catch (err) {
      logger.warn('Unexpected error creating notification', {
        eventKey,
        error: err instanceof Error ? err.message : String(err),
      });
      return null;
    }
  }

  async function listNotifications(userId, { unreadOnly = false, limit = 40 } = {}) {
    ensureConfigured();

    let query = supabaseAdmin
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (unreadOnly) {
      query = query.eq('is_read', false);
    }

    const { data: rows, error } = await query;
    if (error) {
      throw new AppError(`Failed to fetch notifications: ${error.message}`, 500, 'DB_ERROR');
    }

    const { data: unreadRows } = await supabaseAdmin
      .from('notifications')
      .select('id')
      .eq('user_id', userId)
      .eq('is_read', false);

    return {
      notifications: rows || [],
      unreadCount: (unreadRows || []).length,
    };
  }

  async function markAsRead(userId, notificationId) {
    ensureConfigured();

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('notifications')
      .select('*')
      .eq('id', notificationId)
      .eq('user_id', userId)
      .maybeSingle();

    if (fetchErr) throw new AppError(fetchErr.message, 500, 'DB_ERROR');
    if (!existing) throw new AppError('Notification not found', 404, 'NOT_FOUND');

    const { data: updated, error } = await supabaseAdmin
      .from('notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('id', notificationId)
      .eq('user_id', userId)
      .select('*')
      .single();

    if (error) throw new AppError(error.message, 500, 'DB_ERROR');
    return updated;
  }

  async function markAllAsRead(userId) {
    ensureConfigured();

    const { error } = await supabaseAdmin
      .from('notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('is_read', false);

    if (error) throw new AppError(error.message, 500, 'DB_ERROR');
    return { markedAllRead: true };
  }

  return {
    notifyOnce,
    listNotifications,
    markAsRead,
    markAllAsRead,
    subscribeSse,
    broadcastToUser,
  };
}
