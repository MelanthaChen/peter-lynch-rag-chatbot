import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ThemeProvider } from "./context/ThemeContext";
import { PortfolioProvider } from "./context/PortfolioContext";
import { ChatProvider } from "./context/ChatContext";
import Navbar from "./components/Navbar";
import ChatBubble from "./components/ChatBubble";
import HomePage from "./pages/HomePage";
import ChatPage from "./pages/ChatPage";
import { lazy, Suspense } from "react";

const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const LongShortPage = lazy(() => import("./pages/LongShortPage"));

function Layout({ children }) {
  const { pathname } = useLocation();
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <Suspense fallback={<p role="status" className="p-10 text-center text-sm">Loading research tools…</p>}>
          {children}
        </Suspense>
      </main>
      <footer className="border-t border-slate-200 px-6 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        Investor Roundtable · AI simulations for education only. No investment advice.
      </footer>
      {pathname !== "/" && <ChatBubble />}
    </div>
  );
}

function GroupRedirect() {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  if (!params.has("personas")) params.set("mode", "group");
  return <Navigate to={`/chat?${params}`} replace />;
}

export default function App() {
  return (
    <ThemeProvider>
      <PortfolioProvider>
        <ChatProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/chat" element={<ChatPage />} />
              <Route path="/group-chat" element={<GroupRedirect />} />
              <Route path="/panel" element={<GroupRedirect />} />
              <Route path="/" element={<Layout><HomePage /></Layout>} />
              <Route path="/dashboard" element={<Layout><DashboardPage /></Layout>} />
              <Route path="/long-short" element={<Layout><LongShortPage /></Layout>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </ChatProvider>
      </PortfolioProvider>
    </ThemeProvider>
  );
}
