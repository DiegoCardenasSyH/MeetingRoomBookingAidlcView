/*
 * authApi — POST /auth/login y POST /auth/refresh (públicos).
 * La respuesta entrega el par de tokens (con rotación en refresh) y el usuario.
 */
import type { AuthSession, LoginInput } from '../types/api';
import { request } from './client';

export const authApi = {
  login(input: LoginInput): Promise<AuthSession> {
    return request<AuthSession>('POST', '/auth/login', { body: input, auth: false });
  },

  refresh(refreshToken: string): Promise<AuthSession> {
    return request<AuthSession>('POST', '/auth/refresh', { body: { refreshToken }, auth: false });
  },
};
