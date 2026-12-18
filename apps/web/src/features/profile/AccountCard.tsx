import { LogOut, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useSession } from '@/features/auth/useAuth';
import { ApiError } from '@/services/apiClient';
import { logout } from '@/services/auth';
import { useDeleteAccount } from './api';

export function AccountCard() {
  const navigate = useNavigate();
  const { data: user } = useSession();
  const deleteAccount = useDeleteAccount();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const signOut = async (global: boolean) => {
    setSigningOut(true);
    try {
      await logout(global);
    } catch {
      toast.error('Could not sign out. Please try again.');
      setSigningOut(false);
    }
  };

  const onDelete = async () => {
    try {
      await deleteAccount.mutateAsync();
      // The Cognito user is gone, so only local tokens need clearing.
      await logout().catch(() => undefined);
      navigate('/login', {
        replace: true,
        state: { notice: 'Your account and data have been deleted.' },
      });
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : 'Could not delete your account. Please try again.',
      );
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Account</CardTitle>
        {user?.email && <CardDescription>Signed in as {user.email}</CardDescription>}
      </CardHeader>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => signOut(false)} disabled={signingOut}>
          <LogOut /> Sign out
        </Button>
        <Button variant="ghost" onClick={() => signOut(true)} disabled={signingOut}>
          Sign out of all devices
        </Button>
      </div>
      <div className="border-t pt-4">
        <h3 className="font-semibold text-destructive">Delete account</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Permanently deletes your profile, workouts, progress, records and AI conversations.
        </p>
        <Button variant="destructive" className="mt-3" onClick={() => setConfirmOpen(true)}>
          <Trash2 /> Delete my account
        </Button>
      </div>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Delete your account?"
        description="This permanently deletes all your FitCircle data and your login. It cannot be undone."
        confirmLabel="Delete forever"
        typeToConfirm="DELETE"
        destructive
        pending={deleteAccount.isPending}
        onConfirm={onDelete}
      />
    </Card>
  );
}
