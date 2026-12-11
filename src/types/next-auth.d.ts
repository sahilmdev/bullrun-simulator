import NextAuth, { DefaultSession } from 'next-auth';

declare module 'next-auth' {
  interface Session {
    user: {
      id: string;
      email: string;
      name?: string | null;
      image?: string | null;
      role?: 'user' | 'admin';
    } & DefaultSession['user'];
  }

  interface User {
    id: string;
    email: string;
    name?: string;
    image?: string;
    role?: 'user' | 'admin';
    sessionVersion?: number;
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id: string;
    email: string;
    role?: 'user' | 'admin';
    /** User's sessionVersion when this token was issued; bumped on password reset. */
    sv?: number;
    /** Last time the token was re-checked against the database (ms). */
    checkedAt?: number;
    /** Set when the account was deleted or the password changed. */
    invalid?: boolean;
  }
}
