export interface DashboardCounts {
	notes: number;
	projects: number;
	tasks: number;
	taskByStatus: Record<string, number>;
	taskByPriority: Record<string, number>;
}
