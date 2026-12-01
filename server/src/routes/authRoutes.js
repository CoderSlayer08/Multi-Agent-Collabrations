import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { getSupabaseClient } from '../config/supabaseClient.js';
import { env } from '../config/env.js';
import { validateBody } from '../middleware/validate.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router = express.Router();

const registerSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

function signUserToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      full_name: user.full_name,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

router.post('/register', validateBody(registerSchema), async (req, res, next) => {
  try {
    const supabase = getSupabaseClient();
    const { email, password, full_name } = req.validatedBody;
    const normalizedEmail = email.toLowerCase();

    const { data: existing, error: lookupError } = await supabase
      .from('users')
      .select('id')
      .eq('email', normalizedEmail)
      .maybeSingle();

    if (lookupError) {
      throw lookupError;
    }

    if (existing) {
      return res.status(409).json({
        error: 'EMAIL_EXISTS',
        message: 'An account with this email already exists.',
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const { data: createdUser, error: insertError } = await supabase
      .from('users')
      .insert({
        email: normalizedEmail,
        password_hash: passwordHash,
        full_name,
      })
      .select('id, email, full_name, created_at')
      .single();

    if (insertError) {
      throw insertError;
    }

    const token = signUserToken(createdUser);
    return res.status(201).json({
      token,
      user: createdUser,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/login', validateBody(loginSchema), async (req, res, next) => {
  try {
    const supabase = getSupabaseClient();
    const { email, password } = req.validatedBody;
    const normalizedEmail = email.toLowerCase();

    const { data: user, error: lookupError } = await supabase
      .from('users')
      .select('id, email, full_name, password_hash, created_at')
      .eq('email', normalizedEmail)
      .maybeSingle();

    if (lookupError) {
      throw lookupError;
    }

    if (!user) {
      return res.status(401).json({
        error: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
    }

    const passwordValid = await bcrypt.compare(password, user.password_hash);
    if (!passwordValid) {
      return res.status(401).json({
        error: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
    }

    const safeUser = {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      created_at: user.created_at,
    };

    const token = signUserToken(safeUser);
    return res.json({
      token,
      user: safeUser,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', authMiddleware, async (req, res, next) => {
  try {
    const supabase = getSupabaseClient();
    const { data: user, error } = await supabase
      .from('users')
      .select('id, email, full_name, created_at')
      .eq('id', req.user.id)
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (!user) {
      return res.status(404).json({
        error: 'USER_NOT_FOUND',
        message: 'User account no longer exists.',
      });
    }

    return res.json({ user });
  } catch (err) {
    return next(err);
  }
});

export default router;
