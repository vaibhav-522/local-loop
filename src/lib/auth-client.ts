'use client';

import { createAuthClient } from 'better-auth/react';

/** better-auth client for browser-side sign-in/sign-up/sign-out. */
export const authClient = createAuthClient();

export const { signIn, signUp, signOut, useSession } = authClient;
