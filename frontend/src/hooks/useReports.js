import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import api from '@/lib/api';

export function useReports(startDate, endDate) {
    const activeShop = useSelector((state) => state.shops.activeShop);

    const { data = null, isLoading: loading, refetch } = useQuery({
        queryKey: ['reports', activeShop?.id, startDate, endDate],
        queryFn: async () => {
            const [salesRes, stockRes, profitRes, gstRes] = await Promise.all([
                api.get('/reports/sales', { params: { shopId: activeShop.id, startDate, endDate } }),
                api.get('/reports/stock', { params: { shopId: activeShop.id } }),
                api.get('/reports/profit', { params: { shopId: activeShop.id, startDate, endDate } }),
                api.get('/reports/gst', { params: { shopId: activeShop.id, startDate, endDate } })
            ]);

            return {
                ...salesRes.data,
                ...profitRes.data,
                ...gstRes.data,
                summary: {
                    ...salesRes.data.summary,
                    ...profitRes.data.summary,
                    ...gstRes.data.summary
                },
                stockData: stockRes.data.stockData,
                stockSummary: stockRes.data.summary
            };
        },
        enabled: !!activeShop?.id,
    });

    return { data, loading, refetch };
}

