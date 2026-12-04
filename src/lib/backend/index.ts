import { lang } from '../i18n';
import { createApiBackend } from './api';
import { mockBackend } from './mock';
import type { Backend } from './types';

const apiUrl = process.env.EXPO_PUBLIC_API_URL;

/** The real server when EXPO_PUBLIC_API_URL is set (see .env.example), otherwise test mode. */
export const backend: Backend = apiUrl ? createApiBackend(apiUrl, lang) : mockBackend;

export type { Backend, CloudData, Session, SyncMode, User } from './types';
