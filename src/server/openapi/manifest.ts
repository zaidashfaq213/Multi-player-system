/**
 * Side-effect imports of every Route Handler so their `openapi` metadata is registered when
 * /api/v1/openapi.json is built. Add new route modules here as they are created.
 */
import '@/app/api/v1/health/route';
import '@/app/api/v1/auth/register/route';
import '@/app/api/v1/auth/login/route';
import '@/app/api/v1/auth/refresh/route';
import '@/app/api/v1/auth/logout/route';
import '@/app/api/v1/auth/logout-all/route';
import '@/app/api/v1/auth/verify-email/route';
import '@/app/api/v1/auth/resend-verification/route';
import '@/app/api/v1/auth/forgot-password/route';
import '@/app/api/v1/auth/reset-password/route';
import '@/app/api/v1/auth/change-password/route';
import '@/app/api/v1/auth/me/route';
import '@/app/api/v1/auth/sessions/route';
import '@/app/api/v1/auth/sessions/[id]/route';
import '@/app/api/v1/users/me/route';
import '@/app/api/v1/users/me/avatar/route';
import '@/app/api/v1/users/[username]/route';
import '@/app/api/v1/clubs/route';
import '@/app/api/v1/admin/users/route';
import '@/app/api/v1/admin/users/[id]/route';
import '@/app/api/v1/admin/users/[id]/role/route';
import '@/app/api/v1/admin/users/[id]/sessions/route';
import '@/app/api/v1/admin/users/[id]/suspend/route';
import '@/app/api/v1/admin/users/[id]/ban/route';
import '@/app/api/v1/admin/users/[id]/restore/route';
import '@/app/api/v1/admin/users/[id]/verify-email/route';
import '@/app/api/v1/internal/maintenance/route';
// Milestone 2
import '@/app/api/v1/clubs/[letter]/route';
import '@/app/api/v1/clubs/[letter]/roster/[userId]/route';
import '@/app/api/v1/competitions/route';
import '@/app/api/v1/competitions/[slug]/route';
import '@/app/api/v1/competitions/[slug]/standings/route';
import '@/app/api/v1/competitions/[slug]/fixtures/route';
import '@/app/api/v1/competitions/[slug]/join/route';
import '@/app/api/v1/competitions/[slug]/leave/route';
import '@/app/api/v1/users/me/competitions/route';
import '@/app/api/v1/wallet/route';
import '@/app/api/v1/wallet/history/route';
import '@/app/api/v1/admin/competitions/route';
import '@/app/api/v1/admin/competitions/[id]/route';
import '@/app/api/v1/admin/competitions/[id]/transition/route';
import '@/app/api/v1/admin/competitions/[id]/fixtures/route';
import '@/app/api/v1/admin/competitions/[id]/fixtures/[matchId]/route';
import '@/app/api/v1/admin/competitions/[id]/transfer/route';
import '@/app/api/v1/admin/clubs/route';
import '@/app/api/v1/admin/clubs/[letter]/route';
import '@/app/api/v1/admin/users/[id]/wallet/route';
import '@/app/api/v1/admin/settings/route';
