import User from '../models/User.js';
import { sanitizeUser, signToken } from '../utils/jwt.js';

/**
 * POST /api/auth/register
 * Registers a new user with the default Developer role.
 * Public registration never allows creating Admin accounts.
 */
export async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists',
      });
    }

    const user = await User.create({
      name,
      email,
      password,
      role: 'Developer',
    });

    const token = signToken(user);

    return res.status(201).json({
      success: true,
      message: 'Registration successful',
      token,
      user: sanitizeUser(user),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/auth/login
 * Authenticates a user by email and password and returns a signed JWT.
 */
export async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    const token = signToken(user);

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      token,
      user: sanitizeUser(user),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/auth/me
 * Returns the currently authenticated user's safe profile.
 */
export async function getCurrentUser(req, res) {
  return res.status(200).json({
    success: true,
    user: sanitizeUser(req.user),
  });
}

/**
 * POST /api/auth/logout
 * Stateless JWT logout: instructs the client to remove the stored token.
 * Server-side token revocation is not active unless a token denylist is added.
 */
export async function logout(req, res) {
  return res.status(200).json({
    success: true,
    message:
      'Logged out successfully. Remove the JWT from client storage to end the session.',
  });
}
