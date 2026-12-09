import { getSupabaseClients } from '../config/supabase.js';
import { AppError, logger } from '../utils/logger.js';

export function createAgentService(deps = {}) {
  const supabaseAdmin = deps.supabaseAdmin ?? getSupabaseClients().supabaseAdmin;
  const geminiService = deps.geminiService;
  const matchingService = deps.matchingService;
  const notificationService = deps.notificationService;
  const queueService = deps.queueService;

  function ensureConfigured() {
    if (!supabaseAdmin) {
      throw new AppError('Supabase is not configured', 503, 'SUPABASE_NOT_CONFIGURED');
    }
  }

  async function writeAgentLog({
    stage,
    agentName,
    itemType = null,
    lostItemId = null,
    foundItemId = null,
    matchId = null,
    message,
    status = 'success',
    metadata = {},
  }) {
    if (!supabaseAdmin) return null;
    try {
      const { data } = await supabaseAdmin
        .from('agent_logs')
        .insert({
          stage,
          agent_name: agentName,
          item_type: itemType,
          lost_item_id: lostItemId,
          found_item_id: foundItemId,
          match_id: matchId,
          message,
          status,
          metadata,
        })
        .select('*')
        .single();
      return data || null;
    } catch (err) {
      logger.warn('Failed to write agent log', {
        agentName,
        error: err instanceof Error ? err.message : String(err),
      });
      return null;
    }
  }

  async function processReportWorkflow({ itemType, itemId }) {
    ensureConfigured();

    const table = itemType === 'lost' ? 'lost_items' : 'found_items';
    const { data: itemRow, error } = await supabaseAdmin
      .from(table)
      .select('*')
      .eq('id', itemId)
      .maybeSingle();

    if (error || !itemRow) {
      throw new AppError('Item report not found for agent processing', 404, 'ITEM_NOT_FOUND');
    }

    try {
      // Step 1: Ensure AI Analysis is complete
      if (!itemRow.ai_analyzed_at && geminiService) {
        await geminiService.analyzeAndPersistItem({ itemType, itemId });
      }

      // Step 2: Candidate Retrieval & Hybrid Match Scoring
      const matchResult = matchingService
        ? await matchingService.runMatchingForItem({ itemType, itemId })
        : { evaluatedCount: 0, matches: [] };

      // Step 3: Deduplicated Match Notifications & Next-Action Recommendation
      let notificationsSent = 0;
      for (const match of matchResult.matches) {
        const [{ data: lostRow }, { data: foundRow }] = await Promise.all([
          supabaseAdmin.from('lost_items').select('id, user_id, title').eq('id', match.lost_item_id).maybeSingle(),
          supabaseAdmin.from('found_items').select('id, user_id, title').eq('id', match.found_item_id).maybeSingle(),
        ]);

        const scorePct = Math.round(Number(match.confidence_score));

        if (lostRow?.user_id && notificationService) {
          const res = await notificationService.notifyOnce({
            userId: lostRow.user_id,
            eventKey: `match_detected:${match.id}:${lostRow.user_id}`,
            type: 'match_detected',
            title: `Potential Match Found (${scorePct}% confidence)`,
            message: `FindMate Recovery Agent found a potential match for "${lostRow.title}". Review the match breakdown and complete ownership verification.`,
            relatedItemType: 'lost',
            relatedItemId: lostRow.id,
            relatedMatchId: match.id,
            metadata: { confidenceScore: scorePct, classification: match.classification },
          });
          if (res?.created) notificationsSent += 1;
        }

        if (foundRow?.user_id && notificationService) {
          const res = await notificationService.notifyOnce({
            userId: foundRow.user_id,
            eventKey: `match_detected:${match.id}:${foundRow.user_id}`,
            type: 'match_detected',
            title: `Potential Match for Found Item (${scorePct}% confidence)`,
            message: `FindMate Recovery Agent linked a lost item report to "${foundRow.title}". Ownership verification is required before handover.`,
            relatedItemType: 'found',
            relatedItemId: foundRow.id,
            relatedMatchId: match.id,
            metadata: { confidenceScore: scorePct, classification: match.classification },
          });
          if (res?.created) notificationsSent += 1;
        }

        await writeAgentLog({
          stage: 'notification',
          agentName: 'Notification Agent',
          itemType,
          lostItemId: match.lost_item_id,
          foundItemId: match.found_item_id,
          matchId: match.id,
          message: `Notification Agent ensured deduplicated match alerts for ${scorePct}% confidence match.`,
          status: 'success',
          metadata: {
            confidenceScore: scorePct,
            recommendedNextAction: 'ownership_verification',
          },
        });
      }

      if (notificationService && itemRow.user_id) {
        notificationService.broadcastToUser(itemRow.user_id, 'agent_update', {
          itemType,
          itemId,
          matchesFound: matchResult.matches.length,
        });
      }

      return {
        itemType,
        itemId,
        evaluatedCount: matchResult.evaluatedCount,
        matchesFound: matchResult.matches.length,
        notificationsSent,
      };
    } catch (err) {
      await writeAgentLog({
        stage: 'error',
        agentName: 'Recovery Agent',
        itemType,
        lostItemId: itemType === 'lost' ? itemId : null,
        foundItemId: itemType === 'found' ? itemId : null,
        message: `Recovery Agent encountered an error: ${err instanceof Error ? err.message : String(err)}`,
        status: 'error',
      });
      throw err;
    }
  }

  if (queueService) {
    queueService.registerHandler('agent.processReport', processReportWorkflow);
  }

  function enqueueReportProcessing({ itemType, itemId }) {
    if (queueService) {
      return queueService.enqueue('agent.processReport', { itemType, itemId }, { maxRetries: 2 });
    }
    return processReportWorkflow({ itemType, itemId });
  }

  async function triggerForUser(user, itemType, itemId) {
    ensureConfigured();
    const table = itemType === 'lost' ? 'lost_items' : 'found_items';
    const { data: item } = await supabaseAdmin
      .from(table)
      .select('id, user_id')
      .eq('id', itemId)
      .maybeSingle();

    if (!item) throw new AppError('Item report not found', 404, 'ITEM_NOT_FOUND');
    if (item.user_id !== user.id && user.role !== 'admin') {
      throw new AppError('Only the report owner or an admin can trigger the Recovery Agent', 403, 'FORBIDDEN');
    }

    return enqueueReportProcessing({ itemType, itemId });
  }

  async function listAgentLogs(user, { itemType, itemId, matchId, limit = 50 } = {}) {
    ensureConfigured();

    let query = supabaseAdmin
      .from('agent_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (itemType && itemId) {
      const col = itemType === 'lost' ? 'lost_item_id' : 'found_item_id';
      query = query.eq(col, itemId);
    }
    if (matchId) {
      query = query.eq('match_id', matchId);
    }

    const { data: rows, error } = await query;
    if (error) throw new AppError(`Failed to load agent logs: ${error.message}`, 500, 'DB_ERROR');

    if (user.role === 'admin') {
      return rows || [];
    }

    // Scope non-admin users to logs belonging to their own lost/found items
    const [{ data: myLost }, { data: myFound }] = await Promise.all([
      supabaseAdmin.from('lost_items').select('id').eq('user_id', user.id),
      supabaseAdmin.from('found_items').select('id').eq('user_id', user.id),
    ]);

    const myLostIds = new Set((myLost || []).map((r) => r.id));
    const myFoundIds = new Set((myFound || []).map((r) => r.id));

    return (rows || []).filter(
      (log) =>
        (log.lost_item_id && myLostIds.has(log.lost_item_id)) ||
        (log.found_item_id && myFoundIds.has(log.found_item_id))
    );
  }

  return {
    writeAgentLog,
    processReportWorkflow,
    enqueueReportProcessing,
    triggerForUser,
    listAgentLogs,
  };
}
