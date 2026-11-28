import { auth } from '@/lib/auth';

/** better-auth route handlers: /api/auth/* */
export const GET = auth.handler;
export const POST = auth.handler;
