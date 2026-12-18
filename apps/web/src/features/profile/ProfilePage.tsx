import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/PageHeader';
import { ThemeToggle } from '@/components/ThemeToggle';

export function ProfilePage() {
  return (
    <>
      <PageHeader title="Profile & settings" />
      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>Choose light, dark, or follow your device setting.</CardDescription>
        </CardHeader>
        <ThemeToggle />
      </Card>
    </>
  );
}
