
'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { Separator } from './separator';
import { Toggle } from './toggle';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './tooltip';

const Toolbar = React.forwardRef<
    HTMLDivElement,
    React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
    <div
        ref={ref}
        className={cn('relative flex items-center gap-1 rounded-t-lg border-b bg-background p-1.5', className)}
        {...props}
    />
));
Toolbar.displayName = 'Toolbar';

const ToolbarButton = React.forwardRef<
    React.ElementRef<typeof Toggle>,
    React.ComponentPropsWithoutRef<typeof Toggle> & { tooltip?: string }
>(({ className, tooltip, ...props }, ref) => {
    return (
        <TooltipProvider>
            <Tooltip>
                <TooltipTrigger asChild>
                    <Toggle ref={ref} className={cn('h-8 w-8 p-1.5', className)} {...props} />
                </TooltipTrigger>
                {tooltip && <TooltipContent>{tooltip}</TooltipContent>}
            </Tooltip>
        </TooltipProvider>
    );
});
ToolbarButton.displayName = 'ToolbarButton';

const ToolbarSeparator = React.forwardRef<
    React.ElementRef<typeof Separator>,
    React.ComponentPropsWithoutRef<typeof Separator>
>(({ className, ...props }, ref) => (
    <Separator ref={ref} orientation="vertical" className={cn('mx-1 h-7', className)} {...props} />
));
ToolbarSeparator.displayName = 'ToolbarSeparator';

export { Toolbar, ToolbarButton, ToolbarSeparator };
