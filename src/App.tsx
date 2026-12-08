import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";

// One page: the viewer at the app's base path (also when served from a sub-path such as GitHub
// Pages), a not-found page anywhere else. The open finding lives in the query string (?f=).
const base = import.meta.env.BASE_URL.replace(/\/$/, '');
const isViewerPath = (pathname: string) => [base, `${base}/`, `${base}/index.html`].includes(pathname);

const App = () => (
  <TooltipProvider>
    <Toaster />
    {isViewerPath(window.location.pathname) ? <Index /> : <NotFound />}
  </TooltipProvider>
);

export default App;
