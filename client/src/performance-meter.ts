// One sample per two seconds on the active game socket. Exclude the
// server's wait for the next tick, without assuming synchronized clocks.
export function createPerformanceMeter() {
  const meter = document.createElement("div");
  meter.id = "performanceMeter";
  meter.hidden = true;
  meter.innerHTML = "<b>–</b> FPS <i></i> <b>–</b> ms";
  const [fps, ping] = meter.querySelectorAll("b");
  document.body.append(meter);

  let serial = 0, pending = 0, sent = -Infinity, start = 0, count = 0;
  let socket: WebSocket | undefined;
  function reset() {
    start = count = pending = 0;
    sent = -Infinity;
    fps.textContent = ping.textContent = "–";
    delete meter.dataset.slow;
  }
  document.addEventListener("visibilitychange", reset);
  return {
    show(visible: boolean) {
      if (meter.hidden === !visible) return;
      meter.hidden = !visible;
      reset();
    },
    frame(connection?: WebSocket) {
      if (meter.hidden || document.hidden) return;
      if (socket !== connection) { socket = connection; reset(); }
      const now = performance.now();
      if (!start) start = now;
      else count++;
      if (now - start >= 750) {
        fps.textContent = String(Math.round(count * 1000 / (now - start)));
        start = now;
        count = 0;
      }
      if (socket?.readyState !== WebSocket.OPEN) {
        if (sent !== -Infinity) reset();
      } else if (now - sent >= 2000) {
        if (pending) ping.textContent = "–";
        sent = now;
        pending = ++serial;
        socket.send(JSON.stringify({ type: "ping", id: pending }));
      }
    },
    receive(reply: [number, number], now: number) {
      if (!pending || reply[0] !== pending) return;
      pending = 0;
      const ms = Math.max(0, Math.round(now - sent - reply[1]));
      ping.textContent = String(ms);
      meter.dataset.slow = String(ms > 150);
    },
  };
}
