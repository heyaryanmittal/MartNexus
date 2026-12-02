import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { useAppSelector } from '@/store/hooks';

export function useAuditLogs(filters = {}, page = 1, pageSize = 50) {
    const user = useAppSelector((state) => state.auth.user);

    const query = useQuery({
        queryKey: ['audit-logs', user?.id, filters, page, pageSize],
        queryFn: async () => {
            const { data } = await api.get('/auth/audit-logs', {
                params: {
                    ...filters,
                    page,
                    pageSize
                }
            });
            return data || { logs: [], totalCount: 0 };
        },
        enabled: !!user?.id,
    });

    const tablesQuery = useQuery({
        queryKey: ['audit-logs-tables', user?.id],
        queryFn: async () => {
            const { data } = await api.get('/auth/audit-logs-tables');
            return data || [];
        },
        enabled: !!user?.id,
    });

    return {
        logs: query.data?.logs || [],
        totalCount: query.data?.totalCount || 0,
        tableNames: tablesQuery.data || [],
        loading: query.isLoading,
        error: query.error,
        refetch: async () => {
            await Promise.all([query.refetch(), tablesQuery.refetch()]);
        },
    };
}
