import { useState, useCallback } from 'react';
import { useDispatch } from 'react-redux';
import { setUser } from '@/store/slices/authSlice';
import api from '@/lib/api';

export function useProfile() {
    const dispatch = useDispatch();
    const [profile, setProfile] = useState(null);
    const [roles, setRoles] = useState([]);
    const [loading, setLoading] = useState(false);

    const fetchProfile = useCallback(async () => {
        setLoading(true);
        try {
            const { data } = await api.get('/auth/me');
            setProfile({
                full_name: data.name || data.email.split('@')[0],
                email: data.email,
                id: data.id,
                role: data.role,
                createdAt: data.createdAt
            });
            setRoles([data.role.toLowerCase()]);
        }
        catch (error) {
            console.error('Error fetching profile:', error);
        }
        finally {
            setLoading(false);
        }
    }, []);

    const updateProfile = async (updates) => {
        try {
            const { data } = await api.put('/auth/update-profile', {
                name: updates.full_name,
                email: updates.email
            });
            if (data?.user) {
                dispatch(setUser(data.user));
            }
            await fetchProfile();
            return data;
        }
        catch (error) {
            console.error('Error updating profile:', error);
            throw error;
        }
    };

    const changePassword = async (currentPassword, newPassword) => {
        try {
            const { data } = await api.post('/auth/change-password', {
                currentPassword,
                newPassword
            });
            return data;
        }
        catch (error) {
            console.error('Error changing password:', error);
            throw error;
        }
    };

    return {
        profile,
        roles,
        loading,
        fetchProfile,
        updateProfile,
        changePassword,
    };
}
