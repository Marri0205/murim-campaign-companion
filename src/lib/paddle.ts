// Browser side of checkout. The environment is read from the client token so it stays right after publishing.
const clientToken = import.meta.env["VITE_PAYMENTS_CLIENT_TOKEN"] as string | undefined;

type PaddleJs = {
  Environment: { set: (env: "sandbox" | "production") => void };
  Initialize: (options: { token: string }) => void;
  Checkout: { open: (options: Record<string, unknown>) => void };
};
declare global {
  interface Window {
    Paddle?: PaddleJs;
  }
}

export function getPaddleEnvironment(): "sandbox" | "live" {
  return clientToken?.startsWith("test_") ? "sandbox" : "live";
}

let ready: Promise<PaddleJs> | null = null;

export function initializePaddle(): Promise<PaddleJs> {
  ready ??= new Promise<PaddleJs>((resolve, reject) => {
    if (!clientToken) {
      reject(new Error("Payments are not set up."));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
    script.onload = () => {
      const paddle = window.Paddle;
      if (!paddle) {
        reject(new Error("Checkout could not load."));
        return;
      }
      paddle.Environment.set(getPaddleEnvironment() === "sandbox" ? "sandbox" : "production");
      paddle.Initialize({ token: clientToken });
      resolve(paddle);
    };
    script.onerror = () => reject(new Error("Checkout could not load."));
    document.head.appendChild(script);
  });
  return ready;
}
