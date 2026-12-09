import { env } from '../config/env.js';
import { getSupabaseClients } from '../config/supabase.js';
import {
  signAppToken,
  signDemoResetToken,
  verifyDemoResetToken,
} from '../utils/jwt.js';
import { AppError } from '../utils/logger.js';

export function toPublicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    phone: row.phone || null,
    preferredContact: row.preferred_contact || 'in_app_chat',
    avatarUrl: row.avatar_url || null,
    isActive: Boolean(row.is_active),
    lastLoginAt: row.last_login_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createAuthService(deps = {}) {
  const defaultClients = getSupabaseClients();
  const supabaseAdmin = deps.supabaseAdmin ?? defaultClients.supabaseAdmin;
  const supabaseAnon = deps.supabaseAnon ?? defaultClients.supabaseAnon;
  const auditService = deps.auditService;
  const config = deps.env ?? env;

  function ensureConfigured() {
    if (!supabaseAdmin || !supabaseAnon) {
      throw new AppError(
        'Supabase is not configured. Add SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY to server/.env and apply SQL migrations.',
        503,
        'SUPABASE_NOT_CONFIGURED'
      );
    }
  }

  async function resolveSupabaseUserId(accessToken) {
    if (!supabaseAdmin) return null;
    try {
      const { data, error } = await supabaseAdmin.auth.getUser(accessToken);
      if (error || !data?.user) return null;
      return data.user.id;
    } catch {
      return null;
    }
  }

  async function getUserProfileById(userId) {
    ensureConfigured();
    const { data, error } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      throw new AppError(`Failed to load user profile: ${error.message}`, 500, 'DB_ERROR');
    }

    return toPublicUser(data);
  }

  async function register({ fullName, email, password, phone, preferredContact }, reqMeta = {}) {
    ensureConfigured();

    const normalizedEmail = email.trim().toLowerCase();

    const { data: existing } = await supabaseAdmin
      .from('users')
      .select('id')
      .eq('email', normalizedEmail)
      .maybeSingle();

    if (existing) {
      throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
    }

    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: normalizedEmail,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
      },
    });

    if (authError) {
      const msg = authError.message || 'Unable to create user account';
      if (msg.toLowerCase().includes('already') || msg.toLowerCase().includes('registered')) {
        throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
      }
      throw new AppError(msg, 400, 'REGISTRATION_FAILED');
    }

    const authUser = authData.user;
    if (!authUser) {
      throw new AppError('Account creation did not return a user record', 500, 'REGISTRATION_FAILED');
    }

    // Role is strictly enforced server-side as 'user' on self-registration
    const { data: profileRow, error: profileError } = await supabaseAdmin
      .from('users')
      .upsert(
        {
          id: authUser.id,
          email: normalizedEmail,
          full_name: fullName,
          role: 'user',
          phone: phone || null,
          preferred_contact: preferredContact || 'in_app_chat',
          is_active: true,
          last_login_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();

    if (profileError) {
      await supabaseAdmin.auth.admin.deleteUser(authUser.id).catch(() => {});
      throw new AppError(`Failed to store user profile: ${profileError.message}`, 500, 'DB_ERROR');
    }

    const user = toPublicUser(profileRow);
    const token = signAppToken(user, config.effectiveJwtSecret, config.JWT_EXPIRES_IN);

    if (auditService) {
      await auditService.logEvent({
        actorId: user.id,
        actorRole: user.role,
        action: 'auth.register',
        resourceType: 'users',
        resourceId: user.id,
        ipAddress: reqMeta.ipAddress,
        userAgent: reqMeta.userAgent,
      });
    }

    return { token, user };
  }

  async function login({ email, password }, reqMeta = {}) {
    ensureConfigured();

    const normalizedEmail = email.trim().toLowerCase();

    const { data: signInData, error: signInError } = await supabaseAnon.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });

    if (signInError || !signInData?.user) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    let profileRow = null;
    const { data: fetchedProfile, error: profileError } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('id', signInData.user.id)
      .maybeSingle();

    if (profileError) {
      throw new AppError(`Failed to verify user profile: ${profileError.message}`, 500, 'DB_ERROR');
    }

    if (!fetchedProfile) {
      // Backfill profile if created directly via Supabase Auth dashboard
      const fallbackName =
        signInData.user.user_metadata?.full_name || normalizedEmail.split('@')[0];
      const { data: created, error: createErr } = await supabaseAdmin
        .from('users')
        .insert({
          id: signInData.user.id,
          email: normalizedEmail,
          full_name: fallbackName,
          role: 'user',
          is_active: true,
          last_login_at: new Date().toISOString(),
        })
        .select('*')
        .single();
      if (createErr) {
        throw new AppError(`Profile synchronization error: ${createErr.message}`, 500, 'DB_ERROR');
      }
      profileRow = created;
    } else {
      profileRow = fetchedProfile;
    }

    if (!profileRow.is_active) {
      throw new AppError(
        'Your account has been suspended. Please contact an administrator.',
        403,
        'ACCOUNT_INACTIVE'
      );
    }

    const { data: updatedRow } = await supabaseAdmin
      .from('users')
      .update({ last_login_at: new Date().toISOString() })
      .eq('id', profileRow.id)
      .select('*')
      .single();

    const user = toPublicUser(updatedRow || profileRow);
    const token = signAppToken(user, config.effectiveJwtSecret, config.JWT_EXPIRES_IN);

    if (auditService) {
      await auditService.logEvent({
        actorId: user.id,
        actorRole: user.role,
        action: 'auth.login',
        resourceType: 'users',
        resourceId: user.id,
        ipAddress: reqMeta.ipAddress,
        userAgent: reqMeta.userAgent,
      });
    }

    return {
      token,
      supabaseAccessToken: signInData.session?.access_token || null,
      user,
    };
  }

  async function logout(user, reqMeta = {}) {
    if (auditService && user) {
      await auditService.logEvent({
        actorId: user.id,
        actorRole: user.role,
        action: 'auth.logout',
        resourceType: 'users',
        resourceId: user.id,
        ipAddress: reqMeta.ipAddress,
        userAgent: reqMeta.userAgent,
      });
    }
    return { loggedOut: true };
  }

  async function updateProfile(userId, updates, reqMeta = {}) {
    ensureConfigured();

    const payload = {};
    if (updates.fullName !== undefined) payload.full_name = updates.fullName;
    if (updates.phone !== undefined) payload.phone = updates.phone || null;
    if (updates.preferredContact !== undefined) payload.preferred_contact = updates.preferredContact;
    if (updates.avatarUrl !== undefined) payload.avatar_url = updates.avatarUrl || null;

    const { data, error } = await supabaseAdmin
      .from('users')
      .update(payload)
      .eq('id', userId)
      .select('*')
      .single();

    if (error) {
      throw new AppError(`Failed to update profile: ${error.message}`, 500, 'DB_ERROR');
    }

    const user = toPublicUser(data);

    if (auditService) {
      await auditService.logEvent({
        actorId: user.id,
        actorRole: user.role,
        action: 'auth.profile_updated',
        resourceType: 'users',
        resourceId: user.id,
        ipAddress: reqMeta.ipAddress,
        userAgent: reqMeta.userAgent,
        metadata: { updatedFields: Object.keys(payload) },
      });
    }

    return user;
  }

  async function changePassword(user, { currentPassword, newPassword }, reqMeta = {}) {
    ensureConfigured();

    const { error: verifyErr } = await supabaseAnon.auth.signInWithPassword({
      email: user.email,
      password: currentPassword,
    });

    if (verifyErr) {
      throw new AppError('Current password is incorrect', 400, 'INVALID_CURRENT_PASSWORD');
    }

    const { error: updateErr } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
      password: newPassword,
    });

    if (updateErr) {
      throw new AppError(`Failed to update password: ${updateErr.message}`, 500, 'PASSWORD_UPDATE_FAILED');
    }

    if (auditService) {
      await auditService.logEvent({
        actorId: user.id,
        actorRole: user.role,
        action: 'auth.password_changed',
        resourceType: 'users',
        resourceId: user.id,
        ipAddress: reqMeta.ipAddress,
        userAgent: reqMeta.userAgent,
      });
    }

    return { updated: true };
  }

  async function forgotPassword({ email }, reqMeta = {}) {
    ensureConfigured();

    const normalizedEmail = email.trim().toLowerCase();
    const { data: userRow } = await supabaseAdmin
      .from('users')
      .select('id, email, role, is_active')
      .eq('email', normalizedEmail)
      .maybeSingle();

    // Always avoid user enumeration in response message
    const genericMessage =
      'If an account exists for that email, password reset instructions have been issued.';

    if (!userRow || !userRow.is_active) {
      return { sent: true, demoMode: config.demoPasswordResetEnabled, message: genericMessage };
    }

    // Attempt Supabase email reset (works when SMTP is configured)
    await supabaseAnon.auth
      .resetPasswordForEmail(normalizedEmail, {
        redirectTo: `${config.CLIENT_URL}/login?mode=reset`,
      })
      .catch(() => {});

    let demoResetToken = null;
    if (config.demoPasswordResetEnabled) {
      demoResetToken = signDemoResetToken(userRow, config.effectiveJwtSecret);
    }

    if (auditService) {
      await auditService.logEvent({
        actorId: userRow.id,
        actorRole: userRow.role,
        action: 'auth.forgot_password',
        resourceType: 'users',
        resourceId: userRow.id,
        ipAddress: reqMeta.ipAddress,
        userAgent: reqMeta.userAgent,
        metadata: { demoMode: Boolean(demoResetToken) },
      });
    }

    return {
      sent: true,
      demoMode: Boolean(demoResetToken),
      ...(demoResetToken ? { demoResetToken } : {}),
      message: demoResetToken
        ? 'Demo reset token generated (SMTP not required in demo mode).'
        : genericMessage,
    };
  }

  async function resetPassword({ token, newPassword }, reqMeta = {}) {
    ensureConfigured();

    let userId = null;

    if (config.demoPasswordResetEnabled) {
      try {
        const payload = verifyDemoResetToken(token, config.effectiveJwtSecret);
        userId = payload.sub;
      } catch {
        // Fall through to Supabase recovery token check
      }
    }

    if (!userId) {
      userId = await resolveSupabaseUserId(token);
    }

    if (!userId) {
      throw new AppError('Invalid or expired password reset token', 400, 'INVALID_RESET_TOKEN');
    }

    const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      password: newPassword,
    });

    if (error) {
      throw new AppError(`Password reset failed: ${error.message}`, 400, 'PASSWORD_RESET_FAILED');
    }

    if (auditService) {
      await auditService.logEvent({
        actorId: userId,
        action: 'auth.password_reset',
        resourceType: 'users',
        resourceId: userId,
        ipAddress: reqMeta.ipAddress,
        userAgent: reqMeta.userAgent,
      });
    }

    return { reset: true };
  }

  return {
    register,
    login,
    logout,
    getUserProfileById,
    resolveSupabaseUserId,
    updateProfile,
    changePassword,
    forgotPassword,
    resetPassword,
  };
}
