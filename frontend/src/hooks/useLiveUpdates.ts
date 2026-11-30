import { useEffect, useRef, useState } from "react";
import { authApi } from "../api/auth";

interface Options {
  /** Личный канал: перед подключением получаем короткий токен (нужен, если backend на другом домене). */
  auth?: boolean;
}

function socketBase(): string {
  const configured = import.meta.env.VITE_WS_ORIGIN as string | undefined;
  if (configured) return configured.replace(/\/$/, "");
  const scheme = window.location.protocol === "https:" ? "wss" : "ws";
  return `${scheme}://${window.location.host}`;
}

/**
 * Держит WebSocket-соединение и вызывает onUpdate, когда сервер сообщает об изменении очереди.
 * При обрыве переподключается с нарастающей паузой. Возвращает true, пока соединение открыто.
 */
export function useLiveUpdates(path: string, onUpdate: () => void, options: Options = {}): boolean {
  const auth = options.auth === true;
  const [connected, setConnected] = useState(false);
  const handler = useRef(onUpdate);

  useEffect(() => {
    handler.current = onUpdate;
  }, [onUpdate]);

  useEffect(() => {
    let socket: WebSocket | null = null;
    let timer: number | undefined;
    let attempts = 0;
    let stopped = false;

    function scheduleReconnect() {
      if (stopped) return;
      const delay = Math.min(30000, 1000 * 2 ** attempts);
      attempts += 1;
      timer = window.setTimeout(() => void connect(), delay);
    }

    async function connect() {
      let url = `${socketBase()}${path}`;
      if (auth) {
        try {
          const { token } = await authApi.wsToken();
          url += `?token=${encodeURIComponent(token)}`;
        } catch {
          scheduleReconnect();
          return;
        }
      }
      if (stopped) return;

      socket = new WebSocket(url);
      socket.onopen = () => {
        attempts = 0;
        setConnected(true);
        handler.current(); // догоняем изменения, пропущенные при обрыве
      };
      socket.onmessage = () => handler.current();
      socket.onclose = () => {
        setConnected(false);
        scheduleReconnect();
      };
      socket.onerror = () => socket?.close();
    }

    void connect();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      socket?.close();
    };
  }, [path, auth]);

  return connected;
}