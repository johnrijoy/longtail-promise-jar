// App entry point for the CoinGecko client. `server-only` makes the build fail
// if any client component imports this, so the API key can never reach the browser.
import "server-only";

export * from "./coingecko-core";
