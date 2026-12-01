import { io } from 'socket.io-client';
import { API } from './api';
let socket;
export const getSocket = () => (socket ||= io(API || undefined, { withCredentials: true }));
// Reconnect after sign-in or sign-out so the server re-reads the session cookie
export const refreshSocket = () => { if (socket) { socket.disconnect(); socket.connect(); } };
