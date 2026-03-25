
'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Download } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: Array<string>;
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export function PWAInstallButton() {
  const [installPromptEvent, setInstallPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      const typedEvent = event as BeforeInstallPromptEvent;
      setInstallPromptEvent(typedEvent);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!installPromptEvent) {
       toast({
        title: "Инсталацията не е налична",
        description: "Приложението може вече да е инсталирано или браузърът ви не поддържа тази функция.",
        variant: "default",
      });
      return;
    }
    await installPromptEvent.prompt();
    const { outcome } = await installPromptEvent.userChoice;
    if (outcome === 'accepted') {
      toast({ title: "Успех!", description: "Приложението беше инсталирано успешно." });
    } else {
      toast({ title: "Инсталацията е отменена", description: "Можете да инсталирате приложението по-късно.", variant: 'default' });
    }
    setInstallPromptEvent(null);
  };

  return (
    <Button onClick={handleInstallClick} className="w-full sm:w-auto">
      <Download className="mr-2 h-4 w-4" />
      Инсталирай приложението
    </Button>
  );
}
