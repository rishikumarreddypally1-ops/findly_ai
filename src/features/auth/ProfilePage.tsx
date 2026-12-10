import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Save, ShieldCheck, UserCircle2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { useAuth, type UserProfile } from '@/features/auth/AuthContext';
import { apiRequest } from '@/lib/apiClient';

export function ProfilePage() {
  const { user, profile, profileError, refreshProfile } = useAuth();

  const [fullName, setFullName] = useState('');
  const [campusId, setCampusId] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName ?? '');
      setCampusId(profile.campusId ?? '');
      setAvatarUrl(profile.avatarUrl ?? '');
    }
  }, [profile]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSavedNotice(null);

    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      await apiRequest<{ profile: UserProfile }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: fullName.trim(),
          campusId: campusId.trim() || undefined,
          avatarUrl: avatarUrl.trim() || null,
        }),
      });
      await refreshProfile();
      setSavedNotice('Profile updated securely.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        badge={
          profile?.profileComplete ? (
            <Badge tone="emerald">Profile Complete</Badge>
          ) : (
            <Badge tone="amber">Profile Incomplete — Add Name</Badge>
          )
        }
        title="Your Profile"
        description="Manage your campus display details. Account email and role permissions are strictly managed on the server."
      />

      {profileError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{profileError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Profile Details"
            subtitle="Visible to verified recovery counterparts only when needed"
            action={<UserCircle2 className="h-5 w-5 text-indigo-400" />}
          />
          <CardBody>
            {error && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{error}</span>
              </div>
            )}

            {savedNotice && (
              <div
                role="status"
                className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-200"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
                <span>{savedNotice}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="profile-email" className="block text-xs font-medium text-slate-300">
                  Authenticated Email
                </label>
                <input
                  id="profile-email"
                  type="email"
                  disabled
                  value={profile?.email ?? user?.email ?? ''}
                  className="mt-1.5 w-full rounded-xl border border-navy-700 bg-navy-950/60 px-3.5 py-2.5 text-sm text-slate-400 cursor-not-allowed"
                />
              </div>

              <div>
                <label htmlFor="profile-name" className="block text-xs font-medium text-slate-300">
                  Full Name *
                </label>
                <input
                  id="profile-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="mt-1.5 w-full rounded-xl border border-navy-600 bg-navy-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-campus-id"
                  className="block text-xs font-medium text-slate-300"
                >
                  Campus / Student ID (optional)
                </label>
                <input
                  id="profile-campus-id"
                  type="text"
                  maxLength={40}
                  value={campusId}
                  onChange={(e) => setCampusId(e.target.value)}
                  placeholder="e.g. STU-2026-0412"
                  className="mt-1.5 w-full rounded-xl border border-navy-600 bg-navy-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-avatar"
                  className="block text-xs font-medium text-slate-300"
                >
                  Avatar Image URL (optional)
                </label>
                <input
                  id="profile-avatar"
                  type="url"
                  maxLength={500}
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="https://..."
                  className="mt-1.5 w-full rounded-xl border border-navy-600 bg-navy-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                />
              </div>

              <Button type="submit" variant="primary" disabled={saving}>
                <Save className="h-4 w-4" />
                {saving ? 'Saving...' : 'Save Profile'}
              </Button>
            </form>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Account Security"
            action={<ShieldCheck className="h-5 w-5 text-indigo-400" />}
          />
          <CardBody className="space-y-3 text-xs text-slate-300">
            <div className="flex items-center justify-between rounded-xl bg-navy-950/70 border border-navy-800 px-3.5 py-2.5">
              <span className="text-slate-400">Account Role</span>
              <Badge tone="indigo">{profile?.role ?? 'user'}</Badge>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-navy-950/70 border border-navy-800 px-3.5 py-2.5">
              <span className="text-slate-400">Member Since</span>
              <span>
                {profile?.createdAt
                  ? new Date(profile.createdAt).toLocaleDateString()
                  : '—'}
              </span>
            </div>
            <p className="leading-relaxed text-slate-400 pt-1">
              Role privileges and email identity are enforced by PostgreSQL triggers and Supabase
              Auth and cannot be modified from the browser.
            </p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
