import type { Meta, StoryObj } from '@storybook/react-vite';
import { CircleAlertIcon, CircleCheckIcon, InfoIcon, SendIcon, TriangleAlertIcon } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from './alert';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from './alert-dialog';
import { Badge } from './badge';
import { Button } from './button';
import { Card } from './card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './dialog';
import { Input } from './input';
import { Label } from './label';
import { NativeSelect } from './native-select';
import { Skeleton } from './skeleton';
import { Spinner } from './spinner';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './table';

// Every primitive in every state DESIGN.md names (D-116). Hover and focus: use the toolbar's pseudo
// states or Tab; axe runs on each story (preview.ts).
const meta: Meta = { title: 'Primitives' };
export default meta;
type Story = StoryObj;

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex flex-wrap items-center gap-4 border-b border-border py-4">
    <p className="w-40 text-sm text-muted-foreground">{label}</p>
    {children}
  </div>
);

export const Buttons: Story = {
  render: () => (
    <div>
      <Row label="Primary, 48 px">
        <Button size="lg">
          <SendIcon aria-hidden="true" />
          Send
        </Button>
        <Button size="lg" unavailable aria-disabled="true" aria-describedby="why">
          <SendIcon aria-hidden="true" />
          Send
        </Button>
        <p id="why" className="text-sm text-muted-foreground">
          To send: add recipients, a sender name and a message.
        </p>
      </Row>
      <Row label="Primary, loading">
        <Button size="lg" aria-disabled="true">
          <Spinner />
          Starting…
        </Button>
      </Row>
      <Row label="Secondary, 40 px">
        <Button variant="outline">Preview and test</Button>
        <Button variant="outline" unavailable aria-disabled="true">
          Preview and test
        </Button>
      </Row>
      <Row label="Small, 32 px">
        <Button variant="outline" size="sm">
          Previous
        </Button>
        <Button variant="outline" size="sm" unavailable aria-disabled="true">
          Next
        </Button>
      </Row>
      <Row label="Quiet">
        <Button variant="ghost" size="sm">
          Rename
        </Button>
      </Row>
      <Row label="Link">
        <Button variant="link">Sign out</Button>
      </Row>
    </div>
  ),
};

export const Chips: Story = {
  render: () => (
    <Row label="Status chips">
      <Badge variant="neutral">Draft</Badge>
      <Badge variant="progress">Sending</Badge>
      <Badge variant="success">
        <CircleCheckIcon aria-hidden="true" />
        Sent
      </Badge>
      <Badge variant="warning">
        <TriangleAlertIcon aria-hidden="true" />
        Sent with problems
      </Badge>
      <Badge variant="danger">
        <CircleAlertIcon aria-hidden="true" />
        Halted
      </Badge>
    </Row>
  ),
};

export const Notes: Story = {
  render: () => (
    <div className="grid max-w-xl gap-4">
      <Alert variant="info">
        <InfoIcon aria-hidden="true" />
        <AlertTitle>Test environment</AlertTitle>
        <AlertDescription>Postman only sends to addresses on this environment's allowlist.</AlertDescription>
      </Alert>
      <Alert variant="success">
        <CircleCheckIcon aria-hidden="true" />
        <AlertDescription>Test sent to officer@example.gov.sg at 10:53 am SGT, using row 2.</AlertDescription>
      </Alert>
      <Alert variant="warning">
        <TriangleAlertIcon aria-hidden="true" />
        <AlertDescription>12 bounced. What each means is below.</AlertDescription>
      </Alert>
      <Alert variant="danger" role="alert" tabIndex={-1}>
        <CircleAlertIcon aria-hidden="true" />
        <AlertTitle>We couldn't start sending. Nothing was sent.</AlertTitle>
        <AlertDescription>Postman is busy or had a problem. Try again in a minute.</AlertDescription>
      </Alert>
    </div>
  ),
};

export const Fields: Story = {
  render: () => (
    <div className="grid max-w-md gap-6">
      <div>
        <Label htmlFor="f1">Sender name</Label>
        <Input id="f1" defaultValue="Ministry of Health" className="mt-1" />
      </div>
      <div>
        <Label htmlFor="f2">Replies go to</Label>
        <p id="f2-error" className="mt-1 text-sm font-semibold text-danger">
          Enter an email address in the format name@example.com.
        </p>
        <Input id="f2" defaultValue="ops@moh" aria-invalid="true" aria-describedby="f2-error" className="mt-1" />
      </div>
      <div>
        <Label htmlFor="f3">Subject</Label>
        <Input id="f3" defaultValue="Your free flu jab is ready" readOnly className="mt-1" />
      </div>
      <div>
        <Label htmlFor="f4">Status</Label>
        <NativeSelect id="f4" className="mt-1" defaultValue="all">
          <option value="all">All</option>
          <option value="attention">Needs attention</option>
          <option value="draft">Draft</option>
        </NativeSelect>
      </div>
    </div>
  ),
};

export const Tables: Story = {
  render: () => (
    <Card className="max-w-2xl overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Status</TableHead>
            <TableHead>What it means</TableHead>
            <TableHead className="text-right">Count</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell className="font-semibold">Delivered</TableCell>
            <TableCell>The recipient's email provider accepted it.</TableCell>
            <TableCell className="text-right font-semibold">4,790</TableCell>
          </TableRow>
          <TableRow className="[&>td]:bg-warning-muted">
            <TableCell className="font-semibold">Bounced</TableCell>
            <TableCell>The address doesn't exist or the mailbox refused it.</TableCell>
            <TableCell className="text-right font-semibold">12</TableCell>
          </TableRow>
          <TableRow>
            <TableCell className="font-semibold text-muted-foreground">Failed</TableCell>
            <TableCell className="text-muted-foreground">Postman couldn't send it.</TableCell>
            <TableCell className="text-right text-muted-foreground">0</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </Card>
  ),
};

export const CardsAndLoading: Story = {
  name: 'Card, skeleton, spinner',
  render: () => (
    <div className="grid max-w-md gap-4">
      <Card className="p-6">On card paper: running text never sits on the grain.</Card>
      <div role="status" aria-label="Loading" className="grid gap-2">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-4 w-full" />
      </div>
      <p className="inline-flex items-center gap-2">
        <Spinner />
        Checking rows…
      </p>
    </div>
  ),
};

export const DialogSheet: Story = {
  name: 'Dialog',
  render: () => (
    <Dialog open>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rename campaign</DialogTitle>
          <DialogDescription>Only you see this name.</DialogDescription>
        </DialogHeader>
        <Label htmlFor="d1">Campaign name</Label>
        <Input id="d1" defaultValue="Flu jab reminder, Oct 2026" />
        <DialogFooter>
          <Button variant="outline">Cancel</Button>
          <Button>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
};

export const ConfirmSheet: Story = {
  name: 'Alert dialog',
  render: () => (
    <AlertDialog open>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
          <AlertDialogDescription>Your latest changes haven't been saved.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel size="lg">Stay on this page</AlertDialogCancel>
          <AlertDialogAction size="lg">Leave anyway</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  ),
};

// The focus-visible ring on each kind of control (DESIGN.md: 2 px navy, 2 px offset). Each story focuses
// its control on load; Tab in the canvas moves it.
const focused = (render: () => React.ReactElement): Story => ({
  render: () => <div className="flex flex-wrap items-center gap-4 p-4">{render()}</div>,
  play: async ({ canvasElement }) => canvasElement.querySelector<HTMLElement>('[data-focus]')?.focus(),
});
export const FocusPrimary = focused(() => (
  <Button size="lg" data-focus>
    <SendIcon aria-hidden="true" />
    Send
  </Button>
));
export const FocusSecondary = focused(() => (
  <Button variant="outline" data-focus>
    Preview and test
  </Button>
));
export const FocusUnavailable = focused(() => (
  <Button size="lg" unavailable aria-disabled="true" data-focus>
    <SendIcon aria-hidden="true" />
    Send
  </Button>
));
export const FocusInput = focused(() => (
  <div>
    <Label htmlFor="ff">Sender name</Label>
    <Input id="ff" data-focus className="mt-1" defaultValue="Ministry of Health" />
  </div>
));
export const FocusLink = focused(() => (
  <a href="#campaign" data-focus className="text-foreground underline decoration-input underline-offset-[0.2em]">
    Flu jab reminder, Oct 2026
  </a>
));
export const HoverAndPressed: Story = {
  name: 'Hover and pressed',
  render: () => (
    <Row label="Use the pointer: hover fills, press moves 1 px down">
      <Button size="lg">Send</Button>
      <Button variant="outline">Preview and test</Button>
      <Button variant="ghost" size="sm">
        Rename
      </Button>
    </Row>
  ),
};
