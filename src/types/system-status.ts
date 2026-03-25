
export type SystemStatusValue = 'operational' | 'degraded' | 'maintenance';

export interface SystemStatus {
  status: SystemStatusValue;
  updatedAt: string; // ISO string date
}
