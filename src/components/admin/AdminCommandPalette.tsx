'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowUpRight,
  LogOut,
  MoonStar,
  Sparkles,
} from 'lucide-react';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { ADMIN_NAV_GROUPS } from '@/components/admin/admin-navigation';

interface AdminCommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onToggleTheme: () => void;
  onLogout: () => void;
}

export function AdminCommandPalette({ open, onOpenChange, onToggleTheme, onLogout }: AdminCommandPaletteProps) {
  const router = useRouter();

  const runAction = useCallback(
    (action: () => void) => {
      onOpenChange(false);
      action();
    },
    [onOpenChange]
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[12%] translate-y-0 gap-0 overflow-hidden rounded-2xl border-border/70 p-0 shadow-2xl sm:max-w-[560px]">
        <DialogTitle className="sr-only">Търсене в административния панел</DialogTitle>
        <Command
          className="bg-transparent [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted-foreground"
          loop
        >
          <CommandInput placeholder="Търси страница, функция или действие…" className="h-12 text-[15px]" />
          <CommandList className="max-h-[min(420px,60vh)] px-1.5 pb-2">
            <CommandEmpty className="py-10 text-sm text-muted-foreground">Няма намерени резултати.</CommandEmpty>

            {ADMIN_NAV_GROUPS.map((group) => (
              <CommandGroup key={group.id} heading={group.label}>
                {group.items.map((item) => (
                  <CommandItem
                    key={item.href}
                    value={`${item.label} ${item.description} ${item.keywords.join(' ')}`}
                    onSelect={() => runAction(() => router.push(item.href))}
                    className="group flex items-center gap-3 rounded-xl px-3 py-2.5 aria-selected:bg-primary/10 aria-selected:text-primary"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-muted-foreground transition-colors group-aria-selected:border-primary/30 group-aria-selected:bg-primary/10 group-aria-selected:text-primary">
                      <item.icon className="h-4 w-4" />
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-sm font-medium">{item.label}</span>
                      <span className="truncate text-xs text-muted-foreground">{item.description}</span>
                    </span>
                    <ArrowUpRight className="ml-auto h-4 w-4 shrink-0 opacity-0 transition-opacity group-aria-selected:opacity-60" />
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}

            <CommandSeparator className="my-1" />

            <CommandGroup heading="Действия">
              <CommandItem
                value="сайт website glaura отвори"
                onSelect={() => runAction(() => window.open('/', '_blank', 'noopener'))}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 aria-selected:bg-primary/10 aria-selected:text-primary"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80">
                  <ArrowUpRight className="h-4 w-4" />
                </span>
                <span className="text-sm font-medium">Отвори сайта в нов таб</span>
                <CommandShortcut>↗</CommandShortcut>
              </CommandItem>
              <CommandItem
                value="тема theme dark light смени"
                onSelect={() => runAction(onToggleTheme)}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 aria-selected:bg-primary/10 aria-selected:text-primary"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80">
                  <MoonStar className="h-4 w-4" />
                </span>
                <span className="text-sm font-medium">Смени темата</span>
              </CommandItem>
              <CommandItem
                value="изход logout sign out"
                onSelect={() => runAction(onLogout)}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-destructive aria-selected:bg-destructive/10 aria-selected:text-destructive"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-destructive/20 bg-destructive/5">
                  <LogOut className="h-4 w-4" />
                </span>
                <span className="text-sm font-medium">Изход от профила</span>
              </CommandItem>
            </CommandGroup>
          </CommandList>
          <div className="flex items-center justify-between border-t border-border/60 bg-muted/30 px-4 py-2 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Sparkles className="h-3 w-3 text-primary" />
              Glaura бърз достъп
            </span>
            <span className="flex items-center gap-3">
              <span>
                <kbd className="rounded border border-border/70 bg-background px-1.5 py-0.5 font-sans">↑↓</kbd> навигация
              </span>
              <span>
                <kbd className="rounded border border-border/70 bg-background px-1.5 py-0.5 font-sans">↵</kbd> отвори
              </span>
              <span>
                <kbd className="rounded border border-border/70 bg-background px-1.5 py-0.5 font-sans">esc</kbd> затвори
              </span>
            </span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
