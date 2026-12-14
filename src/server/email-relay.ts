import "server-only";

type Message = { to: string; subject: string; text: string };

export function emailRelay() {
  const secret = process.env.EMAIL_RELAY_SECRET;
  const url = URL.parse(process.env.EMAIL_RELAY_URL ?? "");
  if (!url || url.protocol !== "https:" || url.username || url.password || url.hash ||
      !secret || !/^[!-~]{32,}$/.test(secret)) return null;

  return async ({ to, subject, text }: Message) => {
    const signal = AbortSignal.timeout(55_000);
    let code = "RELAY_NETWORK";
    let responseCode: number | undefined;
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
        body: JSON.stringify({ to, subject, text }),
        redirect: "error",
        cache: "no-store",
        signal,
      });
      responseCode = response.status;
      if (!response.ok) {
        code = [401, 403].includes(response.status) ? "RELAY_AUTH" : "RELAY_HTTP";
        await response.body?.cancel();
      } else {
        code = "RELAY_INVALID_RESPONSE";
        const result = await response.json();
        if (result?.ok === true) return;
      }
    } catch {
      // Never propagate provider bodies or fetch errors to the route logger.
      if (signal.aborted) code = "RELAY_TIMEOUT";
    }
    throw Object.assign(new Error("Email relay failed"), { code, responseCode });
  };
}
