import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "./context/ThemeContext";
import { PortfolioProvider } from "./context/PortfolioContext";
import Navbar from "./components/Navbar";
import ChatBubble from "./components/ChatBubble";
import HomePage from "./pages/HomePage";
import ChatPage from "./pages/ChatPage";
import PanelPage from "./pages/PanelPage";
import DashboardPage from "./pages/DashboardPage";
import LongShortPage from "./pages/LongShortPage";

function Layout({ children }) {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">{children}</main>
      <footer className="border-t border-slate-200 px-6 py-4 text-center text-xs text-slate-400 dark:border-slate-800">
        CSYE7380 · Team Lynch · Educational project, not investment advice.
      </footer>
      <ChatBubble />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <PortfolioProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/chat" element={<ChatPage />} />
            <Route path="/panel" element={<Layout><PanelPage /></Layout>} />
            <Route path="/" element={<Layout><HomePage /></Layout>} />
            <Route path="/dashboard" element={<Layout><DashboardPage /></Layout>} />
            <Route path="/long-short" element={<Layout><LongShortPage /></Layout>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </PortfolioProvider>
    </ThemeProvider>
  );
}
