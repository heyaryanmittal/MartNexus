const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const emailService = require('../utils/emailService');
const prisma = require('../utils/prismaClient');

const router = express.Router();

const normalizeEmail = (email) => (typeof email === 'string' ? email.trim().toLowerCase() : '');

const generateOtp = () => crypto.randomInt(100000, 1000000).toString();

async function findUserByEmail(email) {
    const normalized = normalizeEmail(email);
    if (!normalized) return null;
    return prisma.user.findFirst({
        where: {
            email: {
                equals: normalized,
                mode: 'insensitive'
            }
        }
    });
}


router.post('/register', async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;
    if (!email || !password) {
        return res.status(400).json({ message: 'Email and password are required' });
    }
    
    // Validate strong password requirements: 8+ chars, lowercase, uppercase, number, and special character
    const isStrongPassword = 
        password.length >= 8 &&
        /[a-z]/.test(password) &&
        /[A-Z]/.test(password) &&
        /[0-9]/.test(password) &&
        /[^A-Za-z0-9]/.test(password);

    if (!isStrongPassword) {
        return res.status(400).json({ 
            message: 'Password is not strong enough. It must be at least 8 characters long and include uppercase, lowercase, digits, and special characters.' 
        });
    }

    try {
        const existingUser = await findUserByEmail(email);
        if (existingUser && existingUser.isVerified) {
            return res.status(400).json({ message: 'Email already registered. Please sign in.' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const otp = generateOtp();
        const otpExpires = new Date(Date.now() + 10 * 60000); 

        if (existingUser) {
            // Re-issue OTP for unverified accounts instead of stranding them with 400 Email already registered
            await prisma.user.update({
                where: { id: existingUser.id },
                data: {
                    email,
                    password: hashedPassword,
                    otp,
                    otpExpires,
                }
            });
        } else {
            await prisma.user.create({
                data: {
                    email,
                    password: hashedPassword,
                    otp,
                    otpExpires,
                    isVerified: false
                }
            });
        }

        const emailResult = await emailService.sendOTPEmail(email, otp);
        const emailSent = Boolean(emailResult && emailResult.success);
        if (!emailSent) {
            console.error('Failed to send OTP email during registration:', emailResult?.error);
        }

        return res.status(existingUser ? 200 : 201).json({
            message: emailSent
                ? 'Verification OTP sent to your email. Please check your inbox and spam folder.'
                : 'Account created, but we could not deliver the OTP email yet. Please use Resend OTP.',
            requiresVerification: true,
            email,
            emailSent
        });
    } catch (error) {
        console.error('Registration error:', error);
        if (error.code === 'P2002') {
            return res.status(400).json({ message: 'Email already registered. Please sign in.' });
        }
        res.status(500).json({ error: error.message, details: 'Database error or configuration issue' });
    }
});


router.post('/verify-otp', async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const otp = String(req.body?.otp || '').trim();
    if (!email || !otp) {
        return res.status(400).json({ message: 'Email and 6-digit OTP are required' });
    }

    try {
        const user = await findUserByEmail(email);
        if (!user) return res.status(404).json({ message: 'User not found' });

        if (user.isVerified) {
            return res.status(400).json({ message: 'Account is already verified. Please sign in.' });
        }

        if (!user.otp || user.otp !== otp || !user.otpExpires || new Date(user.otpExpires) < new Date()) {
            return res.status(400).json({ message: 'Invalid or expired OTP' });
        }

        const updatedUser = await prisma.user.update({
            where: { id: user.id },
            data: { email, isVerified: true, otp: null, otpExpires: null }
        });

        // Generate token for immediate login after verification
        const token = jwt.sign(
            { userId: updatedUser.id, id: updatedUser.id, role: updatedUser.role },
            process.env.JWT_SECRET,
            { expiresIn: '24h' }
        );

        res.json({ 
            message: 'Account verified successfully',
            token,
            userId: updatedUser.id,
            name: updatedUser.name || updatedUser.email.split('@')[0],
            role: updatedUser.role,
            email: updatedUser.email
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});



router.post('/resend-otp', async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    if (!email) {
        return res.status(400).json({ message: 'Email is required' });
    }
    try {
        const user = await findUserByEmail(email);
        if (!user) return res.status(404).json({ message: 'User not found' });
        if (user.isVerified) return res.status(400).json({ message: 'User already verified. Please sign in.' });

        const otp = generateOtp();
        const otpExpires = new Date(Date.now() + 10 * 60000); 

        await prisma.user.update({
            where: { id: user.id },
            data: { email, otp, otpExpires }
        });

        const emailResult = await emailService.sendOTPEmail(email, otp);
        if (!emailResult || !emailResult.success) {
            return res.status(502).json({
                message: 'Failed to send verification email. Please try again shortly.'
            });
        }

        res.json({ message: 'New OTP sent to your email. Please check inbox and spam folder.' });
    } catch (error) {
        console.error('Resend OTP error:', error);
        res.status(500).json({ error: error.message });
    }
});


router.post('/login', async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;
    if (!email || !password) {
        return res.status(400).json({ message: 'Email and password are required' });
    }
    try {
        const user = await findUserByEmail(email);
        if (!user) return res.status(400).json({ message: 'User not found' });

        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) return res.status(400).json({ message: 'Invalid credentials' });

        if (!user.isVerified) {
            const otp = generateOtp();
            const otpExpires = new Date(Date.now() + 10 * 60000);
            await prisma.user.update({
                where: { id: user.id },
                data: { otp, otpExpires }
            });
            await emailService.sendOTPEmail(user.email, otp);
            return res.status(400).json({
                message: 'Account not verified. We sent a fresh OTP to your email.',
                requiresVerification: true,
                email: user.email
            });
        }

        const token = jwt.sign(
            { userId: user.id, id: user.id, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: '24h' }
        );
        res.json({ token, userId: user.id, name: user.name || user.email.split('@')[0], role: user.role, email: user.email });

    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});


router.get('/me', require('../middleware/authMiddleware'), async (req, res) => {
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.user.userId || req.user.id },
            select: { id: true, name: true, email: true, isVerified: true, role: true, createdAt: true }
        });
        if (!user) return res.status(404).json({ message: 'User not found' });
        res.json({ ...user, name: user.name || user.email.split('@')[0] });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});


router.put('/update-profile', require('../middleware/authMiddleware'), async (req, res) => {
    const { name, email } = req.body || {};
    try {
        const user = await prisma.user.update({
            where: { id: req.user.userId || req.user.id },
            data: { name, email }
        });
        res.json({
            message: 'Profile updated successfully',
            user: {
                id: user.id,
                email: user.email,
                name: user.name || user.email.split('@')[0],
                role: user.role
            }
        });
    } catch (error) {
        if (error.code === 'P2002') {
            return res.status(400).json({ message: 'Email is already in use' });
        }
        res.status(500).json({ error: error.message });
    }
});


router.post('/change-password', require('../middleware/authMiddleware'), async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.user.userId || req.user.id }
        });

        if (!user) return res.status(404).json({ message: 'User not found' });

        const validPassword = await bcrypt.compare(currentPassword, user.password);
        if (!validPassword) return res.status(400).json({ message: 'Current password is incorrect' });

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        await prisma.user.update({
            where: { id: user.id },
            data: { password: hashedPassword }
        });

        
        const userName = user.name || user.email.split('@')[0];
        const changeDetails = {
            ipAddress: req.ip || req.connection.remoteAddress || 'Unknown',
            userAgent: req.get('user-agent') || 'Unknown device'
        };

        
        emailService.sendPasswordChangeEmail(user.email, userName, changeDetails)
            .catch(err => console.error('Failed to send password change email:', err));

        res.json({ message: 'Password changed successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});


router.post('/forgot-password', async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    try {
        const user = await findUserByEmail(email);
        if (!user) {
            return res.json({ message: 'If an account exists with this email, a reset code has been sent.' });
        }

        const otp = generateOtp();
        const resetTokenExpires = new Date(Date.now() + 3600000); // 1 hour

        await prisma.user.update({
            where: { id: user.id },
            data: { resetToken: otp, resetTokenExpires }
        });

        await emailService.sendForgotPasswordEmail(user.email, otp);

        res.json({ message: 'If an account exists with this email, a reset code has been sent.' });
    } catch (error) {
        console.error('Forgot password error:', error);
        res.status(500).json({ error: error.message });
    }
});


router.post('/reset-password', async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const otp = String(req.body?.otp || '').trim();
    const newPassword = req.body?.newPassword;
    try {
        const user = await prisma.user.findFirst({
            where: {
                email: { equals: email, mode: 'insensitive' },
                resetToken: otp,
                resetTokenExpires: { gt: new Date() }
            }
        });

        if (!user) {
            return res.status(400).json({ message: 'Invalid or expired OTP' });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        await prisma.user.update({
            where: { id: user.id },
            data: {
                password: hashedPassword,
                resetToken: null,
                resetTokenExpires: null
            }
        });

        res.json({ message: 'Password reset successful' });
    } catch (error) {
        console.error('Reset password error:', error);
        res.status(500).json({ error: error.message });
    }
});


// --- User Management (Admin Functions) ---

const authenticateToken = require('../middleware/authMiddleware');

router.get('/manage-users', authenticateToken, async (req, res) => {
    try {
        const users = await prisma.user.findMany({
            select: { id: true, email: true, name: true, role: true, isVerified: true, createdAt: true }
        });
        const userRoles = await prisma.userRole.findMany();
        const formattedUsers = users.map(user => ({
            ...user,
            full_name: user.name,
            roles: [
                ...(user.role ? [user.role.toLowerCase()] : []),
                ...userRoles.filter(ur => ur.user_id === user.id).map(ur => ur.role.toLowerCase())
            ]
        }));
        res.json(formattedUsers);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/manage-users/:id/roles', authenticateToken, async (req, res) => {
    const { id } = req.params;
    const { role } = req.body;
    try {
        await prisma.userRole.upsert({
            where: { user_id_role: { user_id: id, role: role.toLowerCase() } },
            update: {},
            create: { user_id: id, role: role.toLowerCase() }
        });
        res.json({ success: true, message: 'Role assigned successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.delete('/manage-users/:id/roles/:role', authenticateToken, async (req, res) => {
    const { id, role } = req.params;
    try {
        await prisma.userRole.delete({
            where: { user_id_role: { user_id: id, role: role.toLowerCase() } }
        });
        res.json({ success: true, message: 'Role removed successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// --- Audit Logs ---

router.get('/audit-logs', authenticateToken, async (req, res) => {
    const { table_name, action, date_from, date_to, page = 1, pageSize = 50 } = req.query;
    const currentUserId = req.user.userId || req.user.id;
    const where = {
        user_id: currentUserId
    };
    if (table_name) where.table_name = table_name;
    if (action) where.action = action;
    if (date_from || date_to) {
        where.created_at = {};
        if (date_from) where.created_at.gte = new Date(date_from);
        if (date_to) {
            const end = new Date(date_to);
            end.setHours(23, 59, 59, 999);
            where.created_at.lte = end;
        }
    }
    try {
        const [logs, count] = await Promise.all([
            prisma.auditLog.findMany({
                where,
                orderBy: { created_at: 'desc' },
                take: parseInt(pageSize),
                skip: (parseInt(page) - 1) * parseInt(pageSize)
            }),
            prisma.auditLog.count({ where })
        ]);
        const userIds = [...new Set(logs.map(l => l.user_id).filter(Boolean))];
        const users = await prisma.user.findMany({
            where: { id: { in: userIds } },
            select: { id: true, email: true, name: true }
        });
        const userMap = users.reduce((acc, u) => { acc[u.id] = u; return acc; }, {});
        const formattedLogs = logs.map(log => {
            const old_data = log.old_values ? (typeof log.old_values === 'string' ? JSON.parse(log.old_values) : log.old_values) : null;
            const new_data = log.new_values ? (typeof log.new_values === 'string' ? JSON.parse(log.new_values) : log.new_values) : null;
            
            let changed_fields = [];
            if (log.action === 'UPDATE' && old_data && new_data) {
                changed_fields = Object.keys(new_data).filter(key => {
                    return JSON.stringify(old_data[key]) !== JSON.stringify(new_data[key]);
                });
            } else if (log.action === 'INSERT' && new_data) {
                changed_fields = Object.keys(new_data);
            } else if (log.action === 'DELETE' && old_data) {
                changed_fields = Object.keys(old_data);
            }

            return {
                ...log,
                old_data,
                new_data,
                changed_fields,
                user_email: log.user_id ? userMap[log.user_id]?.email : null,
                user_name: log.user_id ? userMap[log.user_id]?.name : null
            };
        });
        res.json({ logs: formattedLogs, totalCount: count });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.get('/audit-logs-tables', authenticateToken, async (req, res) => {
    try {
        const currentUserId = req.user.userId || req.user.id;
        const tables = await prisma.auditLog.findMany({
            where: { user_id: currentUserId },
            select: { table_name: true },
            distinct: ['table_name']
        });
        res.json(tables.map(t => t.table_name).sort());
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
