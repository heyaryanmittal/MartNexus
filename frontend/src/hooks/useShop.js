import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { useAppSelector } from '@/store/hooks';

export function useShop() {
    const user = useAppSelector((state) => state.auth.user);
    const activeShop = useAppSelector((state) => state.shops.activeShop);

    const { data: shops = [], isLoading: loading, error, refetch } = useQuery({
        queryKey: ['shops', user?.id],
        queryFn: async () => {
            const { data } = await api.get('/shops');
            return data || [];
        },
        enabled: !!user?.id,
    });

    const shop = activeShop || (shops.length > 0 ? shops[0] : null);

    return { shop, shops, loading, error, fetchShop: refetch };
}
