
'use client';

import React from 'react';
import { collection, query, where, orderBy, getDocs, Timestamp } from 'firebase/firestore';
import { firestore } from '@/lib/firebase';
import { AlertTriangle, CheckCircle, Info, Megaphone } from "lucide-react";
import type { SiteAlert } from "@/types";
import { cn } from "@/lib/utils";

const alertTypeConfig = {
    important: {
        icon: <AlertTriangle />,
        gradient: "from-destructive/30 via-transparent to-transparent",
        iconColor: "text-destructive",
    },
    info: {
        icon: <Megaphone />,
        gradient: "from-primary/30 via-transparent to-transparent",
        iconColor: "text-primary",
    },
    success: {
        icon: <CheckCircle />,
        gradient: "from-green-500/30 via-transparent to-transparent",
        iconColor: "text-green-500",
    },
};

export function SiteAlertsDisplay() {
    const [alerts, setAlerts] = React.useState<SiteAlert[]>([]);
    const [isLoading, setIsLoading] = React.useState(true);

    const fetchAlerts = React.useCallback(async () => {
        setIsLoading(true);
        try {
            const alertsCollection = collection(firestore, 'siteAlerts');
            const q = query(alertsCollection, where('isActive', '==', true), orderBy('createdAt', 'desc'));
            const querySnapshot = await getDocs(q);
            const fetchedAlerts: SiteAlert[] = querySnapshot.docs.map(docSnap => ({
                id: docSnap.id,
                ...docSnap.data(),
                 createdAt: (docSnap.data().createdAt as Timestamp)?.toDate().toISOString() || new Date().toISOString(),
            } as SiteAlert));
            setAlerts(fetchedAlerts);
        } catch (error) {
            console.error("Error fetching active site alerts:", error);
        } finally {
            setIsLoading(false);
        }
    }, []);

    React.useEffect(() => {
        fetchAlerts();
    }, [fetchAlerts]);

    if (isLoading || alerts.length === 0) {
        return null;
    }

    return (
        <div className="space-y-4 my-8">
            {alerts.map((alert) => {
                const config = alertTypeConfig[alert.type] || alertTypeConfig.info;
                const messageItems = alert.message.split('\\n').map((item, index) => (
                    <li key={index} className="text-sm">{item}</li>
                ));

                return (
                    <div key={alert.id} className="relative w-full overflow-hidden rounded-xl p-[1px] animate-in fade-in-50 duration-700">
                        <div
                            className="absolute inset-[-100%] animate-[glowing-border_10s_linear_infinite] rounded-xl"
                            style={{
                                background: `conic-gradient(from 90deg at 50% 50%, hsl(var(--primary)) -20%, hsl(var(--accent)) 30%, hsl(var(--primary)) 80%, hsl(var(--primary)) 100%)`,
                                backgroundSize: '200% 200%'
                            }}
                            aria-hidden="true"
                        ></div>
                        <div className="relative flex items-start gap-4 rounded-xl bg-background p-4">
                           <div className="flex-shrink-0">
                                {React.cloneElement(config.icon, { className: cn("h-6 w-6", config.iconColor) })}
                           </div>
                           <div className="flex-1">
                               <h3 className="font-bold text-base text-foreground mb-1.5">{alert.title}</h3>
                               <ul className="list-disc pl-5 space-y-1.5 text-muted-foreground">
                                   {messageItems}
                               </ul>
                           </div>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
