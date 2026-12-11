import { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import { compare } from 'bcryptjs';
import mongoose from 'mongoose';
import connectToDatabase from '@/lib/mongodb';
import { UserModel } from '@/lib/models/schemas';
import { rateLimit, ipFromHeaders } from '@/lib/rate-limit';

// How often a signed-in session is re-checked against the database. Catches
// deleted accounts, role changes and password resets without a re-login.
const RECHECK_MS = 60_000;

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials, req) {
        try {
          if (!credentials?.email || !credentials?.password) {
            return null;
          }

          const email = credentials.email.toLowerCase().trim();
          // Keyed by account AND network: blocks password guessing without
          // letting a stranger lock someone else out of their own account.
          const ip = ipFromHeaders((req?.headers ?? {}) as Record<string, string | string[] | undefined>);
          if (!(await rateLimit(`login:${email}:${ip}`, 10, 900))) {
            return null;
          }

          await connectToDatabase();
          const user = await UserModel.findOne({ email });
          if (!user) {
            return null;
          }

          const isPasswordValid = await compare(credentials.password, user.password);
          if (!isPasswordValid) {
            return null;
          }

          return {
            id: user._id.toString(),
            email: user.email,
            name: user.fullName,
            role: user.role === 'admin' ? ('admin' as const) : ('user' as const),
            sessionVersion: user.sessionVersion ?? 0,
          };
        } catch (error) {
          console.error('Login error:', error);
          return null;
        }
      },
    }),
  ],
  session: {
    strategy: 'jwt',
    maxAge: 24 * 60 * 60, // 24 hours (1 day)
  },
  pages: {
    signIn: '/login',
    signOut: '/login',
    error: '/login',
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.email = user.email;
        token.role = user.role ?? 'user';
        token.sv = user.sessionVersion ?? 0;
        token.checkedAt = Date.now();
        token.invalid = false;
        return token;
      }

      if (token.invalid || Date.now() - (token.checkedAt ?? 0) < RECHECK_MS) return token;

      try {
        await connectToDatabase();
        const fresh = mongoose.Types.ObjectId.isValid(token.id)
          ? await UserModel.findById(token.id, { role: 1, sessionVersion: 1 }).lean()
          : null;
        if (!fresh || (fresh.sessionVersion ?? 0) !== (token.sv ?? 0)) {
          // Account deleted or password changed since this session started.
          token.invalid = true;
        } else {
          token.role = fresh.role === 'admin' ? 'admin' : 'user';
          token.checkedAt = Date.now();
        }
      } catch (error) {
        // Database hiccup: keep the session rather than logging everyone out.
        console.error('Session re-check failed:', error);
      }
      return token;
    },
    async session({ session, token }) {
      if (token.invalid) {
        // No identity: every API returns 401 and the app signs the user out.
        return { ...session, user: undefined } as unknown as typeof session;
      }
      if (session.user) {
        session.user.id = token.id as string;
        session.user.email = token.email as string;
        session.user.role = token.role ?? 'user';
      }
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};
