import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ThemeProvider } from "./context/ThemeContext";
import { PortfolioProvider } from "./context/PortfolioContext";
import AppShell from "./components/AppShell";
import ChatBubble from "./components/ChatBubble";
import HomePage from "./pages/HomePage";
import ChatPage from "./pages/ChatPage";
import GroupChatPage from "./pages/GroupChatPage";
import DashboardPage from "./pages/DashboardPage";
import LongShortPage from "./pages/LongShortPage";

// Shell pages share the dark experts-directory chrome (sidebar + footer).
// /chat stays full-screen with its own conversation sidebar.
function Shell({ children }) {
  return (
    <AppShell>
      {children}
      <ChatBubble />
    </AppShell>
  );
}

// The standalone panel page is gone: multi-persona chat lives at
// /group-chat. Old /panel links (including ?personas= handoffs) redirect.
function PanelRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/group-chat${search}`} replace />;
}

export default function App() {
  return (
    <ThemeProvider>
      <PortfolioProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/chat" element={<ChatPage />} />
            <Route path="/group-chat" element={<Shell><GroupChatPage /></Shell>} />
            <Route path="/panel" element={<PanelRedirect />} />
            <Route path="/" element={<Shell><HomePage /></Shell>} />
            <Route path="/dashboard" element={<Shell><DashboardPage /></Shell>} />
            <Route path="/long-short" element={<Shell><LongShortPage /></Shell>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </PortfolioProvider>
    </ThemeProvider>
  );
}
