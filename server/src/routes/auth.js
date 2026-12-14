import { Router } from 'express';
import { login, getMe, logout, logoutAll, setupStatus, signup, updateProfile, changePassword, forgotPassword, resetPassword } from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimiters.js';

const router = Router();

router.post('/login', authLimiter, login);
router.post('/signup', authLimiter, signup);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password', authLimiter, resetPassword);
router.get('/setup-status', setupStatus);
router.post('/logout', logout);
router.get('/me', authenticate, getMe);
router.patch('/profile', authenticate, updateProfile);
router.put('/password', authenticate, changePassword);
router.post('/logout-all', authenticate, logoutAll);

export default router;
