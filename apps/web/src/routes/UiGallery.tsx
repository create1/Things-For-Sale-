import { useState } from 'react';
import { Bell, Inbox, MessageSquare, Plus, Trash2 } from 'lucide-react';
import {
  AttentionRow,
  Banner,
  Button,
  Card,
  Chip,
  ConfirmDialog,
  CopyField,
  EmptyState,
  IconButton,
  Input,
  ItemCard,
  Menu,
  MessageBubble,
  MoneyInput,
  PlatformPill,
  Popover,
  Select,
  Sheet,
  Skeleton,
  Stat,
  StatusPill,
  Switch,
  Tabs,
  Textarea,
  useToast,
  type Status,
} from '../ui';

const STATUSES: Status[] = [
  'live',
  'queued',
  'publishing',
  'error',
  'ended',
  'manual',
  'needs_removal',
  'sold',
  'pending',
  'draft',
  'ready',
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-h2 font-semibold">{title}</h2>
      <div className="flex flex-wrap items-start gap-3">{children}</div>
    </section>
  );
}

/** Dev-only component gallery (spec T-014): every component, both themes via the toggle. */
export function UiGallery() {
  const toast = useToast();
  const [title, setTitle] = useState('Herman Miller Aeron chair');
  const [cents, setCents] = useState<number | null>(45000);
  const [chip, setChip] = useState(true);
  const [sw, setSw] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [sheet, setSheet] = useState(false);
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-8 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-h1 font-bold">UI components</h1>
        <Button
          variant="secondary"
          onClick={() => document.documentElement.classList.toggle('dark')}
        >
          Toggle theme
        </Button>
      </div>
      <Section title="Buttons">
        <Button>Publish everywhere</Button>
        <Button variant="secondary">Save draft</Button>
        <Button variant="ghost">Cancel</Button>
        <Button variant="danger" icon={<Trash2 aria-hidden className="size-5" />}>
          Delete
        </Button>
        <Button loading>Publishing</Button>
        <Button size="sm">Small</Button>
        <IconButton aria-label="Add item">
          <Plus aria-hidden />
        </IconButton>
      </Section>
      <Section title="Fields">
        <div className="grid w-full gap-4 sm:grid-cols-2">
          <Input
            label="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxChars={80}
            helper="Brand, model, item type first"
          />
          <MoneyInput
            label="Price"
            cents={cents}
            onCents={setCents}
            helper={cents === null ? 'Enter a price' : `${cents} cents`}
          />
          <Input label="Email" type="email" error="Enter a valid email" defaultValue="sam@" />
          <Select
            label="Condition"
            options={[
              { value: 'used_good', label: 'Used – good' },
              { value: 'new', label: 'New' },
            ]}
          />
          <Textarea label="Description" defaultValue="Works great. Pickup in Mission District." />
        </div>
      </Section>
      <Section title="Pills & chips">
        {STATUSES.map((s) => (
          <StatusPill key={s} status={s} />
        ))}
        <PlatformPill platform="ebay" name="eBay" auto status="live" />
        <PlatformPill platform="facebook" name="Facebook" auto={false} status="manual" />
        <Chip selected={chip} onClick={() => setChip(!chip)}>
          Unread
        </Chip>
        <Chip onRemove={() => toast({ title: 'Removed tag' })}>furniture</Chip>
      </Section>
      <Section title="Cards">
        <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-3">
          <ItemCard
            title="Herman Miller Aeron chair, size B, fully loaded"
            priceCents={45000}
            platforms={[
              { id: 'ebay', live: true },
              { id: 'facebook', live: false },
            ]}
          />
          <Skeleton variant="card" />
          <Card className="p-4">
            <Stat
              label="Sold this month"
              value="$1,240"
              delta={{ text: '+18% vs last month', positive: true }}
            />
          </Card>
        </div>
      </Section>
      <Section title="Feedback">
        <div className="flex w-full flex-col gap-2">
          <Banner
            tone="warning"
            action={
              <Button size="sm" variant="secondary">
                Reconnect
              </Button>
            }
          >
            eBay needs you to sign in again.
          </Banner>
          <Banner tone="info">You’re offline. Changes will sync when you’re back.</Banner>
          <Banner tone="danger">Publishing to Etsy failed.</Banner>
        </div>
        <Button
          variant="secondary"
          onClick={() =>
            toast({
              tone: 'success',
              title: 'Marked sold everywhere',
              action: { label: 'Undo', onClick: () => {} },
            })
          }
        >
          Show toast
        </Button>
      </Section>
      <Section title="Messages">
        <div className="flex w-full flex-col gap-3">
          <MessageBubble direction="in" body="Is this still available?" at="2:14 PM" />
          <MessageBubble
            direction="out"
            body="Yes! Pickup works any evening this week."
            at="2:16 PM"
            status="sent"
            auto
          />
          <MessageBubble
            direction="out"
            body="Does 6pm work?"
            at="2:20 PM"
            status="failed"
            onRetry={() => {}}
          />
          <Skeleton variant="bubble" />
        </div>
      </Section>
      <Section title="Rows">
        <Card className="w-full divide-y divide-border">
          <AttentionRow
            icon={<MessageSquare />}
            text="Buyers waiting for a reply"
            count={3}
            href="#"
          />
          <AttentionRow
            icon={<Bell />}
            text="Remove from Facebook (sold)"
            action={<Button size="sm">Done</Button>}
          />
        </Card>
        <div className="w-full">
          <CopyField label="Title" value={title} />
        </div>
      </Section>
      <Section title="Overlays">
        <Button variant="danger" onClick={() => setConfirm(true)}>
          Delete item…
        </Button>
        <Button variant="secondary" onClick={() => setSheet(true)}>
          Open sheet
        </Button>
        <Menu
          trigger={<Button variant="secondary">Menu</Button>}
          items={[
            { label: 'Edit', onSelect: () => {} },
            { label: 'Delete', onSelect: () => {}, danger: true },
          ]}
        />
        <Popover trigger={<Button variant="ghost">What’s Manual?</Button>}>
          Manual platforms have no API: we prepare everything, you paste it.
        </Popover>
        <ConfirmDialog
          open={confirm}
          onOpenChange={setConfirm}
          title="Delete this item?"
          description="Its messages and sale history will be deleted too."
          confirmLabel="Delete"
          destructive
          typeToConfirm="delete"
          onConfirm={() => setConfirm(false)}
        />
        <Sheet open={sheet} onOpenChange={setSheet} title="Filters">
          <Switch label="Needs reply only" checked={sw} onCheckedChange={setSw} />
        </Sheet>
      </Section>
      <Section title="Tabs, switch, empty">
        <div className="w-full">
          <Tabs
            label="Item sections"
            tabs={[
              { value: 'details', label: 'Details', content: <p>Details</p> },
              { value: 'platforms', label: 'Platforms', content: <p>Platforms</p> },
            ]}
          />
          <Switch
            label="Auto-reply to “Is this available?”"
            description="Only while the item is live"
            checked={sw}
            onCheckedChange={setSw}
          />
          <EmptyState
            icon={<Inbox />}
            text="No messages yet. They’ll show up here from every platform."
            action={<Button>Add an item</Button>}
          />
        </div>
      </Section>
    </main>
  );
}
