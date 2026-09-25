import { Container } from '@/components/layout/container';
import { Stack } from '@/components/layout/stack';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

/**
 * Development preview of the UI primitives.
 *
 * Not linked from anywhere. Exists so every token and component can
 * be seen at a glance, and so a reviewer can toggle their OS theme
 * and confirm both colour schemes render correctly.
 *
 * Safe to keep long-term; safe to delete once a real design system
 * page exists. This route has no layout of its own beyond Container.
 */
export default function UiPreviewPage() {
  return (
    <Container className="py-12">
      <Stack gap="lg">
        <header>
          <h1 className="text-3xl font-semibold tracking-tight">UI preview</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Development-only preview of Eventra&apos;s design primitives. Toggle your OS theme to
            check both colour schemes.
          </p>
        </header>

        <section>
          <h2 className="mb-3 text-lg font-medium">Buttons</h2>
          <Stack gap="sm">
            <Stack direction="row" gap="sm">
              <Button>Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="danger">Danger</Button>
            </Stack>
            <Stack direction="row" gap="sm">
              <Button size="sm">Small</Button>
              <Button size="md">Medium</Button>
              <Button size="lg">Large</Button>
            </Stack>
            <Stack direction="row" gap="sm">
              <Button disabled>Disabled</Button>
              <Button loading>Loading</Button>
              <Button variant="secondary" loading>
                Saving
              </Button>
            </Stack>
          </Stack>
        </section>

        <section>
          <h2 className="mb-3 text-lg font-medium">Inputs</h2>
          <Stack gap="md" className="max-w-md">
            <Input placeholder="Email address" type="email" />
            <Input placeholder="Password" type="password" />
            <Input placeholder="Invalid input" invalid defaultValue="not-an-email" />
            <Input placeholder="Disabled" disabled />
          </Stack>
        </section>

        <section>
          <h2 className="mb-3 text-lg font-medium">Badges</h2>
          <Stack direction="row" gap="sm" className="flex-wrap">
            <Badge>Default</Badge>
            <Badge variant="muted">Muted</Badge>
            <Badge variant="primary">Primary</Badge>
            <Badge variant="success">Success</Badge>
            <Badge variant="danger">Danger</Badge>
          </Stack>
        </section>

        <section>
          <h2 className="mb-3 text-lg font-medium">Cards</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Card className="p-6">
              <Stack gap="sm">
                <h3 className="font-semibold">Afrobeats Night</h3>
                <p className="text-muted-foreground text-sm">
                  Eko Hotel &middot; Sat, 15 Nov &middot; 19:00
                </p>
                <Stack direction="row" gap="sm" className="flex-wrap">
                  <Badge variant="muted">Parties</Badge>
                  <Badge variant="muted">afrobeats</Badge>
                </Stack>
              </Stack>
            </Card>
            <Card className="p-6">
              <Stack gap="sm">
                <h3 className="font-semibold">Lagos Jazz Festival</h3>
                <p className="text-muted-foreground text-sm">
                  Freedom Park &middot; Fri, 20 Dec &middot; 18:30
                </p>
                <Stack direction="row" gap="sm" className="flex-wrap">
                  <Badge variant="muted">Concerts</Badge>
                  <Badge variant="muted">jazz</Badge>
                </Stack>
              </Stack>
            </Card>
          </div>
        </section>

        <footer className="text-muted-foreground border-t border-border pt-6 text-xs">
          Development tool. Not linked from anywhere in the app.
        </footer>
      </Stack>
    </Container>
  );
}
