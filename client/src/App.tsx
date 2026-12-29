import { RouterProvider, type createBrowserRouter } from "react-router-dom";
import { SWRConfig } from "swr";
import { ConnectivityProvider } from "./connectivity";
import { swrConfig } from "./swr";

export function App({ router }: { router: ReturnType<typeof createBrowserRouter> }) {
  return (
    <SWRConfig value={swrConfig}>
      <ConnectivityProvider>
        <RouterProvider router={router} />
      </ConnectivityProvider>
    </SWRConfig>
  );
}
